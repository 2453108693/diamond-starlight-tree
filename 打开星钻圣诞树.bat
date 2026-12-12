@echo off
chcp 65001 >nul
cd /d "%~dp0"

set PORT=8932

where node >nul 2>nul
if not errorlevel 1 (
  echo ✨ 正在用 Node.js 点亮星钻圣诞树：http://127.0.0.1:%PORT%/
  start "" "http://127.0.0.1:%PORT%/"
  node server.js
  exit /b 0
)

set PY_CMD=python
where python >nul 2>nul
if errorlevel 1 (
  where py >nul 2>nul
  if errorlevel 1 (
    echo 未检测到 Node.js 或 Python，请先安装其中之一，或将本文件夹部署到 GitHub Pages / Netlify / Vercel 直接在线访问。
    pause
    exit /b 1
  ) else (
    set PY_CMD=py
  )
)

%PY_CMD% -c "import json,os; os.makedirs('photos',exist_ok=True); exts=('.jpg','.jpeg','.png','.webp','.gif'); files=sorted(f for f in os.listdir('photos') if not f.startswith('.') and f.lower().endswith(exts)); open('photos/manifest.json','w',encoding='utf-8').write(json.dumps(files,ensure_ascii=False,indent=2)); print('已扫描 photos 文件夹：共',len(files),'张照片')"

echo ✨ 正在点亮星钻圣诞树：http://127.0.0.1:%PORT%/
echo 玩完后直接关闭此窗口即可停止服务。
start "" "http://127.0.0.1:%PORT%/"
%PY_CMD% -m http.server %PORT% --bind 127.0.0.1
