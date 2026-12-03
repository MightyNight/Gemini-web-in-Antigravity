import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

type RoutingProfile = 'balanced' | 'aggressive' | 'research-only';

interface EcoState {
  ecoMode: boolean;
  routingProfile: RoutingProfile;
  autoStartDeepResearch: boolean;
  archiveThresholdChars: number;
  updatedAt: string | null;
}

interface PanelPayload {
  state?: EcoState;
  version?: string;
  activeSessionsCount?: number;
  message?: string;
}

const app = new App({ name: 'Gemini-web-in-Antigravity', version: '1.0.0' }, {});

let isSaving = false;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function setStatus(text: string, isError = false) {
  const el = $('status-msg');
  el.textContent = text;
  el.classList.toggle('error', isError);
}

function setControlsDisabled(disabled: boolean) {
  isSaving = disabled;
  ($('eco-toggle') as HTMLInputElement).disabled = disabled;
  ($('dr-auto-toggle') as HTMLInputElement).disabled = disabled;
  ($('threshold-select') as HTMLSelectElement).disabled = disabled;
  document
    .querySelectorAll<HTMLInputElement>('input[name="routingProfile"]')
    .forEach((r) => (r.disabled = disabled));
}

function renderPayload(payload?: PanelPayload) {
  if (!payload?.state) return;
  const { state, version, activeSessionsCount, message } = payload;

  const ecoToggle = $('eco-toggle') as HTMLInputElement;
  ecoToggle.checked = Boolean(state.ecoMode);

  const badge = $('eco-badge');
  if (state.ecoMode) {
    badge.textContent = '全局 Web 优先已开启';
    badge.className = 'badge on';
  } else {
    badge.textContent = '已关闭 · 本地直连';
    badge.className = 'badge off';
  }

  document.querySelectorAll<HTMLLabelElement>('.profile-item').forEach((item) => {
    const profile = item.dataset.profile;
    const radio = item.querySelector<HTMLInputElement>('input[type="radio"]');
    const isActive = profile === state.routingProfile;
    item.classList.toggle('active', isActive);
    if (radio) radio.checked = isActive;
  });

  ($('dr-auto-toggle') as HTMLInputElement).checked = Boolean(state.autoStartDeepResearch);

  const select = $('threshold-select') as HTMLSelectElement;
  const thresholdStr = String(state.archiveThresholdChars || 2000);
  if (!Array.from(select.options).some((opt) => opt.value === thresholdStr)) {
    const opt = document.createElement('option');
    opt.value = thresholdStr;
    opt.textContent = `${thresholdStr} 字`;
    select.appendChild(opt);
  }
  select.value = thresholdStr;

  const sessionsLabel =
    typeof activeSessionsCount === 'number' ? ` · 活跃节约会话 ${activeSessionsCount}` : '';
  $('version-meta').textContent = `v${version || '1.0.0'} · Hook + 官方 /browser${sessionsLabel}`;

  if (message) {
    setStatus(message);
  } else if (state.updatedAt) {
    setStatus(`状态已同步 (${new Date(state.updatedAt).toLocaleTimeString()})`);
  } else {
    setStatus(state.ecoMode ? '全局节约模式已就绪' : '当前为常规模式');
  }
}

async function savePatch(patch: Partial<EcoState>) {
  if (isSaving) return;
  setControlsDisabled(true);
  setStatus('正在保存配置...');
  try {
    const res = await app.callServerTool({
      name: 'set_eco_state',
      arguments: patch,
    });
    if (res.isError) {
      setStatus('保存失败，请重试', true);
    } else {
      renderPayload(res.structuredContent as PanelPayload);
    }
  } catch (err) {
    setStatus(`保存异常: ${err instanceof Error ? err.message : String(err)}`, true);
  } finally {
    setControlsDisabled(false);
  }
}

function wireEvents() {
  $('eco-toggle').addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    void savePatch({ ecoMode: checked });
  });

  document
    .querySelectorAll<HTMLInputElement>('input[name="routingProfile"]')
    .forEach((radio) => {
      radio.addEventListener('change', (e) => {
        const val = (e.target as HTMLInputElement).value as RoutingProfile;
        void savePatch({ routingProfile: val });
      });
    });

  $('dr-auto-toggle').addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    void savePatch({ autoStartDeepResearch: checked });
  });

  $('threshold-select').addEventListener('change', (e) => {
    const val = Number.parseInt((e.target as HTMLSelectElement).value, 10);
    if (Number.isFinite(val)) {
      void savePatch({ archiveThresholdChars: val });
    }
  });

  $('btn-deep-research').addEventListener('click', async () => {
    try {
      await app.sendMessage({
        role: 'user',
        content: [
          {
            type: 'text',
            text: '请使用 Gemini Web Deep Research 帮我深度调研以下主题，并将无损报告保存到本地后给我核心结论：\n主题：',
          },
        ],
      });
    } catch (err) {
      setStatus(`发送消息失败: ${err instanceof Error ? err.message : String(err)}`, true);
    }
  });

  $('btn-check-eco').addEventListener('click', async () => {
    try {
      await app.sendMessage({
        role: 'user',
        content: [
          {
            type: 'text',
            text: '请确认当前节约模式配置状态，并按侧边栏策略处理本轮对话。',
          },
        ],
      });
    } catch (err) {
      setStatus(`发送消息失败: ${err instanceof Error ? err.message : String(err)}`, true);
    }
  });
}

// Register handlers BEFORE connect()
app.ontoolinput = () => {
  setStatus('正在加载节约模式配置...');
};

app.ontoolresult = (result) => {
  renderPayload(result.structuredContent as PanelPayload);
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

wireEvents();

await app.connect();

const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

const caps = app.getHostCapabilities();
if (caps?.message) {
  $('quick-actions-card').style.display = 'block';
}

try {
  const initial = await app.callServerTool({
    name: 'get_eco_state',
    arguments: {},
  });
  if (!initial.isError) {
    renderPayload(initial.structuredContent as PanelPayload);
  }
} catch {
  // Initial state may already be delivered by ontoolresult
}
