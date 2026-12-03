import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

function parseVersionArg() {
  const idx = process.argv.indexOf('--version');
  const raw = idx !== -1 ? process.argv[idx + 1] : '';
  const clean = (raw || pkg.version || '1.0.0').replace(/^v/i, '');
  return clean;
}

const version = parseVersionArg();
const zipName = `Gemini-web-in-Antigravity-v${version}.zip`;

const distDir = path.join(rootDir, 'dist');
fs.mkdirSync(distDir, { recursive: true });
const outZip = path.join(distDir, zipName);
if (fs.existsSync(outZip)) fs.unlinkSync(outZip);

const includeItems = [
  'plugin.json',
  'mcp_config.json',
  'hooks.json',
  'package.json',
  'package-lock.json',
  'LICENSE',
  'SECURITY.md',
  'README.md',
  'README.en.md',
  'CHANGELOG.md',
  'install.ps1',
  'install.sh',
  'install.bat',
  'assets',
  'app',
  'hooks',
  'scripts',
  'server',
  'skills',
];

const stageDir = path.join(os.tmpdir(), `gemini-web-agy-release-${process.pid}-${Date.now()}`);
const stageRoot = path.join(stageDir, 'Gemini-web-in-Antigravity');
fs.mkdirSync(stageRoot, { recursive: true });

try {
  for (const item of includeItems) {
    const src = path.join(rootDir, item);
    if (!fs.existsSync(src)) continue;
    const dst = path.join(stageRoot, item);
    fs.cpSync(src, dst, { recursive: true });
  }

  if (process.platform === 'win32') {
    const psScript = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory('${stageRoot.replace(/'/g, "''")}', '${outZip.replace(/'/g, "''")}', [System.IO.Compression.CompressionLevel]::Optimal, $true, [System.Text.Encoding]::UTF8)
`;
    const psFile = path.join(stageDir, 'zip.ps1');
    fs.writeFileSync(psFile, psScript, 'utf8');
    execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psFile], { stdio: 'inherit' });
  } else {
    execFileSync('zip', ['-r', '-q', outZip, 'Gemini-web-in-Antigravity'], { cwd: stageDir, stdio: 'inherit' });
  }

  const zipBytes = fs.readFileSync(outZip);
  const sha256 = crypto.createHash('sha256').update(zipBytes).digest('hex');
  fs.writeFileSync(path.join(distDir, 'SHA256SUMS.txt'), `${sha256}  ${zipName}\n`, 'utf8');

  const sizeKB = (zipBytes.length / 1024).toFixed(1);
  console.log(`Release archive created -> ${outZip} (${sizeKB} KB)`);
  console.log(`SHA256 -> ${sha256}`);
} finally {
  fs.rmSync(stageDir, { recursive: true, force: true });
}
