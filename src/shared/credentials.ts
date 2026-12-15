import type {
  AutoLoginConfig,
  AutoLoginRuntimeState,
  CsesCredentials,
  EncryptedCredentialsRecord,
} from './types';

export const AUTO_LOGIN_CONFIG_KEY = 'auto_login_config_v1';
export const AUTO_LOGIN_CREDENTIALS_KEY = 'auto_login_credentials_v1';
export const AUTO_LOGIN_STATE_KEY = 'auto_login_state_v1';

const KEYSTORE_DB_NAME = 'cses_enhanced_keystore';
const KEYSTORE_DB_VERSION = 1;
const KEYSTORE_STORE_NAME = 'keys';
const KEYSTORE_ENTRY_ID = 'auto_login_aes_key';

export const DEFAULT_AUTO_LOGIN_CONFIG: AutoLoginConfig = {
  enabled: false,
  updatedAt: 0,
};

export const DEFAULT_AUTO_LOGIN_STATE: AutoLoginRuntimeState = {
  consecutiveFailures: 0,
  lastAttemptAt: 0,
  lastSuccessAt: null,
  haltedReason: null,
  lastError: null,
  lastErrorCode: null,
};

export interface LocalStorageAdapter {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

export interface KeyProvider {
  getOrCreateKey(): Promise<CryptoKey>;
  getExistingKey(): Promise<CryptoKey | null>;
  clearKey(): Promise<void>;
}

function getDefaultLocalStorage(): LocalStorageAdapter | null {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return null;
  }
  return {
    get: (keys) => chrome.storage.local.get(keys),
    set: (items) => chrome.storage.local.set(items),
    remove: (keys) => chrome.storage.local.remove(keys),
  };
}

function openKeystoreDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment'));
      return;
    }
    const req = indexedDB.open(KEYSTORE_DB_NAME, KEYSTORE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEYSTORE_STORE_NAME)) {
        db.createObjectStore(KEYSTORE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open keystore database'));
  });
}

async function generateNonExtractableAesKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export const idbKeyProvider: KeyProvider = {
  async getExistingKey(): Promise<CryptoKey | null> {
    const db = await openKeystoreDb();
    try {
      return await new Promise<CryptoKey | null>((resolve, reject) => {
        const tx = db.transaction(KEYSTORE_STORE_NAME, 'readonly');
        const store = tx.objectStore(KEYSTORE_STORE_NAME);
        const req = store.get(KEYSTORE_ENTRY_ID);
        req.onsuccess = () => resolve((req.result as CryptoKey | undefined) ?? null);
        req.onerror = () => reject(req.error ?? new Error('Failed to read encryption key'));
      });
    } finally {
      db.close();
    }
  },

  async getOrCreateKey(): Promise<CryptoKey> {
    const existing = await idbKeyProvider.getExistingKey();
    if (existing) return existing;

    const key = await generateNonExtractableAesKey();
    const db = await openKeystoreDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(KEYSTORE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(KEYSTORE_STORE_NAME);
        const req = store.put(key, KEYSTORE_ENTRY_ID);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error ?? new Error('Failed to store encryption key'));
      });
    } finally {
      db.close();
    }
    return key;
  },

  async clearKey(): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    const db = await openKeystoreDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(KEYSTORE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(KEYSTORE_STORE_NAME);
        const req = store.delete(KEYSTORE_ENTRY_ID);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error ?? new Error('Failed to delete encryption key'));
      });
    } finally {
      db.close();
    }
  },
};

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export class CredentialDecryptionError extends Error {
  constructor(message = 'Saved credentials could not be decrypted. Please re-save them in Settings.') {
    super(message);
    this.name = 'CredentialDecryptionError';
  }
}

export async function loadAutoLoginConfig(
  storage: LocalStorageAdapter | null = getDefaultLocalStorage(),
): Promise<AutoLoginConfig> {
  if (!storage) return { ...DEFAULT_AUTO_LOGIN_CONFIG };
  const res = await storage.get(AUTO_LOGIN_CONFIG_KEY);
  const raw = res[AUTO_LOGIN_CONFIG_KEY] as Partial<AutoLoginConfig> | undefined;
  return {
    enabled: raw?.enabled === true,
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : 0,
  };
}

export async function saveAutoLoginConfig(
  enabled: boolean,
  storage: LocalStorageAdapter | null = getDefaultLocalStorage(),
): Promise<AutoLoginConfig> {
  const next: AutoLoginConfig = {
    enabled: Boolean(enabled),
    updatedAt: Date.now(),
  };
  if (storage) {
    await storage.set({ [AUTO_LOGIN_CONFIG_KEY]: next });
  }
  return next;
}

export async function loadAutoLoginState(
  storage: LocalStorageAdapter | null = getDefaultLocalStorage(),
): Promise<AutoLoginRuntimeState> {
  if (!storage) return { ...DEFAULT_AUTO_LOGIN_STATE };
  const res = await storage.get(AUTO_LOGIN_STATE_KEY);
  const raw = res[AUTO_LOGIN_STATE_KEY] as Partial<AutoLoginRuntimeState> | undefined;
  return {
    consecutiveFailures:
      typeof raw?.consecutiveFailures === 'number' && Number.isFinite(raw.consecutiveFailures)
        ? Math.max(0, raw.consecutiveFailures)
        : 0,
    lastAttemptAt:
      typeof raw?.lastAttemptAt === 'number' && Number.isFinite(raw.lastAttemptAt)
        ? raw.lastAttemptAt
        : 0,
    lastSuccessAt: typeof raw?.lastSuccessAt === 'number' ? raw.lastSuccessAt : null,
    haltedReason: raw?.haltedReason ?? null,
    lastError: typeof raw?.lastError === 'string' ? raw.lastError : null,
    lastErrorCode: raw?.lastErrorCode ?? null,
  };
}

export async function saveAutoLoginState(
  state: AutoLoginRuntimeState,
  storage: LocalStorageAdapter | null = getDefaultLocalStorage(),
): Promise<AutoLoginRuntimeState> {
  if (storage) {
    await storage.set({ [AUTO_LOGIN_STATE_KEY]: state });
  }
  return state;
}

export async function resetAutoLoginState(
  storage: LocalStorageAdapter | null = getDefaultLocalStorage(),
): Promise<AutoLoginRuntimeState> {
  const current = await loadAutoLoginState(storage);
  const next: AutoLoginRuntimeState = {
    consecutiveFailures: 0,
    lastAttemptAt: 0,
    lastSuccessAt: current.lastSuccessAt,
    haltedReason: null,
    lastError: null,
    lastErrorCode: null,
  };
  return saveAutoLoginState(next, storage);
}

export async function hasSavedCredentials(
  storage: LocalStorageAdapter | null = getDefaultLocalStorage(),
): Promise<boolean> {
  if (!storage) return false;
  const res = await storage.get(AUTO_LOGIN_CREDENTIALS_KEY);
  const rec = res[AUTO_LOGIN_CREDENTIALS_KEY] as Partial<EncryptedCredentialsRecord> | undefined;
  return Boolean(
    rec &&
      rec.version === 1 &&
      typeof rec.iv === 'string' &&
      rec.iv.length > 0 &&
      typeof rec.ciphertext === 'string' &&
      rec.ciphertext.length > 0,
  );
}

export async function saveEncryptedCredentials(
  username: string,
  password: string,
  options?: {
    storage?: LocalStorageAdapter | null;
    keyProvider?: KeyProvider;
  },
): Promise<void> {
  const storage = options?.storage === undefined ? getDefaultLocalStorage() : options.storage;
  const keyProvider = options?.keyProvider ?? idbKeyProvider;
  if (!storage) {
    throw new Error('chrome.storage.local is unavailable');
  }

  const trimmedUser = username.trim();
  if (!trimmedUser || !password) {
    throw new Error('Username and password are required');
  }

  const key = await keyProvider.getOrCreateKey();
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(
    JSON.stringify({ username: trimmedUser, password } satisfies CsesCredentials),
  );
  const encryptedBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  const record: EncryptedCredentialsRecord = {
    version: 1,
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
    updatedAt: Date.now(),
  };

  await storage.set({ [AUTO_LOGIN_CREDENTIALS_KEY]: record });
  await resetAutoLoginState(storage);
}

export async function loadDecryptedCredentials(options?: {
  storage?: LocalStorageAdapter | null;
  keyProvider?: KeyProvider;
}): Promise<CsesCredentials | null> {
  const storage = options?.storage === undefined ? getDefaultLocalStorage() : options.storage;
  const keyProvider = options?.keyProvider ?? idbKeyProvider;
  if (!storage) return null;

  const res = await storage.get(AUTO_LOGIN_CREDENTIALS_KEY);
  const rec = res[AUTO_LOGIN_CREDENTIALS_KEY] as Partial<EncryptedCredentialsRecord> | undefined;
  if (!rec || rec.version !== 1 || !rec.iv || !rec.ciphertext) {
    return null;
  }

  try {
    const key = await keyProvider.getExistingKey();
    if (!key) {
      throw new CredentialDecryptionError();
    }
    const iv = base64ToBytes(rec.iv);
    const ciphertext = base64ToBytes(rec.ciphertext);
    const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    const json = new TextDecoder().decode(decryptedBuf);
    const parsed = JSON.parse(json) as Partial<CsesCredentials>;
    if (typeof parsed.username !== 'string' || typeof parsed.password !== 'string') {
      throw new CredentialDecryptionError();
    }
    return { username: parsed.username, password: parsed.password };
  } catch (err) {
    if (err instanceof CredentialDecryptionError) throw err;
    throw new CredentialDecryptionError();
  }
}

export async function getSavedUsernameHint(options?: {
  storage?: LocalStorageAdapter | null;
  keyProvider?: KeyProvider;
}): Promise<string | null> {
  try {
    const creds = await loadDecryptedCredentials(options);
    return creds?.username ?? null;
  } catch {
    return null;
  }
}

export async function clearSavedCredentials(options?: {
  storage?: LocalStorageAdapter | null;
  keyProvider?: KeyProvider;
}): Promise<void> {
  const storage = options?.storage === undefined ? getDefaultLocalStorage() : options.storage;
  const keyProvider = options?.keyProvider ?? idbKeyProvider;
  if (storage) {
    await storage.remove(AUTO_LOGIN_CREDENTIALS_KEY);
  }
  await keyProvider.clearKey();
  await resetAutoLoginState(storage);
}
