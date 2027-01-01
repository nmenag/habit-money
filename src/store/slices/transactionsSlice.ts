import type { SQLiteDatabase } from 'expo-sqlite';
import { StateCreator } from 'zustand';
import { getDb } from '../../db/schema';
import { Account, Budget, Transaction, TransactionType } from '../types';
import type { AppStore } from '../useStore';
import { ProductAnalyticsService } from '../../services/ProductAnalyticsService';
import { getStoragePrecision } from '../../utils/currency';
import {
  buildConvertedAdjustmentTransaction,
  canConvertAdjustmentTo,
  ConvertAdjustmentInput,
  getAdjustmentSignedAmount,
  isAdjustmentTransaction,
  roundCurrency,
  sanitizeConvertedNote,
} from '../../utils/transactionUtils';

export interface TransactionsSlice {
  transactions: Transaction[];
  loadTransactions: (limit?: number) => void;
  loadFullData: () => void;
  addTransaction: (transaction: Transaction) => void;
  editTransaction: (transaction: Transaction) => void;
  convertAdjustmentTransaction: (
    input: ConvertAdjustmentInput,
  ) => Transaction | null;
  deleteTransaction: (
    id: string,
    accountId: string,
    amount: number,
    type: TransactionType,
  ) => void;
}

const recalculateAccountsInDb = (
  db: SQLiteDatabase,
  accountIds: (string | null | undefined)[],
): Account[] => {
  const uniqueIds = Array.from(
    new Set(accountIds.filter((id): id is string => Boolean(id))),
  );
  const updatedAccounts: Account[] = [];

  for (const accId of uniqueIds) {
    const accRow = db.getFirstSync<{ currency?: string }>(
      'SELECT currency FROM accounts WHERE id = ?',
      [accId],
    );
    const precision = getStoragePrecision(accRow?.currency || 'COP');

    db.runSync(
      `UPDATE accounts
       SET currentBalance = ROUND(
         initialBalance + COALESCE((
           SELECT SUM(
             CASE
               WHEN type = 'income' AND accountId = accounts.id THEN amount
               WHEN type = 'expense' AND accountId = accounts.id THEN -amount
               WHEN type = 'adjustment' AND accountId = accounts.id THEN amount
               WHEN type = 'transfer' AND accountId = accounts.id THEN -amount
               WHEN type = 'transfer' AND toAccountId = accounts.id THEN amount
               ELSE 0
             END
           )
           FROM transactions
           WHERE accountId = accounts.id OR toAccountId = accounts.id
         ), 0),
         ?
       )
       WHERE id = ?`,
      [precision, accId],
    );

    const row = db.getFirstSync<Account>(
      'SELECT id, name, type, initialBalance, currentBalance, color, currency, displayOrder, isArchived FROM accounts WHERE id = ?',
      [accId],
    );
    if (row) {
      updatedAccounts.push({ ...row, isArchived: Boolean(row.isArchived) });
    }
  }

  return updatedAccounts;
};

const resolveAccountCurrency = (
  db: SQLiteDatabase,
  accountId: string,
  accounts: Account[],
): string | undefined => {
  const inMemory = accounts.find((a) => a.id === accountId)?.currency;
  if (inMemory) {
    return inMemory;
  }
  const row = db.getFirstSync<{ currency?: string }>(
    'SELECT currency FROM accounts WHERE id = ?',
    [accountId],
  );
  return row?.currency;
};

const mergeUpdatedAccounts = (
  current: Account[],
  updated: Account[],
): Account[] => {
  if (updated.length === 0) {
    return current;
  }
  const map = new Map(updated.map((acc) => [acc.id, acc]));
  return current.map((acc) => map.get(acc.id) ?? acc);
};

const sortTransactionsDesc = (items: Transaction[]): Transaction[] => {
  return [...items].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
};

export const createTransactionsSlice: StateCreator<
  AppStore,
  [],
  [],
  TransactionsSlice
> = (set, get) => ({
  transactions: [],

  loadTransactions: (limit = 1000) => {
    const db = getDb();
    const transactions = db.getAllSync<Transaction>(
      `SELECT id, type, amount, categoryId, accountId, budgetId, date, note, toAccountId, idempotencyKey FROM transactions ORDER BY date DESC LIMIT ${limit}`,
    );
    set({ transactions });
  },

  loadFullData: () => {
    const db = getDb();
    const transactions = db.getAllSync<Transaction>(
      'SELECT id, type, amount, categoryId, accountId, budgetId, date, note, toAccountId, idempotencyKey FROM transactions ORDER BY date DESC',
    );
    const budgets = db.getAllSync<Budget>(
      'SELECT id, name, amount, color, categoryId, displayOrder FROM budgets ORDER BY displayOrder ASC, id ASC',
    );
    set({ transactions, budgets });
    get().refreshAnalytics();
  },

  addTransaction: (transaction) => {
    if (!transaction.accountId) {
      console.error('addTransaction: Missing accountId');
      return;
    }
    if (transaction.type !== 'adjustment' && transaction.amount <= 0) {
      console.error('addTransaction: Amount must be positive');
      return;
    }
    if (
      transaction.type === 'transfer' &&
      (!transaction.toAccountId ||
        transaction.accountId === transaction.toAccountId)
    ) {
      console.error('addTransaction: Invalid transfer destination account');
      return;
    }

    const db = getDb();
    const accountCurrency = resolveAccountCurrency(
      db,
      transaction.accountId,
      get().accounts,
    );
    const normalizedTx: Transaction = {
      ...transaction,
      amount: roundCurrency(transaction.amount, accountCurrency),
      categoryId: transaction.categoryId ?? null,
      budgetId: transaction.budgetId ?? null,
      note: transaction.note ?? null,
      toAccountId: transaction.toAccountId ?? null,
      idempotencyKey: transaction.idempotencyKey ?? null,
    };

    let inserted = false;
    let updatedAccounts: Account[] = [];

    db.withTransactionSync(() => {
      if (normalizedTx.idempotencyKey) {
        const existingByKey = db.getFirstSync<{ id: string }>(
          'SELECT id FROM transactions WHERE idempotencyKey = ?',
          [normalizedTx.idempotencyKey],
        );
        if (existingByKey) {
          return;
        }
      }

      const result = db.runSync(
        'INSERT OR IGNORE INTO transactions (id, type, amount, categoryId, accountId, budgetId, date, note, toAccountId, idempotencyKey) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          normalizedTx.id ?? '',
          normalizedTx.type ?? '',
          normalizedTx.amount ?? 0,
          normalizedTx.categoryId ?? null,
          normalizedTx.accountId ?? '',
          normalizedTx.budgetId ?? null,
          normalizedTx.date ?? '',
          normalizedTx.note ?? null,
          normalizedTx.toAccountId ?? null,
          normalizedTx.idempotencyKey ?? null,
        ],
      );

      if (
        result &&
        typeof result.changes === 'number' &&
        result.changes === 0
      ) {
        return;
      }

      inserted = true;
      updatedAccounts = recalculateAccountsInDb(db, [
        normalizedTx.accountId,
        normalizedTx.toAccountId,
      ]);
    });

    if (!inserted) {
      return;
    }

    const isFirstTransaction = get().transactions.length === 0;
    if (isFirstTransaction) {
      ProductAnalyticsService.logFirstTransactionCreated().catch(() => {});
    }
    ProductAnalyticsService.logTransactionCreated(
      normalizedTx.type || 'expense',
    ).catch(() => {});

    set((state) => ({
      transactions: sortTransactionsDesc([normalizedTx, ...state.transactions]),
      accounts: mergeUpdatedAccounts(state.accounts, updatedAccounts),
    }));

    get().refreshAnalytics();
  },

  editTransaction: (transaction) => {
    if (!transaction.accountId) {
      console.error('editTransaction: Missing accountId');
      return;
    }
    if (transaction.type !== 'adjustment' && transaction.amount <= 0) {
      console.error('editTransaction: Amount must be positive');
      return;
    }
    if (
      transaction.type === 'transfer' &&
      (!transaction.toAccountId ||
        transaction.accountId === transaction.toAccountId)
    ) {
      console.error('editTransaction: Invalid transfer destination account');
      return;
    }

    const db = getDb();
    let normalizedTransaction: Transaction | null = null;
    let updatedAccounts: Account[] = [];

    try {
      db.withTransactionSync(() => {
        const oldTransaction = db.getFirstSync<Transaction>(
          'SELECT id, type, amount, categoryId, accountId, budgetId, date, note, toAccountId, idempotencyKey FROM transactions WHERE id = ?',
          [transaction.id],
        );
        if (!oldTransaction) {
          console.error(
            'editTransaction: Old transaction not found',
            transaction.id,
          );
          return;
        }

        const isConvertingFromAdjustment =
          isAdjustmentTransaction(oldTransaction) &&
          (transaction.type === 'income' || transaction.type === 'expense') &&
          !isAdjustmentTransaction(transaction);

        if (
          isConvertingFromAdjustment &&
          (transaction.type === 'income' || transaction.type === 'expense')
        ) {
          if (!canConvertAdjustmentTo(oldTransaction, transaction.type)) {
            console.error(
              'editTransaction: Invalid adjustment conversion direction',
              oldTransaction.id,
            );
            return;
          }
        }

        const targetAccountCurrency = resolveAccountCurrency(
          db,
          transaction.accountId,
          get().accounts,
        );

        normalizedTransaction = isConvertingFromAdjustment
          ? {
              ...transaction,
              accountId: oldTransaction.accountId,
              amount: roundCurrency(
                Math.abs(oldTransaction.amount),
                resolveAccountCurrency(
                  db,
                  oldTransaction.accountId,
                  get().accounts,
                ),
              ),
              note: sanitizeConvertedNote(transaction.note),
              toAccountId: null,
            }
          : {
              ...transaction,
              amount: roundCurrency(transaction.amount, targetAccountCurrency),
              categoryId: transaction.categoryId ?? null,
              budgetId: transaction.budgetId ?? null,
              note: transaction.note ?? null,
              toAccountId:
                transaction.type === 'transfer'
                  ? (transaction.toAccountId ?? null)
                  : null,
            };

        db.runSync(
          'UPDATE transactions SET type = ?, amount = ?, categoryId = ?, accountId = ?, budgetId = ?, date = ?, note = ?, toAccountId = ? WHERE id = ?',
          [
            normalizedTransaction.type ?? '',
            normalizedTransaction.amount ?? 0,
            normalizedTransaction.categoryId ?? null,
            normalizedTransaction.accountId ?? '',
            normalizedTransaction.budgetId ?? null,
            normalizedTransaction.date ?? '',
            normalizedTransaction.note ?? null,
            normalizedTransaction.toAccountId ?? null,
            normalizedTransaction.id ?? '',
          ],
        );

        updatedAccounts = recalculateAccountsInDb(db, [
          oldTransaction.accountId,
          oldTransaction.toAccountId,
          normalizedTransaction.accountId,
          normalizedTransaction.toAccountId,
        ]);
      });

      if (!normalizedTransaction) {
        return;
      }

      const savedTx: Transaction = normalizedTransaction;

      ProductAnalyticsService.logTransactionUpdated(
        savedTx.type || 'expense',
      ).catch(() => {});

      set((state) => {
        const existsInMemory = state.transactions.some(
          (t) => t.id === savedTx.id,
        );
        const updatedTransactions = existsInMemory
          ? sortTransactionsDesc(
              state.transactions.map((t) =>
                t.id === savedTx.id ? savedTx : t,
              ),
            )
          : state.transactions;

        return {
          accounts: mergeUpdatedAccounts(state.accounts, updatedAccounts),
          transactions: updatedTransactions,
        };
      });

      get().refreshAnalytics();
    } catch (error) {
      console.error('editTransaction Error:', error);
      throw error;
    }
  },

  convertAdjustmentTransaction: (input) => {
    const db = getDb();
    let convertedTx: Transaction | null = null;
    let updatedAccounts: Account[] = [];

    db.withTransactionSync(() => {
      const existingTx = db.getFirstSync<Transaction>(
        'SELECT id, type, amount, categoryId, accountId, budgetId, date, note, toAccountId, idempotencyKey FROM transactions WHERE id = ?',
        [input.id],
      );
      if (!existingTx) {
        console.error(
          'convertAdjustmentTransaction: Transaction not found',
          input.id,
        );
        return;
      }

      if (!isAdjustmentTransaction(existingTx)) {
        console.error(
          'convertAdjustmentTransaction: Transaction is not an adjustment',
          input.id,
        );
        return;
      }

      const hasOverride =
        input.amount !== undefined || input.accountId !== undefined;

      if (
        !hasOverride &&
        !canConvertAdjustmentTo(existingTx, input.targetType)
      ) {
        console.error(
          'convertAdjustmentTransaction: Invalid conversion target type',
          input.targetType,
        );
        return;
      }

      if (hasOverride) {
        const targetAccId = input.accountId || existingTx.accountId;
        const targetAccCurrency = resolveAccountCurrency(
          db,
          targetAccId,
          get().accounts,
        );
        const resolvedAmount = roundCurrency(
          Math.abs(input.amount ?? getAdjustmentSignedAmount(existingTx)),
          targetAccCurrency,
        );
        if (resolvedAmount <= 0) {
          console.error(
            'convertAdjustmentTransaction: Invalid conversion amount',
            input.amount,
          );
          return;
        }
        const resolvedNote =
          input.note !== undefined
            ? sanitizeConvertedNote(input.note)
            : sanitizeConvertedNote(existingTx.note);
        convertedTx = {
          id: existingTx.id,
          type: input.targetType,
          amount: resolvedAmount,
          categoryId: input.categoryId ?? null,
          accountId: input.accountId || existingTx.accountId,
          budgetId:
            input.targetType === 'expense' ? (input.budgetId ?? null) : null,
          date: input.date || existingTx.date,
          note: resolvedNote,
          toAccountId: null,
        };
      } else {
        convertedTx = buildConvertedAdjustmentTransaction(existingTx, input);
      }

      db.runSync(
        'UPDATE transactions SET type = ?, amount = ?, categoryId = ?, accountId = ?, budgetId = ?, date = ?, note = ?, toAccountId = ? WHERE id = ?',
        [
          convertedTx.type,
          convertedTx.amount,
          convertedTx.categoryId ?? null,
          convertedTx.accountId,
          convertedTx.budgetId ?? null,
          convertedTx.date,
          convertedTx.note ?? null,
          null,
          convertedTx.id,
        ],
      );

      updatedAccounts = recalculateAccountsInDb(db, [
        existingTx.accountId,
        convertedTx.accountId,
      ]);
    });

    if (!convertedTx) {
      return null;
    }

    const savedConvertedTx: Transaction = convertedTx;

    ProductAnalyticsService.logTransactionUpdated(savedConvertedTx.type).catch(
      () => {},
    );

    set((state) => {
      const existsInMemory = state.transactions.some(
        (t) => t.id === savedConvertedTx.id,
      );
      return {
        accounts: mergeUpdatedAccounts(state.accounts, updatedAccounts),
        transactions: existsInMemory
          ? sortTransactionsDesc(
              state.transactions.map((t) =>
                t.id === savedConvertedTx.id ? savedConvertedTx : t,
              ),
            )
          : state.transactions,
      };
    });

    get().refreshAnalytics();
    return savedConvertedTx;
  },

  deleteTransaction: (id, _accountId, _amount, _type) => {
    const db = getDb();
    let deletedTx: Transaction | null = null;
    let updatedAccounts: Account[] = [];

    db.withTransactionSync(() => {
      const existing = db.getFirstSync<Transaction>(
        'SELECT id, type, amount, categoryId, accountId, budgetId, date, note, toAccountId, idempotencyKey FROM transactions WHERE id = ?',
        [id],
      );
      if (!existing) {
        return;
      }

      const result = db.runSync('DELETE FROM transactions WHERE id = ?', [
        id ?? null,
      ]);
      if (
        result &&
        typeof result.changes === 'number' &&
        result.changes === 0
      ) {
        return;
      }

      deletedTx = existing;
      updatedAccounts = recalculateAccountsInDb(db, [
        existing.accountId,
        existing.toAccountId,
      ]);
    });

    if (!deletedTx) {
      return;
    }

    const removedTx: Transaction = deletedTx;

    ProductAnalyticsService.logTransactionDeleted(
      removedTx.type || 'expense',
    ).catch(() => {});

    set((state) => ({
      transactions: state.transactions.filter((t) => t.id !== id),
      accounts: mergeUpdatedAccounts(state.accounts, updatedAccounts),
    }));

    get().refreshAnalytics();
  },
});
