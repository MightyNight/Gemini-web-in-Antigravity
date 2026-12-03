import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE,
} from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import {
  PLUGIN_ROOT,
  VALID_PROFILES,
  checkExecuteUrlPermission,
  readEcoState,
  readSessionCache,
  resolveDataDir,
  writeEcoState,
} from './state.mjs';

const VERSION = '1.1.0';
const APP_URI = 'ui://gemini-web-eco/panel.html';

function getPanelHtmlPath() {
  const override = process.env.GEMINI_WEB_ECO_HTML;
  if (override && override.trim()) {
    return path.resolve(override.trim());
  }
  return path.join(PLUGIN_ROOT, 'app', 'dist', 'panel.html');
}

function getActiveSessionsCount(dataDir) {
  const cache = readSessionCache(dataDir);
  return Object.values(cache).filter(
    (entry) => typeof entry?.signature === 'string' && entry.signature.startsWith('ON:')
  ).length;
}

const server = new McpServer({
  name: 'Gemini-web-in-Antigravity',
  version: VERSION,
});

registerAppResource(
  server,
  'Gemini Web Eco Switch Panel',
  APP_URI,
  { mimeType: RESOURCE_MIME_TYPE },
  async () => {
    const htmlPath = getPanelHtmlPath();
    const html = fs.readFileSync(htmlPath, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: html,
          _meta: {
            ui: {
              prefersBorder: false,
            },
          },
        },
      ],
    };
  }
);

registerAppTool(
  server,
  'open_eco_panel',
  {
    title: 'Gemini Web 节约模式',
    description:
      '打开 Gemini-web-in-Antigravity 侧边栏开关面板，一键开启/关闭全局节约模式并配置 Web 优先路由策略。',
    inputSchema: {},
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Gemini Web 节约模式' },
          { type: 'global', title: 'Gemini Web 节约模式' },
        ],
      },
    },
  },
  async () => {
    const dataDir = resolveDataDir();
    const state = readEcoState(dataDir);
    const activeSessionsCount = getActiveSessionsCount(dataDir);
    const permissionCheck = checkExecuteUrlPermission();
    const permLabel =
      permissionCheck.status === 'allowed'
        ? '已配置'
        : permissionCheck.status === 'missing'
          ? '未检测到'
          : permissionCheck.status === 'denied'
            ? '已拒绝'
            : '未知';

    return {
      content: [
        {
          type: 'text',
          text: `Gemini Web 节约模式当前为：${state.ecoMode ? '已开启' : '已关闭'}（策略: ${state.routingProfile}，自动落盘阈值: ${state.archiveThresholdChars} 字，Execute URLs 放行: ${permLabel}）。`,
        },
      ],
      structuredContent: {
        state,
        version: VERSION,
        activeSessionsCount,
        permissionCheck,
      },
    };
  }
);

registerAppTool(
  server,
  'get_eco_state',
  {
    title: '获取节约模式状态',
    description: '读取全局节约模式开关与路由策略配置（仅面板内部调用）。',
    inputSchema: {},
    _meta: { ui: { visibility: ['app'] } },
  },
  async () => {
    const dataDir = resolveDataDir();
    const state = readEcoState(dataDir);
    const activeSessionsCount = getActiveSessionsCount(dataDir);
    const permissionCheck = checkExecuteUrlPermission();

    return {
      content: [{ type: 'text', text: JSON.stringify(state) }],
      structuredContent: {
        state,
        version: VERSION,
        activeSessionsCount,
        permissionCheck,
      },
    };
  }
);

registerAppTool(
  server,
  'set_eco_state',
  {
    title: '更新节约模式配置',
    description: '保存全局节约模式开关、路由策略、Deep Research 自动确认与长文落盘阈值（仅面板内部调用）。',
    inputSchema: {
      ecoMode: z.boolean().optional(),
      routingProfile: z.enum(VALID_PROFILES).optional(),
      autoStartDeepResearch: z.boolean().optional(),
      archiveThresholdChars: z.number().int().min(500).max(20000).optional(),
      setupNoticeDismissed: z.boolean().optional(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({
    ecoMode,
    routingProfile,
    autoStartDeepResearch,
    archiveThresholdChars,
    setupNoticeDismissed,
  }) => {
    const dataDir = resolveDataDir();
    const patch = {};
    if (typeof ecoMode === 'boolean') patch.ecoMode = ecoMode;
    if (typeof routingProfile === 'string') patch.routingProfile = routingProfile;
    if (typeof autoStartDeepResearch === 'boolean') patch.autoStartDeepResearch = autoStartDeepResearch;
    if (typeof archiveThresholdChars === 'number') patch.archiveThresholdChars = archiveThresholdChars;
    if (typeof setupNoticeDismissed === 'boolean') patch.setupNoticeDismissed = setupNoticeDismissed;

    const state = writeEcoState(patch, dataDir);
    const activeSessionsCount = getActiveSessionsCount(dataDir);
    const permissionCheck = checkExecuteUrlPermission();

    const statusText = state.ecoMode
      ? `已开启全局节约模式（${state.routingProfile}），所有对话下一轮自动生效。`
      : '已关闭全局节约模式，所有对话恢复默认本地回复。';

    return {
      content: [{ type: 'text', text: JSON.stringify(state) }],
      structuredContent: {
        state,
        version: VERSION,
        activeSessionsCount,
        permissionCheck,
        message: statusText,
      },
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
