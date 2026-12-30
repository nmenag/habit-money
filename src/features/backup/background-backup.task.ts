import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { initDb } from '../../db/schema';
import { BackupService } from './backup.service';
import { BackupFrequencyHours } from './types';

export const BACKGROUND_BACKUP_TASK = 'HABIT_MONEY_BACKGROUND_BACKUP';

export const executeBackgroundBackupTask =
  async (): Promise<BackgroundTask.BackgroundTaskResult> => {
    try {
      initDb();
      const result =
        await BackupService.runAutomaticBackupIfEligible('background');
      if (result.status === 'failed') {
        return BackgroundTask.BackgroundTaskResult.Failed;
      }
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      console.warn('Background backup task failed:', error);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  };

TaskManager.defineTask(BACKGROUND_BACKUP_TASK, executeBackgroundBackupTask);

export const registerBackgroundBackupTaskAsync = async (
  frequencyHours: BackupFrequencyHours = 24,
): Promise<void> => {
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Restricted) {
      return;
    }
    const minimumIntervalMinutes = Math.max(15, frequencyHours * 60);
    await BackgroundTask.registerTaskAsync(BACKGROUND_BACKUP_TASK, {
      minimumInterval: minimumIntervalMinutes,
    });
  } catch (error) {
    console.warn('Failed to register background backup task:', error);
  }
};

export const unregisterBackgroundBackupTaskAsync = async (): Promise<void> => {
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(
      BACKGROUND_BACKUP_TASK,
    );
    if (isRegistered) {
      await BackgroundTask.unregisterTaskAsync(BACKGROUND_BACKUP_TASK);
    }
  } catch (error) {
    console.warn('Failed to unregister background backup task:', error);
  }
};

export const getBackgroundBackupStatusAsync = async (): Promise<{
  isRegistered: boolean;
  status: BackgroundTask.BackgroundTaskStatus;
}> => {
  const [status, isRegistered] = await Promise.all([
    BackgroundTask.getStatusAsync(),
    TaskManager.isTaskRegisteredAsync(BACKGROUND_BACKUP_TASK),
  ]);
  return { isRegistered, status };
};
