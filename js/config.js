// 星钻圣诞树 · 四大珠宝色盘、桌面/手机自适应性能档、高密极细星沙与银河涟漪星海坐标生成器

export const TREE_BASE_Y = -5.4;
export const TREE_HEIGHT = 16.0;
export const TREE_BASE_R = 5.35;

export const IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
  || (typeof window !== 'undefined' && window.innerWidth <= 820 && 'ontouchstart' in window);

export const PERF = IS_MOBILE ? {
  mobile: true,
  dpr: Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 1.2),
  antialias: false,
  useBloom: false,
  glowBoost: 1.18,
  sizeBoost: 1.26,
  treeCount: 14000,
  seaCount: 13000,
  veilCount: 5500,
  veilMistMaxPx: 8.5,
  polarisCount: 240,
  snowCount: 520,
  fairyCount: 110,
  ornamentCount: 28,
  baseGiftCount: 10,
  crystalSnowCount: 22,
  heartCount: 520,
  auroraSegX: 28,
  leadPool: 450,
  rainPool: 1800,
  fwPool: 3600,
  fwScale: 0.55,
  meteorCount: 16,
  streamCount: 14,
  maxPhotoUploadDim: 1600,
} : {
  mobile: false,
  dpr: Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2),
  antialias: true,
  useBloom: true,
  glowBoost: 1.0,
  sizeBoost: 1.0,
  treeCount: 36000,
  seaCount: 38000,
  veilCount: 24000,
  veilMistMaxPx: 14.0,
  polarisCount: 480,
  snowCount: 1600,
  fairyCount: 190,
  ornamentCount: 44,
  baseGiftCount: 14,
  crystalSnowCount: 48,
  heartCount: 900,
  auroraSegX: 64,
  leadPool: 900,
  rainPool: 4800,
  fwPool: 9600,
  fwScale: 1.0,
  meteorCount: 26,
  streamCount: 24,
  maxPhotoUploadDim: 2048,
};

if (IS_MOBILE && typeof document !== 'undefined') {
  document.documentElement.classList.add('is-mobile');
}

export const THEMES = {
  silver: {
    name: '星海银钻',
    sceneBg: '#040b1c',
    bgTop: '#030816',
    bgMid: '#091834',
    bgBot: '#020610',
    accent: '#b0e2ff',
    titleGlow: 'rgba(150, 214, 255, 0.56)',
    // 饱和度调柔约 20%，保留清透冰银亮泽
    treeColors: ['#e8f6ff', '#b5e1ff', '#8dceff', '#74bdff', '#f2faff', '#9ed7ff', '#ffffff'],
    seaCrest: '#ebf7ff',
    seaMid: '#7bc0f7',
    seaDeep: '#224b8f',
    ribbonColor: '#e6f5ff',
    starTint: '#eef8ff',
    photoRim: '#b5e1ff',
  },
  champagne: {
    name: '香槟金钻',
    sceneBg: '#0b0906',
    bgTop: '#090704',
    bgMid: '#1c150c',
    bgBot: '#050402',
    accent: '#ffe394',
    titleGlow: 'rgba(255, 222, 128, 0.58)',
    // 饱和度调柔约 20%：高级轻奢淡香槟金钻，亮而不艳
    treeColors: ['#ffecb3', '#ffd97d', '#ffe59e', '#f2c86b', '#fff5d6', '#fad887', '#ffe8a8'],
    seaCrest: '#fff0bd',
    seaMid: '#e8bf68',
    seaDeep: '#664a1c',
    ribbonColor: '#ffefc2',
    starTint: '#ffe8a3',
    photoRim: '#ffe394',
  },
  rose: {
    name: '玫瑰粉钻',
    sceneBg: '#140811',
    bgTop: '#12070f',
    bgMid: '#260f21',
    bgBot: '#090308',
    accent: '#ffa3ce',
    titleGlow: 'rgba(255, 148, 202, 0.60)',
    // 饱和度调柔约 20%：柔嫩通透的樱花玫瑰粉钻，闪亮清雅
    treeColors: ['#ffa3cf', '#ff80ba', '#ffc2e0', '#ff91c5', '#ffe2f0', '#f78abf', '#ffb5d9'],
    seaCrest: '#ffcce5',
    seaMid: '#f282b8',
    seaDeep: '#6e244c',
    ribbonColor: '#ffc2e0',
    starTint: '#ffb5d9',
    photoRim: '#ffa3ce',
  },
  emerald: {
    name: '祖母绿夜',
    sceneBg: '#04110c',
    bgTop: '#030e0a',
    bgMid: '#08241a',
    bgBot: '#020705',
    accent: '#82f5c7',
    titleGlow: 'rgba(105, 240, 186, 0.58)',
    // 饱和度调柔约 20%：冰翠通透薄荷祖母绿钻
    treeColors: ['#7ef5c5', '#52e0a7', '#adffde', '#42d198', '#d6ffed', '#ffeba6', '#6eebba'],
    seaCrest: '#bdffe4',
    seaMid: '#4ed19c',
    seaDeep: '#15543c',
    ribbonColor: '#bdffe4',
    starTint: '#a3ffd9',
    photoRim: '#82f5c7',
  },
};

// 生成极细碎钻的 4 种目标形态 + 开场螺旋生长时间权重 births
export function buildTreeSandPositions(count) {
  const tree = new Float32Array(count * 3);
  const ring = new Float32Array(count * 3);
  const galaxy = new Float32Array(count * 3);
  const nebula = new Float32Array(count * 3);
  const births = new Float32Array(count);
  const heights = new Float32Array(count);
  const isAccent = new Float32Array(count);

  const spiralCount = Math.floor(count * 0.16);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    let h, rTree, angleTree;

    if (i < spiralCount) {
      // 16%：紧贴树身盘旋 5.5 圈的细密星沙光带
      const s = i / spiralCount;
      h = s * 0.985;
      const coneR = (1 - h) * TREE_BASE_R + 0.08;
      angleTree = h * Math.PI * 2 * 5.2 + (Math.random() - 0.5) * 0.24;
      rTree = coneR * (1.02 + (Math.random() - 0.5) * 0.06);
      isAccent[i] = Math.random() < 0.28 ? 1.0 : 0.35;
    } else {
      // 84%：按圆锥表面积均匀采样的极细碎钻（外亮壳 + 内深核，层次立体不糊白）
      h = 1.0 - Math.pow(Math.random(), 0.56);
      const coneR = (1 - h) * TREE_BASE_R + 0.05;
      const isShell = Math.random() < 0.78;
      const tierWave = 1.0 + 0.048 * Math.sin(h * Math.PI * 17.0);
      const shell = isShell ? (0.85 + Math.random() * 0.17) : (Math.sqrt(Math.random()) * 0.82);
      rTree = coneR * shell * tierWave;
      angleTree = Math.random() * Math.PI * 2;
      isAccent[i] = (isShell && Math.random() < 0.065) ? 1.0 : (isShell ? 0.25 : 0.05);
    }

    const yTree = TREE_BASE_Y + h * TREE_HEIGHT;
    tree[i3] = Math.cos(angleTree) * rTree;
    tree[i3 + 1] = yTree;
    tree[i3 + 2] = Math.sin(angleTree) * rTree;
    heights[i] = h;
    births[i] = Math.max(0.0, Math.min(0.99, h + (Math.random() - 0.5) * 0.042));

    // 2. 璀璨星环：双层倾斜土星钻环 + 星核
    if (i < count * 0.16) {
      const u = Math.random() * Math.PI * 2;
      const v = Math.acos(2 * Math.random() - 1);
      const rc = 0.9 + 1.8 * Math.cbrt(Math.random());
      ring[i3] = rc * Math.sin(v) * Math.cos(u);
      ring[i3 + 1] = rc * Math.cos(v) + 1.8;
      ring[i3 + 2] = rc * Math.sin(v) * Math.sin(u);
    } else {
      const a = Math.random() * Math.PI * 2;
      const band = Math.random() < 0.52 ? (4.8 + Math.random() * 2.2) : (7.6 + Math.random() * 2.8);
      const thick = (Math.random() - 0.5) * 0.45;
      const tilt = 0.42;
      const rx = Math.cos(a) * band;
      const rz = Math.sin(a) * band;
      ring[i3] = rx;
      ring[i3 + 1] = thick * Math.cos(tilt) - rz * Math.sin(tilt) + 1.8;
      ring[i3 + 2] = thick * Math.sin(tilt) + rz * Math.cos(tilt);
    }

    // 3. 银河漩涡：四悬臂星系
    const arm = i % 4;
    const radG = 0.6 + Math.pow(Math.random(), 0.72) * 11.2;
    const spin = radG * 0.58 + (arm * Math.PI) / 2;
    const sc = 0.3 + radG * 0.12;
    galaxy[i3] = Math.cos(spin) * radG + (Math.random() - 0.5) * sc;
    galaxy[i3 + 1] = (Math.random() - 0.5) * (1.7 * Math.exp(-radG * 0.22) + 0.28) + 1.5;
    galaxy[i3 + 2] = Math.sin(spin) * radG + (Math.random() - 0.5) * sc;

    // 4. 散落星云：悬浮璀璨穹顶
    const uN = Math.random() * Math.PI * 2;
    const vN = Math.acos(2 * Math.random() - 1);
    const rN = 3.5 + Math.pow(Math.random(), 0.68) * 9.5;
    nebula[i3] = rN * Math.sin(vN) * Math.cos(uN);
    nebula[i3 + 1] = rN * Math.cos(vN) * 0.78 + 1.8;
    nebula[i3 + 2] = rN * Math.sin(vN) * Math.sin(uN);
  }

  return { tree, ring, galaxy, nebula, births, heights, isAccent };
}

// 生成脚下浩瀚螺旋银河涟漪星海（26000 颗细沙，波峰晶亮、波谷深邃）
export function buildGalaxySea(count) {
  const positions = new Float32Array(count * 3);
  const radii = new Float32Array(count);
  const crestWeights = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const angle = Math.random() * Math.PI * 2;
    // 中心略密、外圈延展至 27 单位铺满宽屏底部
    let r = 1.15 + Math.pow(Math.random(), 0.74) * 25.5;
    // 将粒子自然聚拢到双臂螺旋涟漪波峰上，在波谷留出深蓝夜空暗纹
    const rawPhase = r * 1.52 - angle * 2.0;
    r += Math.cos(rawPhase) * 0.58;
    r = Math.max(0.95, r);

    const wavePhase = r * 1.52 - angle * 2.0;
    const crest = 0.5 + 0.5 * Math.sin(wavePhase);
    const y = TREE_BASE_Y - 0.18 + Math.sin(wavePhase) * 0.22 + (Math.random() - 0.5) * 0.12;

    positions[i3] = Math.cos(angle) * r;
    positions[i3 + 1] = y;
    positions[i3 + 2] = Math.sin(angle) * r;
    radii[i] = r;
    crestWeights[i] = crest;
    phases[i] = Math.random() * Math.PI * 2;
  }

  return { positions, radii, crestWeights, phases };
}

// 本地手记与心愿持久化
const NOTE_KEY = 'xinzuan_photo_notes_v1';
const WISH_KEY = 'xinzuan_wishes_v1';

export function loadPhotoNotes() {
  try { return JSON.parse(localStorage.getItem(NOTE_KEY) || '{}'); } catch { return {}; }
}
export function savePhotoNote(id, text) {
  const all = loadPhotoNotes();
  all[id] = text;
  localStorage.setItem(NOTE_KEY, JSON.stringify(all));
}
export function loadWishes() {
  try { return JSON.parse(localStorage.getItem(WISH_KEY) || '[]'); } catch { return []; }
}
export function saveWish(text) {
  const list = loadWishes();
  list.unshift({ text, at: new Date().toLocaleDateString('zh-CN') });
  localStorage.setItem(WISH_KEY, JSON.stringify(list.slice(0, 30)));
  return list.slice(0, 30);
}
