import type { AuthState, AutoLoginErrorCode } from './types';

export const CSES_LOGIN_URL = 'https://cses.fi/login';

export interface ParsedLoginForm {
  alreadyAuthenticated: boolean;
  username: string | null;
  profileUrl: string | null;
  actionUrl: string;
  csrfToken: string | null;
  hiddenFields: Record<string, string>;
  nickFieldName: string;
  passFieldName: string;
  hasCaptcha: boolean;
}

export interface ParsedLoginOutcome {
  ok: boolean;
  username: string | null;
  profileUrl: string | null;
  errorCode?: AutoLoginErrorCode;
  error?: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tag)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

export function isSafeLoginTargetUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl, CSES_LOGIN_URL);
    return parsed.origin === 'https://cses.fi' && parsed.pathname === '/login';
  } catch {
    return false;
  }
}

export function parseAuthFromHtml(html: string, now = Date.now()): AuthState {
  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html)) !== null) {
    const attrs = parseAttributes(match[1]);
    const classNames = (attrs['class'] ?? '').split(/\s+/);
    if (!classNames.includes('account')) continue;

    const href = attrs['href'] ?? '';
    if (href === '/login' || href.startsWith('/login?')) {
      return { isAuthenticated: false, username: null, profileUrl: null, checkedAt: now };
    }
    const username = stripTags(match[2]) || null;
    return {
      isAuthenticated: Boolean(username),
      username,
      profileUrl: href.startsWith('/user/') ? href : null,
      checkedAt: now,
    };
  }
  return { isAuthenticated: false, username: null, profileUrl: null, checkedAt: now };
}

export function detectCaptchaInHtml(html: string): boolean {
  const patterns = [
    /class=["'][^"']*\b(g-recaptcha|h-captcha|cf-turnstile|captcha)\b/i,
    /name=["'][^"']*captcha[^"']*["']/i,
    /src=["'][^"']*(recaptcha\/api|hcaptcha\.com|challenges\.cloudflare\.com\/turnstile)/i,
    /(please\s+complete\s+the\s+captcha|verify\s+you\s+are\s+human|solve\s+the\s+captcha)/i,
  ];
  return patterns.some((re) => re.test(html));
}

export function parseLoginFormHtml(html: string): ParsedLoginForm {
  const auth = parseAuthFromHtml(html);
  const hasCaptcha = detectCaptchaInHtml(html);

  const formRegex = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  let selectedFormAttrs: Record<string, string> = {};
  let selectedFormBody = '';

  let match: RegExpExecArray | null;
  while ((match = formRegex.exec(html)) !== null) {
    const body = match[2];
    if (
      body.includes('name="nick"') ||
      body.includes("name='nick'") ||
      body.includes('name="pass"') ||
      body.includes("name='pass'")
    ) {
      selectedFormAttrs = parseAttributes(match[1]);
      selectedFormBody = body;
      break;
    }
    if (!selectedFormBody) {
      selectedFormAttrs = parseAttributes(match[1]);
      selectedFormBody = body;
    }
  }

  const hiddenFields: Record<string, string> = {};
  let nickFieldName = 'nick';
  let passFieldName = 'pass';

  const inputRegex = /<input\b([^>]*)>/gi;
  let inputMatch: RegExpExecArray | null;
  while ((inputMatch = inputRegex.exec(selectedFormBody)) !== null) {
    const attrs = parseAttributes(inputMatch[1]);
    const type = (attrs['type'] ?? 'text').toLowerCase();
    const name = attrs['name'];
    if (!name) continue;

    if (type === 'hidden') {
      hiddenFields[name] = attrs['value'] ?? '';
    } else if (type === 'password') {
      passFieldName = name;
    } else if (type === 'text' && (name === 'nick' || name.includes('user'))) {
      nickFieldName = name;
    }
  }

  const rawAction = selectedFormAttrs['action'] ?? '';
  let actionUrl = CSES_LOGIN_URL;
  if (rawAction.trim()) {
    try {
      actionUrl = new URL(rawAction, CSES_LOGIN_URL).toString();
    } catch {
      actionUrl = CSES_LOGIN_URL;
    }
  }

  return {
    alreadyAuthenticated: auth.isAuthenticated,
    username: auth.username,
    profileUrl: auth.profileUrl ?? null,
    actionUrl,
    csrfToken: hiddenFields['csrf_token'] ?? null,
    hiddenFields,
    nickFieldName,
    passFieldName,
    hasCaptcha,
  };
}

function extractErrorBannerText(html: string): string | null {
  const errRegex = /<(p|div|span)\b[^>]*class=["'][^"']*\berror\b[^"']*["'][^>]*>([\s\S]*?)<\/\1>/gi;
  const match = errRegex.exec(html);
  if (match) {
    const txt = stripTags(match[2]);
    if (txt) return txt;
  }
  return null;
}

export function parseLoginOutcomeHtml(html: string, responseUrl: string): ParsedLoginOutcome {
  const auth = parseAuthFromHtml(html);
  if (auth.isAuthenticated) {
    return {
      ok: true,
      username: auth.username,
      profileUrl: auth.profileUrl ?? null,
    };
  }

  if (detectCaptchaInHtml(html)) {
    return {
      ok: false,
      username: null,
      profileUrl: null,
      errorCode: 'captcha_required',
      error: 'CSES requires CAPTCHA verification. Please sign in manually on cses.fi/login.',
    };
  }

  const bannerText = extractErrorBannerText(html);
  const lower = `${bannerText ?? ''} ${stripTags(html)}`.toLowerCase();

  if (
    lower.includes('too many') ||
    lower.includes('rate limit') ||
    lower.includes('try again later')
  ) {
    return {
      ok: false,
      username: null,
      profileUrl: null,
      errorCode: 'rate_limited',
      error: bannerText || 'Too many login attempts on CSES. Please wait and sign in manually.',
    };
  }

  const stillOnLogin =
    responseUrl.includes('/login') ||
    (html.includes('name="nick"') && html.includes('name="pass"'));

  if (
    bannerText ||
    lower.includes('invalid username') ||
    lower.includes('wrong username') ||
    lower.includes('invalid password') ||
    lower.includes('wrong password') ||
    stillOnLogin
  ) {
    return {
      ok: false,
      username: null,
      profileUrl: null,
      errorCode: 'invalid_credentials',
      error:
        bannerText ||
        'Invalid CSES username or password. Update your credentials in Settings or sign in manually.',
    };
  }

  return {
    ok: false,
    username: null,
    profileUrl: null,
    errorCode: 'unknown',
    error: 'CSES login did not establish an authenticated session. Please sign in manually.',
  };
}
