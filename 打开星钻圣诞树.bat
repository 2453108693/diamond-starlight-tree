@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if not errorlevel 1 goto USE_NODE
where py >nul 2>nul
if not errorlevel 1 set PY_CMD=py & goto USE_PY
where python >nul 2>nul
if not errorlevel 1 set PY_CMD=python & goto USE_PY
echo Node.js or Python not found. Please install Node.js (https://nodejs.org/).
pause
exit /b 1

:USE_NODE
node "%~dp0server.js"
if errorlevel 1 pause
exit /b 0

:USE_PY
%PY_CMD% -c "import json,os; os.makedirs('photos',exist_ok=True); exts=('.jpg','.jpeg','.png','.webp','.gif'); files=sorted(f for f in os.listdir('photos') if not f.startswith('.') and f.lower().endswith(exts)); open('photos/manifest.json','w',encoding='utf-8').write(json.dumps(files,ensure_ascii=False,indent=2))"
start "" "http://127.0.0.1:8932/"
%PY_CMD% -m http.server 8932 --bind 127.0.0.1
pause
