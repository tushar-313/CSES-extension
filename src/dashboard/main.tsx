import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Bookmark,
  CheckCircle2,
  Code2,
  ExternalLink,
  Flame,
  Send,
  Target,
  Trophy,
} from 'lucide-react';
import '../styles/extension.css';
import { computeAnalytics, type AnalyticsSummary } from '../shared/analytics';
import { getAllNotes, getAllSubmissions } from '../shared/idb';
import { loadAuthState, loadBookmarksMap, loadCatalog, loadProfileStats, loadProgressMap } from '../shared/storage';
import { ThemeSceneLayer } from '../shared/ThemeSceneLayer';
import { hasVisualBackdrop } from '../shared/themes';
import { useExtensionTheme } from '../shared/useExtensionTheme';
import type { AuthState, BookmarkRecord, CsesProfileStats, ProblemCatalog, ProblemNote } from '../shared/types';

function ProgressRing({ solved, total }: { solved: number; total: number }) {
  const pct = total > 0 ? (solved / total) * 100 : 0;
  const r = 36;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 88 88">
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke="var(--cses-bg-muted)"
          strokeWidth="7"
        />
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke="var(--cses-success)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-base font-bold text-[var(--cses-text-heading)]">{pct.toFixed(1)}%</div>
        <div className="text-[10px] text-[var(--cses-text-muted)]">Complete</div>
      </div>
    </div>
  );
}

function DashboardApp() {
  const { prefs, theme, customWallpaper } = useExtensionTheme();
  const backdropActive = hasVisualBackdrop(theme, customWallpaper);
  const cardBg = backdropActive
    ? 'bg-[var(--cses-bg-surface-glass)] backdrop-blur-md'
    : 'bg-[var(--cses-bg-surface)]';
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [catalog, setCatalog] = useState<ProblemCatalog | null>(null);
  const [profileStats, setProfileStats] = useState<CsesProfileStats | null>(null);
  const [bookmarks, setBookmarks] = useState<Record<number, BookmarkRecord>>({});
  const [notes, setNotes] = useState<Record<number, ProblemNote>>({});
  const [auth, setAuth] = useState<AuthState>({
    isAuthenticated: false,
    username: null,
    checkedAt: 0,
  });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    (async () => {
      const [cat, prog, subs, bms, noteList, authState, pStats] = await Promise.all([
        loadCatalog(),
        loadProgressMap(),
        getAllSubmissions(),
        loadBookmarksMap(),
        getAllNotes(),
        loadAuthState(),
        loadProfileStats(),
      ]);
      setCatalog(cat);
      setBookmarks(bms);
      setAuth(authState);
      setProfileStats(pStats);

      const noteMap: Record<number, ProblemNote> = {};
      for (const n of noteList) noteMap[n.problemId] = n;
      setNotes(noteMap);

      setSummary(computeAnalytics(cat, prog, subs));
      requestAnimationFrame(() => setMounted(true));
    })();
  }, []);

  if (!summary) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-[var(--cses-text-muted)]">
        Loading analytics...
      </div>
    );
  }

  const bookmarkedList = Object.values(bookmarks).filter((b) => b.bookmarked);
  const problemLookup = new Map((catalog?.problems ?? []).map((p) => [p.id, p]));

  return (
    <div className="relative min-h-screen">
      <ThemeSceneLayer
        scene={theme.scene}
        animations={prefs.editor.themeAnimations}
        customWallpaper={customWallpaper}
        className="!fixed"
      />
    <div
      className={`relative z-10 mx-auto max-w-6xl px-6 py-8 text-sm text-[var(--cses-text-primary)] transition-all duration-500 ${
        mounted ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
      }`}
    >
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--cses-border)] pb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--cses-border-subtle)] bg-[var(--cses-success-bg)] text-[var(--cses-success)]">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--cses-text-heading)]">
              CSES Enhanced Analytics
            </h1>
            <p className="text-xs text-[var(--cses-text-muted)]">
              {auth.isAuthenticated
                ? `Synced with ${auth.username} · Local-first progress`
                : 'Local-first progress & extension-observed metrics'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="https://cses.fi/problemset/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cses-border)] bg-[var(--cses-bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--cses-text-primary)] transition hover:border-[var(--cses-border-subtle)] hover:bg-[var(--cses-bg-hover)]"
          >
            Open Problem Set
            <ExternalLink className="h-3.5 w-3.5 text-[var(--cses-text-muted)]" />
          </a>
          {!auth.isAuthenticated && (
            <a
              href="https://cses.fi/login"
              target="_blank"
              rel="noreferrer"
              className="rounded-lg bg-[var(--cses-accent)] px-3 py-1.5 text-xs font-medium text-[var(--cses-accent-text)] transition hover:opacity-90"
            >
              Sign in on CSES
            </a>
          )}
        </div>
      </header>

      {!catalog && (
        <div className="mb-6 rounded-xl border border-[var(--cses-border-subtle)] bg-[var(--cses-warning-bg)] p-4 text-xs text-[var(--cses-warning)]">
          Visit{' '}
          <a href="https://cses.fi/problemset/" target="_blank" rel="noreferrer" className="underline">
            cses.fi/problemset/
          </a>{' '}
          once to populate the problem catalog and topic progress.
        </div>
      )}

      {/* Top Hero Row */}
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-5">
        <div className={`flex items-center gap-4 rounded-xl border border-[var(--cses-border)] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[var(--cses-border-subtle)] md:col-span-2 ${cardBg}`}>
          <ProgressRing
            solved={auth.isAuthenticated ? summary.solvedCount : 0}
            total={summary.totalProblems}
          />
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--cses-text-muted)]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--cses-success)]" />
              Problems Solved
            </div>
            <div className="mt-1 text-3xl font-bold tracking-tight text-[var(--cses-text-heading)]">
              {auth.isAuthenticated ? summary.solvedCount : '—'}
              <span className="ml-1.5 text-sm font-normal text-[var(--cses-text-muted)]">
                / {summary.totalProblems}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-[var(--cses-text-muted)]">
              {auth.isAuthenticated ? 'Synced from CSES' : 'Sign in to sync'}
            </div>
          </div>
        </div>

        <div className={`rounded-xl border border-[var(--cses-border)] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[var(--cses-border-subtle)] ${cardBg}`}>
          <div className="flex items-center justify-between text-xs text-[var(--cses-text-muted)]">
            <span>Attempted</span>
            <Target className="h-4 w-4 text-[var(--cses-warning)]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--cses-warning)]">
            {auth.isAuthenticated ? summary.attemptedCount : '—'}
          </div>
          <div className="mt-1 text-[11px] text-[var(--cses-text-muted)]">Unsolved with attempts</div>
        </div>

        <div className={`rounded-xl border border-[var(--cses-border)] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[var(--cses-border-subtle)] ${cardBg}`}>
          <div className="flex items-center justify-between text-xs text-[var(--cses-text-muted)]">
            <span>CSES Submissions</span>
            <Send className="h-4 w-4 text-[var(--cses-link-hover)]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--cses-text-heading)]">
            {profileStats ? profileStats.submissionCount : summary.observedSubmissions}
          </div>
          <div className="mt-1 text-[11px] text-[var(--cses-text-muted)]">
            {summary.observedSubmissions} observed by extension
          </div>
        </div>

        <div className={`rounded-xl border border-[var(--cses-border)] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[var(--cses-border-subtle)] ${cardBg}`}>
          <div className="flex items-center justify-between text-xs text-[var(--cses-text-muted)]">
            <span>Observed Streak</span>
            <Flame className="h-4 w-4 text-[var(--cses-danger)]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--cses-text-heading)]">{summary.currentStreakDays}d</div>
          <div className="mt-1 text-[11px] text-[var(--cses-text-muted)]">
            Longest: {summary.longestStreakDays}d
          </div>
        </div>
      </div>

      {/* Language Breakdown */}
      {profileStats && profileStats.languages.length > 0 && (
        <section className={`mb-6 rounded-xl border border-[var(--cses-border)] p-5 ${cardBg}`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--cses-text-muted)]">
              <Code2 className="h-4 w-4 text-[var(--cses-link-hover)]" />
              Language Breakdown ({profileStats.username})
            </div>
            {profileStats.lastSubmission && (
              <span className="text-[11px] text-[var(--cses-text-muted)]">
                Last submission: {profileStats.lastSubmission}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {profileStats.languages.map((l) => (
              <div
                key={l.language}
                className="rounded-lg border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-3 py-1.5 transition hover:border-[var(--cses-border-subtle)]"
              >
                <span className="font-semibold text-[var(--cses-text-heading)]">{l.language}</span>{' '}
                <span className="text-[var(--cses-text-muted)]">
                  {l.count} ({l.share})
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Topic-Wise Completion 2-Column Grid */}
      <section className={`mb-6 rounded-xl border border-[var(--cses-border)] p-5 ${cardBg}`}>
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-[var(--cses-text-muted)]">
          Topic-Wise Completion
        </h2>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {summary.topicCompletion.map((t) => {
            const pct = t.total > 0 ? Math.round((t.solved / t.total) * 100) : 0;
            return (
              <div
                key={t.categoryId}
                className="rounded-lg border border-[var(--cses-border)] bg-[var(--cses-bg-page)] p-3 transition hover:border-[var(--cses-border-subtle)]"
              >
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--cses-text-primary)]">{t.categoryName}</span>
                  <span className="font-mono text-[11px] text-[var(--cses-text-muted)]">
                    {auth.isAuthenticated ? `${t.solved}/${t.total} (${pct}%)` : `${t.total} tasks`}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--cses-bg-muted)]">
                  <div
                    className="h-full rounded-full bg-[var(--cses-success)] transition-all duration-700 ease-out"
                    style={{ width: `${auth.isAuthenticated ? pct : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
          {summary.topicCompletion.length === 0 && (
            <div className="text-xs text-[var(--cses-text-muted)]">No catalog synced yet.</div>
          )}
        </div>
      </section>

      {/* Bookmarked Problems */}
      <section className={`rounded-xl border border-[var(--cses-border)] p-5 ${cardBg}`}>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--cses-text-muted)]">
          <Bookmark className="h-4 w-4 text-[var(--cses-warning)]" />
          Bookmarked Problems ({bookmarkedList.length})
        </div>
        <div className="space-y-2 text-xs">
          {bookmarkedList.map((b) => {
            const prob = problemLookup.get(b.problemId);
            const note = notes[b.problemId];
            return (
              <div
                key={b.problemId}
                className="flex items-start justify-between rounded-lg border border-[var(--cses-border)] bg-[var(--cses-bg-page)] p-3 transition hover:border-[var(--cses-border-subtle)]"
              >
                <div>
                  <a
                    href={`https://cses.fi/problemset/task/${b.problemId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-[var(--cses-link-hover)] hover:underline"
                  >
                    {prob?.title ?? `Problem #${b.problemId}`}
                  </a>
                  {note?.content && (
                    <p className="mt-1 whitespace-pre-wrap text-[var(--cses-text-muted)]">{note.content}</p>
                  )}
                </div>
                <span className="font-mono text-[11px] text-[var(--cses-text-muted)]">#{b.problemId}</span>
              </div>
            );
          })}
          {bookmarkedList.length === 0 && (
            <div className="text-[var(--cses-text-muted)]">No bookmarked problems yet.</div>
          )}
        </div>
      </section>
    </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DashboardApp />
  </StrictMode>,
);
