// 星钻圣诞树 · 领航星碎钻火花、天降钻石银河雨、地起极光星潮升空、超大三层五彩碎钻烟花与许愿星
import * as THREE from 'three';
import { TREE_BASE_Y, TREE_HEIGHT, TREE_BASE_R, THEMES, PERF } from './config.js';

const GEM_SPARK_VERT = `
  attribute float aLife;
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vLife;
  varying float vTwinkle;
  void main() {
    vColor = color;
    vLife = clamp(aLife, 0.0, 1.0);
    vTwinkle = 0.5 + 0.5 * sin(uTime * 9.0 + aPhase);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float pop = sin(min(1.0, vLife * 1.45) * 1.5707);
    gl_PointSize = vLife > 0.01 ? clamp(aSize * (0.68 + 0.56 * vTwinkle) * pop * uPixelRatio * (26.0 / max(1.0, -mv.z)), 1.3, 18.0) : 0.0;
    gl_Position = projectionMatrix * mv;
  }
`;

const GEM_SPARK_FRAG = `
  varying vec3 vColor;
  varying float vLife;
  varying float vTwinkle;
  void main() {
    if (vLife < 0.01) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 40.0);
    float cH = exp(-abs(uv.y) * 42.0) * exp(-abs(uv.x) * 6.4);
    float cV = exp(-abs(uv.x) * 42.0) * exp(-abs(uv.y) * 6.4);
    float shape = clamp(core + (cH + cV) * (0.58 + 0.52 * vTwinkle), 0.0, 1.0);
    vec3 col = mix(vColor, vec3(1.0), clamp(core * 0.55 + vTwinkle * 0.22, 0.0, 0.92));
    gl_FragColor = vec4(col, shape * pow(vLife, 0.72));
  }
`;

// 四套主题通用的五颜六色高定三层碎钻烟花色盘（丰满绚丽、层次分明）
const RAINBOW_FIREWORKS = [
  {
    outer: ['#ff5c9d', '#ffae52', '#ffe875', '#68f5d0', '#5ec8ff', '#c285ff'],
    mid: ['#ff9ed4', '#ffd978', '#87e8ff', '#d4a6ff'],
    core: ['#ffffff', '#fff2bd', '#ffd1eb'],
  },
  {
    outer: ['#5ec8ff', '#c285ff', '#ff64a8', '#ffbb5c', '#73ffd6'],
    mid: ['#ffe875', '#ff99cc', '#82d4ff', '#b5f5ec'],
    core: ['#ffffff', '#ffe6a8', '#d9f4ff'],
  },
  {
    outer: ['#ff70a6', '#ffd166', '#6cf5c2', '#6ea8ff', '#d58cff', '#ff9770'],
    mid: ['#fff099', '#ffaad5', '#96e6ff', '#c8b6ff'],
    core: ['#ffffff', '#fff7d1', '#ffd6f0'],
  },
];

// 右滑「地起极光星潮升空」梦幻极光流光色盘
const AURORA_COLORS = ['#6ef7d8', '#68c8ff', '#b99cff', '#ff9ed8', '#e8f9ff', '#ffffff'];

function createSparkPool(parent, maxCount, dpr) {
  const pos = new Float32Array(maxCount * 3);
  const vel = new Float32Array(maxCount * 3);
  const col = new Float32Array(maxCount * 3);
  const life = new Float32Array(maxCount);
  const maxLife = new Float32Array(maxCount);
  const size = new Float32Array(maxCount);
  const phase = Float32Array.from({ length: maxCount }, () => Math.random() * Math.PI * 2);
  let cursor = 0;
  let hasActive = false;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: GEM_SPARK_VERT, fragmentShader: GEM_SPARK_FRAG,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: dpr } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
  });
  parent.add(new THREE.Points(geo, mat));

  const tmpC = new THREE.Color();
  function spawnOne(x, y, z, vx, vy, vz, hex, sz, dur) {
    const idx = cursor;
    cursor = (cursor + 1) % maxCount;
    const i3 = idx * 3;
    pos[i3] = x; pos[i3 + 1] = y; pos[i3 + 2] = z;
    vel[i3] = vx; vel[i3 + 1] = vy; vel[i3 + 2] = vz;
    tmpC.set(hex);
    col[i3] = tmpC.r; col[i3 + 1] = tmpC.g; col[i3 + 2] = tmpC.b;
    size[idx] = sz; maxLife[idx] = dur; life[idx] = 1.0;
    hasActive = true;
  }

  function step(dt, elapsed, gravity, drag) {
    if (!hasActive) return;
    mat.uniforms.uTime.value = elapsed;
    let active = false;
    for (let i = 0; i < maxCount; i++) {
      if (life[i] <= 0) continue;
      active = true;
      life[i] -= dt / (maxLife[i] || 1);
      if (life[i] < 0) life[i] = 0;
      const i3 = i * 3;
      vel[i3] *= drag;
      vel[i3 + 1] = vel[i3 + 1] * drag - dt * gravity;
      vel[i3 + 2] *= drag;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
    }
    hasActive = active;
    if (active) {
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      geo.attributes.aLife.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
    } else {
      geo.attributes.aLife.needsUpdate = true;
    }
  }

  function clear() { life.fill(0); hasActive = false; geo.attributes.aLife.needsUpdate = true; }
  return { spawnOne, step, clear };
}

export function createStarEffects(root, scene, starTex) {
  const dpr = PERF.dpr * PERF.sizeBoost;
  let activeThemeKey = 'silver';

  // 1. 领航星主体 + 碎钻炸裂火花池
  const leadSpriteMat = new THREE.SpriteMaterial({
    map: starTex, color: 0xffffff, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const leadSprite = new THREE.Sprite(leadSpriteMat);
  leadSprite.scale.set(2.4, 2.4, 1);
  root.add(leadSprite);

  const leadPool = createSparkPool(root, PERF.leadPool, dpr);

  function emitSparkBurst(x, y, z, count, speedMul = 1.0, upward = 0.0) {
    const palette = THEMES[activeThemeKey].treeColors;
    for (let k = 0; k < count; k++) {
      const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1);
      const sp = (0.45 + Math.random() * 1.85) * speedMul;
      leadPool.spawnOne(
        x + (Math.random() - 0.5) * 0.14, y + (Math.random() - 0.5) * 0.14, z + (Math.random() - 0.5) * 0.14,
        Math.sin(v) * Math.cos(u) * sp, Math.cos(v) * sp * 0.85 + upward, Math.sin(v) * Math.sin(u) * sp,
        palette[Math.floor(Math.random() * palette.length)], 2.4 + Math.random() * 4.8, 0.65 + Math.random() * 0.9
      );
    }
  }

  function resetTrail() { leadPool.clear(); leadSprite.visible = false; }

  function updateLeadStar(p, visible, fadeOut, emitNow) {
    leadSprite.visible = visible;
    if (!visible) return;
    const h = Math.max(0, Math.min(1, p));
    const y = TREE_BASE_Y + h * (TREE_HEIGHT + 0.52);
    const r = Math.max(0, (1 - h) * (TREE_BASE_R * 1.07));
    const angle = h * Math.PI * 2 * 5.5;
    const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
    leadSprite.position.set(x, y, z);
    leadSpriteMat.opacity = fadeOut;
    leadSprite.scale.setScalar(2.0 + 0.9 * Math.sin(h * Math.PI));
    if (emitNow) emitSparkBurst(x, y, z, PERF.mobile ? 6 : 11, 1.05, 0.25);
  }

  // 2. 单指左滑：天降「碎钻银河流星雨」（星沙长尾） + 世界空间星尘喷射池（供圣诞老人、流星、点击星花共用）
  const METEOR_COUNT = PERF.meteorCount;
  const meteors = Array.from({ length: METEOR_COUNT }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, active: false, wait: 0 }));
  const rainPool = createSparkPool(scene, PERF.rainPool, dpr);
  let rainRemaining = 0;

  function emitSkySparkBurst(x, y, z, count, speedMul = 1.0, upward = 0.0) {
    const palette = THEMES[activeThemeKey].treeColors;
    for (let k = 0; k < count; k++) {
      const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1);
      const sp = (0.55 + Math.random() * 2.1) * speedMul;
      rainPool.spawnOne(
        x + (Math.random() - 0.5) * 0.16, y + (Math.random() - 0.5) * 0.16, z + (Math.random() - 0.5) * 0.16,
        Math.sin(v) * Math.cos(u) * sp, Math.cos(v) * sp * 0.85 + upward, Math.sin(v) * Math.sin(u) * sp,
        palette[Math.floor(Math.random() * palette.length)], 2.4 + Math.random() * 4.6, 0.55 + Math.random() * 0.8
      );
    }
  }

  function respawnMeteor(m, staggered = false) {
    m.x = -8 + Math.random() * 34; m.y = 14 + Math.random() * 14; m.z = -14 + Math.random() * 22;
    const sp = 0.72 + Math.random() * 0.55;
    m.vx = -6.2 * sp; m.vy = -8.6 * sp;
    m.wait = staggered ? Math.random() * 2.4 : Math.random() * 0.5;
    m.active = true;
  }
  function triggerDiamondRain(duration = 8.0) {
    rainRemaining = Math.max(rainRemaining, duration);
    meteors.forEach((m) => { if (!m.active) respawnMeteor(m, true); });
  }

  // 3. 单指右滑：地起「极光星潮升空」（24 股璀璨极光碎钻螺旋扶摇直上夜空，与左滑天地对偶！）
  const STREAM_COUNT = PERF.streamCount;
  const streams = Array.from({ length: STREAM_COUNT }, () => ({
    angle: 0, radius: 7, y: TREE_BASE_Y, vy: 5.5, omega: 0.9, colorIdx: 0, active: false, wait: 0,
  }));
  let auroraRemaining = 0;

  function respawnStream(st, staggered = false) {
    st.angle = Math.random() * Math.PI * 2;
    st.radius = 4.6 + Math.random() * 10.5;
    st.y = TREE_BASE_Y - 0.1;
    st.vy = 4.6 + Math.random() * 3.8;
    st.omega = (0.7 + Math.random() * 0.85) * (Math.random() < 0.5 ? 1 : -1);
    st.colorIdx = Math.floor(Math.random() * AURORA_COLORS.length);
    st.wait = staggered ? Math.random() * 2.0 : Math.random() * 0.45;
    st.active = true;
  }
  function triggerAuroraRise(duration = 7.5) {
    auroraRemaining = Math.max(auroraRemaining, duration);
    streams.forEach((st) => { if (!st.active) respawnStream(st, true); });
  }

  // 4. 超大丰满层层叠叠「四层环形五彩碎钻牡丹烟花 + 二次闪烁星瀑」（画面左右高空盛大绽放）
  const fwPool = createSparkPool(scene, PERF.fwPool, dpr);
  let fwSideToggle = -1;

  function spawnFirework(customOrigin) {
    let o = customOrigin;
    if (!o) {
      fwSideToggle = -fwSideToggle;
      const sideX = fwSideToggle * (9.5 + Math.random() * 6.5);
      o = new THREE.Vector3(sideX, 4.8 + Math.random() * 7.2, -4.5 + Math.random() * 5.5);
    }
    const pal = RAINBOW_FIREWORKS[Math.floor(Math.random() * RAINBOW_FIREWORKS.length)];
    const outerN = Math.round(240 * PERF.fwScale);
    const midN = Math.round(170 * PERF.fwScale);
    const coreN = Math.round(110 * PERF.fwScale);
    const ringN = Math.round(72 * PERF.fwScale);
    const popN = Math.round(55 * PERF.fwScale);

    // 第一层：超大丰满五彩外牡丹花冠
    for (let i = 0; i < outerN; i++) {
      const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1);
      const sp = 6.8 + Math.random() * 4.4;
      const col = pal.outer[Math.floor((u / (Math.PI * 2)) * pal.outer.length) % pal.outer.length];
      fwPool.spawnOne(
        o.x, o.y, o.z,
        Math.sin(v) * Math.cos(u) * sp, Math.cos(v) * sp + 1.4, Math.sin(v) * Math.sin(u) * sp,
        col, 4.6 + Math.random() * 5.6, 2.15 + Math.random() * 1.05
      );
    }
    // 第二层：饱满撞色中花冠
    for (let i = 0; i < midN; i++) {
      const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1);
      const sp = 3.9 + Math.random() * 2.9;
      fwPool.spawnOne(
        o.x, o.y, o.z,
        Math.sin(v) * Math.cos(u) * sp, Math.cos(v) * sp + 0.9, Math.sin(v) * Math.sin(u) * sp,
        pal.mid[i % pal.mid.length], 3.8 + Math.random() * 4.6, 1.7 + Math.random() * 0.85
      );
    }
    // 第三层：密镶璀璨星钻花心
    for (let i = 0; i < coreN; i++) {
      const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1);
      const sp = 1.4 + Math.random() * 2.2;
      fwPool.spawnOne(
        o.x, o.y, o.z,
        Math.sin(v) * Math.cos(u) * sp, Math.cos(v) * sp + 0.5, Math.sin(v) * Math.sin(u) * sp,
        pal.core[i % pal.core.length], 3.2 + Math.random() * 4.4, 1.4 + Math.random() * 0.8
      );
    }
    // 第四层：斜倾星钻土星光环
    const ringTiltX = (Math.random() - 0.5) * 0.9;
    const ringTiltZ = (Math.random() - 0.5) * 0.9;
    const cx = Math.cos(ringTiltX), sx = Math.sin(ringTiltX);
    const cz = Math.cos(ringTiltZ), sz = Math.sin(ringTiltZ);
    for (let i = 0; i < ringN; i++) {
      const a = (i / ringN) * Math.PI * 2;
      const sp = 5.4 + Math.random() * 0.7;
      let vx = Math.cos(a) * sp, vy = 0, vz = Math.sin(a) * sp;
      const ny = vy * cx - vz * sx, nz = vy * sx + vz * cx;
      const fx = vx * cz - ny * sz, fy = vx * sz + ny * cz;
      fwPool.spawnOne(
        o.x, o.y, o.z,
        fx, fy + 1.0, nz,
        i % 2 === 0 ? '#ffffff' : '#ffe896', 4.2 + Math.random() * 3.4, 1.55 + Math.random() * 0.5
      );
    }
    // 二次微爆闪粉
    setTimeout(() => {
      for (let i = 0; i < popN; i++) {
        const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1);
        const rad = 2.6 + Math.random() * 2.4;
        const bx = o.x + Math.sin(v) * Math.cos(u) * rad;
        const by = o.y + Math.cos(v) * rad * 0.85;
        const bz = o.z + Math.sin(v) * Math.sin(u) * rad;
        fwPool.spawnOne(
          bx, by, bz,
          (Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.0, (Math.random() - 0.5) * 2.2,
          i % 3 === 0 ? '#ffffff' : pal.outer[i % pal.outer.length],
          3.4 + Math.random() * 4.2, 0.75 + Math.random() * 0.55
        );
      }
    }, 380);
  }

  // 5. 许愿流星
  const wishMeteors = [];
  function launchWishStar(themeKey) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: starTex, color: THEMES[themeKey].starTint, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sp.scale.set(1.5, 1.5, 1);
    root.add(sp);
    wishMeteors.push({ mesh: sp, t: 0 });
  }

  function updateTransients(dt, elapsed) {
    leadPool.step(dt, elapsed, 1.45, 0.975);
    rainPool.step(dt, elapsed, 0.55, 0.968);
    fwPool.step(dt, elapsed, 2.45, 0.962);

    // 推动天降碎钻银河流星雨
    if (rainRemaining > 0) rainRemaining = Math.max(0, rainRemaining - dt);
    const rainColors = THEMES[activeThemeKey].treeColors;
    for (let i = 0; i < METEOR_COUNT; i++) {
      const m = meteors[i];
      if (!m.active) continue;
      if (m.wait > 0) { m.wait -= dt; continue; }
      const px = m.x, py = m.y, pz = m.z;
      m.x += m.vx * dt; m.y += m.vy * dt;
      rainPool.spawnOne(m.x, m.y, m.z, m.vx * 0.08, m.vy * 0.08, 0, '#ffffff', 7.6, 0.16);
      for (let s = 0; s < 4; s++) {
        const f = s / 4;
        rainPool.spawnOne(
          px + (m.x - px) * f + (Math.random() - 0.5) * 0.14,
          py + (m.y - py) * f + (Math.random() - 0.5) * 0.14,
          pz + (Math.random() - 0.5) * 0.14,
          (Math.random() - 0.5) * 0.9, 0.25 + Math.random() * 0.5, (Math.random() - 0.5) * 0.9,
          rainColors[Math.floor(Math.random() * rainColors.length)], 1.7 + Math.random() * 3.1, 0.7 + Math.random() * 0.85
        );
      }
      if (m.y <= TREE_BASE_Y) {
        if (Math.hypot(m.x, m.z) < 23) {
          for (let k = 0; k < 8; k++) {
            const ang = Math.random() * Math.PI * 2, spd = 0.6 + Math.random() * 1.4;
            rainPool.spawnOne(m.x, TREE_BASE_Y + 0.08, m.z, Math.cos(ang) * spd, 1.0 + Math.random() * 1.5, Math.sin(ang) * spd, rainColors[k % rainColors.length], 2.0 + Math.random() * 2.8, 0.55 + Math.random() * 0.5);
          }
        }
        if (rainRemaining > 0) respawnMeteor(m, false);
        else m.active = false;
      }
    }

    // 推动地起极光星潮升空（由银河底螺旋飞舞扶摇直上夜空）
    if (auroraRemaining > 0) auroraRemaining = Math.max(0, auroraRemaining - dt);
    for (let i = 0; i < STREAM_COUNT; i++) {
      const st = streams[i];
      if (!st.active) continue;
      if (st.wait > 0) { st.wait -= dt; continue; }
      st.angle += st.omega * dt;
      st.y += st.vy * dt;
      st.radius += dt * 0.35;
      const sx = Math.cos(st.angle) * st.radius;
      const sz = Math.sin(st.angle) * st.radius;
      const col = AURORA_COLORS[(st.colorIdx + Math.floor(elapsed * 2)) % AURORA_COLORS.length];
      rainPool.spawnOne(sx, st.y, sz, 0, 1.1, 0, '#ffffff', 6.8, 0.22);
      for (let s = 0; s < 4; s++) {
        rainPool.spawnOne(
          sx + (Math.random() - 0.5) * 0.38, st.y + (Math.random() - 0.5) * 0.3, sz + (Math.random() - 0.5) * 0.38,
          (Math.random() - 0.5) * 1.1, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 1.1,
          col, 2.2 + Math.random() * 3.8, 0.9 + Math.random() * 0.95
        );
      }
      if (st.y > 16.5) {
        if (auroraRemaining > 0) respawnStream(st, false);
        else st.active = false;
      }
    }

    // 推动许愿流星
    for (let i = wishMeteors.length - 1; i >= 0; i--) {
      const w = wishMeteors[i];
      w.t += dt * 0.48;
      const rad = (1 - w.t) * (TREE_BASE_R * 1.25), ang = w.t * Math.PI * 2 * 3.5;
      const wx = Math.cos(ang) * rad, wy = TREE_BASE_Y + w.t * (TREE_HEIGHT + 0.55), wz = Math.sin(ang) * rad;
      w.mesh.position.set(wx, wy, wz);
      if (Math.random() < 0.65) emitSparkBurst(wx, wy, wz, 3, 0.65, 0.15);
      if (w.t >= 1) {
        emitSparkBurst(0, TREE_BASE_Y + TREE_HEIGHT + 0.52, 0, 95, 1.65, 0.35);
        spawnFirework();
        setTimeout(() => spawnFirework(), 260);
        root.remove(w.mesh); w.mesh.material.dispose(); wishMeteors.splice(i, 1);
      }
    }
  }

  function setEffectTheme(key, th) {
    activeThemeKey = key;
    leadSpriteMat.color.set(th.starTint);
  }

  return {
    resetTrail, updateLeadStar, emitSparkBurst, emitSkySparkBurst,
    triggerDiamondRain, triggerAuroraRise, spawnFirework, launchWishStar,
    updateTransients, setEffectTheme,
  };
}
