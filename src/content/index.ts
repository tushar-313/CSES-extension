import { parseAuthState, parseProfileStats } from '../parsers/auth';
import { parseProblemSet } from '../parsers/problemset';
import { extractTaskIdFromPath } from '../parsers/task';
import { saveSubmission } from '../shared/idb';
import { loadPreferences } from '../shared/preferences';
import {
  loadBookmarksMap,
  loadCatalog,
  loadProfileStats,
  loadProgressMap,
  saveAuthState,
  saveCatalog,
  saveProfileStats,
  upsertProgressRecords,
} from '../shared/storage';
import { mountProblemSetEnhancer } from './problemset/ProblemSetEnhancer';
import { parseVerdictFromResultHtml } from './submission/SubmissionBridge';
import { injectLeetCodeTheme } from './theme/LeetCodeTheme';
import { injectSampleCopyButtons } from './workspace/SampleCopy';
import { mountSplitWorkspace } from './workspace/WorkspaceMount';

async function injectProblemNavigationBar(taskId: number): Promise<void> {
  const titleBlock = document.querySelector('.navigation .title-block');
  if (!titleBlock || document.getElementById('cses-enh-task-nav')) return;

  const catalog = await loadCatalog();
  if (!catalog) return;

  const idx = catalog.problems.findIndex((p) => p.id === taskId);
  if (idx === -1) return;

  const current = catalog.problems[idx];
  const prev = idx > 0 ? catalog.problems[idx - 1] : null;
  const next = idx < catalog.problems.length - 1 ? catalog.problems[idx + 1] : null;
  const cat = catalog.categories.find((c) => c.id === current.categoryId);
  const accRate =
    current.attemptCount > 0
      ? ((current.acceptedCount / current.attemptCount) * 100).toFixed(1)
      : '—';

  const bar = document.createElement('div');
  bar.id = 'cses-enh-task-nav';
  bar.style.cssText =
    'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;font-size:12px;';

  const meta = document.createElement('div');
  meta.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';

  const idBadge = document.createElement('span');
  idBadge.className = 'cses-enh-id-badge';
  idBadge.textContent = `#${current.id}`;
  idBadge.style.cssText =
    'padding:2px 8px;border-radius:9999px;font-weight:600;';
  meta.appendChild(idBadge);

  if (cat) {
    const catBadge = document.createElement('span');
    catBadge.textContent = cat.name;
    catBadge.style.cssText =
      'background:var(--cses-bg-muted, #1f6feb22);color:var(--cses-link-hover, #58a6ff);border:1px solid var(--cses-border-subtle, #1f6feb55);padding:2px 10px;border-radius:9999px;';
    meta.appendChild(catBadge);
  }

  const rateBadge = document.createElement('span');
  rateBadge.textContent = `Acceptance: ${accRate}%`;
  rateBadge.style.cssText =
    'background:var(--cses-success-bg, #23863622);color:var(--cses-success, #3fb950);border:1px solid var(--cses-border-subtle, #23863655);padding:2px 10px;border-radius:9999px;';
  meta.appendChild(rateBadge);

  const navBtns = document.createElement('div');
  navBtns.style.cssText = 'display:flex;align-items:center;gap:6px;';

  const makeNavLink = (label: string, url: string | null) => {
    const a = document.createElement('a');
    a.className = 'cses-enh-nav-pill';
    a.textContent = label;
    a.style.cssText =
      'padding:3px 10px;border-radius:6px;text-decoration:none;font-size:12px;';
    if (url) {
      a.href = url;
    } else {
      a.style.opacity = '0.4';
      a.style.pointerEvents = 'none';
    }
    return a;
  };

  navBtns.appendChild(makeNavLink('← Prev', prev ? prev.url : null));
  navBtns.appendChild(makeNavLink('Next →', next ? next.url : null));

  bar.appendChild(meta);
  bar.appendChild(navBtns);
  titleBlock.appendChild(bar);
}

async function init(): Promise<void> {
  if (document.documentElement.dataset.csesEnhancedInit === '1') {
    return;
  }
  document.documentElement.dataset.csesEnhancedInit = '1';

  const prefs = await loadPreferences();
  const auth = parseAuthState(document);
  await saveAuthState(auth);

  if (auth.isAuthenticated && auth.username && auth.profileUrl) {
    loadProfileStats().then(async (existing) => {
      if (!existing || Date.now() - existing.syncedAt > 5 * 60_000) {
        try {
          const res = await fetch(auth.profileUrl!, { credentials: 'same-origin' });
          if (res.ok) {
            const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
            const stats = parseProfileStats(doc, auth.username!);
            if (stats) await saveProfileStats(stats);
          }
        } catch {
          // ignore network errors
        }
      }
    });
  }

  if (prefs.features.leetcodeUi) {
    injectLeetCodeTheme(prefs.editor);
  }

  const path = window.location.pathname;

  if (path === '/problemset/' || path === '/problemset' || path.startsWith('/problemset/list')) {
    const parsed = parseProblemSet(document, auth.isAuthenticated);
    if (parsed.ok && parsed.data) {
      await saveCatalog(parsed.data.catalog);
      await upsertProgressRecords(parsed.data.progress);

      if (prefs.features.enhancedProblemSet) {
        const [progressMap, bookmarks] = await Promise.all([
          loadProgressMap(),
          loadBookmarksMap(),
        ]);
        mountProblemSetEnhancer(
          parsed.data.catalog,
          progressMap,
          bookmarks,
          auth,
          prefs,
        );
      }
    }
    return;
  }

  const resultMatch = path.match(/\/problemset\/result\/(\d+)/);
  if (resultMatch) {
    const subId = resultMatch[1];
    const taskLink = document.querySelector<HTMLAnchorElement>('a[href*="/problemset/task/"]');
    const pidMatch = taskLink?.getAttribute('href')?.match(/\/task\/(\d+)/);
    if (pidMatch) {
      const parsed = parseVerdictFromResultHtml(document.body.innerText || document.body.textContent || '');
      await saveSubmission({
        id: subId,
        problemId: Number(pidMatch[1]),
        language: 'CSES',
        verdict: parsed.verdict,
        submittedAt: Date.now(),
        source: 'cses_dom_observed',
      });
    }
    return;
  }

  const taskId = extractTaskIdFromPath(path);
  if (taskId !== null) {
    if (prefs.features.problemNavigation) {
      injectProblemNavigationBar(taskId).catch(() => {});
    }
    if (prefs.features.sampleCopyButtons) {
      injectSampleCopyButtons();
    }
    if (prefs.features.splitScreenWorkspace && prefs.features.integratedEditor) {
      mountSplitWorkspace(taskId, prefs);
    }
  }
}

init().catch((err) => {
  console.warn('[CSES Enhanced] Initialization error:', err);
});
