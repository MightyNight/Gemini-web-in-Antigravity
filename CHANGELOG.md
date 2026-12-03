# Changelog

All notable changes to **Gemini-web-in-Antigravity** will be documented in this file.

## v1.1.0 (2026-12-04)

- **Execute URLs 白名单自动自查**：面板启动与状态刷新时只读核验 `~/.gemini/config/config.json` 中是否已放行 `execute_url(https://gemini.google.com)`（绝不修改配置文件、绝不泄露无关权限条目）。
- **首次醒目提醒与一键隐藏**：未检测到放行规则或被拒绝时，面板顶部自动展示醒目配置指引卡片并支持「重新自查」；若确认已配置或暂不希望显示，可点击「已配置，后续隐藏」持久化隐藏。

## v1.0.0 (2026-12-04)

- **三合一插件架构**：整合 MCP App 侧边栏开关、`PreInvocation` 0-Token 路由 Hook 与 `gemini-web-offload` 官方 `/browser` 协同 Skill。
- **侧边栏可视化开关**：支持在 Antigravity 右侧辅助栏（`aux_pane`）与左侧边栏（`global`）一键开关全局节约模式，并支持 `balanced`（平衡优先）/ `aggressive`（深度省额）/ `research-only`（仅调研分流）三档策略。
- **零浪费 Hook 注入**：开关关闭时 0 Token 注入；开启后仅在新会话首轮或配置变更时注入极简路由指令，不重复浪费上下文。
- **隐私与无损摘要脚本**：内置 `prepare-input.mjs`（密钥扫描与 `--redact` 脱敏）及 `digest-report.mjs`（无损落盘校验与精确行号目录提取）。
- **跨平台一键安装与自动化发版**：提供 `install.ps1`、`install.sh`、`install.bat` 与 GitHub Actions 自动打包及 `SHA256SUMS.txt` 校验流水线。
