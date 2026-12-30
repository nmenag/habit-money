import { StateCreator } from 'zustand';
import { getDb } from '../../db/schema';
import { Account, Transaction } from '../types';
import type { AppStore } from '../useStore';
import { ProductAnalyticsService } from '../../services/ProductAnalyticsService';
import { BackupSettingsRepository } from '../../features/backup/backup-settings.repository';
import { getLocalISOString } from '../../utils/dateUtils';
import {
  calculateAdjustmentDifference,
  roundCurrency,
} from '../../utils/transactionUtils';

export interface AccountsSlice {
  accounts: Account[];
  addAccount: (account: Account) => void;
  editAccount: (account: Account, adjustmentNote?: string) => void;
  adjustAccountBalance: (
    accountId: string,
    newBalance: number,
    note?: string,
    date?: string,
  ) => Transaction | null;
  deleteAccount: (id: string) => void;
  archiveAccount: (id: string) => void;
  unarchiveAccount: (id: string) => void;
  updateAccountsOrder: (accounts: Account[]) => void;
}

const generateUniqueId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`;

export const createAccountsSlice: StateCreator<
  AppStore,
  [],
  [],
  AccountsSlice
> = (set, get) => ({
  accounts: [],

  addAccount: (account) => {
    const db = getDb();
    let inserted = false;
    let displayOrder = 1;
    const roundedInitial = roundCurrency(account.initialBalance ?? 0);
    const roundedCurrent = roundCurrency(account.currentBalance ?? 0);

    db.withTransactionSync(() => {
      const maxOrder = db.getFirstSync<{ maxOrder: number }>(
        'SELECT MAX(displayOrder) as maxOrder FROM accounts',
      );
      displayOrder = (maxOrder?.maxOrder || 0) + 1;

      const result = db.runSync(
        'INSERT OR IGNORE INTO accounts (id, name, type, initialBalance, currentBalance, color, currency, displayOrder) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          account.id ?? null,
          account.name ?? null,
          account.type ?? null,
          roundedInitial,
          roundedCurrent,
          account.color ?? null,
          account.currency ?? 'COP',
          displayOrder,
        ],
      );

      if (!result || typeof result.changes !== 'number' || result.changes > 0) {
        inserted = true;
      }
    });

    if (!inserted) {
      return;
    }

    const isFirstAccount = get().accounts.length === 0;
    if (isFirstAccount) {
      ProductAnalyticsService.logFirstAccountCreated().catch(() => {});
    }
    ProductAnalyticsService.logAccountCreated(account.type || 'unknown').catch(
      () => {},
    );

    set((state) => ({
      accounts: [
        ...state.accounts,
        {
          ...account,
          initialBalance: roundedInitial,
          currentBalance: roundedCurrent,
          displayOrder,
          isArchived: Boolean(account.isArchived),
        },
      ],
    }));

    BackupSettingsRepository.markPendingChanges();
  },

  editAccount: (account, adjustmentNote) => {
    const db = getDb();
    let createdAdjustmentTx: Transaction | null = null;
    const roundedCurrent = roundCurrency(account.currentBalance ?? 0);
    const roundedInitial = roundCurrency(account.initialBalance ?? 0);

    let preservedArchived = Boolean(account.isArchived);

    db.withTransactionSync(() => {
      const oldAccount =
        db.getFirstSync<Account>(
          'SELECT id, name, type, initialBalance, currentBalance, color, currency, displayOrder, isArchived FROM accounts WHERE id = ?',
          [account.id],
        ) || get().accounts.find((a) => a.id === account.id);

      preservedArchived = Boolean(oldAccount?.isArchived ?? account.isArchived);

      const balanceDiff = oldAccount
        ? calculateAdjustmentDifference(
            roundedCurrent,
            oldAccount.currentBalance ?? 0,
          )
        : 0;

      db.runSync(
        'UPDATE accounts SET name = ?, type = ?, initialBalance = ?, currentBalance = ?, color = ?, currency = ? WHERE id = ?',
        [
          account.name ?? null,
          account.type ?? null,
          roundedInitial,
          roundedCurrent,
          account.color ?? null,
          account.currency ?? 'COP',
          account.id ?? null,
        ],
      );

      if (balanceDiff !== 0 && oldAccount) {
        createdAdjustmentTx = {
          id: generateUniqueId(),
          type: 'adjustment',
          amount: balanceDiff,
          categoryId: null,
          accountId: account.id,
          budgetId: null,
          date: getLocalISOString(),
          note: adjustmentNote?.trim() || 'Balance Adjustment',
          toAccountId: null,
        };

        db.runSync(
          'INSERT INTO transactions (id, type, amount, categoryId, accountId, budgetId, date, note, toAccountId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            createdAdjustmentTx.id,
            createdAdjustmentTx.type,
            createdAdjustmentTx.amount,
            null,
            createdAdjustmentTx.accountId,
            null,
            createdAdjustmentTx.date,
            createdAdjustmentTx.note ?? null,
            null,
          ],
        );
      }
    });

    ProductAnalyticsService.logAccountUpdated(account.type || 'unknown').catch(
      () => {},
    );

    const updatedAccount: Account = {
      ...account,
      initialBalance: roundedInitial,
      currentBalance: roundedCurrent,
      isArchived: preservedArchived,
    };

    set((state) => ({
      accounts: state.accounts.map((a) =>
        a.id === account.id ? updatedAccount : a,
      ),
      transactions: createdAdjustmentTx
        ? [createdAdjustmentTx, ...(state.transactions || [])].sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
          )
        : state.transactions,
    }));

    BackupSettingsRepository.markPendingChanges();

    if (typeof get().refreshAnalytics === 'function') {
      get().refreshAnalytics();
    }
  },

  adjustAccountBalance: (accountId, newBalance, note, date) => {
    const db = getDb();
    const dbAccount =
      typeof db.getFirstSync === 'function'
        ? db.getFirstSync<Account>(
            'SELECT id, name, type, initialBalance, currentBalance, color, currency, displayOrder, isArchived FROM accounts WHERE id = ?',
            [accountId],
          )
        : null;
    const account = dbAccount || get().accounts.find((a) => a.id === accountId);
    if (!account) {
      return null;
    }

    const difference = calculateAdjustmentDifference(
      newBalance,
      account.currentBalance,
    );
    if (difference === 0) {
      return null;
    }

    const adjustmentTx: Transaction = {
      id: generateUniqueId(),
      type: 'adjustment',
      amount: difference,
      categoryId: null,
      accountId: account.id,
      budgetId: null,
      date: date || getLocalISOString(),
      note: note?.trim() || 'Balance Adjustment',
      toAccountId: null,
    };

    get().addTransaction(adjustmentTx);
    return adjustmentTx;
  },

  deleteAccount: (id) => {
    const db = getDb();
    const account = get().accounts.find((a) => a.id === id);
    const accountType = account?.type || 'unknown';

    db.withTransactionSync(() => {
      db.runSync(
        `UPDATE transactions
         SET type = 'adjustment',
             accountId = toAccountId,
             toAccountId = NULL,
             note = COALESCE(note, 'Balance Adjustment')
         WHERE type = 'transfer' AND accountId = ? AND toAccountId IS NOT NULL`,
        [id],
      );

      db.runSync(
        `UPDATE transactions
         SET type = 'adjustment',
             amount = -ABS(amount),
             toAccountId = NULL,
             note = COALESCE(note, 'Balance Adjustment')
         WHERE type = 'transfer' AND toAccountId = ?`,
        [id],
      );

      db.runSync('DELETE FROM accounts WHERE id = ?', [id ?? null]);
    });

    ProductAnalyticsService.logAccountDeleted(accountType).catch(() => {});

    set((state) => ({
      accounts: state.accounts.filter((a) => a.id !== id),
      transactions: state.transactions
        .filter((t) => !(t.accountId === id && t.type !== 'transfer'))
        .map((t) => {
          if (t.type === 'transfer' && t.accountId === id && t.toAccountId) {
            return {
              ...t,
              type: 'adjustment' as const,
              accountId: t.toAccountId,
              toAccountId: null,
              note: t.note || 'Balance Adjustment',
            };
          }
          if (t.type === 'transfer' && t.toAccountId === id) {
            return {
              ...t,
              type: 'adjustment' as const,
              amount: -Math.abs(t.amount),
              toAccountId: null,
              note: t.note || 'Balance Adjustment',
            };
          }
          return t;
        })
        .filter((t) => t.accountId !== id),
    }));

    if (typeof get().refreshAnalytics === 'function') {
      get().refreshAnalytics();
    }
    BackupSettingsRepository.markPendingChanges();
  },

  archiveAccount: (id) => {
    const activeAccounts = get().accounts.filter((a) => !a.isArchived);
    if (activeAccounts.length <= 1 && activeAccounts[0]?.id === id) {
      return;
    }

    const db = getDb();
    db.runSync('UPDATE accounts SET isArchived = 1 WHERE id = ?', [id]);
    set((state) => ({
      accounts: state.accounts.map((a) =>
        a.id === id ? { ...a, isArchived: true } : a,
      ),
    }));
    BackupSettingsRepository.markPendingChanges();
  },

  unarchiveAccount: (id) => {
    const db = getDb();
    db.runSync('UPDATE accounts SET isArchived = 0 WHERE id = ?', [id]);
    set((state) => ({
      accounts: state.accounts.map((a) =>
        a.id === id ? { ...a, isArchived: false } : a,
      ),
    }));
    BackupSettingsRepository.markPendingChanges();
  },

  updateAccountsOrder: (accounts) => {
    const db = getDb();
    db.withTransactionSync(() => {
      accounts.forEach((acc, index) => {
        db.runSync('UPDATE accounts SET displayOrder = ? WHERE id = ?', [
          index,
          acc.id,
        ]);
        acc.displayOrder = index;
      });
    });
    set({ accounts: [...accounts] });
    BackupSettingsRepository.markPendingChanges();
  },
});
