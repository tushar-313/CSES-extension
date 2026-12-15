import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Bookmark, Search } from 'lucide-react';
import shadowCss from '../../styles/shadow.css?inline';
import { PREFERENCES_STORAGE_KEY, sanitizePreferences } from '../../shared/preferences';
import { CUSTOM_WALLPAPER_KEY, loadCustomWallpaper, saveBookmark } from '../../shared/storage';
import { ThemeSceneLayer } from '../../shared/ThemeSceneLayer';
import { getCsesDarkState, getThemeInlineStyle, hasVisualBackdrop, resolveTheme } from '../../shared/themes';
import type {
  AuthState,
  BookmarkRecord,
  Preferences,
  ProblemCatalog,
  ProblemStatus,
  UserProgressRecord,
} from '../../shared/types';

interface ProblemSetBarProps {
  catalog: ProblemCatalog;
  progressMap: Record<number, UserProgressRecord>;
  initialBookmarks: Record<number, BookmarkRecord>;
  authState: AuthState;
  preferences: Preferences;
}

function ProblemSetBar({
  catalog,
  progressMap,
  initialBookmarks,
  authState,
  preferences,
}: ProblemSetBarProps) {
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProblemStatus | 'bookmarked'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'accepted' | 'rate'>('default');
  const [bookmarks, setBookmarks] = useState(initialBookmarks);
  const [csesDark, setCsesDark] = useState<boolean>(getCsesDarkState);
  const [editorPrefs, setEditorPrefs] = useState(preferences.editor);
  const [customWallpaper, setCustomWallpaper] = useState<string | null>(null);

  useEffect(() => {
    loadCustomWallpaper().then(setCustomWallpaper);
  }, []);

  useEffect(() => {
    const onTheme = () => setCsesDark(getCsesDarkState());
    document.addEventListener('theme-changed', onTheme);
    return () => document.removeEventListener('theme-changed', onTheme);
  }, []);

  useEffect(() => {
    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === 'sync' && changes[PREFERENCES_STORAGE_KEY]) {
        const next = sanitizePreferences(changes[PREFERENCES_STORAGE_KEY].newValue);
        setEditorPrefs(next.editor);
      }
      if (area === 'local' && changes[CUSTOM_WALLPAPER_KEY]) {
        const val = changes[CUSTOM_WALLPAPER_KEY].newValue;
        setCustomWallpaper(typeof val === 'string' && val.length > 0 ? val : null);
      }
    };
    chrome.storage?.onChanged?.addListener(onStorageChange);
    const onRuntimeMessage = (
      message: { type?: string; payload?: unknown },
      sender: chrome.runtime.MessageSender,
    ) => {
      if (sender.id !== chrome.runtime.id) return;
      if (message?.type === 'CSES_PREFS_UPDATED' && message.payload) {
        const next = sanitizePreferences(message.payload);
        setEditorPrefs(next.editor);
      }
    };
    chrome.runtime?.onMessage?.addListener(onRuntimeMessage);
    return () => {
      chrome.storage?.onChanged?.removeListener(onStorageChange);
      chrome.runtime?.onMessage?.removeListener(onRuntimeMessage);
    };
  }, []);

  const filteredProblems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = catalog.problems.filter((p) => {
      if (categoryId !== 'all' && p.categoryId !== categoryId) return false;
      if (q && !p.title.toLowerCase().includes(q) && !String(p.id).includes(q)) return false;

      const status = progressMap[p.id]?.status ?? 'unknown';
      if (statusFilter === 'bookmarked') return Boolean(bookmarks[p.id]?.bookmarked);
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      return true;
    });

    if (sortBy === 'accepted') {
      return [...list].sort((a, b) => b.acceptedCount - a.acceptedCount);
    }
    if (sortBy === 'rate') {
      return [...list].sort((a, b) => {
        const ra = a.attemptCount > 0 ? a.acceptedCount / a.attemptCount : 0;
        const rb = b.attemptCount > 0 ? b.acceptedCount / b.attemptCount : 0;
        return rb - ra;
      });
    }
    return list;
  }, [catalog.problems, query, categoryId, statusFilter, sortBy, progressMap, bookmarks]);

  const toggleBookmark = async (problemId: number) => {
    const existing = bookmarks[problemId];
    const nextRecord: BookmarkRecord = {
      problemId,
      bookmarked: !existing?.bookmarked,
      tags: existing?.tags ?? [],
      updatedAt: Date.now(),
    };
    await saveBookmark(nextRecord);
    setBookmarks((prev) => ({ ...prev, [problemId]: nextRecord }));
  };

  const solvedTotal = useMemo(
    () => Object.values(progressMap).filter((p) => p.status === 'solved').length,
    [progressMap],
  );

  const activeTheme = resolveTheme(editorPrefs.theme, csesDark);
  const backdropActive = hasVisualBackdrop(activeTheme, customWallpaper);
  const themeStyle = getThemeInlineStyle(activeTheme, editorPrefs.panelOpacity, customWallpaper);

  const ui = {
    card: backdropActive
      ? 'border-[var(--cses-border)] bg-[var(--cses-bg-surface-glass)] backdrop-blur-md text-[var(--cses-text-primary)]'
      : 'border-[var(--cses-border)] bg-[var(--cses-bg-surface)] text-[var(--cses-text-primary)]',
    input: 'border-[var(--cses-border)] bg-[var(--cses-bg-page-glass)] text-[var(--cses-text-primary)]',
    pillIdle: 'bg-[var(--cses-bg-muted)] text-[var(--cses-text-muted)] hover:text-[var(--cses-text-heading)]',
    rowHover: 'hover:bg-[var(--cses-bg-hover)]',
    link: 'text-[var(--cses-text-primary)] hover:text-[var(--cses-link-hover)]',
    muted: 'text-[var(--cses-text-muted)]',
  };

  return (
    <div style={themeStyle} className={`relative mb-4 overflow-hidden rounded-lg border p-4 text-xs ${ui.card}`}>
      <ThemeSceneLayer
        scene={activeTheme.scene}
        animations={editorPrefs.themeAnimations}
        customWallpaper={customWallpaper}
      />
      <div className="relative z-10">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-sm font-semibold">CSES Enhanced Problem Explorer</span>
          <span className={`ml-2 ${ui.muted}`}>
            {catalog.problems.length} tasks ·{' '}
            {authState.isAuthenticated ? `${solvedTotal} solved` : 'Login on cses.fi to sync progress'}
          </span>
        </div>
        {!authState.isAuthenticated && (
          <a href="/login" className={`rounded px-2.5 py-1 text-[var(--cses-link-hover)] ${ui.pillIdle}`}>
            Sign in on CSES
          </a>
        )}
      </div>

      {preferences.features.topicProgress && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryId('all')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
              categoryId === 'all' ? 'bg-[var(--cses-accent)] text-[var(--cses-accent-text)]' : ui.pillIdle
            }`}
          >
            All ({catalog.problems.length})
          </button>
          {catalog.categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryId(categoryId === c.id ? 'all' : c.id)}
              className={`rounded-full px-2.5 py-1 text-[11px] transition ${
                categoryId === c.id ? 'bg-[var(--cses-link-hover)] text-[var(--cses-accent-text)]' : ui.pillIdle
              }`}
            >
              {c.name} <span className="opacity-70">{c.problemIds.length}</span>
            </button>
          ))}
        </div>
      )}

      {preferences.features.problemSearch && (
        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
          <div className={`flex items-center gap-2 rounded border px-2.5 py-1.5 ${ui.input}`}>
            <Search className={`h-3.5 w-3.5 ${ui.muted}`} />
            <input
              type="text"
              placeholder="Search title or ID..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-transparent outline-none"
            />
          </div>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className={`rounded border px-2 py-1.5 ${ui.input}`}
          >
            <option value="all">All Categories ({catalog.categories.length})</option>
            {catalog.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.problemIds.length})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className={`rounded border px-2 py-1.5 ${ui.input}`}
          >
            <option value="all">All Statuses</option>
            <option value="solved">Solved</option>
            <option value="attempted">Attempted</option>
            <option value="unsolved">Unsolved</option>
            <option value="unknown">Unknown</option>
            {preferences.features.bookmarks && <option value="bookmarked">Bookmarked</option>}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className={`rounded border px-2 py-1.5 ${ui.input}`}
          >
            <option value="default">Default CSES Order</option>
            <option value="accepted">Most Accepted</option>
            <option value="rate">Highest Acceptance %</option>
          </select>
        </div>
      )}

      {(query || categoryId !== 'all' || statusFilter !== 'all' || sortBy !== 'default') && (
        <div className={`max-h-72 space-y-1 overflow-y-auto rounded border p-2 ${ui.input}`}>
          {filteredProblems.slice(0, 100).map((p) => {
            const st = progressMap[p.id]?.status ?? 'unknown';
            const isBm = Boolean(bookmarks[p.id]?.bookmarked);
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded px-2 py-1.5 ${ui.rowHover}`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      st === 'solved'
                        ? 'bg-[var(--cses-success)]'
                        : st === 'attempted'
                          ? 'bg-[var(--cses-warning)]'
                          : st === 'unsolved'
                            ? 'bg-[var(--cses-text-muted)]'
                            : 'bg-[var(--cses-border-subtle)]'
                    }`}
                    title={`Status: ${st}`}
                  />
                  <a href={p.url} className={`font-medium ${ui.link}`}>
                    {p.title}
                  </a>
                  <span className={`text-[11px] ${ui.muted}`}>#{p.id}</span>
                </div>

                <div className="flex items-center gap-3">
                  <span className={`text-[11px] ${ui.muted}`}>
                    {p.acceptedCount} / {p.attemptCount}
                  </span>
                  {preferences.features.bookmarks && (
                    <button
                      type="button"
                      onClick={() => toggleBookmark(p.id)}
                      className={isBm ? 'text-[var(--cses-warning)]' : `${ui.muted}`}
                    >
                      <Bookmark className="h-3.5 w-3.5" fill={isBm ? 'currentColor' : 'none'} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filteredProblems.length === 0 && (
            <div className={`py-4 text-center ${ui.muted}`}>No matching problems.</div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}

export function mountProblemSetEnhancer(
  catalog: ProblemCatalog,
  progressMap: Record<number, UserProgressRecord>,
  bookmarks: Record<number, BookmarkRecord>,
  authState: AuthState,
  preferences: Preferences,
): () => void {
  const content = document.querySelector('.content');
  if (!content) return () => {};

  const host = document.createElement('div');
  host.id = 'cses-enh-problemset-host';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = shadowCss;
  shadow.appendChild(style);

  const mount = document.createElement('div');
  shadow.appendChild(mount);
  content.insertBefore(host, content.firstChild);

  const root = createRoot(mount);
  root.render(
    <ProblemSetBar
      catalog={catalog}
      progressMap={progressMap}
      initialBookmarks={bookmarks}
      authState={authState}
      preferences={preferences}
    />,
  );

  return () => {
    root.unmount();
    host.remove();
  };
}
