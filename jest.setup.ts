/* eslint-env jest */

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }],
}));

jest.mock(
  'expo-asset',
  () => ({
    Asset: { fromModule: jest.fn() },
  }),
  { virtual: true },
);

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(() => ({
    execSync: jest.fn(),
    runSync: jest.fn(),
    getAllSync: jest.fn(() => []),
    getFirstSync: jest.fn(() => null),
    prepareSync: jest.fn(() => ({
      executeSync: jest.fn(),
      finalizeSync: jest.fn(),
    })),
    withTransactionSync: jest.fn((cb) => cb()),
    getAllAsync: jest.fn(async () => []),
    getFirstAsync: jest.fn(async () => null),
  })),
}));

jest.mock('react-native-google-mobile-ads', () => ({
  AdEventType: {
    LOADED: 'loaded',
    ERROR: 'error',
    CLOSED: 'closed',
    OPENED: 'opened',
    CLICKED: 'clicked',
  },
  InterstitialAd: {
    createForAdRequest: jest.fn(() => ({
      load: jest.fn(),
      show: jest.fn().mockResolvedValue(undefined),
      addAdEventListener: jest.fn(() => () => {}),
      removeAllListeners: jest.fn(),
    })),
  },
  BannerAd: () => null,
  BannerAdSize: { ANCHORED_ADAPTIVE_BANNER: 'BANNER' },
  TestIds: { BANNER: 'test-banner', INTERSTITIAL: 'test-interstitial' },
}));

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///data/user/0/com.finhabit/files/',
  EncodingType: { UTF8: 'utf8' },
  writeAsStringAsync: jest.fn().mockResolvedValue(undefined),
  readAsStringAsync: jest.fn().mockResolvedValue(''),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest
    .fn()
    .mockResolvedValue({ canceled: true, assets: null }),
}));

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn((key: string) =>
      Promise.resolve(store.get(key) || null),
    ),
    setItemAsync: jest.fn((key: string, val: string) => {
      store.set(key, val);
      return Promise.resolve();
    }),
    deleteItemAsync: jest.fn((key: string) => {
      store.delete(key);
      return Promise.resolve();
    }),
    __store: store,
  };
});

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(true),
  isEnrolledAsync: jest.fn().mockResolvedValue(true),
  authenticateAsync: jest.fn().mockResolvedValue({ success: true }),
}));

jest.mock('expo-store-review', () => ({
  hasAction: jest.fn().mockResolvedValue(true),
  requestReview: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: jest.fn(() => ({})),
  logEvent: jest.fn().mockResolvedValue(undefined),
  setAnalyticsCollectionEnabled: jest.fn().mockResolvedValue(undefined),
  setUserProperty: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@react-native-firebase/crashlytics', () => ({
  getCrashlytics: jest.fn(() => ({})),
  log: jest.fn().mockResolvedValue(undefined),
  recordError: jest.fn().mockResolvedValue(undefined),
  setCrashlyticsCollectionEnabled: jest.fn().mockResolvedValue(undefined),
  setAttributes: jest.fn().mockResolvedValue(undefined),
  setAttribute: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@react-native-firebase/app', () => ({
  getApp: jest.fn(() => ({})),
}));

jest.mock('expo-application', () => ({
  applicationId: 'com.finhabit',
}));

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(undefined),
  AndroidImportance: { HIGH: 4 },
  AndroidNotificationPriority: { HIGH: 'high' },
  getPermissionsAsync: jest
    .fn()
    .mockResolvedValue({ status: 'granted', granted: true }),
  requestPermissionsAsync: jest
    .fn()
    .mockResolvedValue({ status: 'granted', granted: true }),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('notification-id-1'),
  cancelAllScheduledNotificationsAsync: jest.fn().mockResolvedValue(undefined),
  getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
}));

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn().mockResolvedValue({
    isConnected: true,
    isInternetReachable: true,
    type: 'wifi',
  }),
  addEventListener: jest.fn(() => jest.fn()),
}));

jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: {
    Success: 1,
    Failed: 2,
  },
  BackgroundTaskStatus: {
    Restricted: 1,
    Available: 2,
  },
  registerTaskAsync: jest.fn().mockResolvedValue(undefined),
  unregisterTaskAsync: jest.fn().mockResolvedValue(undefined),
  getStatusAsync: jest.fn().mockResolvedValue(2),
}));

jest.mock('expo-task-manager', () => ({
  defineTask: jest.fn(),
  isTaskRegisteredAsync: jest.fn().mockResolvedValue(false),
  unregisterTaskAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-auth-session', () => ({
  CodeChallengeMethod: {
    Plain: 'plain',
    S256: 'S256',
  },
  ResponseType: {
    Code: 'code',
    Token: 'token',
  },
  makeRedirectUri: jest.fn(() => 'habitmoney://oauthredirect'),
  AuthRequest: jest.fn().mockImplementation(() => ({
    codeVerifier: 'mock-code-verifier',
    state: 'mock-state',
    promptAsync: jest.fn().mockResolvedValue({
      type: 'success',
      params: { code: 'mock-auth-code' },
    }),
  })),
  exchangeCodeAsync: jest.fn().mockResolvedValue({
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
    expiresIn: 3600,
    issuedAt: Math.floor(Date.now() / 1000),
    tokenType: 'Bearer',
    scope: 'https://www.googleapis.com/auth/drive.appdata',
  }),
  refreshAsync: jest.fn().mockResolvedValue({
    accessToken: 'mock-refreshed-access-token',
    refreshToken: 'mock-refresh-token',
    expiresIn: 3600,
    issuedAt: Math.floor(Date.now() / 1000),
    tokenType: 'Bearer',
  }),
  revokeAsync: jest.fn().mockResolvedValue(true),
}));

jest.mock('expo-crypto', () => {
  const nodeCrypto = require('crypto');

  class MockAESEncryptionKey {
    bytes: Buffer;
    size: number;
    constructor(bytes: Buffer) {
      this.bytes = bytes;
      this.size = bytes.length * 8;
    }
    static async import(
      input: string | Uint8Array,
      encoding?: 'hex' | 'base64',
    ) {
      const buf =
        typeof input === 'string'
          ? Buffer.from(input, encoding === 'base64' ? 'base64' : 'hex')
          : Buffer.from(input);
      return new MockAESEncryptionKey(buf);
    }
    async encoded(encoding: 'hex' | 'base64') {
      return this.bytes.toString(encoding);
    }
  }

  class MockAESSealedData {
    private combinedBytes: Buffer;
    constructor(combinedBytes: Buffer) {
      this.combinedBytes = combinedBytes;
    }
    static fromCombined(combined: string | Uint8Array) {
      const buf =
        typeof combined === 'string'
          ? Buffer.from(combined, 'base64')
          : Buffer.from(combined);
      return new MockAESSealedData(buf);
    }
    async combined(encoding?: 'bytes' | 'base64') {
      if (encoding === 'base64') {
        return this.combinedBytes.toString('base64');
      }
      return new Uint8Array(this.combinedBytes);
    }
  }

  return {
    CryptoDigestAlgorithm: {
      SHA1: 'SHA-1',
      SHA256: 'SHA-256',
      SHA384: 'SHA-384',
      SHA512: 'SHA-512',
    },
    CryptoEncoding: {
      HEX: 'hex',
      BASE64: 'base64',
    },
    AESKeySize: {
      AES128: 128,
      AES192: 192,
      AES256: 256,
    },
    AESEncryptionKey: MockAESEncryptionKey,
    AESSealedData: MockAESSealedData,
    getRandomBytesAsync: jest.fn(async (count: number) => {
      return new Uint8Array(nodeCrypto.randomBytes(count));
    }),
    digestStringAsync: jest.fn(
      async (
        algorithm: string,
        data: string,
        options?: { encoding?: 'hex' | 'base64' },
      ) => {
        const alg = algorithm.toLowerCase().replace('-', '');
        const encoding = options?.encoding === 'base64' ? 'base64' : 'hex';
        return nodeCrypto.createHash(alg).update(data, 'utf8').digest(encoding);
      },
    ),
    digest: jest.fn(async (algorithm: string, data: BufferSource) => {
      const alg = algorithm.toLowerCase().replace('-', '');
      const buf = ArrayBuffer.isView(data)
        ? Buffer.from(data.buffer, data.byteOffset, data.byteLength)
        : Buffer.from(data);
      const hash = nodeCrypto.createHash(alg).update(buf).digest();
      return hash.buffer.slice(
        hash.byteOffset,
        hash.byteOffset + hash.byteLength,
      );
    }),
    aesEncryptAsync: jest.fn(
      async (plaintext: string | Uint8Array, key: MockAESEncryptionKey) => {
        const iv = nodeCrypto.randomBytes(12);
        const cipher = nodeCrypto.createCipheriv('aes-256-gcm', key.bytes, iv);
        const plainBuf =
          typeof plaintext === 'string'
            ? Buffer.from(plaintext, 'base64')
            : Buffer.from(plaintext);
        const encrypted = Buffer.concat([
          cipher.update(plainBuf),
          cipher.final(),
        ]);
        const tag = cipher.getAuthTag();
        return new MockAESSealedData(Buffer.concat([iv, encrypted, tag]));
      },
    ),
    aesDecryptAsync: jest.fn(
      async (
        sealedData: MockAESSealedData,
        key: MockAESEncryptionKey,
        options?: { output?: 'bytes' | 'base64' },
      ) => {
        const combined = Buffer.from(
          (await sealedData.combined('bytes')) as Uint8Array,
        );
        const iv = combined.subarray(0, 12);
        const tag = combined.subarray(combined.length - 16);
        const ciphertext = combined.subarray(12, combined.length - 16);
        const decipher = nodeCrypto.createDecipheriv(
          'aes-256-gcm',
          key.bytes,
          iv,
        );
        decipher.setAuthTag(tag);
        const decrypted = Buffer.concat([
          decipher.update(ciphertext),
          decipher.final(),
        ]);
        if (options?.output === 'base64') {
          return decrypted.toString('base64');
        }
        return new Uint8Array(decrypted);
      },
    ),
  };
});
