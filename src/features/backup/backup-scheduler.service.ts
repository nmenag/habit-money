import NetInfo from '@react-native-community/netinfo';
import { BackupEligibilityResult, BackupSettings } from './types';

const BASE_BACKOFF_MS = 15 * 60_000;
const MAX_BACKOFF_MS = 24 * 60 * 60_000;
const MS_PER_HOUR = 3_600_000;

export const BackupSchedulerService = {
  calculateNextRetryAt(
    consecutiveFailures: number,
    nowMs: number = Date.now(),
  ): string {
    const exponent = Math.max(0, consecutiveFailures - 1);
    const delayMs = Math.min(
      BASE_BACKOFF_MS * Math.pow(2, exponent),
      MAX_BACKOFF_MS,
    );
    return new Date(nowMs + delayMs).toISOString();
  },

  async checkNetworkAvailable(): Promise<boolean> {
    try {
      const state = await NetInfo.fetch();
      return Boolean(state.isConnected && state.isInternetReachable !== false);
    } catch {
      return true;
    }
  },

  evaluateBackupEligibility(input: {
    isConnected: boolean;
    settings: BackupSettings;
    isOnline: boolean;
    nowMs?: number;
  }): BackupEligibilityResult {
    const nowMs = input.nowMs ?? Date.now();
    const { isConnected, settings, isOnline } = input;

    if (!isConnected) {
      return { shouldRun: false, reason: 'not_connected' };
    }

    if (!settings.autoBackupEnabled) {
      return { shouldRun: false, reason: 'auto_backup_disabled' };
    }

    if (!settings.pendingChanges) {
      return { shouldRun: false, reason: 'no_pending_changes' };
    }

    if (!isOnline) {
      return { shouldRun: false, reason: 'offline' };
    }

    if (settings.nextRetryAt) {
      const retryMs = Date.parse(settings.nextRetryAt);
      if (Number.isFinite(retryMs) && nowMs < retryMs) {
        return { shouldRun: false, reason: 'backoff_active' };
      }
    }

    if (!settings.lastSuccessfulBackupAt) {
      return { shouldRun: true, reason: 'eligible' };
    }

    const lastSuccessMs = Date.parse(settings.lastSuccessfulBackupAt);
    if (!Number.isFinite(lastSuccessMs)) {
      return { shouldRun: true, reason: 'eligible' };
    }

    const requiredIntervalMs = settings.frequencyHours * MS_PER_HOUR;
    if (nowMs - lastSuccessMs < requiredIntervalMs) {
      return { shouldRun: false, reason: 'interval_not_elapsed' };
    }

    return { shouldRun: true, reason: 'eligible' };
  },
};
