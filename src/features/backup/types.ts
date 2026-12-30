export type BackupErrorCode =
  | 'OFFLINE'
  | 'AUTH_REQUIRED'
  | 'AUTH_CANCELLED'
  | 'TOKEN_REVOKED'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'INVALID_BACKUP'
  | 'CHECKSUM_MISMATCH'
  | 'PASSPHRASE_REQUIRED'
  | 'DECRYPTION_FAILED'
  | 'CONCURRENT_OPERATION'
  | 'CONFIG_MISSING'
  | 'UNKNOWN_ERROR';

export class BackupError extends Error {
  readonly code: BackupErrorCode;

  constructor(code: BackupErrorCode, message?: string) {
    super(message || code);
    this.name = 'BackupError';
    this.code = code;
  }
}

export type BackupFrequencyHours = 12 | 24 | 168;

export interface BackupSettings {
  autoBackupEnabled: boolean;
  frequencyHours: BackupFrequencyHours;
  pendingChanges: boolean;
  lastSuccessfulBackupAt: string | null;
  lastBackupAttemptAt: string | null;
  lastBackupError: string | null;
  lastBackupErrorCode: BackupErrorCode | null;
  lastDataChangeAt: string | null;
  consecutiveFailures: number;
  nextRetryAt: string | null;
  encryptionEnabled: boolean;
  latestFileId: string | null;
  previousFileId: string | null;
}

export interface BackupDataPayload {
  accounts: Record<string, unknown>[];
  transactions: Record<string, unknown>[];
  categories: Record<string, unknown>[];
  budgets: Record<string, unknown>[];
  settings: Record<string, unknown>[];
  goals?: Record<string, unknown>[];
}

export interface BackupEnvelope {
  version: number;
  formatVersion: number;
  appVersion: string;
  schemaVersion: number;
  createdAt: string;
  timestamp: string;
  checksum: string;
  data: BackupDataPayload;
}

export interface EncryptedBackupEnvelope {
  formatVersion: number;
  encrypted: true;
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  ciphertext: string;
  appVersion: string;
  schemaVersion: number;
  createdAt: string;
  checksum: string;
}

export interface GoogleAccountInfo {
  email: string | null;
  displayName: string | null;
}

export interface StoredGoogleTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number | null;
  scope: string | null;
}

export interface GoogleDriveConnectionState {
  isConnected: boolean;
  account: GoogleAccountInfo | null;
}

export interface DriveBackupFile {
  id: string;
  name: string;
  createdTime: string;
  modifiedTime: string;
  size: number | null;
  encrypted: boolean;
  checksum: string | null;
  appVersion: string | null;
}

export type BackupTrigger =
  'manual' | 'connect' | 'app_start' | 'app_resume' | 'background';

export type BackupOperationStatus = 'idle' | 'backing_up' | 'restoring';

export interface BackupServiceState {
  connection: GoogleDriveConnectionState;
  settings: BackupSettings;
  activeOperation: BackupOperationStatus;
}

export interface BackupOperationResult {
  status: 'success' | 'skipped' | 'failed';
  reason?: string;
  errorCode?: BackupErrorCode;
  errorMessage?: string;
  file?: DriveBackupFile;
}

export interface BackupEligibilityResult {
  shouldRun: boolean;
  reason:
    | 'eligible'
    | 'not_connected'
    | 'auto_backup_disabled'
    | 'no_pending_changes'
    | 'offline'
    | 'backoff_active'
    | 'interval_not_elapsed';
}
