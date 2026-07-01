@echo off
chcp 65001 >nul 2>&1
title 地震逃生模拟器 - 启动器

echo.
echo ========================================
echo   地震逃生模拟器 - 服务启动
echo ========================================
echo.

:: ---- 环境检查 ----
echo [1/3] 检查环境...

where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 未找到 Node.js，请先安装 Node.js
    pause
    exit /b 1
)
echo    Node.js 已就绪:
node --version

where python >nul 2>&1
if %errorlevel% neq 0 (
    echo    [警告] 未找到 Python，编辑器将不会启动
    set START_EDITOR=0
) else (
    echo    Python 已就绪:
    python --version
    set START_EDITOR=1
)

:: ---- 安装依赖 ----
echo.
echo [2/3] 检查依赖...

if not exist "node_modules\" (
    echo    正在安装 Node.js 依赖...
    call npm install --no-audit --no-fund
) else (
    echo    Node.js 依赖已安装
)

:: ---- 启动服务 ----
echo.
echo [3/3] 启动服务...

:: 游戏服务器
echo    启动游戏服务器 (http://localhost:3000) ...
start "Earthquake-Server" /min cmd /c "node server\server.js"

:: 编辑器
if "%START_EDITOR%"=="1" (
    echo    启动事件编辑器 (http://localhost:5000) ...
    start "Event-Editor" /min cmd /c "python editor\editor.py"
)

echo.
echo ========================================
echo   服务已启动！
echo.
echo   游戏地址:     http://localhost:3000
if "%START_EDITOR%"=="1" echo   编辑器地址:   http://localhost:5000
echo.
echo   按任意键关闭此窗口（服务不受影响）
echo ========================================
echo.

pause >nul
