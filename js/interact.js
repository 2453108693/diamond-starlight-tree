// 星钻圣诞树 · 交互控制、照片 360° 旋飞出入、钻石银河雨、音乐律动与精准手势对接
import { createStarlightScene } from './scene.js';
import { createGestureController } from './gestures.js';
import { createBlackGoldFinale } from './blackGoldFinale.js';
import { loadPhotoNotes, savePhotoNote, loadWishes, saveWish } from './config.js';
import { loadAllPhotos, saveUploadedFiles, clearUploadedPhotos } from './photoStore.js';

const $ = (id) => document.getElementById(id);
const container = $('canvas-container');
const toastEl = $('toast');
let toastTimer = null;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2300);
}

let currentPhotoIdx = -1;
let photoOpen = false;
let photoAnimTimer = null;

const app = createStarlightScene(container, (idx) => openPolaroid(idx));

// 启动时自动加载 photos/ 文件夹 + 浏览器本地导入的回忆照片（空相册也能优雅运行）
async function syncPhotos(silent = true) {
  const list = await loadAllPhotos();
  app.rebuildPhotos(list);
  const hasUploads = list.some((p) => p.source === 'upload');
  $('clearPhotosBtn').hidden = !hasUploads;
  if (!silent) showToast(`已挂上 ${list.length} 张回忆照片 ✦`);
}
syncPhotos(true);

$('photoFileInput').addEventListener('change', async (e) => {
  const added = await saveUploadedFiles(e.target.files);
  e.target.value = '';
  if (!added.length) return;
  await syncPhotos(true);
  showToast(`已添加 ${added.length} 张照片并保存在本机浏览器 ✦`);
});

$('clearPhotosBtn').addEventListener('click', async () => {
  if (photoOpen) closePolaroid();
  await clearUploadedPhotos();
  await syncPhotos(true);
  showToast('已清空网页导入的照片');
});

// 1. 鼠标/触控拖拽旋转、滚轮与双指捏合缩放
let dragging = false, moved = false, lastX = 0, lastY = 0;
const activePointers = new Map();
let pinchStartDist = 0, pinchStartZoom = 30.2;
container.addEventListener('pointerdown', (e) => {
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 1) {
    dragging = true; moved = false; lastX = e.clientX; lastY = e.clientY;
  } else if (activePointers.size === 2) {
    dragging = false; moved = true;
    const [a, b] = [...activePointers.values()];
    pinchStartDist = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
    pinchStartZoom = app.ctrl.targetZoom;
  }
});
window.addEventListener('pointermove', (e) => {
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  if (activePointers.size === 2) {
    const [a, b] = [...activePointers.values()];
    const dist = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
    const ratio = pinchStartDist / dist;
    app.ctrl.targetZoom = Math.max(15, Math.min(40, pinchStartZoom * ratio));
    return;
  }
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
  app.ctrl.targetRotY += dx * 0.0065;
  app.ctrl.targetRotX = Math.max(-0.42, Math.min(0.55, app.ctrl.targetRotX + dy * 0.0045));
  lastX = e.clientX; lastY = e.clientY;
});
function endPointer(e) {
  const wasSingle = activePointers.size === 1 && dragging;
  activePointers.delete(e.pointerId);
  if (wasSingle && !moved) {
    if (!app.hitTestPhoto(e.clientX, e.clientY)) {
      app.burstAtScreen(e.clientX, e.clientY);
    }
  }
  if (activePointers.size === 1) {
    const [rem] = [...activePointers.values()];
    dragging = true; moved = true; lastX = rem.x; lastY = rem.y;
  } else if (activePointers.size === 0) {
    dragging = false;
  }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);
container.addEventListener('wheel', (e) => {
  e.preventDefault();
  app.ctrl.targetZoom = Math.max(15, Math.min(40, app.ctrl.targetZoom + e.deltaY * 0.016));
}, { passive: false });

// 2. 四大主题、四大形态、重播点亮、钻石银河雨、极光星潮与星钻爱心
const THEME_ORDER = [
  ['silver', '星海银钻'],
  ['champagne', '香槟金钻'],
  ['rose', '玫瑰粉钻'],
  ['emerald', '祖母绿夜'],
];
const SHAPE_ORDER = [
  ['tree', '星钻圣诞树'],
  ['ring', '璀璨星环'],
  ['galaxy', '银河漩涡'],
  ['nebula', '散落星云'],
];
let curThemeIdx = 0;
let curShapeIdx = 0;

function selectTheme(themeKey, label) {
  const idx = THEME_ORDER.findIndex(([k]) => k === themeKey);
  if (idx >= 0) curThemeIdx = idx;
  document.querySelectorAll('#themeGroup .pill').forEach((b) => b.classList.toggle('active', b.dataset.theme === themeKey));
  app.setTheme(themeKey);
  if (label) showToast(`已切换星海主题：${label}`);
}

function selectShape(shapeKey, label) {
  const idx = SHAPE_ORDER.findIndex(([k]) => k === shapeKey);
  if (idx >= 0) curShapeIdx = idx;
  document.querySelectorAll('#shapeGroup .pill').forEach((b) => b.classList.toggle('active', b.dataset.shape === shapeKey));
  document.querySelectorAll('[data-shape-quick]').forEach((b) => b.classList.toggle('active', b.dataset.shapeQuick === shapeKey));
  app.setShape(shapeKey);
  if (label) showToast(`形态变换：${label}`);
}

$('themeGroup').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-theme]');
  if (!btn) return;
  selectTheme(btn.dataset.theme, btn.textContent);
});
$('shapeGroup').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-shape]');
  if (btn) selectShape(btn.dataset.shape, btn.textContent);
});
$('bottomBar').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-shape-quick]');
  if (btn) selectShape(btn.dataset.shapeQuick, btn.title);
});

function triggerReplay() {
  if (photoOpen) closePolaroid();
  selectShape('tree');
  app.replayIntro();
  showToast('银河缓缓绽开，领航星盘旋点亮圣诞树 ✦');
}
$('replayBtn').addEventListener('click', triggerReplay);
$('replayDockBtn').addEventListener('click', triggerReplay);

function triggerRain() {
  app.triggerDiamondRain();
  showToast('天降钻石银河雨 ☄');
}
function triggerAurora() {
  app.triggerAuroraRise();
  showToast('地起极光星潮扶摇直上夜空 🌌');
}
function triggerCelebrate() {
  app.triggerCelebration();
  showToast('圣诞狂欢盛典：极光 · 雪橇 · 银河雨 · 四层烟花齐绽放 🎄✨');
}
const HEART_BLESSINGS = [
  '星河滚烫，愿你岁岁平安，圣诞快乐',
  '把满树星钻与温柔，都送给此刻的你',
  '冬夜漫长，有你的每一刻都在发光',
  '愿这棵星钻圣诞树，守住你的每个心愿',
  '雪落成诗，星光满怀，Merry Christmas',
];
let heartBlessIdx = 0;
let heartBannerTimer = null;

function triggerHeartShow(fromGesture = false) {
  app.triggerDiamondHeart();
  const banner = $('heartWishBanner');
  const txtEl = $('heartBannerText');
  if (banner && txtEl) {
    txtEl.textContent = HEART_BLESSINGS[heartBlessIdx++ % HEART_BLESSINGS.length];
    banner.classList.add('show');
    clearTimeout(heartBannerTimer);
    heartBannerTimer = setTimeout(() => banner.classList.remove('show'), 5200);
  }
  showToast(fromGesture ? '💖 双手比心：为你点亮粉金碎钻爱心 ✨' : '粉金碎钻爱心已绽放 💖✨');
}

const FINALE_UNLOCK_KEY = 'xinzuan_blackgold_unlocked_v1';
let finaleUnlocked = false;
try { finaleUnlocked = localStorage.getItem(FINALE_UNLOCK_KEY) === '1'; } catch {}
let shapeBeforeCountdown = null;

const countdownHud = $('countdownHud');
const finaleBtn = $('finaleBtn');
const quickFinaleBtn = $('quickFinaleBtn');

function updateCountdownHud(step) {
  if (!countdownHud) return;
  if (!step) {
    countdownHud.hidden = true;
    countdownHud.querySelectorAll('.cd-step').forEach((el) => el.classList.remove('done'));
    return;
  }
  countdownHud.hidden = false;
  countdownHud.querySelectorAll('.cd-step').forEach((el) => {
    const num = Number(el.dataset.cd);
    el.classList.toggle('done', num >= step);
  });
}

function syncFinaleButton() {
  if (quickFinaleBtn) quickFinaleBtn.hidden = !finaleUnlocked;
  if (!finaleBtn) return;
  finaleBtn.classList.toggle('unlocked', finaleUnlocked);
  finaleBtn.classList.toggle('locked', !finaleUnlocked);
  finaleBtn.textContent = finaleUnlocked
    ? '👑 黑金终章：鎏金星河（已解锁）'
    : '🔒 鎏金终章：3→2→1手势解锁';
}
syncFinaleButton();

const blackGoldFinale = createBlackGoldFinale({
  overlay: $('blackGoldOverlay'),
  onToast: showToast,
  onBeforeOpen: () => {
    if (photoOpen) closePolaroid();
    if (wishModal) wishModal.hidden = true;
    setDockOpen(false);
    stopAllAudio();
    app.setPaused(true);
  },
  onAfterClose: () => {
    app.setPaused(false);
    if (shapeBeforeCountdown && shapeBeforeCountdown !== app.activeShape) {
      selectShape(shapeBeforeCountdown);
    }
    shapeBeforeCountdown = null;
    showToast('已返回星钻圣诞树 ✦');
  },
});

finaleBtn?.addEventListener('click', () => {
  if (!finaleUnlocked) {
    finaleBtn.classList.remove('shake');
    void finaleBtn.offsetWidth;
    finaleBtn.classList.add('shake');
    showToast('🔒 需开启「✋ 手势控制」并依次比出 3️⃣ → ✌️ → ☝️ 才能解锁 ✨');
    return;
  }
  blackGoldFinale.open();
});
quickFinaleBtn?.addEventListener('click', () => {
  if (finaleUnlocked) blackGoldFinale.open();
});

$('rainBtn').addEventListener('click', triggerRain);
$('quickRainBtn').addEventListener('click', triggerRain);
$('auroraBtn').addEventListener('click', triggerAurora);
$('celebrateBtn').addEventListener('click', triggerCelebrate);
$('quickCelebrateBtn').addEventListener('click', triggerCelebrate);
$('heartBtn').addEventListener('click', () => triggerHeartShow(false));
$('santaBtn').addEventListener('click', () => {
  app.triggerSanta();
  showToast('圣诞老人驾着星光雪橇飞来洒礼物啦 🎅');
});

let photosShown = true;
$('togglePhotosBtn').addEventListener('click', () => {
  photosShown = !photosShown;
  app.setPhotosVisible(photosShown);
  $('togglePhotosBtn').textContent = photosShown ? '◈ 记忆星片：开' : '◈ 记忆星片：关';
  $('togglePhotosBtn').classList.toggle('active', photosShown);
  showToast(photosShown ? '记忆星片已挂上树梢' : '已收起照片，静赏星钻圣诞树');
});

function setDockOpen(open) {
  $('controlDock').classList.toggle('ui-hidden', !open);
  $('toggleUiBtn').classList.toggle('hidden-tab', open);
}
$('toggleUiBtn').addEventListener('click', () => setDockOpen(true));
$('closeDockBtn').addEventListener('click', () => setDockOpen(false));
function toggleUi() {
  const isClosed = $('controlDock').classList.contains('ui-hidden');
  setDockOpen(isClosed);
}

// 3. 无反光拍立得双面浮层：正转 360° 飞到眼前 / 反转 360° 挂回树梢 / 顺切不卡死
const photoModal = $('photoModal');
const polaroidStage = $('polaroidStage');
const polaroidCard = $('polaroidCard');
const polaroidImg = $('polaroidImg');
const polaroidBgImg = $('polaroidBgImg');
const noteInput = $('photoNoteInput');

function refreshNotePreview(id) {
  const notes = loadPhotoNotes();
  const txt = (notes[id] || '').trim();
  const hintEl = document.querySelector('.polaroid-hint');
  if (hintEl) {
    hintEl.textContent = txt ? `✎ 「${txt.slice(0, 14)}${txt.length > 14 ? '…' : ''}」` : '轻点照片翻面写手记';
  }
}

function fillPolaroidContent(idx) {
  const item = app.photos[idx];
  polaroidCard.classList.remove('flipped');
  polaroidImg.onerror = () => {
    polaroidImg.onerror = null;
    polaroidImg.src = item.fallbackUrl;
    if (polaroidBgImg) polaroidBgImg.src = item.fallbackUrl;
  };
  polaroidImg.src = item.url;
  if (polaroidBgImg) polaroidBgImg.src = item.url;
  $('polaroidTitle').textContent = `✦ ${item.title}`;
  $('polaroidBackTitle').textContent = `✦ ${item.title} 手记`;
  const notes = loadPhotoNotes();
  noteInput.value = notes[item.id] || '';
  $('noteSavedTip').textContent = notes[item.id] ? '已从本机读取 ✓' : '写完自动保存在本机';
  refreshNotePreview(item.id);
}

function setFlyOrigin(idx) {
  const { dx, dy } = app.getPhotoScreenOffset(idx);
  polaroidStage.style.setProperty('--fly-x', `${dx.toFixed(1)}px`);
  polaroidStage.style.setProperty('--fly-y', `${dy.toFixed(1)}px`);
}

function openPolaroid(idx) {
  if (!app.photos.length) {
    setDockOpen(true);
    showToast('树上还没有照片，点右侧「＋ 添加回忆照片」马上挂上去 ✦');
    return;
  }
  clearTimeout(photoAnimTimer);
  const nextIdx = (idx + app.photos.length) % app.photos.length;

  // 若已在看照片，丝滑 360° 旋出再旋入下一张（绝不卡死）
  if (photoOpen && !photoModal.hidden) {
    currentPhotoIdx = nextIdx;
    app.setPhotoHiddenIndex(nextIdx);
    polaroidStage.classList.remove('entering', 'leaving');
    polaroidStage.classList.add('switching');
    photoAnimTimer = setTimeout(() => {
      fillPolaroidContent(nextIdx);
      polaroidStage.classList.remove('switching');
      polaroidStage.classList.add('entering');
      setFlyOrigin(nextIdx);
      void polaroidStage.offsetWidth;
      requestAnimationFrame(() => polaroidStage.classList.remove('entering'));
    }, 240);
    return;
  }

  currentPhotoIdx = nextIdx;
  photoOpen = true;
  fillPolaroidContent(nextIdx);
  setFlyOrigin(nextIdx);
  app.setPhotoHiddenIndex(nextIdx);

  polaroidStage.classList.remove('leaving', 'switching');
  polaroidStage.classList.add('entering');
  photoModal.hidden = false;
  photoModal.classList.remove('open');
  void polaroidStage.offsetWidth;

  requestAnimationFrame(() => {
    photoModal.classList.add('open');
    polaroidStage.classList.remove('entering');
  });
}

function closePolaroid() {
  if (!photoOpen) return;
  clearTimeout(photoAnimTimer);
  photoOpen = false;
  polaroidCard.classList.remove('flipped');
  // 实时追踪此刻树上对应星片的最新屏幕位置，反方向 360° 精准挂回原位
  setFlyOrigin(currentPhotoIdx);
  polaroidStage.classList.remove('entering', 'switching');
  polaroidStage.classList.add('leaving');
  photoModal.classList.remove('open');

  photoAnimTimer = setTimeout(() => {
    photoModal.hidden = true;
    polaroidStage.classList.remove('leaving');
    app.setPhotoHiddenIndex(-1);
  }, 600);
}

function nextSequentialPhoto() {
  if (!app.photos.length) {
    setDockOpen(true);
    showToast('树上还没有照片，点右侧「＋ 添加回忆照片」就能挂满圣诞树 ✦');
    return;
  }
  const next = currentPhotoIdx < 0 ? 0 : (currentPhotoIdx + 1) % app.photos.length;
  openPolaroid(next);
}

$('randomPhotoBtn').addEventListener('click', nextSequentialPhoto);
$('quickPhotoBtn').addEventListener('click', nextSequentialPhoto);
function flipToBack() {
  polaroidCard.classList.add('flipped');
  setTimeout(() => noteInput.focus(), 380);
}
function flipToFront() {
  polaroidCard.classList.remove('flipped');
  noteInput.blur();
}

$('prevPhotoBtn').addEventListener('click', () => openPolaroid(currentPhotoIdx - 1));
$('nextPhotoBtn').addEventListener('click', () => openPolaroid(currentPhotoIdx + 1));
$('flipPhotoBtn').addEventListener('click', () => {
  if (polaroidCard.classList.contains('flipped')) flipToFront();
  else flipToBack();
});
$('fitPhotoBtn').addEventListener('click', () => {
  const isContain = $('polaroidWindow').classList.toggle('fit-contain');
  $('fitPhotoBtn').textContent = isContain ? '⤢ 满框铺满' : '⤢ 完整图';
});
$('flipBackBtn').addEventListener('click', (e) => { e.stopPropagation(); flipToFront(); });
$('polaroidWindow').addEventListener('click', flipToBack);
$('closePhotoBtn').addEventListener('click', closePolaroid);
photoModal.addEventListener('click', (e) => { if (e.target === photoModal) closePolaroid(); });

noteInput.addEventListener('input', () => {
  if (currentPhotoIdx < 0) return;
  const item = app.photos[currentPhotoIdx];
  savePhotoNote(item.id, noteInput.value);
  $('noteSavedTip').textContent = '已自动保存 ✓';
  refreshNotePreview(item.id);
});

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
  if (blackGoldFinale.isOpen()) {
    if (e.key === 'Escape') blackGoldFinale.close();
    else if (e.key === ' ' || e.key.toLowerCase() === 'r') {
      e.preventDefault();
      blackGoldFinale.replay();
    }
    return;
  }
  const k = e.key.toLowerCase();
  if (k === 'h') toggleUi();
  if (k === 'r') triggerReplay();
  if (e.key === 'Escape') { closePolaroid(); $('wishModal').hidden = true; }
  if (photoOpen && e.key === 'ArrowRight') openPolaroid(currentPhotoIdx + 1);
  if (photoOpen && e.key === 'ArrowLeft') openPolaroid(currentPhotoIdx - 1);
});

// 4. 放飞许愿星与碎钻烟花
const wishModal = $('wishModal');
function renderWishes() {
  const list = loadWishes();
  $('wishWall').innerHTML = list.length
    ? list.map((w) => `<div class="wish-item">★ ${w.text.replace(/</g, '&lt;')} <span style="opacity:.5">· ${w.at}</span></div>`).join('')
    : '<div class="wish-item" style="opacity:.55">还没有心愿，写下第一颗许愿星吧</div>';
}
$('wishBtn').addEventListener('click', () => { renderWishes(); wishModal.hidden = false; $('wishInput').focus(); });
$('wishCancelBtn').addEventListener('click', () => { wishModal.hidden = true; });
wishModal.addEventListener('click', (e) => { if (e.target === wishModal) wishModal.hidden = true; });
$('wishSendBtn').addEventListener('click', () => {
  const txt = $('wishInput').value.trim();
  if (!txt) { showToast('先写一句小心愿呀'); return; }
  saveWish(txt);
  $('wishInput').value = '';
  wishModal.hidden = true;
  app.launchWishStar();
  showToast('许愿星已放飞，正盘旋飞向树顶 ★');
});
$('fireworkBtn').addEventListener('click', () => {
  app.spawnFirework();
  setTimeout(() => app.spawnFirework(), 260);
  setTimeout(() => app.spawnFirework(), 560);
  showToast('两侧多色碎钻烟花绽放 ✺');
});

// 5. 音乐律动（三合一：八音盒 / 联动网易云外放实时收音 / 捕获网页内录音频 / 本地音频）
let audioCtx = null, analyser = null, audioEl = null, liveStream = null, liveSource = null;
let audioMode = 'off'; // 'off' | 'box' | 'file' | 'mic' | 'tab'
let boxTimer = null;

const BOX_NOTES = [
  [523.25, 261.63], [659.25, 0], [783.99, 329.63], [659.25, 0],
  [880.0, 349.23], [783.99, 0], [659.25, 329.63], [587.33, 293.66],
  [523.25, 261.63], [587.33, 0], [659.25, 329.63], [783.99, 0],
  [1046.5, 392.0], [880.0, 0], [783.99, 329.63], [659.25, 261.63],
];
let noteIdx = 0;
const simEnergy = { bass: 0, mid: 0, treble: 0 };

async function ensureAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') await audioCtx.resume();
}

function stopAllAudio() {
  clearInterval(boxTimer);
  if (audioEl) audioEl.pause();
  if (liveSource) { try { liveSource.disconnect(); } catch {} liveSource = null; }
  if (liveStream) { liveStream.getTracks().forEach((t) => t.stop()); liveStream = null; }
  audioMode = 'off';
  simEnergy.bass = simEnergy.mid = simEnergy.treble = 0;
  $('musicBtn').textContent = '♪ 八音盒律动：关';
  $('musicBtn').classList.remove('active');
  $('liveListenBtn').textContent = '🎙 联动网易云/外放：关';
  $('liveListenBtn').classList.remove('active');
  $('tabAudioBtn').textContent = '🖥 捕获网页音频（耳机）';
  $('tabAudioBtn').classList.remove('active');
}

function strikeTone(freq, vol, dur, type = 'sine') {
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = type; osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0008, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(vol, audioCtx.currentTime + 0.035);
  gain.gain.exponentialRampToValueAtTime(0.0005, audioCtx.currentTime + dur);
  osc.connect(gain); gain.connect(audioCtx.destination);
  osc.start(); osc.stop(audioCtx.currentTime + dur + 0.03);
}

function playBoxNote() {
  if (audioMode !== 'box' || !audioCtx) return;
  const [mel, bass] = BOX_NOTES[noteIdx++ % BOX_NOTES.length];
  strikeTone(mel, 0.08, 1.05, 'sine');
  strikeTone(mel * 2, 0.018, 0.55, 'triangle');
  if (bass > 0) { strikeTone(bass, 0.065, 1.2, 'sine'); simEnergy.bass = 1.0; }
  else simEnergy.bass = Math.max(simEnergy.bass, 0.45);
  simEnergy.mid = 0.88; simEnergy.treble = 0.95;
}

$('musicBtn').addEventListener('click', async () => {
  if (audioMode === 'box' || audioMode === 'file') { stopAllAudio(); return; }
  await ensureAudioCtx();
  stopAllAudio();
  if (audioEl) {
    audioMode = 'file';
    await audioEl.play();
    $('musicBtn').textContent = '♪ 本地音乐律动：开';
    $('musicBtn').classList.add('active');
    showToast('外围银河海浪正随本地音乐律动 ♪');
  } else {
    audioMode = 'box';
    playBoxNote();
    boxTimer = setInterval(playBoxNote, 560);
    $('musicBtn').textContent = '♪ 八音盒律动：开';
    $('musicBtn').classList.add('active');
    showToast('八音盒已开启，看外围银河轻轻律动 ♪');
  }
});

// 联动网易云 / QQ音乐等任意正在外放的播放器（高保真关闭降噪收音）
$('liveListenBtn').addEventListener('click', async () => {
  if (audioMode === 'mic') { stopAllAudio(); showToast('已关闭外放听歌律动'); return; }
  try {
    await ensureAudioCtx();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    stopAllAudio();
    liveStream = stream;
    liveSource = audioCtx.createMediaStreamSource(stream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;
    liveSource.connect(analyser);
    audioMode = 'mic';
    $('liveListenBtn').textContent = '🎙 联动网易云/外放：开';
    $('liveListenBtn').classList.add('active');
    showToast('正在听你电脑外放的歌，放网易云就能一起律动 🎙');
  } catch {
    showToast('未获麦克风授权，请在浏览器弹窗点允许');
  }
});

// 戴耳机听网页版网易云/歌厅音乐时：纯数字捕获浏览器标签页音频
$('tabAudioBtn').addEventListener('click', async () => {
  if (audioMode === 'tab') { stopAllAudio(); showToast('已停止捕获网页音频'); return; }
  try {
    await ensureAudioCtx();
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    stream.getVideoTracks().forEach((t) => t.stop());
    if (!stream.getAudioTracks().length) {
      showToast('请在弹窗里勾选「共享音频」，或改用外放联动 🎙');
      return;
    }
    stopAllAudio();
    liveStream = stream;
    liveSource = audioCtx.createMediaStreamSource(stream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;
    liveSource.connect(analyser);
    audioMode = 'tab';
    $('tabAudioBtn').textContent = '🖥 网页音频捕获：开';
    $('tabAudioBtn').classList.add('active');
    stream.getAudioTracks()[0].addEventListener('ended', stopAllAudio);
    showToast('已直连音乐标签页，戴耳机也能精准律动 🖥');
  } catch {
    showToast('已取消捕获，外放听网易云可直接点上方 🎙 按钮');
  }
});

$('musicFileInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  await ensureAudioCtx();
  stopAllAudio();
  if (audioEl) { audioEl.pause(); URL.revokeObjectURL(audioEl.src); }
  audioEl = new Audio(URL.createObjectURL(file));
  audioEl.loop = true;
  const src = audioCtx.createMediaElementSource(audioEl);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.72;
  src.connect(analyser); analyser.connect(audioCtx.destination);
  await audioEl.play();
  audioMode = 'file';
  $('musicBtn').textContent = '♪ 本地音乐律动：开';
  $('musicBtn').classList.add('active');
  showToast(`已载入：${file.name} ♪`);
});

const freqData = new Uint8Array(128);
(function tickBeat() {
  requestAnimationFrame(tickBeat);
  if (document.hidden || blackGoldFinale.isOpen()) return;
  if (audioMode === 'off' && app.ctrl.beat < 0.001) return;
  let tBass = 0, tMid = 0, tTreble = 0;
  if ((audioMode === 'file' || audioMode === 'mic' || audioMode === 'tab') && analyser) {
    analyser.getByteFrequencyData(freqData);
    let bSum = 0, mSum = 0, hSum = 0;
    for (let i = 0; i < 7; i++) bSum += freqData[i];
    for (let i = 7; i < 28; i++) mSum += freqData[i];
    for (let i = 28; i < 68; i++) hSum += freqData[i];
    const gainBoost = audioMode === 'mic' ? 1.55 : 1.0;
    tBass = Math.min(1.25, Math.pow((bSum / (7 * 255)) * gainBoost, 1.1) * 1.7);
    tMid = Math.min(1.15, (mSum / (21 * 255)) * 1.6 * gainBoost);
    tTreble = Math.min(1.15, (hSum / (40 * 255)) * 1.8 * gainBoost);
  } else if (audioMode === 'box') {
    simEnergy.bass *= 0.945;
    simEnergy.mid *= 0.955;
    simEnergy.treble *= 0.93;
    tBass = simEnergy.bass;
    tMid = simEnergy.mid;
    tTreble = simEnergy.treble;
  }
  app.ctrl.bass += (tBass - app.ctrl.bass) * 0.22;
  app.ctrl.mid += (tMid - app.ctrl.mid) * 0.2;
  app.ctrl.treble += (tTreble - app.ctrl.treble) * 0.24;
  app.ctrl.beat = Math.min(1.1, app.ctrl.bass * 0.65 + app.ctrl.treble * 0.35);
})();

// 6. 接入防误触精准手势控制器
createGestureController({
  video: $('webcam'),
  camBox: $('camBox'),
  gestureBtn: $('gestureBtn'),
  gestureTag: $('gestureTag'),
  onToast: showToast,
  handlers: {
    isPhotoOpen: () => photoOpen,
    isFinaleOpen: () => blackGoldFinale.isOpen(),
    isTypingPaused: () => polaroidCard.classList.contains('flipped') || !wishModal.hidden,
    onCloseFinale: () => blackGoldFinale.close(),
    onCountdownStep: (step) => {
      if (step === 3) {
        shapeBeforeCountdown = app.activeShape;
        updateCountdownHud(3);
      } else if (step === 2) {
        updateCountdownHud(2);
      } else if (step === 1) {
        updateCountdownHud(1);
        setTimeout(() => updateCountdownHud(0), 600);
      } else {
        shapeBeforeCountdown = null;
        updateCountdownHud(0);
      }
    },
    onUnlockFinale: () => {
      const firstTime = !finaleUnlocked;
      finaleUnlocked = true;
      try { localStorage.setItem(FINALE_UNLOCK_KEY, '1'); } catch {}
      syncFinaleButton();
      showToast(firstTime ? '👑 3→2→1 暗号达成！已永久解锁「鎏金星河 · 圣夜织梦」✨' : '✨ 3→2→1 倒计时启动：进入「鎏金星河 · 圣夜织梦」');
      blackGoldFinale.open();
    },
    onPalmSteer: (delta) => { app.ctrl.targetRotY += delta; },
    onPinchPhoto: nextSequentialPhoto,
    onClosePhoto: closePolaroid,
    onGatherTree: () => selectShape('tree', '星钻圣诞树'),
    onScatterNebula: () => selectShape('nebula', '散落星云'),
    onFirework: () => {
      app.spawnFirework();
      setTimeout(() => app.spawnFirework(), 260);
      setTimeout(() => app.spawnFirework(), 540);
      showToast('左右高空盛大四层碎钻烟花绽放 ✺');
    },
    onDiamondRain: triggerRain,
    onAuroraRise: triggerAurora,
    onSanta: () => {
      app.triggerSanta();
      showToast('👍 点赞召唤：圣诞老人驾星光雪橇洒礼物来啦 🎅');
    },
    onToggleMusic: () => {
      $('musicBtn').click();
    },
    onCelebrate: triggerCelebrate,
    onCycleTheme: () => {
      curThemeIdx = (curThemeIdx + 1) % THEME_ORDER.length;
      const [key, name] = THEME_ORDER[curThemeIdx];
      selectTheme(key, `🤙 666 切换 · ${name}`);
    },
    onCycleShape: () => {
      curShapeIdx = (curShapeIdx + 1) % SHAPE_ORDER.length;
      const [key, name] = SHAPE_ORDER[curShapeIdx];
      selectShape(key, `3️⃣ 三指切换 · ${name}`);
    },
    onDiamondHeart: () => triggerHeartShow(true),
    onWishPray: () => {
      app.launchWishStar();
      showToast('🙏 双手合十许愿：碎钻流星正冲向树顶绽放烟花 ★');
    },
    onTwoHandZoom: (deltaSpan) => {
      app.ctrl.targetZoom = Math.max(15, Math.min(40, app.ctrl.targetZoom - deltaSpan * 46));
    },
  },
});
