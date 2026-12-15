import { parseAuthState, parseProfileStats } from '../parsers/auth';
import { parseProblemSet } from '../parsers/problemset';
import { extractTaskIdFromPath } from '../parsers/task';
import { saveSubmission } from '../shared/idb';
import { loadPreferences, PREFERENCES_STORAGE_KEY, sanitizePreferences } from '../shared/preferences';
import {
  AUTH_STATE_KEY,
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
import {
  parseVerdictFromResultHtml,
  requestAutoLogin,
} from './submission/SubmissionBridge';
import { injectLeetCodeTheme } from './theme/LeetCodeTheme';
import { injectSampleCopyButtons } from './workspace/SampleCopy';
import { mountSplitWorkspace } from './workspace/WorkspaceMount';
import type { AuthState, AutoLoginResult, Preferences } from '../shared/types';

const AUTH_EXEMPT_PATHS = ['/login', '/logout', '/register', '/reset'];

function isAuthExemptPath(pathname: string): boolean {
  return AUTH_EXEMPT_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function updateHeaderAccountDom(username: string | null, profileUrl: string | null | undefined): void {
  if (!username) return;
  const accountLink = document.querySelector<HTMLAnchorElement>('.header .controls a.account');
  if (!accountLink) return;
  accountLink.textContent = username;
  if (profileUrl && profileUrl.startsWith('/user/')) {
    accountLink.setAttribute('href', profileUrl);
  }
}

function showAutoLoginErrorBanner(errorMessage: string): void {
  const container = document.querySelector('.content') ?? document.body;
  if (!container || document.getElementById('cses-enh-autologin-error')) return;

  const banner = document.createElement('div');
  banner.id = 'cses-enh-autologin-error';
  banner.style.cssText =
    'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;margin-bottom:12px;border-radius:6px;border:1px solid #f85149;background:rgba(248,81,73,0.12);color:#f85149;font-size:12px;';

  const msgSpan = document.createElement('span');
  msgSpan.textContent = `Auto-login failed: ${errorMessage}`;
  banner.appendChild(msgSpan);

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;align-items:center;gap:10px;';

  const loginLink = document.createElement('a');
  loginLink.href = '/login';
  loginLink.textContent = 'Sign in manually';
  loginLink.style.cssText = 'color:inherit;text-decoration:underline;';
  actions.appendChild(loginLink);

  const settingsBtn = document.createElement('button');
  settingsBtn.type = 'button';
  settingsBtn.textContent = 'Settings';
  settingsBtn.style.cssText =
    'background:none;border:none;color:inherit;text-decoration:underline;cursor:pointer;padding:0;font:inherit;';
  settingsBtn.addEventListener('click', () => {
    chrome.runtime?.sendMessage?.({ type: 'OPEN_OPTIONS' });
  });
  actions.appendChild(settingsBtn);

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.textContent = '×';
  dismissBtn.setAttribute('aria-label', 'Dismiss auto-login error');
  dismissBtn.style.cssText =
    'background:none;border:none;color:inherit;cursor:pointer;padding:0 4px;font-size:14px;line-height:1;';
  dismissBtn.addEventListener('click', () => banner.remove());
  actions.appendChild(dismissBtn);

  banner.appendChild(actions);
  container.insertBefore(banner, container.firstChild);
}

async function syncProfileStatsIfStale(username: string, profileUrl: string): Promise<void> {
  const existing = await loadProfileStats();
  if (existing && Date.now() - existing.syncedAt <= 5 * 60_000) return;
  try {
    const res = await fetch(profileUrl, { credentials: 'same-origin' });
    if (res.ok) {
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      const stats = parseProfileStats(doc, username);
      if (stats) await saveProfileStats(stats);
    }
  } catch {
    // ignore network errors
  }
}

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

function syncNativeProblemSetIcons(freshDoc: Document): void {
  const freshScores = new Map<string, string>();
  for (const li of Array.from(freshDoc.querySelectorAll('ul.task-list li.task'))) {
    const href = li.querySelector('a')?.getAttribute('href');
    const scoreClass = li.querySelector('span.task-score')?.className;
    if (href && scoreClass) {
      freshScores.set(href, scoreClass);
    }
  }
  for (const li of Array.from(document.querySelectorAll('ul.task-list li.task'))) {
    const href = li.querySelector('a')?.getAttribute('href');
    const scoreEl = li.querySelector('span.task-score');
    if (href && scoreEl && freshScores.has(href)) {
      scoreEl.className = freshScores.get(href)!;
    }
  }
}

async function refreshProblemSetAfterAutoLogin(
  prefs: Preferences,
  unmountPrevious: (() => void) | null,
  newAuth: AuthState,
): Promise<(() => void) | null> {
  try {
    const res = await fetch(window.location.href, { credentials: 'same-origin' });
    if (!res.ok) return unmountPrevious;
    const freshDoc = new DOMParser().parseFromString(await res.text(), 'text/html');
    syncNativeProblemSetIcons(freshDoc);
    const parsed = parseProblemSet(freshDoc, newAuth.isAuthenticated);
    if (!parsed.ok || !parsed.data) return unmountPrevious;

    await saveCatalog(parsed.data.catalog);
    await upsertProgressRecords(parsed.data.progress);

    if (prefs.features.enhancedProblemSet) {
      unmountPrevious?.();
      const [progressMap, bookmarks] = await Promise.all([
        loadProgressMap(),
        loadBookmarksMap(),
      ]);
      return mountProblemSetEnhancer(
        parsed.data.catalog,
        progressMap,
        bookmarks,
        newAuth,
        prefs,
      );
    }
    return unmountPrevious;
  } catch {
    return unmountPrevious;
  }
}

async function init(): Promise<void> {
  if (document.documentElement.dataset.csesEnhancedInit === '1') {
    return;
  }
  document.documentElement.dataset.csesEnhancedInit = '1';

  let currentPrefs = await loadPreferences();
  const auth = parseAuthState(document);
  let sessionAuthenticated = auth.isAuthenticated;
  await saveAuthState(auth);

  if (auth.isAuthenticated) {
    chrome.runtime?.sendMessage?.({ type: 'AUTH_SESSION_OBSERVED', payload: auth }).catch(() => {});
    if (auth.username && auth.profileUrl) {
      syncProfileStatsIfStale(auth.username, auth.profileUrl).catch(() => {});
    }
  }

  let cleanupTheme: (() => void) | null = currentPrefs.features.leetcodeUi
    ? injectLeetCodeTheme(currentPrefs.editor)
    : null;

  const path = window.location.pathname;
  const isProblemSetPage =
    path === '/problemset/' || path === '/problemset' || path.startsWith('/problemset/list');
  let unmountProblemSet: (() => void) | null = null;
  let workspaceMounted = false;

  if (isProblemSetPage) {
    const parsed = parseProblemSet(document, auth.isAuthenticated);
    if (parsed.ok && parsed.data) {
      await saveCatalog(parsed.data.catalog);
      await upsertProgressRecords(parsed.data.progress);

      if (currentPrefs.features.enhancedProblemSet) {
        const [progressMap, bookmarks] = await Promise.all([
          loadProgressMap(),
          loadBookmarksMap(),
        ]);
        unmountProblemSet = mountProblemSetEnhancer(
          parsed.data.catalog,
          progressMap,
          bookmarks,
          auth,
          currentPrefs,
        );
      }
    }
  } else {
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
    } else {
      const taskId = extractTaskIdFromPath(path);
      if (taskId !== null) {
        if (currentPrefs.features.problemNavigation) {
          injectProblemNavigationBar(taskId).catch(() => {});
        }
        if (currentPrefs.features.sampleCopyButtons) {
          injectSampleCopyButtons();
        }
        if (currentPrefs.features.splitScreenWorkspace && currentPrefs.features.integratedEditor) {
          mountSplitWorkspace(taskId, currentPrefs);
          workspaceMounted = true;
        }
      }
    }
  }

  const applyAuthenticatedSession = (username: string | null, profileUrl?: string | null) => {
    if (sessionAuthenticated) return;
    sessionAuthenticated = true;

    if (path === '/login' || path.startsWith('/login/')) {
      window.location.replace('/problemset/');
      return;
    }

    document.getElementById('cses-enh-autologin-error')?.remove();
    updateHeaderAccountDom(username, profileUrl);
    window.dispatchEvent(
      new CustomEvent<AutoLoginResult>('cses-enh-auth-updated', {
        detail: { ok: true, username, profileUrl },
      }),
    );

    if (username && profileUrl) {
      syncProfileStatsIfStale(username, profileUrl).catch(() => {});
    }
    if (isProblemSetPage) {
      const freshAuth: AuthState = {
        isAuthenticated: true,
        username,
        profileUrl: profileUrl ?? null,
        checkedAt: Date.now(),
      };
      refreshProblemSetAfterAutoLogin(currentPrefs, unmountProblemSet, freshAuth)
        .then((nextUnmount) => {
          unmountProblemSet = nextUnmount;
        })
        .catch(() => {});
    }
  };

  const triggerAutoLoginFlow = () => {
    if (sessionAuthenticated || isAuthExemptPath(path)) return;
    requestAutoLogin('page_load')
      .then((result: AutoLoginResult) => {
        if (result.ok) {
          applyAuthenticatedSession(result.username ?? null, result.profileUrl);
        } else {
          window.dispatchEvent(
            new CustomEvent<AutoLoginResult>('cses-enh-auth-updated', { detail: result }),
          );
          if (!result.skipped && result.error && !workspaceMounted) {
            showAutoLoginErrorBanner(result.error);
          }
        }
      })
      .catch(() => {});
  };

  const applyLivePreferences = (next: Preferences) => {
    currentPrefs = next;
    if (next.features.leetcodeUi && !cleanupTheme) {
      cleanupTheme = injectLeetCodeTheme(next.editor);
    } else if (!next.features.leetcodeUi && cleanupTheme) {
      cleanupTheme();
      cleanupTheme = null;
    }
  };

  chrome.runtime?.onMessage?.addListener(
    (
      message: { type?: string; payload?: unknown },
      sender: chrome.runtime.MessageSender,
    ) => {
      if (sender.id !== chrome.runtime.id) return;
      if (message?.type === 'CSES_PREFS_UPDATED' && message.payload) {
        applyLivePreferences(sanitizePreferences(message.payload));
      } else if (message?.type === 'CSES_AUTH_UPDATED' && message.payload) {
        const res = message.payload as AutoLoginResult;
        if (res.ok) {
          applyAuthenticatedSession(res.username ?? null, res.profileUrl);
        }
      }
    },
  );

  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area === 'sync' && changes[PREFERENCES_STORAGE_KEY]) {
      applyLivePreferences(sanitizePreferences(changes[PREFERENCES_STORAGE_KEY].newValue));
    }
    if (area === 'local') {
      if (changes[AUTH_STATE_KEY]?.newValue) {
        const nextAuth = changes[AUTH_STATE_KEY].newValue as AuthState;
        if (nextAuth.isAuthenticated) {
          applyAuthenticatedSession(nextAuth.username, nextAuth.profileUrl);
        } else {
          sessionAuthenticated = false;
        }
      }
      if (
        (changes['auto_login_config_v1']?.newValue as { enabled?: boolean } | undefined)?.enabled ===
          true ||
        changes['auto_login_credentials_v1']?.newValue
      ) {
        triggerAutoLoginFlow();
      }
    }
  });

  if (!auth.isAuthenticated && !isAuthExemptPath(path)) {
    triggerAutoLoginFlow();
  }
}

init().catch((err) => {
  console.warn('[CSES Enhanced] Initialization error:', err);
});
