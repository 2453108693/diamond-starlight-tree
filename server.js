// 零依赖本地静态服务器：自动扫描 photos/ 文件夹生成 manifest.json，严格设置 ES Module / WASM MIME
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8932;
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

function scanPhotosManifest() {
  const dir = path.join(ROOT, 'photos');
  fs.mkdirSync(dir, { recursive: true });
  const files = fs
    .readdirSync(dir)
    .filter((f) => !f.startsWith('.') && IMAGE_EXT.has(path.extname(f).toLowerCase()))
    .sort();
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(files, null, 2), 'utf8');
  console.log(`📸 已扫描 photos/ 文件夹：共 ${files.length} 张照片`);
}

scanPhotosManifest();

const server = http.createServer((req, res) => {
  let reqPath;
  try {
    reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    reqPath = '/';
  }
  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

  const filePath = path.resolve(ROOT, '.' + reqPath);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`✨ 星钻圣诞树（网页版 v1.0.1）已点亮：http://127.0.0.1:${PORT}/`);
  console.log('玩完后直接关闭此窗口即可停止本地服务。');
});
