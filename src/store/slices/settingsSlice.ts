import * as Localization from 'expo-localization';
import { StateCreator } from 'zustand';
import { interstitialManager } from '../../ads/InterstitialManager';
import { getDb, initDb } from '../../db/schema';
import { Language } from '../../i18n/translations';
import { AnalyticsManager } from '../../features/insights/services/AnalyticsManager';
import { AnalyticsReport } from '../../features/insights/services/types';
import { getLocalDateString } from '../../utils/dateUtils';
import { getLast30DaysRange, getMonthRange } from '../../utils/dateFilters';
import { formatCurrency as formatCurrencyUtil } from '../../utils/formatters';
import {
  CurrencyPrecisionMap,
  getCurrencyPrecision,
  getCurrencySymbol,
  getDefaultCurrencyPrecision,
  isValidCurrencyPrecision,
  sanitizeCurrencyPrecisions,
} from '../../utils/currency';
import { Account, Category, Transaction } from '../types';
import { useFilterStore } from '../useFilterStore';
import type { AppStore } from '../useStore';
import { triggerWidgetUpdate } from '../../utils/widgetUpdater';
import { AppLockService } from '../../services/AppLockService';
import { isAdjustmentTransaction } from '../../utils/transactionUtils';

let analyticsDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let analyticsRequestSeq = 0;

const createFormatCurrency =
  (
    defaultCurrency: string,
    language: Language,
    currencyPrecisions: CurrencyPrecisionMap,
  ): ((amount: number, currencyCode?: string) => string) =>
  (amount, currencyCode) =>
    formatCurrencyUtil(
      amount,
      currencyCode || defaultCurrency,
      language,
      currencyPrecisions,
    );

export interface SettingsSlice {
  language: Language;
  currency: string;
  currencySymbol: string;
  currencyPrecisions: CurrencyPrecisionMap;
  themePreference: 'light' | 'dark' | 'system';
  cycleStartDay: number;
  isLoaded: boolean;
  isFirstLaunch: boolean;
  isPremiumUser: boolean;
  analyticsReport: AnalyticsReport | null;
  dashboardReport: AnalyticsReport | null;
  notificationsEnabled: boolean;
  notificationTime: string;
  appLockEnabled: boolean;

  loadData: () => void;
  setLanguage: (lang: Language) => void;
  setThemePreference: (theme: 'light' | 'dark' | 'system') => void;
  setCycleStartDay: (day: number) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setNotificationTime: (time: string) => void;
  setCurrency: (currency: string) => void;
  setCurrencyPrecision: (currencyCode: string, precision: number) => void;
  getCurrencyPrecision: (currencyCode?: string) => number;
  setPremium: (isPremium: boolean) => void;
  setAppLockEnabled: (enabled: boolean) => Promise<void>;
  completeOnboarding: (lang: Language, currency: string) => void;
  formatCurrency: (amount: number, currencyCode?: string) => string;
  checkAndShowAd: () => Promise<void>;
  refreshAnalytics: () => Promise<void>;
  resetData: () => void;
}

export const createSettingsSlice: StateCreator<
  AppStore,
  [],
  [],
  SettingsSlice
> = (set, get) => ({
  language: 'en',
  currency: 'COP',
  currencySymbol: '$',
  currencyPrecisions: {},
  themePreference: 'system',
  cycleStartDay: 1,
  isLoaded: false,
  isFirstLaunch: true,
  isPremiumUser: false,
  analyticsReport: null,
  dashboardReport: null,
  notificationsEnabled: false,
  notificationTime: '20:00',
  appLockEnabled: false,

  loadData: () => {
    const db = getDb();

    const accounts = db
      .getAllSync<Account>(
        'SELECT id, name, type, initialBalance, currentBalance, color, currency, displayOrder, isArchived FROM accounts ORDER BY displayOrder ASC, name ASC',
      )
      .map((row) => ({ ...row, isArchived: Boolean(row.isArchived) }));
    const categories = db
      .getAllSync<Category>(
        'SELECT id, name, type, icon, color, displayOrder, isArchived FROM categories ORDER BY displayOrder ASC, name ASC',
      )
      .map((row) => ({ ...row, isArchived: Boolean(row.isArchived) }));

    const twoMonthsAgo = new Date();
    twoMonthsAgo.setMonth(twoMonthsAgo.getMonth() - 2);
    const dateLimit = getLocalDateString(twoMonthsAgo);

    const transactions = db.getAllSync<Transaction>(
      `SELECT id, type, amount, categoryId, accountId, budgetId, date, note, toAccountId
       FROM transactions
       WHERE date >= ?
       ORDER BY date DESC LIMIT 300`,
      [dateLimit],
    );

    let currencySetting;
    let currencyPrecisionsSetting;
    let languageSetting;
    let premiumSetting;
    let themeSetting;
    let cycleStartDaySetting;
    let notifEnabledSetting;
    let notifTimeSetting;
    let firstLaunchSetting;
    let txCountSetting;
    try {
      currencySetting = db.getFirstSync<{ val: string }>(
        "SELECT val FROM settings WHERE id = 'currency'",
      );
      languageSetting = db.getFirstSync<{ val: string }>(
        "SELECT val FROM settings WHERE id = 'language'",
      );
      premiumSetting = db.getFirstSync<{ val: string }>(
        "SELECT val FROM settings WHERE id = 'premium'",
      );
      themeSetting = db.getFirstSync<{ val: string }>(
        "SELECT val FROM settings WHERE id = 'themePreference'",
      );
      cycleStartDaySetting = db.getFirstSync<{ val: string }>(
        "SELECT val FROM settings WHERE id = 'cycleStartDay'",
      );
      notifEnabledSetting = db.getFirstSync<{ val: string }>(
        "SELECT val FROM settings WHERE id = 'notificationsEnabled'",
      );
      notifTimeSetting = db.getFirstSync<{ val: string }>(
        "SELECT val FROM settings WHERE id = 'notificationTime'",
      );
      firstLaunchSetting = db.getFirstSync<{ val: string }>(
        "SELECT val FROM settings WHERE id = 'isFirstLaunch'",
      );
      txCountSetting = db.getFirstSync<{ count: number }>(
        'SELECT COUNT(*) as count FROM transactions',
      );
      currencyPrecisionsSetting = db.getFirstSync<{ val: string }>(
        "SELECT val FROM settings WHERE id = 'currencyPrecisions'",
      );
    } catch (e) {
      console.warn('Could not load settings from DB:', e);
    }

    let finalLanguage: Language = 'en';
    if (languageSetting?.val) {
      finalLanguage = languageSetting.val as Language;
    } else {
      try {
        if (Localization && typeof Localization.getLocales === 'function') {
          const locales = Localization.getLocales();
          if (locales && locales.length > 0) {
            finalLanguage = locales[0].languageCode?.startsWith('es')
              ? 'es'
              : 'en';
          }
        }
      } catch {
        console.warn('Localization native module not found, defaulting to en');
      }
    }

    const isFirstLaunch = !(
      firstLaunchSetting?.val === 'false' ||
      (txCountSetting && txCountSetting.count > 0)
    );

    const parsedCycleDay = cycleStartDaySetting?.val
      ? parseInt(cycleStartDaySetting.val, 10)
      : 1;
    const cycleStartDay = Math.max(
      1,
      Math.min(31, isNaN(parsedCycleDay) ? 1 : parsedCycleDay),
    );

    const resolvedCurrency = currencySetting?.val || 'COP';
    const loadedPrecisions = sanitizeCurrencyPrecisions(
      currencyPrecisionsSetting?.val,
    );

    set({
      accounts,
      transactions,
      categories,
      language: finalLanguage,
      currency: resolvedCurrency,
      currencySymbol: getCurrencySymbol(resolvedCurrency),
      currencyPrecisions: loadedPrecisions,
      formatCurrency: createFormatCurrency(
        resolvedCurrency,
        finalLanguage,
        loadedPrecisions,
      ),
      themePreference:
        (themeSetting?.val as 'light' | 'dark' | 'system') || 'system',
      cycleStartDay,
      isPremiumUser: premiumSetting?.val === 'true',
      notificationsEnabled: notifEnabledSetting?.val === 'true',
      notificationTime: notifTimeSetting?.val || '20:00',
      isFirstLaunch,
      isLoaded: true,
    });

    setTimeout(() => {
      get().loadBudgets();
      get().refreshAnalytics();
    }, 100);
  },

  setLanguage: (lang) => {
    const { currency, currencyPrecisions } = get();
    set({
      language: lang,
      formatCurrency: createFormatCurrency(currency, lang, currencyPrecisions),
    });
    try {
      const db = getDb();
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'language',
        lang,
      ]);
      get().refreshAnalytics();
    } catch (error) {
      console.error('setLanguage DB Error:', error);
    }
  },

  setThemePreference: (theme) => {
    set({ themePreference: theme });
    try {
      const db = getDb();
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'themePreference',
        theme,
      ]);
    } catch (error) {
      console.error('setThemePreference DB Error:', error);
    }
  },

  setCycleStartDay: (day) => {
    const clampedDay = Math.max(1, Math.min(31, day));
    set({ cycleStartDay: clampedDay });
    try {
      const db = getDb();
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'cycleStartDay',
        String(clampedDay),
      ]);
      useFilterStore.getState().updateCycleStartDay(clampedDay);
      get().refreshAnalytics();
    } catch (error) {
      console.error('setCycleStartDay DB Error:', error);
    }
  },

  setNotificationsEnabled: (enabled) => {
    set({ notificationsEnabled: enabled });
    try {
      const db = getDb();
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'notificationsEnabled',
        String(enabled),
      ]);
    } catch (error) {
      console.error('setNotificationsEnabled DB Error:', error);
    }
  },

  setNotificationTime: (time) => {
    set({ notificationTime: time });
    try {
      const db = getDb();
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'notificationTime',
        time,
      ]);
    } catch (error) {
      console.error('setNotificationTime DB Error:', error);
    }
  },

  setCurrency: (currency) => {
    const normalizedCode = currency.trim().toUpperCase();
    const currencySymbol = getCurrencySymbol(normalizedCode);
    const { language, currencyPrecisions } = get();
    const hasCustom = Object.prototype.hasOwnProperty.call(
      currencyPrecisions,
      normalizedCode,
    );
    const nextPrecisions = hasCustom
      ? currencyPrecisions
      : {
          ...currencyPrecisions,
          [normalizedCode]: getDefaultCurrencyPrecision(normalizedCode),
        };
    set({
      currency: normalizedCode,
      currencySymbol,
      currencyPrecisions: nextPrecisions,
      formatCurrency: createFormatCurrency(
        normalizedCode,
        language,
        nextPrecisions,
      ),
    });

    try {
      const db = getDb();
      db.withTransactionSync(() => {
        db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
          'currency',
          normalizedCode,
        ]);
        if (!hasCustom) {
          db.runSync(
            'INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)',
            ['currencyPrecisions', JSON.stringify(nextPrecisions)],
          );
        }
        db.runSync('UPDATE accounts SET currency = ?', [normalizedCode]);
      });
      get().loadData();
    } catch (error) {
      console.error('setCurrency DB Error:', error);
    }
  },

  setCurrencyPrecision: (currencyCode, precision) => {
    if (!isValidCurrencyPrecision(precision)) {
      return;
    }
    const normalizedCode = currencyCode.trim().toUpperCase();
    const { currency, language, currencyPrecisions } = get();
    const nextPrecisions: CurrencyPrecisionMap = {
      ...currencyPrecisions,
      [normalizedCode]: precision,
    };
    set({
      currencyPrecisions: nextPrecisions,
      formatCurrency: createFormatCurrency(currency, language, nextPrecisions),
    });

    try {
      const db = getDb();
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'currencyPrecisions',
        JSON.stringify(nextPrecisions),
      ]);
      get().refreshAnalytics();
      triggerWidgetUpdate();
    } catch (error) {
      console.error('setCurrencyPrecision DB Error:', error);
    }
  },

  getCurrencyPrecision: (currencyCode) => {
    const { currency, currencyPrecisions } = get();
    return getCurrencyPrecision(currencyCode || currency, currencyPrecisions);
  },

  setPremium: (isPremium) => {
    set({ isPremiumUser: isPremium });
    try {
      const db = getDb();
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'premium',
        String(isPremium),
      ]);
    } catch (error) {
      console.error('setPremium DB Error:', error);
    }
  },

  setAppLockEnabled: async (enabled) => {
    await AppLockService.setAppLockEnabled(enabled);
    set({ appLockEnabled: enabled });
  },

  completeOnboarding: (lang, currency) => {
    try {
      const normalizedCode = currency.trim().toUpperCase();
      const db = getDb();
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'isFirstLaunch',
        'false',
      ]);
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'language',
        lang,
      ]);
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'currency',
        normalizedCode,
      ]);

      const currentPrecisions = get().currencyPrecisions;
      const hasCustom = Object.prototype.hasOwnProperty.call(
        currentPrecisions,
        normalizedCode,
      );
      const nextPrecisions = hasCustom
        ? currentPrecisions
        : {
            ...currentPrecisions,
            [normalizedCode]: getDefaultCurrencyPrecision(normalizedCode),
          };
      db.runSync('INSERT OR REPLACE INTO settings (id, val) VALUES (?, ?)', [
        'currencyPrecisions',
        JSON.stringify(nextPrecisions),
      ]);

      const currencySymbol = getCurrencySymbol(normalizedCode);
      set({
        language: lang,
        currency: normalizedCode,
        currencySymbol,
        currencyPrecisions: nextPrecisions,
        formatCurrency: createFormatCurrency(
          normalizedCode,
          lang,
          nextPrecisions,
        ),
        isFirstLaunch: false,
      });

      db.runSync('UPDATE accounts SET currency = ?', [normalizedCode]);
      get().loadData();
    } catch (error) {
      console.error('completeOnboarding DB Error:', error);
      throw error;
    }
  },

  formatCurrency: (amount, currencyCode) => {
    const { language, currency: defaultCurrency, currencyPrecisions } = get();
    return formatCurrencyUtil(
      amount,
      currencyCode || defaultCurrency,
      language,
      currencyPrecisions,
    );
  },

  resetData: () => {
    try {
      const db = getDb();
      db.withTransactionSync(() => {
        db.execSync('DELETE FROM transactions;');
        db.execSync('DELETE FROM budgets;');
        db.execSync('DELETE FROM accounts;');
        db.execSync('DELETE FROM categories;');
        try {
          db.execSync('DELETE FROM goals;');
        } catch {}
      });
      initDb();
      set({
        transactions: [],
        budgets: [],
        accounts: [],
        categories: [],
        analyticsReport: null,
        dashboardReport: null,
      });
      get().loadData();
    } catch (error) {
      console.error('resetData DB Error:', error);
      throw error;
    }
  },

  checkAndShowAd: async () => {
    const { isPremiumUser } = get();
    if (isPremiumUser) return;
    await interstitialManager.show();
  },

  refreshAnalytics: async () => {
    if (analyticsDebounceTimer) {
      clearTimeout(analyticsDebounceTimer);
    }

    const requestId = ++analyticsRequestSeq;

    analyticsDebounceTimer = setTimeout(async () => {
      try {
        const { language, cycleStartDay, currency, currencyPrecisions } = get();

        const now = new Date();
        const currentCycleRange = getMonthRange(cycleStartDay, now);
        const currentMonthStart = getLocalDateString(
          currentCycleRange.startDate,
        );
        const hasCurrentMonthData = get().transactions.some(
          (t) =>
            t.date >= currentMonthStart &&
            t.type !== 'transfer' &&
            !isAdjustmentTransaction(t),
        );

        let activeRange = useFilterStore.getState().selectedRange;
        const isDefault = useFilterStore.getState().isDefaultFilter;
        if (
          isDefault &&
          (activeRange.type === 'month' || activeRange.type === 'last30Days')
        ) {
          const targetType = hasCurrentMonthData ? 'month' : 'last30Days';
          if (activeRange.type !== targetType) {
            useFilterStore
              .getState()
              .setDefaultFilter(targetType, cycleStartDay);
            activeRange = useFilterStore.getState().selectedRange;
          } else if (activeRange.type === 'month') {
            useFilterStore.getState().updateCycleStartDay(cycleStartDay);
            activeRange = useFilterStore.getState().selectedRange;
          }
        }

        const dashboardRange = hasCurrentMonthData
          ? currentCycleRange
          : getLast30DaysRange();
        const isSameRange =
          activeRange.type === dashboardRange.type &&
          activeRange.startDate.getTime() ===
            dashboardRange.startDate.getTime() &&
          activeRange.endDate.getTime() === dashboardRange.endDate.getTime();
        let report;
        let dReport;

        if (isSameRange) {
          report = await AnalyticsManager.generateFullReport(
            language,
            activeRange,
            cycleStartDay,
            currency,
            currencyPrecisions,
          );
          dReport = report;
        } else {
          [report, dReport] = await Promise.all([
            AnalyticsManager.generateFullReport(
              language,
              activeRange,
              cycleStartDay,
              currency,
              currencyPrecisions,
            ),
            AnalyticsManager.generateFullReport(
              language,
              dashboardRange,
              cycleStartDay,
              currency,
              currencyPrecisions,
            ),
          ]);
        }

        if (requestId !== analyticsRequestSeq) {
          return;
        }

        set({ analyticsReport: report, dashboardReport: dReport });
        analyticsDebounceTimer = null;
        triggerWidgetUpdate();
      } catch (error) {
        console.error('refreshAnalytics Error:', error);
        analyticsDebounceTimer = null;
      }
    }, 300);
  },
});
