import type {
  AuthState,
  BookmarkRecord,
  CsesProfileStats,
  ProblemCatalog,
  UserProgressRecord,
} from './types';

export const CATALOG_KEY = 'catalog_v1';
export const PROGRESS_KEY = 'progress_v1';
export const BOOKMARKS_KEY = 'bookmarks_v1';
export const AUTH_STATE_KEY = 'auth_state_v1';
export const PROFILE_STATS_KEY = 'profile_stats_v1';
export const CUSTOM_WALLPAPER_KEY = 'custom_wallpaper_v1';

export async function loadCatalog(): Promise<ProblemCatalog | null> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return null;
  const res = await chrome.storage.local.get(CATALOG_KEY);
  return (res[CATALOG_KEY] as ProblemCatalog | undefined) ?? null;
}

export async function saveCatalog(catalog: ProblemCatalog): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [CATALOG_KEY]: catalog });
}

export async function loadProgressMap(): Promise<Record<number, UserProgressRecord>> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return {};
  const res = await chrome.storage.local.get(PROGRESS_KEY);
  return (res[PROGRESS_KEY] as Record<number, UserProgressRecord> | undefined) ?? {};
}

export async function upsertProgressRecords(records: UserProgressRecord[]): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  const current = await loadProgressMap();
  for (const r of records) {
    current[r.problemId] = r;
  }
  await chrome.storage.local.set({ [PROGRESS_KEY]: current });
}

export async function loadBookmarksMap(): Promise<Record<number, BookmarkRecord>> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return {};
  const res = await chrome.storage.local.get(BOOKMARKS_KEY);
  return (res[BOOKMARKS_KEY] as Record<number, BookmarkRecord> | undefined) ?? {};
}

export async function saveBookmark(record: BookmarkRecord): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  const current = await loadBookmarksMap();
  if (!record.bookmarked && record.tags.length === 0) {
    delete current[record.problemId];
  } else {
    current[record.problemId] = record;
  }
  await chrome.storage.local.set({ [BOOKMARKS_KEY]: current });
}

export async function loadAuthState(): Promise<AuthState> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return { isAuthenticated: false, username: null, checkedAt: 0 };
  }
  const res = await chrome.storage.local.get(AUTH_STATE_KEY);
  return (
    (res[AUTH_STATE_KEY] as AuthState | undefined) ?? {
      isAuthenticated: false,
      username: null,
      checkedAt: 0,
    }
  );
}

export async function saveAuthState(auth: AuthState): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [AUTH_STATE_KEY]: auth });
}

export async function loadProfileStats(): Promise<CsesProfileStats | null> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return null;
  const res = await chrome.storage.local.get(PROFILE_STATS_KEY);
  return (res[PROFILE_STATS_KEY] as CsesProfileStats | undefined) ?? null;
}

export async function saveProfileStats(stats: CsesProfileStats): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [PROFILE_STATS_KEY]: stats });
}

export async function loadCustomWallpaper(): Promise<string | null> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return null;
  const res = await chrome.storage.local.get(CUSTOM_WALLPAPER_KEY);
  const val = res[CUSTOM_WALLPAPER_KEY];
  return typeof val === 'string' && val.length > 0 ? val : null;
}

export async function saveCustomWallpaper(dataUrl: string | null): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  if (!dataUrl) {
    await chrome.storage.local.remove(CUSTOM_WALLPAPER_KEY);
  } else {
    await chrome.storage.local.set({ [CUSTOM_WALLPAPER_KEY]: dataUrl });
  }
}
