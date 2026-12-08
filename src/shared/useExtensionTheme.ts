import { useEffect, useState } from 'react';
import { DEFAULT_PREFERENCES, PREFERENCES_STORAGE_KEY, loadPreferences, sanitizePreferences } from './preferences';
import { CUSTOM_WALLPAPER_KEY, loadCustomWallpaper } from './storage';
import { applyDocumentThemeVars, resolveTheme, type ThemeDefinition } from './themes';
import type { Preferences } from './types';

export function useExtensionTheme(): {
  prefs: Preferences;
  setPrefs: (next: Preferences) => void;
  theme: ThemeDefinition;
  customWallpaper: string | null;
} {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [customWallpaper, setCustomWallpaper] = useState<string | null>(null);
  const theme = resolveTheme(prefs.editor.theme, true);

  useEffect(() => {
    loadPreferences().then(setPrefs);
    loadCustomWallpaper().then(setCustomWallpaper);

    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const onChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === 'sync' && changes[PREFERENCES_STORAGE_KEY]) {
        setPrefs(sanitizePreferences(changes[PREFERENCES_STORAGE_KEY].newValue));
      }
      if (area === 'local' && changes[CUSTOM_WALLPAPER_KEY]) {
        const val = changes[CUSTOM_WALLPAPER_KEY].newValue;
        setCustomWallpaper(typeof val === 'string' && val.length > 0 ? val : null);
      }
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []);

  useEffect(() => {
    applyDocumentThemeVars(theme, prefs.editor.panelOpacity, customWallpaper);
  }, [theme, prefs.editor.panelOpacity, customWallpaper]);

  return { prefs, setPrefs, theme, customWallpaper };
}
