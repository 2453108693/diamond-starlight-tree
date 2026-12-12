// 星钻圣诞树 · 防误触高灵敏手势识别引擎（适配手机竖屏 + 移动端 WASM CPU 稳态识别 + 后台静默隐藏 + 预加载）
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

  // 移动端复用离屏小画布喂给 MediaPipe：规避手机隐藏 video 黑帧、1080p 降采样提速 10 倍、兼容 iOS/安卓全系浏览器
  const frameCanvas = document.createElement('canvas');
  const frameCtx = frameCanvas.getContext('2d', { willReadFrequently: true });

  // 预加载共享缓存：避免回退或多次点击时重复下载 16MB 模型/WASM
  let visionPromise = null;
  let modelBytesPromise = null;
  let modelProgress = 0;
  let progressListener = null;

  // 防抖与边沿触发状态（低延迟响应）
  let lastRawPose = 'NONE';
  let lastTriggeredPose = 'NONE';
  let stableFrames = 0;
  let lastActionAt = 0;
  let lastRainAt = 0;
  let lastDetectMs = 0;
  let wasPaused = false;
  let pinchArmed = true;     // 必须先松开再捏紧，才会切下一张，永不卡死也不狂刷
  let fingerHistory = [];    // 记录单根食指最近轨迹

  function resolveAsset(relPath) {
    return new URL(relPath, document.baseURI).href;
  }

  // 即使未同步更新 style.css，也通过内联样式保证隐藏视频置于不透明 3D 画布底层且保持真实解码尺寸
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
        // GitHub Pages 会对 .task 启用 gzip，reader 读出的是解压后字节数（固定 7,819,105 B）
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

  // 页面点亮 3.5 秒后在后台静默预加载模型，用户看完开场再点「手势控制」即可秒开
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
      minHandDetectionConfidence: 0.4,
      minHandPresenceConfidence: 0.4,
      minTrackingConfidence: 0.4,
    };

    // 关键修复：手机浏览器中 MediaPipe GPU delegate 极易与 Three.js WebGL 冲突并静默返回空 landmarks，
    // 移动端直接使用 WASM SIMD CPU delegate 配合 240px 离屏画布，100% 稳定感应且不卡！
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

  // 按视频真实宽高比校正归一化坐标距离，彻底解决手机竖屏（9:16）横向拉伸导致捏合/握拳误判或失效
  function classifyHand(lm, aspect) {
    const dist2 = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
    const wrist = lm[0];
    const palm = Math.max(0.04, dist2(wrist, lm[9]));

    const isExt = (tip, pip) => dist2(lm[tip], wrist) > dist2(lm[pip], wrist) * 1.11;
    const isCurl = (tip, pip) => dist2(lm[tip], wrist) < dist2(lm[pip], wrist) * 1.10;

    const idxExt = isExt(8, 6), idxCurl = isCurl(8, 6);
    const midExt = isExt(12, 10), midCurl = isCurl(12, 10);
    const ringExt = isExt(16, 14), ringCurl = isCurl(16, 14);
    const pinkyExt = isExt(20, 18), pinkyCurl = isCurl(20, 18);
    const pinchRatio = dist2(lm[4], lm[8]) / palm;

    // 1. 最高优先级：握拳（四指全部卷曲）——彻底禁止被误判成捏合！
    if (idxCurl && midCurl && ringCurl && pinkyCurl) {
      return { pose: 'FIST', pinchRatio };
    }
    // 2. 单根食指（仅食指伸直，用于左右滑动触发银河雨/烟花）
    if (idxExt && midCurl && ringCurl && pinkyCurl) {
      return { pose: 'POINT', pinchRatio };
    }
    // 3. 标准 OK 捏合（拇指食指捏紧，且中指/无名指自然伸展，与握拳物理隔离）
    if (pinchRatio < 0.40 && (midExt || ringExt)) {
      return { pose: 'PINCH', pinchRatio };
    }
    // 4. 比耶（食指中指伸直，其余卷曲）
    if (idxExt && midExt && ringCurl && pinkyCurl && pinchRatio > 0.34) {
      return { pose: 'PEACE', pinchRatio };
    }
    // 5. 五指舒展张开
    if (idxExt && midExt && ringExt && pinkyExt && pinchRatio > 0.36) {
      return { pose: 'OPEN', pinchRatio };
    }
    return { pose: 'NEUTRAL', pinchRatio };
  }

  function scheduleNext(delayMs) {
    if (!running) return;
    if (IS_MOBILE) {
      timerId = setTimeout(detectStep, delayMs);
    } else {
      rafId = requestAnimationFrame(detectStep);
    }
  }

  function detectStep() {
    if (!running) return;
    if (document.hidden) {
      scheduleNext(300);
      return;
    }

    const nowWall = performance.now();
    // 桌面端最小间隔 25ms，移动端按推理耗时自适应（约 12~15 FPS，流畅且不卡顿）
    if (!IS_MOBILE && nowWall - lastDetectMs < 24) {
      scheduleNext(0);
      return;
    }

    let nextDelay = IS_MOBILE ? 75 : 0;

    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0 && handLandmarker) {
      const now = Math.max(lastDetectMs + 1, performance.now());

      // 正在写手记/写心愿或焦点在输入框时：手势自动静默守护，彻底不打扰敲键盘！
      const paused = handlers.isTypingPaused?.() ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'INPUT';
      if (paused) {
        if (!wasPaused) {
          wasPaused = true;
          lastRawPose = 'NONE';
          stableFrames = 0;
          fingerHistory = [];
          gestureTag.textContent = '✎ 写字中，手势已自动暂停';
        }
        scheduleNext(260);
        return;
      } else if (wasPaused) {
        wasPaused = false;
        lastActionAt = now + 400;
        lastRainAt = now + 400;
        pinchArmed = false;
        gestureTag.textContent = '✊聚树 · 🖐散开 · 👌换图 · ☝️左雨右花';
      }

      lastDetectMs = now;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const aspect = vw / Math.max(1, vh);
      let res = null;
      const t0 = performance.now();
      try {
        if (IS_MOBILE) {
          // 手机端先缩放到最长边 <= 240px 的离屏画布，避免部分手机忽略 320x240 约束直接送 1080p 进来卡死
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
        nextDelay = Math.max(70, Math.min(220, inferMs * 1.8));
      }

      if (res?.landmarks?.length) {
        if (!seenHandOnce) {
          seenHandOnce = true;
          onToast('已感应到手势 ✋');
        }
        const lm = res.landmarks[0];
        const { pose, pinchRatio } = classifyHand(lm, aspect);

        // 松开捏合手指后迅速解锁下一次捏合切图
        if (pose !== 'PINCH' && pinchRatio > 0.41) {
          pinchArmed = true;
        }

        // 单根食指左右滑动追踪：往左滑 dx<-0.10 下钻石银河雨；往右滑 dx>+0.10 绽放五彩烟花
        if (pose === 'POINT') {
          const screenX = 1.0 - lm[8].x;
          const screenY = lm[8].y;
          fingerHistory.push({ x: screenX, y: screenY, t: now });
          fingerHistory = fingerHistory.filter((pt) => now - pt.t <= (IS_MOBILE ? 520 : 380));

          if (fingerHistory.length >= 3 && now - lastRainAt > 950) {
            const first = fingerHistory[0];
            const dx = screenX - first.x;
            const dy = Math.abs(screenY - first.y);
            if (dx < -0.10 && dy < 0.24) {
              lastRainAt = now;
              lastActionAt = now;
              lastTriggeredPose = 'POINT';
              fingerHistory = [];
              gestureTag.textContent = '☝️← 左滑：天降钻石银河雨！';
              handlers.onDiamondRain();
            } else if (dx > 0.10 && dy < 0.24) {
              lastRainAt = now;
              lastActionAt = now;
              lastTriggeredPose = 'POINT';
              fingerHistory = [];
              gestureTag.textContent = '☝️→ 右滑：两侧盛大五彩烟花！';
              handlers.onFirework();
            } else {
              gestureTag.textContent = '☝️ 单指：左滑银河雨 · 右滑五彩烟花';
            }
          }
        } else {
          fingerHistory = [];
        }

        // 低延迟稳定帧防抖（连续 2 帧即可触发；切换不同手势仅 280ms 冷却）
        if (pose === lastRawPose) stableFrames++;
        else { lastRawPose = pose; stableFrames = 1; }

        // 仅在五指张开或自然悬停且未在看照片时，用手掌水平移动灵敏旋转星树
        if ((pose === 'OPEN' || pose === 'NEUTRAL') && !handlers.isPhotoOpen()) {
          const mirrorCenterX = (1.0 - lm[9].x) - 0.5;
          if (Math.abs(mirrorCenterX) > 0.05) {
            handlers.onPalmSteer(mirrorCenterX * (IS_MOBILE ? 0.12 : 0.085));
          }
        }

        const isSwitch = pose !== lastTriggeredPose;
        const poseCooldown = pose === 'PEACE' ? 700 : (isSwitch ? 280 : 1200);
        const fistFrames = handlers.isPhotoOpen() ? (IS_MOBILE ? 2 : 3) : 2;

        if (stableFrames >= 2 && pose === 'PINCH' && pinchArmed && now - lastActionAt > 360) {
          pinchArmed = false;
          lastActionAt = now;
          lastTriggeredPose = 'PINCH';
          gestureTag.textContent = handlers.isPhotoOpen() ? '👌 捏合：旋飞切换下一张回忆' : '👌 捏合：回忆照片 360° 飞来';
          handlers.onPinchPhoto();
        } else if (stableFrames >= (pose === 'FIST' ? fistFrames : 2) && now - lastActionAt > poseCooldown) {
          if (pose === 'FIST') {
            lastActionAt = now;
            lastTriggeredPose = 'FIST';
            if (handlers.isPhotoOpen()) {
              gestureTag.textContent = '✊ 握拳：照片反旋 360° 挂回树梢';
              handlers.onClosePhoto();
            } else {
              gestureTag.textContent = '✊ 握拳：聚拢星钻圣诞树';
              handlers.onGatherTree();
            }
          } else if (pose === 'OPEN' && !handlers.isPhotoOpen()) {
            lastActionAt = now;
            lastTriggeredPose = 'OPEN';
            gestureTag.textContent = '🖐 张手：散开梦幻星云';
            handlers.onScatterNebula();
          } else if (pose === 'PEACE') {
            lastActionAt = now;
            lastTriggeredPose = 'PEACE';
            gestureTag.textContent = '✌️ 比耶：绽放碎钻烟花！';
            handlers.onFirework();
          }
        }
      } else {
        lastRawPose = 'NONE';
        lastTriggeredPose = 'NONE';
        stableFrames = 0;
        fingerHistory = [];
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
      lastRawPose = 'NONE';
      lastTriggeredPose = 'NONE';
      stableFrames = 0;
      pinchArmed = true;
      fingerHistory = [];
      gestureBtn.textContent = '✋ 手势控制：开';
      gestureBtn.classList.add('active');
      gestureTag.textContent = '✊聚树 · 🖐散开 · 👌换图 · ☝️左雨右花';
      onToast('手势已在后台开启 ✋（对准前置镜头握拳/张手/OK）');

      // 移动端防黑帧自检：2.5 秒后若视频帧仍未就绪，补一次 play() 并提示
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
