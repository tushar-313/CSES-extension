import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/extension.css';
import { savePreferences } from '../shared/preferences';
import { loadAuthState } from '../shared/storage';
import { ThemeSceneLayer } from '../shared/ThemeSceneLayer';
import { THEME_PRESETS } from '../shared/themes';
import { useExtensionTheme } from '../shared/useExtensionTheme';
import type { AuthState, FeatureToggles, Preferences, ThemeId } from '../shared/types';

function PopupApp() {
  const { prefs, setPrefs, theme, customWallpaper } = useExtensionTheme();
  const [auth, setAuth] = useState<AuthState>({
    isAuthenticated: false,
    username: null,
    checkedAt: 0,
  });

  useEffect(() => {
    loadAuthState().then(setAuth);
  }, []);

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

      <div className="mb-4 grid grid-cols-2 gap-2">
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
