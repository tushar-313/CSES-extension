import {
  CredentialDecryptionError,
  hasSavedCredentials,
  idbKeyProvider,
  loadAutoLoginConfig,
  loadAutoLoginState,
  loadDecryptedCredentials,
  saveAutoLoginState,
  type KeyProvider,
  type LocalStorageAdapter,
} from '../shared/credentials';
import {
  CSES_LOGIN_URL,
  isSafeLoginTargetUrl,
  parseLoginFormHtml,
  parseLoginOutcomeHtml,
} from '../shared/loginParser';
import { saveAuthState } from '../shared/storage';
import type {
  AuthState,
  AutoLoginErrorCode,
  AutoLoginReason,
  AutoLoginResult,
  AutoLoginRuntimeState,
  AutoLoginStatusSnapshot,
  CsesCredentials,
} from '../shared/types';

export const MAX_CONSECUTIVE_FAILURES = 3;
export const AUTO_LOGIN_COOLDOWN_MS = 30_000;

const IMMEDIATE_HALT_CODES = new Set<AutoLoginErrorCode>([
  'invalid_credentials',
  'captcha_required',
  'decrypt_failed',
  'unsafe_target',
  'rate_limited',
]);

export interface AutoLoginDependencies {
  storage?: LocalStorageAdapter | null;
  keyProvider?: KeyProvider;
  fetchFn?: typeof fetch;
  now?: () => number;
  onAuthUpdated?: (auth: AuthState) => Promise<void>;
}

let inFlightLogin: Promise<AutoLoginResult> | null = null;

async function recordFailure(
  errorCode: AutoLoginErrorCode,
  error: string,
  nowMs: number,
  prevState: AutoLoginRuntimeState,
  storage?: LocalStorageAdapter | null,
): Promise<AutoLoginResult> {
  const nextFailures = prevState.consecutiveFailures + 1;
  const shouldHalt =
    IMMEDIATE_HALT_CODES.has(errorCode) || nextFailures >= MAX_CONSECUTIVE_FAILURES;
  const haltedReason: AutoLoginErrorCode | null = shouldHalt
    ? IMMEDIATE_HALT_CODES.has(errorCode)
      ? errorCode
      : 'retry_limit_reached'
    : null;

  const finalMessage =
    haltedReason === 'retry_limit_reached'
      ? `${error} Auto-login paused after ${nextFailures} failed attempts.`
      : error;

  await saveAutoLoginState(
    {
      consecutiveFailures: nextFailures,
      lastAttemptAt: nowMs,
      lastSuccessAt: prevState.lastSuccessAt,
      haltedReason,
      lastError: finalMessage,
      lastErrorCode: errorCode,
    },
    storage,
  );

  return {
    ok: false,
    halted: Boolean(haltedReason),
    errorCode: haltedReason ?? errorCode,
    error: finalMessage,
  };
}

async function executeAutoLogin(
  reason: AutoLoginReason,
  deps: AutoLoginDependencies = {},
): Promise<AutoLoginResult> {
  const nowFn = deps.now ?? Date.now;
  const fetchFn = deps.fetchFn ?? fetch;
  const storage = deps.storage;
  const keyProvider = deps.keyProvider ?? idbKeyProvider;
  const onAuthUpdated = deps.onAuthUpdated ?? saveAuthState;
  const nowMs = nowFn();

  const config = await loadAutoLoginConfig(storage);
  if (!config.enabled && reason !== 'manual_test') {
    return {
      ok: false,
      skipped: true,
      errorCode: 'disabled',
      error: 'Auto-login is disabled.',
    };
  }

  const hasCreds = await hasSavedCredentials(storage);
  if (!hasCreds) {
    return {
      ok: false,
      skipped: true,
      errorCode: 'no_credentials',
      error: 'No CSES credentials saved.',
    };
  }

  const state = await loadAutoLoginState(storage);

  if (reason !== 'manual_test') {
    if (state.haltedReason) {
      return {
        ok: false,
        halted: true,
        errorCode: state.haltedReason,
        error: state.lastError ?? 'Auto-login paused after an error. Update credentials in Settings.',
      };
    }

    if (state.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      return {
        ok: false,
        halted: true,
        errorCode: 'retry_limit_reached',
        error: state.lastError ?? 'Auto-login retry limit reached. Please sign in manually.',
      };
    }

    if (
      reason === 'page_load' &&
      state.lastAttemptAt > 0 &&
      nowMs - state.lastAttemptAt < AUTO_LOGIN_COOLDOWN_MS
    ) {
      return {
        ok: false,
        skipped: true,
        errorCode: state.lastErrorCode ?? undefined,
        error: state.lastError ?? undefined,
      };
    }
  }

  let creds: CsesCredentials | null = null;
  try {
    creds = await loadDecryptedCredentials({ storage, keyProvider });
  } catch (err) {
    const message =
      err instanceof CredentialDecryptionError
        ? err.message
        : 'Could not decrypt saved CSES credentials. Please re-save them in Settings.';
    return recordFailure('decrypt_failed', message, nowMs, state, storage);
  }

  if (!creds) {
    return {
      ok: false,
      skipped: true,
      errorCode: 'no_credentials',
      error: 'No CSES credentials saved.',
    };
  }

  try {
    const getRes = await fetchFn(CSES_LOGIN_URL, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });

    if (getRes.status === 429 || getRes.status === 403) {
      const body = await getRes.text().catch(() => '');
      const parsed = parseLoginOutcomeHtml(body, getRes.url || CSES_LOGIN_URL);
      if (parsed.errorCode === 'captcha_required') {
        return recordFailure('captcha_required', parsed.error!, nowMs, state, storage);
      }
      return recordFailure(
        'rate_limited',
        `CSES login blocked (HTTP ${getRes.status}). Please sign in manually.`,
        nowMs,
        state,
        storage,
      );
    }

    if (!getRes.ok) {
      return recordFailure(
        'network_error',
        `CSES login page returned HTTP ${getRes.status}.`,
        nowMs,
        state,
        storage,
      );
    }

    const loginPageHtml = await getRes.text();
    const form = parseLoginFormHtml(loginPageHtml);

    if (form.alreadyAuthenticated) {
      const auth: AuthState = {
        isAuthenticated: true,
        username: form.username,
        profileUrl: form.profileUrl,
        checkedAt: nowFn(),
      };
      await onAuthUpdated(auth);
      await saveAutoLoginState(
        {
          consecutiveFailures: 0,
          lastAttemptAt: nowMs,
          lastSuccessAt: nowMs,
          haltedReason: null,
          lastError: null,
          lastErrorCode: null,
        },
        storage,
      );
      return {
        ok: true,
        alreadyAuthenticated: true,
        username: form.username,
        profileUrl: form.profileUrl,
      };
    }

    if (form.hasCaptcha) {
      return recordFailure(
        'captcha_required',
        'CSES requires CAPTCHA verification. Please sign in manually on cses.fi/login.',
        nowMs,
        state,
        storage,
      );
    }

    if (!form.csrfToken) {
      return recordFailure(
        'csrf_missing',
        'Could not locate CSES login CSRF token. Please sign in manually on cses.fi/login.',
        nowMs,
        state,
        storage,
      );
    }

    if (!isSafeLoginTargetUrl(form.actionUrl) || !isSafeLoginTargetUrl(CSES_LOGIN_URL)) {
      return recordFailure(
        'unsafe_target',
        'Blocked auto-login because the form target did not match https://cses.fi/login.',
        nowMs,
        state,
        storage,
      );
    }

    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(form.hiddenFields)) {
      body.set(k, v);
    }
    body.set(form.nickFieldName, creds.username);
    body.set(form.passFieldName, creds.password);

    const postRes = await fetchFn(CSES_LOGIN_URL, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    if (postRes.status === 429 || postRes.status === 403) {
      const postHtml = await postRes.text().catch(() => '');
      const parsed = parseLoginOutcomeHtml(postHtml, postRes.url || CSES_LOGIN_URL);
      if (parsed.errorCode === 'captcha_required') {
        return recordFailure('captcha_required', parsed.error!, nowMs, state, storage);
      }
      return recordFailure(
        'rate_limited',
        `CSES rejected login request (HTTP ${postRes.status}). Please sign in manually.`,
        nowMs,
        state,
        storage,
      );
    }

    if (!postRes.ok) {
      return recordFailure(
        'network_error',
        `CSES login submission returned HTTP ${postRes.status}.`,
        nowMs,
        state,
        storage,
      );
    }

    const postHtml = await postRes.text();
    const outcome = parseLoginOutcomeHtml(postHtml, postRes.url || CSES_LOGIN_URL);

    if (outcome.ok) {
      const auth: AuthState = {
        isAuthenticated: true,
        username: outcome.username,
        profileUrl: outcome.profileUrl,
        checkedAt: nowFn(),
      };
      await onAuthUpdated(auth);
      await saveAutoLoginState(
        {
          consecutiveFailures: 0,
          lastAttemptAt: nowMs,
          lastSuccessAt: nowMs,
          haltedReason: null,
          lastError: null,
          lastErrorCode: null,
        },
        storage,
      );
      return {
        ok: true,
        username: outcome.username,
        profileUrl: outcome.profileUrl,
      };
    }

    return recordFailure(
      outcome.errorCode ?? 'unknown',
      outcome.error ?? 'Auto-login failed. Please sign in manually on cses.fi/login.',
      nowMs,
      state,
      storage,
    );
  } catch (err) {
    return recordFailure(
      'network_error',
      `Network error while attempting CSES login: ${String(err)}`,
      nowMs,
      state,
      storage,
    );
  } finally {
    creds = null;
  }
}

export async function performAutoLogin(
  reason: AutoLoginReason = 'page_load',
  deps: AutoLoginDependencies = {},
): Promise<AutoLoginResult> {
  if (inFlightLogin) {
    return inFlightLogin;
  }
  inFlightLogin = executeAutoLogin(reason, deps).finally(() => {
    inFlightLogin = null;
  });
  return inFlightLogin;
}

export async function getAutoLoginStatusSnapshot(
  storage?: LocalStorageAdapter | null,
): Promise<AutoLoginStatusSnapshot> {
  const [config, hasCredentials, runtime] = await Promise.all([
    loadAutoLoginConfig(storage),
    hasSavedCredentials(storage),
    loadAutoLoginState(storage),
  ]);
  return {
    enabled: config.enabled,
    hasCredentials,
    runtime,
  };
}
