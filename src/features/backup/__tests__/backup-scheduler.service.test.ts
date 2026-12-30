import NetInfo from '@react-native-community/netinfo';
import { BackupSchedulerService } from '../backup-scheduler.service';
import { BackupSettings } from '../types';

const makeSettings = (
  overrides: Partial<BackupSettings> = {},
): BackupSettings => ({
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
  ...overrides,
});

describe('backup-scheduler.service', () => {
  it('skips when not connected, auto-backup disabled, no pending changes, or offline', () => {
    expect(
      BackupSchedulerService.evaluateBackupEligibility({
        isConnected: false,
        settings: makeSettings(),
        isOnline: true,
      }),
    ).toEqual({ shouldRun: false, reason: 'not_connected' });

    expect(
      BackupSchedulerService.evaluateBackupEligibility({
        isConnected: true,
        settings: makeSettings({ autoBackupEnabled: false }),
        isOnline: true,
      }),
    ).toEqual({ shouldRun: false, reason: 'auto_backup_disabled' });

    expect(
      BackupSchedulerService.evaluateBackupEligibility({
        isConnected: true,
        settings: makeSettings({ pendingChanges: false }),
        isOnline: true,
      }),
    ).toEqual({ shouldRun: false, reason: 'no_pending_changes' });

    expect(
      BackupSchedulerService.evaluateBackupEligibility({
        isConnected: true,
        settings: makeSettings(),
        isOnline: false,
      }),
    ).toEqual({ shouldRun: false, reason: 'offline' });
  });

  it('allows immediate backup on first run when pending changes exist', () => {
    expect(
      BackupSchedulerService.evaluateBackupEligibility({
        isConnected: true,
        settings: makeSettings({ lastSuccessfulBackupAt: null }),
        isOnline: true,
      }),
    ).toEqual({ shouldRun: true, reason: 'eligible' });
  });

  it('enforces 24h frequency window after last successful backup', () => {
    const nowMs = Date.parse('2026-12-30T12:00:00.000Z');
    const twelveHoursAgo = new Date(nowMs - 12 * 3_600_000).toISOString();
    const twentyFiveHoursAgo = new Date(nowMs - 25 * 3_600_000).toISOString();

    expect(
      BackupSchedulerService.evaluateBackupEligibility({
        isConnected: true,
        settings: makeSettings({ lastSuccessfulBackupAt: twelveHoursAgo }),
        isOnline: true,
        nowMs,
      }),
    ).toEqual({ shouldRun: false, reason: 'interval_not_elapsed' });

    expect(
      BackupSchedulerService.evaluateBackupEligibility({
        isConnected: true,
        settings: makeSettings({ lastSuccessfulBackupAt: twentyFiveHoursAgo }),
        isOnline: true,
        nowMs,
      }),
    ).toEqual({ shouldRun: true, reason: 'eligible' });
  });

  it('enforces exponential backoff window and calculates capped retry timestamps', () => {
    const nowMs = Date.parse('2026-12-30T12:00:00.000Z');
    const retry1 = BackupSchedulerService.calculateNextRetryAt(1, nowMs);
    const retry2 = BackupSchedulerService.calculateNextRetryAt(2, nowMs);
    const retry10 = BackupSchedulerService.calculateNextRetryAt(10, nowMs);

    expect(Date.parse(retry1) - nowMs).toBe(15 * 60_000);
    expect(Date.parse(retry2) - nowMs).toBe(30 * 60_000);
    expect(Date.parse(retry10) - nowMs).toBe(24 * 60 * 60_000);

    expect(
      BackupSchedulerService.evaluateBackupEligibility({
        isConnected: true,
        settings: makeSettings({ nextRetryAt: retry1 }),
        isOnline: true,
        nowMs,
      }),
    ).toEqual({ shouldRun: false, reason: 'backoff_active' });
  });

  it('checks network availability via NetInfo', async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValueOnce({
      isConnected: false,
      isInternetReachable: false,
    });
    expect(await BackupSchedulerService.checkNetworkAvailable()).toBe(false);
  });
});
