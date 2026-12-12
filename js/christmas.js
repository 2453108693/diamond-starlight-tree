// 星钻圣诞树 · 高定圣诞元素与极光特效模块
// 包含：北欧圣诞极光幕布、树身螺旋追光彩灯串、水晶挂球/铃铛/拐杖糖挂件、树底 3D 圣诞礼盒堆、立体六角晶雪花、夜空许愿流星
import * as THREE from 'three';
import { TREE_BASE_Y, TREE_HEIGHT, TREE_BASE_R, PERF } from './config.js';

const AURORA_THEMES = {
  silver:    ['#36f5c7', '#5ec8ff', '#a98bff'],
  champagne: ['#ffd97d', '#ff9e7d', '#ffe8b8'],
  rose:      ['#ff7ac6', '#c58cff', '#ffbadc'],
  emerald:   ['#3affb8', '#44e5ff', '#ffe28a'],
};

const ORNAMENT_THEMES = {
  silver:    ['#ff5c7c', '#ffd978', '#8ad8ff', '#e8f6ff', '#c9a6ff'],
  champagne: ['#ff5a6e', '#ffe082', '#ffad66', '#fff2cc', '#7ce8be'],
  rose:      ['#ff6ca8', '#ffd98e', '#e29eff', '#fff0f7', '#8ce6ff'],
  emerald:   ['#ff5468', '#ffd76b', '#5ef2ba', '#fff2cf', '#8ad8ff'],
};

const FAIRY_THEMES = {
  silver:    ['#ffe8a3', '#ff7a96', '#9ae2ff', '#ffffff', '#7df5cc'],
  champagne: ['#ffe58a', '#ff6e7a', '#fff4cc', '#ffb673', '#96f0c8'],
  rose:      ['#ff9ad0', '#ffe39c', '#ffffff', '#d8a6ff', '#ff769c'],
  emerald:   ['#ffe17d', '#ff5e74', '#7affc8', '#ffffff', '#94e2ff'],
};

// ============================================================
// 1. 北欧圣诞极光幕布（远景柔光动态极光带）
// ============================================================
function createAuroraCurtain(scene) {
  const geo = new THREE.PlaneGeometry(88, 26, PERF.auroraSegX, 8);
  // 将平面微弯成环抱夜空的弧形幕布
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const zCurve = (x * x) * 0.0068;
    pos.setZ(i, zCurve);
  }
  pos.needsUpdate = true;

  const mat = new THREE.ShaderMaterial({
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(uv.x * 9.0 + uTime * 0.45) * 1.4 + cos(uv.x * 15.0 - uTime * 0.32) * 0.7;
        p.y += sin(uv.x * 6.0 + uTime * 0.35) * 0.65;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uBoost;
      uniform vec3 uColA;
      uniform vec3 uColB;
      uniform vec3 uColC;
      varying vec2 vUv;
      void main() {
        float x = vUv.x;
        float y = vUv.y;
        // 多层错位丝带状极光波纹
        float w1 = sin(x * 16.0 + uTime * 0.55 + sin(x * 5.0 - uTime * 0.25) * 2.2);
        float w2 = sin(x * 27.0 - uTime * 0.72 + cos(x * 8.0 + uTime * 0.3) * 1.6);
        float w3 = sin(x * 42.0 + uTime * 0.95);
        float curtain = smoothstep(-0.35, 0.95, w1 * 0.55 + w2 * 0.32 + w3 * 0.18);
        // 垂直垂坠渐变：底部边缘明亮，向上如薄纱渐隐
        float vEdge = smoothstep(0.0, 0.22, y) * pow(1.0 - y, 1.85);
        // 左右两侧自然羽化消失
        float hEdge = smoothstep(0.0, 0.22, x) * smoothstep(1.0, 0.78, x);
        // 细微纵向极光光柱纹理
        float rays = 0.65 + 0.35 * sin(x * 95.0 + uTime * 1.1 + y * 4.0);
        vec3 col = mix(uColA, uColB, smoothstep(0.15, 0.65, y + w1 * 0.14));
        col = mix(col, uColC, smoothstep(0.45, 0.92, y + w2 * 0.18));
        float alpha = curtain * vEdge * hEdge * rays * (0.19 + uBoost * 0.22);
        gl_FragColor = vec4(col * (1.15 + uBoost * 0.65), alpha);
      }
    `,
    uniforms: {
      uTime: { value: 0 },
      uBoost: { value: 0 },
      uColA: { value: new THREE.Color(AURORA_THEMES.silver[0]) },
      uColB: { value: new THREE.Color(AURORA_THEMES.silver[1]) },
      uColC: { value: new THREE.Color(AURORA_THEMES.silver[2]) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 11.8, -28);
  mesh.rotation.x = 0.12;
  scene.add(mesh);

  let boost = 0;
  return {
    pulse(amount = 1.0) { boost = Math.min(1.6, Math.max(boost, amount)); },
    update(dt, elapsed, beat = 0) {
      boost = Math.max(0, boost - dt * 0.45);
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uBoost.value = boost + beat * 0.35;
    },
    setThemeKey(key) {
      const pal = AURORA_THEMES[key] || AURORA_THEMES.silver;
      mat.uniforms.uColA.value.set(pal[0]);
      mat.uniforms.uColB.value.set(pal[1]);
      mat.uniforms.uColC.value.set(pal[2]);
    },
  };
}

// ============================================================
// 2. 圣诞树螺旋追光彩灯串（190 颗暖金/红宝石/冰蓝小灯泡）
// ============================================================
function createFairyLights(root) {
  const COUNT = PERF.fairyCount;
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const heights = new Float32Array(COUNT);
  const phases = new Float32Array(COUNT);
  const idxArr = new Float32Array(COUNT);

  for (let i = 0; i < COUNT; i++) {
    const t = i / (COUNT - 1);
    const h = 0.03 + t * 0.92;
    const coneR = (1 - h) * TREE_BASE_R + 0.22;
    const angle = t * Math.PI * 2 * 6.5;
    // 轻微垂弧模拟真实灯串悬挂重力感
    const sag = Math.sin(t * Math.PI * 26.0) * 0.09;
    pos[i * 3] = Math.cos(angle) * coneR;
    pos[i * 3 + 1] = TREE_BASE_Y + h * TREE_HEIGHT - sag;
    pos[i * 3 + 2] = Math.sin(angle) * coneR;
    heights[i] = h;
    phases[i] = i * 0.55 + Math.random() * 1.2;
    idxArr[i] = t;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aIdx', new THREE.BufferAttribute(idxArr, 1));

  const dpr = PERF.dpr * PERF.sizeBoost;
  const mat = new THREE.ShaderMaterial({
    vertexShader: `
      attribute float aHeight;
      attribute float aPhase;
      attribute float aIdx;
      uniform float uTime;
      uniform float uGrow;
      uniform float uPixelRatio;
      uniform float uBeat;
      uniform float uParty;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vGlow;
      void main() {
        vColor = color;
        float rev = smoothstep(aHeight - 0.04, aHeight + 0.025, uGrow);
        // 追光波沿螺旋灯带流淌而上
        float chase = 0.5 + 0.5 * sin(aIdx * 36.0 - uTime * (3.2 + uParty * 3.5));
        float tw = 0.55 + 0.45 * sin(uTime * 4.2 + aPhase);
        vGlow = clamp(chase * 0.7 + tw * 0.45 + uBeat * 0.5 + uParty * 0.45, 0.25, 1.6);
        vAlpha = rev * clamp(0.45 + 0.55 * vGlow, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float sz = (6.4 + 4.8 * vGlow) * uPixelRatio;
        gl_PointSize = rev > 0.01 ? clamp(sz * (26.0 / max(1.0, -mv.z)), 2.5, 20.0) : 0.0;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      varying float vGlow;
      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 42.0);
        float halo = exp(-d * d * 7.5) * 0.65;
        float cH = exp(-abs(uv.y) * 38.0) * exp(-abs(uv.x) * 6.0) * 0.45;
        float cV = exp(-abs(uv.x) * 38.0) * exp(-abs(uv.y) * 6.0) * 0.45;
        float shape = clamp(core + halo + (cH + cV) * vGlow, 0.0, 1.0);
        vec3 col = mix(vColor, vec3(1.0), clamp(core * 0.72, 0.0, 0.85)) * (1.1 + 0.35 * vGlow);
        gl_FragColor = vec4(col, shape * vAlpha);
      }
    `,
    uniforms: {
      uTime: { value: 0 },
      uGrow: { value: 0 },
      uPixelRatio: { value: dpr },
      uBeat: { value: 0 },
      uParty: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
  });

  const points = new THREE.Points(geo, mat);
  root.add(points);

  const tmpC = new THREE.Color();
  function setThemeKey(key) {
    const pal = FAIRY_THEMES[key] || FAIRY_THEMES.silver;
    const attr = geo.attributes.color;
    for (let i = 0; i < COUNT; i++) {
      tmpC.set(pal[i % pal.length]);
      attr.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
    }
    attr.needsUpdate = true;
  }
  setThemeKey('silver');

  return {
    points,
    update(elapsed, grow, beat, party) {
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uGrow.value = grow;
      mat.uniforms.uBeat.value = beat;
      mat.uniforms.uParty.value = party;
    },
    setThemeKey,
  };
}

// ============================================================
// 3. 树身圣诞挂件（水晶彩球、金色铃铛、拐杖糖、晶钻雪花）
// ============================================================
function makeBaubleTex(hex) {
  const s = 128, c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  // 柔光外晕
  const glow = ctx.createRadialGradient(64, 68, 12, 64, 68, 56);
  glow.addColorStop(0, hex);
  glow.addColorStop(0.55, 'rgba(255,255,255,0.28)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, s, s);
  // 金色挂扣
  ctx.strokeStyle = '#ffe8a8';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(64, 21, 7, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#f5cf72';
  ctx.fillRect(55, 25, 18, 10);
  // 立体水晶球体
  const ball = ctx.createRadialGradient(50, 54, 4, 64, 68, 36);
  ball.addColorStop(0, '#ffffff');
  ball.addColorStop(0.28, hex);
  ball.addColorStop(0.82, hex);
  ball.addColorStop(1, 'rgba(10,16,32,0.72)');
  ctx.fillStyle = ball;
  ctx.beginPath(); ctx.arc(64, 68, 35, 0, Math.PI * 2); ctx.fill();
  // 腰部星光饰纹
  ctx.strokeStyle = 'rgba(255,250,220,0.68)';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(64, 68, 34, 0.25, Math.PI - 0.25); ctx.stroke();
  // 左上角高光月牙 + 十字钻芒
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath(); ctx.ellipse(51, 52, 8.5, 5, -0.55, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBellTex() {
  const s = 128, c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const glow = ctx.createRadialGradient(64, 64, 10, 64, 64, 58);
  glow.addColorStop(0, 'rgba(255,226,130,0.75)');
  glow.addColorStop(1, 'rgba(255,210,110,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, s, s);

  const drawBell = (cx, cy, tilt) => {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
    const g = ctx.createLinearGradient(-22, -24, 22, 24);
    g.addColorStop(0, '#fff7d4'); g.addColorStop(0.45, '#ffd468'); g.addColorStop(1, '#b87d24');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-12, -22);
    ctx.quadraticCurveTo(0, -30, 12, -22);
    ctx.quadraticCurveTo(18, 2, 26, 18);
    ctx.quadraticCurveTo(0, 26, -26, 18);
    ctx.quadraticCurveTo(-18, 2, -12, -22);
    ctx.closePath(); ctx.fill();
    // 铃舌
    ctx.fillStyle = '#fff1b8';
    ctx.beginPath(); ctx.arc(0, 22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  drawBell(48, 68, -0.26);
  drawBell(80, 68, 0.26);
  // 顶部红色丝带蝴蝶结
  ctx.fillStyle = '#ff5474';
  ctx.beginPath(); ctx.ellipse(50, 34, 14, 8, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(78, 34, 14, 8, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff859d';
  ctx.beginPath(); ctx.arc(64, 36, 7, 0, Math.PI * 2); ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCandyCaneTex() {
  const s = 128, c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const glow = ctx.createRadialGradient(64, 64, 10, 64, 64, 54);
  glow.addColorStop(0, 'rgba(255,180,200,0.48)');
  glow.addColorStop(1, 'rgba(255,150,180,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, s, s);

  ctx.save();
  ctx.translate(64, 66);
  ctx.rotate(-0.22);
  ctx.lineCap = 'round';
  // 白色糖体
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(8, 38);
  ctx.lineTo(8, -14);
  ctx.arc(-8, -14, 16, 0, Math.PI, true);
  ctx.stroke();
  // 红色螺旋条纹
  ctx.strokeStyle = '#ff4b6e';
  ctx.lineWidth = 13;
  ctx.setLineDash([9, 10]);
  ctx.beginPath();
  ctx.moveTo(8, 36);
  ctx.lineTo(8, -14);
  ctx.arc(-8, -14, 16, 0, Math.PI, true);
  ctx.stroke();
  ctx.setLineDash([]);
  // 小丝带结
  ctx.fillStyle = '#ffe082';
  ctx.beginPath(); ctx.arc(8, 6, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSnowflakeTex() {
  const s = 128, c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const cx = 64, cy = 64;
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 56);
  glow.addColorStop(0, 'rgba(255,255,255,0.92)');
  glow.addColorStop(0.35, 'rgba(185,232,255,0.42)');
  glow.addColorStop(1, 'rgba(140,210,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, s, s);

  ctx.strokeStyle = 'rgba(245,252,255,0.96)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -44); ctx.stroke();
    ctx.lineWidth = 2.1;
    // 两级对称晶枝
    ctx.beginPath();
    ctx.moveTo(0, -18); ctx.lineTo(-10, -27);
    ctx.moveTo(0, -18); ctx.lineTo(10, -27);
    ctx.moveTo(0, -31); ctx.lineTo(-9, -39);
    ctx.moveTo(0, -31); ctx.lineTo(9, -39);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChristmasOrnaments(root, snowflakeTex) {
  const group = new THREE.Group();
  root.add(group);

  const bellTex = makeBellTex();
  const caneTex = makeCandyCaneTex();
  let baubleTexList = ORNAMENT_THEMES.silver.map(makeBaubleTex);

  const COUNT = PERF.ornamentCount;
  const items = [];
  for (let i = 0; i < COUNT; i++) {
    const t = 0.06 + (i / (COUNT - 1)) * 0.84;
    const y = TREE_BASE_Y + t * TREE_HEIGHT;
    const r = (1 - t) * TREE_BASE_R + 0.34;
    const angle = i * 2.39996 + 1.25;

    const kindRoll = i % 9;
    let kind = 'bauble';
    let tex = baubleTexList[i % baubleTexList.length];
    let baseSize = (0.52 + (i % 3) * 0.1) * (1.08 - t * 0.32);

    if (kindRoll === 2) { kind = 'bell'; tex = bellTex; baseSize *= 1.18; }
    else if (kindRoll === 5) { kind = 'cane'; tex = caneTex; baseSize *= 1.15; }
    else if (kindRoll === 8) { kind = 'flake'; tex = snowflakeTex; baseSize *= 1.1; }

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
    const nebAng = i * 2.39996 + 0.7;
    const nebR = 7.4 + (i % 4) * 1.9;
    const nebulaPos = new THREE.Vector3(Math.cos(nebAng) * nebR, -1.8 + t * 10.5, Math.sin(nebAng) * nebR);

    sp.position.copy(treePos);
    sp.scale.setScalar(0.001);
    group.add(sp);
    items.push({
      sp, mat, kind, colorIdx: i % 5, heightNorm: t, baseSize,
      treePos, nebulaPos, phase: Math.random() * Math.PI * 2,
    });
  }

  return {
    group,
    update(dt, elapsed, grow, isTree, beat) {
      const spLerp = Math.min(1, dt * 3.4);
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const dst = isTree ? it.treePos : it.nebulaPos;
        it.sp.position.lerp(dst, spLerp);
        it.sp.position.y += Math.sin(elapsed * 1.6 + it.phase) * 0.0014;
        const show = grow >= it.heightNorm;
        const pulse = 1.0 + 0.07 * Math.sin(elapsed * 2.6 + it.phase) + beat * 0.14;
        const targetS = show ? it.baseSize * (isTree ? 1.0 : 1.35) * pulse : 0.001;
        const curS = THREE.MathUtils.lerp(it.sp.scale.x, targetS, Math.min(1, dt * 6.5));
        it.sp.scale.set(curS, curS, 1);
        it.mat.rotation = Math.sin(elapsed * 1.4 + it.phase) * 0.14;
      }
    },
    setThemeKey(key) {
      const oldList = baubleTexList;
      baubleTexList = (ORNAMENT_THEMES[key] || ORNAMENT_THEMES.silver).map(makeBaubleTex);
      for (const it of items) {
        if (it.kind === 'bauble') {
          it.mat.map = baubleTexList[it.colorIdx % baubleTexList.length];
          it.mat.needsUpdate = true;
        }
      }
      oldList.forEach((t) => t.dispose());
    },
  };
}

// ============================================================
// 4. 树底 3D 发光圣诞礼盒堆（14 个丝带蝴蝶结礼物盒环绕树脚）
// ============================================================
function makeGiftWrapTex(boxHex, ribbonHex) {
  const s = 128, c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, boxHex);
  g.addColorStop(1, '#12182b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  // 细微星点暗纹
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let x = 16; x < s; x += 24) {
    for (let y = 16; y < s; y += 24) {
      ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 十字缎面丝带
  ctx.fillStyle = ribbonHex;
  ctx.fillRect(s * 0.41, 0, s * 0.18, s);
  ctx.fillRect(0, s * 0.41, s, s * 0.18);
  // 丝带金边高光
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(s * 0.47, 0, s * 0.05, s);
  ctx.fillRect(0, s * 0.47, s, s * 0.05);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBaseGifts(root) {
  const group = new THREE.Group();
  root.add(group);

  const pairs = [
    ['#d9385a', '#ffe394'], // 圣诞红 + 香槟金带
    ['#2e74c8', '#eaf6ff'], // 星夜蓝 + 银白带
    ['#d4a24c', '#fff7dc'], // 鎏金 + 奶油白带
    ['#1e8c68', '#ffd97d'], // 祖母绿 + 暖金带
    ['#c95794', '#ffe8f5'], // 玫瑰粉 + 银粉带
  ];
  const mats = pairs.map(([b, r]) => new THREE.MeshBasicMaterial({ map: makeGiftWrapTex(b, r), transparent: true, opacity: 0.94 }));
  const bowMats = pairs.map(([, r]) => new THREE.MeshBasicMaterial({ color: r, transparent: true, opacity: 0.96 }));
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const bowGeo = new THREE.TorusGeometry(0.19, 0.045, 6, 14);

  const boxes = [];
  const COUNT = PERF.baseGiftCount;
  for (let i = 0; i < COUNT; i++) {
    const angle = (i / COUNT) * Math.PI * 2 + (i % 2) * 0.18;
    const radius = 3.55 + (i % 3) * 0.95 + Math.random() * 0.35;
    const w = 0.65 + (i % 3) * 0.24;
    const h = 0.56 + ((i + 1) % 3) * 0.22;
    const d = 0.62 + ((i + 2) % 3) * 0.22;

    const wrap = new THREE.Group();
    const mesh = new THREE.Mesh(boxGeo, mats[i % mats.length]);
    mesh.scale.set(w, h, d);
    wrap.add(mesh);

    // 顶部双环蝴蝶结
    const bow1 = new THREE.Mesh(bowGeo, bowMats[i % bowMats.length]);
    bow1.position.set(-0.11, h * 0.5 + 0.08, 0);
    bow1.rotation.set(0.4, 0.3, 0.5);
    const bow2 = new THREE.Mesh(bowGeo, bowMats[i % bowMats.length]);
    bow2.position.set(0.11, h * 0.5 + 0.08, 0);
    bow2.rotation.set(0.4, -0.3, -0.5);
    wrap.add(bow1, bow2);

    const baseY = TREE_BASE_Y + h * 0.5 - 0.15;
    wrap.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    wrap.rotation.y = angle + (i % 4) * 0.45;
    wrap.scale.setScalar(0.001);
    group.add(wrap);
    boxes.push({ wrap, baseY, phase: i * 0.85, revealAt: 0.35 + (i / COUNT) * 0.55 });
  }

  return {
    group,
    update(dt, elapsed, grow, isTree, beat) {
      for (const b of boxes) {
        const show = isTree && grow >= b.revealAt;
        const targetS = show ? (1.0 + beat * 0.09) : 0.001;
        const nextS = THREE.MathUtils.lerp(b.wrap.scale.x, targetS, Math.min(1, dt * 5.2));
        b.wrap.scale.setScalar(nextS);
        b.wrap.position.y = b.baseY + Math.sin(elapsed * 1.5 + b.phase) * 0.05;
      }
    },
  };
}

// ============================================================
// 5. 立体旋转六角水晶雪花（48 片大朵晶莹雪花前景飘落）
// ============================================================
function createCrystalSnowflakes(scene, snowflakeTex) {
  const group = new THREE.Group();
  scene.add(group);
  const flakes = [];
  const COUNT = PERF.crystalSnowCount;
  for (let i = 0; i < COUNT; i++) {
    const mat = new THREE.SpriteMaterial({
      map: snowflakeTex,
      color: 0xe6f6ff,
      transparent: true,
      opacity: 0.45 + Math.random() * 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    const sz = 0.45 + Math.random() * 0.72;
    sp.scale.set(sz, sz, 1);
    sp.position.set((Math.random() - 0.5) * 48, -5 + Math.random() * 28, -14 + Math.random() * 28);
    group.add(sp);
    flakes.push({
      sp, mat,
      vy: 0.55 + Math.random() * 0.75,
      vx: (Math.random() - 0.5) * 0.35,
      rotSpd: (Math.random() - 0.5) * 1.4,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return {
    update(dt, elapsed) {
      for (const f of flakes) {
        f.sp.position.y -= f.vy * dt;
        f.sp.position.x += (f.vx + Math.sin(elapsed * 0.8 + f.phase) * 0.32) * dt;
        f.mat.rotation += f.rotSpd * dt;
        if (f.sp.position.y < -6.5) {
          f.sp.position.y = 23;
          f.sp.position.x = (Math.random() - 0.5) * 48;
        }
      }
    },
    setTheme(th) {
      for (const f of flakes) f.mat.color.set(th.ribbonColor);
    },
  };
}

// ============================================================
// 6. 夜空周期性划过的许愿大流星
// ============================================================
function createSkyComets(scene, starTex, emitBurstFn) {
  const cometMat = new THREE.SpriteMaterial({
    map: starTex, color: 0xffffff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const comet = new THREE.Sprite(cometMat);
  comet.scale.set(2.2, 2.2, 1);
  comet.visible = false;
  scene.add(comet);

  let active = false;
  let t = 0;
  let cooldown = 6.5;
  let sx = -26, sy = 20, ex = 22, ey = 9, sz = -18;

  function launchComet() {
    active = true;
    t = 0;
    const fromLeft = Math.random() < 0.5;
    sx = fromLeft ? (-24 - Math.random() * 10) : (24 + Math.random() * 10);
    ex = fromLeft ? (18 + Math.random() * 10) : (-18 - Math.random() * 10);
    sy = 15 + Math.random() * 8;
    ey = 5 + Math.random() * 6;
    sz = -16 - Math.random() * 8;
    comet.visible = true;
  }

  return {
    launchComet,
    update(dt) {
      if (!active) {
        cooldown -= dt;
        if (cooldown <= 0) {
          launchComet();
          cooldown = 8.0 + Math.random() * 6.0;
        }
        return;
      }
      t += dt * 0.72;
      if (t >= 1.0) {
        active = false;
        comet.visible = false;
        return;
      }
      const x = sx + (ex - sx) * t;
      const y = sy + (ey - sy) * t - Math.sin(t * Math.PI) * 1.2;
      comet.position.set(x, y, sz);
      cometMat.opacity = Math.sin(t * Math.PI);
      if (emitBurstFn && Math.random() < 0.75) {
        emitBurstFn(x, y, sz, 3, 0.55, 0.05);
      }
    },
    setTheme(th) { cometMat.color.set(th.starTint); },
  };
}

// ============================================================
// 7. 🫶 双手比心专属：900 颗粉金碎钻立体心跳爱心特效
// ============================================================
function createDiamondHeart(scene, emitBurstFn) {
  const COUNT = PERF.heartCount;
  const basePos = new Float32Array(COUNT * 3);
  const scatterDir = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const sizes = new Float32Array(COUNT);
  const phases = new Float32Array(COUNT);

  const palette = ['#ff7eb8', '#ffa8d2', '#ffe09e', '#ffffff', '#ff5c9d', '#ffd4ec'];
  const tmpC = new THREE.Color();

  for (let i = 0; i < COUNT; i++) {
    const t = Math.random() * Math.PI * 2;
    const isRim = i < COUNT * 0.65;
    const fill = isRim ? (0.88 + Math.random() * 0.16) : Math.sqrt(Math.random()) * 0.88;
    const hx = 16 * Math.pow(Math.sin(t), 3) * 0.24 * fill;
    const hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.24 * fill;
    // 饱满立体微凸厚度：边缘收薄、中心略鼓
    const zThick = (1.0 - fill * 0.55) * 1.15;
    const hz = (Math.random() - 0.5) * zThick;

    basePos[i * 3] = hx;
    basePos[i * 3 + 1] = hy;
    basePos[i * 3 + 2] = hz;

    const len = Math.max(0.2, Math.hypot(hx, hy, hz));
    scatterDir[i * 3] = (hx / len) * (2.5 + Math.random() * 4.5);
    scatterDir[i * 3 + 1] = (hy / len) * (2.2 + Math.random() * 4.0) + 1.8;
    scatterDir[i * 3 + 2] = (hz / len) * (2.5 + Math.random() * 3.5);

    tmpC.set(palette[i % palette.length]);
    col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b;
    sizes[i] = isRim ? (4.4 + Math.random() * 4.8) : (2.6 + Math.random() * 3.2);
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
  geo.setAttribute('aScatter', new THREE.BufferAttribute(scatterDir, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const dpr = PERF.dpr * PERF.sizeBoost;
  const mat = new THREE.ShaderMaterial({
    vertexShader: `
      attribute vec3 aScatter;
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uOpacity;
      uniform float uDissolve;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vFlash;
      void main() {
        vColor = color;
        vec3 p = position + aScatter * uDissolve;
        p.x += sin(uTime * 1.6 + aPhase) * (0.06 + uDissolve * 0.45);
        p.y += cos(uTime * 1.4 + aPhase) * (0.06 + uDissolve * 0.35);
        float tw = 0.55 + 0.45 * sin(uTime * 4.5 + aPhase);
        vFlash = pow(max(0.0, sin(uTime * 5.2 + aPhase * 1.7)), 8.0);
        vAlpha = uOpacity * clamp(0.6 + 0.4 * tw + vFlash * 0.35, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float sz = aSize * (0.85 + 0.42 * tw + vFlash * 0.45) * uPixelRatio;
        gl_PointSize = uOpacity > 0.01 ? clamp(sz * (26.0 / max(1.0, -mv.z)), 1.6, 16.0) : 0.0;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      varying float vFlash;
      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 36.0);
        float cH = exp(-abs(uv.y) * 42.0) * exp(-abs(uv.x) * 6.2);
        float cV = exp(-abs(uv.x) * 42.0) * exp(-abs(uv.y) * 6.2);
        float shape = clamp(core + (cH + cV) * (0.5 + 0.65 * vFlash), 0.0, 1.0);
        vec3 col = mix(vColor, vec3(1.0), clamp(core * 0.45 + vFlash * 0.35, 0.0, 0.85)) * (1.15 + 0.35 * vFlash);
        gl_FragColor = vec4(col, shape * vAlpha);
      }
    `,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uOpacity: { value: 0 },
      uDissolve: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
  });

  const group = new THREE.Group();
  group.position.set(0, 4.2, 5.2);
  group.visible = false;
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  group.add(pts);
  scene.add(group);

  let active = false;
  let age = 0;
  const DURATION = 6.2;

  function trigger() {
    active = true;
    age = 0;
    group.visible = true;
    group.scale.setScalar(0.08);
    mat.uniforms.uDissolve.value = 0;
    if (emitBurstFn) emitBurstFn(0, 4.2, 5.2, 70, 1.9, 0.45);
  }

  function update(dt, elapsed) {
    if (!active) return;
    age += dt;
    if (age >= DURATION) {
      active = false;
      group.visible = false;
      mat.uniforms.uOpacity.value = 0;
      return;
    }
    mat.uniforms.uTime.value = elapsed;
    const enter = Math.min(1, age / 0.75);
    const easeEnter = 1 - Math.pow(1 - enter, 3);
    const fadeStart = DURATION - 1.6;
    const exit = age > fadeStart ? (age - fadeStart) / 1.6 : 0;

    // 真实双拍心跳节奏（咚-咚，停顿）
    const beatPhase = (age * 1.65) % 1.0;
    const heartbeat = Math.exp(-Math.pow((beatPhase - 0.16) * 14, 2)) * 0.12
      + Math.exp(-Math.pow((beatPhase - 0.34) * 14, 2)) * 0.08;

    group.scale.setScalar(easeEnter * (1.0 + heartbeat));
    group.rotation.y = Math.sin(age * 0.9) * 0.32;
    group.position.y = 4.2 + Math.sin(age * 1.4) * 0.25 + exit * 1.2;

    mat.uniforms.uOpacity.value = easeEnter * (1 - exit * exit);
    mat.uniforms.uDissolve.value = exit * exit * 1.15;

    if (emitBurstFn && exit < 0.6 && Math.random() < 0.25) {
      const a = Math.random() * Math.PI * 2;
      emitBurstFn(Math.cos(a) * 2.4, 4.2 + Math.sin(a) * 1.8, 5.2, 3, 0.85, 0.4);
    }
  }

  return { trigger, update };
}

// ============================================================
// 统一入口：创建全部高定圣诞装饰与极光特效
// ============================================================
export function createChristmasDecor(root, scene, starTex, emitSkyBurstFn) {
  const snowflakeTex = makeSnowflakeTex();
  const aurora = createAuroraCurtain(scene);
  const fairyLights = createFairyLights(root);
  const ornaments = createChristmasOrnaments(root, snowflakeTex);
  const baseGifts = createBaseGifts(root);
  const crystalSnow = createCrystalSnowflakes(scene, snowflakeTex);
  const comets = createSkyComets(scene, starTex, emitSkyBurstFn);
  const diamondHeart = createDiamondHeart(scene, emitSkyBurstFn);

  let partyEnergy = 0;

  return {
    pulseCelebration(amount = 1.35) {
      partyEnergy = Math.min(1.5, Math.max(partyEnergy, amount));
      aurora.pulse(amount);
      comets.launchComet();
    },
    pulseAurora(amount = 0.85) {
      aurora.pulse(amount);
    },
    triggerHeart() {
      diamondHeart.trigger();
      aurora.pulse(1.25);
      comets.launchComet();
    },
    update(dt, elapsed, grow, isTree, beat) {
      partyEnergy = Math.max(0, partyEnergy - dt * 0.25);
      aurora.update(dt, elapsed, beat);
      fairyLights.points.visible = isTree;
      if (isTree) fairyLights.update(elapsed, grow, beat, partyEnergy);
      ornaments.update(dt, elapsed, grow, isTree, beat);
      baseGifts.update(dt, elapsed, grow, isTree, beat);
      crystalSnow.update(dt, elapsed);
      comets.update(dt);
      diamondHeart.update(dt, elapsed);
    },
    setTheme(key, th) {
      aurora.setThemeKey(key);
      fairyLights.setThemeKey(key);
      ornaments.setThemeKey(key);
      crystalSnow.setTheme(th);
      comets.setTheme(th);
    },
  };
}
