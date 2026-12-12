// 星钻圣诞树 · 高精度 3D 关节角手势识别引擎
// 特性：3D worldLandmarks 关节弯曲角判别（无惧歪手/竖屏透视变形）+ 3 帧多数投票防抖 + EMA 平滑旋树
//       + 手机端 WASM CPU 离屏降采样 + 后台静默隐藏 + 预加载单次缓存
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

  // 预加载共享缓存：避免多次下载 16MB 模型/WASM
  let visionPromise = null;
  let modelBytesPromise = null;
  let modelProgress = 0;
  let progressListener = null;

  // 滑动窗口投票 + 平滑追踪状态
  let poseWindow = [];
  let lastTriggeredPose = 'NONE';
  let lastActionAt = 0;
  let lastSwipeAt = 0;
  let lastDetectMs = 0;
  let wasPaused = false;
  let pinchArmed = true;
  let fingerHistory = [];
  let smoothPalmX = 0;
  let hasSmoothPalm = false;

  function resolveAsset(relPath) {
    return new URL(relPath, document.baseURI).href;
  }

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

  function loadVision() {
    if (!visionPromise) {
      const wasmBase = resolveAsset('./vendor/mediapipe/wasm');
      visionPromise = FilesetResolver.forVisionTasks(wasmBase).then((v) => {
        if (v?.wasmLoaderPath) fetch(v.wasmLoaderPath).catch(() => {});
        if (v?.wasmBinaryPath) fetch(v.wasmBinaryPath).catch(() => {});
        return v;
      }).catch((err) => {
        visionPromise = null;
        throw err;
      });
    }
    return visionPromise;
  }

  function loadModelBytes() {
    if (!modelBytesPromise) {
      const modelUrl = resolveAsset('./vendor/mediapipe/hand_landmarker.task');
      modelBytesPromise = (async () => {
        const res = await fetch(modelUrl);
        if (!res.ok) throw new Error(`模型下载失败 (HTTP ${res.status})`);
        const total = 7819105;
        if (!res.body || !res.body.getReader) {
          const buf = new Uint8Array(await res.arrayBuffer());
          modelProgress = 100;
          progressListener?.(100);
          return buf;
        }
        const reader = res.body.getReader();
        const chunks = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.byteLength;
          modelProgress = Math.min(99, Math.round((received / total) * 100));
          progressListener?.(modelProgress);
        }
        const merged = new Uint8Array(received);
        let offset = 0;
        for (const c of chunks) {
          merged.set(c, offset);
          offset += c.byteLength;
        }
        modelProgress = 100;
        progressListener?.(100);
        return merged;
      })().catch((err) => {
        modelBytesPromise = null;
        modelProgress = 0;
        throw err;
      });
    }
    return modelBytesPromise;
  }

  // 页面点亮 3.5 秒后静默预加载，点击开手势即可秒开
  setTimeout(() => {
    if (document.hidden) return;
    loadVision().catch(() => {});
    loadModelBytes().catch(() => {});
  }, 3500);

  async function ensureLandmarker() {
    if (handLandmarker) return handLandmarker;
    const [vision, modelBytes] = await Promise.all([loadVision(), loadModelBytes()]);
    gestureBtn.textContent = '✋ 初始化识别引擎…';

    const commonOpts = {
      runningMode: 'VIDEO',
      numHands: 1,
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
  // 高精度 3D 生物力学手势分类器（基于关节夹角 + 掌长归一化距离）
  // ============================================================
  function classifyHand(lm2d, lm3d, aspect) {
    // 优先使用 MediaPipe 真实 3D 米制坐标（完全不受竖屏比例与前后透视影响）；无则自动退回宽高比校正 2D
    const use3D = Array.isArray(lm3d) && lm3d.length >= 21;
    const pts = use3D ? lm3d : lm2d;
    const sx = use3D ? 1 : aspect;
    const sz = use3D ? 1 : 0;

    const dist = (a, b) => Math.hypot((a.x - b.x) * sx, a.y - b.y, ((a.z || 0) - (b.z || 0)) * sz);
    const cosAngle = (a, b, c) => {
      // 向量 a->b 与 b->c 的夹角余弦：手指伸直时两向量同向 -> cos ≈ 1.0；弯曲时 -> cos < 0.3
      const v1x = (b.x - a.x) * sx, v1y = b.y - a.y, v1z = ((b.z || 0) - (a.z || 0)) * sz;
      const v2x = (c.x - b.x) * sx, v2y = c.y - b.y, v2z = ((c.z || 0) - (b.z || 0)) * sz;
      const len1 = Math.hypot(v1x, v1y, v1z);
      const len2 = Math.hypot(v2x, v2y, v2z);
      if (len1 < 1e-5 || len2 < 1e-5) return 0;
      return (v1x * v2x + v1y * v2y + v1z * v2z) / (len1 * len2);
    };

    const wrist = pts[0];
    const palm = Math.max(use3D ? 0.03 : 0.04, dist(wrist, pts[9]));

    // 每根手指同时考察关节平直度 cos(MCP->PIP->TIP) 与相对腕部伸展度
    const fingerState = (mcp, pip, dip, tip) => {
      const cPip = cosAngle(pts[mcp], pts[pip], pts[tip]);
      const cDip = cosAngle(pts[pip], pts[dip], pts[tip]);
      const ratio = dist(pts[tip], wrist) / Math.max(1e-5, dist(pts[pip], wrist));
      const ext = cPip > 0.58 && cDip > 0.35 && ratio > 1.06;
      const curl = cPip < 0.30 || ratio < 1.01;
      return { ext, curl, cPip, ratio };
    };

    const idx = fingerState(5, 6, 7, 8);
    const mid = fingerState(9, 10, 11, 12);
    const ring = fingerState(13, 14, 15, 16);
    const pinky = fingerState(17, 18, 19, 20);

    const pinchRatio = dist(pts[4], pts[8]) / palm;
    const thumbStraight = cosAngle(pts[1], pts[2], pts[4]) > 0.55 && dist(pts[4], pts[17]) > palm * 0.92;
    // 在图像 2D 坐标中 y 向上减小，判断大拇指朝上翘起（点赞手势）
    const thumbPointingUp = thumbStraight && (lm2d[4].y < lm2d[2].y - 0.055) && (lm2d[4].y < lm2d[5].y - 0.025);

    // 1. 四指全部收拢：区分「👍 点赞（召圣诞老人）」与「✊ 握拳（聚树/关照片）」
    if (idx.curl && mid.curl && ring.curl && pinky.curl) {
      if (thumbPointingUp) return { pose: 'THUMBS_UP', pinchRatio };
      return { pose: 'FIST', pinchRatio };
    }

    // 2. 单根食指（仅食指笔直伸出，用于上下左右划动触发银河雨/烟花/极光星潮）
    if (idx.ext && mid.curl && ring.curl && pinky.curl) {
      return { pose: 'POINT', pinchRatio };
    }

    // 3. 标准 OK 捏合（拇指食指 3D 距离极近，且中指与无名指至少两指自然伸直，彻底与握拳隔离）
    if (pinchRatio < 0.42 && mid.ext && (ring.ext || pinky.ext)) {
      return { pose: 'PINCH', pinchRatio };
    }

    // 4. ✌️ 比耶（食指中指清晰伸直且分开，无名指小指卷曲）
    if (idx.ext && mid.ext && ring.curl && pinky.curl && pinchRatio > 0.42) {
      return { pose: 'PEACE', pinchRatio };
    }

    // 5. 🖐 五指舒展张开（四指笔直且拇食指张开）
    if (idx.ext && mid.ext && ring.ext && pinky.ext && pinchRatio > 0.44) {
      return { pose: 'OPEN', pinchRatio };
    }

    return { pose: 'NEUTRAL', pinchRatio };
  }

  // 3 帧滑动窗口多数投票：2/3 一致即确认，抗单帧抖动且延迟仅 ~70ms
  function votePose(rawPose) {
    poseWindow.push(rawPose);
    if (poseWindow.length > 3) poseWindow.shift();
    if (poseWindow.length < 2) return 'NEUTRAL';
    let count = 0;
    for (const p of poseWindow) if (p === rawPose) count++;
    return count >= 2 ? rawPose : 'NEUTRAL';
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

    let nextDelay = IS_MOBILE ? 70 : 0;

    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0 && handLandmarker) {
      const now = Math.max(lastDetectMs + 1, performance.now());

      const paused = handlers.isTypingPaused?.() ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'INPUT';
      if (paused) {
        if (!wasPaused) {
          wasPaused = true;
          poseWindow = [];
          fingerHistory = [];
          hasSmoothPalm = false;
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
        nextDelay = Math.max(68, Math.min(200, inferMs * 1.7));
      }

      if (res?.landmarks?.length) {
        if (!seenHandOnce) {
          seenHandOnce = true;
          onToast('已感应到手势 ✋（✊聚树 · 🖐散开 · 👌照片 · 👍圣诞老人 · ✌️烟花）');
        }
        const lm2d = res.landmarks[0];
        const lm3d = res.worldLandmarks?.[0] || null;
        const { pose: rawPose, pinchRatio } = classifyHand(lm2d, lm3d, aspect);
        const pose = votePose(rawPose);

        // 捏合滞回解锁（<0.42 触发，>0.52 解锁，防手抖连切）
        if (rawPose !== 'PINCH' && pinchRatio > 0.52) {
          pinchArmed = true;
        }

        // 单指手势：速度 + 位移双判据（左划银河雨 / 右划烟花 / 上划极光星潮）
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

        // EMA 平滑掌心转向：张手或悬停时丝滑旋转星树不抖动
        if ((pose === 'OPEN' || pose === 'NEUTRAL') && !handlers.isPhotoOpen()) {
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
        const poseCooldown = (pose === 'PEACE' || pose === 'THUMBS_UP')
          ? 1100
          : (isSwitch ? 260 : 1200);

        if (pose === 'PINCH' && pinchArmed && now - lastActionAt > 360) {
          pinchArmed = false;
          lastActionAt = now;
          lastTriggeredPose = 'PINCH';
          handlers.onPinchPhoto();
        } else if (pose !== 'NEUTRAL' && pose !== 'POINT' && now - lastActionAt > poseCooldown) {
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
          }
        }
      } else {
        poseWindow = [];
        lastTriggeredPose = 'NONE';
        fingerHistory = [];
        hasSmoothPalm = false;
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
        gestureBtn.textContent = pct < 100 ? `✋ 加载模型 ${pct}%…` : '✋ 初始化识别引擎…';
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
      lastTriggeredPose = 'NONE';
      hasSmoothPalm = false;
      pinchArmed = true;
      fingerHistory = [];
      gestureBtn.textContent = '✋ 手势控制：开';
      gestureBtn.classList.add('active');
      onToast('手势已在后台开启 ✋（✊聚树 · 🖐散开 · 👌照片 · 👍圣诞老人 · ✌️烟花）');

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
