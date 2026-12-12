// 星钻圣诞树 · 极细星沙着色器、银河涟漪着色器与针芒北极星贴图
import * as THREE from 'three';
import { TREE_BASE_Y, TREE_HEIGHT, TREE_BASE_R } from './config.js';

// 1. 极细碎钻树身着色器（支持开场螺旋生长 uGrow 与落定星芒扫光 uSweep）
export const TREE_SAND_VERT = `
  attribute float aSize;
  attribute float aPhase;
  attribute float aBirth;
  attribute float aHeight;
  attribute float aAccent;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uGrow;
  uniform float uSweep;
  uniform float uBeat;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vAccent;
  varying float vFlash;

  void main() {
    vColor = color;
    vAccent = aAccent;

    // 领航星盘旋飞过当前高度时，粒子从星轨柔和展开并闪过一抹生机微光
    float reveal = smoothstep(aBirth - 0.045, aBirth + 0.025, uGrow);
    float birthPop = sin(clamp((uGrow - (aBirth - 0.045)) / 0.09, 0.0, 1.0) * 3.14159);
    vec3 pos = position;
    if (reveal < 0.999) {
      float swirl = (1.0 - reveal) * 1.4;
      float cs = cos(swirl), sn = sin(swirl);
      pos.xz = mat2(cs, -sn, sn, cs) * (pos.xz * (0.35 + 0.65 * reveal));
      pos.y -= (1.0 - reveal) * 0.45;
    }

    // 落定瞬间从树顶滑落树底的柔和光波
    float sweepBand = exp(-pow((aHeight - (1.0 - uSweep)) * 7.5, 2.0)) * step(0.001, uSweep) * step(uSweep, 1.15);

    float twinkle = 0.55 + 0.45 * sin(uTime * (1.8 + aAccent * 2.8) + aPhase);
    float glint = pow(max(0.0, sin(uTime * (2.4 + aAccent * 3.8) + aPhase * 1.7)), 12.0);
    vFlash = clamp(glint * (0.45 + 0.9 * aAccent) + birthPop * 0.65 + sweepBand * 0.75 + uBeat * 0.3, 0.0, 1.25);
    vAlpha = reveal * clamp(0.56 + 0.42 * twinkle + vFlash * 0.35, 0.0, 0.98);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float maxPx = aAccent > 0.7 ? 15.0 : 5.8;
    float baseSz = aSize * (0.94 + 0.36 * twinkle + vFlash * 0.38) * uPixelRatio;
    gl_PointSize = reveal > 0.005 ? clamp(baseSz * (24.0 / max(1.0, -mvPos.z)), 1.35, maxPx) : 0.0;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const TREE_SAND_FRAG = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vAccent;
  varying float vFlash;

  void main() {
    if (vAlpha < 0.01) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    // 极细星沙核心 + 仅在亮点钻上显露的纤细十字星芒
    float core = exp(-d * d * 34.0);
    float crossH = exp(-abs(uv.y) * 44.0) * exp(-abs(uv.x) * 6.0);
    float crossV = exp(-abs(uv.x) * 44.0) * exp(-abs(uv.y) * 6.0);
    float rays = (crossH + crossV) * smoothstep(0.55, 1.0, vAccent) * (0.35 + 0.65 * vFlash);

    float shape = clamp(core + rays * 0.96, 0.0, 1.0);
    // 柔和淡雅高光钻色（比上版柔化约 20% 饱和度，保持璀璨亮度）
    vec3 col = mix(vColor, vec3(1.0), clamp(core * 0.24 + vFlash * 0.28, 0.0, 0.58));
    col *= (1.04 + 0.38 * vFlash);
    gl_FragColor = vec4(col, shape * vAlpha);
  }
`;

// 2. 脚下银河涟漪星海着色器（支持三频实时音乐律动波浪翻涌 + 开场中心旋转绽开）
export const SEA_VERT = `
  attribute float aRadius;
  attribute float aCrest;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSeaReveal;
  uniform float uPulseR;
  uniform float uBass;
  uniform float uMid;
  uniform float uTreble;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vAudioGlow;

  void main() {
    vColor = color;
    vec3 pos = position;
    float ang = atan(pos.z, pos.x);
    // 严格锁稳圣诞树内部（半径 <= 6.0 绝不翻滚），只在树外围银河海浪里细腻优雅地波动！
    float outerSea = smoothstep(5.8, 9.2, aRadius);
    float baseRipple = sin(aRadius * 1.52 - uTime * 1.15 + aPhase * 0.2) * 0.14;
    float bassWave = sin(aRadius * 1.35 - uTime * 3.1) * uBass * 0.48 * outerSea;
    float midWave = sin(aRadius * 1.05 - ang * 2.0 - uTime * 2.4) * uMid * 0.30 * outerSea;
    float trebleSpark = sin(aRadius * 2.4 + aPhase + uTime * 4.2) * uTreble * 0.14 * outerSea;
    pos.y += baseRipple + bassWave + midWave + trebleSpark;

    // 银河由中心漩涡慢慢旋转绽开，前锋带一抹银白苏醒柔光
    float revealEdge = uSeaReveal * 28.5;
    float revealed = smoothstep(aRadius - 3.2, aRadius + 0.6, revealEdge);
    float swirlAngle = (1.0 - revealed) * 1.15;
    float cs = cos(swirlAngle), sn = sin(swirlAngle);
    pos.xz = mat2(cs, -sn, sn, cs) * (pos.xz * (0.62 + 0.38 * revealed));
    float wakeGlow = exp(-pow((aRadius - revealEdge) * 0.65, 2.0)) * step(0.02, uSeaReveal) * step(uSeaReveal, 0.99);

    float radialFade = 1.0 - smoothstep(16.0, 27.5, aRadius);
    float centerHollow = smoothstep(0.55, 1.65, aRadius);
    float pulse = exp(-pow((aRadius - uPulseR) * 0.55, 2.0)) * step(0.1, uPulseR) * step(uPulseR, 27.0);
    float twinkle = 0.65 + 0.35 * sin(uTime * 1.7 + aPhase);
    float audioLift = outerSea * clamp((max(0.0, bassWave) * 0.65 + max(0.0, midWave) * 0.5 + uTreble * 0.35), 0.0, 0.85);
    vAudioGlow = audioLift;

    vAlpha = revealed * radialFade * centerHollow * clamp((0.42 + 0.58 * aCrest) * twinkle + pulse * 0.48 + wakeGlow * 0.55 + audioLift * 0.35, 0.0, 1.0);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float sz = (1.95 + aCrest * 2.3 + pulse * 1.2 + wakeGlow * 1.4 + audioLift * 1.4) * uPixelRatio;
    gl_PointSize = revealed > 0.01 ? clamp(sz * (25.0 / max(1.0, -mvPos.z)), 1.35, 5.8) : 0.0;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const SEA_FRAG = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vAudioGlow;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 28.0);
    vec3 col = mix(vColor, vec3(1.0), clamp(vAudioGlow * 0.25, 0.0, 0.4)) * (1.1 + vAudioGlow * 0.35);
    gl_FragColor = vec4(col, core * vAlpha);
  }
`;

// 3. 高清精绘纤细多芒北极星贴图（参考图同款长短锐利银白针芒，绝不糊成胖球）
export function createNeedleStarTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2, cy = size / 2;

  // 柔和星核光晕
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 130);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.14, 'rgba(235,248,255,0.85)');
  glow.addColorStop(0.38, 'rgba(185,225,255,0.22)');
  glow.addColorStop(1, 'rgba(150,210,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  const drawRay = (angle, len, width, alpha) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.45, `rgba(235,248,255,${alpha * 0.65})`);
    g.addColorStop(1, 'rgba(200,235,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -width);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, width);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // 4 道修长主芒 + 4 道对角中芒 + 8 道纤细长短针芒
  for (let i = 0; i < 4; i++) drawRay((i * Math.PI) / 2, i % 2 === 1 ? 245 : 215, 5.2, 0.98);
  for (let i = 0; i < 4; i++) drawRay((i * Math.PI) / 2 + Math.PI / 4, 168, 3.6, 0.85);
  for (let i = 0; i < 8; i++) drawRay((i * Math.PI) / 4 + Math.PI / 8, 120 + (i % 2) * 32, 2.2, 0.62);

  // 晶莹纯白中心钻点
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 22);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.6, 'rgba(255,255,255,0.92)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// 4. 柔和圆润飘雪贴图
export function createSoftDotTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// 5. 沿树身盘旋而上的极细流光银丝曲线点集（开场跟着领航星一寸寸画出来）
export function buildSpiralRibbonGeometry(turns, phaseOffset, radiusScale, steps = 420) {
  const pts = new Float32Array((steps + 1) * 3);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const h = t * 0.99;
    const y = TREE_BASE_Y + h * TREE_HEIGHT;
    const r = ((1 - h) * TREE_BASE_R + 0.08) * radiusScale;
    const a = t * Math.PI * 2 * turns + phaseOffset;
    pts[i * 3] = Math.cos(a) * r;
    pts[i * 3 + 1] = y;
    pts[i * 3 + 2] = Math.sin(a) * r;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  return geo;
}
