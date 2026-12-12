// 星钻圣诞树 · 防误触精准手势识别引擎（后台预加载 + 单次缓存防重复下载 + 实时进度 + 明确报错诊断）
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export function createGestureController({ video, camBox, gestureBtn, gestureTag, onToast, handlers }) {
  let handLandmarker = null;
  let running = false;
  let loading = false;

  // 预加载共享缓存：避免 GPU→CPU 回退或多次点击时重复下载 16MB 模型/WASM
  let visionPromise = null;
  let modelBytesPromise = null;
  let modelProgress = 0;
  let progressListener = null;

  // 防抖与边沿触发状态
  let lastRawPose = 'NONE';
  let stableFrames = 0;
  let lastActionAt = 0;
  let lastRainAt = 0;
  let lastVideoTime = -1;
  let lastDetectMs = 0;
  let wasPaused = false;
  let pinchArmed = true;     // 必须先松开再捏紧，才会切下一张，永不卡死也不狂刷
  let fingerHistory = [];    // 记录单根食指最近 360ms 的屏幕镜像 X/Y 轨迹

  const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function resolveAsset(relPath) {
    return new URL(relPath, document.baseURI).href;
  }

  function loadVision() {
    if (!visionPromise) {
      const wasmBase = resolveAsset('./vendor/mediapipe/wasm');
      visionPromise = FilesetResolver.forVisionTasks(wasmBase).then((v) => {
        // 后台预热 WASM 浏览器缓存，避免点击时再现拉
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
        // GitHub Pages 会对 .task 启用 gzip，Content-Length 是压缩后大小，而 reader 读出的是解压后字节数（固定 7,819,105 B）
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
    try {
      handLandmarker = await HandLandmarker.createFromOptions(vision, {
        // 用 slice() 传入独立字节副本，GPU 失败回退 CPU 时绝不二次联网下载
        baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate: 'GPU' },
        runningMode: 'VIDEO',
        numHands: 1,
      });
    } catch (gpuErr) {
      console.warn('[Gesture] GPU delegate unavailable, falling back to CPU:', gpuErr);
      handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 1,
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
        video: { facingMode: { ideal: 'user' }, width: { ideal: 480 }, height: { ideal: 360 } },
        audio: false,
      });
    } catch (e) {
      // 部分电脑/手机摄像头不支持指定分辨率或 facingMode 时，回退通用约束
      if (e && (e.name === 'OverconstrainedError' || e.name === 'ConstraintNotSatisfiedError')) {
        return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      throw e;
    }
  }

  function classifyHand(lm) {
    const wrist = lm[0];
    const palm = Math.max(0.05, dist2(wrist, lm[9]));

    const isExt = (tip, pip) => dist2(lm[tip], wrist) > dist2(lm[pip], wrist) * 1.16;
    const isCurl = (tip, pip) => dist2(lm[tip], wrist) < dist2(lm[pip], wrist) * 1.07;

    const idxExt = isExt(8, 6), idxCurl = isCurl(8, 6);
    const midExt = isExt(12, 10), midCurl = isCurl(12, 10);
    const ringExt = isExt(16, 14), ringCurl = isCurl(16, 14);
    const pinkyExt = isExt(20, 18), pinkyCurl = isCurl(20, 18);
    const pinchRatio = dist2(lm[4], lm[8]) / palm;

    // 1. 最高优先级：握拳（四指全部卷曲）——彻底禁止被误判成捏合！
    if (idxCurl && midCurl && ringCurl && pinkyCurl) {
      return { pose: 'FIST', pinchRatio };
    }
    // 2. 单根食指（仅食指伸直，用于往左滑动下钻石银河雨）
    if (idxExt && midCurl && ringCurl && pinkyCurl) {
      return { pose: 'POINT', pinchRatio };
    }
    // 3. 标准 OK 捏合（拇指食指捏紧，且中指或无名指至少两根自然伸展，与握拳 100% 物理隔离）
    if (pinchRatio < 0.34 && midExt && (ringExt || pinkyExt)) {
      return { pose: 'PINCH', pinchRatio };
    }
    // 4. 比耶（食指中指伸直，其余卷曲）
    if (idxExt && midExt && ringCurl && pinkyCurl && pinchRatio > 0.42) {
      return { pose: 'PEACE', pinchRatio };
    }
    // 5. 五指舒展张开
    if (idxExt && midExt && ringExt && pinkyExt && pinchRatio > 0.45) {
      return { pose: 'OPEN', pinchRatio };
    }
    return { pose: 'NEUTRAL', pinchRatio };
  }

  function detectLoop() {
    if (!running) return;
    if (video.readyState >= 2 && video.videoWidth > 0 && video.currentTime !== lastVideoTime && handLandmarker) {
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
        requestAnimationFrame(detectLoop);
        return;
      } else if (wasPaused) {
        wasPaused = false;
        lastActionAt = now + 450; // 翻回照片后留 1.2 秒舒缓缓冲，不误触
        lastRainAt = now + 450;
        pinchArmed = false;
        gestureTag.textContent = '✊聚树 · 🖐散开 · 👌换图 · ☝️左雨右花';
      }

      lastVideoTime = video.currentTime;
      lastDetectMs = now;
      let res = null;
      try {
        res = handLandmarker.detectForVideo(video, now);
      } catch (err) {
        console.warn('[Gesture] detectForVideo skipped frame:', err);
        requestAnimationFrame(detectLoop);
        return;
      }

      if (res?.landmarks?.length) {
        const lm = res.landmarks[0];
        const { pose, pinchRatio } = classifyHand(lm);

        // 松开捏合手指后重新解锁下一次捏合切图
        if (pose !== 'PINCH' && pinchRatio > 0.44) {
          pinchArmed = true;
        }

        // 单根食指左右滑动追踪：往左滑 dx<-0.14 下钻石银河雨；往右滑 dx>+0.14 绽放盛大五彩烟花
        if (pose === 'POINT') {
          const screenX = 1.0 - lm[8].x;
          const screenY = lm[8].y;
          fingerHistory.push({ x: screenX, y: screenY, t: now });
          fingerHistory = fingerHistory.filter((pt) => now - pt.t <= 360);

          if (fingerHistory.length >= 4 && now - lastRainAt > 1800) {
            const first = fingerHistory[0];
            const dx = screenX - first.x;
            const dy = Math.abs(screenY - first.y);
            if (dx < -0.14 && dy < 0.16) {
              lastRainAt = now;
              lastActionAt = now;
              fingerHistory = [];
              gestureTag.textContent = '☝️← 左滑：天降钻石银河雨！';
              handlers.onDiamondRain();
            } else if (dx > 0.14 && dy < 0.16) {
              lastRainAt = now;
              lastActionAt = now;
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

        // 稳定帧防抖计数（连续稳定 5 帧 ≈ 150ms 才确认手势）
        if (pose === lastRawPose) stableFrames++;
        else { lastRawPose = pose; stableFrames = 1; }

        // 仅在五指张开或自然悬停且未在看照片时，用手掌水平移动平滑旋转星树
        if ((pose === 'OPEN' || pose === 'NEUTRAL') && !handlers.isPhotoOpen()) {
          const mirrorCenterX = (1.0 - lm[9].x) - 0.5;
          if (Math.abs(mirrorCenterX) > 0.08) {
            handlers.onPalmSteer(mirrorCenterX * 0.045);
          }
        }

        if (stableFrames >= 4 && pose === 'PINCH' && pinchArmed && now - lastActionAt > 750) {
          pinchArmed = false;
          lastActionAt = now;
          gestureTag.textContent = handlers.isPhotoOpen() ? '👌 捏合：旋飞切换下一张回忆' : '👌 捏合：回忆照片 360° 飞来';
          handlers.onPinchPhoto();
        } else if (stableFrames >= (handlers.isPhotoOpen() && pose === 'FIST' ? 8 : 5) && now - lastActionAt > 1100) {
          if (pose === 'FIST') {
            lastActionAt = now;
            if (handlers.isPhotoOpen()) {
              gestureTag.textContent = '✊ 握拳：照片反旋 360° 挂回树梢';
              handlers.onClosePhoto();
            } else {
              gestureTag.textContent = '✊ 握拳：聚拢星钻圣诞树';
              handlers.onGatherTree();
            }
          } else if (pose === 'OPEN' && !handlers.isPhotoOpen()) {
            lastActionAt = now;
            gestureTag.textContent = '🖐 张手：散开梦幻星云';
            handlers.onScatterNebula();
          } else if (pose === 'PEACE') {
            lastActionAt = now;
            gestureTag.textContent = '✌️ 比耶：绽放碎钻烟花！';
            handlers.onFirework();
          }
        }
      } else {
        lastRawPose = 'NONE';
        stableFrames = 0;
        fingerHistory = [];
        pinchArmed = true;
      }
    }
    requestAnimationFrame(detectLoop);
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

  async function toggle() {
    if (loading) {
      onToast(`手势模型加载中（${modelProgress}%），请稍候…`);
      return;
    }
    if (running) {
      running = false;
      gestureBtn.textContent = '✋ 手势控制：关';
      gestureBtn.classList.remove('active');
      camBox.hidden = true;
      video.srcObject?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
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
      // 1. 必须在用户点击瞬间第一时间申请摄像头，避免等待下载几十秒后移动端用户手势过期被拒
      gestureBtn.textContent = '✋ 请求摄像头权限…';
      const camPromise = requestCameraStream();
      // 与摄像头授权并行加载/复用预加载模型（静默挂载防摄像头拒绝时产生未捕获拒绝）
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
      lastVideoTime = -1;
      pinchArmed = true;
      fingerHistory = [];
      gestureBtn.textContent = '✋ 手势控制：开';
      gestureBtn.classList.add('active');
      gestureTag.textContent = '✊聚树 · 🖐散开 · 👌换图 · ☝️左雨右花';
      onToast('手势识别已在后台开启 ✋（握拳/张手/OK/单指划）');
      detectLoop();
    } catch (err) {
      console.error('[Gesture] Failed to start:', err);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      camBox.hidden = true;
      gestureBtn.textContent = '✋ 手势控制：关';
      gestureBtn.classList.remove('active');
      onToast(explainError(err));
    } finally {
      loading = false;
      progressListener = null;
    }
  }

  gestureBtn.addEventListener('click', toggle);
  return { toggle };
}
