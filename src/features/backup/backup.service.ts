import { useStore } from '../../store/useStore';
import { getLocalISOString } from '../../utils/dateUtils';
import { BackupSchedulerService } from './backup-scheduler.service';
import { BackupSettingsRepository } from './backup-settings.repository';
import {
  applyBackupToDatabase,
  generateBackupSnapshot,
  parseAndValidateBackup,
  serializeBackup,
} from './backup-storage.service';
import {
  registerBackgroundBackupTaskAsync,
  unregisterBackgroundBackupTaskAsync,
} from './background-backup.task';
import { GoogleDriveService } from './google-drive.service';
import {
  BackupError,
  BackupErrorCode,
  BackupFrequencyHours,
  BackupOperationResult,
  BackupOperationStatus,
  BackupServiceState,
  BackupTrigger,
  DriveBackupFile,
} from './types';

type StateListener = (state: BackupServiceState) => void;

let activeOperation: BackupOperationStatus = 'idle';
const listeners = new Set<StateListener>();

const toBackupError = (error: unknown): BackupError => {
  if (error instanceof BackupError) {
    return error;
  }
  const message = error instanceof Error ? error.message : String(error);
  return new BackupError('UNKNOWN_ERROR', message);
};

const emitState = async (): Promise<void> => {
  if (listeners.size === 0) return;
  const state = await BackupService.getState();
  listeners.forEach((listener) => {
    listener(state);
  });
};

const buildBackupFileName = (): string => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `habitmoney_backup_${stamp}.json`;
};

const executeBackupUpload = async (): Promise<BackupOperationResult> => {
  const nowIso = getLocalISOString();
  const settings = BackupSettingsRepository.getSettings();

  try {
    const isOnline = await BackupSchedulerService.checkNetworkAvailable();
    if (!isOnline) {
      throw new BackupError('OFFLINE', 'No internet connection available');
    }

    const snapshot = await generateBackupSnapshot();
    const passphrase = settings.encryptionEnabled
      ? await GoogleDriveService.getStoredPassphrase()
      : null;
    const serialized = await serializeBackup(snapshot, passphrase);
    const fileName = buildBackupFileName();

    const uploadedFile = await GoogleDriveService.uploadBackup(serialized, {
      fileName,
      checksum: snapshot.checksum,
      formatVersion: snapshot.formatVersion,
      appVersion: snapshot.appVersion,
      encrypted: Boolean(passphrase && passphrase.trim().length > 0),
    });

    const pruned = await GoogleDriveService.pruneOldBackups(2);
    BackupSettingsRepository.recordBackupSuccess(
      nowIso,
      pruned.latestFileId ?? uploadedFile.id,
      pruned.previousFileId,
    );

    return {
      status: 'success',
      file: uploadedFile,
    };
  } catch (error) {
    const backupError = toBackupError(error);
    const nextFailures = settings.consecutiveFailures + 1;
    const nextRetryAt =
      backupError.code === 'TOKEN_REVOKED' ||
      backupError.code === 'AUTH_REQUIRED'
        ? null
        : BackupSchedulerService.calculateNextRetryAt(nextFailures);

    BackupSettingsRepository.recordBackupFailure(
      backupError.code,
      backupError.message,
      nextRetryAt,
      nowIso,
    );

    return {
      status: 'failed',
      errorCode: backupError.code,
      errorMessage: backupError.message,
    };
  }
};

export const BackupService = {
  subscribe(listener: StateListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  async getState(): Promise<BackupServiceState> {
    const connection = await GoogleDriveService.getStoredConnection();
    const settings = BackupSettingsRepository.getSettings();
    return {
      connection,
      settings,
      activeOperation,
    };
  },

  async syncBackgroundTaskRegistration(): Promise<void> {
    const connection = await GoogleDriveService.getStoredConnection();
    const settings = BackupSettingsRepository.getSettings();
    if (connection.isConnected && settings.autoBackupEnabled) {
      await registerBackgroundBackupTaskAsync(settings.frequencyHours);
    } else {
      await unregisterBackgroundBackupTaskAsync();
    }
  },

  async connectGoogleDrive(): Promise<BackupOperationResult> {
    if (activeOperation !== 'idle') {
      return {
        status: 'skipped',
        reason: 'concurrent_operation',
        errorCode: 'CONCURRENT_OPERATION',
      };
    }

    await GoogleDriveService.connectAccount();
    const settings = BackupSettingsRepository.updateSettings({
      autoBackupEnabled: true,
      pendingChanges: true,
      lastBackupError: null,
      lastBackupErrorCode: null,
      consecutiveFailures: 0,
      nextRetryAt: null,
    });
    await registerBackgroundBackupTaskAsync(settings.frequencyHours);
    await emitState();

    return this.runBackup('connect');
  },

  async disconnectGoogleDrive(): Promise<void> {
    await GoogleDriveService.disconnectAccount();
    BackupSettingsRepository.resetSyncState();
    await unregisterBackgroundBackupTaskAsync();
    await emitState();
  },

  async setAutoBackupEnabled(enabled: boolean): Promise<void> {
    const settings = BackupSettingsRepository.updateSettings({
      autoBackupEnabled: enabled,
    });
    const connection = await GoogleDriveService.getStoredConnection();
    if (enabled && connection.isConnected) {
      await registerBackgroundBackupTaskAsync(settings.frequencyHours);
    } else {
      await unregisterBackgroundBackupTaskAsync();
    }
    await emitState();
  },

  async setBackupFrequency(hours: BackupFrequencyHours): Promise<void> {
    const settings = BackupSettingsRepository.updateSettings({
      frequencyHours: hours,
    });
    const connection = await GoogleDriveService.getStoredConnection();
    if (settings.autoBackupEnabled && connection.isConnected) {
      await registerBackgroundBackupTaskAsync(hours);
    }
    await emitState();
  },

  async setEncryptionPassphrase(passphrase: string | null): Promise<void> {
    const normalized =
      passphrase && passphrase.trim().length > 0 ? passphrase.trim() : null;
    await GoogleDriveService.setStoredPassphrase(normalized);
    BackupSettingsRepository.updateSettings({
      encryptionEnabled: normalized !== null,
    });
    BackupSettingsRepository.markPendingChanges();
    await emitState();
  },

  async runBackup(trigger: BackupTrigger): Promise<BackupOperationResult> {
    if (activeOperation !== 'idle') {
      return {
        status: 'skipped',
        reason: 'concurrent_operation',
        errorCode: 'CONCURRENT_OPERATION',
      };
    }

    activeOperation = 'backing_up';
    await emitState();

    try {
      const connection = await GoogleDriveService.getStoredConnection();
      if (!connection.isConnected) {
        return {
          status: 'failed',
          errorCode: 'AUTH_REQUIRED',
          errorMessage: 'Google Drive is not connected',
        };
      }

      void trigger;
      return await executeBackupUpload();
    } finally {
      activeOperation = 'idle';
      await emitState();
    }
  },

  async runManualBackup(): Promise<BackupOperationResult> {
    return this.runBackup('manual');
  },

  async runAutomaticBackupIfEligible(
    trigger: Exclude<BackupTrigger, 'manual' | 'connect'>,
  ): Promise<BackupOperationResult> {
    if (activeOperation !== 'idle') {
      return {
        status: 'skipped',
        reason: 'concurrent_operation',
        errorCode: 'CONCURRENT_OPERATION',
      };
    }

    const connection = await GoogleDriveService.getStoredConnection();
    const settings = BackupSettingsRepository.getSettings();
    const isOnline = await BackupSchedulerService.checkNetworkAvailable();

    const eligibility = BackupSchedulerService.evaluateBackupEligibility({
      isConnected: connection.isConnected,
      settings,
      isOnline,
    });

    if (!eligibility.shouldRun) {
      return {
        status: 'skipped',
        reason: eligibility.reason,
      };
    }

    return this.runBackup(trigger);
  },

  async listRemoteBackups(): Promise<DriveBackupFile[]> {
    const isOnline = await BackupSchedulerService.checkNetworkAvailable();
    if (!isOnline) {
      throw new BackupError('OFFLINE', 'No internet connection available');
    }
    return GoogleDriveService.listBackups();
  },

  async restoreFromGoogleDrive(
    fileId: string,
    passphrase?: string | null,
  ): Promise<BackupOperationResult> {
    if (activeOperation !== 'idle') {
      return {
        status: 'skipped',
        reason: 'concurrent_operation',
        errorCode: 'CONCURRENT_OPERATION',
      };
    }

    activeOperation = 'restoring';
    await emitState();

    try {
      const isOnline = await BackupSchedulerService.checkNetworkAvailable();
      if (!isOnline) {
        throw new BackupError('OFFLINE', 'No internet connection available');
      }

      const rawContent = await GoogleDriveService.downloadBackup(fileId);
      const effectivePassphrase =
        passphrase && passphrase.trim().length > 0
          ? passphrase.trim()
          : await GoogleDriveService.getStoredPassphrase();

      const envelope = await parseAndValidateBackup(
        rawContent,
        effectivePassphrase,
      );

      applyBackupToDatabase(envelope);
      useStore.getState().loadData();

      return { status: 'success' };
    } catch (error) {
      const backupError = toBackupError(error);
      return {
        status: 'failed',
        errorCode: backupError.code as BackupErrorCode,
        errorMessage: backupError.message,
      };
    } finally {
      activeOperation = 'idle';
      await emitState();
    }
  },
};
