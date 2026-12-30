import * as AuthSession from 'expo-auth-session';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  BackupError,
  DriveBackupFile,
  GoogleAccountInfo,
  GoogleDriveConnectionState,
  StoredGoogleTokens,
} from './types';

export const DRIVE_APPDATA_SCOPE =
  'https://www.googleapis.com/auth/drive.appdata';

export const GOOGLE_DISCOVERY: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

const SECURE_KEY_TOKENS = 'hm_gdrive_tokens';
const SECURE_KEY_ACCOUNT = 'hm_gdrive_account';
const SECURE_KEY_PASSPHRASE = 'hm_backup_passphrase';
const TOKEN_REFRESH_BUFFER_MS = 60_000;
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_ABOUT_API =
  'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)';

interface GoogleDriveExtraConfig {
  androidClientId?: string;
  iosClientId?: string;
  webClientId?: string;
}

interface RawDriveFile {
  id?: string;
  name?: string;
  createdTime?: string;
  modifiedTime?: string;
  size?: string | number;
  appProperties?: Record<string, string>;
}

const getExtraGoogleConfig = (): GoogleDriveExtraConfig => {
  const extra = Constants.expoConfig?.extra as
    { googleDrive?: GoogleDriveExtraConfig } | undefined;
  return extra?.googleDrive ?? {};
};

const buildReversedClientScheme = (clientId: string): string | null => {
  const suffix = '.apps.googleusercontent.com';
  if (!clientId.endsWith(suffix)) return null;
  const prefix = clientId.slice(0, -suffix.length);
  return prefix ? `com.googleusercontent.apps.${prefix}` : null;
};

const parseTokenResponse = (
  tokenResponse: AuthSession.TokenResponse,
  previousRefreshToken?: string | null,
): StoredGoogleTokens => {
  const issuedAtSec =
    typeof tokenResponse.issuedAt === 'number'
      ? tokenResponse.issuedAt
      : Math.floor(Date.now() / 1000);
  const expiresAt =
    typeof tokenResponse.expiresIn === 'number'
      ? (issuedAtSec + tokenResponse.expiresIn) * 1000
      : null;

  return {
    accessToken: tokenResponse.accessToken,
    refreshToken: tokenResponse.refreshToken ?? previousRefreshToken ?? null,
    expiresAt,
    scope: tokenResponse.scope ?? DRIVE_APPDATA_SCOPE,
  };
};

const mapDriveFile = (raw: RawDriveFile): DriveBackupFile => ({
  id: raw.id || '',
  name: raw.name || 'habitmoney_backup.json',
  createdTime: raw.createdTime || raw.modifiedTime || '',
  modifiedTime: raw.modifiedTime || raw.createdTime || '',
  size: raw.size !== undefined ? Number(raw.size) : null,
  encrypted: raw.appProperties?.encrypted === 'true',
  checksum: raw.appProperties?.checksum ?? null,
  appVersion: raw.appProperties?.appVersion ?? null,
});

const mapHttpError = async (response: Response): Promise<BackupError> => {
  let bodyText = '';
  try {
    bodyText = await response.text();
  } catch {}

  if (response.status === 401) {
    return new BackupError('TOKEN_REVOKED', 'Google Drive session expired');
  }
  if (response.status === 429) {
    return new BackupError('RATE_LIMITED', 'Google Drive rate limit exceeded');
  }
  if (response.status === 507) {
    return new BackupError(
      'QUOTA_EXCEEDED',
      'Insufficient Google Drive storage space',
    );
  }
  if (response.status === 403) {
    if (
      bodyText.includes('storageQuotaExceeded') ||
      bodyText.includes('quotaExceeded')
    ) {
      return new BackupError(
        'QUOTA_EXCEEDED',
        'Insufficient Google Drive storage space',
      );
    }
    if (bodyText.includes('rateLimitExceeded')) {
      return new BackupError(
        'RATE_LIMITED',
        'Google Drive rate limit exceeded',
      );
    }
    return new BackupError('TOKEN_REVOKED', 'Google Drive access denied');
  }
  return new BackupError(
    'NETWORK_ERROR',
    `Google Drive API error (${response.status})`,
  );
};

export const GoogleDriveService = {
  getClientId(): string {
    const config = getExtraGoogleConfig();
    if (Platform.OS === 'android') {
      return (
        process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ||
        config.androidClientId ||
        ''
      );
    }
    if (Platform.OS === 'ios') {
      return (
        process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || config.iosClientId || ''
      );
    }
    return (
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || config.webClientId || ''
    );
  },

  getRedirectUri(clientId: string): string {
    if (Platform.OS === 'android' || Platform.OS === 'ios') {
      const reversedScheme = buildReversedClientScheme(clientId);
      if (reversedScheme) {
        return AuthSession.makeRedirectUri({
          native: `${reversedScheme}:/oauthredirect`,
        });
      }
    }
    return AuthSession.makeRedirectUri({
      scheme: 'habitmoney',
      path: 'oauthredirect',
    });
  },

  async getStoredTokens(): Promise<StoredGoogleTokens | null> {
    try {
      const raw = await SecureStore.getItemAsync(SECURE_KEY_TOKENS);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredGoogleTokens;
      if (!parsed.accessToken) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  async saveTokens(tokens: StoredGoogleTokens): Promise<void> {
    await SecureStore.setItemAsync(SECURE_KEY_TOKENS, JSON.stringify(tokens));
  },

  async clearCredentials(): Promise<void> {
    await Promise.allSettled([
      SecureStore.deleteItemAsync(SECURE_KEY_TOKENS),
      SecureStore.deleteItemAsync(SECURE_KEY_ACCOUNT),
    ]);
  },

  async getStoredPassphrase(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(SECURE_KEY_PASSPHRASE);
    } catch {
      return null;
    }
  },

  async setStoredPassphrase(passphrase: string | null): Promise<void> {
    if (!passphrase || passphrase.trim().length === 0) {
      await SecureStore.deleteItemAsync(SECURE_KEY_PASSPHRASE);
      return;
    }
    await SecureStore.setItemAsync(SECURE_KEY_PASSPHRASE, passphrase);
  },

  async getStoredConnection(): Promise<GoogleDriveConnectionState> {
    const tokens = await this.getStoredTokens();
    if (!tokens) {
      return { isConnected: false, account: null };
    }
    let account: GoogleAccountInfo | null = null;
    try {
      const rawAccount = await SecureStore.getItemAsync(SECURE_KEY_ACCOUNT);
      if (rawAccount) {
        account = JSON.parse(rawAccount) as GoogleAccountInfo;
      }
    } catch {}
    return {
      isConnected: true,
      account,
    };
  },

  async fetchAccountInfo(accessToken: string): Promise<GoogleAccountInfo> {
    try {
      const response = await fetch(DRIVE_ABOUT_API, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!response.ok) {
        return { email: null, displayName: null };
      }
      const json = (await response.json()) as {
        user?: { emailAddress?: string; displayName?: string };
      };
      return {
        email: json.user?.emailAddress ?? null,
        displayName: json.user?.displayName ?? null,
      };
    } catch {
      return { email: null, displayName: null };
    }
  },

  async connectAccount(): Promise<GoogleAccountInfo> {
    const clientId = this.getClientId();
    if (!clientId) {
      throw new BackupError(
        'CONFIG_MISSING',
        'Google OAuth Client ID is not configured',
      );
    }

    const redirectUri = this.getRedirectUri(clientId);
    const authRequest = new AuthSession.AuthRequest({
      clientId,
      redirectUri,
      scopes: [DRIVE_APPDATA_SCOPE],
      usePKCE: true,
      codeChallengeMethod: AuthSession.CodeChallengeMethod.S256,
      responseType: AuthSession.ResponseType.Code,
      extraParams: {
        access_type: 'offline',
        prompt: 'consent',
      },
    });

    const result = await authRequest.promptAsync(GOOGLE_DISCOVERY);

    if (result.type === 'cancel' || result.type === 'dismiss') {
      throw new BackupError('AUTH_CANCELLED', 'Google Sign-In was cancelled');
    }
    if (result.type !== 'success' || !result.params?.code) {
      throw new BackupError(
        'AUTH_REQUIRED',
        result.type === 'error'
          ? result.error?.message || 'Google authentication failed'
          : 'Google authentication failed',
      );
    }

    const tokenResponse = await AuthSession.exchangeCodeAsync(
      {
        clientId,
        code: result.params.code,
        redirectUri,
        extraParams: authRequest.codeVerifier
          ? { code_verifier: authRequest.codeVerifier }
          : undefined,
      },
      GOOGLE_DISCOVERY,
    );

    const storedTokens = parseTokenResponse(tokenResponse);
    await this.saveTokens(storedTokens);

    const accountInfo = await this.fetchAccountInfo(storedTokens.accessToken);
    await SecureStore.setItemAsync(
      SECURE_KEY_ACCOUNT,
      JSON.stringify(accountInfo),
    );

    return accountInfo;
  },

  async disconnectAccount(): Promise<void> {
    const tokens = await this.getStoredTokens();
    if (tokens) {
      const tokenToRevoke = tokens.refreshToken || tokens.accessToken;
      if (tokenToRevoke) {
        try {
          await AuthSession.revokeAsync(
            { token: tokenToRevoke },
            GOOGLE_DISCOVERY,
          );
        } catch {}
      }
    }
    await this.clearCredentials();
  },

  async refreshAccessToken(
    tokens: StoredGoogleTokens,
  ): Promise<StoredGoogleTokens> {
    if (!tokens.refreshToken) {
      await this.clearCredentials();
      throw new BackupError(
        'TOKEN_REVOKED',
        'No refresh token available; please reconnect Google Drive',
      );
    }
    const clientId = this.getClientId();
    if (!clientId) {
      throw new BackupError(
        'CONFIG_MISSING',
        'Google OAuth Client ID is not configured',
      );
    }

    try {
      const refreshed = await AuthSession.refreshAsync(
        {
          clientId,
          refreshToken: tokens.refreshToken,
        },
        GOOGLE_DISCOVERY,
      );
      const nextTokens = parseTokenResponse(refreshed, tokens.refreshToken);
      await this.saveTokens(nextTokens);
      return nextTokens;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (
        message.includes('invalid_grant') ||
        message.includes('invalid_token') ||
        message.includes('400') ||
        message.includes('401')
      ) {
        await this.clearCredentials();
        throw new BackupError(
          'TOKEN_REVOKED',
          'Google Drive access was revoked; please reconnect',
        );
      }
      throw new BackupError('NETWORK_ERROR', message);
    }
  },

  async getValidAccessToken(forceRefresh = false): Promise<string> {
    const tokens = await this.getStoredTokens();
    if (!tokens) {
      throw new BackupError('AUTH_REQUIRED', 'Google Drive is not connected');
    }

    const isExpired =
      forceRefresh ||
      (tokens.expiresAt !== null &&
        Date.now() >= tokens.expiresAt - TOKEN_REFRESH_BUFFER_MS);

    if (!isExpired) {
      return tokens.accessToken;
    }

    const refreshed = await this.refreshAccessToken(tokens);
    return refreshed.accessToken;
  },

  async authorizedFetch(
    url: string,
    init: RequestInit = {},
    allowRetry = true,
  ): Promise<Response> {
    const accessToken = await this.getValidAccessToken(false);
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers: {
          ...(init.headers || {}),
          Authorization: `Bearer ${accessToken}`,
        },
      });
    } catch (error) {
      throw new BackupError(
        'NETWORK_ERROR',
        error instanceof Error ? error.message : 'Network request failed',
      );
    }

    if (response.status === 401 && allowRetry) {
      const refreshedToken = await this.getValidAccessToken(true);
      try {
        response = await fetch(url, {
          ...init,
          headers: {
            ...(init.headers || {}),
            Authorization: `Bearer ${refreshedToken}`,
          },
        });
      } catch (error) {
        throw new BackupError(
          'NETWORK_ERROR',
          error instanceof Error ? error.message : 'Network request failed',
        );
      }
      if (response.status === 401) {
        await this.clearCredentials();
        throw new BackupError(
          'TOKEN_REVOKED',
          'Google Drive session expired; please reconnect',
        );
      }
    }

    if (!response.ok) {
      throw await mapHttpError(response);
    }

    return response;
  },

  async listBackups(): Promise<DriveBackupFile[]> {
    const query = encodeURIComponent(
      "name contains 'habitmoney_backup_' and trashed = false",
    );
    const fields = encodeURIComponent(
      'files(id,name,createdTime,modifiedTime,size,appProperties)',
    );
    const orderBy = encodeURIComponent('createdTime desc');
    const url = `${DRIVE_FILES_API}?spaces=appDataFolder&q=${query}&fields=${fields}&orderBy=${orderBy}&pageSize=10`;

    const response = await this.authorizedFetch(url, { method: 'GET' });
    const json = (await response.json()) as { files?: RawDriveFile[] };
    const files = Array.isArray(json.files) ? json.files : [];
    return files.map(mapDriveFile);
  },

  async uploadBackup(
    content: string,
    metadata: {
      fileName: string;
      checksum: string;
      formatVersion: number;
      appVersion: string;
      encrypted: boolean;
    },
  ): Promise<DriveBackupFile> {
    const boundary = `hm_boundary_${Date.now()}`;
    const fileMetadata = {
      name: metadata.fileName,
      parents: ['appDataFolder'],
      mimeType: 'application/json',
      appProperties: {
        checksum: metadata.checksum,
        formatVersion: String(metadata.formatVersion),
        appVersion: metadata.appVersion,
        encrypted: String(metadata.encrypted),
      },
    };

    const body = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify(fileMetadata),
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      content,
      `--${boundary}--`,
      '',
    ].join('\r\n');

    const fields = encodeURIComponent(
      'id,name,createdTime,modifiedTime,size,appProperties',
    );
    const url = `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=${fields}`;

    const response = await this.authorizedFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });

    const json = (await response.json()) as RawDriveFile;
    if (!json.id) {
      throw new BackupError(
        'NETWORK_ERROR',
        'Upload succeeded without file ID',
      );
    }
    return mapDriveFile(json);
  },

  async downloadBackup(fileId: string): Promise<string> {
    const url = `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`;
    const response = await this.authorizedFetch(url, { method: 'GET' });
    return response.text();
  },

  async deleteBackupFile(fileId: string): Promise<void> {
    const url = `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`;
    await this.authorizedFetch(url, { method: 'DELETE' });
  },

  async pruneOldBackups(
    maxToKeep = 2,
  ): Promise<{ latestFileId: string | null; previousFileId: string | null }> {
    const files = await this.listBackups();
    const toDelete = files.slice(maxToKeep);

    for (const file of toDelete) {
      try {
        await this.deleteBackupFile(file.id);
      } catch (error) {
        console.warn('Failed to prune old backup file:', file.id, error);
      }
    }

    return {
      latestFileId: files[0]?.id ?? null,
      previousFileId: files[1]?.id ?? null,
    };
  },
};
