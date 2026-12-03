@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo ========================================================
echo   Gemini-web-in-Antigravity 本地安装脚本 (Windows)
echo ========================================================

where node >nul 2>nul
if errorlevel 1 goto :no_node

set "TARGET_DIR=%USERPROFILE%\.gemini\config\plugins\Gemini-web-in-Antigravity"
set "SRC_DIR=%~dp0"
if "%SRC_DIR:~-1%"=="\" set "SRC_DIR=%SRC_DIR:~0,-1%"

if /I "%SRC_DIR%"=="%TARGET_DIR%" goto :install_deps

echo [1/2] 正在复制插件文件到 %TARGET_DIR% ...
if not exist "%USERPROFILE%\.gemini\config\plugins" mkdir "%USERPROFILE%\.gemini\config\plugins"
robocopy "%SRC_DIR%" "%TARGET_DIR%" /E /XD node_modules .git .data dist /NFL /NDL /NJH /NJS /nc /ns /np >nul
if errorlevel 8 goto :copy_failed

:install_deps
echo [2/2] 正在安装插件依赖...
pushd "%TARGET_DIR%"
call npm install --no-audit --no-fund
if errorlevel 1 goto :npm_failed
if not exist "app\dist\panel.html" call npm run build
if errorlevel 1 goto :build_failed
popd

echo.
echo ========================================================
echo   Gemini-web-in-Antigravity 安装完成！
echo   目录: %TARGET_DIR%
echo   请在 Settings - Browser - Browser Actuation Rules 放行 https://gemini.google.com
echo ========================================================
pause
exit /b 0

:no_node
echo [错误] 未检测到 Node.js，请先安装 Node.js 18 或更高版本。
pause
exit /b 1

:copy_failed
echo [错误] 复制插件目录失败。
pause
exit /b 1

:npm_failed
popd
echo [错误] npm install 执行失败，请检查网络连接。
pause
exit /b 1

:build_failed
popd
echo [错误] 面板构建失败。
pause
exit /b 1
