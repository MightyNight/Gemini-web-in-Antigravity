import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PLUGIN_ROOT = path.resolve(__dirname, '..');

export const VALID_PROFILES = ['balanced', 'aggressive', 'research-only'];

export const DEFAULT_STATE = Object.freeze({
  ecoMode: false,
  routingProfile: 'balanced',
  autoStartDeepResearch: true,
  archiveThresholdChars: 2000,
  setupNoticeDismissed: false,
  updatedAt: null,
});

const MAX_SESSION_ENTRIES = 200;

export function resolveDataDir(overrideDir) {
  if (overrideDir && typeof overrideDir === 'string' && overrideDir.trim()) {
    const target = path.resolve(overrideDir.trim());
    fs.mkdirSync(target, { recursive: true });
    return target;
  }

  const envDir = process.env.GEMINI_WEB_ECO_DATA_DIR;
  if (envDir && envDir.trim()) {
    const target = path.resolve(envDir.trim());
    fs.mkdirSync(target, { recursive: true });
    return target;
  }

  const localDataDir = path.join(PLUGIN_ROOT, '.data');
  try {
    fs.mkdirSync(localDataDir, { recursive: true });
    fs.accessSync(localDataDir, fs.constants.W_OK);
    return localDataDir;
  } catch {
    const fallbackDir =
      process.env.PLUGIN_DATA ||
      path.join(os.homedir(), '.gemini', 'config', 'plugin-data', 'Gemini-web-in-Antigravity');
    fs.mkdirSync(fallbackDir, { recursive: true });
    return fallbackDir;
  }
}

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const payload = JSON.stringify(data, null, 2) + '\n';
  const tmpFile = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;

  try {
    fs.writeFileSync(tmpFile, payload, 'utf8');
    try {
      fs.renameSync(tmpFile, filePath);
    } catch {
      // Windows fallback if destination is briefly locked by another reader
      fs.copyFileSync(tmpFile, filePath);
      fs.rmSync(tmpFile, { force: true });
    }
  } catch (err) {
    try {
      fs.rmSync(tmpFile, { force: true });
    } catch {}
    throw err;
  }
}

export function sanitizeState(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const ecoMode = typeof input.ecoMode === 'boolean' ? input.ecoMode : DEFAULT_STATE.ecoMode;
  const routingProfile = VALID_PROFILES.includes(input.routingProfile)
    ? input.routingProfile
    : DEFAULT_STATE.routingProfile;
  const autoStartDeepResearch =
    typeof input.autoStartDeepResearch === 'boolean'
      ? input.autoStartDeepResearch
      : DEFAULT_STATE.autoStartDeepResearch;
  const setupNoticeDismissed =
    typeof input.setupNoticeDismissed === 'boolean'
      ? input.setupNoticeDismissed
      : DEFAULT_STATE.setupNoticeDismissed;

  let archiveThresholdChars = Number.isFinite(Number(input.archiveThresholdChars))
    ? Math.round(Number(input.archiveThresholdChars))
    : DEFAULT_STATE.archiveThresholdChars;
  archiveThresholdChars = Math.min(20000, Math.max(500, archiveThresholdChars));

  const updatedAt = typeof input.updatedAt === 'string' ? input.updatedAt : null;

  return {
    ecoMode,
    routingProfile,
    autoStartDeepResearch,
    archiveThresholdChars,
    setupNoticeDismissed,
    updatedAt,
  };
}

export function readEcoState(dataDir) {
  const dir = resolveDataDir(dataDir);
  const stateFile = path.join(dir, 'eco-state.json');
  try {
    if (fs.existsSync(stateFile)) {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      return sanitizeState(parsed);
    }
  } catch {
    // Fail-safe to default state on corrupted JSON
  }
  return { ...DEFAULT_STATE };
}

export function writeEcoState(partial, dataDir) {
  const dir = resolveDataDir(dataDir);
  const stateFile = path.join(dir, 'eco-state.json');
  const current = readEcoState(dir);
  const patch = partial && typeof partial === 'object' ? partial : {};

  if ('routingProfile' in patch && !VALID_PROFILES.includes(patch.routingProfile)) {
    throw new Error(`Invalid routingProfile: ${String(patch.routingProfile)}`);
  }
  if ('archiveThresholdChars' in patch) {
    const n = Number(patch.archiveThresholdChars);
    if (!Number.isFinite(n) || n < 500 || n > 20000) {
      throw new Error(`archiveThresholdChars must be between 500 and 20000`);
    }
  }

  const next = sanitizeState({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
  atomicWriteJson(stateFile, next);
  return next;
}

export function readSessionCache(dataDir) {
  const dir = resolveDataDir(dataDir);
  const cacheFile = path.join(dir, 'session-cache.json');
  try {
    if (fs.existsSync(cacheFile)) {
      const parsed = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Fail-safe to empty cache
  }
  return {};
}

export function writeSessionCache(cache, dataDir) {
  const dir = resolveDataDir(dataDir);
  const cacheFile = path.join(dir, 'session-cache.json');
  const entries = Object.entries(cache || {});
  let pruned = cache || {};

  if (entries.length > MAX_SESSION_ENTRIES) {
    entries.sort((a, b) => {
      const ta = Date.parse(a[1]?.updatedAt || 0) || 0;
      const tb = Date.parse(b[1]?.updatedAt || 0) || 0;
      return tb - ta;
    });
    pruned = Object.fromEntries(entries.slice(0, MAX_SESSION_ENTRIES));
  }

  atomicWriteJson(cacheFile, pruned);
  return pruned;
}

export function buildEcoDirective(state) {
  const s = sanitizeState(state);
  const profileLine =
    s.routingProfile === 'aggressive'
      ? '策略=aggressive（深度省额）：除必须读写本地文件、编辑代码、运行终端/Git 或处理未脱敏凭据外，其余问答与分析一律优先发往 Gemini Web。'
      : s.routingProfile === 'research-only'
        ? '策略=research-only（仅调研分流）：仅 Deep Research、多源技术对比与长文档（>2000字）解析发往 Gemini Web，常规短对话留本地直出。'
        : '策略=balanced（平衡优先）：常规问答、方案对比、文案/翻译与 Deep Research 默认优先发往 Gemini Web；若涉及本地文件/代码/终端/Git/密钥，或判断走 Web 的延迟/质量明显不如本地直接回复（如极短确认、简单句法问答），则留本地直答。';

  const drLine = s.autoStartDeepResearch
    ? 'Deep Research 计划符合题意时自动点击 Start research 减少打断。'
    : 'Deep Research 生成研究计划后先暂停请用户确认。';

  return (
    `[Gemini-web-in-Antigravity] 全局「节约模式」已开启。${profileLine}` +
    ` 请激活并遵循 skill \`gemini-web-offload\`，使用官方 \`browser\` 子代理（\`Model="flash"\`，同会话通过 \`send_message\` 复用同一个已登录标签页）协同完成，严禁自动化登录或绕过白名单。` +
    ` ${drLine} 超过 ${s.archiveThresholdChars} 字或 Deep Research 结果请无损落盘并用 digest-report.mjs 回灌摘要。`
  );
}

function matchesGeminiExecuteRule(entry) {
  if (typeof entry !== 'string') return false;
  const m = entry.trim().match(/^execute_url\((.+)\)$/i);
  if (!m) return false;
  const inner = m[1].trim().toLowerCase();
  if (
    inner === '*' ||
    inner === 'https://*' ||
    inner === 'https://*.google.com' ||
    inner === 'https://*.google.com/*' ||
    inner === 'gemini.google.com' ||
    inner === 'gemini.google.com/*'
  ) {
    return true;
  }
  return inner.replace(/\/?\*?$/, '') === 'https://gemini.google.com';
}

export function checkExecuteUrlPermission(configPathOverride) {
  const configPath =
    (typeof configPathOverride === 'string' && configPathOverride.trim()) ||
    (process.env.GEMINI_WEB_ECO_CONFIG_PATH && process.env.GEMINI_WEB_ECO_CONFIG_PATH.trim()) ||
    path.join(os.homedir(), '.gemini', 'config', 'config.json');

  try {
    if (!fs.existsSync(configPath)) {
      return { status: 'unknown', matchedRule: null };
    }
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || !parsed.userSettings || typeof parsed.userSettings !== 'object') {
      return { status: 'unknown', matchedRule: null };
    }

    const grants = parsed.userSettings.globalPermissionGrants;
    if (!grants || typeof grants !== 'object') {
      return { status: 'missing', matchedRule: null };
    }

    const denyList = Array.isArray(grants.deny) ? grants.deny : [];
    const deniedMatch = denyList.find((entry) => matchesGeminiExecuteRule(entry));
    if (deniedMatch) {
      return { status: 'denied', matchedRule: deniedMatch };
    }

    const allowList = Array.isArray(grants.allow) ? grants.allow : [];
    const allowedMatch = allowList.find((entry) => matchesGeminiExecuteRule(entry));
    if (allowedMatch) {
      return { status: 'allowed', matchedRule: allowedMatch };
    }

    return { status: 'missing', matchedRule: null };
  } catch {
    return { status: 'unknown', matchedRule: null };
  }
}
