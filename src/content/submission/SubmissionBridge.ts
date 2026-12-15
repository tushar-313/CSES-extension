import type {
  AutoLoginErrorCode,
  AutoLoginReason,
  AutoLoginResult,
  SubmissionVerdict,
} from '../../shared/types';

export interface DiscoveredSubmitForm {
  action: string;
  method: string;
  hiddenFields: Record<string, string>;
  csrfToken: string | null;
  langFieldName: string;
  optionFieldName: string | null;
  optionValues: Array<{ value: string; label: string }>;
  codeFieldName: string;
  isFileUpload: boolean;
  languages: Array<{ value: string; label: string }>;
}

export interface SubmitOutcome {
  ok: boolean;
  sessionExpired?: boolean;
  autoLoginRetried?: boolean;
  autoLoginError?: string;
  autoLoginErrorCode?: AutoLoginErrorCode;
  submissionId?: string;
  verdict: SubmissionVerdict;
  resultUrl?: string;
  fallbackUrl: string;
  message: string;
}

const FALLBACK_LANGUAGES: Array<{ value: string; label: string }> = [
  { value: 'C++20', label: 'C++20' },
  { value: 'C++17', label: 'C++17' },
  { value: 'C++11', label: 'C++11' },
  { value: 'Python3', label: 'Python3' },
  { value: 'PyPy3', label: 'PyPy3' },
  { value: 'Java', label: 'Java' },
  { value: 'C', label: 'C' },
  { value: 'Rust', label: 'Rust' },
];

export function getFallbackLanguages(): Array<{ value: string; label: string }> {
  return FALLBACK_LANGUAGES;
}

export function extensionForLanguage(label: string): string {
  const lower = label.toLowerCase();
  if (lower.includes('c++')) return 'solution.cpp';
  if (lower === 'c') return 'solution.c';
  if (lower.includes('python') || lower.includes('pypy')) return 'solution.py';
  if (lower.includes('java')) return 'Main.java';
  if (lower.includes('rust')) return 'solution.rs';
  if (lower.includes('node') || lower.includes('js')) return 'solution.js';
  if (lower.includes('haskell')) return 'solution.hs';
  return 'solution.txt';
}

export function parseSubmitFormHtml(html: string, problemId: number): DiscoveredSubmitForm | null {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const form =
    doc.querySelector<HTMLFormElement>(`form[action*="/submit/"]`) ??
    doc.querySelector<HTMLFormElement>('form[method="post"]') ??
    doc.querySelector<HTMLFormElement>('form');
  if (!form) return null;

  const hiddenFields: Record<string, string> = {};
  for (const input of Array.from(form.querySelectorAll<HTMLInputElement>('input[type="hidden"]'))) {
    const name = input.getAttribute('name');
    if (name) hiddenFields[name] = input.value ?? '';
  }

  const fileInput = form.querySelector<HTMLInputElement>('input[type="file"]');
  const textarea = form.querySelector<HTMLTextAreaElement>('textarea');
  const selects = Array.from(form.querySelectorAll<HTMLSelectElement>('select'));

  if (!fileInput && !textarea) return null;

  const langSelect =
    selects.find((s) => s.name === 'lang') ?? selects[0];
  const optionSelect =
    selects.find((s) => s !== langSelect && s.name === 'option') ??
    (selects.length > 1 ? selects[1] : null);

  const languages = langSelect
    ? Array.from(langSelect.options)
        .filter((o) => o.value)
        .map((o) => ({ value: o.value, label: o.textContent?.trim() || o.value }))
    : FALLBACK_LANGUAGES;

  const optionValues = optionSelect
    ? Array.from(optionSelect.options)
        .filter((o) => o.value)
        .map((o) => ({ value: o.value, label: o.textContent?.trim() || o.value }))
    : [];

  return {
    action: form.getAttribute('action') || `/problemset/submit/${problemId}/`,
    method: (form.getAttribute('method') || 'POST').toUpperCase(),
    hiddenFields,
    csrfToken: hiddenFields['csrf_token'] ?? null,
    langFieldName: langSelect?.getAttribute('name') || 'lang',
    optionFieldName: optionSelect?.getAttribute('name') || null,
    optionValues,
    codeFieldName: fileInput?.getAttribute('name') || textarea?.getAttribute('name') || 'file',
    isFileUpload: Boolean(fileInput),
    languages: languages.length > 0 ? languages : FALLBACK_LANGUAGES,
  };
}

export function parseVerdictFromResultHtml(html: string): {
  verdict: SubmissionVerdict;
  pending: boolean;
} {
  const upper = html.toUpperCase();
  if (upper.includes('PENDING') || upper.includes('QUEUED') || upper.includes('TESTING')) {
    return { verdict: 'PENDING', pending: true };
  }
  if (upper.includes('ACCEPTED')) return { verdict: 'ACCEPTED', pending: false };
  if (upper.includes('WRONG ANSWER')) return { verdict: 'WRONG_ANSWER', pending: false };
  if (upper.includes('TIME LIMIT')) return { verdict: 'TIME_LIMIT', pending: false };
  if (upper.includes('COMPILE ERROR')) return { verdict: 'COMPILE_ERROR', pending: false };
  if (upper.includes('RUNTIME ERROR')) return { verdict: 'RUNTIME_ERROR', pending: false };
  return { verdict: 'UNKNOWN', pending: false };
}

function resolveLangAndOption(
  form: DiscoveredSubmitForm,
  selectedLang: string,
): { langValue: string; optionValue: string | null } {
  const exactLang = form.languages.find(
    (l) => l.value === selectedLang || l.label === selectedLang,
  );
  if (exactLang) {
    const matchingOpt =
      form.optionValues.find((o) => o.value === selectedLang || o.label === selectedLang) ??
      form.optionValues[0] ??
      null;
    return { langValue: exactLang.value, optionValue: matchingOpt?.value ?? null };
  }

  if (selectedLang.toLowerCase().startsWith('c++')) {
    const cppLang = form.languages.find((l) => l.value === 'C++' || l.label === 'C++');
    if (cppLang) {
      const cppOpt =
        form.optionValues.find(
          (o) =>
            o.value.toLowerCase() === selectedLang.toLowerCase() ||
            o.label.toLowerCase().includes(selectedLang.toLowerCase()),
        ) ?? form.optionValues[0];
      return { langValue: cppLang.value, optionValue: cppOpt?.value ?? null };
    }
  }

  return {
    langValue: form.languages[0]?.value ?? selectedLang,
    optionValue: form.optionValues[0]?.value ?? null,
  };
}

export async function fetchSubmitForm(problemId: number): Promise<{
  form: DiscoveredSubmitForm | null;
  sessionExpired: boolean;
}> {
  try {
    const res = await fetch(`/problemset/submit/${problemId}/`, {
      credentials: 'same-origin',
    });
    if (res.status === 404 || res.url.includes('/login')) {
      return { form: null, sessionExpired: true };
    }
    const html = await res.text();
    if (html.includes('name="nick"') && html.includes('name="pass"')) {
      return { form: null, sessionExpired: true };
    }
    const form = parseSubmitFormHtml(html, problemId);
    return { form, sessionExpired: false };
  } catch {
    return { form: null, sessionExpired: false };
  }
}

export async function submitSolutionToCses(
  problemId: number,
  selectedLanguage: string,
  code: string,
): Promise<SubmitOutcome> {
  const fallbackUrl = `/problemset/submit/${problemId}/`;
  const { form, sessionExpired } = await fetchSubmitForm(problemId);

  if (sessionExpired) {
    return {
      ok: false,
      sessionExpired: true,
      verdict: 'UNKNOWN',
      fallbackUrl,
      message: 'CSES session not active. Please log in on cses.fi and retry.',
    };
  }
  if (!form) {
    return {
      ok: false,
      verdict: 'UNKNOWN',
      fallbackUrl,
      message: 'Could not detect native CSES submit form. Open native submit page below.',
    };
  }

  const body = new FormData();
  for (const [k, v] of Object.entries(form.hiddenFields)) {
    body.set(k, v);
  }

  const { langValue, optionValue } = resolveLangAndOption(form, selectedLanguage);
  body.set(form.langFieldName, langValue);
  if (form.optionFieldName && optionValue) {
    body.set(form.optionFieldName, optionValue);
  }

  if (form.isFileUpload) {
    const file = new File([code], extensionForLanguage(selectedLanguage), {
      type: 'text/plain',
    });
    body.set(form.codeFieldName, file);
  } else {
    body.set(form.codeFieldName, code);
  }

  try {
    const actionUrl = new URL(form.action, window.location.origin).toString();
    const res = await fetch(actionUrl, {
      method: form.method,
      body,
      credentials: 'same-origin',
    });

    if (res.url.includes('/login')) {
      return {
        ok: false,
        sessionExpired: true,
        verdict: 'UNKNOWN',
        fallbackUrl,
        message: 'Session expired during submission. Please log in again.',
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        verdict: 'UNKNOWN',
        fallbackUrl,
        message: `CSES returned HTTP ${res.status}. Use the native submit page below (code copied to clipboard).`,
      };
    }

    const resultHtml = await res.text();
    const idMatch = res.url.match(/\/result\/(\d+)/);
    const submissionId = idMatch?.[1];
    const parsed = parseVerdictFromResultHtml(resultHtml);

    return {
      ok: true,
      submissionId,
      resultUrl: res.url,
      verdict: parsed.verdict,
      fallbackUrl,
      message: parsed.pending
        ? 'Submitted! Judging in progress — open result link to view final verdict.'
        : `Verdict: ${parsed.verdict}`,
    };
  } catch (err) {
    return {
      ok: false,
      verdict: 'UNKNOWN',
      fallbackUrl,
      message: `Submission request failed: ${String(err)}`,
    };
  }
}

export async function requestAutoLogin(
  reason: AutoLoginReason = 'page_load',
): Promise<AutoLoginResult> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    return { ok: false, skipped: true, errorCode: 'disabled' };
  }
  try {
    const resp = (await chrome.runtime.sendMessage({
      type: 'AUTO_LOGIN',
      reason,
    })) as { ok?: boolean; data?: AutoLoginResult; error?: string } | undefined;
    if (resp?.ok && resp.data) {
      return resp.data;
    }
    return {
      ok: false,
      errorCode: 'unknown',
      error: resp?.error || 'Auto-login request failed.',
    };
  } catch (err) {
    return {
      ok: false,
      errorCode: 'unknown',
      error: `Auto-login communication error: ${String(err)}`,
    };
  }
}

export async function submitSolutionWithAutoLogin(
  problemId: number,
  selectedLanguage: string,
  code: string,
  options?: {
    submitFn?: typeof submitSolutionToCses;
    autoLoginFn?: (reason: AutoLoginReason) => Promise<AutoLoginResult>;
    onStatus?: (message: string) => void;
  },
): Promise<SubmitOutcome> {
  const submitFn = options?.submitFn ?? submitSolutionToCses;
  const autoLoginFn = options?.autoLoginFn ?? requestAutoLogin;

  const firstAttempt = await submitFn(problemId, selectedLanguage, code);
  if (firstAttempt.ok || !firstAttempt.sessionExpired) {
    return firstAttempt;
  }

  options?.onStatus?.('CSES session expired. Re-authenticating in background...');
  const loginRes = await autoLoginFn('submit_retry');

  if (loginRes.ok) {
    options?.onStatus?.('Session restored. Retrying submission...');
    const retried = await submitFn(problemId, selectedLanguage, code);
    if (!retried.ok && retried.sessionExpired) {
      return {
        ...retried,
        autoLoginRetried: true,
        message:
          'Auto-login succeeded, but CSES still reported an expired session. Please sign in manually on cses.fi and retry.',
      };
    }
    return {
      ...retried,
      autoLoginRetried: true,
    };
  }

  if (loginRes.skipped) {
    return firstAttempt;
  }

  return {
    ...firstAttempt,
    autoLoginError: loginRes.error,
    autoLoginErrorCode: loginRes.errorCode,
    message: `Session expired. Auto-login failed: ${loginRes.error ?? 'Unknown error.'}`,
  };
}
