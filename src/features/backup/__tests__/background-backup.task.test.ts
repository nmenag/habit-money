import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { initDb } from '../../../db/schema';
import { BackupService } from '../backup.service';
import {
  BACKGROUND_BACKUP_TASK,
  executeBackgroundBackupTask,
  registerBackgroundBackupTaskAsync,
  unregisterBackgroundBackupTaskAsync,
} from '../background-backup.task';

jest.mock('../../../db/schema', () => ({
  initDb: jest.fn(),
}));

jest.mock('../backup.service', () => ({
  BackupService: {
    runAutomaticBackupIfEligible: jest.fn(),
  },
}));

describe('background-backup.task', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns Success when automatic backup succeeds or is skipped', async () => {
    (
      BackupService.runAutomaticBackupIfEligible as jest.Mock
    ).mockResolvedValueOnce({
      status: 'skipped',
      reason: 'no_pending_changes',
    });

    const result = await executeBackgroundBackupTask();
    expect(initDb).toHaveBeenCalled();
    expect(result).toBe(BackgroundTask.BackgroundTaskResult.Success);
  });

  it('returns Failed when automatic backup fails', async () => {
    (
      BackupService.runAutomaticBackupIfEligible as jest.Mock
    ).mockResolvedValueOnce({ status: 'failed', errorCode: 'NETWORK_ERROR' });

    const result = await executeBackgroundBackupTask();
    expect(result).toBe(BackgroundTask.BackgroundTaskResult.Failed);
  });

  it('registers and unregisters background task', async () => {
    await registerBackgroundBackupTaskAsync(24);
    expect(BackgroundTask.registerTaskAsync).toHaveBeenCalledWith(
      BACKGROUND_BACKUP_TASK,
      { minimumInterval: 1440 },
    );

    (TaskManager.isTaskRegisteredAsync as jest.Mock).mockResolvedValueOnce(
      true,
    );
    await unregisterBackgroundBackupTaskAsync();
    expect(BackgroundTask.unregisterTaskAsync).toHaveBeenCalledWith(
      BACKGROUND_BACKUP_TASK,
    );
  });
});
