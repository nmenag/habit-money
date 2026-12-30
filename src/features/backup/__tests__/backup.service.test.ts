import { useStore } from '../../../store/useStore';
import { BackupSchedulerService } from '../backup-scheduler.service';
import { BackupSettingsRepository } from '../backup-settings.repository';
import {
  applyBackupToDatabase,
  generateBackupSnapshot,
  parseAndValidateBackup,
  serializeBackup,
} from '../backup-storage.service';
import { BackupService } from '../backup.service';
import { GoogleDriveService } from '../google-drive.service';
import { BackupError, BackupSettings } from '../types';

jest.mock('../google-drive.service', () => ({
  GoogleDriveService: {
    getStoredConnection: jest.fn(),
    connectAccount: jest.fn(),
    disconnectAccount: jest.fn(),
    getStoredPassphrase: jest.fn().mockResolvedValue(null),
    setStoredPassphrase: jest.fn().mockResolvedValue(undefined),
    uploadBackup: jest.fn(),
    pruneOldBackups: jest.fn(),
    listBackups: jest.fn(),
    downloadBackup: jest.fn(),
  },
}));

jest.mock('../backup-storage.service', () => ({
  generateBackupSnapshot: jest.fn(),
  serializeBackup: jest.fn(),
  parseAndValidateBackup: jest.fn(),
  applyBackupToDatabase: jest.fn(),
}));

jest.mock('../background-backup.task', () => ({
  registerBackgroundBackupTaskAsync: jest.fn().mockResolvedValue(undefined),
  unregisterBackgroundBackupTaskAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../../store/useStore', () => ({
  useStore: {
    getState: jest.fn(() => ({
      loadData: jest.fn(),
    })),
  },
}));

describe('backup.service', () => {
  let settingsState: BackupSettings;

  beforeEach(() => {
    jest.clearAllMocks();
    settingsState = {
      autoBackupEnabled: true,
      frequencyHours: 24,
      pendingChanges: true,
      lastSuccessfulBackupAt: null,
      lastBackupAttemptAt: null,
      lastBackupError: null,
      lastBackupErrorCode: null,
      lastDataChangeAt: null,
      consecutiveFailures: 0,
      nextRetryAt: null,
      encryptionEnabled: false,
      latestFileId: null,
      previousFileId: null,
    };

    jest
      .spyOn(BackupSettingsRepository, 'getSettings')
      .mockImplementation(() => ({ ...settingsState }));
    jest
      .spyOn(BackupSettingsRepository, 'updateSettings')
      .mockImplementation((patch) => {
        settingsState = { ...settingsState, ...patch };
        return { ...settingsState };
      });
    jest
      .spyOn(BackupSettingsRepository, 'recordBackupSuccess')
      .mockImplementation((ts, latestId, prevId) => {
        settingsState = {
          ...settingsState,
          pendingChanges: false,
          lastSuccessfulBackupAt: ts,
          lastBackupAttemptAt: ts,
          lastBackupError: null,
          lastBackupErrorCode: null,
          consecutiveFailures: 0,
          nextRetryAt: null,
          latestFileId: latestId,
          previousFileId: prevId,
        };
        return { ...settingsState };
      });
    jest
      .spyOn(BackupSettingsRepository, 'recordBackupFailure')
      .mockImplementation((code, msg, nextRetryAt, ts) => {
        settingsState = {
          ...settingsState,
          lastBackupAttemptAt: ts ?? '2026-12-30T12:00:00.000',
          lastBackupError: msg,
          lastBackupErrorCode: code,
          consecutiveFailures: settingsState.consecutiveFailures + 1,
          nextRetryAt,
        };
        return { ...settingsState };
      });

    jest
      .spyOn(BackupSchedulerService, 'checkNetworkAvailable')
      .mockResolvedValue(true);

    (GoogleDriveService.getStoredConnection as jest.Mock).mockResolvedValue({
      isConnected: true,
      account: { email: 'test@example.com', displayName: 'Test' },
    });
    (generateBackupSnapshot as jest.Mock).mockResolvedValue({
      version: 1,
      formatVersion: 2,
      appVersion: '3.2.2',
      schemaVersion: 2,
      createdAt: '2026-12-30T12:00:00.000',
      timestamp: '2026-12-30T12:00:00.000',
      checksum: 'hash123',
      data: {
        accounts: [],
        transactions: [],
        categories: [],
        budgets: [],
        settings: [],
      },
    });
    (serializeBackup as jest.Mock).mockResolvedValue('{"version":1}');
    (GoogleDriveService.uploadBackup as jest.Mock).mockResolvedValue({
      id: 'file-new',
      name: 'habitmoney_backup.json',
      createdTime: '2026-12-30T12:00:00.000Z',
      modifiedTime: '2026-12-30T12:00:00.000Z',
      size: 100,
      encrypted: false,
      checksum: 'hash123',
      appVersion: '3.2.2',
    });
    (GoogleDriveService.pruneOldBackups as jest.Mock).mockResolvedValue({
      latestFileId: 'file-new',
      previousFileId: 'file-prev',
    });
  });

  it('triggers initial backup upon first Google Drive connection', async () => {
    (GoogleDriveService.connectAccount as jest.Mock).mockResolvedValue({
      email: 'test@example.com',
      displayName: 'Test',
    });

    const result = await BackupService.connectGoogleDrive();

    expect(result.status).toBe('success');
    expect(GoogleDriveService.uploadBackup).toHaveBeenCalledTimes(1);
    expect(GoogleDriveService.pruneOldBackups).toHaveBeenCalledWith(2);
    expect(settingsState.pendingChanges).toBe(false);
    expect(settingsState.lastSuccessfulBackupAt).toBeTruthy();
  });

  it('skips automatic backup when there are no pending changes', async () => {
    settingsState.pendingChanges = false;

    const result =
      await BackupService.runAutomaticBackupIfEligible('app_start');

    expect(result).toEqual({
      status: 'skipped',
      reason: 'no_pending_changes',
    });
    expect(GoogleDriveService.uploadBackup).not.toHaveBeenCalled();
  });

  it('never updates lastSuccessfulBackupAt and preserves previous backups when upload fails', async () => {
    settingsState.lastSuccessfulBackupAt = '2026-12-20T12:00:00.000';
    (GoogleDriveService.uploadBackup as jest.Mock).mockRejectedValueOnce(
      new BackupError('NETWORK_ERROR', 'Upload interrupted'),
    );

    const result = await BackupService.runManualBackup();

    expect(result.status).toBe('failed');
    expect(result.errorCode).toBe('NETWORK_ERROR');
    expect(settingsState.lastSuccessfulBackupAt).toBe(
      '2026-12-20T12:00:00.000',
    );
    expect(settingsState.pendingChanges).toBe(true);
    expect(settingsState.consecutiveFailures).toBe(1);
    expect(GoogleDriveService.pruneOldBackups).not.toHaveBeenCalled();
  });

  it('prevents concurrent backup executions', async () => {
    let resolveUpload!: (val: unknown) => void;
    let markUploadStarted!: () => void;
    const uploadStarted = new Promise<void>((resolve) => {
      markUploadStarted = resolve;
    });
    (GoogleDriveService.uploadBackup as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpload = resolve;
          markUploadStarted();
        }),
    );

    const firstPromise = BackupService.runManualBackup();
    await uploadStarted;
    const secondResult = await BackupService.runManualBackup();

    expect(secondResult).toEqual({
      status: 'skipped',
      reason: 'concurrent_operation',
      errorCode: 'CONCURRENT_OPERATION',
    });

    resolveUpload({
      id: 'file-new',
      name: 'habitmoney_backup.json',
      createdTime: '2026-12-30T12:00:00.000Z',
      modifiedTime: '2026-12-30T12:00:00.000Z',
      size: 100,
      encrypted: false,
      checksum: 'hash123',
      appVersion: '3.2.2',
    });
    const firstResult = await firstPromise;
    expect(firstResult.status).toBe('success');
  });

  it('validates downloaded backup before touching local database on restore', async () => {
    (GoogleDriveService.downloadBackup as jest.Mock).mockResolvedValueOnce(
      '{"corrupted":true}',
    );
    (parseAndValidateBackup as jest.Mock).mockRejectedValueOnce(
      new BackupError('CHECKSUM_MISMATCH', 'Checksum mismatch'),
    );

    const result = await BackupService.restoreFromGoogleDrive('file-1');

    expect(result.status).toBe('failed');
    expect(result.errorCode).toBe('CHECKSUM_MISMATCH');
    expect(applyBackupToDatabase).not.toHaveBeenCalled();
  });

  it('restores valid backup and reloads Zustand store', async () => {
    const loadDataMock = jest.fn();
    (useStore.getState as jest.Mock).mockReturnValue({
      loadData: loadDataMock,
    });
    (GoogleDriveService.downloadBackup as jest.Mock).mockResolvedValueOnce(
      '{"version":1}',
    );
    (parseAndValidateBackup as jest.Mock).mockResolvedValueOnce({
      version: 1,
      formatVersion: 2,
      data: {
        accounts: [],
        transactions: [],
        categories: [],
        budgets: [],
        settings: [],
      },
    });

    const result = await BackupService.restoreFromGoogleDrive('file-1');

    expect(result.status).toBe('success');
    expect(applyBackupToDatabase).toHaveBeenCalledTimes(1);
    expect(loadDataMock).toHaveBeenCalledTimes(1);
  });
});
