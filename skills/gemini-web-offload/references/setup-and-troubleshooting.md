# Setup & Troubleshooting Guide

本指南说明 Antigravity 桌面端（2.30.0+）与 IDE 版的首次白名单配置、人工登录态交接规范，以及常见异常的排查方法。

---

## 1. 首次域名放行配置（桌面端 Antigravity 2.30.0+）

1. 打开 Antigravity 设置：**Settings → Browser → Browser Actuation Rules**。
2. 找到 **Execute URLs** 列表，手动添加：
   - URL：`https://gemini.google.com`
   - 策略：**Allow**（允许）
3. **Verification（核验）**：
   - 确认 `gemini.google.com` 出现在 **Browser Actuation Permissions** 的允许列表中。
   - 若未放行，`/browser` 子代理首次访问时会返回 `BLOCKED`，此时只需按上述步骤添加即可，切勿尝试绕过沙箱规则。

> **IDE 版说明**：若当前运行在 Antigravity IDE 版而非桌面端，系统将通过官方 **Chrome DevTools MCP** 驱动本地 Chrome。请确保本地 Chrome 已启用相应调试连接且已在目标 Chrome Profile 中手动登录 Google 账号。

---

## 2. 人工登录态交接与权益核验（Pause-and-Resume Sign-In Handoff）

当 `browser` 子代理返回 `NEED_LOGIN`（页面跳转至 `accounts.google.com` 或未登录状态）时：

1. **人工登录**：在内置浏览器标签页（或已连接的本地 Chrome）中，手动登录你的**家庭组 / 个人目标 Google 账号**（含密码、2FA 或安全验证）。
2. **权益核验（Verification）**：
   - 浏览器标签页**右上角**显示已登录的目标 Google 账号头像；
   - **左下角或模型栏**正确识别出 **Google AI Pro** 权益（若未显示 Pro，通常是因为登录了家庭组之外的个人账号，需切换账号）。
3. **恢复执行**：在主对话中回复 `Signed in, continue`（或“已登录，继续”），主 Agent 会通过 `send_message` 唤醒同一个 `browser` 子代理继续执行，无需重新打开标签页。

---

## 3. 常见问题排查（Troubleshooting）

| 现象 / 状态 | 可能原因 | 标准处理方式 |
| :--- | :--- | :--- |
| `BLOCKED`（Origin 被拦截） | `https://gemini.google.com` 未加入允许列表 | 打开 **Settings → Browser → Browser Actuation Rules → Execute URLs**，添加 `https://gemini.google.com` 为 `Allow` 后重试 |
| 跳转 `accounts.google.com` / `NEED_LOGIN` | 首次使用或 Google 会话过期 | 人工在浏览器面板登录并确认 Google AI Pro 标识，回复 `Signed in, continue` |
| 登录后未显示 **Google AI Pro** | 登录了非家庭组/非订阅账号 | 在 Gemini Web 右上角切换至包含 Pro 权益的 Google 账号后，再回复继续 |
| Deep Research 耗时较长（> 5 分钟） | 多轮网页检索与长报告生成中 | 属正常现象；保持低频等待，切勿中断或高频刷新标签页 |
| 提取的 Markdown 缺少表格或格式错乱 | 直接抓取 DOM 文本导致格式丢失 | 优先点击网页端回答底部的 **Copy / Export** 按钮获取原始 Markdown |
| 触发人机验证 / CAPTCHA | 短时间内操作过频或网络环境异常 | **严禁**让 Agent 自动点击或绕过；由人工在可见浏览器界面手动完成验证后继续 |
| 核验子代理输出真伪 | 需要确认实际访问过的站点与产物 | 主 Agent 对照系统隐藏消息 `BROWSER_HOST_FACTS` 中的 `origins` 与截图路径进行核验 |
