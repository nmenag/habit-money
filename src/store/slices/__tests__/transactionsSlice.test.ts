import { createStore } from 'zustand';
import {
  createTransactionsSlice,
  TransactionsSlice,
} from '../transactionsSlice';
import { getDb } from '../../../db/schema';
import { ProductAnalyticsService } from '../../../services/ProductAnalyticsService';
import { Account, Transaction } from '../../types';
import {
  createStatefulMockDb,
  StatefulMockDb,
} from '../../../__integration__/mockSqliteDb';

jest.mock('../../../db/schema', () => ({
  getDb: jest.fn(),
}));

jest.mock('../../../services/ProductAnalyticsService', () => ({
  ProductAnalyticsService: {
    logFirstTransactionCreated: jest.fn().mockResolvedValue(undefined),
    logTransactionCreated: jest.fn().mockResolvedValue(undefined),
    logTransactionUpdated: jest.fn().mockResolvedValue(undefined),
    logTransactionDeleted: jest.fn().mockResolvedValue(undefined),
  },
}));

describe('transactionsSlice', () => {
  let mockDb: StatefulMockDb;
  let store: any;
  let mockRefreshAnalytics: jest.Mock;
  let mockLoadData: jest.Mock;

  const baseAcc1: Account = {
    id: 'acc1',
    name: 'Checking',
    type: 'bank',
    initialBalance: 1000,
    currentBalance: 1000,
    currency: 'COP',
    displayOrder: 1,
  };

  const baseAcc2: Account = {
    id: 'acc2',
    name: 'Savings',
    type: 'bank',
    initialBalance: 500,
    currentBalance: 500,
    currency: 'COP',
    displayOrder: 2,
  };

  beforeEach(() => {
    mockRefreshAnalytics = jest.fn();
    mockLoadData = jest.fn();

    mockDb = createStatefulMockDb([baseAcc1, baseAcc2]);
    (getDb as jest.Mock).mockReturnValue(mockDb);

    store = createStore<TransactionsSlice>()((set, get, api) => ({
      accounts: [{ ...baseAcc1 }, { ...baseAcc2 }],
      budgets: [] as any[],
      refreshAnalytics: mockRefreshAnalytics,
      loadData: mockLoadData,
      ...createTransactionsSlice(set as any, get as any, api as any),
    }));
  });

  it('loads transactions with default and custom limit', () => {
    mockDb.getAllSync.mockReturnValueOnce([{ id: 't1' }]);

    store.getState().loadTransactions();
    expect(mockDb.getAllSync).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT 1000'),
    );
    expect(store.getState().transactions).toHaveLength(1);

    mockDb.getAllSync.mockReturnValueOnce([{ id: 't1' }]);
    store.getState().loadTransactions(50);
    expect(mockDb.getAllSync).toHaveBeenCalledWith(
      expect.stringContaining('LIMIT 50'),
    );
  });

  it('loads full transactions and budgets data and refreshes analytics', () => {
    mockDb.getAllSync
      .mockReturnValueOnce([{ id: 'tx1' }])
      .mockReturnValueOnce([{ id: 'b1' }]);

    store.getState().loadFullData();

    expect(store.getState().transactions).toHaveLength(1);
    expect(store.getState().budgets).toHaveLength(1);
    expect(mockRefreshAnalytics).toHaveBeenCalled();
  });

  describe('addTransaction', () => {
    it('adds expense transaction, reduces account balance, and updates state', () => {
      const newTx: Transaction = {
        id: 'tx1',
        type: 'expense',
        amount: 200,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-15T12:00:00.000',
      };

      store.getState().addTransaction(newTx);

      expect(
        ProductAnalyticsService.logTransactionCreated,
      ).toHaveBeenCalledWith('expense');
      expect(mockDb.withTransactionSync).toHaveBeenCalled();
      expect(mockDb.runSync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT OR IGNORE INTO transactions'),
        expect.any(Array),
      );
      expect(store.getState().accounts[0].currentBalance).toBe(800);
      expect(store.getState().transactions).toHaveLength(1);
      expect(mockRefreshAnalytics).toHaveBeenCalled();
    });

    it('adds income transaction and increases account balance', () => {
      const tx: Transaction = {
        id: 'tx_inc',
        type: 'income',
        amount: 300,
        categoryId: 'c1',
        accountId: 'acc1',
        date: '2026-05-16T12:00:00.000',
      };

      store.getState().addTransaction(tx);

      expect(store.getState().accounts[0].currentBalance).toBe(1300);
    });

    it('adds transfer transaction updating both source and destination accounts', () => {
      const tx: Transaction = {
        id: 'tx_trans',
        type: 'transfer',
        amount: 150,
        categoryId: null,
        accountId: 'acc1',
        toAccountId: 'acc2',
        date: '2026-05-17T12:00:00.000',
      };

      store.getState().addTransaction(tx);

      expect(store.getState().accounts[0].currentBalance).toBe(850);
      expect(store.getState().accounts[1].currentBalance).toBe(650);
    });

    it('adds positive adjustment transaction and increases account balance', () => {
      const tx: Transaction = {
        id: 'tx_adj_pos',
        type: 'adjustment',
        amount: 250,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-18T12:00:00.000',
        note: 'Balance Adjustment',
      };

      store.getState().addTransaction(tx);

      expect(store.getState().accounts[0].currentBalance).toBe(1250);
      expect(store.getState().transactions[0].type).toBe('adjustment');
    });

    it('adds negative adjustment transaction and decreases account balance', () => {
      const tx: Transaction = {
        id: 'tx_adj_neg',
        type: 'adjustment',
        amount: -350,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-18T12:00:00.000',
        note: 'Balance Adjustment',
      };

      store.getState().addTransaction(tx);

      expect(store.getState().accounts[0].currentBalance).toBe(650);
      expect(store.getState().transactions[0].amount).toBe(-350);
    });

    it('ignores duplicate transaction submissions sharing the same id or idempotencyKey', () => {
      const tx: Transaction = {
        id: 'tx_dup_1',
        idempotencyKey: 'op-123',
        type: 'expense',
        amount: 200,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-18T12:00:00.000',
      };

      store.getState().addTransaction(tx);
      store.getState().addTransaction({ ...tx, id: 'tx_dup_2' });

      expect(store.getState().transactions).toHaveLength(1);
      expect(store.getState().accounts[0].currentBalance).toBe(800);
    });

    it('rejects non-positive amounts for standard transactions and self-transfers', () => {
      const errorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      store.getState().addTransaction({
        id: 'tx_zero',
        type: 'expense',
        amount: 0,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-18T12:00:00.000',
      });

      store.getState().addTransaction({
        id: 'tx_self_xfer',
        type: 'transfer',
        amount: 100,
        categoryId: null,
        accountId: 'acc1',
        toAccountId: 'acc1',
        date: '2026-05-18T12:00:00.000',
      });

      expect(store.getState().transactions).toHaveLength(0);
      expect(store.getState().accounts[0].currentBalance).toBe(1000);
      errorSpy.mockRestore();
    });
  });

  describe('editTransaction', () => {
    it('returns early with error if transaction does not exist', () => {
      const errorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      store.getState().editTransaction({
        id: 'missing',
        type: 'expense',
        amount: 50,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-10T00:00:00.000',
      });
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Old transaction not found'),
        'missing',
      );
      errorSpy.mockRestore();
    });

    it('edits standard expense transaction and applies delta exactly once', () => {
      const oldTx: Transaction = {
        id: 'tx1',
        type: 'expense',
        amount: 100,
        categoryId: 'c1',
        accountId: 'acc1',
        date: '2026-05-10T00:00:00.000',
      };
      store.getState().addTransaction(oldTx);
      expect(store.getState().accounts[0].currentBalance).toBe(900);

      const updatedTx: Transaction = {
        ...oldTx,
        amount: 150,
      };

      store.getState().editTransaction(updatedTx);

      expect(
        ProductAnalyticsService.logTransactionUpdated,
      ).toHaveBeenCalledWith('expense');
      expect(store.getState().accounts[0].currentBalance).toBe(850);
      expect(mockDb.accountsTable[0].currentBalance).toBe(850);
      expect(mockLoadData).not.toHaveBeenCalled();
      expect(mockRefreshAnalytics).toHaveBeenCalled();
    });

    it('edits transfer transaction and updates balances across both accounts', () => {
      const oldTx: Transaction = {
        id: 'tx_trans',
        type: 'transfer',
        amount: 100,
        categoryId: null,
        accountId: 'acc1',
        toAccountId: 'acc2',
        date: '2026-05-10T00:00:00.000',
      };
      store.getState().addTransaction(oldTx);

      const updatedTx: Transaction = {
        ...oldTx,
        amount: 200,
      };

      store.getState().editTransaction(updatedTx);
      expect(store.getState().accounts[0].currentBalance).toBe(800);
      expect(store.getState().accounts[1].currentBalance).toBe(700);
    });

    it('edits income transaction and updates balance accordingly', () => {
      const oldTx: Transaction = {
        id: 'tx_inc',
        type: 'income',
        amount: 200,
        categoryId: 'c1',
        accountId: 'acc1',
        date: '2026-05-10T00:00:00.000',
      };
      store.getState().addTransaction(oldTx);

      store.getState().editTransaction({ ...oldTx, amount: 300 });
      expect(store.getState().accounts[0].currentBalance).toBe(1300);
    });

    it('edits adjustment transaction and recalculates account balance', () => {
      const oldTx: Transaction = {
        id: 'tx_adj',
        type: 'adjustment',
        amount: 200,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-10T00:00:00.000',
        note: 'Balance Adjustment',
      };
      store.getState().addTransaction(oldTx);
      expect(store.getState().accounts[0].currentBalance).toBe(1200);

      store.getState().editTransaction({ ...oldTx, amount: -100 });

      expect(store.getState().accounts[0].currentBalance).toBe(900);
      expect(store.getState().transactions[0].amount).toBe(-100);
    });

    it('throws error and logs when database transaction fails during edit', () => {
      const tx: Transaction = {
        id: 'tx1',
        type: 'expense',
        amount: 100,
        categoryId: 'c1',
        accountId: 'acc1',
        date: '2026-05-10T00:00:00.000',
      };
      store.getState().addTransaction(tx);
      mockDb.withTransactionSync.mockImplementationOnce(() => {
        throw new Error('Lock timeout');
      });

      const errorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      expect(() => store.getState().editTransaction(tx)).toThrow(
        'Lock timeout',
      );
      expect(errorSpy).toHaveBeenCalled();
      errorSpy.mockRestore();
    });
  });

  describe('deleteTransaction', () => {
    it('deletes expense transaction and rolls back account balance', () => {
      const tx: Transaction = {
        id: 'tx1',
        type: 'expense',
        amount: 200,
        categoryId: 'c1',
        accountId: 'acc1',
        date: '2026-05-10T00:00:00.000',
      };
      store.getState().addTransaction(tx);
      expect(store.getState().accounts[0].currentBalance).toBe(800);

      store.getState().deleteTransaction('tx1', 'acc1', 200, 'expense');

      expect(
        ProductAnalyticsService.logTransactionDeleted,
      ).toHaveBeenCalledWith('expense');
      expect(mockDb.runSync).toHaveBeenCalledWith(
        'DELETE FROM transactions WHERE id = ?',
        ['tx1'],
      );
      expect(store.getState().accounts[0].currentBalance).toBe(1000);
      expect(store.getState().transactions).toHaveLength(0);
      expect(mockRefreshAnalytics).toHaveBeenCalled();
    });

    it('is strictly idempotent when called twice for the same transaction id', () => {
      const tx: Transaction = {
        id: 'tx_double_del',
        type: 'expense',
        amount: 200,
        categoryId: 'c1',
        accountId: 'acc1',
        date: '2026-05-10T00:00:00.000',
      };
      store.getState().addTransaction(tx);
      expect(store.getState().accounts[0].currentBalance).toBe(800);

      store
        .getState()
        .deleteTransaction('tx_double_del', 'acc1', 200, 'expense');
      store
        .getState()
        .deleteTransaction('tx_double_del', 'acc1', 200, 'expense');

      expect(store.getState().accounts[0].currentBalance).toBe(1000);
      expect(mockDb.accountsTable[0].currentBalance).toBe(1000);
      expect(store.getState().transactions).toHaveLength(0);
    });

    it('deletes transfer transaction and restores balances on both accounts even when absent from memory', () => {
      const tx: Transaction = {
        id: 'tx_trans',
        type: 'transfer',
        amount: 300,
        categoryId: null,
        accountId: 'acc1',
        toAccountId: 'acc2',
        date: '2026-01-10T00:00:00.000',
      };
      store.getState().addTransaction(tx);
      store.setState({ transactions: [] });

      store.getState().deleteTransaction('tx_trans', 'acc1', 300, 'transfer');

      expect(store.getState().accounts[0].currentBalance).toBe(1000);
      expect(store.getState().accounts[1].currentBalance).toBe(500);
    });

    it('deletes positive and negative adjustment transactions and reverses account balance', () => {
      const posAdj: Transaction = {
        id: 'tx_adj_1',
        type: 'adjustment',
        amount: 400,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-10T00:00:00.000',
      };
      const negAdj: Transaction = {
        id: 'tx_adj_2',
        type: 'adjustment',
        amount: -150,
        categoryId: null,
        accountId: 'acc2',
        date: '2026-05-10T00:00:00.000',
      };
      store.getState().addTransaction(posAdj);
      store.getState().addTransaction(negAdj);
      expect(store.getState().accounts[0].currentBalance).toBe(1400);
      expect(store.getState().accounts[1].currentBalance).toBe(350);

      store.getState().deleteTransaction('tx_adj_1', 'acc1', 400, 'adjustment');
      expect(store.getState().accounts[0].currentBalance).toBe(1000);

      store
        .getState()
        .deleteTransaction('tx_adj_2', 'acc2', -150, 'adjustment');
      expect(store.getState().accounts[1].currentBalance).toBe(500);
      expect(store.getState().transactions).toHaveLength(0);
    });
  });

  describe('convertAdjustmentTransaction', () => {
    it('converts a negative adjustment to an expense without changing the account balance', () => {
      const negAdj: Transaction = {
        id: 'tx_adj_neg',
        type: 'adjustment',
        amount: -300,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-10T10:00:00.000',
        note: 'Balance Adjustment',
      };
      store.getState().addTransaction(negAdj);
      expect(store.getState().accounts[0].currentBalance).toBe(700);

      const converted = store.getState().convertAdjustmentTransaction({
        id: 'tx_adj_neg',
        targetType: 'expense',
        categoryId: 'cat-food',
        budgetId: 'bud-food',
        date: '2026-05-12T10:00:00.000',
        note: 'Groceries',
      });

      expect(converted).not.toBeNull();
      expect(converted?.id).toBe('tx_adj_neg');
      expect(converted?.type).toBe('expense');
      expect(converted?.amount).toBe(300);
      expect(converted?.accountId).toBe('acc1');
      expect(converted?.categoryId).toBe('cat-food');
      expect(converted?.budgetId).toBe('bud-food');
      expect(converted?.date).toBe('2026-05-12T10:00:00.000');
      expect(converted?.note).toBe('Groceries');

      expect(store.getState().transactions).toHaveLength(1);
      expect(store.getState().transactions[0].type).toBe('expense');
      expect(store.getState().accounts[0].currentBalance).toBe(700);
      expect(mockRefreshAnalytics).toHaveBeenCalled();
    });

    it('converts a positive adjustment to an income without changing the account balance', () => {
      const posAdj: Transaction = {
        id: 'tx_adj_pos',
        type: 'adjustment',
        amount: 500,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-10T10:00:00.000',
        note: 'Balance Adjustment',
      };
      store.getState().addTransaction(posAdj);
      expect(store.getState().accounts[0].currentBalance).toBe(1500);

      const converted = store.getState().convertAdjustmentTransaction({
        id: 'tx_adj_pos',
        targetType: 'income',
        categoryId: 'cat-salary',
        date: '2026-05-11T10:00:00.000',
        note: 'Freelance payout',
      });

      expect(converted).not.toBeNull();
      expect(converted?.id).toBe('tx_adj_pos');
      expect(converted?.type).toBe('income');
      expect(converted?.amount).toBe(500);
      expect(converted?.accountId).toBe('acc1');
      expect(converted?.categoryId).toBe('cat-salary');
      expect(converted?.note).toBe('Freelance payout');
      expect(store.getState().accounts[0].currentBalance).toBe(1500);
      expect(store.getState().transactions).toHaveLength(1);
    });

    it('atomically updates amount and account when converting an adjustment with overrides', () => {
      const posAdj: Transaction = {
        id: 'tx_adj_atomic',
        type: 'adjustment',
        amount: 500,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-10T10:00:00.000',
        note: 'Balance Adjustment',
      };
      store.getState().addTransaction(posAdj);

      const converted = store.getState().convertAdjustmentTransaction({
        id: 'tx_adj_atomic',
        targetType: 'expense',
        categoryId: 'cat-food',
        amount: 200,
        accountId: 'acc2',
        note: 'Moved expense',
      });

      expect(converted?.type).toBe('expense');
      expect(converted?.amount).toBe(200);
      expect(converted?.accountId).toBe('acc2');
      expect(store.getState().accounts[0].currentBalance).toBe(1000);
      expect(store.getState().accounts[1].currentBalance).toBe(300);
    });

    it('rejects invalid conversion directions and missing or non-adjustment transactions', () => {
      const errorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const negAdj: Transaction = {
        id: 'tx_adj_neg',
        type: 'adjustment',
        amount: -300,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-10T10:00:00.000',
      };
      const posAdj: Transaction = {
        id: 'tx_adj_pos',
        type: 'adjustment',
        amount: 400,
        categoryId: null,
        accountId: 'acc1',
        date: '2026-05-10T10:00:00.000',
      };
      const normalExp: Transaction = {
        id: 'tx_exp',
        type: 'expense',
        amount: 100,
        categoryId: 'cat-1',
        accountId: 'acc1',
        date: '2026-05-10T10:00:00.000',
      };

      mockDb.seed([baseAcc1, baseAcc2], [negAdj, posAdj, normalExp]);
      store.setState({ transactions: [negAdj, posAdj, normalExp] });

      expect(
        store.getState().convertAdjustmentTransaction({
          id: 'tx_adj_neg',
          targetType: 'income',
          categoryId: 'cat-salary',
        }),
      ).toBeNull();

      expect(
        store.getState().convertAdjustmentTransaction({
          id: 'tx_adj_pos',
          targetType: 'expense',
          categoryId: 'cat-food',
        }),
      ).toBeNull();

      expect(
        store.getState().convertAdjustmentTransaction({
          id: 'tx_exp',
          targetType: 'expense',
          categoryId: 'cat-food',
        }),
      ).toBeNull();

      expect(
        store.getState().convertAdjustmentTransaction({
          id: 'does_not_exist',
          targetType: 'expense',
          categoryId: 'cat-food',
        }),
      ).toBeNull();

      errorSpy.mockRestore();
    });
  });
});
