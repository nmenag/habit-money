import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { getDb } from '../../db/schema';
import { getLocalISOString } from '../../utils/dateUtils';
import { isLegacyAdjustment } from '../../utils/transactionUtils';
import {
  BackupDataPayload,
  BackupEnvelope,
  BackupError,
  EncryptedBackupEnvelope,
} from './types';

export const BACKUP_FORMAT_VERSION = 2;
export const BACKUP_SCHEMA_VERSION = 2;
export const PBKDF2_ITERATIONS = 10000;

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const utf8ToBytes = (text: string): Uint8Array => {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text);
  }
  const utf8 = unescape(encodeURIComponent(text));
  const bytes = new Uint8Array(utf8.length);
  for (let i = 0; i < utf8.length; i++) {
    bytes[i] = utf8.charCodeAt(i);
  }
  return bytes;
};

const bytesToUtf8 = (bytes: Uint8Array): string => {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return decodeURIComponent(escape(binary));
};

const bytesToBase64 = (bytes: Uint8Array): string => {
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    output += BASE64_CHARS[(triplet >> 18) & 0x3f];
    output += BASE64_CHARS[(triplet >> 12) & 0x3f];
    output += i + 1 < bytes.length ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    output += i + 2 < bytes.length ? BASE64_CHARS[triplet & 0x3f] : '=';
  }
  return output;
};

const base64ToBytes = (base64: string): Uint8Array => {
  const cleaned = base64.replace(/[\r\n\s]/g, '');
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  const byteLength = (cleaned.length * 3) / 4 - padding;
  const bytes = new Uint8Array(byteLength);
  let byteIndex = 0;
  for (let i = 0; i < cleaned.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(cleaned[i]);
    const c1 = BASE64_CHARS.indexOf(cleaned[i + 1]);
    const c2 =
      cleaned[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(cleaned[i + 2]);
    const c3 =
      cleaned[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(cleaned[i + 3]);
    const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (byteIndex < byteLength) bytes[byteIndex++] = (triplet >> 16) & 0xff;
    if (byteIndex < byteLength) bytes[byteIndex++] = (triplet >> 8) & 0xff;
    if (byteIndex < byteLength) bytes[byteIndex++] = triplet & 0xff;
  }
  return bytes;
};

const bytesToHex = (bytes: Uint8Array): string => {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
};

const concatBytes = (a: Uint8Array, b: Uint8Array): Uint8Array => {
  const result = new Uint8Array(a.length + b.length);
  result.set(a, 0);
  result.set(b, a.length);
  return result;
};

const hmacSha256 = async (
  key: Uint8Array,
  message: Uint8Array,
): Promise<Uint8Array> => {
  const blockSize = 64;
  let normalizedKey = key;
  if (normalizedKey.length > blockSize) {
    const hashed = await Crypto.digest(
      Crypto.CryptoDigestAlgorithm.SHA256,
      normalizedKey as unknown as BufferSource,
    );
    normalizedKey = new Uint8Array(hashed);
  }
  const paddedKey = new Uint8Array(blockSize);
  paddedKey.set(normalizedKey);

  const oKeyPad = new Uint8Array(blockSize);
  const iKeyPad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) {
    oKeyPad[i] = paddedKey[i] ^ 0x5c;
    iKeyPad[i] = paddedKey[i] ^ 0x36;
  }

  const innerDigest = new Uint8Array(
    await Crypto.digest(
      Crypto.CryptoDigestAlgorithm.SHA256,
      concatBytes(iKeyPad, message) as unknown as BufferSource,
    ),
  );
  const outerDigest = await Crypto.digest(
    Crypto.CryptoDigestAlgorithm.SHA256,
    concatBytes(oKeyPad, innerDigest) as unknown as BufferSource,
  );
  return new Uint8Array(outerDigest);
};

const deriveAesKeyHex = async (
  passphrase: string,
  saltBase64: string,
  iterations: number,
): Promise<string> => {
  const passwordBytes = utf8ToBytes(passphrase);
  const saltBytes = base64ToBytes(saltBase64);
  const blockIndex = new Uint8Array([0, 0, 0, 1]);
  let u = await hmacSha256(passwordBytes, concatBytes(saltBytes, blockIndex));
  const result = new Uint8Array(u);
  for (let i = 1; i < iterations; i++) {
    u = await hmacSha256(passwordBytes, u);
    for (let j = 0; j < result.length; j++) {
      result[j] ^= u[j];
    }
  }
  return bytesToHex(result);
};

export const computeBackupChecksum = async (
  data: BackupDataPayload,
): Promise<string> => {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify(data),
    { encoding: Crypto.CryptoEncoding.HEX },
  );
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const isValidBackupPayload = (data: unknown): data is BackupDataPayload => {
  if (!isRecord(data)) return false;
  return (
    Array.isArray(data.accounts) &&
    Array.isArray(data.categories) &&
    Array.isArray(data.transactions) &&
    Array.isArray(data.budgets) &&
    Array.isArray(data.settings)
  );
};

const isEncryptedEnvelope = (
  value: unknown,
): value is EncryptedBackupEnvelope => {
  if (!isRecord(value)) return false;
  return (
    value.encrypted === true &&
    typeof value.salt === 'string' &&
    typeof value.ciphertext === 'string' &&
    typeof value.iterations === 'number'
  );
};

export const isBackupEncrypted = (rawContent: string): boolean => {
  try {
    const parsed: unknown = JSON.parse(rawContent);
    return isEncryptedEnvelope(parsed);
  } catch {
    return false;
  }
};

export const generateBackupSnapshot = async (): Promise<BackupEnvelope> => {
  const db = getDb();
  const accounts = db.getAllSync<Record<string, unknown>>(
    'SELECT * FROM accounts',
  );
  const transactions = db.getAllSync<Record<string, unknown>>(
    'SELECT * FROM transactions',
  );
  const categories = db.getAllSync<Record<string, unknown>>(
    'SELECT * FROM categories',
  );
  const budgets = db.getAllSync<Record<string, unknown>>(
    'SELECT * FROM budgets',
  );
  const settings = db.getAllSync<Record<string, unknown>>(
    'SELECT * FROM settings',
  );

  let goals: Record<string, unknown>[] | undefined;
  try {
    const rows = db.getAllSync<Record<string, unknown>>('SELECT * FROM goals');
    if (Array.isArray(rows) && rows.length > 0) {
      goals = rows;
    }
  } catch {}

  const data: BackupDataPayload = goals
    ? { accounts, transactions, categories, budgets, settings, goals }
    : { accounts, transactions, categories, budgets, settings };

  const checksum = await computeBackupChecksum(data);
  const nowIso = getLocalISOString();
  const appVersion = Constants.expoConfig?.version || '0.0.0';

  return {
    version: 1,
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt: nowIso,
    timestamp: nowIso,
    checksum,
    data,
  };
};

export const serializeBackup = async (
  envelope: BackupEnvelope,
  passphrase?: string | null,
): Promise<string> => {
  if (!passphrase || passphrase.trim().length === 0) {
    return JSON.stringify(envelope, null, 2);
  }

  const saltBytes = await Crypto.getRandomBytesAsync(16);
  const saltBase64 = bytesToBase64(saltBytes);
  const keyHex = await deriveAesKeyHex(
    passphrase,
    saltBase64,
    PBKDF2_ITERATIONS,
  );
  const key = await Crypto.AESEncryptionKey.import(keyHex, 'hex');
  const plaintextBase64 = bytesToBase64(utf8ToBytes(JSON.stringify(envelope)));
  const sealedData = await Crypto.aesEncryptAsync(plaintextBase64, key);
  const combinedBase64 = await sealedData.combined('base64');

  const encryptedEnvelope: EncryptedBackupEnvelope = {
    formatVersion: envelope.formatVersion,
    encrypted: true,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: saltBase64,
    ciphertext: combinedBase64,
    appVersion: envelope.appVersion,
    schemaVersion: envelope.schemaVersion,
    createdAt: envelope.createdAt,
    checksum: envelope.checksum,
  };

  return JSON.stringify(encryptedEnvelope, null, 2);
};

export const parseAndValidateBackup = async (
  rawContent: string,
  passphrase?: string | null,
): Promise<BackupEnvelope> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    throw new BackupError('INVALID_BACKUP', 'Invalid JSON format');
  }

  if (isEncryptedEnvelope(parsed)) {
    if (!passphrase || passphrase.trim().length === 0) {
      throw new BackupError(
        'PASSPHRASE_REQUIRED',
        'Backup passphrase is required',
      );
    }

    try {
      const keyHex = await deriveAesKeyHex(
        passphrase,
        parsed.salt,
        parsed.iterations,
      );
      const key = await Crypto.AESEncryptionKey.import(keyHex, 'hex');
      const sealed = Crypto.AESSealedData.fromCombined(parsed.ciphertext);
      const decryptedBase64 = await Crypto.aesDecryptAsync(sealed, key, {
        output: 'base64',
      });
      const decryptedJson = bytesToUtf8(base64ToBytes(decryptedBase64));
      parsed = JSON.parse(decryptedJson);
    } catch (error) {
      if (error instanceof BackupError) {
        throw error;
      }
      throw new BackupError(
        'DECRYPTION_FAILED',
        'Failed to decrypt backup with the provided passphrase',
      );
    }
  }

  if (!isRecord(parsed) || !isValidBackupPayload(parsed.data)) {
    throw new BackupError(
      'INVALID_BACKUP',
      'Backup is missing required tables',
    );
  }

  if (typeof parsed.checksum === 'string' && parsed.checksum.length > 0) {
    const actualChecksum = await computeBackupChecksum(parsed.data);
    if (actualChecksum !== parsed.checksum) {
      throw new BackupError(
        'CHECKSUM_MISMATCH',
        'Backup integrity check failed',
      );
    }
  }

  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    formatVersion:
      typeof parsed.formatVersion === 'number' ? parsed.formatVersion : 1,
    appVersion: typeof parsed.appVersion === 'string' ? parsed.appVersion : '',
    schemaVersion:
      typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1,
    createdAt:
      typeof parsed.createdAt === 'string'
        ? parsed.createdAt
        : typeof parsed.timestamp === 'string'
          ? parsed.timestamp
          : '',
    timestamp:
      typeof parsed.timestamp === 'string'
        ? parsed.timestamp
        : typeof parsed.createdAt === 'string'
          ? parsed.createdAt
          : '',
    checksum: typeof parsed.checksum === 'string' ? parsed.checksum : '',
    data: parsed.data,
  };
};

export const applyBackupToDatabase = (backup: BackupEnvelope): void => {
  const { accounts, transactions, categories, budgets, settings, goals } =
    backup.data;
  const db = getDb();

  db.execSync('PRAGMA foreign_keys = OFF;');
  try {
    db.withTransactionSync(() => {
      db.execSync('DELETE FROM transactions;');
      db.execSync('DELETE FROM accounts;');
      db.execSync('DELETE FROM categories;');
      db.execSync('DELETE FROM budgets;');
      db.execSync('DELETE FROM settings;');

      const insertAccount = db.prepareSync(
        'INSERT INTO accounts (id, name, type, initialBalance, currentBalance, color, currency, displayOrder, isArchived) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      try {
        accounts.forEach((a) =>
          insertAccount.executeSync([
            (a.id as string) ?? null,
            (a.name as string) ?? null,
            (a.type as string) ?? null,
            (a.initialBalance as number) ?? 0,
            (a.currentBalance as number) ?? 0,
            (a.color as string) ?? null,
            (a.currency as string) || 'COP',
            (a.displayOrder as number) || 0,
            a.isArchived ? 1 : 0,
          ]),
        );
      } finally {
        insertAccount.finalizeSync();
      }

      const insertCategory = db.prepareSync(
        'INSERT INTO categories (id, name, type, icon, color, displayOrder, isArchived) VALUES (?, ?, ?, ?, ?, ?, ?)',
      );
      try {
        categories.forEach((c) =>
          insertCategory.executeSync([
            (c.id as string) ?? null,
            (c.name as string) ?? null,
            (c.type as string) ?? null,
            (c.icon as string) ?? null,
            (c.color as string) ?? null,
            (c.displayOrder as number) || 0,
            c.isArchived ? 1 : 0,
          ]),
        );
      } finally {
        insertCategory.finalizeSync();
      }

      const insertTransaction = db.prepareSync(
        'INSERT INTO transactions (id, type, amount, categoryId, accountId, budgetId, date, note, toAccountId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      try {
        transactions.forEach((tx) => {
          const legacyAdj = isLegacyAdjustment(
            tx as unknown as { type: string; note?: string },
          );
          const normalizedType = legacyAdj ? 'adjustment' : tx.type;
          const rawAmount = Number(tx.amount ?? 0);
          const normalizedAmount = legacyAdj
            ? tx.type === 'expense'
              ? -Math.abs(rawAmount)
              : Math.abs(rawAmount)
            : rawAmount;
          insertTransaction.executeSync([
            (tx.id as string) ?? null,
            (normalizedType as string) ?? null,
            normalizedAmount,
            (tx.categoryId as string) ?? null,
            (tx.accountId as string) ?? null,
            (tx.budgetId as string) ?? null,
            (tx.date as string) ?? null,
            (tx.note as string) ?? null,
            (tx.toAccountId as string) || null,
          ]);
        });
      } finally {
        insertTransaction.finalizeSync();
      }

      const insertBudget = db.prepareSync(
        'INSERT INTO budgets (id, name, amount, color, categoryId, displayOrder) VALUES (?, ?, ?, ?, ?, ?)',
      );
      try {
        budgets.forEach((b) =>
          insertBudget.executeSync([
            (b.id as string) ?? null,
            (b.name as string) || '',
            (b.amount as number) ?? 0,
            (b.color as string) ?? null,
            (b.categoryId as string) ?? null,
            (b.displayOrder as number) || 0,
          ]),
        );
      } finally {
        insertBudget.finalizeSync();
      }

      const insertSetting = db.prepareSync(
        'INSERT INTO settings (id, val) VALUES (?, ?)',
      );
      try {
        settings.forEach((s) =>
          insertSetting.executeSync([
            (s.id as string) ?? null,
            (s.val as string) ?? null,
          ]),
        );
      } finally {
        insertSetting.finalizeSync();
      }

      if (Array.isArray(goals) && goals.length > 0) {
        try {
          db.execSync('DELETE FROM goals;');
          const insertGoal = db.prepareSync(
            'INSERT INTO goals (id, name, targetAmount, currentAmount, color, icon, deadline, status, displayOrder, type, selectedMonths, monthsToCover) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          );
          try {
            goals.forEach((g) =>
              insertGoal.executeSync([
                (g.id as string) ?? null,
                (g.name as string) ?? null,
                (g.targetAmount as number) ?? 0,
                (g.currentAmount as number) ?? 0,
                (g.color as string) ?? null,
                (g.icon as string) || 'trophy',
                (g.deadline as string) ?? null,
                (g.status as string) || 'active',
                (g.displayOrder as number) || 0,
                (g.type as string) || 'standard',
                (g.selectedMonths as string) ?? null,
                (g.monthsToCover as number) ?? 6,
              ]),
            );
          } finally {
            insertGoal.finalizeSync();
          }
        } catch {}
      }
    });
  } finally {
    db.execSync('PRAGMA foreign_keys = ON;');
  }
};
