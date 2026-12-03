---
name: gemini-web-offload
description: >-
  Offloads Deep Research, broad technical or market surveys, long-document synthesis,
  and non-coding exploratory chat to Gemini Web (https://gemini.google.com) via
  Antigravity's official built-in /browser subagent (with pause-and-resume human sign-in
  handoff) to conserve 5-hour main-model quota and tokens while archiving lossless local
  Markdown reports. Supports Session Eco Mode (Web-First routing) so routine chat turns
  in a conversation default to Gemini Web. Use when the user asks to save quota/tokens
  (省额度, 省token, 开启节约模式, 节约模式, 省额度模式, Web优先), offload research or
  routine chat to Gemini Web (外包给网页端, 用网页端 Deep Research, 深度研究), or
  enable Eco Mode (Eco mode, eco chat).
---

# Gemini Web 协同分流与低耗调研规范（`gemini-web-offload`）

本 Skill 用于在不离开主控界面、不触碰合规红线的前提下，将**耗时/高 Token 的调研、长文解析与发散式对话**安全分流给网页端 [Gemini Web](https://gemini.google.com)（个人 Google AI Pro 订阅），从而将主模型的 5 小时额度集中保留给代码编写、重构、调试与工程决策。

---

## 1. 核心分流矩阵（Offload vs. Local）

| 任务类型 | 推荐去向 | 原因与边界 |
| :--- | :--- | :--- |
| Deep Research 深度调研（技术选型、行业对比、多源综述） | **Gemini Web** | 网页端 Deep Research 自带多轮检索与引用汇总，极省主模型上下文与额度 |
| 长文档 / 公开论文 / 规范文档总结（> 4,000 字符） | **Gemini Web** | 通过附件上传交由网页端吞吐，本地仅回灌结构化摘要 |
| 非敏感架构头脑风暴、方案对比、需求拆解 | **Gemini Web** | 网页端完成发散探讨，主模型只接收收敛后的结构化结论 |
| 代码修改、Bug 调试、终端执行、Git 操作 | **主模型（Local）** | 需要本地文件读写、命令执行与上下文精确性 |
| 含密钥、`.env`、私有专有代码、内部凭据的任务 | **主模型（Local）** | 严禁将未脱敏敏感信息发送至外部网页 |

---

## 2. 全局「节约模式（Eco / Web-First Mode）」默认路由协议

本插件提供两种开启方式，均遵循相同的路由协议：
1. **侧边栏可视化总开关（推荐，全局生效）**：在右侧辅助栏 `+` 菜单或左侧边栏打开 **「Gemini Web 节约模式」** 面板并开启开关（或调用 `open_eco_panel`）。`PreInvocation` Hook 会在新对话及状态变更时自动注入节约模式指令，所有对话默认优先发往 Gemini Web；开关关闭时 Hook 注入为 **0 Token**。
2. **对话内口头开关（单会话生效）**：在任意对话中说 `开启节约模式` / `关闭节约模式`。

### 路由策略档位（由侧边栏面板配置，默认 `balanced`）
- **`balanced`（平衡优先 · 默认）**：常规问答、方案对比、文案/翻译、头脑风暴、长文解析与 Deep Research **默认优先发往 Gemini Web**；若涉及本地文件/代码/终端/Git/未脱敏凭据，或主模型判断**调用 Web 的延迟/质量明显不如本地直接回复**（如极短确认、简单句法/概念秒答），则自动留本地直答。
- **`aggressive`（深度省额）**：除必须读写本地文件、编辑代码、运行终端/Git 或处理未脱敏凭据外，其余问答与分析一律优先发往 Gemini Web。
- **`research-only`（仅调研分流）**：仅 Deep Research、多源技术对比与长文档（>2,000 字）解析发往 Gemini Web，常规短对话保持本地直出。

### 单轮豁免指令
- 用户明确说 `本地回答` / `不要走网页`，或直接要求写代码、改文件、跑命令时，仅该轮由主模型本地处理，不关闭全局节约模式。

### 单线程持久复用机制（Persistent Thread Reuse）
- **首轮建连**：首次外包时通过 `invoke_subagent(TypeName="browser", Model="flash", Role="Gemini Web Eco Chat", Prompt=...)` 打开 `https://gemini.google.com` 并记住 `conversationId`（委派模板见 [`references/prompt-templates.md`](./references/prompt-templates.md) 的 **Template 4C**）。
- **后续续聊**：后续常规追问直接调用 `send_message(Recipient=<conversationId>, Message=...)`，在**同一个已打开的 Gemini Web 对话标签页**中继续发送消息；由网页端自然承接多轮上下文，无需重复登录或重载页面，空闲子代理零 Token 消耗。
- **新开线程**：仅当用户明确切换全新无关主题或要求发起 Deep Research 时，指示子代理点击 `New chat` 开新线程。
- **自然人机节奏**：严格保持“用户发 1 句 → 网页交互 1 次 → 等待用户下一句”的自然节奏，**严禁**无人值守自动循环连发。

### 双轨回传策略（兼顾流畅度与省额度）
- **常规问答（≤ 2,000 字且非 Deep Research）**：直接将网页端完整回答呈现给用户（开头或结尾简短标注 `[via Gemini Web]`），不强制创建本地 `.md` 文件，保持自然聊天体验。
- **长回答 / Deep Research（> 2,000 字或用户明确要求存档）**：自动按 Stage 3 落盘完整 Markdown 并运行 `digest-report.mjs` 输出 0-Token 摘要与目录行号。

---

## 3. 合规红线（Hard Guardrails — 严禁触碰）

1. **仅使用官方受控浏览器通道**：
   - 桌面端（Antigravity 2.30.0+）仅使用官方内置 `browser` 子代理（`/browser`）；IDE 版仅使用官方 Chrome DevTools MCP 驱动本地 Chrome。
   - **严禁**使用 `curl`、`wget`、Playwright/Puppeteer 自写脚本、Cookie 提取或非公开接口抓包绕过浏览器沙箱。
2. **严禁自动化登录与绕过验证**：
   - **严禁**让 Agent 自动输入账号密码、处理 2FA 或解决/绕过 CAPTCHA。
   - 遇到登录跳转（`accounts.google.com`）必须暂停并交由人工在浏览器面板手动完成登录，再通过 `send_message` 唤醒**同一个**子代理。
   - 遇到 `BLOCKED`（域名未放行）时，引导用户检查白名单设置，**严禁**尝试任何绕过策略。
3. **人机在环、单次受控协同**：
   - 仅执行单次明确的协同任务（Single purposeful task），保持人工可监督状态。
   - **严禁**高频并发轮询、多标签页并发抓取或无人值守批量刷量。
4. **外发隐私门禁**：
   - 任何本地文件或长文本送往 Gemini Web 前，必须先运行 [`scripts/prepare-input.mjs`](./scripts/prepare-input.mjs) 进行敏感信息扫描与脱敏。

---

## 4. 首次配置速查（One-Time Setup）

仅在首次使用或遇到 `BLOCKED` 报错时引导用户执行（详细排查见 [`references/setup-and-troubleshooting.md`](./references/setup-and-troubleshooting.md)）：

1. 打开 Antigravity 设置：**Settings → Browser → Browser Actuation Rules**。
2. 在 **Execute URLs** 列表中手动添加 `https://gemini.google.com` 为 **Allow**（允许）。
3. **Verification**：确认 `gemini.google.com` 已出现在 **Browser Actuation Permissions** 允许列表中。

---

## 5. 标准自动化执行流（Stage 0 ~ Stage 4）

### Stage 0：任务打包、脱敏与路径规划

1. **判定模式**：
   - `deep-research`：需要多源检索、引用论证、横向选型或深度报告的任务。
   - `chat`：常规问答、长文档解析、头脑风暴或需求拆解。
2. **确定本地落盘路径**：
   - 若存在活跃工作区：`<workspace>/.gemini-web-research/<YYYY-MM-DD>-<slug>.md`
   - 若无活跃工作区：`<Artifact Directory Path>/gemini-web-research/<YYYY-MM-DD>-<slug>.md`
   - 若用户指定了路径，则以用户路径为准。
3. **按模板封装提示词**：
   - 读取 [`references/prompt-templates.md`](./references/prompt-templates.md)，选用对应模板封装 Prompt，明确要求网页端输出包含：**Executive Summary（≤300 字）**、**对比决策表**、**带引用的核心分析** 与 **可执行落地建议**。
4. **本地输入扫描与分流（0-Token 脚本）**：
   - 若涉及本地文本/文件输入，先执行：
     ```bash
     node "<SKILL_DIR>/scripts/prepare-input.mjs" "<input_path>"
     ```
   - 若退出码为 `2`（检测到疑似密钥/Token），提示用户或使用 `--redact "<sanitized_path>"` 生成脱敏副本后再使用。
   - 若脚本建议 `upload`（文本 > 4,000 字符或文档附件），将（脱敏后的）文件复制到 `<Artifact Directory Path>/browser_sandbox/uploads/<filename>`，交由 `browser` 子代理通过附件控件上传。

### Stage 1：以低消耗 `flash` 模型拉起内置 `browser` 子代理

1. **严格指定 `Model="flash"`**，避免消耗主模型 5 小时高阶额度：
   ```text
   invoke_subagent(
     TypeName="browser",
     Model="flash",
     Role="Gemini Web Research Assistant",
     Prompt=<按 references/prompt-templates.md 中的子代理委派模板填充>
   )
   ```
2. **子代理标准动作**：
   - 访问 `https://gemini.google.com` 并检查登录态与 **Google AI Pro** 标识。
   - 若被重定向至 `accounts.google.com` 或未登录，立即停止并返回 `NEED_LOGIN`。
   - **`chat` 模式**：输入 Prompt / 上传附件，安静等待生成完成，优先使用网页端内置 Copy/Export 按钮提取完整无损 Markdown。
   - **`deep-research` 模式**：启用 Deep Research 工具并提交研究指令；当网页端生成研究计划（Research Plan）并出现 `Start research` 按钮时：
     - 若计划与任务目标一致且用户未要求人工预审，**自动点击 `Start research`** 以减少人工打断；
     - 仅当用户明确要求先确认计划，或计划严重偏离目标时，暂停并返回 `NEED_PLAN_CONFIRM`。
     - 随后低频耐心等待报告生成完毕（通常 3–10 分钟，禁止高频刷新/轮询），完成后提取含引用的完整无损 Markdown。
3. 拉起子代理后**结束当前工具调用等待系统唤醒**，不要循环轮询。

### Stage 2：人工登录交接（仅在 `NEED_LOGIN` 时触发）

1. 若子代理返回 `NEED_LOGIN`（或 `NEED_PLAN_CONFIRM`）：
   - 提示用户在内置浏览器标签页（或已登录本地 Chrome）中手动登录目标家庭组/个人 Google 账号，确认右上角头像与左下角/模型栏显示 **Google AI Pro** 权益后，在对话中回复 `Signed in, continue`（或“已登录，继续”）。
2. 用户确认后，使用 `send_message` 唤醒**原 `conversationId` 的子代理**继续执行，**不要新建重复子代理**。
3. 任务完成后保持该 `browser` 子代理处于空闲（idle）状态（零 Token 消耗，不阻塞浏览器），以便同一会话内的后续追问复用登录态，不要急于 `kill`。
4. 始终对照系统隐藏消息 `BROWSER_HOST_FACTS` 核验子代理访问过的域名、状态与截图路径。

### Stage 3：本地无损落盘 + 0-Token 摘要回灌

1. 将子代理提取的完整结果写入目标 Markdown 文件，并在文件顶部附带 YAML frontmatter：
   ```yaml
   ---
   date: YYYY-MM-DD
   mode: deep-research | chat
   topic: "<主题>"
   source: https://gemini.google.com
   status: verified
   ---
   ```
2. 运行 0-Token 摘要脚本校验非空并提取目录行号与核心摘要：
   ```bash
   node "<SKILL_DIR>/scripts/digest-report.mjs" "<saved_markdown_path>"
   ```
3. **主模型仅消费脚本输出的摘要、统计与标题行号范围**；若后续编码需要某章节细节，再按需调用 `read_file(StartLine, EndLine)` 精确读取对应片段，减少 80%–95% 主模型上下文损耗。

### Stage 4：三项核验清单（Verification）

向用户汇报前逐项核对：
- [ ] **权限白名单**：`gemini.google.com` 已在 `Browser Actuation Rules` 中放行。
- [ ] **登录态与合规**：已由人工完成登录交接并确认 **Google AI Pro** 权益，全程无自动化登录或高频刷量。
- [ ] **产物与可追溯性**：`BROWSER_HOST_FACTS` 已核验，本地 Markdown 文件经 `digest-report.mjs` 校验非空，并在回复中提供可点击的文件链接与精简核心结论。
