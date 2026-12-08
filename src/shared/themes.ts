import type { CSSProperties } from 'react';
import type { ThemeId } from './types';

export type ThemeCategory = 'default' | 'world';
export type ConcreteThemeId = Exclude<ThemeId, 'sync'>;

export type ThemeSceneType =
  | 'none'
  | 'web-crawler'
  | 'anime-sakura'
  | 'anime-cyber'
  | 'vintage-paper';

export interface ThemeColors {
  bgPage: string;
  bgSurface: string;
  bgMuted: string;
  bgHover: string;
  border: string;
  borderSubtle: string;
  textPrimary: string;
  textHeading: string;
  textMuted: string;
  accent: string;
  accentText: string;
  linkHover: string;
  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;
  codeText: string;
}

export interface SyntaxPalette {
  bg: string;
  gutterBg: string;
  gutterText: string;
  selection: string;
  cursor: string;
  activeLine: string;
  keyword: string;
  string: string;
  number: string;
  comment: string;
  function: string;
  type: string;
  operator: string;
  variable: string;
}

export interface ThemeDefinition {
  id: ConcreteThemeId;
  name: string;
  category: ThemeCategory;
  isDark: boolean;
  description: string;
  scene: ThemeSceneType;
  rgbPage: string;
  rgbSurface: string;
  glowBorder?: string;
  displayFont?: string;
  pageBgCss?: string;
  colors: ThemeColors;
  syntax: SyntaxPalette;
}

export const THEME_PRESETS: ThemeDefinition[] = [
  {
    id: 'dark',
    name: 'One Dark',
    category: 'default',
    isDark: true,
    description: 'Default CSES Enhanced dark IDE palette',
    scene: 'none',
    rgbPage: '15, 17, 23',
    rgbSurface: '22, 25, 34',
    colors: {
      bgPage: '#0f1117',
      bgSurface: '#161922',
      bgMuted: '#21262d',
      bgHover: '#1c212b',
      border: '#262b36',
      borderSubtle: '#30363d',
      textPrimary: '#e6edf3',
      textHeading: '#f0f6fc',
      textMuted: '#8b949e',
      accent: '#238636',
      accentText: '#ffffff',
      linkHover: '#58a6ff',
      success: '#3fb950',
      successBg: 'rgba(35, 134, 54, 0.2)',
      warning: '#d29922',
      warningBg: 'rgba(210, 153, 34, 0.14)',
      danger: '#f85149',
      dangerBg: 'rgba(207, 34, 46, 0.15)',
      codeText: '#79c0ff',
    },
    syntax: {
      bg: '#282c34',
      gutterBg: '#282c34',
      gutterText: '#636d83',
      selection: '#3e4451',
      cursor: '#528bff',
      activeLine: '#2c313c',
      keyword: '#c678dd',
      string: '#98c379',
      number: '#d19a66',
      comment: '#5c6370',
      function: '#61afef',
      type: '#e5c07b',
      operator: '#56b6c2',
      variable: '#e06c75',
    },
  },
  {
    id: 'light',
    name: 'GitHub Light',
    category: 'default',
    isDark: false,
    description: 'Clean high-contrast daylight workspace',
    scene: 'none',
    rgbPage: '247, 248, 250',
    rgbSurface: '255, 255, 255',
    colors: {
      bgPage: '#f7f8fa',
      bgSurface: '#ffffff',
      bgMuted: '#f0f2f5',
      bgHover: '#eaeef2',
      border: '#d0d7de',
      borderSubtle: '#d8dee4',
      textPrimary: '#1f2328',
      textHeading: '#111827',
      textMuted: '#57606a',
      accent: '#1a7f37',
      accentText: '#ffffff',
      linkHover: '#0969da',
      success: '#1a7f37',
      successBg: 'rgba(26, 127, 55, 0.14)',
      warning: '#9a6700',
      warningBg: 'rgba(210, 153, 34, 0.16)',
      danger: '#cf222e',
      dangerBg: 'rgba(207, 34, 46, 0.12)',
      codeText: '#0550ae',
    },
    syntax: {
      bg: '#ffffff',
      gutterBg: '#f6f8fa',
      gutterText: '#8c959f',
      selection: '#ddf4ff',
      cursor: '#0969da',
      activeLine: '#f6f8fa',
      keyword: '#cf222e',
      string: '#0a3069',
      number: '#0550ae',
      comment: '#6e7781',
      function: '#8250df',
      type: '#953800',
      operator: '#0550ae',
      variable: '#1f2328',
    },
  },
  {
    id: 'web-crawler',
    name: 'Web Crawler',
    category: 'world',
    isDark: true,
    description: 'Corner spiderwebs, hanging crimson spiders & obsidian glass',
    scene: 'web-crawler',
    rgbPage: '13, 13, 18',
    rgbSurface: '19, 19, 26',
    glowBorder: 'rgba(225, 29, 72, 0.36)',
    pageBgCss: 'radial-gradient(circle at 20% 20%, rgba(225, 29, 72, 0.08), transparent 45%), #0d0d12',
    colors: {
      bgPage: '#0d0d12',
      bgSurface: '#13131a',
      bgMuted: '#1f1f2b',
      bgHover: '#292433',
      border: '#2d2633',
      borderSubtle: '#452b35',
      textPrimary: '#f1f1f4',
      textHeading: '#ffffff',
      textMuted: '#9894a6',
      accent: '#e11d48',
      accentText: '#ffffff',
      linkHover: '#fb7185',
      success: '#4ade80',
      successBg: 'rgba(74, 222, 128, 0.16)',
      warning: '#fbbf24',
      warningBg: 'rgba(251, 191, 36, 0.16)',
      danger: '#ef4444',
      dangerBg: 'rgba(239, 68, 68, 0.18)',
      codeText: '#fda4af',
    },
    syntax: {
      bg: '#13131a',
      gutterBg: '#101016',
      gutterText: '#625d73',
      selection: 'rgba(225, 29, 72, 0.25)',
      cursor: '#fb7185',
      activeLine: 'rgba(255, 255, 255, 0.04)',
      keyword: '#fb7185',
      string: '#a7f3d0',
      number: '#fbbf24',
      comment: '#6b677d',
      function: '#60a5fa',
      type: '#c084fc',
      operator: '#94a3b8',
      variable: '#f1f1f4',
    },
  },
  {
    id: 'sakura-night',
    name: 'Anime: Sakura Shrine',
    category: 'world',
    isDark: true,
    description: 'Moonlit torii gate, Mt. Fuji & drifting cherry blossom petals',
    scene: 'anime-sakura',
    rgbPage: '22, 14, 29',
    rgbSurface: '30, 20, 40',
    glowBorder: 'rgba(244, 114, 182, 0.34)',
    displayFont: 'Georgia, "Times New Roman", serif',
    pageBgCss:
      'radial-gradient(circle at 75% 22%, rgba(244, 114, 182, 0.16), transparent 42%), linear-gradient(180deg, #1b1026 0%, #120c1a 100%)',
    colors: {
      bgPage: '#160e1d',
      bgSurface: '#1e1428',
      bgMuted: '#2c1d3a',
      bgHover: '#38254a',
      border: '#3f2a4f',
      borderSubtle: '#543869',
      textPrimary: '#f7e9f2',
      textHeading: '#fff5fb',
      textMuted: '#bda3cc',
      accent: '#f472b6',
      accentText: '#1d0d19',
      linkHover: '#f9a8d4',
      success: '#6ee7b7',
      successBg: 'rgba(110, 231, 183, 0.16)',
      warning: '#fcd34d',
      warningBg: 'rgba(252, 211, 77, 0.16)',
      danger: '#fb7185',
      dangerBg: 'rgba(251, 113, 133, 0.18)',
      codeText: '#f9a8d4',
    },
    syntax: {
      bg: '#1c1324',
      gutterBg: '#191021',
      gutterText: '#7a5c8a',
      selection: 'rgba(244, 114, 182, 0.24)',
      cursor: '#f472b6',
      activeLine: 'rgba(255, 255, 255, 0.04)',
      keyword: '#f472b6',
      string: '#86efac',
      number: '#fda4af',
      comment: '#8a6d9e',
      function: '#c084fc',
      type: '#fbcfe8',
      operator: '#f9a8d4',
      variable: '#f7e9f2',
    },
  },
  {
    id: 'anime-cyber',
    name: 'Anime: Cyber Rain',
    category: 'world',
    isDark: true,
    description: 'Neon Tokyo skyline with animated rain streaks & glass blur',
    scene: 'anime-cyber',
    rgbPage: '10, 14, 24',
    rgbSurface: '15, 20, 34',
    glowBorder: 'rgba(34, 211, 238, 0.34)',
    pageBgCss:
      'radial-gradient(circle at 20% 80%, rgba(236, 72, 153, 0.12), transparent 45%), radial-gradient(circle at 80% 20%, rgba(34, 211, 238, 0.12), transparent 45%), #0a0e18',
    colors: {
      bgPage: '#0a0e18',
      bgSurface: '#0f1422',
      bgMuted: '#192238',
      bgHover: '#212d4a',
      border: '#23304d',
      borderSubtle: '#32456e',
      textPrimary: '#e2f1ff',
      textHeading: '#ffffff',
      textMuted: '#88a1c4',
      accent: '#06b6d4',
      accentText: '#04131a',
      linkHover: '#22d3ee',
      success: '#34d399',
      successBg: 'rgba(52, 211, 153, 0.16)',
      warning: '#fbbf24',
      warningBg: 'rgba(251, 191, 36, 0.16)',
      danger: '#f43f5e',
      dangerBg: 'rgba(244, 63, 94, 0.18)',
      codeText: '#67e8f9',
    },
    syntax: {
      bg: '#0f1422',
      gutterBg: '#0c101c',
      gutterText: '#4e6387',
      selection: 'rgba(34, 211, 238, 0.22)',
      cursor: '#22d3ee',
      activeLine: 'rgba(255, 255, 255, 0.04)',
      keyword: '#ec4899',
      string: '#34d399',
      number: '#fbbf24',
      comment: '#5e749c',
      function: '#22d3ee',
      type: '#a78bfa',
      operator: '#67e8f9',
      variable: '#e2f1ff',
    },
  },
  {
    id: 'vintage-paper',
    name: 'Vintage Paper',
    category: 'world',
    isDark: false,
    description: 'Archival parchment paper with botanical ink corner flourishes',
    scene: 'vintage-paper',
    rgbPage: '244, 236, 216',
    rgbSurface: '251, 246, 233',
    glowBorder: 'rgba(154, 52, 18, 0.28)',
    displayFont: 'Georgia, "Palatino Linotype", "Book Antiqua", serif',
    pageBgCss:
      'radial-gradient(circle at 80% 10%, rgba(180, 83, 9, 0.08), transparent 45%), radial-gradient(circle at 20% 85%, rgba(120, 53, 15, 0.07), transparent 50%), #f0e4c8',
    colors: {
      bgPage: '#f4ecd8',
      bgSurface: '#fbf6e9',
      bgMuted: '#eadec2',
      bgHover: '#e2d2b0',
      border: '#d6c6a5',
      borderSubtle: '#c8b48b',
      textPrimary: '#2c241b',
      textHeading: '#1c1610',
      textMuted: '#6b5c4a',
      accent: '#9a3412',
      accentText: '#fffbeb',
      linkHover: '#b45309',
      success: '#15803d',
      successBg: 'rgba(21, 128, 61, 0.14)',
      warning: '#a16207',
      warningBg: 'rgba(161, 98, 7, 0.15)',
      danger: '#b91c1c',
      dangerBg: 'rgba(185, 28, 28, 0.12)',
      codeText: '#7c2d12',
    },
    syntax: {
      bg: '#fbf6e9',
      gutterBg: '#f2e8d0',
      gutterText: '#8c7a62',
      selection: '#e5d4b1',
      cursor: '#9a3412',
      activeLine: '#f3ebd6',
      keyword: '#9a3412',
      string: '#166534',
      number: '#0369a1',
      comment: '#8a7965',
      function: '#6b21a8',
      type: '#b45309',
      operator: '#7c2d12',
      variable: '#2c241b',
    },
  },
];

const THEME_MAP = new Map<ConcreteThemeId, ThemeDefinition>(
  THEME_PRESETS.map((t) => [t.id, t]),
);

export const ALL_THEME_IDS: ThemeId[] = ['sync', ...THEME_PRESETS.map((t) => t.id)];

export function isValidThemeId(val: unknown): val is ThemeId {
  return typeof val === 'string' && ALL_THEME_IDS.includes(val as ThemeId);
}

export function getCsesDarkState(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const el = document.getElementById('darkmode-enabled');
    return el ? Boolean(JSON.parse(el.textContent || 'false')) : false;
  } catch {
    return false;
  }
}

export function resolveTheme(themeId: ThemeId, csesDark: boolean): ThemeDefinition {
  if (themeId === 'sync') {
    return THEME_MAP.get(csesDark ? 'dark' : 'light')!;
  }
  return THEME_MAP.get(themeId) ?? THEME_MAP.get('dark')!;
}

export function hasVisualBackdrop(theme: ThemeDefinition, customWallpaper?: string | null): boolean {
  return theme.scene !== 'none' || Boolean(customWallpaper);
}

export function getThemeCssVarEntries(
  theme: ThemeDefinition,
  panelOpacity = 0.64,
  hasBackdrop = false,
): Array<[string, string]> {
  const c = theme.colors;
  const surfaceGlass = hasBackdrop
    ? `rgba(${theme.rgbSurface}, ${panelOpacity})`
    : c.bgSurface;
  const pageGlass = hasBackdrop
    ? `rgba(${theme.rgbPage}, ${Math.min(1, panelOpacity + 0.06)})`
    : c.bgPage;

  return [
    ['--cses-bg-page', c.bgPage],
    ['--cses-bg-surface', c.bgSurface],
    ['--cses-bg-page-glass', pageGlass],
    ['--cses-bg-surface-glass', surfaceGlass],
    ['--cses-bg-muted', c.bgMuted],
    ['--cses-bg-hover', c.bgHover],
    ['--cses-border', c.border],
    ['--cses-border-subtle', c.borderSubtle],
    ['--cses-glow-border', theme.glowBorder ?? c.borderSubtle],
    ['--cses-display-font', theme.displayFont ?? 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'],
    ['--cses-text-primary', c.textPrimary],
    ['--cses-text-heading', c.textHeading],
    ['--cses-text-muted', c.textMuted],
    ['--cses-accent', c.accent],
    ['--cses-accent-text', c.accentText],
    ['--cses-link-hover', c.linkHover],
    ['--cses-success', c.success],
    ['--cses-success-bg', c.successBg],
    ['--cses-warning', c.warning],
    ['--cses-warning-bg', c.warningBg],
    ['--cses-danger', c.danger],
    ['--cses-danger-bg', c.dangerBg],
    ['--cses-code-text', c.codeText],
  ];
}

export function getThemeInlineStyle(
  theme: ThemeDefinition,
  panelOpacity = 0.86,
  customWallpaper?: string | null,
): CSSProperties {
  const vars: Record<string, string> = {};
  const backdrop = hasVisualBackdrop(theme, customWallpaper);
  for (const [key, value] of getThemeCssVarEntries(theme, panelOpacity, backdrop)) {
    vars[key] = value;
  }
  vars.colorScheme = theme.isDark ? 'dark' : 'light';
  return vars as CSSProperties;
}

export function buildCssVarsDeclaration(
  theme: ThemeDefinition,
  panelOpacity = 0.86,
  customWallpaper?: string | null,
): string {
  const backdrop = hasVisualBackdrop(theme, customWallpaper);
  const decls = getThemeCssVarEntries(theme, panelOpacity, backdrop)
    .map(([k, v]) => `${k}: ${v};`)
    .join('\n  ');
  return `${decls}\n  color-scheme: ${theme.isDark ? 'dark' : 'light'};`;
}

export function applyDocumentThemeVars(
  theme: ThemeDefinition,
  panelOpacity = 0.86,
  customWallpaper?: string | null,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const backdrop = hasVisualBackdrop(theme, customWallpaper);
  for (const [k, v] of getThemeCssVarEntries(theme, panelOpacity, backdrop)) {
    root.style.setProperty(k, v);
  }
  root.style.colorScheme = theme.isDark ? 'dark' : 'light';
  if (theme.pageBgCss) {
    document.body.style.background = theme.pageBgCss;
    document.body.style.backgroundSize = '';
  } else {
    document.body.style.background = '';
    document.body.style.backgroundColor = theme.colors.bgPage;
  }
}
