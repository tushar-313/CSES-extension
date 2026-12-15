# Security Architecture & Threat Model — CSES Enhanced

## 1. Manifest V3 Permissions & Justification

| Permission / Field | Value | Justification |
| :--- | :--- | :--- |
| `manifest_version` | `3` | Required Chrome extension standard; strict CSP, no remote code execution. |
| `host_permissions` | `["https://cses.fi/*"]` | Strictly scoped to CSES for content script injection and same-origin form submission. |
| `permissions` | `["storage"]` | Persist user preferences (`sync`), catalog/progress cache (`local`), and opt-in encrypted auto-login credentials (`local` only). |
| **Explicitly Excluded** | `cookies`, `tabs`, `<all_urls>`, `webRequest`, `scripting` (unless needed) | Zero `cookies` API access, zero cross-site tracking, zero interception of other websites. |

---

## 2. Security Boundaries

1. **No Remote Code / No `eval`:** All JS/CSS (including CodeMirror 6 and language modes) is bundled locally in the extension package. MV3 CSP (`script-src 'self'`) is strictly respected.
2. **Opt-In Local Credential Handling (Auto-Login):**
   - Auto-Login is **disabled by default** and requires explicit opt-in and credential entry in Settings (`options.html`).
   - When enabled, credentials are encrypted locally via Web Crypto (`AES-GCM`, 256-bit key with a fresh 96-bit random IV per save) and stored **exclusively in `chrome.storage.local`** (never in `chrome.storage.sync` and never included in JSON backup exports).
   - The `AES-GCM` `CryptoKey` is generated with `extractable: false` inside the extension-origin IndexedDB keystore (`cses_enhanced_keystore`), which is inaccessible to content scripts and `cses.fi` page scripts.
   - Decryption and `POST` authentication run only inside the background service worker (`src/background/autoLogin.ts`), never in page or content scripts.
   - Target URL validation (`isSafeLoginTargetUrl`) guarantees credentials are **only** ever transmitted via `POST` to `https://cses.fi/login` (`credentials: 'include'`), never to any third-party endpoint.
   - Loop protection enforces single-flight locking, cooldown windows, immediate halt on `invalid_credentials` or `captcha_required`, a maximum of 3 consecutive transient failures before pausing, and at most 1 re-authentication retry per user Submit click.
   - The extension still never reads `document.cookie`, never requests the `cookies` permission, and never intercepts manual `/login` form inputs.
   - Users can wipe stored credentials and the encryption key at any time with the one-click **Clear Credentials** button in Settings.
3. **Safe HTML Rendering (XSS Prevention):**
   - Never pass user notes, tags, or CSES-scraped text into `innerHTML` or `dangerouslySetInnerHTML`.
   - Render user notes via React text nodes or a strict Markdown AST renderer (e.g., `react-markdown` without `rehype-raw`).
   - Treat CSES problem titles/categories as untrusted strings (render via `.textContent` or React JSX text interpolation).
4. **Validated Message Passing:**
   - Every `chrome.runtime.onMessage` handler in the background service worker validates `sender.id === chrome.runtime.id` and `sender.origin === 'https://cses.fi'` (for content scripts) plus a strict discriminated-union payload schema.
5. **Submission Safety:**
   - Submissions are **only** triggered by an explicit user click on the Submit button (never on shortcut accidentally without focus/confirmation, or auto-submitted).
   - Language and `taskId` are validated against the current URL (`/problemset/task/{id}`) before submission to prevent submitting to the wrong problem.

---

## 3. Threat Model

| Threat | Impact | Likelihood | Mitigation |
| :--- | :--- | :--- | :--- |
| **XSS via User Notes / Import** | Script execution in extension context | Medium | Strict React text rendering; no `rehype-raw`; validate imported JSON schemas. |
| **Malicious / Compromised Page DOM** | Spoofed problem ID or CSRF manipulation | Low | Extract `taskId` from `window.location.pathname`, not mutable DOM text; use CSES's own `csrf_token` from `/problemset/submit/{id}/`; validate login form target strictly matches `https://cses.fi/login`. |
| **Credential Exposure / Sync Leakage** | Stored auto-login password leaked via sync, exports, or page scripts | Low | Opt-in only (off by default); AES-256-GCM encryption via Web Crypto with non-extractable key in extension-origin IndexedDB; ciphertext stored only in `chrome.storage.local`; never exported; decrypted only in background service worker. |
| **Auto-Login Retry Storm / Account Lockout** | Repeated failed login requests triggering CSES rate limit or CAPTCHA | Low | Single-flight mutex, 30s page-load cooldown, immediate halt on wrong credentials or CAPTCHA, max 3 consecutive transient failures, max 1 retry per Submit. |
| **Accidental Wrong-Problem Submission** | Wrong verdict on CSES | Medium | Bind editor state strictly to `taskId` from URL; disable Submit button if URL `taskId` != active editor `problemId`. |
| **Storage Corruption / Quota Exhaustion** | Loss of drafts or extension crash | Medium | Schema versioning, runtime validation on read, 512 KB cap per draft, JSON export backup. |
| **Stale Personal Progress** | User misled about solved status | Medium | Separate `Unknown` from `Unsolved`; attach `updatedAt` timestamp and auth state check. |
| **CSES DOM Changes** | Broken workspace or blank page | Medium | Non-destructive live-node reparenting; `ParseResult` validation; automatic fallback to native CSES UI. |
