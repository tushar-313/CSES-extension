import { describe, expect, it, vi } from 'vitest';
import {
  AUTO_LOGIN_COOLDOWN_MS,
  MAX_CONSECUTIVE_FAILURES,
  performAutoLogin,
} from '../src/background/autoLogin';
import {
  AUTO_LOGIN_CREDENTIALS_KEY,
  clearSavedCredentials,
  CredentialDecryptionError,
  DEFAULT_AUTO_LOGIN_CONFIG,
  hasSavedCredentials,
  loadAutoLoginConfig,
  loadAutoLoginState,
  loadDecryptedCredentials,
  saveAutoLoginConfig,
  saveEncryptedCredentials,
  type KeyProvider,
  type LocalStorageAdapter,
} from '../src/shared/credentials';
import {
  CSES_LOGIN_URL,
  isSafeLoginTargetUrl,
  parseAuthFromHtml,
  parseLoginFormHtml,
  parseLoginOutcomeHtml,
} from '../src/shared/loginParser';

function createMemoryStorage(): LocalStorageAdapter & { data: Record<string, unknown> } {
  const data: Record<string, unknown> = {};
  return {
    data,
    async get(keys) {
      if (typeof keys === 'string') {
        return keys in data ? { [keys]: data[keys] } : {};
      }
      const out: Record<string, unknown> = {};
      for (const k of keys) {
        if (k in data) out[k] = data[k];
      }
      return out;
    },
    async set(items) {
      Object.assign(data, items);
    },
    async remove(keys) {
      const list = typeof keys === 'string' ? [keys] : keys;
      for (const k of list) delete data[k];
    },
  };
}

function createMemoryKeyProvider(): KeyProvider {
  let key: CryptoKey | null = null;
  return {
    async getExistingKey() {
      return key;
    },
    async getOrCreateKey() {
      if (!key) {
        key = await crypto.subtle.generateKey(
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt', 'decrypt'],
        );
      }
      return key;
    },
    async clearKey() {
      key = null;
    },
  };
}

const LOGIN_FORM_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="header"><div class="controls"><a class="account" href="/login">Login</a></div></div>
  <div class="content">
    <form action="" method="post">
      <input type="hidden" name="csrf_token" value="tok_abc123">
      <fieldset class="wide">
        <p>Username:<br><input type="text" name="nick" id="nick" value=""></p>
        <p>Password:<br><input type="password" name="pass"></p>
      </fieldset>
      <p><input type="submit" value="Submit"></p>
    </form>
  </div>
</body>
</html>
`;

const LOGGED_IN_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="header"><div class="controls"><a class="account" href="/user/42">tourist</a></div></div>
  <div class="content">Welcome</div>
</body>
</html>
`;

describe('CSES login HTML parser', () => {
  it('validates safe login target URLs strictly', () => {
    expect(isSafeLoginTargetUrl('https://cses.fi/login')).toBe(true);
    expect(isSafeLoginTargetUrl('/login')).toBe(true);
    expect(isSafeLoginTargetUrl('http://cses.fi/login')).toBe(false);
    expect(isSafeLoginTargetUrl('https://evil.example/login')).toBe(false);
    expect(isSafeLoginTargetUrl('https://cses.fi/problemset/')).toBe(false);
  });

  it('parses login form fields, CSRF token, and auth state', () => {
    const form = parseLoginFormHtml(LOGIN_FORM_HTML);
    expect(form.alreadyAuthenticated).toBe(false);
    expect(form.csrfToken).toBe('tok_abc123');
    expect(form.nickFieldName).toBe('nick');
    expect(form.passFieldName).toBe('pass');
    expect(form.actionUrl).toBe(CSES_LOGIN_URL);
    expect(form.hasCaptcha).toBe(false);

    const auth = parseAuthFromHtml(LOGGED_IN_HTML, 1000);
    expect(auth).toEqual({
      isAuthenticated: true,
      username: 'tourist',
      profileUrl: '/user/42',
      checkedAt: 1000,
    });
  });

  it('detects CAPTCHA and wrong credentials outcomes clearly', () => {
    const captchaHtml = `${LOGIN_FORM_HTML}<div class="g-recaptcha" data-sitekey="xyz"></div>`;
    expect(parseLoginFormHtml(captchaHtml).hasCaptcha).toBe(true);
    expect(parseLoginOutcomeHtml(captchaHtml, CSES_LOGIN_URL).errorCode).toBe('captcha_required');

    const badCredsHtml = `
      <div class="header"><div class="controls"><a class="account" href="/login">Login</a></div></div>
      <div class="content"><p class="error">Invalid username or password</p></div>
    `;
    const badOutcome = parseLoginOutcomeHtml(badCredsHtml, CSES_LOGIN_URL);
    expect(badOutcome.ok).toBe(false);
    expect(badOutcome.errorCode).toBe('invalid_credentials');
    expect(badOutcome.error).toContain('Invalid username or password');
  });
});

describe('Web Crypto local credential storage', () => {
  it('defaults auto-login to disabled', async () => {
    const storage = createMemoryStorage();
    const cfg = await loadAutoLoginConfig(storage);
    expect(cfg.enabled).toBe(false);
    expect(DEFAULT_AUTO_LOGIN_CONFIG.enabled).toBe(false);
  });

  it('encrypts credentials with AES-GCM and clears them cleanly', async () => {
    const storage = createMemoryStorage();
    const keyProvider = createMemoryKeyProvider();

    await saveEncryptedCredentials('my_user', 'super_secret_pw!', { storage, keyProvider });
    expect(await hasSavedCredentials(storage)).toBe(true);

    const rawStored = JSON.stringify(storage.data[AUTO_LOGIN_CREDENTIALS_KEY]);
    expect(rawStored).not.toContain('my_user');
    expect(rawStored).not.toContain('super_secret_pw!');

    const decrypted = await loadDecryptedCredentials({ storage, keyProvider });
    expect(decrypted).toEqual({ username: 'my_user', password: 'super_secret_pw!' });

    // Missing key triggers typed decryption error
    await expect(
      loadDecryptedCredentials({ storage, keyProvider: createMemoryKeyProvider() }),
    ).rejects.toBeInstanceOf(CredentialDecryptionError);

    await clearSavedCredentials({ storage, keyProvider });
    expect(await hasSavedCredentials(storage)).toBe(false);
    expect(await loadDecryptedCredentials({ storage, keyProvider })).toBeNull();
  });
});

describe('Background auto-login orchestrator & loop protection', () => {
  it('skips when auto-login is disabled or credentials are missing', async () => {
    const storage = createMemoryStorage();
    const keyProvider = createMemoryKeyProvider();
    const fetchFn = vi.fn();

    const resDisabled = await performAutoLogin('page_load', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(resDisabled.ok).toBe(false);
    expect(resDisabled.skipped).toBe(true);
    expect(resDisabled.errorCode).toBe('disabled');
    expect(fetchFn).not.toHaveBeenCalled();

    await saveAutoLoginConfig(true, storage);
    const resNoCreds = await performAutoLogin('page_load', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(resNoCreds.ok).toBe(false);
    expect(resNoCreds.skipped).toBe(true);
    expect(resNoCreds.errorCode).toBe('no_credentials');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('authenticates against https://cses.fi/login and updates auth state', async () => {
    const storage = createMemoryStorage();
    const keyProvider = createMemoryKeyProvider();
    await saveAutoLoginConfig(true, storage);
    await saveEncryptedCredentials('tourist', 'secret123', { storage, keyProvider });

    const onAuthUpdated = vi.fn().mockResolvedValue(undefined);
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response(LOGIN_FORM_HTML, { status: 200 }))
      .mockResolvedValueOnce(new Response(LOGGED_IN_HTML, { status: 200 }));

    const result = await performAutoLogin('page_load', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => 50_000,
      onAuthUpdated,
    });

    expect(result.ok).toBe(true);
    expect(result.username).toBe('tourist');
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls[0][0]).toBe(CSES_LOGIN_URL);
    expect(fetchFn.mock.calls[1][0]).toBe(CSES_LOGIN_URL);
    const postBody = String(fetchFn.mock.calls[1][1]?.body);
    expect(postBody).toContain('csrf_token=tok_abc123');
    expect(postBody).toContain('nick=tourist');
    expect(postBody).toContain('pass=secret123');
    expect(onAuthUpdated).toHaveBeenCalledWith(
      expect.objectContaining({ isAuthenticated: true, username: 'tourist', profileUrl: '/user/42' }),
    );
  });

  it('halts immediately on invalid credentials or CAPTCHA to prevent retry loops', async () => {
    const storage = createMemoryStorage();
    const keyProvider = createMemoryKeyProvider();
    await saveAutoLoginConfig(true, storage);
    await saveEncryptedCredentials('tourist', 'wrongpass', { storage, keyProvider });

    const badRespHtml = `
      <div class="header"><div class="controls"><a class="account" href="/login">Login</a></div></div>
      <div class="content"><p class="error">Wrong password</p></div>
    `;
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response(LOGIN_FORM_HTML, { status: 200 }))
      .mockResolvedValueOnce(new Response(badRespHtml, { status: 200 }));

    const first = await performAutoLogin('page_load', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => 10_000,
      onAuthUpdated: vi.fn().mockResolvedValue(undefined),
    });

    expect(first.ok).toBe(false);
    expect(first.halted).toBe(true);
    expect(first.errorCode).toBe('invalid_credentials');
    expect(first.error).toContain('Wrong password');

    // Subsequent automatic attempt must NOT hit network
    const second = await performAutoLogin('submit_retry', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => 100_000,
    });
    expect(second.ok).toBe(false);
    expect(second.halted).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('enforces cooldown and max consecutive failure cap for transient errors', async () => {
    const storage = createMemoryStorage();
    const keyProvider = createMemoryKeyProvider();
    await saveAutoLoginConfig(true, storage);
    await saveEncryptedCredentials('tourist', 'secret', { storage, keyProvider });

    let clock = 100_000;
    const fetchFn = vi.fn().mockResolvedValue(new Response('Server Error', { status: 500 }));

    // Attempt 1
    const r1 = await performAutoLogin('page_load', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => clock,
    });
    expect(r1.ok).toBe(false);
    expect(r1.halted).toBe(false);

    // Within cooldown: page_load skipped without network call
    clock += 5_000;
    const skippedCooldown = await performAutoLogin('page_load', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => clock,
    });
    expect(skippedCooldown.skipped).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);

    // After cooldown: Attempt 2 and Attempt 3 -> halts at MAX_CONSECUTIVE_FAILURES
    clock += AUTO_LOGIN_COOLDOWN_MS + 1;
    await performAutoLogin('page_load', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => clock,
    });
    clock += AUTO_LOGIN_COOLDOWN_MS + 1;
    const r3 = await performAutoLogin('page_load', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => clock,
    });
    expect(r3.halted).toBe(true);
    expect(r3.errorCode).toBe('retry_limit_reached');

    const rtState = await loadAutoLoginState(storage);
    expect(rtState.consecutiveFailures).toBe(MAX_CONSECUTIVE_FAILURES);
    expect(rtState.haltedReason).toBe('retry_limit_reached');

    // Attempt 4 blocked by retry limit
    clock += AUTO_LOGIN_COOLDOWN_MS + 1;
    const r4 = await performAutoLogin('submit_retry', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => clock,
    });
    expect(r4.halted).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('blocks unsafe non-CSES login form targets', async () => {
    const storage = createMemoryStorage();
    const keyProvider = createMemoryKeyProvider();
    await saveAutoLoginConfig(true, storage);
    await saveEncryptedCredentials('tourist', 'secret', { storage, keyProvider });

    const evilFormHtml = `
      <form action="https://attacker.example/capture" method="post">
        <input type="hidden" name="csrf_token" value="tok">
        <input type="text" name="nick">
        <input type="password" name="pass">
      </form>
    `;
    const fetchFn = vi.fn().mockResolvedValueOnce(new Response(evilFormHtml, { status: 200 }));

    const res = await performAutoLogin('page_load', {
      storage,
      keyProvider,
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(res.ok).toBe(false);
    expect(res.halted).toBe(true);
    expect(res.errorCode).toBe('unsafe_target');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
