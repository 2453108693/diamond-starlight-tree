// 星钻圣诞树 · 双手 42 关节 + 13 种互斥手势高精度 3D 识别引擎
// 单手（10 种）：✊握拳 / 🖐张手旋树 / 👌OK照片 / ✌️比耶烟花 / 👍点赞圣诞老人 / 👎倒赞音乐
//                / 🤟我爱你圣诞狂欢 / 🤙666切主题 / 3️⃣三指切形态 / ☝️单指左雨右花上极光
// 双手（3 种）：🫶双手比心(3D粉金碎钻爱心) / 🙏双手合十(放飞许愿流星) / 🙌双手拉开合拢(无级缩放)
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

const IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
  || (typeof window !== 'undefined' && window.innerWidth <= 820 && 'ontouchstart' in window);

export function createGestureController({ video, camBox, gestureBtn, gestureTag, onToast, handlers }) {
  let handLandmarker = null;
  let running = false;
  let loading = false;
  let rafId = null;
  let timerId = null;
  let readyCheckTimer = null;
  let seenHandOnce = false;

  const frameCanvas = document.createElement('canvas');
  const frameCtx = frameCanvas.getContext('2d', { willReadFrequently: true });

  // 预加载共享缓存 + 浏览器 Cache API 永久离线缓存（二次打开 0 流量秒开；首次在 GitHub Pages 自动并发竞速多 CDN 节点）
  const CACHE_NAME = 'starlight-mediapipe-v1';
  let bundlePromise = null;
  let loadedFromCache = false;
  let modelProgress = 0;
  let progressListener = null;

  // 单手 & 双手滑动窗口投票与平滑状态
  let poseWindow = [];
  let twoHandWindow = [];
  let lastTriggeredPose = 'NONE';
  let lastTwoHandPose = 'NONE';
  let lastActionAt = 0;
  let lastSwipeAt = 0;
  let lastDetectMs = 0;
  let wasPaused = false;
  let pinchArmed = true;
  let fingerHistory = [];
  let smoothPalmX = 0;
  let hasSmoothPalm = false;
  let smoothSpan = 0;
  let hasSmoothSpan = false;

  // 隐藏视频置于不透明 3D 画布底层（z-index: 0），保持真实解码尺寸防止手机浏览器冻结视频流
  function applyHiddenVideoStyle() {
    camBox.style.cssText = 'position:fixed;left:0;top:0;z-index:0;width:160px;height:120px;opacity:0.01;overflow:hidden;border:0;background:transparent;box-shadow:none;pointer-events:none;';
    video.style.cssText = 'display:block;width:160px;height:120px;object-fit:cover;pointer-events:none;';
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    if (gestureTag) gestureTag.style.display = 'none';
  }
  applyHiddenVideoStyle();

  function resolveAsset(relPath) {
    return new URL(relPath, document.baseURI).href;
  }

  // 若部署在 *.github.io/<repo>/，自动生成 jsDelivr 多节点镜像并发竞速，大幅提速国内手机首次拉取
  function buildCandidateUrls(relPath) {
    const localUrl = resolveAsset(relPath);
    const cleanRel = relPath.replace(/^\.\//, '');
    const host = (typeof location !== 'undefined' ? location.hostname : '') || '';
    const m = host.match(/^([^.]+)\.github\.io$/i);
    if (!m) return [localUrl];
    const owner = m[1];
    const segs = (location.pathname || '/').split('/').filter(Boolean);
    const repo = segs[0];
    if (!repo) return [localUrl];
    return [
      `https://cdn.jsdelivr.net/gh/${owner}/${repo}@main/${cleanRel}`,
      `https://fastly.jsdelivr.net/gh/${owner}/${repo}@main/${cleanRel}`,
      `https://gcore.jsdelivr.net/gh/${owner}/${repo}@main/${cleanRel}`,
      localUrl,
    ];
  }

  // 并发竞速获取最先返回 HTTP 200 的源，胜出后立即中断其余慢节点
  async function fetchFastestResponse(urls) {
    if (urls.length === 1) {
      const r = await fetch(urls[0]);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r;
    }
    const ctrls = urls.map(() => new AbortController());
    let winnerIdx = -1;
    try {
      const res = await Promise.any(urls.map(async (u, idx) => {
        const r = await fetch(u, { signal: ctrls[idx].signal, mode: 'cors' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        winnerIdx = idx;
        return r;
      }));
      ctrls.forEach((c, idx) => { if (idx !== winnerIdx) { try { c.abort(); } catch {} } });
      return res;
    } catch {
      // 全部并发竞速失败时兜底直连本站路径
      const r = await fetch(urls[urls.length - 1]);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r;
    }
  }

  async function fetchCachedBytes(relPath, mime, expectedBytes, onBytes) {
    const cacheKey = resolveAsset(relPath);
    // 1. 优先命中手机本地永久 Cache Storage（二次访问 0 网络耗时）
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(CACHE_NAME);
        const hit = await cache.match(cacheKey);
        if (hit) {
          const buf = new Uint8Array(await hit.arrayBuffer());
          if (buf.byteLength > 1024) {
            onBytes?.(buf.byteLength);
            return { bytes: buf, fromCache: true };
          }
        }
      } catch {}
    }

    // 2. 首次访问：多 CDN + 本站竞速下载并流式统计真实进度（中途断流自动回退本站）
    async function readResponseBytes(res) {
      if (!res.body || !res.body.getReader) {
        const b = new Uint8Array(await res.arrayBuffer());
        onBytes?.(b.byteLength);
        return b;
      }
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        onBytes?.(Math.min(expectedBytes, received));
      }
      const b = new Uint8Array(received);
      let offset = 0;
      for (const c of chunks) { b.set(c, offset); offset += c.byteLength; }
      onBytes?.(expectedBytes);
      return b;
    }

    let bytes;
    try {
      const res = await fetchFastestResponse(buildCandidateUrls(relPath));
      bytes = await readResponseBytes(res);
    } catch {
      const fallback = await fetch(cacheKey);
      if (!fallback.ok) throw new Error(`HTTP ${fallback.status}`);
      bytes = await readResponseBytes(fallback);
    }

    // 3. 写入本地 Cache Storage 永久持久化
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(cacheKey, new Response(bytes, {
          status: 200,
          headers: { 'Content-Type': mime },
        }));
      } catch {}
    }
    return { bytes, fromCache: false };
  }

  function loadMediaPipeBundle() {
    if (!bundlePromise) {
      bundlePromise = (async () => {
        const simd = await FilesetResolver.isSimdSupported();
        const suffix = simd ? 'wasm_internal' : 'wasm_nosimd_internal';
        const loaderRel = `./vendor/mediapipe/wasm/vision_${suffix}.js`;
        const wasmRel = `./vendor/mediapipe/wasm/vision_${suffix}.wasm`;
        const modelRel = './vendor/mediapipe/hand_landmarker.task';

        const expLoader = 206000;
        const expWasm = 8690000;
        const expModel = 7819105;
        const totalExp = expLoader + expWasm + expModel;
        const got = [0, 0, 0];
        const report = (idx, n) => {
          got[idx] = n;
          const pct = Math.min(99, Math.round(((got[0] + got[1] + got[2]) / totalExp) * 100));
          if (pct > modelProgress) {
            modelProgress = pct;
            progressListener?.(pct);
          }
        };

        // 三个文件并行下载/读本地缓存，手机首屏即可跑满带宽
        const [loaderRes, wasmRes, modelRes] = await Promise.all([
          fetchCachedBytes(loaderRel, 'text/javascript; charset=utf-8', expLoader, (n) => report(0, n)),
          fetchCachedBytes(wasmRel, 'application/wasm', expWasm, (n) => report(1, n)),
          fetchCachedBytes(modelRel, 'application/octet-stream', expModel, (n) => report(2, n)),
        ]);

        loadedFromCache = loaderRes.fromCache && wasmRes.fromCache && modelRes.fromCache;
        modelProgress = 100;
        progressListener?.(100);

        const wasmLoaderPath = URL.createObjectURL(new Blob([loaderRes.bytes], { type: 'text/javascript' }));
        const wasmBinaryPath = URL.createObjectURL(new Blob([wasmRes.bytes], { type: 'application/wasm' }));
        return { vision: { wasmLoaderPath, wasmBinaryPath }, modelBytes: modelRes.bytes };
      })().catch((err) => {
        bundlePromise = null;
        modelProgress = 0;
        throw err;
      });
    }
    return bundlePromise;
  }

  // 页面点亮 1.2 秒后静默预加载/读取本地缓存，看完开场动画即可秒开手势
  setTimeout(() => {
    if (document.hidden) return;
    loadMediaPipeBundle().catch(() => {});
  }, 1200);

  async function ensureLandmarker() {
    if (handLandmarker) return handLandmarker;
    const { vision, modelBytes } = await loadMediaPipeBundle();
    gestureBtn.textContent = loadedFromCache ? '✋ 缓存秒开中…' : '✋ 初始化双手识别引擎…';

    const commonOpts = {
      runningMode: 'VIDEO',
      numHands: 2, // 升级双手 42 关节识别：支持双手比心、双手合十、双手缩放
      minHandDetectionConfidence: 0.48,
      minHandPresenceConfidence: 0.48,
      minTrackingConfidence: 0.48,
    };

    if (IS_MOBILE) {
      handLandmarker = await HandLandmarker.createFromOptions(vision, {
        ...commonOpts,
        baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate: 'CPU' },
      });
      return handLandmarker;
    }

    try {
      handLandmarker = await HandLandmarker.createFromOptions(vision, {
        ...commonOpts,
        baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate: 'GPU' },
      });
    } catch (gpuErr) {
      console.warn('[Gesture] GPU delegate unavailable, falling back to CPU:', gpuErr);
      handLandmarker = await HandLandmarker.createFromOptions(vision, {
        ...commonOpts,
        baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate: 'CPU' },
      });
    }
    return handLandmarker;
  }

  async function requestCameraStream() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const err = new Error('UNSUPPORTED_CAMERA');
      err.name = 'UnsupportedCameraError';
      throw err;
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'user' }, width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 30 } },
        audio: false,
      });
    } catch (e) {
      if (e && (e.name === 'OverconstrainedError' || e.name === 'ConstraintNotSatisfiedError')) {
        return await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
          .catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }));
      }
      throw e;
    }
  }

  // ============================================================
  // 单手高精度 3D 生物力学分类器（10 种完全互斥手势）
  // ============================================================
  function classifyHand(lm2d, lm3d, aspect) {
    const use3D = Array.isArray(lm3d) && lm3d.length >= 21;
    const pts = use3D ? lm3d : lm2d;
    const sx = use3D ? 1 : aspect;
    const sz = use3D ? 1 : 0;

    const dist = (a, b) => Math.hypot((a.x - b.x) * sx, a.y - b.y, ((a.z || 0) - (b.z || 0)) * sz);
    const cosAngle = (a, b, c) => {
      const v1x = (b.x - a.x) * sx, v1y = b.y - a.y, v1z = ((b.z || 0) - (a.z || 0)) * sz;
      const v2x = (c.x - b.x) * sx, v2y = c.y - b.y, v2z = ((c.z || 0) - (b.z || 0)) * sz;
      const len1 = Math.hypot(v1x, v1y, v1z);
      const len2 = Math.hypot(v2x, v2y, v2z);
      if (len1 < 1e-5 || len2 < 1e-5) return 0;
      return (v1x * v2x + v1y * v2y + v1z * v2z) / (len1 * len2);
    };

    const wrist = pts[0];
    const palm = Math.max(use3D ? 0.03 : 0.04, dist(wrist, pts[9]));

    const fingerState = (mcp, pip, dip, tip) => {
      const cPip = cosAngle(pts[mcp], pts[pip], pts[tip]);
      const cDip = cosAngle(pts[pip], pts[dip], pts[tip]);
      const ratio = dist(pts[tip], wrist) / Math.max(1e-5, dist(pts[pip], wrist));
      const ext = cPip > 0.56 && cDip > 0.34 && ratio > 1.06;
      const curl = cPip < 0.30 || ratio < 1.01;
      return { ext, curl };
    };

    const idx = fingerState(5, 6, 7, 8);
    const mid = fingerState(9, 10, 11, 12);
    const ring = fingerState(13, 14, 15, 16);
    const pinky = fingerState(17, 18, 19, 20);

    const pinchRatio = dist(pts[4], pts[8]) / palm;
    const thumbStraight = cosAngle(pts[1], pts[2], pts[4]) > 0.52 && dist(pts[4], pts[17]) > palm * 0.90;
    const thumbUp = thumbStraight && (lm2d[4].y < lm2d[2].y - 0.05) && (lm2d[4].y < lm2d[5].y - 0.02);
    const thumbDown = thumbStraight && (lm2d[4].y > lm2d[2].y + 0.05) && (lm2d[4].y > lm2d[17].y + 0.01);

    // 1. 四指全部收拢：区分 👍 点赞 / 👎 倒赞 / ✊ 握拳
    if (idx.curl && mid.curl && ring.curl && pinky.curl) {
      if (thumbUp) return { pose: 'THUMBS_UP', pinchRatio };
      if (thumbDown) return { pose: 'THUMBS_DOWN', pinchRatio };
      return { pose: 'FIST', pinchRatio };
    }

    // 2. 🤟 我爱你 / 摇滚（食指 + 小指伸直，中指 + 无名指弯曲）-> 一键圣诞狂欢盛典
    if (idx.ext && mid.curl && ring.curl && pinky.ext) {
      return { pose: 'ILY', pinchRatio };
    }

    // 3. 🤙 666 / 打电话（拇指 + 小指伸直，食指/中指/无名指弯曲）-> 循环切换四大星海主题
    if (thumbStraight && idx.curl && mid.curl && ring.curl && pinky.ext) {
      return { pose: 'SHAKA', pinchRatio };
    }

    // 4. ☝️ 单根食指（仅食指伸直，用于左雨/右花/上极光）
    if (idx.ext && mid.curl && ring.curl && pinky.curl) {
      return { pose: 'POINT', pinchRatio };
    }

    // 5. 👌 OK 捏合（拇指食指 3D 捏紧，中指与无名指/小指伸展，与三指/握拳彻底隔离）
    if (pinchRatio < 0.42 && mid.ext && (ring.ext || pinky.ext)) {
      return { pose: 'PINCH', pinchRatio };
    }

    // 6. 3️⃣ 竖起三指（食指 + 中指 + 无名指伸直，小指弯曲，拇食指张开）-> 循环切换四大粒子形态
    if (idx.ext && mid.ext && ring.ext && pinky.curl && pinchRatio > 0.42) {
      return { pose: 'THREE', pinchRatio };
    }

    // 7. ✌️ 比耶（食指 + 中指伸直，无名指 + 小指弯曲）-> 四层星环烟花
    if (idx.ext && mid.ext && ring.curl && pinky.curl && pinchRatio > 0.40) {
      return { pose: 'PEACE', pinchRatio };
    }

    // 8. 🖐 五指舒展张开 -> 散开星云 + 移掌旋树
    if (idx.ext && mid.ext && ring.ext && pinky.ext && pinchRatio > 0.44) {
      return { pose: 'OPEN', pinchRatio };
    }

    return { pose: 'NEUTRAL', pinchRatio };
  }

  // ============================================================
  // 双手几何组合分类器（🫶 双手比心 / 🙏 双手合十 / 🙌 双手缩放）
  // ============================================================
  function classifyTwoHands(lmA, lmB, handA, handB, aspect) {
    const d2 = (p, q) => Math.hypot((p.x - q.x) * aspect, p.y - q.y);
    const palmA = Math.max(0.04, d2(lmA[0], lmA[9]));
    const palmB = Math.max(0.04, d2(lmB[0], lmB[9]));
    const avgPalm = (palmA + palmB) * 0.5;

    const palmDist = d2(lmA[9], lmB[9]);
    const wristDist = d2(lmA[0], lmB[0]);
    const idxDist = d2(lmA[8], lmB[8]);
    const thumbDist = d2(lmA[4], lmB[4]);
    const midDist = d2(lmA[12], lmB[12]);

    // 1. 🙏 双手合十：两掌心、两手腕、两中指尖紧密贴合且指尖朝上
    const tipsAboveWrists = ((lmA[12].y + lmB[12].y) * 0.5) < ((lmA[0].y + lmB[0].y) * 0.5 - 0.05);
    if (palmDist < avgPalm * 0.64 && wristDist < avgPalm * 0.85 && midDist < avgPalm * 0.70 && tipsAboveWrists) {
      return { type: 'TWO_PRAY', span: palmDist };
    }

    // 2. 🫶 双手比心：两食指尖相接在上方、两拇指尖相接在下方，且掌心/手腕比指尖更分开形成心形空腔
    const idxAvgY = (lmA[8].y + lmB[8].y) * 0.5;
    const thumbAvgY = (lmA[4].y + lmB[4].y) * 0.5;
    if (
      idxDist < avgPalm * 0.92 &&
      thumbDist < avgPalm * 0.95 &&
      idxAvgY < thumbAvgY - 0.025 &&
      (palmDist > avgPalm * 0.52 || wristDist > idxDist * 1.15)
    ) {
      return { type: 'TWO_HEART', span: palmDist };
    }

    // 3. 🙌 双手拉开 / 合拢缩放：两手明显分开且非握拳状态
    if (palmDist > avgPalm * 0.82 && handA.pose !== 'FIST' && handB.pose !== 'FIST') {
      return { type: 'TWO_ZOOM', span: palmDist };
    }

    return { type: 'NONE', span: palmDist };
  }

  function voteWindow(win, rawPose) {
    win.push(rawPose);
    if (win.length > 3) win.shift();
    if (win.length < 2) return 'NONE';
    let count = 0;
    for (const p of win) if (p === rawPose) count++;
    return count >= 2 ? rawPose : 'NONE';
  }

  function scheduleNext(delayMs) {
    if (!running) return;
    if (IS_MOBILE) timerId = setTimeout(detectStep, delayMs);
    else rafId = requestAnimationFrame(detectStep);
  }

  function detectStep() {
    if (!running) return;
    if (document.hidden) {
      scheduleNext(300);
      return;
    }

    const nowWall = performance.now();
    if (!IS_MOBILE && nowWall - lastDetectMs < 24) {
      scheduleNext(0);
      return;
    }

    let nextDelay = IS_MOBILE ? 75 : 0;

    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0 && handLandmarker) {
      const now = Math.max(lastDetectMs + 1, performance.now());

      const paused = handlers.isTypingPaused?.() ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'INPUT';
      if (paused) {
        if (!wasPaused) {
          wasPaused = true;
          poseWindow = [];
          twoHandWindow = [];
          fingerHistory = [];
          hasSmoothPalm = false;
          hasSmoothSpan = false;
        }
        scheduleNext(260);
        return;
      } else if (wasPaused) {
        wasPaused = false;
        lastActionAt = now + 400;
        lastSwipeAt = now + 400;
        pinchArmed = false;
      }

      lastDetectMs = now;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const aspect = vw / Math.max(1, vh);
      let res = null;
      const t0 = performance.now();
      try {
        if (IS_MOBILE) {
          const scale = Math.min(1, 240 / Math.max(vw, vh));
          const cw = Math.max(64, Math.round(vw * scale));
          const ch = Math.max(64, Math.round(vh * scale));
          if (frameCanvas.width !== cw || frameCanvas.height !== ch) {
            frameCanvas.width = cw;
            frameCanvas.height = ch;
          }
          frameCtx.drawImage(video, 0, 0, cw, ch);
          res = handLandmarker.detectForVideo(frameCanvas, now);
        } else {
          res = handLandmarker.detectForVideo(video, now);
        }
      } catch (err) {
        console.warn('[Gesture] detectForVideo skipped frame:', err);
        scheduleNext(IS_MOBILE ? 180 : 0);
        return;
      }

      if (IS_MOBILE) {
        const inferMs = performance.now() - t0;
        nextDelay = Math.max(72, Math.min(220, inferMs * 1.75));
      }

      const handCount = res?.landmarks?.length || 0;
      if (handCount > 0) {
        if (!seenHandOnce) {
          seenHandOnce = true;
          onToast('已感应到手势 ✋（支持单手 10 种 + 双手比心/合十/缩放）');
        }

        // ============ 优先处理双手手势（2 只手同时入镜） ============
        if (handCount >= 2 && !handlers.isPhotoOpen()) {
          const lm2dA = res.landmarks[0], lm2dB = res.landmarks[1];
          const lm3dA = res.worldLandmarks?.[0] || null, lm3dB = res.worldLandmarks?.[1] || null;
          const handA = classifyHand(lm2dA, lm3dA, aspect);
          const handB = classifyHand(lm2dB, lm3dB, aspect);
          const two = classifyTwoHands(lm2dA, lm2dB, handA, handB, aspect);
          const votedTwo = voteWindow(twoHandWindow, two.type);

          if (votedTwo === 'TWO_HEART') {
            hasSmoothSpan = false;
            poseWindow = [];
            if (now - lastActionAt > (lastTwoHandPose === 'TWO_HEART' ? 2200 : 500)) {
              lastActionAt = now;
              lastTwoHandPose = 'TWO_HEART';
              handlers.onDiamondHeart?.();
            }
            scheduleNext(nextDelay);
            return;
          }

          if (votedTwo === 'TWO_PRAY') {
            hasSmoothSpan = false;
            poseWindow = [];
            if (now - lastActionAt > (lastTwoHandPose === 'TWO_PRAY' ? 2200 : 500)) {
              lastActionAt = now;
              lastTwoHandPose = 'TWO_PRAY';
              handlers.onWishPray?.();
            }
            scheduleNext(nextDelay);
            return;
          }

          if (votedTwo === 'TWO_ZOOM') {
            poseWindow = [];
            lastTwoHandPose = 'TWO_ZOOM';
            if (!hasSmoothSpan) {
              smoothSpan = two.span;
              hasSmoothSpan = true;
            } else {
              const prev = smoothSpan;
              smoothSpan += (two.span - smoothSpan) * 0.36;
              const delta = smoothSpan - prev;
              if (Math.abs(delta) > 0.0035) {
                handlers.onTwoHandZoom?.(delta);
              }
            }
            scheduleNext(nextDelay);
            return;
          }
        }

        // 未命中双手组合时，重置双手缩放基准并走单手高精度识别
        hasSmoothSpan = false;
        twoHandWindow = [];
        lastTwoHandPose = 'NONE';

        const lm2d = res.landmarks[0];
        const lm3d = res.worldLandmarks?.[0] || null;
        const { pose: rawPose, pinchRatio } = classifyHand(lm2d, lm3d, aspect);
        const pose = voteWindow(poseWindow, rawPose);

        // 捏合滞回解锁（<0.42 触发，>0.52 解锁）
        if (rawPose !== 'PINCH' && pinchRatio > 0.52) {
          pinchArmed = true;
        }

        // 单指滑动：左划银河雨 / 右划烟花 / 上划极光星潮
        if (rawPose === 'POINT') {
          const screenX = 1.0 - lm2d[8].x;
          const screenY = lm2d[8].y;
          fingerHistory.push({ x: screenX, y: screenY, t: now });
          fingerHistory = fingerHistory.filter((pt) => now - pt.t <= (IS_MOBILE ? 480 : 360));

          if (fingerHistory.length >= 3 && now - lastSwipeAt > 900) {
            const first = fingerHistory[0];
            const dtSec = Math.max(0.06, (now - first.t) / 1000);
            const dx = screenX - first.x;
            const dy = screenY - first.y;
            const vx = dx / dtSec;
            const vy = dy / dtSec;
            if (dx < -0.10 && Math.abs(vx) > 0.30 && Math.abs(dy) < 0.22) {
              lastSwipeAt = now;
              lastActionAt = now;
              lastTriggeredPose = 'POINT';
              fingerHistory = [];
              handlers.onDiamondRain();
            } else if (dx > 0.10 && Math.abs(vx) > 0.30 && Math.abs(dy) < 0.22) {
              lastSwipeAt = now;
              lastActionAt = now;
              lastTriggeredPose = 'POINT';
              fingerHistory = [];
              handlers.onFirework();
            } else if (dy < -0.12 && vy < -0.32 && Math.abs(dx) < 0.16) {
              lastSwipeAt = now;
              lastActionAt = now;
              lastTriggeredPose = 'POINT';
              fingerHistory = [];
              handlers.onAuroraRise?.();
            }
          }
        } else {
          fingerHistory = [];
        }

        // EMA 平滑掌心转向
        if ((pose === 'OPEN' || pose === 'NEUTRAL' || pose === 'NONE') && rawPose !== 'FIST' && !handlers.isPhotoOpen()) {
          const rawPalmX = (1.0 - lm2d[9].x) - 0.5;
          smoothPalmX = hasSmoothPalm ? (smoothPalmX + (rawPalmX - smoothPalmX) * 0.38) : rawPalmX;
          hasSmoothPalm = true;
          if (Math.abs(smoothPalmX) > 0.055) {
            handlers.onPalmSteer(smoothPalmX * (IS_MOBILE ? 0.125 : 0.085));
          }
        } else {
          hasSmoothPalm = false;
        }

        const isSwitch = pose !== lastTriggeredPose;
        const slowPoses = new Set(['PEACE', 'THUMBS_UP', 'THUMBS_DOWN', 'ILY', 'SHAKA', 'THREE']);
        const poseCooldown = slowPoses.has(pose)
          ? (isSwitch ? 650 : 1400)
          : (isSwitch ? 260 : 1200);

        if (pose === 'PINCH' && pinchArmed && now - lastActionAt > 360) {
          pinchArmed = false;
          lastActionAt = now;
          lastTriggeredPose = 'PINCH';
          handlers.onPinchPhoto();
        } else if (pose !== 'NONE' && pose !== 'NEUTRAL' && pose !== 'POINT' && now - lastActionAt > poseCooldown) {
          if (pose === 'FIST') {
            lastActionAt = now;
            lastTriggeredPose = 'FIST';
            if (handlers.isPhotoOpen()) handlers.onClosePhoto();
            else handlers.onGatherTree();
          } else if (pose === 'OPEN' && !handlers.isPhotoOpen()) {
            lastActionAt = now;
            lastTriggeredPose = 'OPEN';
            handlers.onScatterNebula();
          } else if (pose === 'PEACE') {
            lastActionAt = now;
            lastTriggeredPose = 'PEACE';
            handlers.onFirework();
          } else if (pose === 'THUMBS_UP') {
            lastActionAt = now;
            lastTriggeredPose = 'THUMBS_UP';
            handlers.onSanta?.();
          } else if (pose === 'THUMBS_DOWN') {
            lastActionAt = now;
            lastTriggeredPose = 'THUMBS_DOWN';
            handlers.onToggleMusic?.();
          } else if (pose === 'ILY') {
            lastActionAt = now;
            lastTriggeredPose = 'ILY';
            handlers.onCelebrate?.();
          } else if (pose === 'SHAKA') {
            lastActionAt = now;
            lastTriggeredPose = 'SHAKA';
            handlers.onCycleTheme?.();
          } else if (pose === 'THREE') {
            lastActionAt = now;
            lastTriggeredPose = 'THREE';
            handlers.onCycleShape?.();
          }
        }
      } else {
        poseWindow = [];
        twoHandWindow = [];
        lastTriggeredPose = 'NONE';
        lastTwoHandPose = 'NONE';
        fingerHistory = [];
        hasSmoothPalm = false;
        hasSmoothSpan = false;
        pinchArmed = true;
      }
    }
    scheduleNext(nextDelay);
  }

  function explainError(err) {
    const name = err?.name || '';
    if (name === 'UnsupportedCameraError') {
      return '当前浏览器不支持调用摄像头，请点右上角用系统浏览器（Chrome/Safari/Edge）打开';
    }
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return '未授予摄像头权限，请在浏览器地址栏或系统设置中允许摄像头权限';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return '未检测到可用摄像头设备';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return '摄像头正被其他软件占用，请先关闭后重试';
    }
    return `手势模型加载失败（${err?.message || '网络较慢'}），请稍后重试`;
  }

  function stopCamera() {
    running = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (timerId) { clearTimeout(timerId); timerId = null; }
    if (readyCheckTimer) { clearTimeout(readyCheckTimer); readyCheckTimer = null; }
    gestureBtn.textContent = '✋ 手势控制：关';
    gestureBtn.classList.remove('active');
    camBox.hidden = true;
    video.srcObject?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }

  async function toggle() {
    if (loading) {
      onToast(`手势模型加载中（${modelProgress}%），请稍候…`);
      return;
    }
    if (running) {
      stopCamera();
      onToast('已关闭手势识别');
      return;
    }

    loading = true;
    let stream = null;
    progressListener = (pct) => {
      if (loading && !handLandmarker) {
        gestureBtn.textContent = pct < 100 ? `✋ 加载模型 ${pct}%…` : '✋ 初始化双手识别引擎…';
      }
    };

    try {
      applyHiddenVideoStyle();
      gestureBtn.textContent = '✋ 请求摄像头权限…';
      const camPromise = requestCameraStream();
      const modelTask = ensureLandmarker();
      modelTask.catch(() => {});

      stream = await camPromise;
      video.srcObject = stream;
      camBox.hidden = false;
      await video.play().catch(() => {});

      if (!handLandmarker) {
        gestureBtn.textContent = modelProgress > 0 && modelProgress < 100
          ? `✋ 加载模型 ${modelProgress}%…`
          : '✋ 加载手势模型…';
      }
      await modelTask;

      running = true;
      seenHandOnce = false;
      lastDetectMs = 0;
      poseWindow = [];
      twoHandWindow = [];
      lastTriggeredPose = 'NONE';
      lastTwoHandPose = 'NONE';
      hasSmoothPalm = false;
      hasSmoothSpan = false;
      pinchArmed = true;
      fingerHistory = [];
      gestureBtn.textContent = '✋ 手势控制：开';
      gestureBtn.classList.add('active');
      onToast('双手全能手势已在后台开启 ✋（共支持 13 种单/双手动作）');

      readyCheckTimer = setTimeout(() => {
        if (!running) return;
        if (video.readyState < 2 || video.videoWidth === 0) {
          video.play().catch(() => {});
          setTimeout(() => {
            if (running && (video.readyState < 2 || video.videoWidth === 0)) {
              onToast('前置摄像头未出画面，请刷新或换 Chrome/Safari 浏览器打开');
            }
          }, 1500);
        }
      }, 2500);

      scheduleNext(IS_MOBILE ? 60 : 0);
    } catch (err) {
      console.error('[Gesture] Failed to start:', err);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stopCamera();
      onToast(explainError(err));
    } finally {
      loading = false;
      progressListener = null;
    }
  }

  gestureBtn.addEventListener('click', toggle);
  return { toggle };
}
