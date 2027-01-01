import { getDb } from '../../../db/schema';
import { Language } from '../../../i18n/translations';
import { CurrencyPrecisionMap } from '../../../utils/currency';
import {
  DateRange,
  getLastMonthRange,
  getMonthRange,
  getPreviousPeriodRange,
} from '../../../utils/dateFilters';
import { AnalyticsService } from './AnalyticsService';
import { InsightEngine } from './InsightEngine';
import { AnalyticsReport, CategoryExpense } from './types';

const EARLY_CYCLE_DAYS = 3;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

interface ComparisonRanges {
  currentCalendarRange: DateRange;
  previousCalendarRange: DateRange;
  previousCalendarFullRange: DateRange;
  isCycleToDate: boolean;
  elapsedDays: number;
  cycleTotalDays: number;
  previousCycleTotalDays: number;
}

interface ComparisonState {
  comparisonMode: 'percentage' | 'absolute' | 'none';
  absoluteDifference: number;
  isEarlyCycle: boolean;
}

export class AnalyticsManager {
  private static countDaysInclusive(startDate: Date, endDate: Date): number {
    return Math.max(
      1,
      Math.round((endDate.getTime() - startDate.getTime() + 1) / MS_PER_DAY),
    );
  }

  private static resolveComparisonRanges(
    range: DateRange,
    cycleStartDay: number,
    now: Date,
  ): ComparisonRanges {
    const start = new Date(range.startDate);
    const isCurrentMonthOrRolling =
      range.type === 'month' ||
      range.type === 'last30Days' ||
      (start.getTime() <= now.getTime() &&
        new Date(range.endDate).getTime() >= now.getTime());

    if (isCurrentMonthOrRolling) {
      const currCycle = getMonthRange(cycleStartDay, now);
      const prevCycle = getLastMonthRange(cycleStartDay, now);
      const cycleTotalDays = this.countDaysInclusive(
        currCycle.startDate,
        currCycle.endDate,
      );
      const previousCycleTotalDays = this.countDaysInclusive(
        prevCycle.startDate,
        prevCycle.endDate,
      );
      const elapsedMs = Math.max(
        0,
        now.getTime() - currCycle.startDate.getTime(),
      );
      const elapsedDays = Math.min(
        Math.floor(elapsedMs / MS_PER_DAY) + 1,
        cycleTotalDays,
      );
      const prevMatchedDayEnd = new Date(
        prevCycle.startDate.getFullYear(),
        prevCycle.startDate.getMonth(),
        prevCycle.startDate.getDate() + (elapsedDays - 1),
        23,
        59,
        59,
        999,
      );
      const clampedPrevEndMs = Math.min(
        prevMatchedDayEnd.getTime(),
        prevCycle.endDate.getTime(),
      );
      return {
        currentCalendarRange: {
          type: 'custom',
          startDate: currCycle.startDate,
          endDate: now,
        },
        previousCalendarRange: {
          type: 'custom',
          startDate: prevCycle.startDate,
          endDate: new Date(clampedPrevEndMs),
        },
        previousCalendarFullRange: {
          type: 'custom',
          startDate: prevCycle.startDate,
          endDate: prevCycle.endDate,
        },
        isCycleToDate: true,
        elapsedDays,
        cycleTotalDays,
        previousCycleTotalDays,
      };
    }

    const targetCycle = getMonthRange(cycleStartDay, start);
    const prevCycle = getLastMonthRange(cycleStartDay, start);
    const cycleTotalDays = this.countDaysInclusive(
      targetCycle.startDate,
      targetCycle.endDate,
    );
    const previousCycleTotalDays = this.countDaysInclusive(
      prevCycle.startDate,
      prevCycle.endDate,
    );
    const previousCalendarRange: DateRange = {
      type: 'custom',
      startDate: prevCycle.startDate,
      endDate: prevCycle.endDate,
    };

    return {
      currentCalendarRange: {
        type: 'custom',
        startDate: targetCycle.startDate,
        endDate: targetCycle.endDate,
      },
      previousCalendarRange,
      previousCalendarFullRange: previousCalendarRange,
      isCycleToDate: false,
      elapsedDays: cycleTotalDays,
      cycleTotalDays,
      previousCycleTotalDays,
    };
  }

  private static resolveComparisonState(
    currentExpenses: number,
    previousExpenses: number,
    isCycleToDate: boolean,
    elapsedDays: number,
  ): ComparisonState {
    const isEarlyCycle =
      isCycleToDate &&
      (elapsedDays <= EARLY_CYCLE_DAYS || currentExpenses === 0);
    const absoluteDifference = currentExpenses - previousExpenses;
    const comparisonMode =
      isEarlyCycle || (previousExpenses === 0 && currentExpenses === 0)
        ? 'none'
        : 'absolute';

    return {
      comparisonMode,
      absoluteDifference,
      isEarlyCycle,
    };
  }

  static async generateFullReport(
    language: Language,
    range: DateRange,
    cycleStartDay: number = 1,
    currency: string = 'COP',
    currencyPrecisions?: CurrencyPrecisionMap,
  ): Promise<AnalyticsReport> {
    const currentMonth = await AnalyticsService.getMonthlyMetrics(range);
    const categoryExpenses = await AnalyticsService.getCategoryExpenses(range);
    const spendingDays = await AnalyticsService.getSpendingDays(range);
    const budgets = await AnalyticsService.getBudgetAdherence(range);

    let previousMonth = {
      month: '',
      income: 0,
      expenses: 0,
      adjustments: 0,
      savings: 0,
      savingsRate: 0,
    };
    let previousCategoryExpenses: CategoryExpense[] = [];
    let previousCategoryIncomes: CategoryExpense[] = [];

    const prevRange = getPreviousPeriodRange(range, cycleStartDay);
    if (prevRange) {
      previousMonth = await AnalyticsService.getMonthlyMetrics(prevRange);
      previousCategoryExpenses =
        await AnalyticsService.getCategoryExpenses(prevRange);
      previousCategoryIncomes =
        await AnalyticsService.getCategoryIncomes(prevRange);
    }

    const now = new Date();
    const {
      currentCalendarRange,
      previousCalendarRange,
      previousCalendarFullRange,
      isCycleToDate,
      elapsedDays,
      cycleTotalDays,
      previousCycleTotalDays,
    } = this.resolveComparisonRanges(range, cycleStartDay, now);

    const currentCalendarMonth =
      await AnalyticsService.getMonthlyMetrics(currentCalendarRange);
    const previousCalendarMonth = await AnalyticsService.getMonthlyMetrics(
      previousCalendarRange,
    );
    const previousCalendarMonthFull = isCycleToDate
      ? await AnalyticsService.getMonthlyMetrics(previousCalendarFullRange)
      : previousCalendarMonth;
    const currentCycleSpendingDays =
      await AnalyticsService.getSpendingDays(currentCalendarRange);

    const db = getDb();
    const oldestTx = await db.getFirstAsync<{ date: string }>(
      "SELECT date FROM transactions WHERE type IN ('income', 'expense') AND (note IS NULL OR note NOT IN ('Balance Adjustment', 'Ajuste de Saldo')) ORDER BY date ASC LIMIT 1",
    );
    let hasEnoughHistory = false;
    if (oldestTx && oldestTx.date) {
      const firstDate = new Date(oldestTx.date);
      const daysSinceFirst = Math.floor(
        (now.getTime() - firstDate.getTime()) / MS_PER_DAY,
      );
      hasEnoughHistory = daysSinceFirst >= 60;
    }

    const expenseGrowth = 0;
    const { comparisonMode, absoluteDifference, isEarlyCycle } =
      this.resolveComparisonState(
        currentCalendarMonth.expenses,
        previousCalendarMonth.expenses,
        isCycleToDate,
        elapsedDays,
      );

    const hasComparisonData =
      previousCalendarMonthFull.expenses > 0 ||
      previousCalendarMonthFull.income > 0;

    const report: AnalyticsReport = {
      currentMonth,
      previousMonth,
      currentCalendarMonth,
      previousCalendarMonth,
      previousCalendarMonthFull,
      categoryExpenses,
      previousCategoryExpenses,
      previousCategoryIncomes,
      budgets,
      spendingDays,
      expenseGrowth,
      hasEnoughHistory,
      hasComparisonData,
      comparisonMode,
      absoluteDifference,
      isCycleToDate,
      isEarlyCycle,
      cycleElapsedDays: elapsedDays,
      cycleTotalDays,
      previousCycleTotalDays,
      currentCycleSpendingDays,
      insights: [],
    };

    report.insights = InsightEngine.generateInsights(
      report,
      language,
      currency,
      currencyPrecisions,
    );

    return report;
  }
}
