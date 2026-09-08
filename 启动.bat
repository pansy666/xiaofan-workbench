@echo off
chcp 65001 >nul
cd /d "%~dp0"

set "NODE_EXE="

REM 1. 优先在 PATH 中查找
where node >nul 2>nul
if not errorlevel 1 (
  for /f "delims=" %%i in ('where node') do (
    if not defined NODE_EXE set "NODE_EXE=%%i"
  )
)

REM 2. PATH 查不到时，按顺序探测常见安装位置
if not defined NODE_EXE if exist "C:\Users\Brilliant\.workbuddy\binaries\node\versions\22.22.2\node.exe" set "NODE_EXE=C:\Users\Brilliant\.workbuddy\binaries\node\versions\22.22.2\node.exe"
if not defined NODE_EXE if exist "D:\nodejs\node.exe" set "NODE_EXE=D:\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\node\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\node\node.exe"
if not defined NODE_EXE if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"
if not defined NODE_EXE if exist "C:\Program Files (x86)\nodejs\node.exe" set "NODE_EXE=C:\Program Files (x86)\nodejs\node.exe"

if not defined NODE_EXE (
  echo [错误] 未找到 Node.js，请安装或将其加入 PATH
  pause
  exit /b 1
)

echo Using: %NODE_EXE%
"%NODE_EXE%" server.js
pause
