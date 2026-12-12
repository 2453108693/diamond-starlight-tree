// 星钻圣诞树 · 高密碎钻轻纱笼罩、满钻北极星、100% GPU 驱动漫天碎钻星雪
import * as THREE from 'three';
import { TREE_BASE_Y, TREE_HEIGHT, TREE_BASE_R, PERF } from './config.js';

// 1. 圣诞树外圈「丰盈碎钻笼罩轻纱」（电脑 24000 / 手机端轻量化防过度绘制）
export function createGossamerVeil(root) {
  const veilGroup = new THREE.Group();
  root.add(veilGroup);

  const dpr = PERF.dpr * PERF.sizeBoost;
  const COUNT = PERF.veilCount;
  const pos = new Float32Array(COUNT * 3);
  const heights = new Float32Array(COUNT);
  const spreads = new Float32Array(COUNT);
  const phases = new Float32Array(COUNT);
  const kinds = new Float32Array(COUNT);

  for (let i = 0; i < COUNT; i++) {
    const h = 1.0 - Math.pow(Math.random(), 0.58);
    const y = TREE_BASE_Y + h * TREE_HEIGHT + (Math.random() - 0.5) * 0.52;
    const spread = Math.pow(Math.random(), 1.65);
    const coneR = (1 - h) * TREE_BASE_R + 0.1;
    const outerOffset = spread * (0.95 + (1 - h) * 2.35);
    const r = coneR + outerOffset;
    const a = Math.random() * Math.PI * 2;

    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(a) * r;
    heights[i] = h;
    spreads[i] = spread;
    phases[i] = Math.random() * Math.PI * 2;
    kinds[i] = Math.random();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
  geo.setAttribute('aSpread', new THREE.BufferAttribute(spreads, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

  const veilMat = new THREE.ShaderMaterial({
    vertexShader: `
      attribute float aHeight;
      attribute float aSpread;
      attribute float aPhase;
      attribute float aKind;
      uniform float uTime;
      uniform float uGrow;
      uniform float uPixelRatio;
      uniform float uMistMaxPx;
      varying float vAlpha;
      varying float vKind;
      varying float vSpark;
      void main() {
        float rev = smoothstep(aHeight - 0.08, aHeight + 0.05, uGrow);
        vec3 p = position;
        float drift = 0.1 + aSpread * 0.28;
        p.x += sin(uTime * 0.45 + aPhase + aHeight * 4.2) * drift;
        p.y += cos(uTime * 0.36 + aPhase * 1.3) * (drift * 0.65);
        p.z += cos(uTime * 0.45 + aPhase * 0.9 + aHeight * 4.2) * drift;

        float outerFade = pow(1.0 - aSpread, 1.15);
        float tw = 0.52 + 0.48 * sin(uTime * (2.0 + aKind * 2.8) + aPhase);
        float flash = pow(max(0.0, sin(uTime * 3.4 + aPhase * 2.1)), 10.0);
        vKind = aKind;
        vSpark = flash;

        float isMist = step(0.8, aKind);
        float baseAlpha = mix(0.38 + 0.54 * tw + flash * 0.48, 0.095 + 0.08 * tw, isMist);
        vAlpha = rev * outerFade * baseAlpha;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float rawSz = mix(1.6 + 1.85 * tw + flash * 2.8, 6.2 + 5.2 * tw, isMist);
        float maxPx = mix(6.8, uMistMaxPx, isMist);
        gl_PointSize = rev > 0.01 ? clamp(rawSz * uPixelRatio * (25.0 / max(1.0, -mv.z)), 1.15, maxPx) : 0.0;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying float vAlpha;
      varying float vKind;
      varying float vSpark;
      void main() {
        if (vAlpha < 0.005) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;

        float isMist = step(0.8, vKind);
        float gemCore = exp(-d * d * 40.0);
        float cH = exp(-abs(uv.y) * 44.0) * exp(-abs(uv.x) * 7.2);
        float cV = exp(-abs(uv.x) * 44.0) * exp(-abs(uv.y) * 7.2);
        float gemShape = clamp(gemCore + (cH + cV) * 0.78 * (0.25 + 0.75 * vSpark), 0.0, 1.0);
        float mistShape = pow(1.0 - d * 2.0, 2.3);

        float shape = mix(gemShape, mistShape, isMist);
        // 淡雅柔和的钻光轻纱（降低约 20% 饱和度，闪亮通透）
        vec3 col = mix(mix(uColorB, uColorA, 0.48 + 0.42 * vSpark), uColorA, isMist);
        col = mix(col, vec3(1.0), gemCore * 0.26 * (1.0 - isMist)) * (1.12 + 0.32 * vSpark);
        gl_FragColor = vec4(col, shape * vAlpha);
      }
    `,
    uniforms: {
      uColorA: { value: new THREE.Color('#eef7ff') },
      uColorB: { value: new THREE.Color('#8ac4ff') },
      uTime: { value: 0 },
      uGrow: { value: 0 },
      uPixelRatio: { value: dpr },
      uMistMaxPx: { value: PERF.veilMistMaxPx },
    },
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
  });

  veilGroup.add(new THREE.Points(geo, veilMat));
  return {
    group: veilGroup,
    update(time, grow) { veilMat.uniforms.uTime.value = time; veilMat.uniforms.uGrow.value = grow; },
    setTheme(th) { veilMat.uniforms.uColorA.value.set(th.ribbonColor); veilMat.uniforms.uColorB.value.set(th.accent); },
  };
}

// 2. 树顶「满钻镶嵌碎钻北极星」（480 颗独立闪耀火彩的小碎钻）
export function createDiamondPolaris(root, starTex) {
  const starGroup = new THREE.Group();
  starGroup.position.set(0, TREE_BASE_Y + TREE_HEIGHT + 0.52, 0);
  root.add(starGroup);

  const COUNT = PERF.polarisCount;
  const coreCount = Math.floor(COUNT * 0.27);
  const pos = new Float32Array(COUNT * 3), sizes = new Float32Array(COUNT), phases = new Float32Array(COUNT), weights = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    let x = 0, y = 0, z = 0, sz = 3.2, w = 0.5;
    if (i < coreCount) {
      const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1), r = Math.pow(Math.random(), 0.55) * 0.34;
      x = r * Math.sin(v) * Math.cos(u); y = r * Math.cos(v) * 1.15; z = r * Math.sin(v) * Math.sin(u) * 0.55;
      sz = 2.6 + Math.random() * 2.8; w = 1.0;
    } else {
      const rayIdx = i % 16, angle = (rayIdx * Math.PI) / 8, isMain = rayIdx % 4 === 0, isMid = rayIdx % 4 === 2;
      const maxLen = isMain ? (rayIdx === 4 || rayIdx === 12 ? 1.55 : 1.38) : (isMid ? 0.96 : 0.62);
      const dist = 0.14 + Math.pow(Math.random(), 1.35) * maxLen;
      const perp = (Math.random() - 0.5) * (1.0 - dist / (maxLen + 0.2)) * (isMain ? 0.11 : 0.07);
      x = Math.cos(angle) * dist - Math.sin(angle) * perp;
      y = Math.sin(angle) * dist + Math.cos(angle) * perp;
      z = (Math.random() - 0.5) * (0.14 * (1 - dist / (maxLen + 0.25)));
      sz = (isMain ? 2.4 : 1.8) + Math.random() * 3.0 * (1 - dist / (maxLen + 0.35)); w = isMain ? 0.95 : 0.65;
    }
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    sizes[i] = sz; phases[i] = Math.random() * Math.PI * 2; weights[i] = w;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aWeight', new THREE.BufferAttribute(weights, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: `
      attribute float aSize; attribute float aPhase; attribute float aWeight;
      uniform float uTime; uniform float uPixelRatio; uniform float uOpacity;
      varying float vGlint; varying float vAlpha;
      void main() {
        float tw = 0.45 + 0.55 * sin(uTime * (3.2 + aWeight * 2.6) + aPhase);
        float flash = pow(max(0.0, sin(uTime * 4.5 + aPhase * 2.1)), 10.0);
        vGlint = clamp(tw * 0.55 + flash * 0.95, 0.2, 1.35);
        vAlpha = uOpacity * clamp(0.55 + 0.45 * tw + flash * 0.3, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = uOpacity > 0.01 ? clamp(aSize * (0.8 + 0.48 * vGlint) * uPixelRatio * (24.0 / max(1.0, -mv.z)), 1.4, 11.0) : 0.0;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uTint; varying float vGlint; varying float vAlpha;
      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5; float d = length(uv); if (d > 0.5) discard;
        float core = exp(-d * d * 42.0);
        float cH = exp(-abs(uv.y) * 46.0) * exp(-abs(uv.x) * 7.5);
        float cV = exp(-abs(uv.x) * 46.0) * exp(-abs(uv.y) * 7.5);
        float shape = clamp(core + (cH + cV) * 0.78 * vGlint, 0.0, 1.0);
        vec3 col = mix(uTint, vec3(1.0), clamp(core * 0.34 + vGlint * 0.22, 0.0, 0.65)) * (1.18 + 0.28 * vGlint);
        gl_FragColor = vec4(col, shape * vAlpha);
      }
    `,
    uniforms: { uTint: { value: new THREE.Color('#c8ebff') }, uTime: { value: 0 }, uPixelRatio: { value: PERF.dpr * PERF.sizeBoost }, uOpacity: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
  });
  const gemStarPoints = new THREE.Points(geo, mat);
  starGroup.add(gemStarPoints);

  const sheenMat = new THREE.SpriteMaterial({ map: starTex, color: 0xdff5ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const sheenSprite = new THREE.Sprite(sheenMat);
  sheenSprite.scale.set(2.9, 2.9, 1);
  starGroup.add(sheenSprite);

  return {
    group: starGroup,
    update(time, opacity, scaleMul, invRootQuat, camQuat) {
      mat.uniforms.uTime.value = time; mat.uniforms.uOpacity.value = opacity; sheenMat.opacity = opacity * 0.42;
      starGroup.scale.setScalar(Math.max(0.001, scaleMul));
      starGroup.quaternion.copy(invRootQuat).multiply(camQuat);
      gemStarPoints.rotation.y = Math.sin(time * 0.85) * 0.35;
      gemStarPoints.rotation.z = Math.sin(time * 0.5) * 0.08;
    },
    setTheme(th) { mat.uniforms.uTint.value.set(th.accent); sheenMat.color.set(th.starTint); },
  };
}

// 3. 漫天飘落「碎钻星雪」（100% GPU 顶点着色器驱动下落与摇曳，零 CPU 循环与零每帧显存上传）
export function createFallingDiamonds(scene) {
  const COUNT = PERF.snowCount;
  const pos = new Float32Array(COUNT * 3);
  const speeds = new Float32Array(COUNT);
  const sizes = new Float32Array(COUNT);
  const phases = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 66;
    pos[i * 3 + 1] = -6 + Math.random() * 36;
    pos[i * 3 + 2] = -24 + Math.random() * 44;
    speeds[i] = 0.55 + Math.random() * 0.95;
    sizes[i] = Math.random() < 0.24 ? (4.8 + Math.random() * 4.4) : (2.2 + Math.random() * 2.6);
    phases[i] = Math.random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: `
      attribute float aSpeed; attribute float aSize; attribute float aPhase;
      uniform float uTime; uniform float uPixelRatio;
      varying float vGlint; varying float vRot;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * aSpeed + 6.0, 36.0) - 6.0;
        p.x += sin(uTime * 0.9 + aPhase) * 0.45;
        float tw = 0.4 + 0.6 * sin(uTime * 2.8 + aPhase);
        float glint = pow(max(0.0, sin(uTime * 3.9 + aPhase * 1.8)), 8.0);
        vGlint = clamp(tw * 0.6 + glint * 0.95, 0.25, 1.35);
        vRot = uTime * 0.8 + aPhase;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSize * (0.78 + 0.45 * vGlint) * uPixelRatio * (22.0 / max(1.0, -mv.z)), 1.5, 13.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uTint; varying float vGlint; varying float vRot;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv); if (d > 0.5) discard;
        float cs = cos(vRot), sn = sin(vRot);
        vec2 ruv = mat2(cs, -sn, sn, cs) * uv;
        float diamond = smoothstep(0.18, 0.04, abs(ruv.x) + abs(ruv.y));
        float cH = exp(-abs(uv.y) * 44.0) * exp(-abs(uv.x) * 7.0);
        float cV = exp(-abs(uv.x) * 44.0) * exp(-abs(uv.y) * 7.0);
        float shape = clamp(diamond * 0.85 + (cH + cV) * (0.45 + 0.7 * vGlint), 0.0, 1.0);
        vec3 col = mix(uTint, vec3(1.0), clamp(diamond * 0.3 + vGlint * 0.25, 0.0, 0.6)) * (1.15 + 0.3 * vGlint);
        gl_FragColor = vec4(col, shape * clamp(0.52 + 0.48 * vGlint, 0.0, 0.98));
      }
    `,
    uniforms: { uTint: { value: new THREE.Color('#cceaff') }, uTime: { value: 0 }, uPixelRatio: { value: PERF.dpr * PERF.sizeBoost } },
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
  });
  const snowPts = new THREE.Points(geo, mat);
  snowPts.frustumCulled = false;
  scene.add(snowPts);

  return {
    update(_dt, elapsed) { mat.uniforms.uTime.value = elapsed; },
    setTheme(th) { mat.uniforms.uTint.value.set(th.accent); },
  };
}
