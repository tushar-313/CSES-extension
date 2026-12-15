# Privacy Policy & Data Handling — CSES Enhanced

## 1. Core Privacy Guarantees
- **100% Local-First:** All code drafts, personal notes, bookmarks, tags, preferences, and submission analytics are stored exclusively on the user's device (`chrome.storage` and `IndexedDB`).
- **Zero External Servers:** CSES Enhanced V1 has **no backend server** and makes **zero network requests** to any domain other than `https://cses.fi/` (and only for normal CSES page/form interactions initiated by the user).
- **Zero Telemetry:** No Google Analytics, Sentry, Mixpanel, or usage tracking is included by default.
- **Zero External Credential Sharing:** By default, CSES Enhanced never collects, stores, or transmits CSES credentials. If the user explicitly opts in to **Auto-Login** in Settings, their CSES username and password are encrypted locally with Web Crypto (`AES-GCM`), stored solely in `chrome.storage.local` (never synced to Chrome Sync or included in JSON backups), and transmitted **only** to `https://cses.fi/login` to restore an expired CSES session. The extension never reads `document.cookie` or `PHPSESSID` directly.

## 2. Data Inventory

| Data Type | Storage Location | Shared Externally? | User Control |
| :--- | :--- | :--- | :--- |
| Feature Toggles & Editor Settings | `chrome.storage.sync` (Chrome profile sync) | Only via user's own Chrome Sync if enabled | Reset / Export in Settings |
| Problem Catalog & Progress Cache | `chrome.storage.local` | Never | Clear Cache in Settings |
| Code Drafts & Version History | `IndexedDB` | Never (except when user clicks Submit to `cses.fi`) | Delete per problem / Clear all |
| Personal Notes & Bookmarks | `IndexedDB` / `chrome.storage.local` | Never | Export JSON / Delete |
| Auto-Login Settings & Encrypted Credentials *(opt-in, off by default)* | `chrome.storage.local` (AES-256-GCM ciphertext) + extension `IndexedDB` (`cses_enhanced_keystore` non-extractable key) | Sent **only** to `https://cses.fi/login` when re-authenticating | Toggle off or **Clear Credentials** in Settings |

## 3. Data Export & Deletion
Users can export all workspace data (preferences, bookmarks, drafts, notes, snippets, templates, and submission logs — **never** Auto-Login credentials) as a single JSON file, wipe local workspace storage, or click **Clear Credentials** to immediately delete encrypted credentials and the local encryption key from the Settings page (`options.html`). Uninstalling the extension removes `chrome.storage.local` and extension `IndexedDB` data automatically.
