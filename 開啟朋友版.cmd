@echo off
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js is needed to run the local face detector.
  echo Opening the manual-crop edition instead.
  start "" "%~dp0index.html"
  pause
  exit /b
)
start "Wardrobe Studio Server" /min node.exe serve.cjs
start "" "http://127.0.0.1:4317/"
