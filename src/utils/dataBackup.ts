import * as DocumentPicker from 'expo-document-picker';
import {
  documentDirectory,
  EncodingType,
  readAsStringAsync,
  writeAsStringAsync,
} from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';
import { getDb } from '../db/schema';
import { translations } from '../i18n/translations';
import { BackupSettingsRepository } from '../features/backup/backup-settings.repository';
import {
  applyBackupToDatabase,
  generateBackupSnapshot,
  parseAndValidateBackup,
  serializeBackup,
} from '../features/backup/backup-storage.service';
import { getLocalDateString } from './dateUtils';

let isBackupInProgress = false;
let isRestoreInProgress = false;
let hasCheckedReminderThisSession = false;

export const backupToJSON = async (): Promise<void> => {
  if (isBackupInProgress) return;
  isBackupInProgress = true;
  try {
    const snapshot = await generateBackupSnapshot();
    const content = await serializeBackup(snapshot);

    const fileName = `habitmoney_backup_${getLocalDateString()}.json`;
    const fileUri = `${documentDirectory}${fileName}`;

    await writeAsStringAsync(fileUri, content, {
      encoding: EncodingType.UTF8,
    });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri);
    }
  } catch (error) {
    console.error('Backup error:', error);
    Alert.alert('Error', 'Failed to create backup');
  } finally {
    isBackupInProgress = false;
  }
};

export const restoreFromJSON = async (
  onSuccess: () => void,
  t: (key: keyof typeof translations.en) => string,
): Promise<void> => {
  if (isRestoreInProgress) return;
  isRestoreInProgress = true;
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/json',
      copyToCacheDirectory: true,
    });

    if (result.canceled) return;

    const fileUri = result.assets[0].uri;
    const content = await readAsStringAsync(fileUri);
    const backup = await parseAndValidateBackup(content);

    applyBackupToDatabase(backup);

    const db = getDb();
    try {
      const today = getLocalDateString();
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'last_backup_reminder_date',
        today,
      ]);
    } catch (e) {
      console.error('Failed to set restore day backup reminder settings', e);
    }

    hasCheckedReminderThisSession = true;
    onSuccess();
    Alert.alert(t('success'), t('restoreSuccess'));
  } catch (error) {
    console.error('Restore error:', error);
    Alert.alert(t('error'), t('restoreError'));
  } finally {
    isRestoreInProgress = false;
  }
};

export const checkBackupReminder = async (
  t: (key: keyof typeof translations.en) => string,
): Promise<void> => {
  if (hasCheckedReminderThisSession) return;
  hasCheckedReminderThisSession = true;

  try {
    const backupSettings = BackupSettingsRepository.getSettings();
    if (
      backupSettings.autoBackupEnabled &&
      backupSettings.lastSuccessfulBackupAt
    ) {
      return;
    }
  } catch {}

  const db = getDb();
  const today = getLocalDateString();

  const txCount = db.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) as count FROM transactions',
  );
  if (!txCount || txCount.count === 0) return;

  let onboardingDateRow;
  try {
    onboardingDateRow = db.getFirstSync<{ val: string }>(
      "SELECT val FROM settings WHERE id = 'onboarding_date'",
    );
  } catch {}

  if (onboardingDateRow?.val === today) return;

  let lastReminderRow;
  try {
    lastReminderRow = db.getFirstSync<{ val: string }>(
      "SELECT val FROM settings WHERE id = 'last_backup_reminder_date'",
    );
  } catch {}

  const lastReminderDate = lastReminderRow?.val || '';

  if (lastReminderDate !== today) {
    Alert.alert(t('backupReminder'), t('backupReminderDesc'), [
      {
        text: t('backupLater'),
        style: 'cancel',
        onPress: () => {
          try {
            db.runSync(
              'INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)',
              ['last_backup_reminder_date', today],
            );
          } catch (e) {
            console.error('Failed to save reminder date', e);
          }
        },
      },
      {
        text: t('backupNow'),
        onPress: async () => {
          try {
            db.runSync(
              'INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)',
              ['last_backup_reminder_date', today],
            );
          } catch (e) {
            console.error('Failed to save reminder date', e);
          }
          await backupToJSON();
        },
      },
    ]);
  }
};
