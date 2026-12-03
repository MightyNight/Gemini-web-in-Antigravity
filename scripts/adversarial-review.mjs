import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const results = [];
function record(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      results.push({ name, ok: true });
      console.log(`  [PASS] ${name}`);
    })
    .catch((err) => {
      results.push({ name, ok: false, error: err?.stack || String(err) });
      console.error(`  [FAIL] ${name}: ${err?.message || err}`);
    });
}

function runHookViaShell(command, stdinText, dataDir) {
  const isWin = process.platform === 'win32';
  const shell = isWin ? 'cmd.exe' : 'sh';
  const shellArgs = isWin ? ['/c', command] : ['-c', command];
  return spawnSync(shell, shellArgs, {
    cwd: rootDir,
    input: stdinText,
    encoding: 'utf8',
    env: { ...process.env, GEMINI_WEB_ECO_DATA_DIR: dataDir },
    timeout: 8000,
  });
}

console.log('========================================================');
console.log('  Gemini-web-in-Antigravity Adversarial Review Suite');
console.log('========================================================');

const tempBase = fs.mkdtempSync(path.join(os.tmpdir(), 'gemini-web-eco-review-'));
const tempDataDir = path.join(tempBase, 'data');
const tempScratch = path.join(tempBase, 'scratch');
fs.mkdirSync(tempDataDir, { recursive: true });
fs.mkdirSync(tempScratch, { recursive: true });

try {
  // 1. Manifest & cross-file alignment
  await record('1. Manifest, version alignment, hooks.json & logo check', async () => {
    const pluginJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'plugin.json'), 'utf8'));
    const pkgJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    const mcpJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'mcp_config.json'), 'utf8'));
    const hooksJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'hooks.json'), 'utf8'));
    const changelog = fs.readFileSync(path.join(rootDir, 'CHANGELOG.md'), 'utf8');

    const allowedKeys = new Set([
      'name',
      'description',
      'logo',
      'suggestedPrompts',
      'displayName',
      'version',
      'author',
      'homepage',
      'repository',
      'disabled',
    ]);
    for (const k of Object.keys(pluginJson)) {
      assert.ok(allowedKeys.has(k), `Disallowed top-level key in plugin.json: ${k}`);
    }
    assert.equal(pluginJson.version, pkgJson.version, 'plugin.json vs package.json version mismatch');
    assert.ok(changelog.includes(`## v${pluginJson.version}`), 'CHANGELOG.md missing current version heading');
    assert.ok(fs.existsSync(path.join(rootDir, pluginJson.logo)), 'logo file missing');
    assert.ok(mcpJson.mcpServers?.['gemini-web-eco'], 'mcp_config.json missing gemini-web-eco');
    assert.ok(Array.isArray(hooksJson['gemini-web-eco-router']?.PreInvocation), 'hooks.json PreInvocation must be flat array');
  });

  // 2. Live MCP stdio JSON-RPC test (visibility, entrypoints, resource, invalid input)
  await record('2. Live MCP stdio JSON-RPC, visibility, UI resource & input validation', async () => {
    const transport = new StdioClientTransport({
      command: 'node',
      args: [path.join(rootDir, 'server', 'index.mjs')],
      env: { ...process.env, GEMINI_WEB_ECO_DATA_DIR: tempDataDir },
    });
    const client = new Client({ name: 'adversarial-reviewer', version: '1.0.0' }, {});
    await client.connect(transport);

    try {
      const toolsList = await client.listTools();
      const byName = Object.fromEntries(toolsList.tools.map((t) => [t.name, t]));
      assert.ok(byName.open_eco_panel, 'open_eco_panel missing');
      assert.ok(byName.get_eco_state, 'get_eco_state missing');
      assert.ok(byName.set_eco_state, 'set_eco_state missing');

      // Visibility check: open_eco_panel visible to model; state tools app-only
      assert.deepEqual(byName.get_eco_state._meta?.ui?.visibility, ['app']);
      assert.deepEqual(byName.set_eco_state._meta?.ui?.visibility, ['app']);
      assert.equal(byName.open_eco_panel._meta?.ui?.resourceUri, 'ui://gemini-web-eco/panel.html');

      const entrypoints = byName.open_eco_panel._meta?.['com.google.antigravity/ui']?.entrypoints || [];
      const types = new Set(entrypoints.map((e) => e.type));
      assert.ok(types.has('aux_pane'), 'Missing aux_pane entrypoint');
      assert.ok(types.has('global'), 'Missing global entrypoint');

      // Read UI resource
      const resRead = await client.readResource({ uri: 'ui://gemini-web-eco/panel.html' });
      assert.equal(resRead.contents.length, 1);
      assert.equal(resRead.contents[0].mimeType, 'text/html;profile=mcp-app');
      const html = resRead.contents[0].text;
      assert.ok(html.length > 5000 && Buffer.byteLength(html, 'utf8') < 1024 * 1024, 'panel.html size out of expected bounds');
      assert.equal((html.match(/<(?:script|link)\b[^>]+(?:src|href)=["']https?:\/\//gi) || []).length, 0, 'External CDN URLs forbidden');

      // Happy path call
      const setRes = await client.callTool({
        name: 'set_eco_state',
        arguments: { ecoMode: true, routingProfile: 'balanced', archiveThresholdChars: 2500 },
      });
      assert.ok(!setRes.isError, 'set_eco_state valid call failed');
      assert.equal(setRes.structuredContent.state.ecoMode, true);
      assert.equal(setRes.structuredContent.state.archiveThresholdChars, 2500);

      // Invalid input rejection
      const badProfile = await client.callTool({
        name: 'set_eco_state',
        arguments: { routingProfile: 'invalid_mode' },
      });
      assert.ok(badProfile.isError, 'Invalid routingProfile should be rejected');

      const badThreshold = await client.callTool({
        name: 'set_eco_state',
        arguments: { archiveThresholdChars: 999999 },
      });
      assert.ok(badThreshold.isError, 'Out-of-bounds archiveThresholdChars should be rejected');

      // Reset back to false before hook tests
      await client.callTool({ name: 'set_eco_state', arguments: { ecoMode: false } });
    } finally {
      await client.close();
    }
  });

  // 3. Live Hook contract & fault-injection via real shell
  await record('3. Live PreInvocation Hook contract, caching & fault-injection', async () => {
    const hooksJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'hooks.json'), 'utf8'));
    const hookCmd = hooksJson['gemini-web-eco-router'].PreInvocation[0].command;
    const convId = 'conv-adversarial-001';

    // OFF state -> {}
    let out = runHookViaShell(hookCmd, JSON.stringify({ conversationId: convId }), tempDataDir);
    assert.equal(out.status, 0);
    assert.deepEqual(JSON.parse(out.stdout), {});

    // Turn ON -> inject
    const { writeEcoState } = await import('../server/state.mjs');
    writeEcoState({ ecoMode: true, routingProfile: 'balanced' }, tempDataDir);
    out = runHookViaShell(hookCmd, JSON.stringify({ conversationId: convId }), tempDataDir);
    assert.equal(out.status, 0);
    let parsed = JSON.parse(out.stdout);
    assert.equal(parsed.injectSteps?.length, 1);
    assert.ok(parsed.injectSteps[0].systemMessage.systemMessage.includes('gemini-web-offload'));

    // Same conversation turn 2 -> {} (0 repeated tokens)
    out = runHookViaShell(hookCmd, JSON.stringify({ conversationId: convId }), tempDataDir);
    assert.equal(out.status, 0);
    assert.deepEqual(JSON.parse(out.stdout), {});

    // Profile change -> injects updated directive once
    writeEcoState({ routingProfile: 'aggressive' }, tempDataDir);
    out = runHookViaShell(hookCmd, JSON.stringify({ conversationId: convId }), tempDataDir);
    assert.equal(out.status, 0);
    parsed = JSON.parse(out.stdout);
    assert.ok(parsed.injectSteps[0].systemMessage.systemMessage.includes('aggressive'));

    // Toggle OFF mid-session -> injects OFF notice once, then {}
    writeEcoState({ ecoMode: false }, tempDataDir);
    out = runHookViaShell(hookCmd, JSON.stringify({ conversationId: convId }), tempDataDir);
    assert.equal(out.status, 0);
    parsed = JSON.parse(out.stdout);
    assert.ok(parsed.injectSteps[0].systemMessage.systemMessage.includes('关闭'));

    out = runHookViaShell(hookCmd, JSON.stringify({ conversationId: convId }), tempDataDir);
    assert.equal(out.status, 0);
    assert.deepEqual(JSON.parse(out.stdout), {});

    // Fault injection: malformed stdin, empty stdin, corrupted eco-state.json -> fail-open {}
    fs.writeFileSync(path.join(tempDataDir, 'eco-state.json'), '{broken json!!!', 'utf8');
    for (const badInput of ['', '{malformed', 'null']) {
      out = runHookViaShell(hookCmd, badInput, tempDataDir);
      assert.equal(out.status, 0, `Hook must exit 0 on bad input: ${badInput}`);
      assert.deepEqual(JSON.parse(out.stdout), {}, 'Hook must fail-open with {}');
    }
  });

  // 4. Concurrent stress test
  await record('4. Concurrent state writes & hook reads stress test', async () => {
    const { writeEcoState, readEcoState } = await import('../server/state.mjs');
    const tasks = [];
    for (let i = 0; i < 20; i += 1) {
      tasks.push(
        Promise.resolve().then(() => {
          writeEcoState({ ecoMode: i % 2 === 0, routingProfile: i % 3 === 0 ? 'aggressive' : 'balanced' }, tempDataDir);
          const s = readEcoState(tempDataDir);
          assert.equal(typeof s.ecoMode, 'boolean');
        })
      );
    }
    await Promise.all(tasks);
  });

  // 5. Skill scripts verification (prepare-input.mjs & digest-report.mjs)
  await record('5. Skill scripts (prepare-input.mjs & digest-report.mjs)', async () => {
    const prepScript = path.join(rootDir, 'skills', 'gemini-web-offload', 'scripts', 'prepare-input.mjs');
    const digestScript = path.join(rootDir, 'skills', 'gemini-web-offload', 'scripts', 'digest-report.mjs');

    const secretFile = path.join(tempScratch, 'sec.txt');
    const redactedFile = path.join(tempScratch, 'sec-clean.txt');
    fs.writeFileSync(
      secretFile,
      'API_KEY=demo_secret_1234567890\nGOOGLE=AIzaSyDummyKeyValueForTestingOnly1234567\n',
      'utf8'
    );

    const blocked = spawnSync('node', [prepScript, secretFile], { encoding: 'utf8' });
    assert.equal(blocked.status, 2, 'prepare-input.mjs must exit 2 on secrets');
    assert.ok(!blocked.stderr.includes('demo_secret_1234567890'), 'Raw secret must never be echoed');

    const redacted = spawnSync('node', [prepScript, secretFile, '--redact', redactedFile], { encoding: 'utf8' });
    assert.equal(redacted.status, 0);
    const cleanText = fs.readFileSync(redactedFile, 'utf8');
    assert.ok(!cleanText.includes('demo_secret_1234567890') && !cleanText.includes('AIzaSyDummyKeyValueForTestingOnly1234567'));

    const reportFile = path.join(tempScratch, 'report.md');
    fs.writeFileSync(
      reportFile,
      '---\ndate: 2026-12-04\n---\n\n# 报告\n\n## 执行摘要\n这是一个完整的测试报告摘要内容，用于校验行号与链接提取。\n\n## 参考\nhttps://example.com/a\n',
      'utf8'
    );
    const dig = execFileSync('node', [digestScript, reportFile], { encoding: 'utf8' });
    const digJson = JSON.parse(dig);
    assert.equal(digJson.status, 'verified');
    assert.equal(digJson.stats.uniqueCitationsCount, 1);
  });

  // 6. Line endings & encoding check
  await record('6. Line endings (LF/CRLF) & UTF-8 BOM check', async () => {
    const ps1 = fs.readFileSync(path.join(rootDir, 'install.ps1'));
    assert.ok(ps1[0] === 0xef && ps1[1] === 0xbb && ps1[2] === 0xbf, 'install.ps1 must have UTF-8 BOM');

    const bat = fs.readFileSync(path.join(rootDir, 'install.bat'), 'utf8');
    assert.ok(bat.includes('\r\n'), 'install.bat must use CRLF');
    assert.ok(bat.includes('chcp 65001 >nul'), 'install.bat must set chcp 65001');

    const lfFiles = [
      'install.sh',
      'plugin.json',
      'package.json',
      'hooks.json',
      'mcp_config.json',
      'README.md',
      'README.en.md',
      'CHANGELOG.md',
      '.github/workflows/release.yml',
      'server/index.mjs',
      'server/state.mjs',
      'hooks/eco-hook.mjs',
    ];
    for (const rel of lfFiles) {
      const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      assert.ok(!content.includes('\r\n'), `${rel} must use LF, not CRLF`);
    }
  });

  // 7. Read-only Execute URLs permission self-check & zero-leakage test
  await record('7. Execute URLs read-only self-check, dismiss flag & zero-leakage', async () => {
    const { checkExecuteUrlPermission } = await import('../server/state.mjs');
    const cfgAllowed = path.join(tempScratch, 'cfg-allowed.json');
    const cfgMissing = path.join(tempScratch, 'cfg-missing.json');
    const cfgDenied = path.join(tempScratch, 'cfg-denied.json');
    const cfgCorrupt = path.join(tempScratch, 'cfg-corrupt.json');

    const secretCmd = 'command(echo super_private_token_should_never_leak)';

    fs.writeFileSync(
      cfgAllowed,
      JSON.stringify({
        userSettings: {
          globalPermissionGrants: {
            allow: [secretCmd, 'execute_url(https://gemini.google.com)'],
          },
        },
      }),
      'utf8'
    );
    fs.writeFileSync(
      cfgMissing,
      JSON.stringify({
        userSettings: {
          globalPermissionGrants: {
            allow: [secretCmd],
          },
        },
      }),
      'utf8'
    );
    fs.writeFileSync(
      cfgDenied,
      JSON.stringify({
        userSettings: {
          globalPermissionGrants: {
            allow: ['execute_url(https://gemini.google.com)'],
            deny: ['execute_url(https://gemini.google.com)'],
          },
        },
      }),
      'utf8'
    );
    fs.writeFileSync(cfgCorrupt, '{corrupted json', 'utf8');

    const resAllowed = checkExecuteUrlPermission(cfgAllowed);
    assert.equal(resAllowed.status, 'allowed');
    assert.ok(!JSON.stringify(resAllowed).includes('super_private_token_should_never_leak'));

    const resMissing = checkExecuteUrlPermission(cfgMissing);
    assert.equal(resMissing.status, 'missing');
    assert.ok(!JSON.stringify(resMissing).includes('super_private_token_should_never_leak'));

    const resDenied = checkExecuteUrlPermission(cfgDenied);
    assert.equal(resDenied.status, 'denied');

    assert.equal(checkExecuteUrlPermission(cfgCorrupt).status, 'unknown');
    assert.equal(checkExecuteUrlPermission(path.join(tempScratch, 'does-not-exist.json')).status, 'unknown');

    // Verify MCP server exposes permissionCheck & setupNoticeDismissed at v1.1.0 without leaking unrelated grants
    const transport = new StdioClientTransport({
      command: 'node',
      args: [path.join(rootDir, 'server', 'index.mjs')],
      env: {
        ...process.env,
        GEMINI_WEB_ECO_DATA_DIR: tempDataDir,
        GEMINI_WEB_ECO_CONFIG_PATH: cfgMissing,
      },
    });
    const client = new Client({ name: 'perm-reviewer', version: '1.1.0' }, {});
    await client.connect(transport);
    try {
      const openRes = await client.callTool({ name: 'open_eco_panel', arguments: {} });
      assert.equal(openRes.structuredContent.version, '1.1.0');
      assert.equal(openRes.structuredContent.permissionCheck.status, 'missing');
      assert.ok(!JSON.stringify(openRes).includes('super_private_token_should_never_leak'));

      const dismissRes = await client.callTool({
        name: 'set_eco_state',
        arguments: { setupNoticeDismissed: true },
      });
      assert.equal(dismissRes.structuredContent.state.setupNoticeDismissed, true);
      assert.equal(dismissRes.structuredContent.permissionCheck.status, 'missing');
    } finally {
      await client.close();
    }
  });
} finally {
  fs.rmSync(tempBase, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok);
console.log('========================================================');
console.log(`Summary: ${results.length - failed.length}/${results.length} passed`);
if (failed.length > 0) {
  process.exit(1);
}
