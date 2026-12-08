import { useEffect, useState, type ChangeEvent } from 'react';
import { Check, ImagePlus, Palette, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import {
  deleteTemplate,
  getTemplate,
  saveTemplate,
} from '../../shared/idb';
import { saveCustomWallpaper } from '../../shared/storage';
import { BUILTIN_DEFAULT_TEMPLATES } from '../../shared/templateUtils';
import { getSceneSvgHtml } from '../../shared/themeScenes';
import { THEME_PRESETS, type ThemeCategory, type ThemeDefinition } from '../../shared/themes';
import type { Preferences, ThemeId } from '../../shared/types';

type SettingsTab =
  | 'appearance'
  | 'editor'
  | 'shortcuts'
  | 'ui'
  | 'templates';

interface EditorSettingsModalProps {
  isOpen: boolean;
  preferences: Preferences;
  customWallpaper: string | null;
  availableLanguages: string[];
  currentLanguage: string;
  onClose: () => void;
  onUpdatePreferences: (next: Preferences) => void;
  onWallpaperChange: (wallpaper: string | null) => void;
}

async function resizeWallpaper(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image'));
    el.src = rawUrl;
  });
  const maxDim = 1440;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function EditorSettingsModal({
  isOpen,
  preferences,
  customWallpaper,
  availableLanguages,
  currentLanguage,
  onClose,
  onUpdatePreferences,
  onWallpaperChange,
}: EditorSettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('appearance');

  const [templateLang, setTemplateLang] = useState(currentLanguage);
  const [templateText, setTemplateText] = useState('');
  const [templateStatus, setTemplateStatus] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    getTemplate(templateLang).then((tpl) => {
      setTemplateText(tpl?.code ?? BUILTIN_DEFAULT_TEMPLATES[templateLang] ?? '');
      setTemplateStatus('');
    });
  }, [isOpen, templateLang]);

  if (!isOpen) return null;

  const updateEditor = (patch: Partial<Preferences['editor']>) => {
    onUpdatePreferences({
      ...preferences,
      editor: { ...preferences.editor, ...patch },
    });
  };

  const updateShortcuts = (patch: Partial<Preferences['shortcuts']>) => {
    onUpdatePreferences({
      ...preferences,
      shortcuts: { ...preferences.shortcuts, ...patch },
    });
  };

  const updateWorkspace = (patch: Partial<Preferences['workspace']>) => {
    onUpdatePreferences({
      ...preferences,
      workspace: { ...preferences.workspace, ...patch },
    });
  };

  const handleSaveTemplate = async () => {
    await saveTemplate(templateLang, templateText);
    setTemplateStatus('Saved! Applies to new drafts only.');
  };

  const handleResetTemplate = async () => {
    await deleteTemplate(templateLang);
    setTemplateText(BUILTIN_DEFAULT_TEMPLATES[templateLang] ?? '');
    setTemplateStatus('Reset to built-in default.');
  };

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'appearance', label: 'Theme Studio' },
    { id: 'editor', label: 'Editor Settings' },
    { id: 'shortcuts', label: 'Shortcuts' },
    { id: 'ui', label: 'Change Editor UI' },
    { id: 'templates', label: 'Default Code Template' },
  ];

  const handleWallpaperUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeWallpaper(file);
      await saveCustomWallpaper(dataUrl);
      onWallpaperChange(dataUrl);
    } catch {
      // ignore invalid image files
    }
    e.target.value = '';
  };

  const handleClearWallpaper = async () => {
    await saveCustomWallpaper(null);
    onWallpaperChange(null);
  };

  const themeGroups: Array<{ category: ThemeCategory; title: string }> = [
    { category: 'world', title: 'Theme Studio Worlds' },
    { category: 'default', title: 'Classic' },
  ];

  const renderThemeCard = (theme: ThemeDefinition) => {
    const active = preferences.editor.theme === theme.id;
    const previewScene = theme.scene !== 'none' ? getSceneSvgHtml(theme.scene) : '';
    return (
      <button
        key={theme.id}
        type="button"
        onClick={() => updateEditor({ theme: theme.id })}
        className={`group flex flex-col rounded-lg border p-2.5 text-left transition ${
          active
            ? 'border-[var(--cses-accent)] bg-[var(--cses-bg-muted)] ring-1 ring-[var(--cses-accent)]'
            : 'border-[var(--cses-border)] bg-[var(--cses-bg-page)] hover:border-[var(--cses-border-subtle)] hover:bg-[var(--cses-bg-hover)]'
        }`}
      >
        <div className="mb-1.5 flex items-center justify-between gap-1">
          <div className="flex min-w-0 items-center gap-1.5">
            {theme.scene !== 'none' && (
              <Sparkles className="h-3 w-3 shrink-0" style={{ color: theme.colors.accent }} />
            )}
            {theme.displayFont ? (
              <span
                className="truncate font-semibold text-[var(--cses-text-heading)]"
                style={{ fontFamily: theme.displayFont }}
              >
                {theme.name}
              </span>
            ) : (
              <span className="truncate font-semibold text-[var(--cses-text-heading)]">
                {theme.name}
              </span>
            )}
          </div>
          {active && (
            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--cses-accent)] text-[var(--cses-accent-text)]">
              <Check className="h-2.5 w-2.5" />
            </span>
          )}
        </div>

        <div
          className="relative mb-2 overflow-hidden rounded border px-2.5 py-2 font-mono text-[10px] leading-snug"
          style={{
            background: theme.pageBgCss ?? theme.syntax.bg,
            borderColor: theme.glowBorder ?? theme.colors.border,
            color: theme.colors.textPrimary,
          }}
        >
          {previewScene && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-80"
              dangerouslySetInnerHTML={{ __html: previewScene }}
            />
          )}
          <div className="relative z-10">
            <div>
              <span style={{ color: theme.syntax.type }}>int</span>{' '}
              <span style={{ color: theme.syntax.function }}>solve</span>
              <span style={{ color: theme.syntax.operator }}>()</span>{' '}
              <span style={{ color: theme.syntax.operator }}>{'{'}</span>
            </div>
            <div className="pl-2">
              <span style={{ color: theme.syntax.keyword }}>return</span>{' '}
              <span style={{ color: theme.syntax.number }}>42</span>
              <span style={{ color: theme.syntax.operator }}>;</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1">
          <span className="truncate text-[10px] text-[var(--cses-text-muted)]">
            {theme.description}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {[theme.colors.bgPage, theme.colors.bgSurface, theme.colors.accent].map((swatch, idx) => (
              <span
                key={idx}
                className="h-2.5 w-2.5 rounded-full border border-black/20"
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex h-[560px] w-full max-w-[780px] flex-col overflow-hidden rounded-lg border border-[var(--cses-border)] bg-[var(--cses-bg-surface)] text-[var(--cses-text-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--cses-border)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--cses-accent)]" />
            <h2 className="text-sm font-semibold text-[var(--cses-text-heading)]">Editor Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--cses-text-muted)] hover:bg-[var(--cses-bg-muted)] hover:text-[var(--cses-text-heading)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          <nav className="w-48 shrink-0 border-r border-[var(--cses-border)] bg-[var(--cses-bg-page)] p-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`mb-1 w-full rounded px-3 py-2 text-left text-xs font-medium transition ${
                  tab === t.id
                    ? 'bg-[var(--cses-bg-muted)] text-[var(--cses-success)]'
                    : 'text-[var(--cses-text-muted)] hover:bg-[var(--cses-bg-surface)] hover:text-[var(--cses-text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <div className="flex-1 overflow-y-auto p-4 text-xs">
            {tab === 'appearance' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-3 py-2.5">
                  <div>
                    <div className="font-semibold text-[var(--cses-text-heading)]">
                      Sync with CSES
                    </div>
                    <div className="text-[11px] text-[var(--cses-text-muted)]">
                      Automatically switches between One Dark and GitHub Light with CSES dark mode
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateEditor({ theme: 'sync' as ThemeId })}
                    className={`shrink-0 rounded px-2.5 py-1 text-[11px] font-medium transition ${
                      preferences.editor.theme === 'sync'
                        ? 'bg-[var(--cses-accent)] text-[var(--cses-accent-text)]'
                        : 'bg-[var(--cses-bg-muted)] text-[var(--cses-text-primary)] hover:bg-[var(--cses-bg-hover)]'
                    }`}
                  >
                    {preferences.editor.theme === 'sync' ? 'Active' : 'Use Sync'}
                  </button>
                </div>

                {themeGroups.map((group) => (
                  <div key={group.category} className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cses-text-muted)]">
                      {group.title}
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {THEME_PRESETS.filter((t) => t.category === group.category).map(
                        renderThemeCard,
                      )}
                    </div>
                  </div>
                ))}

                <div className="space-y-3 rounded-lg border border-[var(--cses-border)] bg-[var(--cses-bg-page)] p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cses-text-muted)]">
                    Backdrop & Glass Effects
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[var(--cses-text-muted)]">
                      <span>Panel Glass Opacity</span>
                      <span className="font-mono">{Math.round(preferences.editor.panelOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={35}
                      max={100}
                      value={Math.round(preferences.editor.panelOpacity * 100)}
                      onChange={(e) => updateEditor({ panelOpacity: Number(e.target.value) / 100 })}
                      className="w-full"
                    />
                  </div>
                  <label className="flex items-center justify-between">
                    <span className="text-[var(--cses-text-primary)]">Animated world particles & overlays</span>
                    <input
                      type="checkbox"
                      checked={preferences.editor.themeAnimations}
                      onChange={(e) => updateEditor({ themeAnimations: e.target.checked })}
                    />
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--cses-border)] pt-2.5">
                    <div>
                      <div className="font-medium text-[var(--cses-text-heading)]">Custom Wallpaper</div>
                      <div className="text-[10px] text-[var(--cses-text-muted)]">
                        {customWallpaper ? 'Custom image active behind workspace' : 'Upload any anime/scenic image'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[var(--cses-bg-muted)] px-2.5 py-1.5 text-[11px] font-medium hover:bg-[var(--cses-bg-hover)]">
                        <ImagePlus className="h-3.5 w-3.5" />
                        Upload Image
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleWallpaperUpload}
                          className="hidden"
                        />
                      </label>
                      {customWallpaper && (
                        <button
                          type="button"
                          onClick={handleClearWallpaper}
                          className="inline-flex items-center gap-1 rounded bg-[var(--cses-danger-bg)] px-2 py-1.5 text-[11px] text-[var(--cses-danger)] hover:opacity-90"
                        >
                          <Trash2 className="h-3 w-3" />
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-[var(--cses-border)] pt-4">
                  <div>
                    <label className="mb-1 block text-[var(--cses-text-muted)]">Font Size (px)</label>
                    <input
                      type="number"
                      min={12}
                      max={24}
                      value={preferences.editor.fontSizePx}
                      onChange={(e) => updateEditor({ fontSizePx: Number(e.target.value) })}
                      className="w-full rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-2.5 py-1.5 text-[var(--cses-text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--cses-text-muted)]">Tab Size</label>
                    <select
                      value={preferences.editor.tabSize}
                      onChange={(e) => updateEditor({ tabSize: Number(e.target.value) as 2 | 4 })}
                      className="w-full rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-2.5 py-1.5 text-[var(--cses-text-primary)]"
                    >
                      <option value={2}>2 spaces</option>
                      <option value={4}>4 spaces</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {tab === 'editor' && (
              <div className="space-y-3">
                {(
                  [
                    ['lineNumbers', 'Show line numbers'],
                    ['lineWrapping', 'Soft line wrapping'],
                    ['bracketMatching', 'Bracket matching'],
                    ['autoIndent', 'Auto indentation'],
                    ['minimap', 'Code minimap (experimental)'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-3 py-2">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={preferences.editor[key]}
                      onChange={(e) => updateEditor({ [key]: e.target.checked })}
                    />
                  </label>
                ))}
              </div>
            )}

            {tab === 'shortcuts' && (
              <div className="space-y-3">
                {(
                  [
                    ['saveDraft', 'Save draft'],
                    ['submit', 'Submit to CSES'],
                    ['formatIndent', 'Indent selection'],
                    ['search', 'Search in editor'],
                    ['toggleFullscreen', 'Toggle full-screen editor'],
                    ['openSettings', 'Open editor settings'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between gap-2">
                    <span className="text-[var(--cses-text-muted)]">{label}</span>
                    <input
                      type="text"
                      value={preferences.shortcuts[key]}
                      onChange={(e) => updateShortcuts({ [key]: e.target.value })}
                      className="w-40 rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-2 py-1 font-mono text-xs text-[var(--cses-text-primary)]"
                    />
                  </div>
                ))}
                <label className="mt-2 flex items-center justify-between rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-3 py-2">
                  <span>Require confirmation before Submit shortcut</span>
                  <input
                    type="checkbox"
                    checked={preferences.shortcuts.confirmSubmitShortcut}
                    onChange={(e) => updateShortcuts({ confirmSubmitShortcut: e.target.checked })}
                  />
                </label>
              </div>
            )}

            {tab === 'ui' && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-[var(--cses-text-muted)]">
                    Left Statement Width ({Math.round(preferences.workspace.splitRatio * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={25}
                    max={75}
                    value={Math.round(preferences.workspace.splitRatio * 100)}
                    onChange={(e) => updateWorkspace({ splitRatio: Number(e.target.value) / 100 })}
                    className="w-full"
                  />
                </div>
                <label className="flex items-center justify-between rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-3 py-2">
                  <span>Show editor status bar</span>
                  <input
                    type="checkbox"
                    checked={preferences.workspace.showStatusBar}
                    onChange={(e) => updateWorkspace({ showStatusBar: e.target.checked })}
                  />
                </label>
              </div>
            )}

            {tab === 'templates' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--cses-text-muted)]">
                    Use <code className="rounded bg-[var(--cses-bg-page)] px-1">$0</code> for cursor position.
                    Only inserted for new drafts.
                  </span>
                  <select
                    value={templateLang}
                    onChange={(e) => setTemplateLang(e.target.value)}
                    className="rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] px-2 py-1 text-[var(--cses-text-primary)]"
                  >
                    {availableLanguages.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={12}
                  value={templateText}
                  onChange={(e) => setTemplateText(e.target.value)}
                  className="w-full rounded border border-[var(--cses-border)] bg-[var(--cses-bg-page)] p-2.5 font-mono text-[11px] text-[var(--cses-text-primary)]"
                />
                <div className="flex items-center justify-between">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleSaveTemplate}
                      className="rounded bg-[var(--cses-accent)] px-3 py-1.5 font-medium text-[var(--cses-accent-text)] hover:opacity-90"
                    >
                      Save Template
                    </button>
                    <button
                      type="button"
                      onClick={handleResetTemplate}
                      className="inline-flex items-center gap-1 rounded bg-[var(--cses-bg-muted)] px-3 py-1.5 hover:bg-[var(--cses-bg-hover)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset
                    </button>
                  </div>
                  {templateStatus && <span className="text-[var(--cses-success)]">{templateStatus}</span>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
