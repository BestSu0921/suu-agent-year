@echo off
setlocal
cd /d "%~dp0"
set "NODE_OPTIONS="
node --disable-warning=ExperimentalWarning build.mjs
if errorlevel 1 (
  pause
  exit /b 1
)
start "" "%~dp0output\2026.html"
