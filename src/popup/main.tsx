import { StrictMode, useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/extension.css';
import {
  clearSavedCredentials,
  getSavedUsernameHint,
  hasSavedCredentials,
  loadAutoLoginConfig,
  loadAutoLoginState,
  resetAutoLoginState,
  saveAutoLoginConfig,
  saveEncryptedCredentials,
} from '../shared/credentials';
import { savePreferences } from '../shared/preferences';
import { loadAuthState } from '../shared/storage';
import { ThemeSceneLayer } from '../shared/ThemeSceneLayer';
import { THEME_PRESETS } from '../shared/themes';
import { useExtensionTheme } from '../shared/useExtensionTheme';
import type {
  AuthState,
  AutoLoginResult,
  FeatureToggles,
  Preferences,
  ThemeId,
} from '../shared/types';

function PopupApp() {
  const { prefs, setPrefs, theme, customWallpaper } = useExtensionTheme();
  const [auth, setAuth] = useState<AuthState>({
    isAuthenticated: false,
    username: null,
    checkedAt: 0,
  });

  const [autoLoginEnabled, setAutoLoginEnabled] = useState(false);
  const [hasCreds, setHasCreds] = useState(false);
  const [savedUsername, setSavedUsername] = useState<string | null>(null);
  const [autoLoginError, setAutoLoginError] = useState<string | null>(null);
  const [showCredForm, setShowCredForm] = useState(false);
  const [credUsername, setCredUsername] = useState('');
  const [credPassword, setCredPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [autoLoginBusy, setAutoLoginBusy] = useState(false);
  const [autoLoginNotice, setAutoLoginNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadAuthState(),
      loadAutoLoginConfig(),
      hasSavedCredentials(),
      getSavedUsernameHint(),
      loadAutoLoginState(),
    ]).then(([authState, cfg, credsPresent, hint, runtime]) => {
      if (!active) return;
      setAuth(authState);
      setAutoLoginEnabled(cfg.enabled);
      setHasCreds(credsPresent);
      setSavedUsername(hint);
      setAutoLoginError(runtime.lastError);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleAutoLogin = async () => {
    const next = !autoLoginEnabled;
    await saveAutoLoginConfig(next);
    setAutoLoginEnabled(next);
    if (next && !hasCreds) {
      setShowCredForm(true);
      setAutoLoginNotice({
        kind: 'success',
        text: 'Auto-Login enabled. Enter your CSES credentials below.',
      });
    } else {
      setAutoLoginNotice({
        kind: 'success',
        text: next ? 'Auto-Login enabled.' : 'Auto-Login disabled.',
      });
    }
  };

  const handleSaveCredentials = async (e: FormEvent) => {
    e.preventDefault();
    const user = credUsername.trim();
    if (!user || !credPassword) {
      setAutoLoginNotice({ kind: 'error', text: 'Enter both username and password.' });
      return;
    }
    setAutoLoginBusy(true);
    try {
      await saveEncryptedCredentials(user, credPassword);
      setCredUsername('');
      setCredPassword('');
      setHasCreds(true);
      setSavedUsername(user);
      setAutoLoginError(null);
      setShowCredForm(false);
      setAutoLoginNotice({
        kind: 'success',
        text: autoLoginEnabled
          ? `Saved locally (encrypted) for "${user}".`
          : `Saved for "${user}". Enable toggle above to activate.`,
      });
    } catch (err) {
      setAutoLoginNotice({ kind: 'error', text: `Save failed: ${String(err)}` });
    } finally {
      setAutoLoginBusy(false);
    }
  };

  const handleClearCredentials = async () => {
    setAutoLoginBusy(true);
    try {
      await clearSavedCredentials();
      setCredUsername('');
      setCredPassword('');
      setHasCreds(false);
      setSavedUsername(null);
      setAutoLoginError(null);
      setShowCredForm(false);
      setAutoLoginNotice({ kind: 'success', text: 'Saved credentials cleared.' });
    } finally {
      setAutoLoginBusy(false);
    }
  };

  const handleLoginNow = async () => {
    setAutoLoginBusy(true);
    setAutoLoginNotice(null);
    try {
      const resp = (await chrome.runtime.sendMessage({
        type: 'AUTO_LOGIN',
        reason: 'manual_test',
      })) as { ok?: boolean; data?: AutoLoginResult; error?: string } | undefined;
      const res = resp?.data;
      const runtime = await loadAutoLoginState();
      setAutoLoginError(runtime.lastError);
      if (res?.ok) {
        setAuth(await loadAuthState());
        setAutoLoginNotice({
          kind: 'success',
          text: `Logged in${res.username ? ` as ${res.username}` : ''}.`,
        });
      } else {
        setAutoLoginNotice({
          kind: 'error',
          text: res?.error || resp?.error || 'Login failed.',
        });
      }
    } catch (err) {
      setAutoLoginNotice({ kind: 'error', text: `Login request failed: ${String(err)}` });
    } finally {
      setAutoLoginBusy(false);
    }
  };

  const handleResetError = async () => {
    await resetAutoLoginState();
    setAutoLoginError(null);
    setAutoLoginNotice({ kind: 'success', text: 'Retry counter reset.' });
  };

  const toggleFeature = async (key: keyof FeatureToggles) => {
    const next: Preferences = {
      ...prefs,
      features: { ...prefs.features, [key]: !prefs.features[key] },
    };
    setPrefs(await savePreferences(next));
  };

  const quickToggles: Array<{ key: keyof FeatureToggles; label: string }> = [
    { key: 'leetcodeUi', label: 'LeetCode-Style UI' },
    { key: 'splitScreenWorkspace', label: 'Split-Screen Workspace' },
    { key: 'integratedEditor', label: 'Integrated Editor (CM6)' },
    { key: 'enhancedProblemSet', label: 'Enhanced Problem Set' },
    { key: 'sampleCopyButtons', label: 'Sample Copy Buttons' },
    { key: 'notes', label: 'Personal Notes' },
    { key: 'bookmarks', label: 'Bookmarks' },
  ];

  const changeTheme = async (theme: ThemeId) => {
    const next: Preferences = {
      ...prefs,
      editor: { ...prefs.editor, theme },
    };
    setPrefs(await savePreferences(next));
  };

  return (
    <div className="relative w-[360px] min-w-[360px] overflow-hidden p-4 text-xs text-[var(--cses-text-primary)]" style={{ width: 360, minWidth: 360 }}>
      <ThemeSceneLayer
        scene={theme.scene}
        animations={prefs.editor.themeAnimations}
        customWallpaper={customWallpaper}
      />
      <div className="relative z-10">
      <div className="mb-3 flex items-center justify-between border-b border-[var(--cses-border)] pb-3">
        <div>
          <h1 className="text-sm font-semibold text-[var(--cses-text-heading)]">CSES Enhanced</h1>
          <p className="text-[11px] text-[var(--cses-text-muted)]">
            {auth.isAuthenticated
              ? `Signed in as ${auth.username}`
              : 'CSES session not detected'}
          </p>
        </div>
        <span
          className={`h-2.5 w-2.5 rounded-full ${
            auth.isAuthenticated ? 'bg-[var(--cses-success)]' : 'bg-[var(--cses-text-muted)]'
          }`}
        />
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => chrome.tabs.create({ url: 'https://cses.fi/problemset/' })}
          className="whitespace-nowrap rounded border border-[var(--cses-border)] bg-[var(--cses-bg-surface)] px-3 py-2 text-center font-medium hover:bg-[var(--cses-bg-hover)]"
        >
          Problem Set
        </button>
        <button
          type="button"
          onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') })}
          className="whitespace-nowrap rounded border border-[var(--cses-border)] bg-[var(--cses-bg-surface)] px-3 py-2 text-center font-medium text-[var(--cses-success)] hover:bg-[var(--cses-bg-hover)]"
        >
          Analytics
        </button>
      </div>

      <div className="mb-3 rounded border border-[var(--cses-border)] bg-[var(--cses-bg-surface)] p-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-[var(--cses-text-heading)]">Auto-Login</div>
            <div className="text-[11px] text-[var(--cses-text-muted)]">
              {hasCreds
                ? `Saved for "${savedUsername ?? 'CSES'}" (encrypted)`
                : 'No credentials saved'}
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-2 py-1 text-[11px]">
            <input
              type="checkbox"
              checked={autoLoginEnabled}
              onChange={handleToggleAutoLogin}
            />
            <span>{autoLoginEnabled ? 'On' : 'Off'}</span>
          </label>
        </div>

        {autoLoginError && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded border border-[var(--cses-danger)] bg-[var(--cses-danger-bg)] px-2 py-1.5 text-[11px] text-[var(--cses-danger)]">
            <span className="line-clamp-2">{autoLoginError}</span>
            <button type="button" onClick={handleResetError} className="shrink-0 underline">
              Reset
            </button>
          </div>
        )}

        {autoLoginNotice && (
          <div
            className={`mt-2 rounded border px-2 py-1.5 text-[11px] ${
              autoLoginNotice.kind === 'error'
                ? 'border-[var(--cses-danger)] bg-[var(--cses-danger-bg)] text-[var(--cses-danger)]'
                : 'border-[var(--cses-success)] bg-[var(--cses-success-bg)] text-[var(--cses-success)]'
            }`}
          >
            {autoLoginNotice.text}
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => setShowCredForm((v) => !v)}
            className="flex-1 rounded bg-[var(--cses-accent)] px-2.5 py-1.5 font-medium text-[var(--cses-accent-text)] hover:opacity-90"
          >
            {showCredForm
              ? 'Hide Form'
              : hasCreds
                ? 'Update CSES ID'
                : 'Add CSES ID'}
          </button>
          {hasCreds && (
            <>
              <button
                type="button"
                disabled={autoLoginBusy}
                onClick={handleLoginNow}
                className="rounded border border-[var(--cses-border)] bg-[var(--cses-bg-muted)] px-2.5 py-1.5 font-medium hover:bg-[var(--cses-bg-hover)] disabled:opacity-50"
              >
                {autoLoginBusy ? '...' : 'Login'}
              </button>
              <button
                type="button"
                disabled={autoLoginBusy}
                onClick={handleClearCredentials}
                className="rounded bg-[var(--cses-danger)] px-2.5 py-1.5 font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                Clear
              </button>
            </>
          )}
        </div>

        {showCredForm && (
          <form onSubmit={handleSaveCredentials} className="mt-2.5 space-y-2 border-t border-[var(--cses-border)] pt-2.5">
            <input
              type="text"
              autoComplete="off"
              value={credUsername}
              onChange={(e) => setCredUsername(e.target.value)}
              placeholder={savedUsername ? `CSES username (${savedUsername})` : 'CSES username'}
              className="w-full rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-2.5 py-1.5 text-xs text-[var(--cses-text-primary)] outline-none focus:border-[var(--cses-accent)]"
            />
            <div className="flex items-center gap-1">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="off"
                value={credPassword}
                onChange={(e) => setCredPassword(e.target.value)}
                placeholder="CSES password"
                className="w-full rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-2.5 py-1.5 text-xs text-[var(--cses-text-primary)] outline-none focus:border-[var(--cses-accent)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="shrink-0 rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-2 py-1.5 text-[11px] hover:bg-[var(--cses-bg-hover)]"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <button
              type="submit"
              disabled={autoLoginBusy || !credUsername.trim() || !credPassword}
              className="w-full rounded bg-[var(--cses-accent)] py-1.5 font-medium text-[var(--cses-accent-text)] hover:opacity-90 disabled:opacity-50"
            >
              {autoLoginBusy ? 'Encrypting...' : 'Save Credentials'}
            </button>
            <p className="text-[10px] text-[var(--cses-text-muted)]">
              Encrypted locally with Web Crypto in chrome.storage.local. Never synced.
            </p>
          </form>
        )}
      </div>

      <div className="mb-3">
        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-[var(--cses-text-muted)]">
          Theme Studio
        </label>
        <select
          value={prefs.editor.theme}
          onChange={(e) => changeTheme(e.target.value as ThemeId)}
          className="w-full rounded border border-[var(--cses-border)] bg-[var(--cses-bg-surface)] px-2.5 py-1.5 text-xs text-[var(--cses-text-primary)]"
        >
          <option value="sync">Sync with CSES</option>
          {THEME_PRESETS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-4 space-y-1.5">
        <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--cses-text-muted)]">
          Quick Toggles
        </div>
        {quickToggles.map(({ key, label }) => (
          <label
            key={key}
            className="flex cursor-pointer items-center justify-between rounded border border-[var(--cses-border)] bg-[var(--cses-bg-surface)] px-3 py-2 hover:border-[var(--cses-border-subtle)]"
          >
            <span>{label}</span>
            <input
              type="checkbox"
              checked={prefs.features[key]}
              onChange={() => toggleFeature(key)}
            />
          </label>
        ))}
      </div>

      <button
        type="button"
        onClick={() => chrome.runtime.openOptionsPage()}
        className="w-full rounded bg-[var(--cses-bg-muted)] py-2 font-medium text-[var(--cses-text-primary)] hover:bg-[var(--cses-bg-hover)]"
      >
        All Settings & Backup
      </button>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PopupApp />
  </StrictMode>,
);
