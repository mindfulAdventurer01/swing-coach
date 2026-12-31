@echo off
cd /d "%~dp0"
if not exist frontend\dist\index.html (
  echo Build the frontend first: cd frontend ^&^& npm ci ^&^& npm run build
  pause
  exit /b 1
)
if not exist .venv\Scripts\python.exe (
  echo Run the Python setup instructions in README.md first.
  pause
  exit /b 1
)
.venv\Scripts\python.exe launcher.py %*
if errorlevel 1 pause
