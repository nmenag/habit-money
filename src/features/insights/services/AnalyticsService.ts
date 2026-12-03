import { getDb } from '../../../db/schema';
import { DateRange } from '../../../utils/dateFilters';
import { isAdjustmentTransaction } from '../../../utils/transactionUtils';
import { CategoryExpense, MonthlyMetrics } from './types';

export class AnalyticsService {
  private static formatDateRange(range: DateRange) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const formatLocal = (d: Date) =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`;

    const monthStr = `${range.startDate.getFullYear()}-${pad(range.startDate.getMonth() + 1)}`;
    return {
      start: formatLocal(range.startDate),
      end: formatLocal(range.endDate),
      month: monthStr,
    };
  }

  static async getMonthlyMetrics(range: DateRange): Promise<MonthlyMetrics> {
    const db = getDb();
    const { start, end, month } = this.formatDateRange(range);

    const transactions = await db.getAllAsync<{
      type: string;
      amount: number;
      note: string;
    }>(
      `
      SELECT type, amount, note
      FROM transactions
      WHERE date >= ? AND date <= ?
    `,
      [start, end],
    );

    let income = 0;
    let expenses = 0;

    transactions.forEach((t) => {
      if (isAdjustmentTransaction(t)) {
        return;
      }
      if (t.type === 'income') {
        income += t.amount;
      } else if (t.type === 'expense') {
        expenses += t.amount;
      }
    });

    const topCategory = await db.getFirstAsync<{
      id: string;
      name: string;
      amount: number;
    }>(
      `
      SELECT c.id, c.name, SUM(t.amount) as amount
      FROM transactions t
      JOIN categories c ON t.categoryId = c.id
      WHERE t.type = 'expense'
        AND (t.note IS NULL OR t.note NOT IN ('Balance Adjustment', 'Ajuste de Saldo'))
        AND t.date >= ? AND t.date <= ?
      GROUP BY c.id
      ORDER BY amount DESC
      LIMIT 1
    `,
      [start, end],
    );

    const savings = income - expenses;
    const savingsRate = income > 0 ? (income - expenses) / income : 0;

    return {
      month,
      income,
      expenses,
      adjustments: 0,
      savings,
      savingsRate,
      topCategory: topCategory || undefined,
    };
  }

  static getCategoryExpenses(range: DateRange): Promise<CategoryExpense[]> {
    return this.getCategoryTotals(range, 'expense');
  }

  static getCategoryIncomes(range: DateRange): Promise<CategoryExpense[]> {
    return this.getCategoryTotals(range, 'income');
  }

  private static async getCategoryTotals(
    range: DateRange,
    type: 'income' | 'expense',
  ): Promise<CategoryExpense[]> {
    const db = getDb();
    const { start, end } = this.formatDateRange(range);

    const rows = await db.getAllAsync<{
      categoryId: string;
      categoryName: string;
      amount: number;
      color: string;
    }>(
      `
      SELECT
        c.id as categoryId,
        c.name as categoryName,
        SUM(t.amount) as amount,
        MAX(c.color) as color
      FROM transactions t
      JOIN categories c ON t.categoryId = c.id
      WHERE t.type = ?
        AND (t.note IS NULL OR t.note NOT IN ('Balance Adjustment', 'Ajuste de Saldo'))
        AND t.date >= ? AND t.date <= ?
      GROUP BY c.id
      ORDER BY amount DESC
    `,
      [type, start, end],
    );

    const total = rows.reduce((sum, row) => sum + row.amount, 0);

    return rows.map((row) => ({
      ...row,
      percentage: total > 0 ? (row.amount / total) * 100 : 0,
    }));
  }

  static async getSpendingDays(range: DateRange): Promise<number> {
    const db = getDb();
    const { start, end } = this.formatDateRange(range);

    const result = await db.getFirstAsync<{ count: number }>(
      `
      SELECT COUNT(DISTINCT substr(date, 1, 10)) as count
      FROM transactions
      WHERE type = 'expense'
        AND (note IS NULL OR note NOT IN ('Balance Adjustment', 'Ajuste de Saldo'))
        AND date >= ? AND date <= ?
    `,
      [start, end],
    );

    return result?.count || 0;
  }

  static async getBudgetAdherence(range: DateRange) {
    const db = getDb();
    const { start, end } = this.formatDateRange(range);

    const rows = await db.getAllAsync<{
      categoryId: string;
      categoryName: string;
      amount: number;
      spent: number;
    }>(
      `
      SELECT
        b.categoryId,
        c.name as categoryName,
        b.amount,
        COALESCE(SUM(t.amount), 0) as spent
      FROM budgets b
      JOIN categories c ON b.categoryId = c.id
      LEFT JOIN transactions t ON t.categoryId = b.categoryId
        AND t.type = 'expense'
        AND (t.note IS NULL OR t.note NOT IN ('Balance Adjustment', 'Ajuste de Saldo'))
        AND t.date >= ? AND t.date <= ?
      GROUP BY b.categoryId
    `,
      [start, end],
    );

    return rows.map((r) => ({
      ...r,
      exceeded: r.spent > r.amount,
    }));
  }
}
