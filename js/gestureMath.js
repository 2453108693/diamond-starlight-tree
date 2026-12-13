// 3D 手势生物力学分类器与 3→2→1 黑金终章解锁状态机（纯函数，无 DOM 依赖）

const COUNTDOWN_CANCEL_POSES = new Set([
  'FIST', 'OPEN', 'ILY', 'SHAKA', 'THUMBS_UP', 'THUMBS_DOWN', 'PINCH',
]);

// ============================================================
// 单手高精度 3D 生物力学分类器（10 种完全互斥手势）
// ============================================================
export function classifyHand(lm2d, lm3d, aspect) {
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

  // 4. ☝️ 单根食指（仅食指伸直，用于左雨/右花/上极光，及 3→2→1 最终步「1」）
  if (idx.ext && mid.curl && ring.curl && pinky.curl) {
    return { pose: 'POINT', pinchRatio };
  }

  // 5. 👌 OK 捏合（拇指食指 3D 捏紧，中指与无名指/小指伸展，与三指/握拳彻底隔离）
  if (pinchRatio < 0.42 && mid.ext && (ring.ext || pinky.ext)) {
    return { pose: 'PINCH', pinchRatio };
  }

  // 6. 3️⃣ 竖起三指（食指 + 中指 + 无名指伸直，小指弯曲，拇食指张开）-> 切形态 & 3→2→1 起始步「3」
  if (idx.ext && mid.ext && ring.ext && pinky.curl && pinchRatio > 0.42) {
    return { pose: 'THREE', pinchRatio };
  }

  // 7. ✌️ 比耶（食指 + 中指伸直，无名指 + 小指弯曲）-> 烟花 & 3→2→1 第二步「2」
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
export function classifyTwoHands(lmA, lmB, handA, handB, aspect) {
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

// ============================================================
// 3️⃣ → ✌️ → ☝️ 倒计时解锁状态机（独立于常规冷却时间）
// ============================================================
export function createCountdownUnlockTracker({
  stepTimeoutMs = 3600,
  holdOneMs = 150,
  handLostGraceMs = 1100,
  cooldownMs = 2500,
} = {}) {
  let stage = 0; // 0: 等待3, 1: 已识别3(等2), 2: 已识别2(等1), 3: 已解锁冷却
  let stepAt = 0;
  let oneSince = 0;
  let lastHandAt = 0;

  function reset(emitEvent = false) {
    const hadProgress = stage === 1 || stage === 2;
    stage = 0;
    stepAt = 0;
    oneSince = 0;
    return { stage, event: emitEvent && hadProgress ? 'reset' : null };
  }

  function update({ now, pose, swiping = false, blocked = false }) {
    if (blocked) return reset(true);

    if (!pose) {
      if ((stage === 1 || stage === 2) && now - lastHandAt > handLostGraceMs) {
        return reset(true);
      }
      if (stage === 3 && now - stepAt > cooldownMs) {
        stage = 0;
      }
      return { stage, event: null };
    }

    lastHandAt = now;

    if (stage === 3) {
      if (now - stepAt > cooldownMs && pose !== 'POINT') {
        stage = 0;
      } else {
        return { stage: 3, event: null };
      }
    }

    if ((stage === 1 || stage === 2) && now - stepAt > stepTimeoutMs) {
      const expired = reset(true);
      if (pose !== 'THREE') return expired;
    }

    if (COUNTDOWN_CANCEL_POSES.has(pose)) {
      return reset(true);
    }

    if (stage === 0) {
      if (pose === 'THREE') {
        stage = 1;
        stepAt = now;
        oneSince = 0;
        return { stage: 1, event: 'step3' };
      }
      return { stage: 0, event: null };
    }

    if (stage === 1) {
      if (pose === 'THREE') {
        stepAt = now;
      } else if (pose === 'PEACE') {
        stage = 2;
        stepAt = now;
        oneSince = 0;
        return { stage: 2, event: 'step2' };
      }
      return { stage, event: null };
    }

    if (stage === 2) {
      if (pose === 'PEACE') {
        stepAt = now;
        oneSince = 0;
      } else if (pose === 'POINT') {
        if (swiping) {
          oneSince = 0;
          return { stage: 2, event: null };
        }
        if (!oneSince) oneSince = now;
        if (now - oneSince >= holdOneMs) {
          stage = 3;
          stepAt = now;
          oneSince = 0;
          return { stage: 3, event: 'unlock' };
        }
      } else if (pose !== 'NONE' && pose !== 'NEUTRAL') {
        oneSince = 0;
      }
      return { stage: 2, event: null };
    }

    return { stage, event: null };
  }

  return {
    update,
    reset: () => reset(true),
    get stage() { return stage; },
  };
}
