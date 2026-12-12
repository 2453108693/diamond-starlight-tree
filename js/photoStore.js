// 星钻圣诞树 · 通用开源相册引擎（自动读取 photos/manifest.json + IndexedDB 持久化 + 上传瘦身防爆内存）
import { PERF } from './config.js';

const DB_NAME = 'xinzuan_tree_photos_v1';
const STORE_NAME = 'uploads';
let prevBlobUrls = [];

function compressPhotoFile(file) {
  return new Promise((resolve) => {
    const maxDim = PERF.maxPhotoUploadDim || 1600;
    if (file.size <= 350 * 1024) { resolve(file); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const scale = Math.min(1, maxDim / Math.max(w, h, 1));
      const nw = Math.max(1, Math.round(w * scale));
      const nh = Math.max(1, Math.round(h * scale));
      const cv = document.createElement('canvas');
      cv.width = nw; cv.height = nh;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0, nw, nh);
      cv.toBlob((blob) => resolve(blob || file), 'image/jpeg', 0.86);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadUploadedPhotos() {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        prevBlobUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch {} });
        prevBlobUrls = [];
        const rows = (req.result || []).sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
        resolve(rows.map((r) => {
          const url = URL.createObjectURL(r.blob);
          prevBlobUrls.push(url);
          return { id: r.id, title: r.title, url, source: 'upload' };
        }));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveUploadedFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
  if (!files.length) return [];
  const prepared = [];
  for (const file of files) {
    const blob = await compressPhotoFile(file);
    prepared.push({ file, blob });
  }
  const db = await openDB();
  const now = Date.now();
  const added = [];
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    prepared.forEach(({ file, blob }, i) => {
      const id = `up-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`;
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 18) || `回忆`;
      const record = { id, title: cleanName, blob, addedAt: now + i };
      store.put(record);
      added.push({ id, title: cleanName, source: 'upload' });
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  return added;
}

export async function clearUploadedPhotos() {
  try {
    const db = await openDB();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } catch {}
}

// 优先读取启动脚本自动生成的 ./photos/manifest.json；完全没有也不报错，兼容任何开源空仓库
export async function loadFolderPhotos() {
  try {
    const res = await fetch(`./photos/manifest.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return [];
    const arr = await res.json();
    if (!Array.isArray(arr)) return [];
    return arr.map((filename, idx) => ({
      id: `folder-${filename}`,
      title: `回忆 #${idx + 1}`,
      url: `./photos/${encodeURIComponent(filename)}`,
      source: 'folder',
    }));
  } catch {
    return [];
  }
}

export async function loadAllPhotos() {
  const [folderList, uploadList] = await Promise.all([loadFolderPhotos(), loadUploadedPhotos()]);
  const all = [...folderList, ...uploadList];
  return all.map((item, idx) => ({
    ...item,
    index: idx,
    title: item.source === 'folder' ? `回忆 #${idx + 1}` : item.title,
  }));
}
