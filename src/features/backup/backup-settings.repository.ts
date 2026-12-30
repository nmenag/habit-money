import { getDb } from '../../db/schema';
import { getLocalISOString } from '../../utils/dateUtils';
import { BackupErrorCode, BackupFrequencyHours, BackupSettings } from './types';

const DEFAULT_BACKUP_SETTINGS: BackupSettings = {
  autoBackupEnabled: false,
  frequencyHours: 24,
  pendingChanges: false,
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

const parseBoolean = (raw: string | undefined, fallback: boolean): boolean => {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return fallback;
};

const parseNumber = (raw: string | undefined, fallback: number): number => {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const parseFrequency = (raw: string | undefined): BackupFrequencyHours => {
  const num = parseNumber(raw, 24);
  if (num === 12 || num === 24 || num === 168) {
    return num;
  }
  return 24;
};

const parseNullableString = (raw: string | undefined): string | null => {
  if (!raw || raw === 'null') return null;
  return raw;
};

const writeEntries = (entries: [string, string][]): void => {
  try {
    const db = getDb();
    db.withTransactionSync(() => {
      for (const [key, value] of entries) {
        db.runSync(
          'INSERT OR REPLACE INTO backup_settings (key, value) VALUES (?, ?)',
          [key, value],
        );
      }
    });
  } catch (error) {
    console.warn('BackupSettingsRepository write failed:', error);
  }
};

export const BackupSettingsRepository = {
  getSettings(): BackupSettings {
    try {
      const db = getDb();
      const rows = db.getAllSync<{ key: string; value: string }>(
        'SELECT key, value FROM backup_settings',
      );
      if (!Array.isArray(rows) || rows.length === 0) {
        return { ...DEFAULT_BACKUP_SETTINGS };
      }
      const map = new Map<string, string>();
      for (const row of rows) {
        map.set(row.key, row.value);
      }
      const errorCodeRaw = parseNullableString(map.get('lastBackupErrorCode'));
      return {
        autoBackupEnabled: parseBoolean(
          map.get('autoBackupEnabled'),
          DEFAULT_BACKUP_SETTINGS.autoBackupEnabled,
        ),
        frequencyHours: parseFrequency(map.get('frequencyHours')),
        pendingChanges: parseBoolean(
          map.get('pendingChanges'),
          DEFAULT_BACKUP_SETTINGS.pendingChanges,
        ),
        lastSuccessfulBackupAt: parseNullableString(
          map.get('lastSuccessfulBackupAt'),
        ),
        lastBackupAttemptAt: parseNullableString(
          map.get('lastBackupAttemptAt'),
        ),
        lastBackupError: parseNullableString(map.get('lastBackupError')),
        lastBackupErrorCode: errorCodeRaw as BackupErrorCode | null,
        lastDataChangeAt: parseNullableString(map.get('lastDataChangeAt')),
        consecutiveFailures: Math.max(
          0,
          parseNumber(map.get('consecutiveFailures'), 0),
        ),
        nextRetryAt: parseNullableString(map.get('nextRetryAt')),
        encryptionEnabled: parseBoolean(
          map.get('encryptionEnabled'),
          DEFAULT_BACKUP_SETTINGS.encryptionEnabled,
        ),
        latestFileId: parseNullableString(map.get('latestFileId')),
        previousFileId: parseNullableString(map.get('previousFileId')),
      };
    } catch {
      return { ...DEFAULT_BACKUP_SETTINGS };
    }
  },

  updateSettings(patch: Partial<BackupSettings>): BackupSettings {
    const current = this.getSettings();
    const next: BackupSettings = {
      ...current,
      ...patch,
    };
    const entries: [string, string][] = [];
    (Object.keys(patch) as (keyof BackupSettings)[]).forEach((key) => {
      const value = next[key];
      entries.push([key, value === null ? '' : String(value)]);
    });
    if (entries.length > 0) {
      writeEntries(entries);
    }
    return next;
  },

  markPendingChanges(timestamp?: string): void {
    const changeAt = timestamp ?? getLocalISOString();
    writeEntries([
      ['pendingChanges', 'true'],
      ['lastDataChangeAt', changeAt],
    ]);
  },

  recordBackupSuccess(
    timestamp: string,
    latestFileId: string,
    previousFileId: string | null,
  ): BackupSettings {
    return this.updateSettings({
      pendingChanges: false,
      lastSuccessfulBackupAt: timestamp,
      lastBackupAttemptAt: timestamp,
      lastBackupError: null,
      lastBackupErrorCode: null,
      consecutiveFailures: 0,
      nextRetryAt: null,
      latestFileId,
      previousFileId,
    });
  },

  recordBackupFailure(
    errorCode: BackupErrorCode,
    errorMessage: string,
    nextRetryAt: string | null,
    timestamp?: string,
  ): BackupSettings {
    const current = this.getSettings();
    const attemptAt = timestamp ?? getLocalISOString();
    return this.updateSettings({
      lastBackupAttemptAt: attemptAt,
      lastBackupError: errorMessage,
      lastBackupErrorCode: errorCode,
      consecutiveFailures: current.consecutiveFailures + 1,
      nextRetryAt,
    });
  },

  resetSyncState(): BackupSettings {
    return this.updateSettings({
      autoBackupEnabled: false,
      pendingChanges: false,
      lastBackupError: null,
      lastBackupErrorCode: null,
      consecutiveFailures: 0,
      nextRetryAt: null,
      latestFileId: null,
      previousFileId: null,
    });
  },
};
