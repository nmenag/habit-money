import { Account, Transaction } from '../store/types';
import { roundCurrency } from '../utils/transactionUtils';

export interface StatefulMockDb {
  accountsTable: Account[];
  transactionsTable: Transaction[];
  getAllSync: jest.Mock;
  getFirstSync: jest.Mock;
  runSync: jest.Mock;
  execSync: jest.Mock;
  withTransactionSync: jest.Mock;
  getAllAsync: jest.Mock;
  getFirstAsync: jest.Mock;
  seed: (accounts: Account[], transactions?: Transaction[]) => void;
}

export const createStatefulMockDb = (
  initialAccounts: Account[] = [],
  initialTransactions: Transaction[] = [],
): StatefulMockDb => {
  const state = {
    accounts: initialAccounts.map((a) => ({ ...a })),
    transactions: initialTransactions.map((t) => ({ ...t })),
  };

  const recalculateAccount = (accId: string): void => {
    const acc = state.accounts.find((a) => a.id === accId);
    if (!acc) return;
    let delta = 0;
    for (const tx of state.transactions) {
      if (tx.type === 'income' && tx.accountId === accId) {
        delta += tx.amount;
      } else if (tx.type === 'expense' && tx.accountId === accId) {
        delta -= tx.amount;
      } else if (tx.type === 'adjustment' && tx.accountId === accId) {
        delta += tx.amount;
      } else if (tx.type === 'transfer' && tx.accountId === accId) {
        delta -= tx.amount;
      } else if (tx.type === 'transfer' && tx.toAccountId === accId) {
        delta += tx.amount;
      }
    }
    acc.currentBalance = roundCurrency(
      (acc.initialBalance ?? 0) + delta,
      acc.currency,
    );
  };

  const getFirstSync = jest.fn((query: string, params: unknown[] = []) => {
    if (query.includes('FROM transactions WHERE idempotencyKey = ?')) {
      const found = state.transactions.find(
        (t) => t.idempotencyKey && t.idempotencyKey === params[0],
      );
      return found ? { id: found.id } : null;
    }
    if (query.includes('FROM transactions WHERE id = ?')) {
      const found = state.transactions.find((t) => t.id === params[0]);
      return found ? { ...found } : null;
    }
    if (query.includes('FROM accounts WHERE id = ?')) {
      const found = state.accounts.find((a) => a.id === params[0]);
      return found ? { ...found } : null;
    }
    return null;
  });

  const getAllSync = jest.fn((query: string) => {
    if (query.includes('FROM accounts')) {
      return state.accounts.map((a) => ({ ...a }));
    }
    if (query.includes('FROM transactions')) {
      return [...state.transactions]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .map((t) => ({ ...t }));
    }
    return [];
  });

  const runSync = jest.fn((query: string, params: unknown[] = []) => {
    if (query.includes('INSERT OR IGNORE INTO transactions')) {
      const id = String(params[0]);
      const idempotencyKey = (params[9] as string | null) ?? null;
      if (
        state.transactions.some(
          (t) =>
            t.id === id ||
            (idempotencyKey && t.idempotencyKey === idempotencyKey),
        )
      ) {
        return { changes: 0 };
      }
      state.transactions.push({
        id,
        type: params[1] as Transaction['type'],
        amount: Number(params[2]),
        categoryId: (params[3] as string | null) ?? null,
        accountId: String(params[4]),
        budgetId: (params[5] as string | null) ?? null,
        date: String(params[6]),
        note: (params[7] as string | null) ?? null,
        toAccountId: (params[8] as string | null) ?? null,
        idempotencyKey,
      });
      return { changes: 1 };
    }

    if (query.includes('INSERT INTO transactions')) {
      const id = String(params[0]);
      state.transactions.push({
        id,
        type: params[1] as Transaction['type'],
        amount: Number(params[2]),
        categoryId: (params[3] as string | null) ?? null,
        accountId: String(params[4]),
        budgetId: (params[5] as string | null) ?? null,
        date: String(params[6]),
        note: (params[7] as string | null) ?? null,
        toAccountId: (params[8] as string | null) ?? null,
      });
      return { changes: 1 };
    }

    if (query.includes('UPDATE transactions SET type = ?')) {
      const id = String(params[8]);
      const idx = state.transactions.findIndex((t) => t.id === id);
      if (idx === -1) return { changes: 0 };
      state.transactions[idx] = {
        ...state.transactions[idx],
        type: params[0] as Transaction['type'],
        amount: Number(params[1]),
        categoryId: (params[2] as string | null) ?? null,
        accountId: String(params[3]),
        budgetId: (params[4] as string | null) ?? null,
        date: String(params[5]),
        note: (params[6] as string | null) ?? null,
        toAccountId: (params[7] as string | null) ?? null,
      };
      return { changes: 1 };
    }

    if (
      query.includes("SET type = 'adjustment'") &&
      query.includes('accountId = toAccountId')
    ) {
      const deletedId = String(params[0]);
      let changes = 0;
      state.transactions = state.transactions.map((t) => {
        if (
          t.type === 'transfer' &&
          t.accountId === deletedId &&
          t.toAccountId
        ) {
          changes++;
          return {
            ...t,
            type: 'adjustment',
            accountId: t.toAccountId,
            toAccountId: null,
            note: t.note || 'Balance Adjustment',
          };
        }
        return t;
      });
      return { changes };
    }

    if (
      query.includes("SET type = 'adjustment'") &&
      query.includes("WHERE type = 'transfer' AND toAccountId = ?")
    ) {
      const deletedId = String(params[0]);
      let changes = 0;
      state.transactions = state.transactions.map((t) => {
        if (t.type === 'transfer' && t.toAccountId === deletedId) {
          changes++;
          return {
            ...t,
            type: 'adjustment',
            amount: -Math.abs(t.amount),
            toAccountId: null,
            note: t.note || 'Balance Adjustment',
          };
        }
        return t;
      });
      return { changes };
    }

    if (query.includes('DELETE FROM transactions WHERE id = ?')) {
      const id = String(params[0]);
      const before = state.transactions.length;
      state.transactions = state.transactions.filter((t) => t.id !== id);
      return { changes: before - state.transactions.length };
    }

    if (query.includes('SET currentBalance = ROUND(')) {
      recalculateAccount(String(params[params.length - 1]));
      return { changes: 1 };
    }

    if (query.includes('UPDATE accounts SET name = ?')) {
      const id = String(params[6]);
      const acc = state.accounts.find((a) => a.id === id);
      if (!acc) return { changes: 0 };
      acc.name = String(params[0]);
      acc.type = params[1] as Account['type'];
      acc.initialBalance = Number(params[2]);
      acc.currentBalance = Number(params[3]);
      acc.color = (params[4] as string | null) ?? null;
      acc.currency = String(params[5]);
      return { changes: 1 };
    }

    if (query.includes('DELETE FROM accounts WHERE id = ?')) {
      const id = String(params[0]);
      const before = state.accounts.length;
      state.accounts = state.accounts.filter((a) => a.id !== id);
      state.transactions = state.transactions.filter((t) => t.accountId !== id);
      return { changes: before - state.accounts.length };
    }

    return { changes: 1 };
  });

  const withTransactionSync = jest.fn((cb: () => void) => {
    const accountsSnapshot = state.accounts.map((a) => ({ ...a }));
    const txSnapshot = state.transactions.map((t) => ({ ...t }));
    try {
      cb();
    } catch (error) {
      state.accounts = accountsSnapshot;
      state.transactions = txSnapshot;
      throw error;
    }
  });

  return {
    get accountsTable() {
      return state.accounts;
    },
    get transactionsTable() {
      return state.transactions;
    },
    getAllSync,
    getFirstSync,
    runSync,
    execSync: jest.fn(),
    withTransactionSync,
    getAllAsync: jest.fn().mockResolvedValue([]),
    getFirstAsync: jest.fn().mockResolvedValue(null),
    seed: (accounts: Account[], transactions: Transaction[] = []) => {
      state.accounts = accounts.map((a) => ({ ...a }));
      state.transactions = transactions.map((t) => ({ ...t }));
    },
  };
};
