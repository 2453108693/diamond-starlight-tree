#!/bin/bash
cd "$(dirname "$0")"

# 自动扫描 photos/ 文件夹内所有图片（无需改文件名），生成 manifest.json
python3 - <<'PY'
import json, os
os.makedirs('photos', exist_ok=True)
exts = ('.jpg', '.jpeg', '.png', '.webp', '.gif')
files = sorted(
    f for f in os.listdir('photos')
    if not f.startswith('.') and f.lower().endswith(exts)
)
with open(os.path.join('photos', 'manifest.json'), 'w', encoding='utf-8') as fp:
    json.dump(files, fp, ensure_ascii=False, indent=2)
print(f"📸 已扫描 photos/ 文件夹：共 {len(files)} 张照片")
PY

PORT=8932
while nc -z 127.0.0.1 "$PORT" 2>/dev/null; do
  PORT=$((PORT + 1))
done

python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
PID=$!
for i in $(seq 1 30); do
  nc -z 127.0.0.1 "$PORT" 2>/dev/null && break
  sleep 0.3
done

echo "✨ 星钻圣诞树已点亮：http://127.0.0.1:${PORT}/"
echo "玩完后可直接关闭此窗口，或按 Ctrl+C 停止本地服务。"
open "http://127.0.0.1:${PORT}/"
trap "kill $PID 2>/dev/null" EXIT
wait $PID
