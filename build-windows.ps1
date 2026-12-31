# Windows onedir packaging experiment. Run after the README Python setup.
# Produces an executable directory, not an installer or verified release.
param([switch]$WithPose)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if ($env:OS -ne 'Windows_NT') { throw 'Run this packaging script on Windows.' }
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path $python)) { throw 'Create the Python venv and install requirements first (README).' }
if (-not (Test-Path 'frontend\dist\index.html')) { throw 'Build the frontend first (npm ci; npm run build).' }
& $python -m pip install -r requirements-package.txt
if ($LASTEXITCODE -ne 0) { throw 'PyInstaller installation failed.' }
$arguments = @('--name','SwingCoach','--onedir','--clean','--noconfirm','--distpath','windows-dist','--workpath','windows-build','--add-data','frontend\dist;frontend\dist','--collect-submodules','uvicorn','--collect-submodules','fastapi','--collect-submodules','starlette','--hidden-import','python_multipart')
if ($WithPose) {
  & $python -c 'import mediapipe,av,numpy'
  if ($LASTEXITCODE -ne 0) { throw 'Install requirements-pose.txt before building with optional pose support.' }
  $arguments += @('--collect-all','mediapipe','--collect-all','av','--collect-all','numpy')
}
& $python -m PyInstaller @arguments launcher.py
if ($LASTEXITCODE -ne 0) { throw 'Packaging failed.' }
Write-Host 'Candidate: windows-dist\SwingCoach\SwingCoach.exe'
Write-Host 'Keep the entire SwingCoach directory together. FFmpeg/ffprobe must remain on PATH. Optional model goes in LOCALAPPDATA\SwingCoach\models or SWING_POSE_MODEL.'
Write-Host 'Run on a clean Windows system before distributing. No binary signing or installer is performed.'
