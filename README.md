**中文** | [English](README.en.md)

# Gemini-web-in-Antigravity

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![Latest Release](https://img.shields.io/github/v/release/MightyNight/Gemini-web-in-Antigravity)](https://github.com/MightyNight/Gemini-web-in-Antigravity/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-blue.svg)](#安装方式)

> 在 Antigravity 侧边栏提供一键「全局节约模式」开关，结合 0-Token Hook 与官方 `/browser` 协同 Skill，将常规对话、长文档解析与 Deep Research 默认分流至 [Gemini Web](https://gemini.google.com)，把宝贵的 5 小时主力模型高阶额度留给真正需要本地上下文的代码编写与调试。

---

## 💡 项目初衷

在使用 Antigravity（尤其是搭配高阶模型 5 小时配额）时，很多**常规知识问答、技术选型对比、文案润色、长文档阅读与 Deep Research 调研**并不需要读写本地代码库，却在不知不觉中消耗了大量主力模型额度与上下文窗口；而如果切出桌面端去网页版手动复制粘贴，工作流又会被频繁打断、产物也无法自动归档到本地。

**与传统非官方脚本方案的本质差异**：
- **不碰合规红线**：绝不使用 `curl`/Cookie 抓取、无头浏览器绕过或自动填密登录，100% 通过 Antigravity 官方内置 `/browser` 子代理（`Model="flash"`）与人工登录态交接（Pause-and-resume）完成。
- **不浪费常驻 Token**：采用「**轻量 UI MCP App + 0-Token `PreInvocation` Hook + 渐进式 Skill**」三合一架构——开关关闭时 **0 Token 注入**；面板状态工具对主模型完全隐藏（`visibility: ["app"]`）；开启后仅在首轮或配置变更时注入一次极简指令。

---

## ✨ 核心特性

- **侧边栏可视化开关（`aux_pane` + `global`）**：可在对话右侧辅助栏 `+` 菜单停靠常驻，或在左侧边栏全屏打开，随手切换全局节约模式 ON / OFF。
- **三档 Web 优先路由策略**：
  - `balanced`（平衡优先 · 推荐）：常规问答与 Deep Research 默认走 Web；涉及本地文件/代码/终端/Git/凭据，或判断直接回复明显更优时自动留本地。
  - `aggressive`（深度省额）：除必须操作本地工程或敏感数据外，最大限度分流至 Gemini Web。
  - `research-only`（仅调研分流）：仅 Deep Research 与长文（>2,000 字）解析走 Web，日常短对话保持本地直出。
- **单线程持久续聊**：同一会话内的后续追问通过 `send_message` 复用同一个已打开的 Gemini Web 标签页，无需重复登录或重载页面。
- **隐私脱敏与 0-Token 摘要**：外发长文本前自动执行 `prepare-input.mjs` 扫描并支持 `--redact` 脱敏；长报告落盘后通过 `digest-report.mjs` 仅回灌目录行号与执行摘要，主模型上下文开销降低 80%–95%。
- **Execute URLs 白名单自查**：侧边栏面板启动时自动只读核验 `https://gemini.google.com` 是否已放行，未放行时展示首次醒目配置提醒（支持一键重查与后续隐藏）。

---

## 🧩 架构一览

```mermaid
flowchart LR
    U[侧边栏开关面板 MCP App] -->|app-only 工具写入| S[".data/eco-state.json"]
    H["PreInvocation Hook (0-Token)"] -->|读取状态与会话缓存| S
    H -->|仅开启/变更时注入极简指令| M[Antigravity 主模型]
    M -->|常规/调研优先分流| SK["Skill: gemini-web-offload"]
    M -->|代码/文件/敏感/极短直答| L[本地直接处理]
    SK -->|Model=flash| B["官方 /browser 子代理"]
    B <-->|人工登录态交接| G["https://gemini.google.com"]
```

---

## 📋 前置要求与 1 分钟白名单配置

1. **Antigravity 2.30.0+**（桌面端原生 `/browser`；IDE 版可使用官方 Chrome DevTools MCP）。
2. **Node.js >= 18**。
3. **首次域名放行（1 分钟）**：
   - 打开 **Settings → Browser → Browser Actuation Rules**。
   - 在 **Execute URLs** 中添加 `https://gemini.google.com` 为 **Allow**。
4. **首次登录交接**：遇到登录跳转时，在内置浏览器标签页手动登录你的 Google 账号（确认左下角/模型栏显示 **Google AI Pro** 权益），然后在对话中回复 `Signed in, continue` 即可。

---

## 🚀 安装方式

### Windows（PowerShell 一键安装）

```powershell
irm https://raw.githubusercontent.com/MightyNight/Gemini-web-in-Antigravity/main/install.ps1 | iex
```

### macOS / Linux（一键安装）

```bash
curl -fsSL https://raw.githubusercontent.com/MightyNight/Gemini-web-in-Antigravity/main/install.sh | bash
```

### 离线安装（Release 压缩包）

前往 [Releases](https://github.com/MightyNight/Gemini-web-in-Antigravity/releases/latest) 下载最新 `Gemini-web-in-Antigravity-v*.zip` 并校验 `SHA256SUMS.txt`：
- 解压到 `~/.gemini/config/plugins/Gemini-web-in-Antigravity`（Windows 可直接双击运行 `install.bat`），然后执行 `npm install --no-audit --no-fund`。

---

## 🎯 使用说明

1. 安装完成后，在 Antigravity 右侧辅助栏点击 **`+`** 选择 **「Gemini Web 节约模式」**（或在左侧边栏直接打开，也可在对话中说 `打开 Gemini Web 节约模式开关面板`）。
2. 将总开关拨为 **ON**，按需选择 `平衡优先` / `深度省额` / `仅调研分流`。
3. 之后所有新对话与当前对话下一轮都会自动按所选策略分流。若某一句想强制留本地回答，只需在句子末尾加上 `本地回答` 即可。

---

## 📁 目录结构

```text
Gemini-web-in-Antigravity/
├── plugin.json                    # Antigravity 插件清单
├── mcp_config.json                # 轻量 UI MCP Server 配置
├── hooks.json                     # PreInvocation 0-Token 路由 Hook 配置
├── app/                           # 侧边栏开关面板源码与单文件打包产物 (dist/panel.html)
├── server/
│   ├── index.mjs                  # MCP App 服务端（仅暴露 1 个面板入口 + 2 个 app-only 工具）
│   └── state.mjs                  # 原子状态读写与会话缓存
├── hooks/
│   └── eco-hook.mjs               # 0-Token Fail-Open PreInvocation Hook
├── skills/gemini-web-offload/     # 官方 /browser 协同规范、Prompt 模板与脱敏/摘要脚本
├── scripts/
│   ├── build-ui.mjs               # 单文件 HTML 面板构建脚本
│   ├── adversarial-review.mjs     # 全链路对抗性审查脚本
│   └── pack-release.mjs           # Release 打包与 SHA256 生成脚本
├── install.ps1 / install.sh / install.bat
└── .github/workflows/release.yml  # Tag 自动发版流水线
```

---

## ❓ 常见问题（FAQ）

- **Q：关闭开关后还会消耗额外 Token 吗？**
  - A：不会。开关为 OFF 时，`eco-hook.mjs` 直接返回 `{}`（0 注入），且 `get_eco_state` / `set_eco_state` 均设为 `visibility: ["app"]`，不会进入主模型上下文。
- **Q：为什么有些简单问题主模型还是直接回答了？**
  - A：在默认的 `balanced` 策略下，如果主模型判断“打开网页的 8–20 秒等待延迟明显不如本地直接秒答划算”，或涉及本地文件/代码/敏感信息，会自动留本地直答，避免负优化。如希望尽可能全走网页端，可在面板切换到 `aggressive`（深度省额）。

---

## 📄 开源协议

基于 [MIT License](LICENSE) 开源。
