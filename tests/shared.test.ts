import { describe, expect, it } from 'vitest';
import { computeAnalytics, computeStreaks } from '../src/shared/analytics';
import { DEFAULT_PREFERENCES, sanitizePreferences } from '../src/shared/preferences';
import { resolveTemplateCursor } from '../src/shared/templateUtils';
import { buildSceneBackdropHtml } from '../src/shared/themeScenes';
import {
  ALL_THEME_IDS,
  THEME_PRESETS,
  getThemeCssVarEntries,
  hasVisualBackdrop,
  isValidThemeId,
  resolveTheme,
} from '../src/shared/themes';
import type { ProblemCatalog } from '../src/shared/types';

describe('Shared utilities', () => {
  it('sanitizes invalid preferences safely without throwing', () => {
    const prefs = sanitizePreferences({
      editor: { fontSizePx: 999, tabSize: 7, theme: 'invalid' },
      workspace: { splitRatio: 0.01 },
    });
    expect(prefs.editor.fontSizePx).toBe(24);
    expect(prefs.editor.tabSize).toBe(4);
    expect(prefs.editor.theme).toBe(DEFAULT_PREFERENCES.editor.theme);
    expect(prefs.workspace.splitRatio).toBe(0.25);
  });

  it('resolves $0 cursor placeholder in templates', () => {
    const resolved = resolveTemplateCursor('int main() {\n    $0\n}');
    expect(resolved.code).toBe('int main() {\n    \n}');
    expect(resolved.cursorOffset).toBe(17);

    const noMarker = resolveTemplateCursor('print(1)');
    expect(noMarker.code).toBe('print(1)');
    expect(noMarker.cursorOffset).toBe(8);
  });

  it('computes streaks and topic analytics accurately', () => {
    const streaks = computeStreaks(
      {
        '2026-12-05': 1,
        '2026-12-06': 2,
        '2026-12-07': 1,
      },
      '2026-12-08',
    );
    expect(streaks.longest).toBe(3);
    expect(streaks.current).toBe(3);

    const catalog: ProblemCatalog = {
      schemaVersion: 1,
      updatedAt: 1000,
      categories: [
        { id: 'intro', name: 'Introductory', order: 0, problemIds: [1068, 1083] },
      ],
      problems: [
        { id: 1068, title: 'Weird Algorithm', url: '/problemset/task/1068', categoryId: 'intro', acceptedCount: 10, attemptCount: 12 },
        { id: 1083, title: 'Missing Number', url: '/problemset/task/1083', categoryId: 'intro', acceptedCount: 10, attemptCount: 12 },
      ],
    };

    const summary = computeAnalytics(
      catalog,
      {
        1068: { problemId: 1068, status: 'solved', source: 'problemset_dom', updatedAt: 1000 },
      },
      [
        { id: '1', problemId: 1068, language: 'C++20', verdict: 'ACCEPTED', submittedAt: Date.now(), source: 'extension_submit' },
      ],
    );

    expect(summary.solvedCount).toBe(1);
    expect(summary.unknownCount).toBe(1);
    expect(summary.observedSubmissions).toBe(1);
    expect(summary.observedAccepted).toBe(1);
  });

  it('validates and resolves Theme Studio presets cleanly', () => {
    expect(ALL_THEME_IDS).toContain('sync');
    expect(THEME_PRESETS.length).toBe(6);
    expect(isValidThemeId('web-crawler')).toBe(true);
    expect(isValidThemeId('sakura-night')).toBe(true);
    expect(isValidThemeId('anime-cyber')).toBe(true);
    expect(isValidThemeId('vintage-paper')).toBe(true);
    expect(isValidThemeId('nonexistent')).toBe(false);

    const prefs = sanitizePreferences({
      editor: { theme: 'sakura-night', panelOpacity: 0.2, themeAnimations: false },
    });
    expect(prefs.editor.theme).toBe('sakura-night');
    expect(prefs.editor.panelOpacity).toBe(0.35);
    expect(prefs.editor.themeAnimations).toBe(false);

    expect(resolveTheme('sync', true).id).toBe('dark');
    expect(resolveTheme('sync', false).id).toBe('light');
    expect(resolveTheme('vintage-paper', true).isDark).toBe(false);

    const crawler = resolveTheme('web-crawler', true);
    expect(hasVisualBackdrop(crawler)).toBe(true);
    expect(buildSceneBackdropHtml(crawler.scene, true)).toContain('svg');

    const vars = getThemeCssVarEntries(resolveTheme('anime-cyber', true), 0.64, true);
    expect(vars.some(([k]) => k === '--cses-bg-surface-glass')).toBe(true);
  });
});
