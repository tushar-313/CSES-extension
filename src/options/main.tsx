import { StrictMode, useState, type ChangeEvent } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/extension.css';
import {
  clearAllIdbData,
  getAllDrafts,
  getAllNotes,
  getAllSnippets,
  getAllSubmissions,
  getAllTemplates,
  saveNote,
  saveSnippet,
  saveSubmission,
  saveTemplate,
} from '../shared/idb';
import { savePreferences } from '../shared/preferences';
import { loadBookmarksMap, saveBookmark } from '../shared/storage';
import { ThemeSceneLayer } from '../shared/ThemeSceneLayer';
import { THEME_PRESETS, hasVisualBackdrop } from '../shared/themes';
import { useExtensionTheme } from '../shared/useExtensionTheme';
import type { FeatureToggles, Preferences, ThemeId } from '../shared/types';

const FEATURE_LABELS: Array<{ key: keyof FeatureToggles; label: string; desc: string }> = [
  { key: 'leetcodeUi', label: 'LeetCode-Style UI', desc: 'Modern dark IDE surfaces, badges, Prev/Next navigation, and problem cards.' },
  { key: 'enhancedProblemSet', label: 'Enhanced Problem Set', desc: 'Search, filter, and sort bar on /problemset/.' },
  { key: 'problemSearch', label: 'Problem Search', desc: 'Instant title and ID search inside Problem Explorer.' },
  { key: 'progressIndicators', label: 'Progress Indicators', desc: 'Show solved/attempted/unknown status dots.' },
  { key: 'topicProgress', label: 'Topic Progress', desc: 'Track completion across all 18 CSES categories.' },
  { key: 'splitScreenWorkspace', label: 'Split-Screen Workspace', desc: 'Side-by-side statement and editor on task pages.' },
  { key: 'integratedEditor', label: 'Integrated CodeMirror 6 Editor', desc: 'Syntax-highlighted editor with local draft autosave.' },
  { key: 'sampleCopyButtons', label: 'Sample Copy Buttons', desc: 'One-click copy buttons on Example Input/Output blocks.' },
  { key: 'notes', label: 'Personal Notes', desc: 'Per-problem local plain-text notes drawer.' },
  { key: 'bookmarks', label: 'Bookmarks', desc: 'Save problems for revision.' },
  { key: 'analyticsDashboard', label: 'Analytics Dashboard', desc: 'Topic progress, observed heatmap, and streaks.' },
  { key: 'problemNavigation', label: 'Problem Navigation', desc: 'Quick navigation helpers across tasks.' },
  { key: 'focusMode', label: 'Focus / Full-Screen Mode', desc: 'Collapse statement pane for distraction-free coding.' },
  { key: 'darkModeSync', label: 'Dark Mode Sync', desc: 'Sync editor theme with CSES dark mode.' },
];

function OptionsApp() {
  const { prefs, setPrefs, theme, customWallpaper } = useExtensionTheme();
  const [status, setStatus] = useState('');
  const backdropActive = hasVisualBackdrop(theme, customWallpaper);
  const cardCls = backdropActive
    ? 'border-[var(--cses-border)] bg-[var(--cses-bg-surface-glass)] backdrop-blur-md'
    : 'border-[var(--cses-border)] bg-[var(--cses-bg-surface)]';

  const selectTheme = async (theme: ThemeId) => {
    const next: Preferences = {
      ...prefs,
      editor: { ...prefs.editor, theme },
    };
    setPrefs(await savePreferences(next));
    setStatus('Theme updated');
  };

  const toggleFeature = async (key: keyof FeatureToggles) => {
    const next: Preferences = {
      ...prefs,
      features: { ...prefs.features, [key]: !prefs.features[key] },
    };
    setPrefs(await savePreferences(next));
    setStatus('Preferences saved');
  };

  const handleExportBackup = async () => {
    const [drafts, notes, snippets, templates, submissions, bookmarks] = await Promise.all([
      getAllDrafts(),
      getAllNotes(),
      getAllSnippets(),
      getAllTemplates(),
      getAllSubmissions(),
      loadBookmarksMap(),
    ]);
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      preferences: prefs,
      bookmarks,
      drafts,
      notes,
      snippets,
      templates,
      submissions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cses-enhanced-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Backup exported');
  };

  const handleImportBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.preferences) {
        setPrefs(await savePreferences(parsed.preferences));
      }
      if (parsed.bookmarks && typeof parsed.bookmarks === 'object') {
        for (const rec of Object.values(parsed.bookmarks)) {
          await saveBookmark(rec as Parameters<typeof saveBookmark>[0]);
        }
      }
      if (Array.isArray(parsed.notes)) {
        for (const n of parsed.notes) {
          if (typeof n.problemId === 'number' && typeof n.content === 'string') {
            await saveNote(n.problemId, n.content);
          }
        }
      }
      if (Array.isArray(parsed.snippets)) {
        for (const s of parsed.snippets) await saveSnippet(s);
      }
      if (Array.isArray(parsed.templates)) {
        for (const t of parsed.templates) await saveTemplate(t.language, t.code);
      }
      if (Array.isArray(parsed.submissions)) {
        for (const sub of parsed.submissions) await saveSubmission(sub);
      }
      setStatus('Backup imported successfully');
    } catch {
      setStatus('Invalid backup JSON file');
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Delete all local drafts, notes, snippets, and submission logs?')) return;
    await clearAllIdbData();
    setStatus('All IndexedDB data cleared');
  };

  return (
    <div className="relative min-h-screen">
      <ThemeSceneLayer
        scene={theme.scene}
        animations={prefs.editor.themeAnimations}
        customWallpaper={customWallpaper}
        className="!fixed"
      />
    <div className="relative z-10 mx-auto max-w-3xl p-8 text-sm text-[var(--cses-text-primary)]">
      <div className="mb-6 flex items-center justify-between border-b border-[var(--cses-border)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--cses-text-heading)]">CSES Enhanced — Settings</h1>
          <p className="text-xs text-[var(--cses-text-muted)]">
            Toggle individual enhancements. Disabled features do not inject UI onto cses.fi.
          </p>
        </div>
        {status && <span className="text-xs text-[var(--cses-success)]">{status}</span>}
      </div>

      <section className={`mb-8 rounded-lg border p-4 ${cardCls}`}>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--cses-text-muted)]">
              Theme Studio
            </h2>
            <p className="mt-0.5 text-xs text-[var(--cses-text-muted)]">
              Applies live across CSES pages, editor, popup, and analytics.
            </p>
          </div>
          <select
            value={prefs.editor.theme}
            onChange={(e) => selectTheme(e.target.value as ThemeId)}
            className="rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-3 py-1.5 text-xs text-[var(--cses-text-primary)]"
          >
            <option value="sync">Sync with CSES</option>
            {THEME_PRESETS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {THEME_PRESETS.map((t) => {
            const active = prefs.editor.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTheme(t.id)}
                className={`flex items-center justify-between rounded border px-2.5 py-2 text-left text-xs transition ${
                  active
                    ? 'border-[var(--cses-accent)] bg-[var(--cses-bg-muted)] font-semibold'
                    : 'border-[var(--cses-border)] bg-[var(--cses-bg-page)] hover:bg-[var(--cses-bg-hover)]'
                }`}
              >
                <span className="truncate">{t.name}</span>
                <span
                  className="ml-1.5 h-3 w-3 shrink-0 rounded-full border border-black/20"
                  style={{ backgroundColor: t.colors.accent }}
                />
              </button>
            );
          })}
        </div>
      </section>

      <section className="mb-8 space-y-2">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--cses-text-muted)]">
          Feature Toggles
        </h2>
        {FEATURE_LABELS.map(({ key, label, desc }) => (
          <label
            key={key}
            className={`flex cursor-pointer items-center justify-between rounded-lg border px-4 py-3 ${cardCls}`}
          >
            <div>
              <div className="font-medium text-[var(--cses-text-heading)]">{label}</div>
              <div className="text-xs text-[var(--cses-text-muted)]">{desc}</div>
            </div>
            <input
              type="checkbox"
              checked={prefs.features[key]}
              onChange={() => toggleFeature(key)}
            />
          </label>
        ))}
      </section>

      <section className={`rounded-lg border p-4 ${cardCls}`}>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--cses-text-muted)]">
          Data Backup & Reset
        </h2>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={handleExportBackup}
            className="rounded bg-[var(--cses-accent)] px-3 py-2 font-medium text-[var(--cses-accent-text)] hover:opacity-90"
          >
            Export JSON Backup
          </button>
          <label className="cursor-pointer rounded bg-[var(--cses-bg-muted)] px-3 py-2 font-medium hover:bg-[var(--cses-bg-hover)]">
            Import JSON Backup
            <input type="file" accept="application/json" onChange={handleImportBackup} className="hidden" />
          </label>
          <button
            type="button"
            onClick={handleClearAll}
            className="rounded bg-[var(--cses-danger)] px-3 py-2 font-medium text-white hover:opacity-90"
          >
            Clear Local Data
          </button>
        </div>
      </section>
    </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OptionsApp />
  </StrictMode>,
);
