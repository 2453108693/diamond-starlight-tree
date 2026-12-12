// 星钻圣诞树 · 通用开源相册引擎（自动读取 photos/manifest.json + 浏览器 IndexedDB 持久化用户上传照片）

const DB_NAME = 'xinzuan_tree_photos_v1';
const STORE_NAME = 'uploads';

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
        const rows = (req.result || []).sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
        resolve(rows.map((r) => ({
          id: r.id,
          title: r.title,
          url: URL.createObjectURL(r.blob),
          source: 'upload',
        })));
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
  const db = await openDB();
  const now = Date.now();
  const added = [];
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    files.forEach((file, i) => {
      const id = `up-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`;
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 18) || `回忆`;
      const record = { id, title: cleanName, blob: file, addedAt: now + i };
      store.put(record);
      added.push({ id, title: cleanName, url: URL.createObjectURL(file), source: 'upload' });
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
