import { getDb } from '../../../../db/schema';
import { DateRange } from '../../../../utils/dateFilters';
import { AnalyticsManager } from '../AnalyticsManager';
import { AnalyticsService } from '../AnalyticsService';
import { InsightEngine } from '../InsightEngine';

jest.mock('../../../../db/schema', () => ({
  getDb: jest.fn(),
}));

jest.mock('../AnalyticsService');
jest.mock('../InsightEngine');

describe('AnalyticsManager', () => {
  let mockDb: any;
  const mockDateRange: DateRange = {
    type: 'month',
    startDate: new Date(2026, 2, 1),
    endDate: new Date(2026, 2, 31),
  };

  const dummyMetrics = {
    month: '2026-03',
    income: 2000,
    expenses: 1000,
    adjustments: 0,
    savings: 1000,
    savingsRate: 0.5,
  };

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 2, 15, 12, 0, 0));
    jest.clearAllMocks();
    mockDb = {
      getFirstAsync: jest.fn(),
    };
    (getDb as jest.Mock).mockReturnValue(mockDb);

    (AnalyticsService.getMonthlyMetrics as jest.Mock).mockResolvedValue(
      dummyMetrics,
    );
    (AnalyticsService.getCategoryExpenses as jest.Mock).mockResolvedValue([
      {
        categoryId: 'c1',
        categoryName: 'Food',
        amount: 500,
        color: '#000',
        percentage: 50,
      },
    ]);
    (AnalyticsService.getCategoryIncomes as jest.Mock).mockResolvedValue([
      {
        categoryId: 'i1',
        categoryName: 'Salary',
        amount: 2000,
        color: '#22C55E',
        percentage: 100,
      },
    ]);
    (AnalyticsService.getSpendingDays as jest.Mock).mockResolvedValue(12);
    (AnalyticsService.getBudgetAdherence as jest.Mock).mockResolvedValue([]);
    (InsightEngine.generateInsights as jest.Mock).mockReturnValue([
      { id: '1', title: 'Great saving' },
    ]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('generates full analytics report for current month range', async () => {
    // 90 days of history
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 90);
    mockDb.getFirstAsync.mockResolvedValueOnce({
      date: pastDate.toISOString(),
    });

    const report = await AnalyticsManager.generateFullReport(
      'en',
      mockDateRange,
      1,
    );

    expect(report.currentMonth).toEqual(dummyMetrics);
    expect(report.previousCategoryIncomes).toHaveLength(1);
    expect(report.previousCategoryIncomes[0].categoryId).toBe('i1');
    expect(report.spendingDays).toBe(12);
    expect(report.hasEnoughHistory).toBe(true);
    expect(report.hasComparisonData).toBe(true);
    expect(report.comparisonMode).toBe('absolute');
    expect(report.insights).toHaveLength(1);
    expect(InsightEngine.generateInsights).toHaveBeenCalledWith(
      expect.anything(),
      'en',
      'COP',
      undefined,
    );
  });

  it('sets hasEnoughHistory to false if transactional history is under 60 days', async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 20);
    mockDb.getFirstAsync.mockResolvedValueOnce({
      date: pastDate.toISOString(),
    });

    const report = await AnalyticsManager.generateFullReport(
      'es',
      mockDateRange,
      1,
    );

    expect(report.hasEnoughHistory).toBe(false);
  });

  it('sets comparisonMode to none if both current and previous calendar expenses are 0', async () => {
    (AnalyticsService.getMonthlyMetrics as jest.Mock).mockResolvedValue({
      ...dummyMetrics,
      expenses: 0,
      income: 0,
    });
    mockDb.getFirstAsync.mockResolvedValueOnce(null);

    const report = await AnalyticsManager.generateFullReport(
      'en',
      mockDateRange,
      1,
    );

    expect(report.comparisonMode).toBe('none');
    expect(report.hasComparisonData).toBe(false);
  });

  it('handles custom historical date range that is not rolling or current month', async () => {
    const historicalRange: DateRange = {
      type: 'custom',
      startDate: new Date(2025, 0, 1),
      endDate: new Date(2025, 0, 31),
    };

    mockDb.getFirstAsync.mockResolvedValueOnce(null);

    const report = await AnalyticsManager.generateFullReport(
      'en',
      historicalRange,
      1,
    );

    expect(report).toBeDefined();
    expect(AnalyticsService.getMonthlyMetrics).toHaveBeenCalled();
  });

  it('sets previousCategoryIncomes to empty array for allTime range', async () => {
    const allTimeRange: DateRange = {
      type: 'allTime',
      startDate: new Date(2020, 0, 1),
      endDate: new Date(2026, 2, 31),
    };

    mockDb.getFirstAsync.mockResolvedValueOnce(null);

    const report = await AnalyticsManager.generateFullReport(
      'en',
      allTimeRange,
      1,
    );

    expect(report.previousCategoryIncomes).toEqual([]);
    expect(AnalyticsService.getCategoryIncomes).not.toHaveBeenCalled();
  });

  it('uses cycle-to-date range for previousCalendarMonth and full cycle for previousCalendarMonthFull mid-cycle', async () => {
    mockDb.getFirstAsync.mockResolvedValueOnce(null);

    const report = await AnalyticsManager.generateFullReport(
      'en',
      mockDateRange,
      1,
    );

    const calls = (AnalyticsService.getMonthlyMetrics as jest.Mock).mock.calls;
    const prevCycleToDateCall = calls[3][0] as DateRange;
    const prevFullCycleCall = calls[4][0] as DateRange;

    expect(prevCycleToDateCall.startDate).toEqual(
      new Date(2026, 1, 1, 0, 0, 0, 0),
    );
    expect(prevCycleToDateCall.endDate).toEqual(
      new Date(2026, 1, 15, 23, 59, 59, 999),
    );
    expect(prevFullCycleCall.startDate).toEqual(
      new Date(2026, 1, 1, 0, 0, 0, 0),
    );
    expect(prevFullCycleCall.endDate).toEqual(
      new Date(2026, 1, 28, 23, 59, 59, 999),
    );
    expect(report.isCycleToDate).toBe(true);
    expect(report.isEarlyCycle).toBe(false);
    expect(report.comparisonMode).toBe('absolute');
    expect(report.cycleElapsedDays).toBe(15);
    expect(report.cycleTotalDays).toBe(31);
    expect(report.previousCycleTotalDays).toBe(28);
    expect(report.currentCycleSpendingDays).toBe(12);
  });

  it('clamps shorter previous month endDate when current cycle has more elapsed days (Mar 31 vs Feb)', async () => {
    jest.setSystemTime(new Date(2026, 2, 31, 15, 0, 0));
    mockDb.getFirstAsync.mockResolvedValueOnce(null);

    await AnalyticsManager.generateFullReport('en', mockDateRange, 1);

    const calls = (AnalyticsService.getMonthlyMetrics as jest.Mock).mock.calls;
    const prevCycleToDateCall = calls[3][0] as DateRange;

    expect(prevCycleToDateCall.startDate).toEqual(
      new Date(2026, 1, 1, 0, 0, 0, 0),
    );
    expect(prevCycleToDateCall.endDate).toEqual(
      new Date(2026, 1, 28, 23, 59, 59, 999),
    );
  });

  it('sets isEarlyCycle and comparisonMode to none during first 3 days of cycle', async () => {
    jest.setSystemTime(new Date(2026, 11, 30, 11, 46, 0));
    mockDb.getFirstAsync.mockResolvedValueOnce(null);
    const dec30Range: DateRange = {
      type: 'month',
      startDate: new Date(2026, 11, 30, 0, 0, 0, 0),
      endDate: new Date(2027, 0, 29, 23, 59, 59, 999),
    };

    const report = await AnalyticsManager.generateFullReport(
      'en',
      dec30Range,
      30,
    );

    expect(report.isCycleToDate).toBe(true);
    expect(report.isEarlyCycle).toBe(true);
    expect(report.comparisonMode).toBe('none');
    expect(report.cycleElapsedDays).toBe(1);
    expect(report.cycleTotalDays).toBe(31);
    expect(report.previousCycleTotalDays).toBe(30);
  });

  it('sets isEarlyCycle and comparisonMode to none when current cycle expenses are 0', async () => {
    mockDb.getFirstAsync.mockResolvedValueOnce(null);
    (AnalyticsService.getMonthlyMetrics as jest.Mock)
      .mockResolvedValueOnce({ ...dummyMetrics, expenses: 0, income: 10337905 })
      .mockResolvedValueOnce({ ...dummyMetrics, expenses: 8378081 })
      .mockResolvedValueOnce({ ...dummyMetrics, expenses: 0, income: 10337905 })
      .mockResolvedValueOnce({ ...dummyMetrics, expenses: 4000000 })
      .mockResolvedValueOnce({ ...dummyMetrics, expenses: 8378081 });

    const report = await AnalyticsManager.generateFullReport(
      'en',
      mockDateRange,
      1,
    );

    expect(report.isCycleToDate).toBe(true);
    expect(report.isEarlyCycle).toBe(true);
    expect(report.comparisonMode).toBe('none');
    expect(report.hasComparisonData).toBe(true);
  });

  it('uses full-cycle comparison and reuses previousCalendarMonth for historical ranges', async () => {
    const historicalRange: DateRange = {
      type: 'custom',
      startDate: new Date(2025, 0, 1),
      endDate: new Date(2025, 0, 31),
    };
    mockDb.getFirstAsync.mockResolvedValueOnce(null);

    const report = await AnalyticsManager.generateFullReport(
      'en',
      historicalRange,
      1,
    );

    expect(report.isCycleToDate).toBe(false);
    expect(report.isEarlyCycle).toBe(false);
    expect(report.previousCalendarMonthFull).toEqual(
      report.previousCalendarMonth,
    );
    expect(AnalyticsService.getMonthlyMetrics).toHaveBeenCalledTimes(4);
  });
});
