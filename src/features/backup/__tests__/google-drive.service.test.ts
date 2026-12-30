import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import {
  DRIVE_APPDATA_SCOPE,
  GoogleDriveService,
} from '../google-drive.service';

describe('google-drive.service', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    jest.clearAllMocks();
    await GoogleDriveService.clearCredentials();
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID =
      '12345-test.apps.googleusercontent.com';
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID =
      '12345-test.apps.googleusercontent.com';
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID =
      '12345-test.apps.googleusercontent.com';
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('connects with PKCE and requests only drive.appdata scope', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        user: {
          emailAddress: 'user@example.com',
          displayName: 'Test User',
        },
      }),
    }) as unknown as typeof fetch;

    const account = await GoogleDriveService.connectAccount();

    expect(AuthSession.AuthRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        usePKCE: true,
        codeChallengeMethod: 'S256',
        scopes: [DRIVE_APPDATA_SCOPE],
      }),
    );
    expect(AuthSession.exchangeCodeAsync).toHaveBeenCalled();
    expect(account.email).toBe('user@example.com');

    const connection = await GoogleDriveService.getStoredConnection();
    expect(connection.isConnected).toBe(true);
    expect(connection.account?.email).toBe('user@example.com');
  });

  it('throws AUTH_CANCELLED when user cancels OAuth prompt', async () => {
    (AuthSession.AuthRequest as unknown as jest.Mock).mockImplementationOnce(
      () => ({
        codeVerifier: 'verifier',
        promptAsync: jest.fn().mockResolvedValue({ type: 'cancel' }),
      }),
    );

    await expect(GoogleDriveService.connectAccount()).rejects.toMatchObject({
      code: 'AUTH_CANCELLED',
    });
  });

  it('refreshes expired access token automatically', async () => {
    await GoogleDriveService.saveTokens({
      accessToken: 'expired-token',
      refreshToken: 'valid-refresh',
      expiresAt: Date.now() - 10_000,
      scope: DRIVE_APPDATA_SCOPE,
    });

    const token = await GoogleDriveService.getValidAccessToken();
    expect(AuthSession.refreshAsync).toHaveBeenCalled();
    expect(token).toBe('mock-refreshed-access-token');
  });

  it('clears credentials and throws TOKEN_REVOKED on invalid_grant refresh', async () => {
    await GoogleDriveService.saveTokens({
      accessToken: 'expired-token',
      refreshToken: 'revoked-refresh',
      expiresAt: Date.now() - 10_000,
      scope: DRIVE_APPDATA_SCOPE,
    });

    (AuthSession.refreshAsync as jest.Mock).mockRejectedValueOnce(
      new Error('invalid_grant'),
    );

    await expect(
      GoogleDriveService.getValidAccessToken(),
    ).rejects.toMatchObject({ code: 'TOKEN_REVOKED' });

    const conn = await GoogleDriveService.getStoredConnection();
    expect(conn.isConnected).toBe(false);
  });

  it('uploads and downloads backup files in appDataFolder', async () => {
    await GoogleDriveService.saveTokens({
      accessToken: 'valid-token',
      refreshToken: 'valid-refresh',
      expiresAt: Date.now() + 3_600_000,
      scope: DRIVE_APPDATA_SCOPE,
    });

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'drive-file-1',
          name: 'habitmoney_backup_1.json',
          createdTime: '2026-12-30T12:00:00.000Z',
          modifiedTime: '2026-12-30T12:00:00.000Z',
          size: '512',
          appProperties: { encrypted: 'false', checksum: 'abc' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => '{"version":1}',
      }) as unknown as typeof fetch;

    const uploaded = await GoogleDriveService.uploadBackup('{"version":1}', {
      fileName: 'habitmoney_backup_1.json',
      checksum: 'abc',
      formatVersion: 2,
      appVersion: '3.2.2',
      encrypted: false,
    });

    expect(uploaded.id).toBe('drive-file-1');
    const downloaded = await GoogleDriveService.downloadBackup('drive-file-1');
    expect(downloaded).toBe('{"version":1}');
  });

  it('maps 403 storageQuotaExceeded to QUOTA_EXCEEDED and 429 to RATE_LIMITED', async () => {
    await GoogleDriveService.saveTokens({
      accessToken: 'valid-token',
      refreshToken: 'valid-refresh',
      expiresAt: Date.now() + 3_600_000,
      scope: DRIVE_APPDATA_SCOPE,
    });

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 403,
      text: async () =>
        '{"error":{"errors":[{"reason":"storageQuotaExceeded"}]}}',
    }) as unknown as typeof fetch;

    await expect(GoogleDriveService.listBackups()).rejects.toMatchObject({
      code: 'QUOTA_EXCEEDED',
    });

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 429,
      text: async () => 'Too Many Requests',
    }) as unknown as typeof fetch;

    await expect(GoogleDriveService.listBackups()).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
  });

  it('disconnects account, revokes token, and clears SecureStore', async () => {
    await GoogleDriveService.saveTokens({
      accessToken: 'valid-token',
      refreshToken: 'valid-refresh',
      expiresAt: Date.now() + 3_600_000,
      scope: DRIVE_APPDATA_SCOPE,
    });

    await GoogleDriveService.disconnectAccount();

    expect(AuthSession.revokeAsync).toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalled();
    const conn = await GoogleDriveService.getStoredConnection();
    expect(conn.isConnected).toBe(false);
  });
});
