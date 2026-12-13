import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');

// 1. Verify required static & media assets exist
const requiredAssets = [
  'index.html',
  'style.css',
  'server.js',
  '.nojekyll',
  'assets/favicon.png',
  'assets/diamond-frame.png',
  'assets/note-paper.png',
  'assets/sakura-tears.mp3',
  'vendor/three/three.module.js',
  'vendor/mediapipe/vision_bundle.mjs',
  'vendor/mediapipe/hand_landmarker.task',
];
for (const rel of requiredAssets) {
  const full = path.join(ROOT, rel);
  assert.ok(fs.existsSync(full), `Missing required asset: ${rel}`);
}

// 2. Check ES module syntax across js/*.js in an isolated temp dir (independent of local package.json)
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dst-check-'));
try {
  const jsDir = path.join(ROOT, 'js');
  const jsFiles = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js'));
  assert.ok(jsFiles.length >= 10, 'Expected js/*.js modules');

  for (const file of jsFiles) {
    const mjsPath = path.join(tmpDir, file.replace(/\.js$/, '.mjs'));
    fs.copyFileSync(path.join(jsDir, file), mjsPath);
    execFileSync(process.execPath, ['--check', mjsPath], { stdio: 'pipe' });
  }
  execFileSync(process.execPath, ['--check', path.join(ROOT, 'server.js')], { stdio: 'pipe' });

  // 3. Unit test classifyHand, classifyTwoHands & 3->2->1 countdown unlock tracker
  const mathUrl = pathToFileURL(path.join(tmpDir, 'gestureMath.mjs')).href;
  const { classifyHand, classifyTwoHands, createCountdownUnlockTracker } = await import(mathUrl);

  function makeHand({ indexExt, middleExt, ringExt, pinkyExt, thumbExt = false }) {
    const pts = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
    pts[0] = { x: 0, y: 0, z: 0 };
    pts[9] = { x: 0, y: -0.08, z: 0 };
    pts[1] = { x: -0.03, y: -0.02, z: 0 };
    pts[2] = { x: -0.04, y: -0.05, z: 0 };
    pts[3] = thumbExt ? { x: -0.07, y: -0.06, z: 0 } : { x: -0.01, y: -0.06, z: 0 };
    pts[4] = thumbExt ? { x: -0.10, y: -0.07, z: 0 } : { x: 0.01, y: -0.07, z: 0 };

    const setFinger = (mcpIdx, x, extended) => {
      pts[mcpIdx] = { x, y: -0.08, z: 0 };
      pts[mcpIdx + 1] = { x, y: -0.12, z: 0 };
      if (extended) {
        pts[mcpIdx + 2] = { x, y: -0.15, z: 0 };
        pts[mcpIdx + 3] = { x, y: -0.18, z: 0 };
      } else {
        pts[mcpIdx + 2] = { x, y: -0.09, z: 0.03 };
        pts[mcpIdx + 3] = { x, y: -0.06, z: 0.04 };
      }
    };

    setFinger(5, -0.025, indexExt);
    setFinger(9, 0.0, middleExt);
    setFinger(13, 0.025, ringExt);
    setFinger(17, 0.05, pinkyExt);
    return pts;
  }

  const lmThree = makeHand({ indexExt: true, middleExt: true, ringExt: true, pinkyExt: false });
  const lmPeace = makeHand({ indexExt: true, middleExt: true, ringExt: false, pinkyExt: false });
  const lmPoint = makeHand({ indexExt: true, middleExt: false, ringExt: false, pinkyExt: false });
  const lmFist = makeHand({ indexExt: false, middleExt: false, ringExt: false, pinkyExt: false });
  const lmOpen = makeHand({ indexExt: true, middleExt: true, ringExt: true, pinkyExt: true, thumbExt: true });

  assert.equal(classifyHand(lmThree, lmThree, 1.33).pose, 'THREE');
  assert.equal(classifyHand(lmPeace, lmPeace, 1.33).pose, 'PEACE');
  assert.equal(classifyHand(lmPoint, lmPoint, 1.33).pose, 'POINT');
  assert.equal(classifyHand(lmFist, lmFist, 1.33).pose, 'FIST');
  assert.equal(classifyHand(lmOpen, lmOpen, 1.33).pose, 'OPEN');

  const shiftedOpen = lmOpen.map((p) => ({ x: p.x + 0.35, y: p.y, z: p.z }));
  assert.equal(
    classifyTwoHands(lmOpen, shiftedOpen, { pose: 'OPEN' }, { pose: 'OPEN' }, 1.33).type,
    'TWO_ZOOM'
  );

  // Happy path: 3 -> NEUTRAL -> 2 -> NEUTRAL -> 1 held >= 150ms -> unlock
  const tracker = createCountdownUnlockTracker();
  assert.deepEqual(tracker.update({ now: 1000, pose: 'THREE' }), { stage: 1, event: 'step3' });
  assert.deepEqual(tracker.update({ now: 1200, pose: 'NEUTRAL' }), { stage: 1, event: null });
  assert.deepEqual(tracker.update({ now: 1400, pose: 'PEACE' }), { stage: 2, event: 'step2' });
  assert.deepEqual(tracker.update({ now: 1550, pose: 'NEUTRAL' }), { stage: 2, event: null });
  assert.deepEqual(tracker.update({ now: 1650, pose: 'POINT', swiping: false }), { stage: 2, event: null });
  assert.deepEqual(tracker.update({ now: 1820, pose: 'POINT', swiping: false }), { stage: 3, event: 'unlock' });

  // Swipe guard
  const t2 = createCountdownUnlockTracker();
  t2.update({ now: 100, pose: 'THREE' });
  t2.update({ now: 300, pose: 'PEACE' });
  assert.deepEqual(t2.update({ now: 500, pose: 'POINT', swiping: true }), { stage: 2, event: null });
  assert.deepEqual(t2.update({ now: 800, pose: 'POINT', swiping: true }), { stage: 2, event: null });

  // Cancel & timeout guards
  const t3 = createCountdownUnlockTracker();
  t3.update({ now: 100, pose: 'THREE' });
  assert.deepEqual(t3.update({ now: 300, pose: 'FIST' }), { stage: 0, event: 'reset' });

  const t4 = createCountdownUnlockTracker({ stepTimeoutMs: 1000 });
  t4.update({ now: 100, pose: 'THREE' });
  assert.deepEqual(t4.update({ now: 1500, pose: 'PEACE' }), { stage: 0, event: 'reset' });

  // Wrong order guard
  const t5 = createCountdownUnlockTracker();
  assert.deepEqual(t5.update({ now: 100, pose: 'POINT' }), { stage: 0, event: null });
  assert.deepEqual(t5.update({ now: 300, pose: 'PEACE' }), { stage: 0, event: null });
  assert.deepEqual(t5.update({ now: 500, pose: 'THREE' }), { stage: 1, event: 'step3' });

  console.log(`Verified ${jsFiles.length} JS modules, ${requiredAssets.length} assets, and 3->2->1 gesture tests!`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
