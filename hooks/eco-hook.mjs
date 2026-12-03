import fs from 'node:fs';
import {
  buildEcoDirective,
  readEcoState,
  readSessionCache,
  resolveDataDir,
  writeSessionCache,
} from '../server/state.mjs';

function readStdinSync() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function getSignature(state) {
  if (!state.ecoMode) return 'OFF';
  return `ON:${state.routingProfile}:${state.autoStartDeepResearch}:${state.archiveThresholdChars}`;
}

function main() {
  const rawInput = readStdinSync();
  let payload = {};
  if (rawInput && rawInput.trim()) {
    try {
      payload = JSON.parse(rawInput);
    } catch {
      process.stdout.write('{}');
      return;
    }
  }

  const conversationId =
    typeof payload.conversationId === 'string' && payload.conversationId.trim()
      ? payload.conversationId.trim()
      : 'default';

  const dataDir = resolveDataDir();
  const state = readEcoState(dataDir);
  const cache = readSessionCache(dataDir);
  const prev = cache[conversationId];
  const sig = getSignature(state);

  if (!state.ecoMode) {
    if (prev && typeof prev.signature === 'string' && prev.signature.startsWith('ON:')) {
      cache[conversationId] = { signature: 'OFF', updatedAt: new Date().toISOString() };
      writeSessionCache(cache, dataDir);
      process.stdout.write(
        JSON.stringify({
          injectSteps: [
            {
              systemMessage: {
                systemMessage:
                  '[Gemini-web-in-Antigravity] 全局节约模式已在侧边栏关闭。本对话后续轮次恢复默认主模型本地回复。',
              },
            },
          ],
        })
      );
      return;
    }
    process.stdout.write('{}');
    return;
  }

  if (prev && prev.signature === sig) {
    process.stdout.write('{}');
    return;
  }

  cache[conversationId] = { signature: sig, updatedAt: new Date().toISOString() };
  writeSessionCache(cache, dataDir);

  process.stdout.write(
    JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: buildEcoDirective(state),
          },
        },
      ],
    })
  );
}

try {
  main();
} catch {
  // Fail-open: never block the user's conversation loop
  process.stdout.write('{}');
}
