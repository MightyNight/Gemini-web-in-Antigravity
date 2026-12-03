# Prompt Templates & Browser Delegation Guide

本文件提供给主模型与 `browser` 子代理使用，确保发送到 [Gemini Web](https://gemini.google.com) 的提示词结构清晰、产出质量不打折，且回传后能被本地脚本高效摘要。

---

## Template 1：Deep Research 技术调研与方案选型模板

适用于架构选型、竞品/库对比、最新 API 规范调研等需要多源检索的任务：

```markdown
请针对以下主题进行深度调研，并严格按照下方 Markdown 结构输出最终报告：

## 调研主题
<填写具体问题、技术栈背景与约束条件>

## 输出结构要求
1. **Executive Summary（执行摘要，≤ 300 字）**：直接给出核心结论与最终推荐方案。
2. **Decision Matrix（方案对比决策表）**：使用 Markdown 表格对比各候选方案在性能、生态成熟度、维护成本、兼容性与局限性上的差异。
3. **Deep Dive with Citations（带引用的深度分析）**：逐项分析关键技术细节、版本差异与真实使用限制，每项关键论据附带来源链接。
4. **Implementation Spec & Pitfalls（面向工程落地的实施建议与避坑清单）**：给出可直接指导编码实现的步骤、推荐配置与常见陷阱。

## 质量约束
- 不要输出空泛客套话；优先引用官方文档、GitHub 仓库、Release Notes 或权威基准测试。
- 若存在版本时效性差异，请明确标注具体版本号与日期。
```

---

## Template 2：长文档 / 规范 / 论文解析模板

适用于通过附件上传或粘贴的长文本（> 4,000 字符，经 `prepare-input.mjs` 脱敏）：

```markdown
请仔细阅读随附文档，并严格按以下结构输出无损解析结果（使用 Markdown）：

1. **Executive Summary（执行摘要，≤ 300 字）**：概括文档核心目标、关键结论与适用范围。
2. **Core Architecture / Requirements（核心机制与关键条款拆解）**：按模块或章节提炼结构化要点，保留精确的参数名、约束条件与数值限制。
3. **Actionable Checklist（可执行清单）**：列出后续开发、审查或配置中必须落实的具体动作。
4. **Open Questions & Risks（未决问题与潜在风险）**：指出文档中的模糊点、前提假设或潜在冲突。
```

---

## Template 3：基础对话 / 架构头脑风暴 / 需求拆解模板

适用于不需要 Deep Research 全网检索、但需要发散讨论并收敛为工程规范的任务：

```markdown
请围绕以下需求进行系统性分析与方案收敛，直接输出结构化 Markdown：

## 背景与目标
<填写需求背景、输入输出与约束>

## 请输出
1. **Executive Summary（执行摘要，≤ 200 字）**：一句话定调推荐路线。
2. **Option Comparison（2–3 个可行方案对比）**：用表格对比复杂度、改动面、风险与收益。
3. **Recommended Design（推荐方案详述）**：模块职责划分、数据流/状态流转与边界条件处理。
4. **Edge Cases（边界情况与测试要点）**：列出最容易出错的场景与验证方式。
```

---

## Template 4：Browser 子代理标准委派指令模板

调用 `invoke_subagent(TypeName="browser", Model="flash", Role="Gemini Web Research Assistant", Prompt=...)` 时使用下方对应模板。

### 4A. `chat` 模式委派模板

```text
Task: Run a single collaborative Gemini Web chat query and return the full lossless Markdown response.

Steps:
1. Navigate to https://gemini.google.com.
2. Verify authentication and subscription tier:
   - If redirected to accounts.google.com or not signed in, STOP immediately and reply exactly: NEED_LOGIN
   - Confirm the user's Google account avatar and Google AI Pro indicator are visible before proceeding.
3. Start a new chat:
   - [If uploading a staged file]: Click the attachment/upload button and upload "<filename>" (staged in uploads/).
   - Paste/enter the prompt below into the message input and submit.
4. Wait calmly (low-frequency checks, no rapid reloads or polling loops) until Gemini finishes generating the complete response.
5. Extract the FULL lossless Markdown response:
   - Prefer Gemini Web's built-in "Copy" / "Export" response button if available so Markdown formatting, code blocks, and tables are preserved intact; otherwise extract the full rendered response text cleanly.
6. Reply with:
   - Status: SUCCESS (or NEED_LOGIN / BLOCKED)
   - Full Markdown response verbatim (do not summarize or truncate).

Prompt to submit:
"""
<在此填入封装好的 Prompt>
"""
```

### 4B. `deep-research` 模式委派模板

```text
Task: Run a single Gemini Web Deep Research task and return the full lossless Markdown report with citations.

Steps:
1. Navigate to https://gemini.google.com.
2. Verify authentication and subscription tier:
   - If redirected to accounts.google.com or not signed in, STOP immediately and reply exactly: NEED_LOGIN
   - Confirm the user's Google account avatar and Google AI Pro indicator are visible.
3. Activate the "Deep Research" tool/mode in Gemini Web.
4. [If uploading a staged file]: Upload "<filename>" (staged in uploads/).
   Enter the research brief below and submit.
5. When Gemini Web generates its Research Plan and shows the "Start research" button:
   - <默认自动模式>: If the plan matches the brief, click "Start research" automatically to minimize user interruptions. Only pause and reply NEED_PLAN_CONFIRM if the plan drifted significantly off-topic.
   - <若用户要求人工预审计划，替换为>: Pause and reply NEED_PLAN_CONFIRM with the proposed Research Plan text so the user can approve it.
6. Wait patiently with low-frequency checks (Deep Research typically takes 3–10 minutes; NEVER run rapid polling or refresh loops) until the final report is completely finished.
7. Extract the FULL lossless Markdown report including all headings, tables, and citations/links (prefer Gemini Web's built-in Copy/Export control when available).
8. Reply with:
   - Status: SUCCESS (or NEED_LOGIN / NEED_PLAN_CONFIRM / BLOCKED)
   - Full Markdown report verbatim (do not summarize or truncate).

Research brief to submit:
"""
<在此填入封装好的 Deep Research Prompt>
"""
```

### 4C. `eco-chat` 节约模式单线程续聊委派模板

#### 首轮启动模板（Initial `invoke_subagent`）

```text
Task: Start an Eco Mode Gemini Web chat thread and answer the user's first message cleanly.

Steps:
1. Navigate to https://gemini.google.com.
2. Verify authentication and subscription tier:
   - If redirected to accounts.google.com or not signed in, STOP immediately and reply exactly: NEED_LOGIN
   - Confirm the user's Google account avatar and Google AI Pro indicator are visible.
3. Start a new chat:
   - [If uploading a staged file]: Upload "<filename>" (staged in uploads/).
   - Enter the user's message below verbatim (or lightly formatted) and submit.
4. Wait calmly (low-frequency checks, no rapid reloads or polling loops) until Gemini finishes generating.
5. Extract the FULL lossless Markdown response (preferring Gemini Web's Copy button when available), and keep this chat tab open for follow-up turns.
6. Reply with:
   - Status: SUCCESS (or NEED_LOGIN / BLOCKED)
   - Full response verbatim.

User message:
"""
<用户本轮问题>
"""
```

#### 后续轮次续聊模板（Follow-up `send_message`）

```text
Continue in the SAME open Gemini Web chat thread (unless marked [NEW_THREAD], in which case click "New chat" first):
1. [If uploading a staged file]: Upload "<filename>" (staged in uploads/).
2. Send the user's message below, wait calmly for completion, and extract the latest response verbatim (preferring Copy).
3. Reply with Status: SUCCESS and the full response verbatim.

User message:
"""
<用户本轮追问>
"""
```
