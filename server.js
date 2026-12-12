// 零依赖本地静态服务器：自动扫描 photos/ 生成 manifest.json、自动避开占用端口、启动后自动打开浏览器
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const ROOT = __dirname;
const START_PORT = Number(process.env.PORT) || 8932;
const AUTO_OPEN = process.env.NO_OPEN !== '1';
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
  console.log(`已扫描 photos/ 文件夹：共 ${files.length} 张照片`);
}

function openBrowser(url) {
  if (!AUTO_OPEN) return;
  const cmd = process.platform === 'win32'
    ? `start "" "${url}"`
    : process.platform === 'darwin'
      ? `open "${url}"`
      : `xdg-open "${url}"`;
  exec(cmd, () => {});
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

let currentPort = START_PORT;
server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE' && currentPort < START_PORT + 20) {
    currentPort += 1;
    server.listen(currentPort, '127.0.0.1');
  } else {
    console.error('启动失败:', err);
    process.exit(1);
  }
});

server.listen(currentPort, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${currentPort}/`;
  console.log(`星钻圣诞树已启动：${url}`);
  console.log('玩完后直接关闭此窗口即可停止本地服务。');
  openBrowser(url);
});
