$ErrorActionPreference = "Stop"

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "   Gemini-web-in-Antigravity 一键安装脚本 (Windows)" -ForegroundColor Cyan
Write-Host "   Repo: https://github.com/MightyNight/Gemini-web-in-Antigravity" -ForegroundColor DarkGray
Write-Host "========================================================`n" -ForegroundColor Cyan

# 1. Check Node.js >= 18
try {
    $nodeVerRaw = (& node -v).Trim()
    $nodeMajor = [int]($nodeVerRaw.TrimStart('v').Split('.')[0])
    if ($nodeMajor -lt 18) {
        throw "需要 Node.js >= 18，当前版本为 $nodeVerRaw"
    }
    Write-Host "[1/3] Node.js 检测通过: $nodeVerRaw" -ForegroundColor Green
} catch {
    Write-Host "[错误] 未检测到可用的 Node.js (>= 18)。请先安装 Node.js 后重试。" -ForegroundColor Red
    exit 1
}

$pluginsRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins"
$targetDir = Join-Path $pluginsRoot "Gemini-web-in-Antigravity"
New-Item -ItemType Directory -Force -Path $pluginsRoot | Out-Null

# 2. Fetch repository
Write-Host "[2/3] 正在拉取 Gemini-web-in-Antigravity 最新版本..." -ForegroundColor Yellow
$hasGit = $null -ne (Get-Command git -ErrorAction SilentlyContinue)
if ($hasGit) {
    if (Test-Path (Join-Path $targetDir ".git")) {
        Push-Location $targetDir
        git pull --ff-only origin main
        Pop-Location
    } else {
        if (Test-Path $targetDir) { Remove-Item $targetDir -Recurse -Force }
        git clone --depth 1 https://github.com/MightyNight/Gemini-web-in-Antigravity.git $targetDir
    }
} else {
    $tmpZip = Join-Path $env:TEMP "Gemini-web-in-Antigravity-main.zip"
    $tmpExtract = Join-Path $env:TEMP "Gemini-web-in-Antigravity-extract"
    if (Test-Path $tmpZip) { Remove-Item $tmpZip -Force }
    if (Test-Path $tmpExtract) { Remove-Item $tmpExtract -Recurse -Force }
    Invoke-WebRequest -Uri "https://github.com/MightyNight/Gemini-web-in-Antigravity/archive/refs/heads/main.zip" -OutFile $tmpZip -UseBasicParsing
    Expand-Archive -Path $tmpZip -DestinationPath $tmpExtract -Force
    $extractedSub = Get-ChildItem $tmpExtract | Select-Object -First 1
    if (Test-Path $targetDir) { Remove-Item $targetDir -Recurse -Force }
    Move-Item $extractedSub.FullName $targetDir -Force
    Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue
    Remove-Item $tmpExtract -Recurse -Force -ErrorAction SilentlyContinue
}

# 3. Install dependencies & build UI if needed
Write-Host "[3/3] 正在安装插件依赖..." -ForegroundColor Yellow
Push-Location $targetDir
npm.cmd install --no-audit --no-fund
if (-not (Test-Path "app\dist\panel.html")) {
    npm.cmd run build
}
Pop-Location

Write-Host "`n========================================================" -ForegroundColor Green
Write-Host "  Gemini-web-in-Antigravity 安装完成！" -ForegroundColor Green
Write-Host "  安装目录: $targetDir" -ForegroundColor Gray
Write-Host "  下一步:" -ForegroundColor Yellow
Write-Host "  1. 在 Antigravity Settings -> Browser -> Browser Actuation Rules 添加 https://gemini.google.com 为 Allow。" -ForegroundColor Yellow
Write-Host "  2. 在右侧辅助栏 + 号或左侧栏打开「Gemini Web 节约模式」开关即可。" -ForegroundColor Yellow
Write-Host "========================================================" -ForegroundColor Green
