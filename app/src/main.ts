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
  setupNoticeDismissed?: boolean;
  updatedAt: string | null;
}

interface PermissionCheck {
  status: 'allowed' | 'missing' | 'denied' | 'unknown';
  matchedRule: string | null;
}

interface PanelPayload {
  state?: EcoState;
  version?: string;
  activeSessionsCount?: number;
  permissionCheck?: PermissionCheck;
  message?: string;
}

const app = new App({ name: 'Gemini-web-in-Antigravity', version: '1.1.0' }, {});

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

function renderPermission(perm: PermissionCheck | undefined, dismissed: boolean) {
  const permBadge = $('perm-badge');
  const alertCard = $('setup-alert-card');
  const alertTitle = $('setup-alert-title');
  const alertBody = $('setup-alert-body');
  const dismissBtn = $('btn-dismiss-notice');
  const restoreBtn = $('btn-restore-notice');

  const status = perm?.status || 'unknown';

  if (status === 'allowed') {
    permBadge.textContent = 'Execute URL 已放行';
    permBadge.className = 'badge on';
    alertCard.style.display = 'none';
    restoreBtn.style.display = 'none';
    return;
  }

  if (status === 'denied') {
    permBadge.textContent = 'gemini.google.com 已被拒绝';
    permBadge.className = 'badge danger';
    alertCard.className = 'alert-card danger';
    alertTitle.textContent = '⛔ 检测到 gemini.google.com 在拒绝列表中';
    alertBody.innerHTML =
      '请打开 <code>Settings → Browser → Browser Actuation Rules → Execute URLs</code>，移除对 <code>https://gemini.google.com</code> 的拒绝规则并设为 <code>Allow</code>。';
    dismissBtn.style.display = 'none';
    restoreBtn.style.display = 'none';
    alertCard.style.display = 'block';
    return;
  }

  if (status === 'missing') {
    permBadge.textContent = '未放行 gemini.google.com';
    permBadge.className = 'badge warn';
    alertTitle.textContent = '⚠️ 尚未检测到 Gemini Web 放行规则';
    alertBody.innerHTML =
      '请打开 <code>Settings → Browser → Browser Actuation Rules → Execute URLs</code>，添加 <code>https://gemini.google.com</code> 为 <code>Allow</code>，否则 <code>/browser</code> 访问会被拦截。';
  } else {
    permBadge.textContent = '需手动核对白名单';
    permBadge.className = 'badge off';
    alertTitle.textContent = 'ℹ️ 请确认已放行 Gemini Web 域名';
    alertBody.innerHTML =
      '未能读取客户端权限配置。首次使用请确认 <code>Settings → Browser → Browser Actuation Rules → Execute URLs</code> 中已添加 <code>https://gemini.google.com</code> 为 <code>Allow</code>。';
  }

  alertCard.className = 'alert-card';
  dismissBtn.style.display = 'inline-block';
  alertCard.style.display = dismissed ? 'none' : 'block';
  restoreBtn.style.display = dismissed ? 'inline-block' : 'none';
}

function renderPayload(payload?: PanelPayload) {
  if (!payload?.state) return;
  const { state, version, activeSessionsCount, permissionCheck, message } = payload;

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
  $('version-meta').textContent = `v${version || '1.1.0'} · Hook + 官方 /browser${sessionsLabel}`;

  renderPermission(permissionCheck, Boolean(state.setupNoticeDismissed));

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

async function refreshState() {
  if (isSaving) return;
  setControlsDisabled(true);
  setStatus('正在自查配置...');
  try {
    const res = await app.callServerTool({
      name: 'get_eco_state',
      arguments: {},
    });
    if (res.isError) {
      setStatus('自查失败，请重试', true);
    } else {
      const payload = res.structuredContent as PanelPayload;
      renderPayload(payload);
      const st = payload?.permissionCheck?.status;
      if (st === 'allowed') {
        setStatus('自查通过：Execute URLs 已放行 https://gemini.google.com');
      } else if (st === 'missing') {
        setStatus('未检测到 Execute URLs 放行规则，请按上方提示添加');
      } else if (st === 'denied') {
        setStatus('检测到拒绝规则，请检查 Browser Actuation Rules', true);
      }
    }
  } catch (err) {
    setStatus(`自查异常: ${err instanceof Error ? err.message : String(err)}`, true);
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

  $('btn-recheck-perm').addEventListener('click', () => {
    void refreshState();
  });

  $('btn-recheck-footer').addEventListener('click', () => {
    void refreshState();
  });

  $('btn-dismiss-notice').addEventListener('click', () => {
    void savePatch({ setupNoticeDismissed: true });
  });

  $('btn-restore-notice').addEventListener('click', () => {
    void savePatch({ setupNoticeDismissed: false });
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
