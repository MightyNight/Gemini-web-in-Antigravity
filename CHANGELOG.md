# Changelog

All notable changes to **Gemini-web-in-Antigravity** will be documented in this file.

## v1.0.0 (2026-12-04)

- **三合一插件架构**：整合 MCP App 侧边栏开关、`PreInvocation` 0-Token 路由 Hook 与 `gemini-web-offload` 官方 `/browser` 协同 Skill。
- **侧边栏可视化开关**：支持在 Antigravity 右侧辅助栏（`aux_pane`）与左侧边栏（`global`）一键开关全局节约模式，并支持 `balanced`（平衡优先）/ `aggressive`（深度省额）/ `research-only`（仅调研分流）三档策略。
- **零浪费 Hook 注入**：开关关闭时 0 Token 注入；开启后仅在新会话首轮或配置变更时注入极简路由指令，不重复浪费上下文。
- **隐私与无损摘要脚本**：内置 `prepare-input.mjs`（密钥扫描与 `--redact` 脱敏）及 `digest-report.mjs`（无损落盘校验与精确行号目录提取）。
- **跨平台一键安装与自动化发版**：提供 `install.ps1`、`install.sh`、`install.bat` 与 GitHub Actions 自动打包及 `SHA256SUMS.txt` 校验流水线。
