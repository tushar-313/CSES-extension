import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Clock,
  Maximize2,
  Minimize2,
  Play,
  Redo2,
  RotateCcw,
  Send,
  Settings,
  Undo2,
  Indent,
  Search,
} from 'lucide-react';
import {
  getDraft,
  getNote,
  getTemplate,
  saveDraft,
  saveNote,
  saveSubmission,
} from '../../shared/idb';
import { PREFERENCES_STORAGE_KEY, sanitizePreferences, savePreferences } from '../../shared/preferences';
import { CUSTOM_WALLPAPER_KEY, loadBookmarksMap, loadCustomWallpaper, saveBookmark } from '../../shared/storage';
import { ThemeSceneLayer } from '../../shared/ThemeSceneLayer';
import { getCsesDarkState, getThemeInlineStyle, hasVisualBackdrop, resolveTheme } from '../../shared/themes';
import { BUILTIN_DEFAULT_TEMPLATES, resolveTemplateCursor } from '../../shared/templateUtils';
import type {
  AutoLoginResult,
  CodeDraft,
  Preferences,
  RunCodeResult,
  SubmissionRecord,
} from '../../shared/types';
import {
  fetchSubmitForm,
  getFallbackLanguages,
  submitSolutionWithAutoLogin,
  type SubmitOutcome,
} from '../submission/SubmissionBridge';
import { CodeMirrorPane, type CodeMirrorHandle } from './CodeMirrorPane';
import { EditorSettingsModal } from './EditorSettingsModal';
import { extractAllSampleTests } from './SampleCopy';

interface TestCaseItem {
  id: string;
  input: string;
  expected: string;
  isSample: boolean;
  result?: RunCodeResult;
}

interface WorkspaceAppProps {
  problemId: number;
  initialPreferences: Preferences;
  shadowRoot: ShadowRoot;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onSplitRatioChange: (ratio: number) => void;
}

type DrawerTab = 'run' | 'verdict' | 'notes' | 'drafts';

export function WorkspaceApp({
  problemId,
  initialPreferences,
  shadowRoot,
  isFullscreen,
  onToggleFullscreen,
  onSplitRatioChange,
}: WorkspaceAppProps) {
  const editorRef = useRef<CodeMirrorHandle | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const [prefs, setPrefs] = useState<Preferences>(initialPreferences);
  const [languages, setLanguages] = useState<Array<{ value: string; label: string }>>(
    getFallbackLanguages(),
  );
  const [selectedLang, setSelectedLang] = useState<string>(initialPreferences.editor.defaultLanguage);
  const [loadedDraft, setLoadedDraft] = useState<{
    code: string;
    cursorOffset?: number;
    ready: boolean;
    draftRecord?: CodeDraft;
  }>({ code: '', ready: false });
  const [saveStatus, setSaveStatus] = useState<string>('Ready');

  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('run');
  const [drawerHeight, setDrawerHeight] = useState<number>(280);
  const rightPaneContainerRef = useRef<HTMLDivElement | null>(null);
  const draggingDrawerRef = useRef<boolean>(false);
  const [running, setRunning] = useState<boolean>(false);
  const [testCases, setTestCases] = useState<TestCaseItem[]>(() => {
    const samples = extractAllSampleTests();
    if (samples.length > 0) {
      return samples.map((s, idx) => ({
        id: `sample-${idx}`,
        input: s.input,
        expected: s.output,
        isSample: true,
      }));
    }
    return [{ id: 'case-0', input: '', expected: '', isSample: false }];
  });
  const [activeCaseIdx, setActiveCaseIdx] = useState<number>(0);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitStatusText, setSubmitStatusText] = useState<string>('Submitting to CSES...');
  const [submitOutcome, setSubmitOutcome] = useState<SubmitOutcome | null>(null);
  const [autoLoginBanner, setAutoLoginBanner] = useState<string | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState<boolean>(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const [noteText, setNoteText] = useState<string>('');
  const [noteStatus, setNoteStatus] = useState<string>('');
  const [bookmarked, setBookmarked] = useState<boolean>(false);

  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerSeconds, setTimerSeconds] = useState<number>(0);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setTimerSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const [csesDark, setCsesDark] = useState<boolean>(getCsesDarkState);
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
    const onAuthUpdated = (event: Event) => {
      const detail = (event as CustomEvent<AutoLoginResult>).detail;
      if (!detail) return;
      if (detail.ok) {
        setAutoLoginBanner(null);
        fetchSubmitForm(problemId).then((res) => {
          if (res.form?.languages?.length) {
            setLanguages(res.form.languages);
          }
        });
      } else if (!detail.skipped && detail.error) {
        setAutoLoginBanner(detail.error);
      }
    };
    window.addEventListener('cses-enh-auth-updated', onAuthUpdated);
    return () => window.removeEventListener('cses-enh-auth-updated', onAuthUpdated);
  }, [problemId]);

  useEffect(() => {
    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === 'sync' && changes[PREFERENCES_STORAGE_KEY]) {
        const next = sanitizePreferences(changes[PREFERENCES_STORAGE_KEY].newValue);
        setPrefs(next);
        onSplitRatioChange(next.workspace.splitRatio);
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
        setPrefs(next);
        onSplitRatioChange(next.workspace.splitRatio);
      }
    };
    chrome.runtime?.onMessage?.addListener(onRuntimeMessage);
    return () => {
      chrome.storage?.onChanged?.removeListener(onStorageChange);
      chrome.runtime?.onMessage?.removeListener(onRuntimeMessage);
    };
  }, [onSplitRatioChange]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!draggingDrawerRef.current || !rightPaneContainerRef.current) return;
      const rect = rightPaneContainerRef.current.getBoundingClientRect();
      const statusBarH = prefs.workspace.showStatusBar ? 28 : 0;
      const nextH = rect.bottom - statusBarH - e.clientY;
      setDrawerHeight(Math.max(120, Math.min(rect.height - 140, nextH)));
    };
    const onMouseUp = () => {
      if (!draggingDrawerRef.current) return;
      draggingDrawerRef.current = false;
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [prefs.workspace.showStatusBar]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [draft, note, bookmarks, formResult] = await Promise.all([
        getDraft(problemId),
        getNote(problemId),
        loadBookmarksMap(),
        fetchSubmitForm(problemId),
      ]);

      if (cancelled) return;

      if (formResult.form?.languages?.length) {
        setLanguages(formResult.form.languages);
      }

      if (draft) {
        setSelectedLang(draft.language);
        setLoadedDraft({
          code: draft.code,
          ready: true,
          draftRecord: draft,
        });
        setSaveStatus('Restored local draft');
      } else {
        const available = formResult.form?.languages ?? getFallbackLanguages();
        const prefLang = initialPreferences.editor.defaultLanguage;
        const matchedCpp =
          available.find((l) => l.value === prefLang) ??
          available.find((l) => l.value.toLowerCase().includes('c++')) ??
          available[0];
        const lang = matchedCpp?.value ?? prefLang;
        const customTpl = await getTemplate(lang);
        const rawTpl =
          customTpl?.code ??
          BUILTIN_DEFAULT_TEMPLATES[lang] ??
          BUILTIN_DEFAULT_TEMPLATES['C++20'] ??
          '';
        const resolved = resolveTemplateCursor(rawTpl);
        setSelectedLang(lang);
        setLoadedDraft({
          code: resolved.code,
          cursorOffset: resolved.cursorOffset,
          ready: true,
        });
        setSaveStatus('New draft from template');
      }

      if (note) setNoteText(note.content);
      setBookmarked(Boolean(bookmarks[problemId]?.bookmarked));
    })();

    return () => {
      cancelled = true;
    };
  }, [problemId, initialPreferences.editor.defaultLanguage]);

  const handleCodeChange = useCallback(
    (code: string) => {
      setSaveStatus('Unsaved...');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        const saved = await saveDraft(problemId, selectedLang, code, false);
        setLoadedDraft((prev) => ({ ...prev, draftRecord: saved }));
        setSaveStatus(`Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
      }, 500);
    },
    [problemId, selectedLang],
  );

  const handleManualSave = useCallback(async () => {
    const code = editorRef.current?.getValue() ?? '';
    const saved = await saveDraft(problemId, selectedLang, code, true);
    setLoadedDraft((prev) => ({ ...prev, draftRecord: saved }));
    setSaveStatus('Snapshot saved');
  }, [problemId, selectedLang]);

  const executeRun = useCallback(async () => {
    const code = editorRef.current?.getValue() ?? '';
    if (!code.trim()) return;
    setRunning(true);
    setDrawerOpen(true);
    setDrawerTab('run');

    const updated: TestCaseItem[] = [];
    for (const tc of testCases) {
      try {
        const resp = await chrome.runtime.sendMessage({
          type: 'RUN_CODE',
          payload: { language: selectedLang, code, stdin: tc.input },
        });
        if (resp?.ok && resp.data) {
          updated.push({ ...tc, result: resp.data as RunCodeResult });
        } else {
          updated.push({
            ...tc,
            result: {
              ok: false,
              stdout: '',
              stderr: '',
              compilerError: '',
              exitCode: '-1',
              elapsedMs: 0,
              error: resp?.error || 'Runner error',
            },
          });
        }
      } catch (err) {
        updated.push({
          ...tc,
          result: {
            ok: false,
            stdout: '',
            stderr: '',
            compilerError: '',
            exitCode: '-1',
            elapsedMs: 0,
            error: String(err),
          },
        });
      }
    }
    setTestCases(updated);
    setRunning(false);
  }, [selectedLang, testCases]);

  const executeSubmit = useCallback(async () => {
    setConfirmSubmitOpen(false);
    const code = editorRef.current?.getValue() ?? '';
    if (!code.trim()) return;

    await saveDraft(problemId, selectedLang, code, true);
    setSubmitting(true);
    setSubmitStatusText('Submitting to CSES...');
    setDrawerOpen(true);
    setDrawerTab('verdict');

    const outcome = await submitSolutionWithAutoLogin(problemId, selectedLang, code, {
      onStatus: (msg) => setSubmitStatusText(msg),
    });
    if (!outcome.ok) {
      navigator.clipboard.writeText(code).catch(() => {});
      if (outcome.autoLoginError) {
        setAutoLoginBanner(outcome.autoLoginError);
      }
    } else {
      setAutoLoginBanner(null);
    }
    setSubmitOutcome(outcome);
    setSubmitting(false);

    if (outcome.ok) {
      const record: SubmissionRecord = {
        id: outcome.submissionId ?? crypto.randomUUID(),
        problemId,
        language: selectedLang,
        verdict: outcome.verdict,
        submittedAt: Date.now(),
        source: 'extension_submit',
      };
      await saveSubmission(record);
      if (outcome.resultUrl) {
        window.location.assign(outcome.resultUrl);
      }
    }
  }, [problemId, selectedLang]);

  const handleSubmitShortcut = useCallback(() => {
    if (prefs.shortcuts.confirmSubmitShortcut) {
      setConfirmSubmitOpen(true);
    } else {
      executeSubmit();
    }
  }, [prefs.shortcuts.confirmSubmitShortcut, executeSubmit]);

  const handleResetToTemplate = async () => {
    setConfirmResetOpen(false);
    const customTpl = await getTemplate(selectedLang);
    const rawTpl = customTpl?.code ?? BUILTIN_DEFAULT_TEMPLATES[selectedLang] ?? '';
    const resolved = resolveTemplateCursor(rawTpl);
    editorRef.current?.setValue(resolved.code, resolved.cursorOffset);
    await saveDraft(problemId, selectedLang, resolved.code, true);
    setSaveStatus('Reset to template');
  };

  const handleUpdatePreferences = async (next: Preferences) => {
    const saved = await savePreferences(next);
    setPrefs(saved);
    onSplitRatioChange(saved.workspace.splitRatio);
  };

  const handleToggleBookmark = async () => {
    const next = !bookmarked;
    setBookmarked(next);
    const all = await loadBookmarksMap();
    const existing = all[problemId];
    await saveBookmark({
      problemId,
      bookmarked: next,
      tags: existing?.tags ?? [],
      updatedAt: Date.now(),
    });
  };

  const handleSaveNote = async (val: string) => {
    setNoteText(val);
    await saveNote(problemId, val);
    setNoteStatus('Saved');
    setTimeout(() => setNoteStatus(''), 1200);
  };

  const activeTheme = resolveTheme(prefs.editor.theme, csesDark);
  const backdropActive = hasVisualBackdrop(activeTheme, customWallpaper);
  const hasHostBgLayer = prefs.features.leetcodeUi;
  const themeStyle = getThemeInlineStyle(activeTheme, prefs.editor.panelOpacity, customWallpaper);

  const ui = {
    root: backdropActive
      ? hasHostBgLayer
        ? 'bg-transparent text-[var(--cses-text-primary)]'
        : 'bg-[var(--cses-bg-page)] text-[var(--cses-text-primary)]'
      : 'bg-[var(--cses-bg-page)] text-[var(--cses-text-primary)]',
    cardShell: backdropActive
      ? 'rounded-xl border border-[var(--cses-glow-border)] bg-[var(--cses-bg-surface-glass)] backdrop-blur-md shadow-xl overflow-hidden'
      : 'overflow-hidden',
    bar: backdropActive
      ? 'border-[var(--cses-border)] bg-transparent text-[var(--cses-text-primary)]'
      : 'border-[var(--cses-border)] bg-[var(--cses-bg-surface)] text-[var(--cses-text-primary)]',
    editorArea: backdropActive
      ? 'bg-transparent'
      : '',
    input: 'border-[var(--cses-border)] bg-[var(--cses-bg-page-glass)] text-[var(--cses-text-primary)]',
    btn: 'bg-[var(--cses-bg-muted)] text-[var(--cses-text-primary)] hover:bg-[var(--cses-bg-hover)]',
    iconBtn: 'text-[var(--cses-text-muted)] hover:bg-[var(--cses-bg-muted)] hover:text-[var(--cses-text-heading)]',
    muted: 'text-[var(--cses-text-muted)]',
    tabActive: 'bg-[var(--cses-bg-muted)] text-[var(--cses-success)] font-semibold',
    modal: 'border-[var(--cses-border)] bg-[var(--cses-bg-surface)] text-[var(--cses-text-primary)]',
  };

  return (
    <div
      ref={rightPaneContainerRef}
      style={{
        ...themeStyle,
        ...(!hasHostBgLayer && activeTheme.pageBgCss ? { background: activeTheme.pageBgCss } : {}),
      }}
      className={`relative flex h-full w-full flex-col overflow-hidden ${backdropActive ? 'gap-2.5' : ''} ${ui.root}`}
    >
      {!hasHostBgLayer && (
        <ThemeSceneLayer
          scene={activeTheme.scene}
          animations={prefs.editor.themeAnimations}
          customWallpaper={customWallpaper}
        />
      )}
      <div className={`relative z-10 flex min-h-0 flex-1 flex-col ${ui.cardShell}`}>
      {autoLoginBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cses-danger)] bg-[var(--cses-danger-bg)] px-3 py-1.5 text-[11px] text-[var(--cses-danger)]">
          <span>Auto-login failed: {autoLoginBanner}</span>
          <div className="flex items-center gap-2.5">
            <a href="/login" className="underline">
              Sign in manually
            </a>
            <button
              type="button"
              onClick={() => chrome.runtime?.sendMessage?.({ type: 'OPEN_OPTIONS' })}
              className="underline"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={() => setAutoLoginBanner(null)}
              aria-label="Dismiss auto-login error"
              className="opacity-80 hover:opacity-100"
            >
              ×
            </button>
          </div>
        </div>
      )}
      {prefs.workspace.showToolbar && (
        <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs ${ui.bar}`}>
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Language"
              value={selectedLang}
              onChange={(e) => setSelectedLang(e.target.value)}
              className={`rounded border px-2 py-1 text-xs ${ui.input}`}
            >
              {languages.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Font size"
              value={prefs.editor.fontSizePx}
              onChange={(e) =>
                handleUpdatePreferences({
                  ...prefs,
                  editor: { ...prefs.editor, fontSizePx: Number(e.target.value) },
                })
              }
              className={`rounded border px-1.5 py-1 text-xs ${ui.input}`}
            >
              {[12, 13, 14, 15, 16, 18, 20].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}px
                </option>
              ))}
            </select>

            <button
              type="button"
              title="Undo"
              onClick={() => editorRef.current?.triggerUndo()}
              className={`rounded p-1.5 ${ui.iconBtn}`}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Redo"
              onClick={() => editorRef.current?.triggerRedo()}
              className={`rounded p-1.5 ${ui.iconBtn}`}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Indent"
              onClick={() => editorRef.current?.triggerIndent()}
              className={`rounded p-1.5 ${ui.iconBtn}`}
            >
              <Indent className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Search"
              onClick={() => editorRef.current?.triggerSearch()}
              className={`rounded p-1.5 ${ui.iconBtn}`}
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Reset to template"
              onClick={() => setConfirmResetOpen(true)}
              className={`rounded p-1.5 ${ui.iconBtn} hover:text-[var(--cses-danger)]`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              title="Stopwatch (Click to start/pause, double-click to reset)"
              onClick={() => setTimerRunning((r) => !r)}
              onDoubleClick={() => {
                setTimerRunning(false);
                setTimerSeconds(0);
              }}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 font-mono text-[11px] ${
                timerRunning
                  ? 'border-[var(--cses-accent)] bg-[var(--cses-bg-muted)] text-[var(--cses-link-hover)]'
                  : `${ui.input} ${ui.muted}`
              }`}
            >
              <Clock className="h-3 w-3" />
              {formatTimer(timerSeconds)}
            </button>
            {prefs.features.bookmarks && (
              <button
                type="button"
                title="Bookmark problem"
                onClick={handleToggleBookmark}
                className={`rounded p-1.5 ${
                  bookmarked ? 'text-[var(--cses-warning)]' : ui.iconBtn
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" fill={bookmarked ? 'currentColor' : 'none'} />
              </button>
            )}
            <button
              type="button"
              title="Editor settings"
              onClick={() => setSettingsOpen(true)}
              className={`rounded p-1.5 ${ui.iconBtn}`}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
            {prefs.features.focusMode && (
              <button
                type="button"
                title={isFullscreen ? 'Exit full-screen' : 'Full-screen editor'}
                onClick={onToggleFullscreen}
                className={`rounded p-1.5 ${ui.iconBtn}`}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              disabled={running}
              onClick={executeRun}
              title="Run against sample/custom input (Wandbox)"
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium disabled:opacity-50 ${ui.btn}`}
            >
              <Play className="h-3.5 w-3.5 text-[var(--cses-link-hover)]" />
              {running ? 'Running...' : 'Run'}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={executeSubmit}
              className="inline-flex items-center gap-1.5 rounded bg-[var(--cses-accent)] px-3 py-1 font-medium text-[var(--cses-accent-text)] hover:opacity-90 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Submitting...' : 'Submit'}
            </button>
          </div>
        </div>
      )}

      <div className={`relative z-10 min-h-0 flex-1 ${ui.editorArea}`}>
        {loadedDraft.ready ? (
          <CodeMirrorPane
            ref={editorRef}
            initialCode={loadedDraft.code}
            initialCursorOffset={loadedDraft.cursorOffset}
            language={selectedLang}
            theme={activeTheme}
            hasBackdrop={backdropActive}
            editorSettings={prefs.editor}
            shortcuts={prefs.shortcuts}
            shadowRoot={shadowRoot}
            onChange={handleCodeChange}
            onSaveShortcut={handleManualSave}
            onSubmitShortcut={handleSubmitShortcut}
            onToggleFullscreen={onToggleFullscreen}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        ) : (
          <div className={`p-4 text-xs ${ui.muted}`}>Loading editor...</div>
        )}
      </div>
      </div>

      {drawerOpen && (
        <div
          className={`relative z-10 flex shrink-0 flex-col text-xs ${backdropActive ? ui.cardShell : `border-t ${ui.bar}`}`}
          style={{ height: `${drawerHeight}px` }}
        >
          <div
            role="separator"
            aria-orientation="horizontal"
            title="Drag up or down to resize"
            onMouseDown={() => {
              draggingDrawerRef.current = true;
              document.body.style.userSelect = 'none';
            }}
            className="h-1.5 w-full shrink-0 cursor-row-resize transition hover:bg-[var(--cses-border-subtle)]"
          />
          <div className="flex shrink-0 items-center justify-between border-b border-[var(--cses-border)] px-3 py-1.5">
            <div className="flex gap-2">
              {(['run', 'verdict', 'notes', 'drafts'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDrawerTab(t)}
                  className={`rounded px-2 py-0.5 capitalize ${
                    drawerTab === t ? ui.tabActive : ui.muted
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className={ui.muted}
            >
              Close
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
            {drawerTab === 'run' && (() => {
              const safeIdx = Math.min(activeCaseIdx, testCases.length - 1);
              const activeCase = testCases[safeIdx] ?? testCases[0];
              const res = activeCase?.result;
              const allRan = testCases.some((c) => Boolean(c.result));
              const anyError = testCases.some(
                (c) => c.result && (c.result.error || c.result.compilerError || c.result.stderr),
              );
              const anyWrong = testCases.some(
                (c) =>
                  c.result &&
                  !c.result.error &&
                  !c.result.compilerError &&
                  !c.result.stderr &&
                  c.expected.trim() !== '' &&
                  c.result.stdout.trim() !== c.expected.trim(),
              );
              const maxMs = Math.max(0, ...testCases.map((c) => c.result?.elapsedMs ?? 0));

              return (
                <div className="space-y-3">
                  {allRan && !running && (
                    <div className="flex flex-wrap items-center gap-2">
                      {anyError ? (
                        <span className="rounded-md bg-[var(--cses-danger-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--cses-danger)]">
                          {testCases.some((c) => c.result?.compilerError)
                            ? 'Compile Error'
                            : 'Runtime Error'}
                        </span>
                      ) : anyWrong ? (
                        <span className="rounded-md bg-[var(--cses-danger-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--cses-danger)]">
                          Wrong Answer
                        </span>
                      ) : (
                        <span className="rounded-md bg-[var(--cses-success-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--cses-success)]">
                          Accepted
                        </span>
                      )}
                      <span className={`rounded-md px-2 py-0.5 font-mono text-[11px] ${ui.btn}`}>
                        Runtime: {maxMs} ms
                      </span>
                    </div>
                  )}

                  {running && (
                    <div className="rounded-md border border-[var(--cses-border-subtle)] bg-[var(--cses-bg-muted)] px-3 py-2 text-xs text-[var(--cses-link-hover)]">
                      Running {testCases.length} test case{testCases.length > 1 ? 's' : ''}...
                    </div>
                  )}

                  {/* LeetCode-style Case Tabs */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {testCases.map((tc, idx) => {
                      const r = tc.result;
                      const isActive = idx === safeIdx;
                      const caseErr = r && (r.error || r.compilerError || r.stderr);
                      const caseFail =
                        r &&
                        !caseErr &&
                        tc.expected.trim() !== '' &&
                        r.stdout.trim() !== tc.expected.trim();
                      const casePass = r && !caseErr && !caseFail;

                      return (
                        <div
                          key={tc.id}
                          className={`group inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                            isActive ? ui.btn : `${ui.muted} hover:opacity-90`
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setActiveCaseIdx(idx)}
                            className="inline-flex items-center gap-1.5"
                          >
                            {r && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  casePass ? 'bg-[var(--cses-success)]' : 'bg-[var(--cses-danger)]'
                                }`}
                              />
                            )}
                            <span>Case {idx + 1}</span>
                          </button>
                          {testCases.length > 1 && (
                            <button
                              type="button"
                              title="Remove case"
                              onClick={() => {
                                setTestCases((prev) => prev.filter((_, i) => i !== idx));
                                setActiveCaseIdx(Math.max(0, idx - 1));
                              }}
                              className="ml-0.5 text-[11px] opacity-60 hover:opacity-100"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      title="Add test case"
                      onClick={() => {
                        const nextIdx = testCases.length;
                        setTestCases((prev) => [
                          ...prev,
                          {
                            id: `case-${Date.now()}`,
                            input: activeCase?.input ?? '',
                            expected: '',
                            isSample: false,
                          },
                        ]);
                        setActiveCaseIdx(nextIdx);
                      }}
                      className={`rounded-md px-2 py-1 text-xs font-semibold ${ui.btn}`}
                    >
                      +
                    </button>
                  </div>

                  {/* LeetCode-style Stacked Input / Output / Expected */}
                  {activeCase && (
                    <div className="space-y-2.5">
                      <div>
                        <div className={`mb-1 text-[11px] font-medium ${ui.muted}`}>Input</div>
                        <textarea
                          rows={2}
                          value={activeCase.input}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTestCases((prev) =>
                              prev.map((c, i) => (i === safeIdx ? { ...c, input: val } : c)),
                            );
                          }}
                          placeholder="Enter stdin..."
                          className={`w-full resize-none rounded-md border p-2 font-mono text-[12px] leading-relaxed outline-none ${ui.input}`}
                        />
                      </div>

                      <div>
                        <div className={`mb-1 text-[11px] font-medium ${ui.muted}`}>Expected</div>
                        <textarea
                          rows={2}
                          value={activeCase.expected}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTestCases((prev) =>
                              prev.map((c, i) => (i === safeIdx ? { ...c, expected: val } : c)),
                            );
                          }}
                          placeholder="(Optional) Expected stdout..."
                          className={`w-full resize-none rounded-md border p-2 font-mono text-[12px] leading-relaxed outline-none ${ui.input}`}
                        />
                      </div>

                      <div>
                        <div className={`mb-1 text-[11px] font-medium ${ui.muted}`}>Output</div>
                        <pre
                          className={`m-0 max-h-28 min-h-[42px] overflow-auto rounded-md border p-2 font-mono text-[12px] leading-relaxed ${ui.input} ${
                            res?.error || res?.compilerError || res?.stderr ? 'text-[var(--cses-danger)]' : ''
                          }`}
                        >
                          {running
                            ? '...'
                            : !res
                              ? '(Click Run to execute)'
                              : res.error ||
                                res.compilerError ||
                                res.stderr ||
                                (res.stdout !== '' ? res.stdout : '(empty output)')}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {drawerTab === 'verdict' && (
              <div>
                {submitting && <div className="text-[var(--cses-warning)]">{submitStatusText}</div>}
                {!submitting && submitOutcome && (
                  <div className="space-y-1.5">
                    <div
                      className={
                        submitOutcome.verdict === 'ACCEPTED'
                          ? 'font-semibold text-[var(--cses-success)]'
                          : submitOutcome.ok
                            ? 'font-semibold text-[var(--cses-warning)]'
                            : 'text-[var(--cses-danger)]'
                      }
                    >
                      {submitOutcome.message}
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {submitOutcome.resultUrl && (
                        <a
                          href={submitOutcome.resultUrl}
                          className="inline-block text-[var(--cses-link-hover)] underline"
                        >
                          Open CSES Result Page
                        </a>
                      )}
                      {!submitOutcome.ok && (
                        <a
                          href={submitOutcome.fallbackUrl}
                          className="inline-block text-[var(--cses-link-hover)] underline"
                        >
                          Open Native CSES Submit Page
                        </a>
                      )}
                      {submitOutcome.sessionExpired && (
                        <>
                          <a href="/login" className="inline-block text-[var(--cses-link-hover)] underline">
                            Go to CSES Login
                          </a>
                          <button
                            type="button"
                            onClick={() => chrome.runtime?.sendMessage?.({ type: 'OPEN_OPTIONS' })}
                            className="inline-block text-[var(--cses-link-hover)] underline"
                          >
                            Auto-Login Settings
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
                {!submitting && !submitOutcome && (
                  <div className={ui.muted}>Click Submit to send your code to CSES.</div>
                )}
              </div>
            )}

            {drawerTab === 'notes' && (
              <div className="space-y-1.5">
                <textarea
                  rows={4}
                  placeholder="Personal problem notes (saved locally, plain text)..."
                  value={noteText}
                  onChange={(e) => handleSaveNote(e.target.value)}
                  className={`w-full rounded border p-2 text-xs outline-none ${ui.input}`}
                />
                {noteStatus && <span className="text-[11px] text-[var(--cses-success)]">{noteStatus}</span>}
              </div>
            )}

            {drawerTab === 'drafts' && (
              <div className="space-y-1.5">
                {(loadedDraft.draftRecord?.versions ?? []).map((v, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between rounded border px-2.5 py-1.5 ${ui.input}`}
                  >
                    <span>
                      {v.language} — {new Date(v.savedAt).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => editorRef.current?.setValue(v.code)}
                      className={`rounded px-2 py-0.5 ${ui.btn}`}
                    >
                      Restore
                    </button>
                  </div>
                ))}
                {(loadedDraft.draftRecord?.versions ?? []).length === 0 && (
                  <div className={ui.muted}>
                    No snapshots yet. Press {prefs.shortcuts.saveDraft} to create one.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {prefs.workspace.showStatusBar && (
        <div className={`relative z-10 flex items-center justify-between px-3 py-1 text-[11px] ${backdropActive ? 'rounded-xl border border-[var(--cses-glow-border)] bg-[var(--cses-bg-surface-glass)] backdrop-blur-md' : `border-t ${ui.bar}`} ${ui.muted}`}>
          <div className="flex items-center gap-3">
            <span>Problem #{problemId}</span>
            <span>{saveStatus}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(true);
                setDrawerTab('run');
              }}
              className="hover:underline"
            >
              Run Output
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(true);
                setDrawerTab('verdict');
              }}
              className="hover:underline"
            >
              Verdict
            </button>
            {prefs.features.notes && (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(true);
                  setDrawerTab('notes');
                }}
                className="hover:underline"
              >
                Notes
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(true);
                setDrawerTab('drafts');
              }}
              className="hover:underline"
            >
              Drafts
            </button>
          </div>
        </div>
      )}

      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className={`w-80 rounded-lg border p-4 text-xs shadow-xl ${ui.modal}`}>
            <h3 className="mb-2 text-sm font-semibold">Submit to CSES?</h3>
            <p className={`mb-4 ${ui.muted}`}>
              Submit current <strong>{selectedLang}</strong> code for Problem #{problemId}.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className={`rounded px-3 py-1.5 ${ui.btn}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeSubmit}
                className="rounded bg-[var(--cses-accent)] px-3 py-1.5 font-medium text-[var(--cses-accent-text)]"
              >
                Confirm Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className={`w-80 rounded-lg border p-4 text-xs shadow-xl ${ui.modal}`}>
            <h3 className="mb-2 text-sm font-semibold">Reset Editor?</h3>
            <p className={`mb-4 ${ui.muted}`}>
              Replace current editor contents with your {selectedLang} template? A snapshot will be
              saved first.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className={`rounded px-3 py-1.5 ${ui.btn}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetToTemplate}
                className="rounded bg-[var(--cses-danger)] px-3 py-1.5 font-medium text-white"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      <EditorSettingsModal
        isOpen={settingsOpen}
        preferences={prefs}
        customWallpaper={customWallpaper}
        availableLanguages={languages.map((l) => l.value)}
        currentLanguage={selectedLang}
        onClose={() => setSettingsOpen(false)}
        onUpdatePreferences={handleUpdatePreferences}
        onWallpaperChange={setCustomWallpaper}
      />
    </div>
  );
}
