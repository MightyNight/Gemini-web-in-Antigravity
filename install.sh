#!/usr/bin/env bash
set -euo pipefail

echo "========================================================"
echo "   Gemini-web-in-Antigravity 一键安装脚本 (macOS / Linux)"
echo "   Repo: https://github.com/MightyNight/Gemini-web-in-Antigravity"
echo "========================================================"

if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 未检测到 Node.js，请先安装 Node.js >= 18。"
  exit 1
fi

NODE_MAJOR=$(node -p "parseInt(process.versions.node.split('.')[0], 10)")
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "[错误] 需要 Node.js >= 18，当前版本为 $(node -v)"
  exit 1
fi
echo "[1/3] Node.js 检测通过: $(node -v)"

PLUGINS_ROOT="${HOME}/.gemini/config/plugins"
TARGET_DIR="${PLUGINS_ROOT}/Gemini-web-in-Antigravity"
mkdir -p "$PLUGINS_ROOT"

echo "[2/3] 正在拉取 Gemini-web-in-Antigravity 最新版本..."
if command -v git >/dev/null 2>&1; then
  if [ -d "${TARGET_DIR}/.git" ]; then
    git -C "$TARGET_DIR" pull --ff-only origin main
  else
    rm -rf "$TARGET_DIR"
    git clone --depth 1 https://github.com/MightyNight/Gemini-web-in-Antigravity.git "$TARGET_DIR"
  fi
else
  TMP_TAR="$(mktemp -t gemini-web-agy.XXXXXX.tar.gz)"
  TMP_DIR="$(mktemp -d -t gemini-web-agy-extract.XXXXXX)"
  curl -fsSL "https://github.com/MightyNight/Gemini-web-in-Antigravity/archive/refs/heads/main.tar.gz" -o "$TMP_TAR"
  tar -xzf "$TMP_TAR" -C "$TMP_DIR"
  rm -rf "$TARGET_DIR"
  mv "${TMP_DIR}"/Gemini-web-in-Antigravity-* "$TARGET_DIR"
  rm -rf "$TMP_TAR" "$TMP_DIR"
fi

echo "[3/3] 正在安装插件依赖..."
cd "$TARGET_DIR"
npm install --no-audit --no-fund
if [ ! -f "app/dist/panel.html" ]; then
  npm run build
fi

echo ""
echo "========================================================"
echo "  Gemini-web-in-Antigravity 安装完成！"
echo "  安装目录: ${TARGET_DIR}"
echo "  下一步:"
echo "  1. 在 Antigravity Settings -> Browser -> Browser Actuation Rules 添加 https://gemini.google.com 为 Allow。"
echo "  2. 在右侧辅助栏 + 号或左侧栏打开「Gemini Web 节约模式」开关即可。"
echo "========================================================"
