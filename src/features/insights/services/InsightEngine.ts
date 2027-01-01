import {
  getTranslatedName,
  Language,
  translations,
} from '../../../i18n/translations';
import { AnalyticsReport, Insight } from './types';
import { formatCurrency } from '../../../utils/formatters';
import { CurrencyPrecisionMap } from '../../../utils/currency';
import { getLocalISOString } from '../../../utils/dateUtils';
import { calculateCategoryGrowth } from '../../../utils/categoryGrowth';

const MIN_PROJECTION_CYCLE_DAYS = 7;
const MIN_PROJECTION_SPENDING_DAYS = 3;

export class InsightEngine {
  static generateInsights(
    report: AnalyticsReport,
    language: Language,
    currency: string = 'COP',
    currencyPrecisions?: CurrencyPrecisionMap,
  ): Insight[] {
    const insights: Insight[] = [];
    const {
      currentCalendarMonth: currentMonth,
      categoryExpenses,
      previousCategoryExpenses,
    } = report;
    const t = translations[language] || translations.en;

    if (report.hasComparisonData) {
      if (report.comparisonMode === 'percentage') {
        const growth = report.expenseGrowth;
        if (growth > 10) {
          const messageTemplate = report.isCycleToDate
            ? t.insightSpentMoreCycleToDate
            : t.insightSpentMoreThanLastMonth;
          insights.push({
            id: 'monthly-comparison-warning',
            title: t.insightMonthlyComparisonTitle,
            message: messageTemplate.replace(
              '{{percentage}}',
              growth.toFixed(0),
            ),
            level: 'warning',
            category: 'comparison',
            timestamp: getLocalISOString(),
          });
        } else if (growth < 0) {
          const messageTemplate = report.isCycleToDate
            ? t.insightSpentLessCycleToDate
            : t.insightSpentLessThanLastMonth;
          insights.push({
            id: 'monthly-comparison-positive',
            title: t.insightMonthlyComparisonTitle,
            message: messageTemplate.replace(
              '{{percentage}}',
              Math.abs(growth).toFixed(0),
            ),
            level: 'positive',
            category: 'comparison',
            timestamp: getLocalISOString(),
          });
        }
      } else if (report.comparisonMode === 'absolute') {
        if (report.absoluteDifference > 0) {
          const messageTemplate = report.isCycleToDate
            ? t.spentMoreCycleToDate
            : t.spentMoreAbsolute;
          insights.push({
            id: 'monthly-comparison-warning-abs',
            title: t.insightMonthlyComparisonTitle,
            message: messageTemplate.replace(
              '{{amount}}',
              formatCurrency(
                report.absoluteDifference,
                currency,
                language,
                currencyPrecisions,
              ),
            ),
            level: 'warning',
            category: 'comparison',
            timestamp: getLocalISOString(),
          });
        } else if (report.absoluteDifference < 0) {
          const messageTemplate = report.isCycleToDate
            ? t.spentLessCycleToDate
            : t.spentLessAbsolute;
          insights.push({
            id: 'monthly-comparison-positive-abs',
            title: t.insightMonthlyComparisonTitle,
            message: messageTemplate.replace(
              '{{amount}}',
              formatCurrency(
                Math.abs(report.absoluteDifference),
                currency,
                language,
                currencyPrecisions,
              ),
            ),
            level: 'positive',
            category: 'comparison',
            timestamp: getLocalISOString(),
          });
        }
      }
    }

    if (categoryExpenses.length > 1) {
      const topCat = categoryExpenses[0];
      const translatedName = getTranslatedName(topCat.categoryName, language);
      insights.push({
        id: 'top-category',
        title: t.insightTopCategoryTitle,
        message: t.insightTopCategoryMessage
          .replace('{{percentage}}', topCat.percentage.toFixed(0))
          .replace('{{category}}', translatedName),
        level: 'info',
        category: 'spending',
        timestamp: getLocalISOString(),
      });
    }

    if (previousCategoryExpenses.length > 0) {
      let maxIncrease = 0;
      let targetCat: (typeof categoryExpenses)[0] | null = null;

      categoryExpenses.forEach((cat) => {
        const prev = previousCategoryExpenses.find(
          (p) => p.categoryId === cat.categoryId,
        );
        const growth = calculateCategoryGrowth({
          currentSpending: cat.amount,
          previousMonthTotal: prev ? prev.amount : 0,
          currencyCode: currency,
          language,
        });
        if (
          growth.status === 'normal' &&
          growth.rawGrowthPercentage !== null &&
          growth.rawGrowthPercentage > maxIncrease
        ) {
          maxIncrease = growth.rawGrowthPercentage;
          targetCat = cat;
        }
      });

      if (targetCat && maxIncrease > 15) {
        const translatedName = getTranslatedName(
          (targetCat as any).categoryName,
          language,
        );
        insights.push({
          id: 'category-growth',
          title: t.insightCategoryGrowthTitle,
          message: t.insightCategoryGrowthMessage
            .replace('{{category}}', translatedName)
            .replace('{{percentage}}', maxIncrease.toFixed(0)),
          level: 'warning',
          category: 'comparison',
          timestamp: getLocalISOString(),
        });
      }
    }

    if (currentMonth.income > 0 || currentMonth.expenses > 0) {
      if (!report.isEarlyCycle && currentMonth.income > currentMonth.expenses) {
        insights.push({
          id: 'balance-positive',
          title: t.insightBalancePositiveTitle,
          message: t.insightBalancePositiveMessage,
          level: 'positive',
          category: 'balance',
          timestamp: getLocalISOString(),
        });
      } else if (currentMonth.expenses > currentMonth.income) {
        insights.push({
          id: 'balance-negative',
          title: t.insightBalanceNegativeTitle,
          message: t.insightBalanceNegativeMessage,
          level: 'warning',
          category: 'balance',
          timestamp: getLocalISOString(),
        });
      }
    }

    const currentDay = report.cycleElapsedDays;
    const daysInCycle = report.cycleTotalDays;
    const daysInPrevCycle = report.previousCycleTotalDays;

    const prevCalendarExpenses = report.previousCalendarMonthFull.expenses;
    const prevDailyRate =
      prevCalendarExpenses > 0 && daysInPrevCycle > 0
        ? prevCalendarExpenses / daysInPrevCycle
        : 0;
    const currentDailyRate =
      currentDay > 0 ? currentMonth.expenses / currentDay : 0;

    const hasEnoughCurrentData =
      !report.isEarlyCycle &&
      currentDay >= MIN_PROJECTION_CYCLE_DAYS &&
      report.currentCycleSpendingDays >= MIN_PROJECTION_SPENDING_DAYS;
    const hasPrevData = prevDailyRate > 0;
    const hasCurrentData = currentMonth.expenses > 0;

    if (hasCurrentData && hasEnoughCurrentData && daysInCycle > 0) {
      const currentWeight = Math.min(currentDay / daysInCycle, 1);
      const prevWeight = 1 - currentWeight;

      const blendedDailyRate = hasPrevData
        ? currentDailyRate * currentWeight + prevDailyRate * prevWeight
        : currentDailyRate;

      const projection = blendedDailyRate * daysInCycle;

      insights.push({
        id: 'spending-projection',
        title: t.insightProjectionTitle,
        message: t.insightProjectionMessage.replace(
          '{{amount}}',
          formatCurrency(projection, currency, language, currencyPrecisions),
        ),
        level: 'info',
        category: 'projection',
        timestamp: getLocalISOString(),
      });
    }

    if (insights.length === 0) {
      insights.push({
        id: 'no-data',
        title: t.insightNoDataTitle,
        message: t.insightNoDataMessage,
        level: 'info',
        category: 'general',
        timestamp: getLocalISOString(),
      });
    }

    return insights.slice(0, 5);
  }
}
