// 星钻圣诞树 · 树后夜空星光圣诞老人驯鹿雪橇 & 洒碎钻礼物盒特效
import * as THREE from 'three';
import { TREE_BASE_Y } from './config.js';

// 精绘银金星光风格的「驯鹿雪橇 + 圣诞老人」剪影贴图（同步整页星钻高级感，不土气）
function createSantaSleighTexture() {
  const w = 640, h = 220;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  // 柔和星辉外发光
  ctx.shadowColor = 'rgba(210, 238, 255, 0.85)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#f4faff';
  ctx.strokeStyle = 'rgba(235, 248, 255, 0.92)';

  // 1. 雪橇主体（左侧 x: 60..210，朝右飞行）
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(58, 166);
  ctx.quadraticCurveTo(135, 178, 215, 164);
  ctx.quadraticCurveTo(234, 158, 236, 140);
  ctx.stroke();

  // 雪橇支架
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(96, 168); ctx.lineTo(104, 146);
  ctx.moveTo(182, 166); ctx.lineTo(176, 146);
  ctx.stroke();

  // 雪橇车身
  ctx.beginPath();
  ctx.moveTo(74, 146);
  ctx.lineTo(192, 146);
  ctx.quadraticCurveTo(212, 144, 216, 120);
  ctx.quadraticCurveTo(196, 124, 178, 128);
  ctx.lineTo(118, 128);
  ctx.quadraticCurveTo(92, 108, 72, 114);
  ctx.quadraticCurveTo(64, 132, 74, 146);
  ctx.closePath();
  ctx.fill();

  // 背后鼓鼓的星光礼物袋
  ctx.beginPath();
  ctx.ellipse(104, 112, 24, 20, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // 2. 圣诞老人剪影（坐雪橇中前部，微微扬手洒礼物）
  ctx.beginPath();
  ctx.ellipse(148, 116, 18, 22, 0.1, 0, Math.PI * 2); // 身子
  ctx.fill();
  ctx.beginPath();
  ctx.arc(154, 88, 12, 0, Math.PI * 2); // 头
  ctx.fill();
  // 尖顶圣诞帽 + 绒球
  ctx.beginPath();
  ctx.moveTo(142, 84);
  ctx.quadraticCurveTo(148, 60, 126, 66);
  ctx.quadraticCurveTo(156, 70, 166, 82);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(124, 67, 4.5, 0, Math.PI * 2);
  ctx.fill();
  // 扬起洒礼物的手臂
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(158, 106);
  ctx.quadraticCurveTo(176, 94, 186, 82);
  ctx.stroke();

  // 3. 纤细星光缰绳（连向两只奔腾的驯鹿）
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(220, 244, 255, 0.72)';
  ctx.beginPath();
  ctx.moveTo(184, 110); ctx.quadraticCurveTo(265, 136, 352, 112);
  ctx.moveTo(184, 112); ctx.quadraticCurveTo(330, 142, 490, 104);
  ctx.stroke();

  // 4. 绘制两只腾空奔跑的星光驯鹿
  const drawReindeer = (ox, oy, sc) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(sc, sc);
    ctx.fillStyle = '#f4faff';
    ctx.strokeStyle = '#f4faff';
    // 躯干
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 12, -0.14, 0, Math.PI * 2);
    ctx.fill();
    // 脖颈与头
    ctx.beginPath();
    ctx.moveTo(18, -6); ctx.lineTo(34, -26); ctx.lineTo(44, -22); ctx.lineTo(28, 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(42, -25, 11, 6.5, 0.15, 0, Math.PI * 2);
    ctx.fill();
    // 鹿角（优雅分叉）
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(38, -30); ctx.lineTo(32, -48); ctx.moveTo(35, -39); ctx.lineTo(44, -45);
    ctx.moveTo(41, -30); ctx.lineTo(46, -46); ctx.moveTo(43, -38); ctx.lineTo(52, -40);
    ctx.stroke();
    // 腾空四腿
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(18, 6); ctx.lineTo(36, 22); ctx.lineTo(44, 18);
    ctx.moveTo(12, 8); ctx.lineTo(22, 28);
    ctx.moveTo(-18, 6); ctx.lineTo(-34, 24);
    ctx.moveTo(-12, 8); ctx.lineTo(-22, 26);
    ctx.stroke();
    // 小尾巴
    ctx.beginPath();
    ctx.arc(-28, -4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawReindeer(360, 116, 0.94);
  drawReindeer(500, 102, 1.0);

  // 5. 沿雪橇与驯鹿点缀细碎十字星芒钻点
  ctx.shadowBlur = 8;
  const glints = [[88, 118], [150, 96], [208, 134], [358, 104], [498, 92], [546, 76], [280, 126]];
  glints.forEach(([gx, gy]) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 精绘带丝带蝴蝶结的发光迷你碎钻礼物盒贴图
function createGiftTexture(boxHex, ribbonHex) {
  const s = 96;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');

  // 柔光外晕
  const g = ctx.createRadialGradient(48, 50, 8, 48, 50, 44);
  g.addColorStop(0, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // 礼盒主体
  ctx.fillStyle = boxHex;
  ctx.beginPath();
  ctx.roundRect(22, 30, 52, 46, 7);
  ctx.fill();

  // 十字丝带
  ctx.fillStyle = ribbonHex;
  ctx.fillRect(43, 30, 10, 46);
  ctx.fillRect(22, 48, 52, 10);

  // 顶部蝴蝶结
  ctx.strokeStyle = ribbonHex;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.ellipse(39, 25, 9, 5.5, -0.35, 0, Math.PI * 2);
  ctx.ellipse(57, 25, 9, 5.5, 0.35, 0, Math.PI * 2);
  ctx.stroke();

  // 盒子上的碎钻高光点
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(32, 40, 2.5, 0, Math.PI * 2);
  ctx.arc(64, 66, 2.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSantaSystem(scene, emitBurstFn) {
  const santaGroup = new THREE.Group();
  scene.add(santaGroup);

  const sleighTex = createSantaSleighTexture();
  const sleighMat = new THREE.SpriteMaterial({
    map: sleighTex, color: 0xeaf6ff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const sleighSprite = new THREE.Sprite(sleighMat);
  sleighSprite.scale.set(10.5, 3.6, 1);
  sleighSprite.visible = false;
  santaGroup.add(sleighSprite);

  // 4 种高级珠宝配色迷你礼物盒贴图
  const giftTexList = [
    createGiftTexture('#ffb0d8', '#fff5d6'), // 玫瑰粉 + 香槟金丝带
    createGiftTexture('#8ed8ff', '#ffffff'), // 冰钻蓝 + 银白丝带
    createGiftTexture('#ffe08c', '#ffffff'), // 香槟金 + 钻白丝带
    createGiftTexture('#96f5d0', '#fff0c2'), // 翡翠绿 + 暖金丝带
  ];

  const gifts = [];
  let flying = false;
  let flyT = 0;
  let dropTimer = 0;
  let autoCooldown = 16.0; // 开场落定后不久自动飞过一次，之后每隔 ~28 秒飞过一次

  function launchSanta() {
    flying = true;
    flyT = 0;
    dropTimer = 0;
    sleighSprite.visible = true;
  }

  function spawnGift(x, y, z) {
    const tex = giftTexList[Math.floor(Math.random() * giftTexList.length)];
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0.96, depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    const sz = 0.72 + Math.random() * 0.42;
    sp.scale.set(sz, sz, 1);
    sp.position.set(x - 1.4, y - 0.3, z + (Math.random() - 0.5) * 1.6);
    santaGroup.add(sp);
    gifts.push({
      sp,
      vx: (Math.random() - 0.5) * 1.4,
      vy: -1.8 - Math.random() * 1.6,
      rotSpeed: (Math.random() - 0.5) * 2.2,
      swayPhase: Math.random() * Math.PI * 2,
    });
  }

  function update(dt, elapsed) {
    if (!flying) {
      autoCooldown -= dt;
      if (autoCooldown <= 0) {
        launchSanta();
        autoCooldown = 28.0;
      }
    } else {
      flyT += dt * 0.11; // 约 9 秒优雅从左飞到右穿过圣诞树后方夜空
      if (flyT >= 1.0) {
        flying = false;
        sleighSprite.visible = false;
      } else {
        // 位于圣诞树后方深空（z = -12.5），优雅弧线飞过，绝不挡树！
        const x = -28 + flyT * 56;
        const y = 9.2 + Math.sin(flyT * Math.PI) * 3.8 + Math.sin(elapsed * 2.4) * 0.28;
        const z = -12.5;
        sleighSprite.position.set(x, y, z);
        const edgeFade = Math.sin(Math.min(1, flyT) * Math.PI);
        sleighMat.opacity = Math.min(0.92, edgeFade * 2.4);

        // 沿途每隔 0.24 秒洒下一颗发光碎钻小礼物盒 + 星尘微光
        dropTimer += dt;
        if (flyT > 0.12 && flyT < 0.88 && dropTimer >= 0.24) {
          dropTimer = 0;
          spawnGift(x, y, z);
          if (emitBurstFn) emitBurstFn(x - 1.6, y - 0.2, z, 6, 0.75, 0.1);
        }
      }
    }

    // 更新飘落的礼物盒：轻盈摇曳下落，落入银河海面时化作碎钻星花
    for (let i = gifts.length - 1; i >= 0; i--) {
      const g = gifts[i];
      g.sp.position.x += (g.vx + Math.sin(elapsed * 2.2 + g.swayPhase) * 0.55) * dt;
      g.sp.position.y += g.vy * dt;
      g.sp.material.rotation += g.rotSpeed * dt;
      if (g.sp.position.y <= TREE_BASE_Y + 0.2) {
        if (emitBurstFn) emitBurstFn(g.sp.position.x, TREE_BASE_Y + 0.15, g.sp.position.z, 12, 0.9, 1.1);
        santaGroup.remove(g.sp);
        g.sp.material.dispose();
        gifts.splice(i, 1);
      }
    }
  }

  function setTheme(th) {
    sleighMat.color.set(th.starTint);
  }

  return { launchSanta, update, setTheme };
}
