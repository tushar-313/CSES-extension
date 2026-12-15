import { describe, expect, it, vi } from 'vitest';
import {
  extensionForLanguage,
  parseSubmitFormHtml,
  parseVerdictFromResultHtml,
  submitSolutionWithAutoLogin,
} from '../src/content/submission/SubmissionBridge';

describe('SubmissionBridge parsers', () => {
  it('parses a native file-upload submit form with csrf_token and dynamic languages', () => {
    const html = `
      <form action="/problemset/submit/1068/" method="post" enctype="multipart/form-data">
        <input type="hidden" name="csrf_token" value="tok123" />
        <input type="hidden" name="task" value="1068" />
        <select name="lang">
          <option value="C++">C++</option>
          <option value="Python3">Python3</option>
        </select>
        <select name="option">
          <option value="C++20">C++20</option>
          <option value="C++17">C++17</option>
        </select>
        <input type="file" name="file" />
      </form>
    `;
    const form = parseSubmitFormHtml(html, 1068);
    expect(form).not.toBeNull();
    expect(form?.isFileUpload).toBe(true);
    expect(form?.csrfToken).toBe('tok123');
    expect(form?.hiddenFields).toEqual({ csrf_token: 'tok123', task: '1068' });
    expect(form?.langFieldName).toBe('lang');
    expect(form?.optionFieldName).toBe('option');
    expect(form?.codeFieldName).toBe('file');
    expect(form?.languages).toEqual([
      { value: 'C++', label: 'C++' },
      { value: 'Python3', label: 'Python3' },
    ]);
    expect(form?.optionValues).toEqual([
      { value: 'C++20', label: 'C++20' },
      { value: 'C++17', label: 'C++17' },
    ]);
  });

  it('detects verdicts from result HTML', () => {
    expect(parseVerdictFromResultHtml('<td>ACCEPTED</td>')).toEqual({
      verdict: 'ACCEPTED',
      pending: false,
    });
    expect(parseVerdictFromResultHtml('<span>PENDING</span>')).toEqual({
      verdict: 'PENDING',
      pending: true,
    });
    expect(parseVerdictFromResultHtml('<td>WRONG ANSWER</td>')).toEqual({
      verdict: 'WRONG_ANSWER',
      pending: false,
    });
  });

  it('maps language labels to filenames', () => {
    expect(extensionForLanguage('C++20')).toBe('solution.cpp');
    expect(extensionForLanguage('Python3')).toBe('solution.py');
    expect(extensionForLanguage('Java')).toBe('Main.java');
  });

  it('auto-authenticates and retries once when submission fails with sessionExpired', async () => {
    const submitFn = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        sessionExpired: true,
        verdict: 'UNKNOWN',
        fallbackUrl: '/problemset/submit/1068/',
        message: 'CSES session not active.',
      })
      .mockResolvedValueOnce({
        ok: true,
        submissionId: '999',
        resultUrl: 'https://cses.fi/problemset/result/999/',
        verdict: 'ACCEPTED',
        fallbackUrl: '/problemset/submit/1068/',
        message: 'Verdict: ACCEPTED',
      });
    const autoLoginFn = vi.fn().mockResolvedValue({ ok: true, username: 'tourist' });

    const outcome = await submitSolutionWithAutoLogin(1068, 'C++20', 'int main(){}', {
      submitFn,
      autoLoginFn,
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.verdict).toBe('ACCEPTED');
    expect(outcome.autoLoginRetried).toBe(true);
    expect(autoLoginFn).toHaveBeenCalledTimes(1);
    expect(submitFn).toHaveBeenCalledTimes(2);
  });

  it('never loops if retried submission still reports sessionExpired', async () => {
    const expiredOutcome = {
      ok: false,
      sessionExpired: true,
      verdict: 'UNKNOWN' as const,
      fallbackUrl: '/problemset/submit/1068/',
      message: 'CSES session not active.',
    };
    const submitFn = vi.fn().mockResolvedValue(expiredOutcome);
    const autoLoginFn = vi.fn().mockResolvedValue({ ok: true, username: 'tourist' });

    const outcome = await submitSolutionWithAutoLogin(1068, 'C++20', 'int main(){}', {
      submitFn,
      autoLoginFn,
    });

    expect(outcome.ok).toBe(false);
    expect(outcome.sessionExpired).toBe(true);
    expect(outcome.autoLoginRetried).toBe(true);
    expect(autoLoginFn).toHaveBeenCalledTimes(1);
    expect(submitFn).toHaveBeenCalledTimes(2);
  });

  it('surfaces auto-login error without losing sessionExpired context', async () => {
    const submitFn = vi.fn().mockResolvedValue({
      ok: false,
      sessionExpired: true,
      verdict: 'UNKNOWN',
      fallbackUrl: '/problemset/submit/1068/',
      message: 'CSES session not active.',
    });
    const autoLoginFn = vi.fn().mockResolvedValue({
      ok: false,
      errorCode: 'captcha_required',
      error: 'CSES requires CAPTCHA verification.',
    });

    const outcome = await submitSolutionWithAutoLogin(1068, 'C++20', 'int main(){}', {
      submitFn,
      autoLoginFn,
    });

    expect(outcome.ok).toBe(false);
    expect(outcome.sessionExpired).toBe(true);
    expect(outcome.autoLoginErrorCode).toBe('captcha_required');
    expect(outcome.message).toContain('CAPTCHA verification');
    expect(submitFn).toHaveBeenCalledTimes(1);
  });
});
