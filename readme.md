# CSES Enhanced — Chrome & Edge Extension for CSES Problem Set

**CSES Enhanced** is a free, open-source, local-first Chrome and Microsoft Edge (Manifest V3) extension that transforms the [CSES Problem Set](https://cses.fi/problemset/) (`cses.fi`) into a modern, LeetCode-style competitive programming workspace—with an integrated CodeMirror 6 editor, split-screen layout, test case runner, direct submissions, and progress analytics without external accounts or servers.

---

## Screenshots

### Split-Screen Workspace for CSES Problem Set (Light Mode)
![CSES Enhanced Split-Screen Code Editor Workspace in Light Mode](docs/screenshots/workspace-light.jpg)

### Dark Mode & Extension Popup
![CSES Enhanced Dark Mode Editor and Browser Extension Popup](docs/screenshots/workspace-dark-popup.jpg)

### Competitive Programming Analytics Dashboard
![CSES Enhanced Problem Set Progress and Analytics Dashboard](docs/screenshots/analytics-dashboard.jpg)

---

## Key Features

- **LeetCode-Style UI for CSES:** Clean dark & light themes, card-style problem lists, constraint pills, `#ID` / Category / Acceptance % badges, and `← Prev` / `Next →` problem navigation.
- **Split-Screen Coding Workspace:** Resizable problem statement on the left (preserving KaTeX math) and a full-height CodeMirror 6 editor aligned to the top-right, with Focus / Full-Screen mode.
- **Integrated CodeMirror 6 Code Editor:**
  - Syntax highlighting for **C++** (default), **Python**, **Java**, **Rust**, and **JavaScript**.
  - Line numbers, bracket matching, auto-indentation, search/replace, undo/redo, and font-size selector.
  - Built-in **Stopwatch Timer** (click to start/pause, double-click to reset).
- **Run Sample & Custom Test Cases + Direct CSES Submit:**
  - **Run:** Test your code against multiple test cases (`Case 1`, `Case 2`, `+` custom cases) with Input, Expected, Output, and runtime (`ms`) via Wandbox.
  - **Submit:** Submits directly through CSES's native authenticated submission form and redirects to your CSES result page.
- **Code Templates & Auto-Saved Drafts:**
  - Per-language default templates with `$0` cursor placeholder (inserted only for new drafts).
  - Automatic draft saving per problem in IndexedDB with 5-version rolling snapshots.
- **Enhanced CSES Problem Explorer:** Instant search by title or ID, clickable topic pills across all 18 CSES categories, status filters, sorting, and bookmarks.
- **Productivity & Progress Analytics:** Per-problem notes, bookmarks, local analytics dashboard, and full JSON export/import backup.
- **Independent Feature Toggles:** Enable or disable any feature from the extension Popup or Settings page.

---

## Installation

### Option 1: Install from GitHub Releases (Recommended)

No coding tools required.

1. Go to the [**CSES Enhanced Releases**](https://github.com) page.
2. Download the latest `cses-enhanced-vX.Y.Z.zip` file under **Assets**.
3. Extract (unzip) the downloaded file to a folder on your computer.
4. Open `chrome://extensions` in Google Chrome (or `edge://extensions` in Microsoft Edge).
5. Enable **Developer mode** (toggle in the top-right corner).
6. Click **Load unpacked** and select the extracted folder.
7. Visit [https://cses.fi/problemset/](https://cses.fi/problemset/) and start solving!

### Option 2: Build from Source

Requires [Node.js](https://nodejs.org/) (v18+) and `npm`.

```bash
git clone https://github.com/tushar-313/CSES-extension
cd CSES-extension
npm install
npm run build
```

1. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
2. Click **Load unpacked** and select the generated **`dist/`** folder.

---

## How to Use CSES Enhanced

- **Problem Set (`/problemset/`):** Use the **CSES Enhanced Problem Explorer** at the top to search by problem name or ID, click topic pills to filter by category, sort by accepted count or acceptance rate, and bookmark problems.
- **Problem Workspace (`/problemset/task/{id}`):**
  - Drag the vertical divider between the statement and editor to resize panels, or drag the horizontal divider above the Run panel to resize the test area.
  - Click **Copy** on any Example Input/Output block.
  - Click **Run** to test against sample or custom test cases (`+` to add cases).
  - Log in to `cses.fi` normally and click **Submit** to submit your code to CSES.
  - Click the **Gear icon** in the editor toolbar to customize Appearance, Editor Settings, Shortcuts, and `$0` Default Templates.
- **Popup & Dashboard:** Click the extension icon in your browser toolbar to toggle features quickly, open the **Analytics Dashboard**, or open **All Settings & Backup** to export/import your local data as JSON.

---

## Default Keyboard Shortcuts

| Action | Default Shortcut |
| :--- | :--- |
| Save Draft Snapshot | `Ctrl/Cmd + S` |
| Submit to CSES (with confirmation) | `Ctrl/Cmd + Shift + Enter` |
| Indent Selection | `Ctrl/Cmd + Shift + F` |
| Search in Editor | `Ctrl/Cmd + F` |
| Toggle Full-Screen Editor | `Ctrl/Cmd + Shift + M` |
| Open Editor Settings | `Ctrl/Cmd + ,` |

All shortcuts can be customized in **Editor Settings → Shortcuts**.

---

## Tech Stack

- **Frontend & UI:** React, TypeScript, Vite, Tailwind CSS
- **Code Editor:** CodeMirror 6
- **Browser APIs & Storage:** Chrome Extensions Manifest V3, `chrome.storage`, IndexedDB

---

## Privacy & Security

- **Local-First Storage:** Drafts, notes, snippets, templates, bookmarks, and analytics stay on your device (`chrome.storage` and `IndexedDB`).
- **Minimal Permissions:** Only `storage` permission and host access to `https://cses.fi/*` and `https://wandbox.org/*` (used only when you click **Run**).
- **No Credential Collection:** Never requests `cookies` permission or intercepts CSES login credentials.

