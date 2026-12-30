import { getDb } from '../../../db/schema';
import {
  applyBackupToDatabase,
  generateBackupSnapshot,
  isBackupEncrypted,
  parseAndValidateBackup,
  serializeBackup,
} from '../backup-storage.service';
import { BackupError } from '../types';

jest.mock('../../../db/schema', () => ({
  getDb: jest.fn(),
}));

describe('backup-storage.service', () => {
  let mockDb: {
    getAllSync: jest.Mock;
    execSync: jest.Mock;
    runSync: jest.Mock;
    withTransactionSync: jest.Mock;
    prepareSync: jest.Mock;
  };
  let mockStmt: { executeSync: jest.Mock; finalizeSync: jest.Mock };

  beforeEach(() => {
    jest.clearAllMocks();
    mockStmt = {
      executeSync: jest.fn(),
      finalizeSync: jest.fn(),
    };
    mockDb = {
      getAllSync: jest.fn((query: string) => {
        if (query.includes('accounts'))
          return [
            {
              id: 'acc-1',
              name: 'Checking',
              type: 'bank',
              initialBalance: 100,
              currentBalance: 150,
              color: '#22C55E',
              currency: 'USD',
              displayOrder: 0,
              isArchived: 0,
            },
          ];
        if (query.includes('transactions'))
          return [
            {
              id: 'tx-1',
              type: 'income',
              amount: 50,
              categoryId: 'cat-1',
              accountId: 'acc-1',
              budgetId: null,
              date: '2026-12-30T10:00:00.000',
              note: 'Bonus',
              toAccountId: null,
            },
          ];
        if (query.includes('categories'))
          return [
            {
              id: 'cat-1',
              name: 'Salary',
              type: 'income',
              icon: 'cash',
              color: '#16A34A',
              displayOrder: 0,
              isArchived: 0,
            },
          ];
        if (query.includes('budgets')) return [];
        if (query.includes('settings')) return [{ id: 'currency', val: 'USD' }];
        if (query.includes('goals')) return [];
        return [];
      }),
      execSync: jest.fn(),
      runSync: jest.fn(),
      withTransactionSync: jest.fn((cb: () => void) => cb()),
      prepareSync: jest.fn(() => mockStmt),
    };
    (getDb as jest.Mock).mockReturnValue(mockDb);
  });

  it('generates a snapshot with metadata and valid SHA-256 checksum', async () => {
    const snapshot = await generateBackupSnapshot();

    expect(snapshot.version).toBe(1);
    expect(snapshot.formatVersion).toBe(2);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.appVersion).toBeTruthy();
    expect(snapshot.createdAt).toBeTruthy();
    expect(snapshot.checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(snapshot.data.accounts).toHaveLength(1);
    expect(snapshot.data.transactions).toHaveLength(1);
  });

  it('serializes, parses, and validates plaintext backup', async () => {
    const snapshot = await generateBackupSnapshot();
    const raw = await serializeBackup(snapshot);

    expect(isBackupEncrypted(raw)).toBe(false);

    const parsed = await parseAndValidateBackup(raw);
    expect(parsed.checksum).toBe(snapshot.checksum);
    expect(parsed.data.accounts).toEqual(snapshot.data.accounts);
  });

  it('rejects backups with tampered data (checksum mismatch)', async () => {
    const snapshot = await generateBackupSnapshot();
    snapshot.data.accounts[0].name = 'Tampered';
    const raw = JSON.stringify(snapshot);

    await expect(parseAndValidateBackup(raw)).rejects.toMatchObject({
      code: 'CHECKSUM_MISMATCH',
    });
  });

  it('encrypts and decrypts backup using AES-256-GCM with cross-device passphrase', async () => {
    const snapshot = await generateBackupSnapshot();
    const encryptedRaw = await serializeBackup(
      snapshot,
      'my-strong-recovery-passphrase',
    );

    expect(isBackupEncrypted(encryptedRaw)).toBe(true);
    expect(encryptedRaw).not.toContain('Checking');

    await expect(parseAndValidateBackup(encryptedRaw)).rejects.toMatchObject({
      code: 'PASSPHRASE_REQUIRED',
    });

    await expect(
      parseAndValidateBackup(encryptedRaw, 'wrong-passphrase'),
    ).rejects.toMatchObject({
      code: 'DECRYPTION_FAILED',
    });

    const decrypted = await parseAndValidateBackup(
      encryptedRaw,
      'my-strong-recovery-passphrase',
    );
    expect(decrypted.checksum).toBe(snapshot.checksum);
    expect(decrypted.data.transactions).toHaveLength(1);
  });

  it('rejects invalid JSON and missing required tables', async () => {
    await expect(parseAndValidateBackup('{bad json')).rejects.toBeInstanceOf(
      BackupError,
    );
    await expect(
      parseAndValidateBackup(JSON.stringify({ data: { accounts: [] } })),
    ).rejects.toMatchObject({ code: 'INVALID_BACKUP' });
  });

  it('restores atomically and always re-enables foreign_keys on failure', async () => {
    const snapshot = await generateBackupSnapshot();
    mockStmt.executeSync.mockImplementationOnce(() => {
      throw new Error('SQLite constraint error');
    });

    expect(() => applyBackupToDatabase(snapshot)).toThrow(
      'SQLite constraint error',
    );
    expect(mockDb.execSync).toHaveBeenCalledWith('PRAGMA foreign_keys = OFF;');
    expect(mockDb.execSync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON;');
  });
});
