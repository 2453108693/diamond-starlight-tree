// 星钻圣诞树 · 防误触精准手势识别引擎（手掌尺寸归一化 + 握拳/捏合彻底互斥 + 防抖稳定帧 + 单指左滑银河雨）
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export function createGestureController({ video, camBox, gestureBtn, gestureTag, onToast, handlers }) {
  let handLandmarker = null;
  let running = false;

  // 防抖与边沿触发状态
  let lastRawPose = 'NONE';
  let stableFrames = 0;
  let lastActionAt = 0;
  let lastRainAt = 0;
  let wasPaused = false;
  let pinchArmed = true;     // 必须先松开再捏紧，才会切下一张，永不卡死也不狂刷
  let fingerHistory = [];    // 记录单根食指最近 320ms 的屏幕镜像 X/Y 轨迹

  const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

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
    if (video.readyState >= 2 && handLandmarker) {
      const now = performance.now();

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

      const res = handLandmarker.detectForVideo(video, now);

      if (res.landmarks?.length) {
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

  async function toggle() {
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
    gestureBtn.textContent = '✋ 加载离线模型…';
    try {
      if (!handLandmarker) {
        const vision = await FilesetResolver.forVisionTasks('./vendor/mediapipe/wasm');
        try {
          handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: './vendor/mediapipe/hand_landmarker.task', delegate: 'GPU' },
            runningMode: 'VIDEO', numHands: 1,
          });
        } catch {
          handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: './vendor/mediapipe/hand_landmarker.task', delegate: 'CPU' },
            runningMode: 'VIDEO', numHands: 1,
          });
        }
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 360 } });
      video.srcObject = stream;
      camBox.hidden = false;
      await video.play().catch(() => {});
      running = true;
      pinchArmed = true;
      fingerHistory = [];
      gestureBtn.textContent = '✋ 手势控制：开';
      gestureBtn.classList.add('active');
      gestureTag.textContent = '✊聚树 · 🖐散开 · 👌换图 · ☝️左雨右花';
      onToast('手势识别已在后台开启 ✋（握拳/张手/OK/单指划）');
      detectLoop();
    } catch {
      gestureBtn.textContent = '✋ 手势控制：关';
      onToast('摄像头未授权或需通过本地链接打开');
    }
  }

  gestureBtn.addEventListener('click', toggle);
  return { toggle };
}
