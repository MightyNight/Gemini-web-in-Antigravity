[中文](README.md) | **English**

# Gemini-web-in-Antigravity

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![Latest Release](https://img.shields.io/github/v/release/MightyNight/Gemini-web-in-Antigravity)](https://github.com/MightyNight/Gemini-web-in-Antigravity/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-blue.svg)](#installation)

> Adds a docked sidebar **Global Eco Mode** toggle to Antigravity, combining a 0-token `PreInvocation` Hook with the official `/browser` offload skill to route routine chat, long-document synthesis, and Deep Research to [Gemini Web](https://gemini.google.com)—saving your 5-hour primary model quota for real coding and debugging.

---

## 💡 Why This Project

When working in Antigravity, routine Q&A, architecture comparisons, copywriting, long-doc summaries, and Deep Research consume substantial 5-hour primary-model quota even though they don't need local workspace edits. Switching out to a browser manually breaks flow and loses local Markdown archival.

**How it differs from unofficial workarounds:**
- **100% Compliant**: Zero `curl`/cookie scraping, headless bypasses, or credential automation. All web interactions run strictly through Antigravity's official `/browser` subagent (`Model="flash"`) with human-in-the-loop sign-in handoff.
- **Zero Wasted Overhead**: Built as a 3-in-1 Plugin (**UI MCP App + 0-Token Hook + Progressive Skill**). When Eco Mode is OFF, the hook injects **0 tokens**. State tools use `visibility: ["app"]` so they stay invisible to the model.

---

## ✨ Key Features

- **Sidebar & Side-Pane Switch (`aux_pane` + `global`)**: Dock the switch right next to your conversation or open it full-page from the left sidebar.
- **Three Routing Profiles**:
  - `balanced` *(Recommended)*: Routes routine Q&A, comparisons, and Deep Research to Gemini Web; keeps code/files/secrets or cases where direct reply is clearly faster/better on the primary model.
  - `aggressive`: Offloads nearly everything except local file/code/terminal/git work and sensitive credentials.
  - `research-only`: Offloads only Deep Research and long documents (>2,000 chars).
- **Persistent Single-Thread Chat**: Follow-up questions in the same conversation reuse the already-open Gemini Web tab via `send_message`—no repeated logins or page reloads.
- **Privacy Redaction & 0-Token Digest**: `prepare-input.mjs` scans and redacts secrets before upload; `digest-report.mjs` verifies saved Markdown reports and returns a compact TOC + Executive Summary.
- **Execute URLs Allowlist Self-Check**: The sidebar panel performs a read-only check on startup to verify whether `https://gemini.google.com` is allowed, displaying a dismissible first-time setup alert if missing.

---

## 📋 Prerequisites & 1-Minute Setup

1. **Antigravity 2.30.0+** (Desktop native `/browser`, or IDE edition with official Chrome DevTools MCP).
2. **Node.js >= 18**.
3. **Allowlist `gemini.google.com`**:
   - Go to **Settings → Browser → Browser Actuation Rules** → add `https://gemini.google.com` to **Execute URLs** as **Allow**.
4. **Sign-in Handoff**: On first visit, manually sign in to your Google account in the browser pane (verify the **Google AI Pro** badge) and reply `Signed in, continue`.

---

## 🚀 Installation

### Windows (PowerShell)

```powershell
irm https://raw.githubusercontent.com/MightyNight/Gemini-web-in-Antigravity/main/install.ps1 | iex
```

### macOS / Linux

```bash
curl -fsSL https://raw.githubusercontent.com/MightyNight/Gemini-web-in-Antigravity/main/install.sh | bash
```

### Manual / Offline (Release Archive)

Download `Gemini-web-in-Antigravity-v*.zip` and verify `SHA256SUMS.txt` from [Releases](https://github.com/MightyNight/Gemini-web-in-Antigravity/releases/latest), extract to `~/.gemini/config/plugins/Gemini-web-in-Antigravity` (or run `install.bat` on Windows), and run `npm install --no-audit --no-fund`.

---

## 📄 License

Released under the [MIT License](LICENSE).
