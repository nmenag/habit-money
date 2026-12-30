export type InsightLevel = 'info' | 'positive' | 'warning' | 'critical';

export interface Insight {
  id: string;
  title: string;
  message: string;
  level: InsightLevel;
  category: string;
  recommendation?: string;
  timestamp: string;
}

export interface MonthlyMetrics {
  month: string;
  income: number;
  expenses: number;
  adjustments: number;
  savings: number;
  savingsRate: number;
  topCategory?: {
    id: string;
    name: string;
    amount: number;
  };
}

export interface CategoryExpense {
  categoryId: string;
  categoryName: string;
  amount: number;
  percentage: number;
  color: string;
}

export interface AnalyticsReport {
  currentMonth: MonthlyMetrics;
  previousMonth: MonthlyMetrics;
  currentCalendarMonth: MonthlyMetrics;
  previousCalendarMonth: MonthlyMetrics;
  previousCalendarMonthFull: MonthlyMetrics;
  categoryExpenses: CategoryExpense[];
  previousCategoryExpenses: CategoryExpense[];
  previousCategoryIncomes: CategoryExpense[];
  budgets: {
    categoryId: string;
    categoryName: string;
    amount: number;
    spent: number;
    exceeded: boolean;
  }[];
  spendingDays: number;
  expenseGrowth: number;
  hasEnoughHistory: boolean;
  hasComparisonData: boolean;
  comparisonMode: 'percentage' | 'absolute' | 'none';
  absoluteDifference: number;
  isCycleToDate: boolean;
  isEarlyCycle: boolean;
  cycleElapsedDays: number;
  cycleTotalDays: number;
  previousCycleTotalDays: number;
  currentCycleSpendingDays: number;
  insights: Insight[];
}
