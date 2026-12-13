// 鎏金星河 · 圣夜织梦 — Black-Gold Crystal Master 18s 终章模块（WebGL2 1.5x HDR 超采样）
import { IS_MOBILE } from './config.js';

const AUDIO_SRC = './assets/sakura-tears.mp3';

function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const smootherstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
function spring(x, w = 11.0, z = 0.86) {
  if (x <= 0) return 0;
  const wd = w * Math.sqrt(Math.max(0.0001, 1 - z * z));
  return 1 - Math.exp(-z * w * x) * (Math.cos(wd * x) + (z * w / wd) * Math.sin(wd * x));
}

function perspective(fov, aspect, near, far) {
  const f = 1.0 / Math.tan(fov / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function lookAt(eye, center, up) {
  let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
  let l = Math.hypot(zx, zy, zz);
  zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz);
  xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function mulMat(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

const FLOOR_Y = -2.65;
const BASE_Y = -1.52;
const TREE_H = 4.66;
const MAX_R = 3.08;
const TOP_Y = BASE_Y + TREE_H + 0.24; // +3.38
const TIERS = 9;

function treeProfileR(u) {
  return Math.pow(Math.max(0.0, 1.0 - u * 0.96), 1.58) * MAX_R + 0.12;
}

function getCamera(t, aspect = 16 / 9) {
  let angle, radius, camY, lookX = 0, lookY = 0, bank = 0, fov = 45;
  const lookZ = 0;

  if (t < 2.5) {
    if (t < 1.0) {
      const p = smootherstep(0.0, 1.0, t);
      angle = lerp(-0.45, 0.0, p);
      radius = lerp(10.6, 6.4, p);
      camY = lerp(2.15, -0.55, p);
      lookY = lerp(0.15, -2.35, p);
      bank = lerp(-0.04, 0.0, p);
      fov = lerp(45, 48, p);
    } else {
      const p = smootherstep(0.0, 1.0, (t - 1.0) / 1.5);
      angle = lerp(0.0, 0.35, p);
      radius = lerp(6.4, 4.15, p);
      camY = lerp(-0.55, -2.22, p);
      lookY = lerp(-2.35, -1.25, p);
      bank = lerp(0.0, -0.055, p);
      fov = lerp(48, 62, p);
    }
  } else if (t < 8.0) {
    const p = (t - 2.5) / 5.5;
    const pFastSlow = 1.0 - Math.pow(1.0 - p, 1.85);
    angle = 0.35 + pFastSlow * (Math.PI * 1.5);
    radius = lerp(4.15, 4.95, Math.sin(p * Math.PI)) * (1.0 - p * 0.16);
    const waveY = BASE_Y + pFastSlow * TREE_H;
    lookY = lerp(-1.25, waveY - 0.15, smoothstep(0.0, 0.18, p));
    camY = lerp(-2.22, Math.min(2.05, waveY - 1.38), smoothstep(0.0, 0.92, pFastSlow));
    bank = -0.072 * Math.sin(p * Math.PI);
    fov = lerp(62, 50, pFastSlow);
  } else if (t < 13.0) {
    const p = (t - 8.0) / 5.0;
    const pull = 1.0 - Math.exp(-(t - 8.0) * 2.8);
    const pe = smootherstep(0.0, 1.0, p);
    angle = 5.062389 + p * 1.32 + 0.12 * Math.sin(p * Math.PI);
    radius = lerp(3.55, 11.4, pull) - 0.45 * Math.sin(p * Math.PI);
    camY = lerp(2.15, 0.35, pe) + 0.45 * Math.sin(p * Math.PI);
    lookY = lerp(3.30, -0.35, 1.0 - Math.exp(-(t - 8.0) * 2.2));
    bank = 0.036 * Math.sin(p * Math.PI);
    fov = lerp(50, 44, pe) + Math.exp(-(t - 8.0) * 4.5) * 6.0;
  } else {
    const dt = t - 13.0;
    const g = smootherstep(0.0, 1.65, dt);
    const drift = (dt / 5.0) * 0.20;
    angle = lerp(6.382389, 6.2831853 + 0.18, g) + drift;
    radius = lerp(11.4, 11.1, g) - (dt / 5.0) * 0.25;
    camY = lerp(0.35, 0.28, g) + Math.sin(dt * 0.50) * 0.06;
    lookX = lerp(0.0, -1.58, g);
    lookY = lerp(-0.35, -0.32, g);
    bank = 0.0;
    fov = 44;
  }

  // 自适应当前屏幕纵横比：16:9 保持原版构图，窄屏/竖屏自动拉远并居中防止左右裁切
  const narrow = clamp((1.48 - aspect) / (1.48 - 0.46), 0.0, 1.0);
  const radiusScale = lerp(1.0, 1.88, Math.pow(narrow, 0.84));
  const lookXScale = clamp((aspect - 1.15) / (16 / 9 - 1.15), 0.0, 1.0);
  const portraitFactor = clamp((1.05 - aspect) / 0.55, 0.0, 1.0);
  const lateBlend = smoothstep(8.0, 13.5, t);

  radius *= radiusScale;
  lookX *= lookXScale;
  lookY += portraitFactor * lateBlend * 1.15;
  camY += portraitFactor * lateBlend * 0.42;

  let shakeX = 0, shakeY = 0;
  if (t >= 1.0 && t < 1.55) {
    const d = t - 1.0;
    const amp = Math.exp(-d * 9.0) * 0.16;
    shakeX += Math.sin(d * 62.0) * amp;
    shakeY += Math.cos(d * 74.0) * amp;
  }
  if (t >= 8.0 && t < 8.65) {
    const d = t - 8.0;
    const amp = Math.exp(-d * 7.8) * 0.18;
    shakeX += Math.sin(d * 56.0) * amp;
    shakeY += Math.cos(d * 68.0) * amp;
  }

  const eye = [
    Math.sin(angle) * radius + lookX + shakeX,
    Math.max(FLOOR_Y + 0.30, camY + shakeY),
    Math.cos(angle) * radius,
  ];
  const center = [lookX, lookY, lookZ];
  const up = [Math.sin(bank), Math.cos(bank), 0];
  const pointBoost = Math.pow(radiusScale, 0.72);
  return { eye, center, up, fov, lookX, pointBoost };
}

function buildParticleBuffers(densityScale) {
  const rng = mulberry32(20261225);
  const positions = [];
  const colors = [];
  const metas = [];
  const scaleCount = (n) => Math.max(1, Math.round(n * densityScale));

  function pushP(x, y, z, r, g, b, size, kind, aux) {
    positions.push(x, y, z);
    colors.push(r, g, b);
    metas.push(size, rng(), kind, aux);
  }

  // Layer 1 (Kind 0): 9-tier arching crystal pine boughs & V-needles
  for (let tIdx = 0; tIdx < TIERS; tIdx++) {
    const uTier = tIdx / (TIERS - 0.55);
    const tierMaxR = treeProfileR(uTier);
    const branchCount = Math.max(8, Math.round(26 - uTier * 18));
    const tierWeight = Math.pow(1.0 - uTier * 0.78, 1.50);
    const ptsPerBranch = scaleCount(Math.max(700, Math.round(4700 * tierWeight)));
    const tierY0 = BASE_Y + uTier * TREE_H + 0.20 * (1.0 - uTier);

    for (let bIdx = 0; bIdx < branchCount; bIdx++) {
      const baseAng = (bIdx / branchCount) * Math.PI * 2 + tIdx * 0.618 * Math.PI + (rng() - 0.5) * 0.10;
      const bLen = tierMaxR * (0.94 + rng() * 0.14);
      const swirlSweep = 0.44 + rng() * 0.14;

      for (let k = 0; k < ptsPerBranch; k++) {
        const s = Math.pow(rng(), 0.68);
        const rad = 0.06 + s * bLen;
        const ang = baseAng + s * swirlSweep;
        const catenaryDrop = (-0.42 * Math.sin(s * Math.PI * 0.78) + 0.11 * Math.pow(s, 3.0)) * (1.0 - uTier * 0.52);
        const bx = Math.cos(ang) * rad;
        const bz = Math.sin(ang) * rad;
        const by = tierY0 + catenaryDrop;

        const tx = Math.cos(ang), tz = Math.sin(ang);
        const sx = -tz, sz = tx;

        const isSpine = k < ptsPerBranch * 0.42;
        let px, py, pz, cr, cg, cb, szP;

        if (isSpine) {
          const crestSpread = (0.030 + 0.072 * Math.sin(s * Math.PI)) * (1.0 - uTier * 0.45);
          const jitter = (rng() - 0.5) * crestSpread;
          px = bx + sx * jitter;
          pz = bz + sz * jitter;
          py = by + 0.045 + (rng() - 0.5) * 0.032;

          const spRoll = rng();
          if (s > 0.42 && spRoll < 0.50) {
            const lav = rng() < 0.48;
            cr = lav ? 0.90 : 1.00;
            cg = lav ? 0.80 : 0.98;
            cb = 1.00;
          } else if (spRoll < 0.70) {
            cr = 1.00; cg = 0.95; cb = 0.88;
          } else if (spRoll < 0.82) {
            cr = 1.00; cg = 0.78; cb = 0.26;
          } else if (spRoll < 0.93) {
            cr = 1.00; cg = 0.42; cb = 0.78;
          } else {
            cr = 0.30; cg = 0.78; cb = 1.00;
          }
          const tipBoost = 1.16 + 0.42 * Math.pow(s, 1.4);
          cr *= tipBoost; cg *= tipBoost; cb *= tipBoost;
          szP = 0.020 + rng() * 0.039 * (0.72 + 0.48 * s);
        } else {
          const sideSign = (k % 2 === 0) ? 1.0 : -1.0;
          const needleLen = (0.11 + 0.32 * Math.sin(s * Math.PI * 0.90 + 0.14)) * (1.0 - uTier * 0.48);
          const nFrac = Math.pow(rng(), 0.68);
          const fwd = nFrac * needleLen * 0.56;
          const lat = sideSign * nFrac * needleLen * 0.86;
          const vDrop = -nFrac * needleLen * 0.34 + (rng() - 0.5) * 0.038;

          px = bx + tx * fwd + sx * lat;
          pz = bz + tz * fwd + sz * lat;
          py = by + vDrop;

          const shade = 0.60 + 0.40 * (1.0 - nFrac * 0.42);
          const cRoll = rng();
          if (nFrac > 0.74 && cRoll < 0.40) {
            cr = 0.94; cg = 0.84; cb = 1.00;
          } else if (cRoll < 0.40) {
            cr = 1.00; cg = 0.72 + rng() * 0.16; cb = 0.18 + rng() * 0.16;
          } else if (cRoll < 0.60) {
            cr = 1.00; cg = 0.94; cb = 0.82;
          } else if (cRoll < 0.76) {
            cr = 1.00; cg = 0.38 + rng() * 0.18; cb = 0.74 + rng() * 0.14;
          } else if (cRoll < 0.84) {
            cr = 0.84; cg = 0.46; cb = 1.00;
          } else if (cRoll < 0.92) {
            cr = 0.24; cg = 0.72; cb = 1.00;
          } else if (cRoll < 0.97) {
            cr = 0.24; cg = 0.96; cb = 0.78;
          } else {
            cr = 1.00; cg = 0.48; cb = 0.28;
          }
          cr *= shade; cg *= shade; cb *= shade;
          szP = 0.015 + rng() * 0.030;
        }
        const uNorm = clamp((py - BASE_Y) / TREE_H, 0.005, 0.995);
        pushP(px, py, pz, cr, cg, cb, szP, 0.0, uNorm);
      }
    }
  }

  // Layer 1B (Kind 0 Interior Filler)
  const fillerCount = scaleCount(110000);
  for (let i = 0; i < fillerCount; i++) {
    const u = Math.pow(rng(), 1.48) * 0.88 + 0.02;
    const maxAtU = treeProfileR(u);
    const rFrac = 0.14 + 0.62 * Math.sqrt(rng());
    const rad = maxAtU * rFrac;
    const whorlArm = i % 7;
    const theta = (whorlArm / 7) * Math.PI * 2 + u * 9.5 + (rng() - 0.5) * 0.78;
    const droop = -0.18 * rFrac * (1.0 - u * 0.5);
    const px = Math.cos(theta) * rad;
    const pz = Math.sin(theta) * rad;
    const py = BASE_Y + u * TREE_H + droop + (rng() - 0.5) * 0.18;

    const depthShade = 0.52 + 0.32 * rFrac;
    const cp = rng();
    let cr, cg, cb;
    if (cp < 0.44) { cr = 1.00; cg = 0.70 + rng() * 0.14; cb = 0.18 + rng() * 0.12; }
    else if (cp < 0.64) { cr = 1.00; cg = 0.40 + rng() * 0.16; cb = 0.76 + rng() * 0.12; }
    else if (cp < 0.80) { cr = 0.24; cg = 0.72; cb = 1.00; }
    else if (cp < 0.92) { cr = 1.00; cg = 0.92; cb = 0.82; }
    else { cr = 0.84; cg = 0.48; cb = 1.00; }
    pushP(px, py, pz, cr * depthShade, cg * depthShade, cb * depthShade, 0.017 + rng() * 0.029, 0.0, clamp(u, 0.01, 0.96));
  }

  // Layer 2 (Kind 1): Quad-braided spiral garlands
  const nPerStrand = scaleCount(18000);
  for (let strand = 0; strand < 4; strand++) {
    const offset = strand * (Math.PI * 0.5);
    for (let i = 0; i < nPerStrand; i++) {
      const u = i / nPerStrand;
      const turns = 4.5;
      const theta = u * turns * Math.PI * 2 + offset;
      const tierWave = Math.sin(u * TIERS * Math.PI * 2);
      const scatter = Math.pow(rng(), 2.1) * 0.105 * (rng() < 0.5 ? -1 : 1);
      const rad = treeProfileR(u) * (1.03 + 0.05 * tierWave) + scatter;
      const y = BASE_Y + u * TREE_H + tierWave * 0.045 + (rng() - 0.5) * 0.050;
      const ph = (strand + rng() * 0.96) / 4.0;
      positions.push(Math.cos(theta) * rad, y, Math.sin(theta) * rad);
      const jewelSpark = rng();
      if (jewelSpark < 0.14) {
        const j = Math.floor(rng() * 4);
        if (j === 0) colors.push(0.32, 0.80, 1.0);
        else if (j === 1) colors.push(1.0, 0.40, 0.76);
        else if (j === 2) colors.push(0.84, 0.48, 1.0);
        else colors.push(0.28, 0.96, 0.80);
      } else if (strand === 0) colors.push(1.0, 0.98, 1.0);
      else if (strand === 1) colors.push(0.86, 0.76, 1.0);
      else if (strand === 2) colors.push(1.0, 0.78 + rng() * 0.16, 0.24);
      else colors.push(0.76, 0.90, 1.0);
      metas.push(0.018 + rng() * 0.034, ph, 1.0, u);
    }
  }

  // Layer 3 (Kind 2): Swarovski diamond starbursts
  for (let i = 0; i < 310; i++) {
    const isHero = i < 64;
    const tIdx = Math.floor(Math.pow(rng(), 1.42) * TIERS);
    const uTier = tIdx / (TIERS - 0.55);
    const u = clamp(uTier + (rng() - 0.5) * 0.042, 0.02, 0.94);
    const theta = rng() * Math.PI * 2;
    const rad = treeProfileR(u) * (0.95 + rng() * 0.13);
    const pal = i % 10;
    let r, g, b;
    if (pal === 0 || pal === 3) { r = 1.00; g = 0.38; b = 0.76; }
    else if (pal === 5 || pal === 8) { r = 1.00; g = 0.58; b = 0.86; }
    else if (pal === 1 || pal === 6) { r = 1.00; g = 0.99; b = 1.00; }
    else if (pal === 2 || pal === 7) { r = 1.00; g = 0.82; b = 0.28; }
    else if (pal === 4) { r = 0.30; g = 0.80; b = 1.00; }
    else { r = 0.88; g = 0.64; b = 1.00; }
    const sz = isHero
      ? (0.44 + Math.pow(rng(), 1.38) * 0.34)
      : (0.17 + Math.pow(rng(), 1.75) * 0.25);
    pushP(Math.cos(theta) * rad, BASE_Y + u * TREE_H, Math.sin(theta) * rad, r, g, b, sz, 2.0, u);
  }

  // Layer 4 (Kind 3): Star-sea floor pearls
  const seaCount = scaleCount(62000);
  const seaCoreCut = Math.round(seaCount * (44000 / 62000));
  for (let i = 0; i < seaCount; i++) {
    let dist, theta, bandType = 0;
    if (i < seaCoreCut) {
      dist = Math.min(13.0, Math.sqrt(-Math.log(1.0 - rng() * 0.996)) * 3.15);
      theta = rng() * Math.PI * 2;
      const swirlVal = Math.sin(theta * 2.0 + dist * 1.28);
      bandType = (swirlVal + (rng() - 0.5) * 0.26) > -0.04 ? 1 : 0;
    } else {
      const arm = i % 4;
      dist = Math.min(13.2, 0.55 + Math.sqrt(-Math.log(1.0 - rng() * 0.994)) * 3.85);
      theta = arm * (Math.PI * 0.5) + dist * 0.66 + (rng() - 0.5) * (0.62 + dist * 0.09);
      bandType = (arm % 2 === 0) ? 1 : 0;
    }
    const fade = Math.max(0.20, Math.exp(-dist * 0.130));
    const cPick = rng();
    let cr, cg, cb;
    if (bandType === 1) {
      if (cPick < 0.46) { cr = 0.08; cg = 0.46; cb = 1.00; }
      else if (cPick < 0.78) { cr = 0.22; cg = 0.78; cb = 1.00; }
      else if (cPick < 0.90) { cr = 0.78; cg = 0.92; cb = 1.00; }
      else { cr = 1.00; cg = 0.48; cb = 0.82; }
    } else {
      if (cPick < 0.60) { cr = 1.00; cg = 0.76; cb = 0.22; }
      else if (cPick < 0.84) { cr = 1.00; cg = 0.95; cb = 0.86; }
      else if (cPick < 0.94) { cr = 0.22; cg = 0.72; cb = 1.00; }
      else { cr = 1.00; cg = 0.46; cb = 0.80; }
    }
    pushP(
      Math.cos(theta) * dist,
      FLOOR_Y,
      Math.sin(theta) * dist,
      cr * fade, cg * fade, cb * fade,
      0.044 + rng() * 0.068, 3.0, dist
    );
  }

  // Layer 5 (Kind 4): Cosmos orbs & bokeh
  for (let i = 0; i < 110; i++) {
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    const rr = 17.5 + rng() * 13.5;
    const cp = rng();
    let cr, cg, cb;
    if (cp < 0.38) { cr = 1.0; cg = 0.84; cb = 0.42; }
    else if (cp < 0.72) { cr = 0.34; cg = 0.80; cb = 1.0; }
    else if (cp < 0.88) { cr = 1.0; cg = 0.54; cb = 0.84; }
    else { cr = 1.0; cg = 0.97; cb = 0.95; }
    pushP(
      rr * Math.sin(ph) * Math.cos(th),
      Math.abs(rr * Math.cos(ph)) - 2.0,
      rr * Math.sin(ph) * Math.sin(th),
      cr, cg, cb, 0.085 + rng() * 0.115, 4.0, 0.82
    );
  }
  for (let i = 0; i < 135; i++) {
    const sz = 0.095 + rng() * 0.145;
    const cp = rng();
    let cr, cg, cb;
    if (cp < 0.42) { cr = 1.0; cg = 0.82; cb = 0.34; }
    else if (cp < 0.74) { cr = 0.28; cg = 0.78; cb = 1.0; }
    else if (cp < 0.90) { cr = 1.0; cg = 0.50; cb = 0.82; }
    else { cr = 1.0; cg = 0.97; cb = 0.92; }
    pushP(
      (rng() - 0.5) * 21.0, (rng() - 0.5) * 13.5, (rng() - 0.5) * 16.5,
      cr, cg, cb, sz, 4.0, rng() * 0.55
    );
  }

  // Layer 6 (Kind 5): 8-point crown star & astrolabe rings
  pushP(0, TOP_Y, 0, 1.0, 0.99, 0.96, 1.72, 5.0, 0.99);
  pushP(0, TOP_Y, 0, 1.0, 0.82, 0.34, 0.98, 5.0, 0.99);
  pushP(0, TOP_Y, 0, 0.56, 0.90, 1.00, 0.58, 5.0, 0.99);
  for (let i = 0; i < 640; i++) {
    const a = (i / 640) * Math.PI * 2;
    const rad = 0.32 + (rng() - 0.5) * 0.024;
    const isIce = i % 6 === 0;
    pushP(
      Math.cos(a) * rad, TOP_Y + Math.sin(a) * rad, (rng() - 0.5) * 0.04,
      isIce ? 0.62 : 1.00, isIce ? 0.92 : 0.96, isIce ? 1.00 : 0.90,
      0.025 + rng() * 0.024, 5.0, 0.98
    );
  }
  for (let ring = 0; ring < 3; ring++) {
    const rad = 0.48 + ring * 0.21;
    const nPts = 720;
    for (let i = 0; i < nPts; i++) {
      const a = (i / nPts) * Math.PI * 2;
      const isJewel = i % 60 === 0;
      const cp = rng();
      let cr, cg, cb;
      if (ring === 1) {
        if (isJewel) { cr = 0.78; cg = 0.97; cb = 1.00; }
        else if (cp < 0.65) { cr = 0.22; cg = 0.84; cb = 1.00; }
        else { cr = 0.42; cg = 0.92; cb = 1.00; }
      } else {
        if (isJewel) { cr = 1.00; cg = 0.98; cb = 0.92; }
        else if (cp < 0.32) { cr = 1.00; cg = 0.95; cb = 0.86; }
        else { cr = 1.00; cg = 0.79; cb = 0.26; }
      }
      pushP(
        Math.cos(a) * rad, TOP_Y + (rng() - 0.5) * 0.026, Math.sin(a) * rad,
        cr, cg, cb,
        isJewel ? (0.046 + rng() * 0.026) : (0.025 + rng() * 0.025), 5.0, (ring + 0.25) / 3.0
      );
    }
  }

  // Layer 7 (Kind 6): Opening converging astrolabe star-rings
  const ringRailCount = scaleCount(7600);
  const ringWakeCount = scaleCount(2600);
  for (let ring = 0; ring < 3; ring++) {
    for (let i = 0; i < ringRailCount; i++) {
      const a = (i / ringRailCount) * Math.PI * 2 + (rng() - 0.5) * 0.003;
      const subBand = i % 5;
      const railOffset = (subBand === 0) ? 0.0 : (subBand === 1 ? 0.042 : (subBand === 2 ? -0.042 : (rng() - 0.5) * 0.058));
      const rad = 1.0 + railOffset + (rng() - 0.5) * 0.014;
      const yJit = (rng() - 0.5) * (subBand < 3 ? 0.018 : 0.048);
      const cp = rng();
      let cr, cg, cb;
      if (cp < 0.46) { cr = 1.00; cg = 0.78; cb = 0.24; }
      else if (cp < 0.74) { cr = 1.00; cg = 0.97; cb = 0.92; }
      else if (cp < 0.84) { cr = 0.88; cg = 0.66; cb = 1.00; }
      else if (cp < 0.92) { cr = 0.34; cg = 0.84; cb = 1.00; }
      else { cr = 1.00; cg = 0.44; cb = 0.78; }
      pushP(
        Math.cos(a) * rad, yJit, Math.sin(a) * rad,
        cr, cg, cb, 0.025 + rng() * 0.032,
        6.0, ((ring + rng() * 0.58) / 3.0) * 0.92
      );
    }
    for (let i = 0; i < ringWakeCount; i++) {
      const a = rng() * Math.PI * 2;
      const rad = 1.0 + (rng() - 0.42) * 0.18;
      const yJit = (rng() - 0.5) * 0.13;
      const cp = rng();
      const cr = cp < 0.52 ? 1.0 : (cp < 0.78 ? 0.86 : 0.38);
      const cg = cp < 0.52 ? 0.82 : (cp < 0.78 ? 0.70 : 0.84);
      const cb = cp < 0.52 ? 0.28 : 1.0;
      pushP(
        Math.cos(a) * rad, yJit, Math.sin(a) * rad,
        cr, cg, cb, 0.022 + rng() * 0.032,
        6.0, ((ring + 0.64 + rng() * 0.18) / 3.0) * 0.92
      );
    }
    for (let n = 0; n < 12; n++) {
      const a0 = (n / 12) * Math.PI * 2;
      for (let j = 0; j < 50; j++) {
        const isRadialSpike = j % 2 === 0;
        const s = rng() - 0.5;
        const a = a0 + (isRadialSpike ? s * 0.006 : s * 0.024);
        const rad = 1.0 + (isRadialSpike ? s * 0.11 : s * 0.012);
        const yJit = (rng() - 0.5) * 0.018;
        const isJewel = n % 2 === 1;
        const cr = isJewel ? (ring === 0 ? 1.0 : (ring === 1 ? 0.36 : 0.88)) : 1.0;
        const cg = isJewel ? (ring === 0 ? 0.46 : (ring === 1 ? 0.86 : 0.64)) : 0.98;
        const cb = isJewel ? (ring === 0 ? 0.78 : 1.0) : 0.90;
        pushP(
          Math.cos(a) * rad, yJit, Math.sin(a) * rad,
          cr, cg, cb, 0.020 + rng() * 0.032,
          6.0, ((ring + 0.86 + rng() * 0.12) / 3.0) * 0.92
        );
      }
    }
  }
  const coreSingularityCount = scaleCount(3600);
  for (let i = 0; i < coreSingularityCount; i++) {
    const u = rng() * 2 - 1;
    const th = rng() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const rr = Math.pow(rng(), 0.75);
    const cp = rng();
    const cr = cp < 0.55 ? 1.0 : (cp < 0.82 ? 1.0 : 0.84);
    const cg = cp < 0.55 ? 0.84 : (cp < 0.82 ? 0.98 : 0.78);
    const cb = cp < 0.55 ? 0.30 : (cp < 0.82 ? 0.92 : 1.0);
    pushP(s * Math.cos(th) * rr, u * rr * 0.65, s * Math.sin(th) * rr, cr, cg, cb, 0.022 + rng() * 0.036, 6.0, 0.96);
  }

  // Layer 8 (Kind 7): Shockwaves & 8.0s crown supernova
  const shock1Count = scaleCount(14000);
  for (let i = 0; i < shock1Count; i++) {
    const a = rng() * Math.PI * 2;
    const sub = rng();
    const cp = rng();
    let cr, cg, cb;
    if (cp < 0.48) { cr = 1.00; cg = 0.80; cb = 0.26; }
    else if (cp < 0.78) { cr = 1.00; cg = 0.97; cb = 0.90; }
    else if (cp < 0.88) { cr = 0.88; cg = 0.72; cb = 1.00; }
    else if (cp < 0.95) { cr = 0.38; cg = 0.84; cb = 1.00; }
    else { cr = 1.00; cg = 0.48; cb = 0.78; }
    pushP(Math.cos(a), (rng() - 0.5) * 0.44, Math.sin(a), cr, cg, cb, 0.024 + rng() * 0.038, 7.0, sub * 0.44);
  }
  const haloRingCount = scaleCount(5500);
  for (let i = 0; i < haloRingCount; i++) {
    const a = rng() * Math.PI * 2;
    const tilt = (i < haloRingCount * 0.5)
      ? Math.sin(a) * 0.24 + (rng() - 0.5) * 0.14
      : Math.cos(a) * -0.44 + (rng() - 0.5) * 0.14;
    const dx = Math.cos(a), dy = tilt, dz = Math.sin(a);
    const cp = rng();
    let cr, cg, cb;
    if (cp < 0.45) { cr = 1.00; cg = 0.82; cb = 0.26; }
    else if (cp < 0.74) { cr = 1.00; cg = 0.98; cb = 0.94; }
    else if (cp < 0.87) { cr = 1.00; cg = 0.46; cb = 0.80; }
    else { cr = 0.34; cg = 0.82; cb = 1.00; }
    pushP(dx, dy, dz, cr, cg, cb, 0.062 + rng() * 0.086, 7.0, 0.56);
  }
  const novaSphereCount = scaleCount(7500);
  for (let i = 0; i < novaSphereCount; i++) {
    const u = rng() * 2 - 1;
    const th = rng() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dx = s * Math.cos(th), dy = u, dz = s * Math.sin(th);
    const cp = rng();
    let cr, cg, cb;
    if (cp < 0.36) { cr = 1.00; cg = 0.80; cb = 0.24; }
    else if (cp < 0.62) { cr = 1.00; cg = 0.97; cb = 0.92; }
    else if (cp < 0.78) { cr = 1.00; cg = 0.42; cb = 0.78; }
    else if (cp < 0.90) { cr = 0.30; cg = 0.82; cb = 1.00; }
    else { cr = 0.86; cg = 0.56; cb = 1.00; }
    pushP(dx, dy, dz, cr, cg, cb, 0.062 + rng() * 0.094, 7.0, 0.74);
  }
  const novaRayCount = scaleCount(1000);
  for (let rIdx = 0; rIdx < novaRayCount; rIdx++) {
    const u = rng() * 2 - 1;
    const th = rng() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dx = s * Math.cos(th), dy = u * 0.82 + 0.14, dz = s * Math.sin(th);
    const rayPhase = rng();
    const cp = rng();
    let cr, cg, cb;
    if (cp < 0.40) { cr = 1.00; cg = 0.82; cb = 0.26; }
    else if (cp < 0.66) { cr = 1.00; cg = 0.98; cb = 0.94; }
    else if (cp < 0.82) { cr = 1.00; cg = 0.44; cb = 0.78; }
    else if (cp < 0.92) { cr = 0.32; cg = 0.84; cb = 1.00; }
    else { cr = 0.86; cg = 0.56; cb = 1.00; }
    for (let seg = 0; seg < 8; seg++) {
      const lag = seg / 8.0;
      positions.push(dx, dy, dz);
      colors.push(cr, cg, cb);
      metas.push(0.052 + (1.0 - lag) * 0.068, rayPhase, 7.0, 0.842 + lag * 0.152);
    }
  }

  // Layer 9 (Kind 8): Background fireworks
  const fwRays = scaleCount(300);
  for (let fw = 0; fw < 4; fw++) {
    const perRay = 10;
    for (let rIdx = 0; rIdx < fwRays; rIdx++) {
      const u = rng() * 2 - 1;
      const th = rng() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const dx = s * Math.cos(th), dy = u, dz = s * Math.sin(th);
      const pal = (fw + rIdx) % 5;
      let cr, cg, cb;
      if (pal === 0) { cr = 1.00; cg = 0.82; cb = 0.26; }
      else if (pal === 1) { cr = 1.00; cg = 0.97; cb = 0.92; }
      else if (pal === 2) { cr = 1.00; cg = 0.46; cb = 0.78; }
      else if (pal === 3) { cr = 0.36; cg = 0.84; cb = 1.00; }
      else { cr = 0.86; cg = 0.56; cb = 1.00; }
      for (let k = 0; k < perRay; k++) {
        const lag = k / perRay;
        pushP(dx, dy, dz, cr, cg, cb, 0.056 + (1.0 - lag) * 0.068, 8.0, (fw + lag * 0.95) / 4.0);
      }
    }
  }

  // Layer 10 (Kind 9): Sculpted bronze-gold trunk & roots
  const trunkH = 2.08;
  const trunkCount = scaleCount(15000);
  const rootCutoff = Math.round(trunkCount * (4200 / 15000));
  for (let i = 0; i < trunkCount; i++) {
    const v = i < rootCutoff ? Math.pow(rng(), 1.80) * 0.38 : Math.pow(rng(), 0.90);
    const y = FLOOR_Y + v * trunkH;
    const th = rng() * Math.PI * 2;
    const rootFlare = 0.78 * Math.pow(1.0 - v, 2.25) * (0.76 + 0.40 * Math.cos(th * 5.0 + v * 1.8));
    const barkFlute = 0.92 + 0.09 * Math.cos(th * 11.0 + v * 6.0);
    const coreTaper = 1.0 - v * 0.52;
    const outerR = (0.42 * coreTaper + rootFlare) * barkFlute;
    const radialFill = rng() < 0.86 ? (0.74 + 0.26 * rng()) : rng() * 0.74;
    const rad = outerR * radialFill;
    const x = Math.cos(th) * rad, z = Math.sin(th) * rad;

    const veinCheck = Math.abs(Math.sin((th + v * 2.5) * 1.5));
    let r, g, b;
    if (veinCheck < 0.19 && radialFill > 0.80) {
      r = 1.00; g = 0.94; b = 0.58;
    } else if (rng() < 0.68) {
      r = 0.90; g = 0.45 + rng() * 0.14; b = 0.08 + rng() * 0.06;
    } else {
      r = 1.00; g = 0.68 + rng() * 0.14; b = 0.16;
    }
    pushP(x, y, z, r, g, b, (veinCheck < 0.19 ? 0.028 : 0.023) + rng() * 0.032, 9.0, v);
  }

  // Layer 11 (Kind 10): Cascading falling starlight
  const dropStreams = scaleCount(2200);
  const crownStreams = Math.round(dropStreams * 0.1);
  for (let sIdx = 0; sIdx < dropStreams; sIdx++) {
    const fromCrown = sIdx < crownStreams;
    const u = fromCrown ? (0.94 + rng() * 0.06) : (0.04 + Math.pow(rng(), 0.76) * 0.92);
    const th = rng() * Math.PI * 2;
    const outerR = fromCrown ? (0.18 + rng() * 0.48) : (treeProfileR(u) * (0.94 + rng() * 0.16));
    const sx = Math.cos(th) * outerR;
    const sz = Math.sin(th) * outerR;
    const sy = fromCrown ? (TOP_Y - 0.04) : (BASE_Y + u * TREE_H - 0.04);

    const isPearl = rng() < 0.42;
    const cr = 1.0;
    const cg = isPearl ? 0.97 : (0.80 + rng() * 0.14);
    const cb = isPearl ? 0.90 : (0.26 + rng() * 0.14);
    const streamPhase = rng();
    const baseSz = 0.026 + rng() * 0.036;
    for (let seg = 0; seg < 8; seg++) {
      positions.push(sx, sy, sz);
      colors.push(cr, cg, cb);
      metas.push(baseSz, streamPhase, 10.0, (seg + clamp(u, 0.01, 0.98) * 0.98) / 8.0);
    }
  }

  // Layer 12 (Kind 11): Volumetric inner stardust puffs
  const mistCount = scaleCount(12000);
  for (let i = 0; i < mistCount; i++) {
    const u = Math.pow(rng(), 1.38) * 0.88 + 0.02;
    const rad = treeProfileR(u) * (0.06 + 0.56 * Math.sqrt(rng()));
    const th = rng() * Math.PI * 2;
    const px = Math.cos(th) * rad;
    const pz = Math.sin(th) * rad;
    const py = BASE_Y + u * TREE_H + (rng() - 0.5) * 0.24;
    const cp = rng();
    let cr, cg, cb;
    if (cp < 0.48) { cr = 1.00; cg = 0.74; cb = 0.26; }
    else if (cp < 0.74) { cr = 1.00; cg = 0.46; cb = 0.80; }
    else if (cp < 0.92) { cr = 0.22; cg = 0.68; cb = 1.00; }
    else { cr = 0.86; cg = 0.64; cb = 1.00; }
    pushP(px, py, pz, cr, cg, cb, 0.24 + rng() * 0.26, 11.0, clamp(u, 0.01, 0.96));
  }

  // Layer 13 (Kind 12): Heart-core celestial energy helix
  const helixPerStrand = scaleCount(12000);
  for (let strand = 0; strand < 2; strand++) {
    const isBlue = strand === 1;
    for (let i = 0; i < helixPerStrand; i++) {
      const u = i / helixPerStrand;
      const y = (FLOOR_Y + 0.85) + u * (TOP_Y - FLOOR_Y - 0.95);
      const turns = 4.2;
      const th = u * turns * Math.PI * 2 + strand * Math.PI;
      const coreR = (0.34 * Math.pow(1.0 - u * 0.72, 0.85) + 0.04) * (0.72 + 0.56 * rng());
      const scatter = Math.pow(rng(), 1.8) * 0.14 * (rng() < 0.5 ? -1 : 1);
      const rad = Math.max(0.02, coreR + scatter);
      const px = Math.cos(th) * rad;
      const pz = Math.sin(th) * rad;
      const py = y + (rng() - 0.5) * 0.08;
      let cr, cg, cb;
      if (isBlue) {
        const bPick = rng();
        if (bPick < 0.55) { cr = 0.18; cg = 0.78; cb = 1.00; }
        else if (bPick < 0.85) { cr = 0.08; cg = 0.52; cb = 1.00; }
        else { cr = 0.76; cg = 0.94; cb = 1.00; }
      } else {
        const gPick = rng();
        if (gPick < 0.62) { cr = 1.00; cg = 0.80; cb = 0.26; }
        else if (gPick < 0.84) { cr = 1.00; cg = 0.48; cb = 0.82; }
        else { cr = 1.00; cg = 0.97; cb = 0.90; }
      }
      pushP(px, py, pz, cr, cg, cb, 0.020 + rng() * 0.034, 12.0, clamp(u, 0.01, 0.99));
    }
  }

  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    metas: new Float32Array(metas),
    count: positions.length / 3,
  };
}

const BG_VS = `#version 300 es
  layout(location=0) in vec2 p; out vec2 uv;
  void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }
`;

const BG_FS = `#version 300 es
  precision highp float;
  in vec2 uv; out vec4 fragColor;
  uniform float uTime;
  uniform vec2 uCenterUV;
  uniform float uEnergy;
  uniform float uFlash;
  uniform float uAspect;
  uniform float uPortrait;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  vec2 hash2(vec2 p){
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453123);
  }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
    for(int i = 0; i < 6; i++){
      v += a * noise(p);
      p = m * p * 2.06;
      a *= 0.5;
    }
    return v;
  }
  vec3 starLayer(vec2 suv, float scale, float density, float timeSeed, float mwBoost) {
    vec2 g = suv * scale;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 rnd = hash2(id + timeSeed);
    float h = hash(id * 1.37 + timeSeed * 3.1);
    float thresh = clamp(density * (1.0 + mwBoost * 0.65), 0.0, 0.14);
    if (h > thresh) return vec3(0.0);
    vec2 d = f - (rnd - 0.5) * 0.68;
    float dist2 = dot(d, d);
    float dist = sqrt(dist2);
    float sizeVar = 0.95 + pow(fract(h * 17.3), 1.6) * 1.35;
    float core = exp(-dist2 * (58.0 / (sizeVar * sizeVar)));
    float halo = exp(-dist * (9.5 / sizeVar)) * 0.34;
    float tw = 0.68 + 0.32 * sin(uTime * (1.8 + rnd.x * 3.2) + rnd.y * 62.8);
    vec3 scol = (rnd.x < 0.36) ? vec3(0.55, 0.84, 1.00)
              : (rnd.x < 0.68) ? vec3(1.00, 0.86, 0.48)
              : (rnd.x < 0.86) ? vec3(1.00, 0.97, 0.94)
              :                  vec3(1.00, 0.56, 0.84);
    float bright = (0.35 + pow(fract(h * 53.7), 1.9) * 1.25) * tw;
    return scol * (core + halo) * bright;
  }

  void main(){
    vec2 p = uv - uCenterUV;
    p.x *= uAspect;
    float r = length(p);
    vec3 col = vec3(0.00014, 0.00022, 0.00055);

    vec2 mwP = uv - vec2(0.50, 0.54);
    mwP.x *= uAspect;
    float cA = 0.8910, sA = -0.4540;
    vec2 rP = vec2(cA * mwP.x - sA * mwP.y, sA * mwP.x + cA * mwP.y);

    vec2 warp = vec2(
      fbm(rP * vec2(2.2, 3.8) + vec2(0.0, uTime * 0.002)),
      fbm(rP * vec2(2.9, 5.1) + vec2(4.3, -1.2))
    ) - 0.5;
    vec2 wP = rP + warp * 0.28;

    float spineWave = sin(wP.x * 1.45 + 0.4) * 0.065;
    float bandDist = abs(wP.y - spineWave);
    float bandEnv = exp(-bandDist * bandDist * 38.0);
    float wideEnv = exp(-bandDist * bandDist * 16.5);

    float nBlueMacro = fbm(wP * vec2(2.8, 5.4) + vec2(uTime * 0.003, 0.0));
    float nBlueClump = fbm(wP * vec2(7.4, 13.5) - vec2(uTime * 0.002, 1.8));
    float riftNoise  = fbm(wP * vec2(4.6, 11.5) + vec2(3.7, -0.9));
    float dustRift   = smoothstep(0.32, 0.62, riftNoise) * exp(-abs(wP.y - spineWave * 0.8) * 11.5);

    float blueCloud = pow(clamp((nBlueMacro * 0.72 + nBlueClump * 0.52) - 0.50, 0.0, 1.0), 2.05);
    float blueCarved = blueCloud * (1.0 - 0.90 * dustRift);

    vec2 gP = wP + vec2(0.45, -0.10) + warp * 0.14;
    float goldBandDist = abs(gP.y + sin(gP.x * 1.75 - 0.6) * 0.10);
    float goldEnv = exp(-goldBandDist * goldBandDist * 28.0);
    float nGold1 = fbm(gP * vec2(3.0, 5.8) + vec2(7.2, -2.4 + uTime * 0.002));
    float nGold2 = fbm(gP * vec2(8.2, 14.5) - vec2(1.9, 3.1));
    float goldCloud = pow(clamp((nGold1 * 0.74 + nGold2 * 0.50) - 0.52, 0.0, 1.0), 2.10);
    float goldCarved = goldCloud * (1.0 - 0.85 * dustRift);

    vec3 deepRoyalBlue  = vec3(0.0040, 0.0160, 0.0700);
    vec3 sapphireBlue   = vec3(0.0290, 0.0900, 0.2480);
    vec3 iceBlueWisp    = vec3(0.0760, 0.1720, 0.3400);

    vec3 deepBronzeGold = vec3(0.0420, 0.0260, 0.0050);
    vec3 amberGoldWisp  = vec3(0.1680, 0.1100, 0.0210);
    vec3 champGoldCore  = vec3(0.2800, 0.2050, 0.0580);

    float skyMask = smoothstep(0.16, 0.34, uv.y);
    float edgeVoid = 1.0 - smoothstep(0.55, 1.05, length((uv - vec2(0.54, 0.52)) * vec2(1.15, 1.0)));
    float mwVis = (0.36 + 0.64 * uEnergy) * skyMask * (0.25 + 0.75 * edgeVoid);
    float leftTitleGuard = 1.0 - 0.85 * (1.0 - smoothstep(0.14, 0.42, uv.x)) * smoothstep(0.38, 0.62, uv.y);
    float topTitleGuard = 1.0 - 0.82 * smoothstep(0.58, 0.88, uv.y);
    float titleGuard = mix(leftTitleGuard, topTitleGuard, uPortrait);
    float mwFactor = mwVis * titleGuard;

    col += deepRoyalBlue * wideEnv * (0.18 + 1.05 * blueCloud) * mwFactor;
    col += sapphireBlue * bandEnv * blueCarved * 1.45 * mwFactor;
    col += iceBlueWisp * bandEnv * pow(blueCarved, 1.80) * 1.35 * mwFactor;

    col += deepBronzeGold * goldEnv * (0.14 + 1.05 * goldCloud) * mwFactor;
    col += amberGoldWisp * goldEnv * goldCarved * 1.35 * mwFactor;
    col += champGoldCore * goldEnv * pow(goldCarved, 1.75) * 1.25 * mwFactor;

    float mwStarDensity = clamp((bandEnv * blueCarved + goldEnv * goldCarved) * 1.2 * mwFactor, 0.0, 0.8);
    vec2 starUV = vec2(uv.x * uAspect, uv.y) + vec2(uTime * 0.0012, 0.0);
    vec3 stars = starLayer(starUV, 21.0, 0.011, 1.7, mwStarDensity) * 0.72;
    col += stars * skyMask * (0.45 + 0.55 * uEnergy);

    if (uv.y < 0.24) {
      float refFade = smoothstep(0.0, 0.24, uv.y) * (1.0 - smoothstep(0.18, 0.24, uv.y)) * 0.28;
      col += (deepRoyalBlue * 0.70 + deepBronzeGold * 0.35) * refFade * mwVis;
    }

    col += vec3(0.014, 0.010, 0.008) * exp(-r * 3.2) * (0.12 + 0.88 * uEnergy);
    col += vec3(0.28, 0.20, 0.08) * exp(-r * 3.4) * uFlash;
    fragColor = vec4(col, 1.0);
  }
`;

const PART_VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec3 aCol;
  layout(location=2) in vec4 aMeta;
  uniform mat4 uVP;
  uniform float uTime;
  uniform float uPointScale;
  uniform float uBeatPulse;
  uniform float uReflect;
  out vec3 vCol;
  out float vKind;
  out float vAlpha;

  float sstep(float e0, float e1, float x){
    float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }
  float springVal(float x, float w, float z){
    if (x <= 0.0) return 0.0;
    float wd = w * sqrt(max(0.001, 1.0 - z * z));
    return 1.0 - exp(-z * w * x) * (cos(wd * x) + (z * w / wd) * sin(wd * x));
  }
  vec2 rot2(vec2 v, float a){
    float c = cos(a), s = sin(a);
    return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
  }

  void main() {
    vec3 pos = aPos;
    vec3 col = aCol;
    float sz = aMeta.x;
    float phase = aMeta.y;
    float kind = aMeta.z;
    float aux = aMeta.w;
    float alpha = 1.0;

    const float floorY = -2.65;
    const float baseY = -1.52;
    const float treeH = 4.66;
    const float topY = baseY + treeH + 0.24;

    if (uReflect < 0.0 && ((kind > 2.5 && kind < 4.5) || (kind > 10.5 && kind < 11.5))) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
      vAlpha = 0.0; vCol = vec3(0.0); vKind = kind; return;
    }

    float pWeave = clamp((uTime - 2.50) / 5.42, 0.0, 1.0);
    float weaveU = 1.0 - pow(1.0 - pWeave, 1.85);

    float waveGlow = 0.0;
    if (uTime >= 8.0) {
      float barLocal = mod(uTime - 8.0, 2.048);
      float waveU = barLocal * 0.85;
      float uNorm = clamp((pos.y - baseY) / treeH, 0.0, 1.0);
      waveGlow = exp(-pow((uNorm - waveU) * 7.2, 2.0)) * (1.0 - sstep(1.25, 1.9, barLocal));
    }

    if (kind < 0.5) {
      float u = aux;
      float tBirth = 2.52 + (1.0 - pow(max(0.0, 1.0 - u), 1.0 / 1.85)) * 5.38;
      float age = uTime - tBirth;
      if (age <= 0.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 0.0; return;
      }
      float bloom = max(0.0, springVal(age, 14.5, 0.56));
      float settle = clamp(age / 0.68, 0.0, 1.0);
      float inv = 1.0 - (1.0 - pow(1.0 - settle, 3.0));
      pos.xz = rot2(pos.xz * (0.28 + 0.72 * bloom), uTime * 0.36 + inv * 2.2);
      pos.y += inv * (-0.32 + sin(phase * 18.0) * 0.16);

      float birthFlash = exp(-age * 4.5);
      float glint = (phase > 0.78) ? pow(0.5 + 0.5 * sin(uTime * 8.6 + phase * 190.0), 7.0) * 2.8 : 0.0;
      col = mix(col, vec3(1.0, 0.97, 1.0), clamp(birthFlash * 0.82 + glint * 0.58 + waveGlow * 0.52, 0.0, 1.0));
      float tw = 0.58 + 0.42 * sin(uTime * (3.6 + phase * 4.2) + phase * 92.0);
      float apexTame = 1.0 - 0.28 * sstep(0.74, 0.98, u);
      float skirtBoost = (0.092 + 0.132 * pow(1.0 - u, 1.35)) * apexTame;
      col = pow(col, vec3(1.16)) * (skirtBoost + birthFlash * 0.36 + waveGlow * 0.28 + glint * 0.48);
      alpha = sstep(0.0, 0.10, age) * tw;
      sz *= (0.86 + 0.14 * (1.0 - u) + 0.36 * birthFlash + 0.20 * waveGlow + glint * 0.44);
    } else if (kind < 1.5) {
      float u = aux;
      float strand = floor(phase * 4.0);
      if (uTime < 2.48) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 1.0; return;
      }
      float visible = sstep(u - 0.025, u + 0.015, weaveU);
      if (visible <= 0.001) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 1.0; return;
      }
      float ang = uTime * 0.46 + (strand - 1.5) * 0.08 * sin(uTime * 0.8);
      pos.xz = rot2(pos.xz, ang);
      pos.y += sin(uTime * 2.8 + u * 20.0 + strand * 1.6) * 0.032;

      float headDist = abs(u - weaveU);
      float headGlow = (uTime < 8.35) ? exp(-headDist * 22.0) * (1.0 - sstep(7.95, 8.35, uTime)) : 0.0;
      if (headGlow > 0.08 && uTime < 8.05) {
        float spray = fract(phase * 37.0) * headGlow;
        pos.xz *= (1.0 + spray * 0.20);
        pos.y -= spray * 0.14;
      }
      float flowSpark = 0.65 + 0.75 * pow(0.5 + 0.5 * sin(u * 26.0 - uTime * 6.0 + strand * 1.6), 3.0);
      col = mix(col, vec3(1.0, 0.99, 0.96), headGlow * 0.90);
      col = pow(col, vec3(1.22)) * (0.18 * flowSpark + headGlow * 1.65 + waveGlow * 0.46);
      alpha = visible * (0.76 + 0.24 * sin(uTime * 5.4 + phase * 62.0));
      sz *= (0.96 + headGlow * 1.35 + waveGlow * 0.24);
    } else if (kind < 2.5) {
      float u = aux;
      float tBirth = 2.66 + (1.0 - pow(max(0.0, 1.0 - u), 1.0 / 1.85)) * 5.24;
      float age = uTime - tBirth;
      if (age <= 0.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 2.0; return;
      }
      float pop = max(0.0, springVal(age, 18.0, 0.48));
      pos.xz = rot2(pos.xz, uTime * 0.36);
      float beatGlow = 1.0 + uBeatPulse * 0.58 + waveGlow * 1.15;
      float tw = 0.58 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (3.8 + phase * 4.5) + phase * 55.0), 2.0);
      col = pow(col, vec3(1.14)) * 2.05 * beatGlow;
      alpha = min(1.0, age * 6.0) * tw;
      sz *= pop * (0.92 + 0.36 * tw + uBeatPulse * 0.18);
    } else if (kind < 3.5) {
      float rDist = length(pos.xz);
      float wakeR = max(0.0, (uTime - 0.96) * 7.2);
      float wake = sstep(rDist - 0.65, rDist + 0.15, wakeR);
      float preDust = exp(-rDist * 0.55) * 0.08;
      float vis = max(preDust, wake);

      float angSpd = 0.08 + 0.45 / (rDist + 0.85);
      pos.xz = rot2(pos.xz, uTime * angSpd * 0.28);

      float swell = sin(rDist * 2.1 - uTime * 2.9) * 0.095 + cos(rDist * 3.8 + pos.x * 0.6 - uTime * 2.1) * 0.042;
      swell *= smoothstep(0.35, 1.8, rDist) * (0.75 + 0.45 * uBeatPulse);

      float ringPhase = mod(max(0.0, uTime - 1.0), 2.048);
      float rWave = ringPhase * 4.6;
      float ringGlow = (uTime >= 1.0) ? exp(-pow((rDist - rWave) * 2.6, 2.0)) * (1.0 - sstep(1.35, 2.04, ringPhase)) : 0.0;
      float imp1 = (uTime > 1.0 && uTime < 3.8) ? exp(-pow((rDist - (uTime - 1.0) * 4.5) * 2.2, 2.0)) * exp(-(uTime - 1.0) * 0.78) : 0.0;
      float imp2 = (uTime > 8.0 && uTime < 11.5) ? exp(-pow((rDist - (uTime - 8.0) * 4.8) * 1.9, 2.0)) * exp(-(uTime - 8.0) * 0.70) : 0.0;
      float totalRing = clamp(ringGlow * 0.85 + imp1 * 1.65 + imp2 * 1.75, 0.0, 2.2);

      pos.y = floorY + swell + totalRing * 0.16;

      float crest = smoothstep(-0.02, 0.11, swell);
      float innerCarpet = exp(-rDist * 0.38);
      float trunkPool = exp(-rDist * 1.15);
      float trunkContrast = 0.52 + 0.48 * sstep(0.25, 1.55, rDist);
      vec3 rippleTint = mix(vec3(0.45, 0.88, 1.0), vec3(1.0, 0.90, 0.58), 0.5 + 0.5 * sin(rDist * 1.8 - uTime * 2.2));
      col = mix(col, rippleTint, clamp(crest * 0.14 + innerCarpet * 0.06 + totalRing * 0.62, 0.0, 1.0));
      col = pow(col, vec3(1.16)) * (0.30 + innerCarpet * 0.18 + trunkPool * 0.05 + crest * 0.24 + totalRing * 1.05) * trunkContrast;
      alpha = vis * (0.78 + 0.22 * sin(uTime * 3.4 + phase * 58.0));
      sz *= (1.14 + innerCarpet * 0.16 + crest * 0.24 + totalRing * 0.58);
    } else if (kind < 4.5) {
      if (aux > 0.65) {
        float isBelt = step(0.90, aux);
        float tw = 0.45 + 0.55 * sin(uTime * (2.2 + phase * 3.8) + phase * 90.0);
        col = pow(col, vec3(1.25)) * (isBelt > 0.5 ? 0.58 : 0.52);
        alpha = tw * (isBelt > 0.5 ? (0.42 + 0.58 * sstep(1.2, 4.5, uTime)) : 1.0);
      } else {
        float fallSpd = 0.22 + aux * 0.55;
        pos.y = mod(pos.y - uTime * fallSpd + 6.5, 13.0) - 6.5;
        pos.x += sin(uTime * 0.68 + phase * 12.0) * 0.36;
        pos.z += cos(uTime * 0.58 + phase * 9.0) * 0.30;
        float snowVis = 0.14 + 0.35 * sstep(2.5, 6.5, uTime) + 0.52 * sstep(7.9, 8.6, uTime);
        col = pow(col, vec3(1.32)) * 0.24;
        alpha = snowVis * (0.60 + 0.40 * sin(uTime * 2.2 + phase * 30.0));
      }
    } else if (kind < 5.5) {
      float isCore = step(0.95, aux);
      float preGlow = sstep(7.25, 8.0, uTime) * 0.35;
      float ignite = (uTime >= 8.0) ? springVal(uTime - 8.0, 15.0, 0.42) : 0.0;
      float burstFlash = (uTime >= 8.0) ? exp(-(uTime - 8.0) * 3.2) * 2.0 : 0.0;
      float vis = max(preGlow, ignite);
      if (vis <= 0.005) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 5.0; return;
      }
      vec3 rel = pos - vec3(0.0, topY, 0.0);
      if (isCore < 0.5) {
        float ringIdx = floor(aux * 3.0);
        float spin = uTime * (1.45 + ringIdx * 0.60) * (ringIdx == 1.0 ? -1.0 : 1.0);
        rel.xz = rot2(rel.xz, spin);
        if (ringIdx < 0.5) rel.xy = rot2(rel.xy, 0.52);
        else if (ringIdx < 1.5) rel.yz = rot2(rel.yz, -0.66);
        else { rel.xy = rot2(rel.xy, -0.44); rel.yz = rot2(rel.yz, 0.48); }
        rel *= (0.45 + 0.55 * ignite + burstFlash * 0.30);
      }
      pos = vec3(0.0, topY, 0.0) + rel;
      float pulse = 1.0 + uBeatPulse * 0.35 + burstFlash;
      col = pow(col, vec3(1.18)) * (isCore > 0.5 ? 2.35 : 1.18) * pulse;
      alpha = vis * (0.88 + 0.16 * sin(uTime * 5.5 + phase * 20.0));
      sz *= (0.45 + 0.55 * vis) * (1.0 + burstFlash * 0.50 + uBeatPulse * 0.12);
    } else if (kind < 6.5) {
      if (uTime > 1.62) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 6.0; return;
      }
      float p = clamp(uTime / 1.00, 0.0, 1.0);
      vec3 centerP = vec3(0.0, mix(0.22, floorY + 0.18, pow(p, 1.6)), 0.0);
      float hotCore = exp(-abs(uTime - 1.0) * 8.5);
      float fadeIn = sstep(0.0, 0.10, uTime);
      float fadeOut = 1.0 - sstep(1.02, 1.58, uTime);

      if (aux >= 0.92) {
        float subR = (uTime <= 1.0)
          ? (0.28 + (1.0 - p) * 1.15 + sin(uTime * 9.0 + phase * 18.0) * 0.08)
          : (0.20 + (uTime - 1.0) * 16.5);
        vec3 rp = aPos * subR;
        rp.xz = rot2(rp.xz, uTime * (5.2 + p * 8.0) + phase * 6.28);
        rp.xy = rot2(rp.xy, uTime * 3.1);
        pos = centerP + rp;
        col = mix(col, vec3(1.0, 0.98, 0.92), hotCore * 0.85);
        col = pow(col, vec3(1.16)) * (1.85 + hotCore * 3.4);
        alpha = fadeIn * fadeOut * (0.78 + 0.25 * sin(uTime * 14.0 + phase * 70.0));
        sz *= (1.18 + hotCore * 0.95);
      } else {
        float ringNorm = aux / 0.92;
        float ringIdx = floor(ringNorm * 3.0);
        float subFrac = fract(ringNorm * 3.0);
        float isNode = step(0.84, subFrac);
        float isWake = step(0.62, subFrac) * (1.0 - isNode);
        float wakeLag = isWake * fract(phase * 17.3) * 0.20;
        float tEff = max(0.0, uTime - wakeLag);
        float pEff = clamp(tEff / 1.00, 0.0, 1.0);
        float shEff = 1.0 - pow(pEff, 2.05);

        float radiusScale = (tEff <= 1.0)
          ? (0.08 + shEff * (3.35 + ringIdx * 0.82))
          : (0.08 + (tEff - 1.0) * 15.2 * (0.82 + ringIdx * 0.25));

        float spinSpd = 2.4 + pEff * 6.8;
        vec3 rp = aPos * radiusScale;
        rp.xz = rot2(rp.xz, tEff * spinSpd * (ringIdx == 1.0 ? -1.0 : 1.0) + ringIdx * 1.05);
        if (ringIdx < 0.5) rp.xy = rot2(rp.xy, 0.42 + tEff * 1.25);
        else if (ringIdx < 1.5) rp.yz = rot2(rp.yz, -0.58 - tEff * 1.45);
        else { rp.xy = rot2(rp.xy, -0.75 + tEff * 1.65); rp.yz = rot2(rp.yz, 0.35); }
        pos = centerP + rp;

        col = mix(col, vec3(1.0, 0.98, 0.92), hotCore * 0.82 + isNode * 0.45);
        col = pow(col, vec3(1.18)) * (isWake > 0.5 ? 1.15 : (1.95 + isNode * 1.45)) * (1.0 + hotCore * 1.65);
        alpha = fadeIn * fadeOut * (isWake > 0.5 ? 0.68 : 0.94) * (0.80 + 0.22 * sin(uTime * 13.0 + phase * 64.0));
        sz *= (1.22 + hotCore * 0.78 + isNode * 0.88 - isWake * 0.22);
      }
    } else if (kind < 7.5) {
      if (aux < 0.45) {
        float dt = uTime - 1.00;
        if (dt <= 0.0 || dt > 3.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
          vAlpha = 0.0; vCol = vec3(0.0); vKind = 7.0; return;
        }
        float ringK = floor((aux / 0.45) * 3.0);
        float spd = 1.30 - ringK * 0.24;
        float rad = (1.0 - exp(-dt * 2.5)) * 8.2 * spd + dt * 1.45 * spd;
        vec3 dir = normalize(vec3(aPos.x, 0.0, aPos.z) + vec3(0.0001));
        pos = vec3(dir.x * rad, floorY + 0.08 + ringK * 0.10 + aPos.y * (0.22 + dt * 0.28), dir.z * rad);
        float fade = sstep(0.0, 0.05, dt) * (1.0 - sstep(1.15, 2.95, dt));
        col = pow(col, vec3(1.22)) * 1.55 * fade;
        alpha = fade * (0.82 + 0.24 * sin(uTime * 10.0 + phase * 40.0));
        sz *= (1.22 - 0.50 * sstep(0.0, 2.8, dt));
      } else if (aux >= 0.84) {
        float trailLag = (aux - 0.84) / 0.16;
        float dt = uTime - 8.00 - trailLag * 0.22;
        if (dt <= 0.0 || dt > 4.6) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
          vAlpha = 0.0; vCol = vec3(0.0); vKind = 7.0; return;
        }
        float speed = 0.72 + phase * 0.95;
        float rad = (1.0 - exp(-dt * 2.5)) * 10.5 * speed + dt * 1.35 * speed;
        vec3 dir = aPos;
        dir.xz = rot2(dir.xz, dt * 0.34);
        pos = vec3(0.0, topY, 0.0) + dir * rad;
        pos.y -= dt * dt * 0.26;
        float fade = sstep(0.0, 0.04, dt) * (1.0 - sstep(1.6, 4.5, dt));
        float tailFade = pow(1.0 - trailLag, 1.25);
        float sparkle = 0.72 + 0.55 * sin(uTime * 15.0 + phase * 96.0);
        col = mix(col, vec3(1.0, 0.98, 0.94), (1.0 - trailLag) * 0.38);
        col = pow(col, vec3(1.14)) * 1.55 * fade * tailFade * sparkle;
        alpha = fade * tailFade;
        sz *= (1.48 - 0.60 * trailLag) * (1.0 - 0.36 * sstep(0.8, 4.4, dt));
      } else {
        float isRing = step(aux, 0.66);
        float dt = uTime - 8.00;
        if (dt <= 0.0 || dt > 5.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
          vAlpha = 0.0; vCol = vec3(0.0); vKind = 7.0; return;
        }
        float speed = (isRing > 0.5) ? (0.88 + phase * 0.42) : (0.50 + phase * 1.25);
        float rad = (1.0 - exp(-dt * 2.35)) * (isRing > 0.5 ? 10.8 : 9.8) * speed + dt * 1.25 * speed;
        vec3 dir = aPos;
        dir.xz = rot2(dir.xz, dt * (isRing > 0.5 ? 0.55 : 0.36));
        pos = vec3(0.0, topY, 0.0) + dir * rad;
        pos.y -= dt * dt * (isRing > 0.5 ? 0.08 : 0.18);
        float fade = sstep(0.0, 0.04, dt) * (1.0 - sstep(1.8, 4.9, dt));
        float sparkle = 0.72 + 0.56 * sin(uTime * 14.0 + phase * 88.0);
        col = pow(col, vec3(1.14)) * (isRing > 0.5 ? 1.52 : 1.34) * fade * sparkle;
        alpha = fade;
        sz *= (1.48 - 0.56 * sstep(0.0, 4.8, dt));
      }
    } else if (kind < 8.5) {
      float fwIdx = floor(aux * 4.0);
      float trailLag = fract(aux * 4.0);
      float t0 = (fwIdx < 0.5) ? 9.00 : (fwIdx < 1.5 ? 10.05 : (fwIdx < 2.5 ? 11.10 : 12.10));
      float dt = uTime - t0 - trailLag * 0.16;
      if (dt <= 0.0 || dt > 2.8) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 8.0; return;
      }
      vec3 origin;
      if (fwIdx < 0.5) origin = vec3(-4.4, 2.8, -3.2);
      else if (fwIdx < 1.5) origin = vec3(4.6, 3.1, -2.8);
      else if (fwIdx < 2.5) origin = vec3(-3.9, 3.4, 3.6);
      else origin = vec3(4.2, 2.6, 3.4);

      float rad = (1.0 - exp(-dt * 2.8)) * (2.6 + phase * 1.1);
      vec3 pOut = origin + aPos * rad;
      pOut.y -= dt * dt * 0.40;
      pos = pOut;

      float fade = sstep(0.0, 0.05, dt) * (1.0 - sstep(1.1, 2.75, dt));
      float tailFade = pow(1.0 - trailLag, 1.25);
      float tw = 0.65 + 0.55 * sin(uTime * 15.0 + phase * 90.0);
      col = pow(col, vec3(1.26)) * 1.38 * fade * tailFade * tw;
      alpha = fade * tailFade;
      sz *= (1.12 - 0.52 * trailLag) * (1.0 - 0.45 * sstep(0.6, 2.7, dt));
    } else if (kind < 9.5) {
      float v = aux;
      float tBirth = 1.05 + v * 1.25;
      float age = uTime - tBirth;
      if (age <= 0.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 9.0; return;
      }
      float settle = clamp(age / 0.62, 0.0, 1.0);
      float inv = 1.0 - (1.0 - pow(1.0 - settle, 3.0));
      pos.xz = rot2(pos.xz * (1.0 + inv * 1.15), uTime * 0.36 + inv * 2.2);
      pos.y -= inv * 0.38;

      float veinPulse = pow(0.5 + 0.5 * sin(v * 14.0 - uTime * 4.4 + phase * 6.28), 3.6);
      float birthFlash = exp(-age * 4.0);
      float topBlend = 1.0 - sstep(0.68, 1.0, v);
      float tw = 0.78 + 0.22 * sin(uTime * 3.0 + phase * 42.0);
      col = mix(col, vec3(1.0, 0.92, 0.54), clamp(birthFlash * 0.65 + veinPulse * 0.48 + waveGlow * 0.60, 0.0, 1.0));
      col = pow(col, vec3(1.24)) * (0.58 + veinPulse * 0.48 + birthFlash * 0.85 + waveGlow * 0.80);
      alpha = sstep(0.0, 0.14, age) * tw * topBlend;
      sz *= (1.06 + 0.35 * birthFlash + 0.24 * veinPulse);
    } else if (kind < 10.5) {
      float seg = floor(aux * 8.0);
      float u = fract(aux * 8.0);
      float tEnable = 2.85 + (1.0 - pow(max(0.0, 1.0 - u), 1.0 / 1.85)) * 5.05;
      float enableVis = sstep(tEnable, tEnable + 0.85, uTime);
      if (enableVis <= 0.002) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 10.0; return;
      }
      float cycleDur = 2.2 + fract(phase * 13.7) * 1.45;
      float lagSec = seg * 0.042;
      float localT = mod(uTime - lagSec + phase * cycleDur * 3.7, cycleDur);
      float frac = localT / cycleDur;

      float detachTime = uTime - localT;
      vec3 startP = aPos;
      startP.xz = rot2(startP.xz, detachTime * 0.36 + localT * 0.14);

      float totalDrop = max(0.85, startP.y - floorY);
      pos.y = startP.y - totalDrop * pow(frac, 1.24);
      float outFlare = 1.0 + 0.22 * pow(frac, 0.75);
      float sway = 0.04 + 0.16 * frac;
      pos.x = startP.x * outFlare + sin(uTime * 1.8 + phase * 31.4 + frac * 4.5) * sway;
      pos.z = startP.z * outFlare + cos(uTime * 1.5 + phase * 27.1 + frac * 4.0) * sway;

      float lifeEnv = sstep(0.0, 0.10, frac) * (1.0 - sstep(0.80, 1.0, frac));
      float tailFade = pow(1.0 - seg / 8.0, 1.45);
      float climaxRich = 0.62 + 0.58 * sstep(7.9, 8.6, uTime) + uBeatPulse * 0.38;
      float sparkle = 0.68 + 0.52 * sin(uTime * 10.0 + phase * 88.0 - seg * 0.75);
      float isHead = step(seg, 0.5);

      col = mix(col, vec3(1.0, 0.98, 0.90), isHead * 0.65);
      col = pow(col, vec3(1.26)) * (isHead > 0.5 ? 1.75 : 0.72) * climaxRich * sparkle;
      alpha = enableVis * lifeEnv * tailFade;
      sz *= (isHead > 0.5 ? 1.32 : (0.98 - seg * 0.095)) * (0.78 + 0.32 * lifeEnv);
    } else if (kind < 11.5) {
      float u = aux;
      float tBirth = 2.58 + (1.0 - pow(max(0.0, 1.0 - u), 1.0 / 1.85)) * 5.32;
      float age = uTime - tBirth;
      if (age <= 0.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 11.0; return;
      }
      float grow = sstep(0.0, 0.75, age);
      pos.xz = rot2(pos.xz * (0.45 + 0.55 * grow), uTime * 0.24);
      pos.y += sin(uTime * 1.4 + phase * 18.0) * 0.04;
      float apexGuard = 1.0 - 0.55 * sstep(0.68, 0.96, u);
      float breathe = 0.82 + 0.22 * sin(uTime * 2.2 + u * 6.0) + uBeatPulse * 0.16 + waveGlow * 0.35;
      col = pow(col, vec3(1.22)) * 0.0155 * breathe * apexGuard;
      alpha = grow * (0.75 + 0.25 * sin(uTime * 1.8 + phase * 30.0));
      sz *= (0.75 + 0.25 * grow);
    } else {
      float u = aux;
      float tBirth = 2.45 + (1.0 - pow(max(0.0, 1.0 - u), 1.0 / 1.85)) * 5.45;
      float age = uTime - tBirth;
      if (age <= 0.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = 12.0; return;
      }
      float settle = sstep(0.0, 0.55, age);
      pos.xz = rot2(pos.xz * (0.65 + 0.35 * settle), uTime * 0.62 - u * 1.2);
      float riseWave = pow(0.5 + 0.5 * sin(u * 16.0 - uTime * 4.8 + phase * 6.28), 3.2);
      float birthFlash = exp(-age * 4.0);
      float apexTame = 1.0 - 0.38 * sstep(0.72, 0.98, u);
      float tw = 0.68 + 0.32 * sin(uTime * 4.6 + phase * 74.0);
      col = mix(col, vec3(1.0, 0.98, 0.96), clamp(birthFlash * 0.65 + riseWave * 0.35, 0.0, 1.0));
      col = pow(col, vec3(1.16)) * (0.14 + riseWave * 0.24 + birthFlash * 0.45 + uBeatPulse * 0.14 + waveGlow * 0.28) * apexTame;
      alpha = settle * tw;
      sz *= (0.92 + riseWave * 0.36 + birthFlash * 0.35);
    }

    if (uReflect < 0.0) {
      if (pos.y < floorY) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
        vAlpha = 0.0; vCol = vec3(0.0); vKind = kind; return;
      }
      float hAbove = pos.y - floorY;
      pos.y = floorY - hAbove;
      float rDist = length(pos.xz);
      float rip = sin(rDist * 3.8 - uTime * 3.4 + hAbove * 2.4) * (0.028 + 0.020 * hAbove);
      pos.x += rip;
      pos.z += rip * 0.7;
      alpha *= 0.34 * exp(-hAbove * 0.30);
      if (kind > 1.5 && kind < 2.5) alpha *= 0.38;
    }

    vec4 clip = uVP * vec4(pos, 1.0);
    gl_Position = clip;
    float dist = max(clip.w, 0.38);
    vCol = col;
    vKind = kind;
    vAlpha = alpha;
    float starMaxPt = mix(106.0, 198.0, sstep(4.2, 9.6, dist));
    float maxPt = (kind > 1.5 && kind < 2.5) ? starMaxPt
                : (kind > 6.5 && kind < 8.5) ? 40.0
                : (kind > 2.5 && kind < 3.5) ? 24.0
                : 220.0;
    float minPt = (kind > 6.5 && kind < 8.5) ? 4.4
                : (kind > 2.5 && kind < 3.5) ? 3.8
                : (kind > 3.5 && kind < 4.5) ? 1.4
                : 2.05;
    gl_PointSize = clamp(sz * uPointScale / dist, minPt, maxPt);
  }
`;

const PART_FS = `#version 300 es
  precision highp float;
  in vec3 vCol;
  in float vKind;
  in float vAlpha;
  out vec4 fragColor;
  void main() {
    if (vAlpha <= 0.002) discard;
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(p, p);
    if (r2 > 1.0) discard;
    float r = sqrt(r2);

    float shape = 0.0;
    if (vKind > 4.5 && vKind < 5.5) {
      float core = exp(-r * 6.8);
      float ray1 = exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 1.45);
      float ray2 = exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 1.45);
      vec2 rp = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p;
      float ray3 = exp(-abs(rp.x) * 26.0) * exp(-abs(rp.y) * 2.2) * 0.85;
      float ray4 = exp(-abs(rp.y) * 26.0) * exp(-abs(rp.x) * 2.2) * 0.85;
      shape = clamp(core * 1.9 + (ray1 + ray2 + ray3 + ray4) * 1.35, 0.0, 3.2);
    } else if (vKind > 1.5 && vKind < 2.5) {
      float edgeFade = smoothstep(1.0, 0.68, r);
      float core = exp(-r * 11.5);
      float innerGlow = exp(-r * 5.8) * 0.28;
      float r1 = exp(-abs(p.x) * 38.0) * exp(-abs(p.y) * 1.10);
      float r2 = exp(-abs(p.y) * 38.0) * exp(-abs(p.x) * 1.10);
      vec2 rp = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p;
      float r3 = exp(-abs(rp.x) * 44.0) * exp(-abs(rp.y) * 1.65) * 0.85;
      float r4 = exp(-abs(rp.y) * 44.0) * exp(-abs(rp.x) * 1.65) * 0.85;
      shape = clamp((core * 2.95 + innerGlow + (r1 + r2 + r3 + r4) * 1.95) * edgeFade, 0.0, 4.2);
    } else if (vKind > 2.5 && vKind < 3.5) {
      float core = exp(-r2 * 7.8);
      float glow = exp(-r * 4.2) * 0.30;
      float rim = smoothstep(1.0, 0.42, r) * 0.14;
      shape = core * 1.18 + glow + rim;
    } else if (vKind > 6.5 && vKind < 8.5) {
      float core = exp(-r2 * 7.6);
      float glow = exp(-r * 4.0) * 0.34;
      float glint = (exp(-abs(p.x) * 20.0) * exp(-abs(p.y) * 2.4) + exp(-abs(p.y) * 20.0) * exp(-abs(p.x) * 2.4)) * 0.52;
      shape = core * 1.32 + glow + glint;
    } else if (vKind > 3.5 && vKind < 4.5) {
      float core = exp(-r2 * 5.2);
      float disc = smoothstep(1.0, 0.18, r) * 0.44;
      shape = core * 1.15 + disc * 0.58;
    } else if (vKind > 11.5) {
      float core = exp(-r2 * 8.2);
      float glow = exp(-r * 3.8) * 0.38;
      shape = core * 1.20 + glow;
    } else if (vKind > 10.5) {
      shape = exp(-r2 * 3.8) * smoothstep(1.0, 0.12, r);
    } else if (vKind > 9.5) {
      float core = exp(-r2 * 8.2);
      float vStreak = exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 1.10) * 1.10;
      float hGlint = exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 4.2) * 0.55;
      shape = core * 1.35 + vStreak + hGlint;
    } else {
      float core = exp(-r2 * 13.5);
      float glow = exp(-r * 5.0) * 0.28;
      float micro = (exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 5.5) + exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 5.5)) * 0.22;
      shape = core + glow + micro;
    }
    fragColor = vec4(vCol * shape * vAlpha, 1.0);
  }
`;

const BLUR_VS = BG_VS;
const BLUR_FS = `#version 300 es
  precision highp float;
  in vec2 uv; out vec4 fragColor;
  uniform sampler2D uTex;
  uniform vec2 uDir;
  uniform float uThresh;
  vec3 sampleC(vec2 c){
    vec3 v = texture(uTex, c).rgb;
    if (uThresh > 0.0) {
      float l = dot(v, vec3(0.2126, 0.7152, 0.0722));
      v *= max(0.0, l - uThresh) / max(l, 0.0001);
    }
    return v;
  }
  void main() {
    vec3 sum = sampleC(uv) * 0.227027;
    sum += sampleC(uv + uDir * 1.384615) * 0.316216;
    sum += sampleC(uv - uDir * 1.384615) * 0.316216;
    sum += sampleC(uv + uDir * 3.230769) * 0.070270;
    sum += sampleC(uv - uDir * 3.230769) * 0.070270;
    fragColor = vec4(sum, 1.0);
  }
`;

const COMP_VS = BG_VS;
const COMP_FS = `#version 300 es
  precision highp float;
  in vec2 uv; out vec4 fragColor;
  uniform sampler2D uScene;
  uniform sampler2D uBloom1;
  uniform sampler2D uBloom2;
  uniform sampler2D uFlare;
  uniform vec2 uInvScene;
  uniform float uTime;
  vec3 aces(vec3 x){
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }
  float hash12(vec2 p){
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  void main(){
    vec3 hdr = (
      texture(uScene, uv + uInvScene * vec2( 0.38,  0.14)).rgb +
      texture(uScene, uv + uInvScene * vec2(-0.14,  0.38)).rgb +
      texture(uScene, uv + uInvScene * vec2(-0.38, -0.14)).rgb +
      texture(uScene, uv + uInvScene * vec2( 0.14, -0.38)).rgb
    ) * 0.25;

    vec3 blurRef = (
      texture(uScene, uv + uInvScene * vec2( 1.2,  0.0)).rgb +
      texture(uScene, uv + uInvScene * vec2(-1.2,  0.0)).rgb +
      texture(uScene, uv + uInvScene * vec2( 0.0,  1.2)).rgb +
      texture(uScene, uv + uInvScene * vec2( 0.0, -1.2)).rgb
    ) * 0.25;
    hdr = max(vec3(0.0), hdr + (hdr - blurRef) * 0.22);

    vec3 b1 = texture(uBloom1, uv).rgb;
    vec3 b2 = texture(uBloom2, uv).rgb;
    vec3 fl = texture(uFlare, uv).rgb;
    vec3 col = hdr + b1 * 0.42 + b2 * 0.30 + fl * vec3(1.14, 0.94, 0.72) * 0.20;
    col = aces(col * 1.08);
    col = pow(col, vec3(1.0 / 2.2));

    vec2 v = uv - 0.5;
    col *= 1.0 - dot(v, v) * 0.24;

    float r1 = hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0);
    float r2 = hash12(gl_FragCoord.xy + fract(uTime * 31.7) * 100.0 + 47.0);
    col += (r1 + r2 - 1.0) * (1.2 / 255.0);

    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export function createBlackGoldFinale({ overlay, onBeforeOpen, onAfterClose, onToast }) {
  const stage = overlay.querySelector('#bgfStage');
  const elEyebrow = overlay.querySelector('#bgfEyebrow');
  const elLine1 = overlay.querySelector('#bgfLine1');
  const elLine2 = overlay.querySelector('#bgfLine2');
  const elRule = overlay.querySelector('#bgfRule');
  const elSub = overlay.querySelector('#bgfSub');
  const elTag = overlay.querySelector('#bgfTag');
  const playBtn = overlay.querySelector('#bgfPlayBtn');
  const closeBtn = overlay.querySelector('#bgfCloseBtn');
  const bgm = overlay.querySelector('#bgfBgm');

  let active = false;
  let rafId = null;
  let rendererState = null;
  let startMs = 0;
  let useAudio = false;
  let renderedFinalFrame = false;
  let lastRenderTime = 0;
  let particleDataCache = null;

  function computeViewportSizes() {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const aspect = vw / vh;
    const dpr = Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.5 : 2);
    const maxDim = IS_MOBILE ? 1280 : 1920;
    const rawW = vw * dpr;
    const rawH = vh * dpr;
    const scale = Math.max(rawW, rawH) > maxDim ? (maxDim / Math.max(rawW, rawH)) : 1.0;
    const W = Math.max(2, Math.round(rawW * scale));
    const H = Math.max(2, Math.round(rawH * scale));
    const ss = IS_MOBILE ? 1.0 : 1.5;
    const SW = Math.max(2, Math.round(W * ss));
    const SH = Math.max(2, Math.round(H * ss));
    return { W, H, SW, SH, aspect };
  }

  function resetTypography() {
    for (const el of [elEyebrow, elLine1, elLine2, elSub, elTag]) {
      if (!el) continue;
      el.style.opacity = '0';
      el.style.transform = 'translateY(18px)';
    }
    if (elRule) {
      elRule.style.opacity = '0';
      elRule.style.transform = 'scaleX(0)';
    }
  }

  function updateTypography(t) {
    const fadeOut = 1.0 - smoothstep(17.55, 18.0, t) * 0.15;
    function setReveal(el, t0, dy) {
      if (!el) return;
      if (t < t0) {
        el.style.opacity = '0';
        el.style.transform = `translateY(${dy}px)`;
        return;
      }
      const s = spring(t - t0, 10.5, 0.88);
      const op = smoothstep(t0, t0 + 0.42, t) * fadeOut;
      el.style.opacity = op.toFixed(4);
      el.style.transform = `translateY(${((1 - s) * dy).toFixed(2)}px)`;
    }

    setReveal(elEyebrow, 13.20, 18);
    setReveal(elLine1, 13.34, 28);
    setReveal(elLine2, 13.48, 28);
    setReveal(elSub, 13.78, 20);
    setReveal(elTag, 13.95, 12);

    if (t < 13.62) {
      elRule.style.opacity = '0';
      elRule.style.transform = 'scaleX(0)';
    } else {
      const rs = spring(t - 13.62, 12.0, 0.85);
      elRule.style.opacity = (smoothstep(13.62, 13.95, t) * fadeOut).toFixed(4);
      elRule.style.transform = `scaleX(${Math.max(0, rs).toFixed(4)})`;
      const sweep = clamp((t - 13.85) / 3.8, 0, 1);
      const posPct = (100 - sweep * 100).toFixed(2);
      const posPct2 = (100 - clamp((t - 14.05) / 3.8, 0, 1) * 100).toFixed(2);
      elLine1.style.backgroundPosition = `${posPct}% 50%`;
      elLine2.style.backgroundPosition = `${posPct2}% 50%`;
      elRule.style.backgroundPosition = `${posPct}% 50%`;
    }
  }

  function initWebGL() {
    const canvas = document.createElement('canvas');
    canvas.className = 'bgf-canvas';
    const onContextLost = (e) => {
      e.preventDefault();
      if (!active) return;
      onToast?.('渲染上下文重置，正在返回星钻圣诞树');
      close();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    stage.insertBefore(canvas, stage.firstChild);

    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: false, alpha: false });
    if (!gl) {
      canvas.remove();
      return null;
    }

    let { W, H, SW, SH, aspect } = computeViewportSizes();
    canvas.width = W;
    canvas.height = H;

    const programs = [];
    const buffers = [];
    const textures = [];
    const fbos = [];
    const vaos = [];

    function compile(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(s) || 'Shader compile error');
      }
      return s;
    }

    function makeProg(vsSrc, fsSrc, uniformNames) {
      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      const p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(p) || 'Program link error');
      }
      programs.push(p);
      const u = {};
      for (const name of uniformNames) u[name] = gl.getUniformLocation(p, name);
      return { prog: p, u };
    }

    const hasFloat = !!gl.getExtension('EXT_color_buffer_float');
    const texInternal = hasFloat ? gl.RGBA16F : gl.RGBA8;
    const texType = hasFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

    function createFBO(w, h) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, texInternal, Math.max(1, w), Math.max(1, h), 0, gl.RGBA, texType, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      textures.push(tex);
      fbos.push(fb);
      return { fb, tex, w: Math.max(1, w), h: Math.max(1, h) };
    }

    function resizeFBO(fbo, w, h) {
      fbo.w = Math.max(1, w);
      fbo.h = Math.max(1, h);
      gl.bindTexture(gl.TEXTURE_2D, fbo.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, texInternal, fbo.w, fbo.h, 0, gl.RGBA, texType, null);
    }

    const sceneFBO = createFBO(SW, SH);
    const bloomA = createFBO(W >> 1, H >> 1);
    const bloomB = createFBO(W >> 1, H >> 1);
    const bloomC = createFBO(W >> 2, H >> 2);
    const bloomD = createFBO(W >> 2, H >> 2);
    const flareA = createFBO(W >> 2, H >> 2);
    const flareB = createFBO(W >> 2, H >> 2);

    const quadVAO = gl.createVertexArray();
    vaos.push(quadVAO);
    gl.bindVertexArray(quadVAO);
    const qBuf = gl.createBuffer();
    buffers.push(qBuf);
    gl.bindBuffer(gl.ARRAY_BUFFER, qBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const bg = makeProg(BG_VS, BG_FS, ['uTime', 'uCenterUV', 'uEnergy', 'uFlash', 'uAspect', 'uPortrait']);
    const part = makeProg(PART_VS, PART_FS, ['uVP', 'uTime', 'uPointScale', 'uBeatPulse', 'uReflect']);
    const blur = makeProg(BLUR_VS, BLUR_FS, ['uTex', 'uDir', 'uThresh']);
    const comp = makeProg(COMP_VS, COMP_FS, ['uScene', 'uBloom1', 'uBloom2', 'uFlare', 'uInvScene', 'uTime']);

    if (!particleDataCache) {
      particleDataCache = buildParticleBuffers(IS_MOBILE ? 0.50 : 1.0);
    }
    const { positions, colors, metas, count } = particleDataCache;

    const pVAO = gl.createVertexArray();
    vaos.push(pVAO);
    gl.bindVertexArray(pVAO);
    function bindAttr(loc, typedArr, size) {
      const b = gl.createBuffer();
      buffers.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, typedArr, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    }
    bindAttr(0, positions, 3);
    bindAttr(1, colors, 3);
    bindAttr(2, metas, 4);

    function runBlur(srcTex, dstA, dstB, w, h, passes, thresh, scaleX, scaleY) {
      gl.useProgram(blur.prog);
      gl.bindVertexArray(quadVAO);
      gl.disable(gl.BLEND);
      gl.viewport(0, 0, w, h);
      let cur = srcTex;
      for (let i = 0; i < passes; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, dstA.fb);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, cur);
        gl.uniform1i(blur.u.uTex, 0);
        gl.uniform1f(blur.u.uThresh, i === 0 ? thresh : 0.0);
        gl.uniform2f(blur.u.uDir, scaleX / w, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        gl.bindFramebuffer(gl.FRAMEBUFFER, dstB.fb);
        gl.bindTexture(gl.TEXTURE_2D, dstA.tex);
        gl.uniform1f(blur.u.uThresh, 0.0);
        gl.uniform2f(blur.u.uDir, 0, scaleY / h);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        cur = dstB.tex;
      }
    }

    function runAnamorphicFlare(srcTex) {
      gl.useProgram(blur.prog);
      gl.bindVertexArray(quadVAO);
      gl.disable(gl.BLEND);
      gl.viewport(0, 0, flareA.w, flareA.h);
      let cur = srcTex;
      const steps = [1.1, 1.9, 3.1, 4.8, 7.2];
      for (let i = 0; i < steps.length; i++) {
        const dst = i % 2 === 0 ? flareA : flareB;
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, cur);
        gl.uniform1i(blur.u.uTex, 0);
        gl.uniform1f(blur.u.uThresh, i === 0 ? 2.35 : 0.0);
        gl.uniform2f(blur.u.uDir, steps[i] / flareA.w, 0.0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        cur = dst.tex;
      }
      return cur;
    }

    function resize() {
      const next = computeViewportSizes();
      W = next.W;
      H = next.H;
      SW = next.SW;
      SH = next.SH;
      aspect = next.aspect;
      canvas.width = W;
      canvas.height = H;
      resizeFBO(sceneFBO, SW, SH);
      resizeFBO(bloomA, W >> 1, H >> 1);
      resizeFBO(bloomB, W >> 1, H >> 1);
      resizeFBO(bloomC, W >> 2, H >> 2);
      resizeFBO(bloomD, W >> 2, H >> 2);
      resizeFBO(flareA, W >> 2, H >> 2);
      resizeFBO(flareB, W >> 2, H >> 2);
    }

    function render(t) {
      lastRenderTime = t;
      const cam = getCamera(t, aspect);
      const vp = mulMat(perspective(cam.fov * Math.PI / 180, aspect, 0.1, 140), lookAt(cam.eye, cam.center, cam.up));
      const pointScale = (SH * 0.5) / Math.tan((cam.fov * Math.PI / 180) * 0.5) * 0.42 * cam.pointBoost;
      const portraitAmt = clamp((1.05 - aspect) / 0.55, 0.0, 1.0);

      const beatFrac = (t / 0.512) % 1.0;
      const beatRaw = Math.exp(-beatFrac * 5.2);
      const beatWeight = t < 1.0 ? 0.25 : (t < 6.2 ? 0.58 : (t < 7.98 ? 0.12 : (t < 16.5 ? 1.0 : 0.42)));
      const beatPulse = beatRaw * beatWeight;

      const energy = smoothstep(0.95, 2.5, t) * 0.45 + smoothstep(2.5, 8.0, t) * 0.55;
      let flash = 0.0;
      if (t >= 1.0 && t < 1.9) flash += Math.exp(-(t - 1.0) * 6.5) * 0.58;
      if (t >= 8.0 && t < 9.2) flash += Math.exp(-(t - 8.0) * 5.2) * 0.68;

      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFBO.fb);
      gl.viewport(0, 0, SW, SH);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);

      gl.useProgram(bg.prog);
      gl.bindVertexArray(quadVAO);
      gl.uniform1f(bg.u.uTime, t);
      gl.uniform2f(bg.u.uCenterUV, 0.5 - cam.lookX * 0.080, 0.46 - portraitAmt * 0.08);
      gl.uniform1f(bg.u.uEnergy, energy);
      gl.uniform1f(bg.u.uFlash, flash);
      gl.uniform1f(bg.u.uAspect, aspect);
      gl.uniform1f(bg.u.uPortrait, portraitAmt);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);

      if (t >= 1.00) {
        gl.useProgram(part.prog);
        gl.bindVertexArray(pVAO);
        gl.uniformMatrix4fv(part.u.uVP, false, vp);
        gl.uniform1f(part.u.uTime, t);
        gl.uniform1f(part.u.uPointScale, pointScale);
        gl.uniform1f(part.u.uBeatPulse, beatPulse);
        gl.uniform1f(part.u.uReflect, -1.0);
        gl.drawArrays(gl.POINTS, 0, count);
      }

      gl.useProgram(part.prog);
      gl.bindVertexArray(pVAO);
      gl.uniformMatrix4fv(part.u.uVP, false, vp);
      gl.uniform1f(part.u.uTime, t);
      gl.uniform1f(part.u.uPointScale, pointScale);
      gl.uniform1f(part.u.uBeatPulse, beatPulse);
      gl.uniform1f(part.u.uReflect, 1.0);
      gl.drawArrays(gl.POINTS, 0, count);

      runBlur(sceneFBO.tex, bloomA, bloomB, bloomA.w, bloomA.h, 2, 0.72, 1.7, 1.7);
      runBlur(bloomB.tex, bloomC, bloomD, bloomC.w, bloomC.h, 3, 0.0, 1.9, 1.9);
      const flareTex = runAnamorphicFlare(sceneFBO.tex);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.BLEND);
      gl.useProgram(comp.prog);
      gl.bindVertexArray(quadVAO);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneFBO.tex);
      gl.uniform1i(comp.u.uScene, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bloomB.tex);
      gl.uniform1i(comp.u.uBloom1, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, bloomD.tex);
      gl.uniform1i(comp.u.uBloom2, 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, flareTex);
      gl.uniform1i(comp.u.uFlare, 3);
      gl.uniform2f(comp.u.uInvScene, 1.0 / SW, 1.0 / SH);
      gl.uniform1f(comp.u.uTime, t);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      updateTypography(t);
      gl.flush();
    }

    function dispose() {
      canvas.removeEventListener('webglcontextlost', onContextLost);
      for (const p of programs) gl.deleteProgram(p);
      for (const b of buffers) gl.deleteBuffer(b);
      for (const t of textures) gl.deleteTexture(t);
      for (const f of fbos) gl.deleteFramebuffer(f);
      for (const v of vaos) gl.deleteVertexArray(v);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    }

    return { render, resize, dispose };
  }

  function startWithAudio() {
    if (!bgm.getAttribute('src')) bgm.setAttribute('src', AUDIO_SRC);
    renderedFinalFrame = false;
    bgm.currentTime = 0;
    bgm.play().then(() => {
      useAudio = true;
      renderedFinalFrame = false;
      playBtn.textContent = '↻ 重播 (声画同步)';
    }).catch(() => {
      startMs = performance.now();
      useAudio = false;
      renderedFinalFrame = false;
      playBtn.textContent = '🔊 点击开启音乐并重播';
    });
  }

  function tick(now) {
    if (!active || !rendererState) return;
    rafId = requestAnimationFrame(tick);
    if (document.hidden) return;
    let t;
    if (useAudio) {
      if (bgm.ended) {
        if (renderedFinalFrame) return;
        t = 18.0;
        renderedFinalFrame = true;
      } else {
        t = Math.min(18.0, bgm.currentTime);
      }
    } else {
      t = ((now - startMs) / 1000.0) % 20.5;
      if (t > 18.0) t = 18.0;
    }
    rendererState.render(t);
  }

  function handleResize() {
    if (!active || !rendererState) return;
    rendererState.resize();
    if (renderedFinalFrame) {
      rendererState.render(lastRenderTime);
    }
  }

  function open() {
    if (active) {
      startWithAudio();
      return;
    }
    onBeforeOpen?.();
    active = true;
    useAudio = false;
    renderedFinalFrame = false;
    lastRenderTime = 0;
    playBtn.textContent = '🔊 点击开启音乐并重播';
    resetTypography();
    overlay.hidden = false;
    window.addEventListener('resize', handleResize);

    try {
      rendererState = initWebGL();
    } catch (err) {
      console.error('[BlackGoldFinale] WebGL2 init error:', err);
      rendererState = null;
    }

    if (!rendererState) {
      onToast?.('当前浏览器不支持 WebGL2，无法渲染黑金终章');
      close();
      return;
    }

    startMs = performance.now();
    requestAnimationFrame(() => overlay.classList.add('open'));
    startWithAudio();
    rafId = requestAnimationFrame(tick);
  }

  function close() {
    if (!active) return;
    active = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener('resize', handleResize);
    bgm.pause();
    bgm.currentTime = 0;
    useAudio = false;
    overlay.classList.remove('open');
    overlay.hidden = true;
    if (rendererState) {
      rendererState.dispose();
      rendererState = null;
    }
    onAfterClose?.();
  }

  playBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    startWithAudio();
  });
  stage?.addEventListener('click', () => {
    if (active && !useAudio) startWithAudio();
  });
  closeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    close();
  });

  return {
    open,
    close,
    replay: startWithAudio,
    isOpen: () => active,
  };
}
