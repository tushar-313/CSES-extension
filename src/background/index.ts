import {
  resetAutoLoginState,
} from '../shared/credentials';
import { loadPreferences, savePreferences } from '../shared/preferences';
import {
  loadAuthState,
  loadCatalog,
  loadProgressMap,
  saveAuthState,
  saveCatalog,
  upsertProgressRecords,
} from '../shared/storage';
import type { AutoLoginResult, RunCodeRequest, RunCodeResult, RuntimeMessage } from '../shared/types';
import { getAutoLoginStatusSnapshot, performAutoLogin } from './autoLogin';

async function broadcastAuthToTabs(result: AutoLoginResult): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) return;
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (typeof tab.id === 'number') {
        chrome.tabs
          .sendMessage(tab.id, { type: 'CSES_AUTH_UPDATED', payload: result })
          .catch(() => {});
      }
    }
  } catch {
    // ignore tab broadcast errors
  }
}

function mapLanguageToWandbox(language: string): { compiler: string; options?: string } {
  const lower = language.toLowerCase();
  if (lower.includes('c++23')) return { compiler: 'gcc-head', options: 'c++2b,warning' };
  if (lower.includes('c++20')) return { compiler: 'gcc-13.2.0', options: 'c++20,warning' };
  if (lower.includes('c++17')) return { compiler: 'gcc-13.2.0', options: 'c++17,warning' };
  if (lower.includes('c++')) return { compiler: 'gcc-13.2.0', options: 'c++20,warning' };
  if (lower === 'c') return { compiler: 'gcc-13.2.0-c' };
  if (lower.includes('python') || lower.includes('pypy')) return { compiler: 'cpython-3.12.2' };
  if (lower.includes('java')) return { compiler: 'openjdk-jdk-21+35' };
  if (lower.includes('rust')) return { compiler: 'rust-1.76.0' };
  if (lower.includes('node') || lower.includes('js')) return { compiler: 'nodejs-20.11.0' };
  return { compiler: 'gcc-13.2.0', options: 'c++20,warning' };
}

async function runCodeViaWandbox(req: RunCodeRequest): Promise<RunCodeResult> {
  const start = performance.now();
  const { compiler, options } = mapLanguageToWandbox(req.language);
  try {
    const res = await fetch('https://wandbox.org/api/compile.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compiler,
        code: req.code,
        stdin: req.stdin,
        ...(options ? { options } : {}),
      }),
    });
    const elapsedMs = Math.round(performance.now() - start);
    if (!res.ok) {
      return {
        ok: false,
        stdout: '',
        stderr: '',
        compilerError: '',
        exitCode: String(res.status),
        elapsedMs,
        error: `Runner returned HTTP ${res.status}`,
      };
    }
    const json = await res.json();
    return {
      ok: json.status === '0',
      stdout: json.program_output ?? '',
      stderr: json.program_error ?? '',
      compilerError: json.compiler_error ?? '',
      exitCode: String(json.status ?? ''),
      elapsedMs,
    };
  } catch (err) {
    return {
      ok: false,
      stdout: '',
      stderr: '',
      compilerError: '',
      exitCode: '-1',
      elapsedMs: Math.round(performance.now() - start),
      error: `Execution request failed: ${String(err)}`,
    };
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await loadPreferences();
  await savePreferences(current);
});

function isAuthorizedSender(sender: chrome.runtime.MessageSender): boolean {
  if (sender.id !== chrome.runtime.id) {
    return false;
  }
  const extOrigin = `chrome-extension://${chrome.runtime.id}`;
  if (sender.tab) {
    return (
      sender.origin === 'https://cses.fi' ||
      sender.origin === extOrigin ||
      Boolean(sender.url?.startsWith('https://cses.fi/')) ||
      Boolean(sender.url?.startsWith(extOrigin))
    );
  }
  return true;
}

function isExtensionPageSender(sender: chrome.runtime.MessageSender): boolean {
  if (sender.id !== chrome.runtime.id) return false;
  const extOrigin = `chrome-extension://${chrome.runtime.id}`;
  return (
    !sender.tab ||
    sender.origin === extOrigin ||
    Boolean(sender.url?.startsWith(extOrigin))
  );
}

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, sender, sendResponse): boolean => {
    if (!isAuthorizedSender(sender)) {
      return false;
    }

    (async () => {
      switch (message.type) {
        case 'GET_PREFERENCES':
          sendResponse({ ok: true, data: await loadPreferences() });
          break;
        case 'SET_PREFERENCES':
          sendResponse({ ok: true, data: await savePreferences(message.payload) });
          break;
        case 'SAVE_CATALOG':
          await saveCatalog(message.payload);
          sendResponse({ ok: true });
          break;
        case 'GET_CATALOG':
          sendResponse({ ok: true, data: await loadCatalog() });
          break;
        case 'UPSERT_PROGRESS':
          await upsertProgressRecords(message.payload);
          sendResponse({ ok: true });
          break;
        case 'GET_PROGRESS':
          sendResponse({ ok: true, data: await loadProgressMap() });
          break;
        case 'SET_AUTH_STATE':
          await saveAuthState(message.payload);
          sendResponse({ ok: true });
          break;
        case 'GET_AUTH_STATE':
          sendResponse({ ok: true, data: await loadAuthState() });
          break;
        case 'AUTH_SESSION_OBSERVED':
          await saveAuthState(message.payload);
          if (message.payload.isAuthenticated) {
            await resetAutoLoginState();
          }
          sendResponse({ ok: true });
          break;
        case 'AUTO_LOGIN': {
          const requestedReason = message.reason ?? 'page_load';
          const reason =
            requestedReason === 'manual_test' && !isExtensionPageSender(sender)
              ? 'page_load'
              : requestedReason;
          const result = await performAutoLogin(reason);
          if (result.ok) {
            broadcastAuthToTabs(result).catch(() => {});
          }
          sendResponse({ ok: true, data: result });
          break;
        }
        case 'GET_AUTO_LOGIN_STATUS':
          sendResponse({ ok: true, data: await getAutoLoginStatusSnapshot() });
          break;
        case 'RESET_AUTO_LOGIN_STATE':
          if (!isExtensionPageSender(sender)) {
            sendResponse({ ok: false, error: 'Unauthorized' });
            break;
          }
          sendResponse({ ok: true, data: await resetAutoLoginState() });
          break;
        case 'RUN_CODE':
          sendResponse({ ok: true, data: await runCodeViaWandbox(message.payload) });
          break;
        case 'OPEN_DASHBOARD':
          await chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
          sendResponse({ ok: true });
          break;
        case 'OPEN_OPTIONS':
          await chrome.runtime.openOptionsPage();
          sendResponse({ ok: true });
          break;
        default:
          sendResponse({ ok: false, error: 'Unknown message type' });
      }
    })().catch((err) => {
      sendResponse({ ok: false, error: String(err) });
    });

    return true;
  },
);
