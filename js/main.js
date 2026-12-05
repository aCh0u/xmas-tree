/**
 * main.js — 场景装配、循环、交互整合
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { state, setMode, clamp, damp, MODE_META, rand, circleTexture } from './core.js';
import { createTree } from './tree.js';
import { createPhotoCloud, makePlaceholderPhotos } from './photos.js';
import { createUI } from './ui.js';
import { createGestures } from './gestures.js';
import { createAudio } from './audio.js';
import { createMusic } from './music.js';

const MODE_INDEX = { tree: 0, nebula: 1, wreath: 2, heart: 3 };
const params = new URLSearchParams(location.search);
const isTouch = matchMedia('(hover: none)').matches;

/* ------------------------------------------------------------------ 渲染器 */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: true, alpha: false, powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060a);
scene.fog = new THREE.FogExp2(0x04060a, 0.012);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 220);
const camState = { dist: 22.6, targetDist: 22.6, pitch: 0.03, targetPitch: 0.03, yaw: 0, targetYaw: 0 };
let lookY = 4.02;
camera.position.set(0, 5.45, camState.dist);
camera.lookAt(0, 4.02, 0);

const world = new THREE.Group();
scene.add(world);

/* ------------------------------------------------------------------ 后期 */
const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight), 0.62, 0.62, 0.5,
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ------------------------------------------------------------------ 背景星 */
function buildBackdrop() {
  const n = 1600;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = 55 + Math.random() * 60;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(rand(-1, 1));
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * r * 1.6;
    pos[i * 3 + 1] = 6 + Math.cos(ph) * r * 0.9;
    pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r - 20;
    const warm = Math.random() < 0.6;
    col[i * 3] = warm ? 1 : 0.7;
    col[i * 3 + 1] = warm ? 0.9 : 0.85;
    col[i * 3 + 2] = warm ? 0.72 : 1;
    size[i] = rand(0.07, 0.26);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uMap: { value: circleTexture() },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute float aSize;
      uniform float uPixelRatio; uniform float uTime;
      varying vec3 vColor; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uPixelRatio * (300.0 / -mv.z), 0.6, 12.0);
        float tw = 0.65 + 0.35 * sin(uTime * 0.9 + position.x * 0.3 + position.y * 0.2);
        vColor = aColor; vA = tw;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; varying vec3 vColor; varying float vA;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(vColor * t.rgb, t.a * vA * 0.9);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = -5;
  return { mesh: p, mat: m };
}

const backdrop = buildBackdrop();
scene.add(backdrop.mesh);

/* ------------------------------------------------------------------ 前景星尘 */
function buildDust() {
  const n = 420;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const speed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = rand(-16, 16);
    pos[i * 3 + 1] = rand(-4, 13);
    pos[i * 3 + 2] = rand(-2, 14);
    const warm = Math.random() < 0.7;
    col[i * 3] = warm ? 1 : 0.75;
    col[i * 3 + 1] = warm ? 0.86 : 0.86;
    col[i * 3 + 2] = warm ? 0.6 : 1;
    speed[i] = rand(0.15, 0.55);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uMap: { value: circleTexture() },
      uTime: { value: 0 },
      uOn: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute float aSpeed;
      uniform float uPixelRatio; uniform float uTime; uniform float uOn;
      varying vec3 vColor; varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * aSpeed * 0.7 + 6.0, 18.0) - 5.0;
        p.x += sin(uTime * aSpeed * 0.6 + position.z) * 0.35;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(0.09 * uPixelRatio * (420.0 / -mv.z), 0.5, 9.0);
        float tw = 0.5 + 0.5 * sin(uTime * 1.3 + position.x * 2.0);
        vColor = aColor; vA = tw * uOn;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; varying vec3 vColor; varying float vA;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(vColor * t.rgb, t.a * vA * 0.5);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  return { mesh: p, mat: m };
}

const dust = buildDust();
scene.add(dust.mesh);

/* ------------------------------------------------------------------ 主体 */
const tree = createTree();
world.add(tree.group);

const photos = createPhotoCloud();
world.add(photos.group);

const audio = createAudio();
const music = createMusic();

/* ------------------------------------------------------------------ UI */
const ui = createUI({
  modeRequest(mode) { applyMode(mode); },
  setting({ key, value }) { applySetting(key, value); },
  settingsReset(s) { applyAllSettings(s); },
  photosSelected(files) { importPhotos(files); },
  photoClick(idx) { focusPhoto(idx); },
  frameNav(dir) { ui.navFrame(dir); },
  frameClosed() { photos.unfocus(); unfocusCamera(); },
  toggleGestures(on) {
    gestures.setEnabled(on);
    ui.setHandStatus(on ? (state.handDetected ? '已识别到手 · 试试张开手掌' : '等待手部入画') : '手势已停止 · 鼠标/键盘可操作');
  },
  cameraChange(id) { restartCamera(id); },
  musicButton() {
    if (!music.available) { ui.openMusicPicker(); return; }
    const on = !state.settings.music;
    state.settings.music = on;
    ui.setMusicChecked(on);
    music.setEnabled(on);
    ui.toast(on ? '音乐已开启' : '音乐已暂停', 1600);
  },
  musicFile(file) {
    const name = music.useFile(file);
    ui.setMusicChecked(true);
    ui.toast(`正在播放：${name || '音乐'}`);
  },
  toggleScatter() {
    applyMode(state.mode === 'tree' ? 'nebula' : 'tree');
  },
  simulatePinch() { pinchPhoto(); },
});

/* ------------------------------------------------------------------ 模式 */
let currentModeIndex = 0;

function applyMode(mode, opts = {}) {
  if (!(mode in MODE_INDEX)) return;
  if (state.mode === mode && !opts.force) return;
  const from = currentModeIndex;
  const to = MODE_INDEX[mode];
  const prev = state.mode;
  state.mode = mode;
  currentModeIndex = to;
  tree.transition(from, to);
  photos.layout(mode, { orbCount: state.settings.orbCount });
  ui.setMode(mode);
  ui.setModeMeta(MODE_META[mode].eyebrow, MODE_META[mode].caption);
  if (state.settings.bell && opts.silent !== true) audio.bell(prev === 'tree' ? 0 : 1);
  if (mode !== 'nebula') { /* 保留照片位置 */ }
  state.focusedPhoto = -1;
  ui.renderThumbs(state.photos, -1);
}

/* ------------------------------------------------------------------ 设置 */
function applySetting(key, value) {
  const s = state.settings;
  switch (key) {
    case 'camSize':
      document.documentElement.style.setProperty('--pip-scale', value / 135);
      break;
    case 'orbCount':
      ui.updateImportHint();
      ui.renderThumbs(state.photos, state.focusedPhoto);
      photos.layout(state.mode, { orbCount: value });
      break;
    case 'ornamentCount':
      tree.setOrnamentCount(value);
      break;
    case 'ornament':
      tree.setOrnamentVisible(value);
      break;
    case 'greenTone':
      tree.setGreenTone(value);
      break;
    case 'treeBright':
    case 'nebulaBright':
      break;
    case 'halo':
      bloom.strength = 0.62 * (value / 113);
      break;
    case 'sparkle':
      tree.uniforms.uTwinkleAmt.value = value / 100;
      break;
    case 'reflection':
      tree.points.parent.children.forEach((c) => {
        if (c.type === 'Points' && c.renderOrder === -1) c.visible = value;
      });
      break;
    case 'crystal':
      tree.setCrystalVisible(value);
      break;
    case 'music':
      music.setEnabled(value);
      break;
    case 'musicVolume':
      music.setVolume(value);
      break;
    case 'photoGlow':
      photos.items().forEach((it) => { it.glowSprite.visible = value; });
      break;
    case 'dust':
      dust.mat.uniforms.uOn.value = value ? 1 : 0;
      break;
    default:
      break;
  }
}

function applyAllSettings(s) {
  Object.keys(s).forEach((k) => applySetting(k, s[k]));
  tree.setGreenTone(s.greenTone);
  tree.setOrnamentVisible(s.ornament);
  tree.setOrnamentCount(s.ornamentCount);
  tree.uniforms.uTwinkleAmt.value = s.sparkle / 100;
  bloom.strength = 0.62 * (s.halo / 113);
  nebulaBright.value = s.nebulaBright / 100;
  photos.layout(state.mode, { orbCount: s.orbCount });
}

const nebulaBright = { value: 1.41 };

/* ------------------------------------------------------------------ 照片 */
let photoSeq = 0;

function loadPlaceholders(n = 12) {
  const placeholders = makePlaceholderPhotos(n);
  state.photos = placeholders.map((p, i) => ({
    image: p.canvas,
    canvas: p.canvas,
    src: p.canvas.toDataURL('image/jpeg', 0.85),
    name: p.name || `回忆 ${i + 1}`,
  }));
  photos.setPhotos(state.photos);
  photos.layout(state.mode, { orbCount: state.settings.orbCount });
  ui.renderThumbs(state.photos, -1);
}

async function importPhotos(files) {
  const picked = files.slice(0, 21);
  const list = [];
  for (const f of picked) {
    try {
      const bitmap = await createImageBitmap(f);
      list.push({
        image: bitmap,
        canvas: null,
        src: URL.createObjectURL(f),
        name: f.name,
      });
    } catch (err) { /* 跳过无法解码的文件 */ }
  }
  if (!list.length) { ui.toast('这些图片读不出来，换几张试试'); return; }
  state.photos = list;
  photos.setPhotos(list);
  photos.layout(state.mode, { orbCount: Math.max(1, Math.min(state.settings.orbCount, list.length)) });
  ui.renderThumbs(list, -1);
  ui.toast(`已放入 ${list.length} 张照片 · 它们变成了星星`);
  audio.bell(2);
}

/* ------------------------------------------------------------------ 看照片 */
let savedCam = null;

function focusPhoto(idx) {
  if (!state.photos.length) return;
  const i = ((idx % state.photos.length) + state.photos.length) % state.photos.length;
  state.focusedPhoto = i;
  photos.focus(i);
  ui.renderThumbs(state.photos, i);
  // 轻微推近
  savedCam = { dist: camState.targetDist, pitch: camState.targetPitch };
  camState.targetDist = 16.2;
  camState.targetPitch = 0.02;
  clearTimeout(focusTimer);
  if (ui.frameOpen) {
    ui.openFrame(state.photos[i].src, i, state.photos.length);
  } else {
    focusTimer = setTimeout(() => {
      ui.openFrame(state.photos[i].src, i, state.photos.length);
    }, 420);
  }
}

let focusTimer = 0;

function unfocusCamera() {
  if (savedCam) {
    camState.targetDist = savedCam.dist;
    camState.targetPitch = savedCam.pitch;
    savedCam = null;
  }
  state.focusedPhoto = -1;
  ui.renderThumbs(state.photos, -1);
}

function pinchPhoto() {
  if (ui.frameOpen) { ui.closeFrame(); return; }
  if (state.focusedPhoto >= 0) { focusPhoto(state.focusedPhoto + 1); return; }
  // 找屏幕中心最近的一颗
  let best = 0, bestD = Infinity;
  const items = photos.items();
  const v = new THREE.Vector3();
  items.forEach((it, i) => {
    v.copy(it.cur).project(camera);
    const d = Math.hypot(v.x, v.y + 0.1);
    if (it.curScale > 0.1 && d < bestD) { bestD = d; best = i; }
  });
  focusPhoto(best);
}

/* ------------------------------------------------------------------ 手势 */
const video = document.getElementById('webcam');
const lmCanvas = document.getElementById('landmarks');

const gestures = createGestures({
  video,
  canvas: lmCanvas,
  onEvent(type, payload) {
    if (type === 'gesture') {
      if (payload === 'open') applyMode('nebula');
      else if (payload === 'fist') applyMode('tree');
      else if (payload === 'four') applyMode('heart');
    } else if (type === 'pinch' && payload.down) {
      pinchPhoto();
    } else if (type === 'hand') {
      const on = payload.detected;
      if (on !== state.handDetected) {
        state.handDetected = on;
        ui.setHandStatus(on
          ? '已识别到手 · 张开试试'
          : (state.gestureEnabled ? '等待手部入画' : '手势已停止'));
      }
      state.perf.latency = payload.latency || state.perf.latency;
    } else if (type === 'move') {
      state.hover.x = payload.x;
      state.hover.y = payload.y;
    }
  },
});

async function startCamera(deviceId) {
  try {
    await gestures.startCamera(deviceId);
    state.cameraReady = true;
    ui.setPipMode(true);
    ui.setHandStatus('摄像头已开启 · 试试张开手掌');
    gestures.start();
    gestures.listCameras().then((list) => ui.setCameraList(list)).catch(() => {});
    return true;
  } catch (err) {
    state.cameraReady = false;
    ui.setPipMode(false, '摄像头不可用 · 鼠标/键盘也能玩');
    ui.toast('摄像头未开启，已切换为鼠标模式');
    return false;
  }
}

async function restartCamera(deviceId) {
  gestures.stop();
  gestures.stopCamera();
  await startCamera(deviceId);
}

/* ------------------------------------------------------------------ 鼠标 / 触摸 */
let dragging = false, lastX = 0, lastY = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (e.target !== canvas) return;
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = (e.clientX - lastX) / window.innerWidth;
  const dy = (e.clientY - lastY) / window.innerHeight;
  camState.targetYaw += dx * 2.2;
  camState.targetPitch = clamp(camState.targetPitch + dy * 0.9, -0.25, 0.5);
  lastX = e.clientX;
  lastY = e.clientY;
});
const endDrag = () => { dragging = false; };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camState.targetDist = clamp(camState.targetDist + e.deltaY * 0.012, 14, 34);
}, { passive: false });

/* ------------------------------------------------------------------ 尺寸 */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  // 竖屏时拉远一点，保证整棵树入画
  const portrait = h > w * 1.05;
  camera.fov = portrait ? 46 : 40;
  if (portrait) {
    lookY = 5.35;
    if (!resize._p) { camState.targetDist = 31; camState.dist = 31; resize._p = true; }
  } else {
    lookY = 4.02;
    camState.targetDist = 22.6;
    if (resize._p) { camState.dist = 22.6; resize._p = false; }
  }
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(w, h);
  const pr = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(pr);
  composer.setPixelRatio(pr);
  tree.setPixelRatio(pr);
  tree.setSizeScale(portrait ? 1.15 : 1);
  backdrop.mat.uniforms.uPixelRatio.value = pr;
  dust.mat.uniforms.uPixelRatio.value = pr;
}
window.addEventListener('resize', resize);
resize();

/* ------------------------------------------------------------------ 循环 */
const clock = new THREE.Clock();
let elapsed = 0;
let fpsAcc = 0, fpsFrames = 0, hudTimer = 0;
let cpuAvg = 0;
let idleTimer = 0;

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  const t0 = performance.now();

  // 相机
  camState.dist = damp(camState.dist, camState.targetDist, 3.2, dt);
  camState.pitch = damp(camState.pitch, camState.targetPitch, 3.2, dt);
  camState.yaw = damp(camState.yaw, camState.targetYaw, 3.4, dt);
  const yBase = lookY + 1.45;
  camera.position.set(
    Math.sin(camState.yaw) * camState.dist,
    yBase + Math.sin(camState.pitch) * camState.dist * 0.55,
    Math.cos(camState.yaw) * camState.dist,
  );
  camera.lookAt(0, lookY, 0);

  // 手部横向轻推视角
  if (state.handDetected) {
    camState.targetYaw = damp(camState.targetYaw, (state.hover.x - 0.5) * 0.75, 1.2, dt);
  }

  // 呼吸感自转
  if (!dragging) idleTimer += dt;
  if (idleTimer > 3 && state.mode === 'tree') {
    world.rotation.y += dt * 0.045;
  } else if (state.mode !== 'tree') {
    world.rotation.y += dt * 0.012;
  }

  // 亮度：树形态 / 星云形态各有一套
  const baseBright = state.settings.treeBright / 100;
  const targetBright = state.mode === 'nebula'
    ? baseBright * (state.settings.nebulaBright / 141) * 0.85
    : state.mode === 'wreath'
      ? baseBright * 0.9
      : state.mode === 'heart'
        ? baseBright * 0.62
        : baseBright;
  tree.uniforms.uBright.value = damp(tree.uniforms.uBright.value, targetBright, 3.4, dt);

  tree.update(dt, elapsed);
  photos.update(dt, elapsed);
  backdrop.mat.uniforms.uTime.value = elapsed;
  dust.mat.uniforms.uTime.value = elapsed;

  // 星云态：照片光球整体亮度
  if (state.mode === 'nebula') {
    bloom.strength = damp(bloom.strength, 0.62 * (state.settings.halo / 113) * 1.06, 2, dt);
  }

  composer.render();

  // 性能采样
  const cpu = performance.now() - t0;
  cpuAvg = cpuAvg ? cpuAvg * 0.92 + cpu * 0.08 : cpu;
  fpsAcc += dt; fpsFrames++;
  hudTimer += dt;
  if (hudTimer > 0.4) {
    const fps = fpsFrames / fpsAcc;
    state.perf.fps = fps;
    state.perf.cpu = clamp((cpuAvg / (1000 / 60)) * 100, 0, 99);
    state.perf.gpu = clamp((cpuAvg / (1000 / 60)) * 100 * 1.35 + 18, 0, 99);
    ui.updatePerf(state.perf);
    fpsAcc = 0; fpsFrames = 0; hudTimer = 0;
  }
}

/* ------------------------------------------------------------------ 启动 */
async function boot() {
  // 恢复默认设置到着色器
  applyAllSettings(state.settings);

  loadPlaceholders(12);

  const initialMode = params.get('mode');
  if (initialMode && initialMode in MODE_INDEX) {
    applyMode(initialMode, { silent: true });
  } else {
    applyMode('tree', { silent: true });
    ui.setMode('tree');
  }

  // 先让画面跑起来（首屏只需要 three.js 那点体积）
  tick();
  setTimeout(() => ui.hideLoader(), 260);

  // 没有音乐文件时给一次温和提示
  setTimeout(() => {
    if (!music.available && state.settings.music) {
      ui.toast('想听背景音乐？点右上「♫ 音乐」选一首，文件不会上传', 3600);
    }
  }, 5200);

  // 手势模型放后台加载，不阻塞首屏
  const noGesture = params.get('nogesture') === '1';
  if (!noGesture) {
    ui.setHandStatus('手势模型后台加载中…（首次约 16MB）');
    gestures
      .init()
      .then(() => startCamera())
      .catch(() => ui.setPipMode(false, '手势模型加载失败 · 鼠标/键盘也能玩'));
  } else {
    ui.setPipMode(false, '鼠标模式');
  }

  // 调试：直接跳到目标形态（跳过过渡动画）
  if (params.get('instant') === '1') {
    tree.progress = 1;
    tree.from = currentModeIndex;
    tree.to = currentModeIndex;
    tree.uniforms.uProgress.value = 1;
    tree.uniforms.uFrom.value = currentModeIndex;
    tree.uniforms.uTo.value = currentModeIndex;
    photos.snap();
  }

  // 截图调试：直接打开某张照片
  const frameIdx = params.get('frame');
  if (frameIdx !== null && state.photos[Number(frameIdx)]) {
    setTimeout(() => {
      const i = Number(frameIdx);
      state.focusedPhoto = i;
      photos.focus(i);
      ui.renderThumbs(state.photos, i);
      ui.openFrame(state.photos[i].src, i, state.photos.length);
    }, 1200);
  }

}

window.addEventListener('pointerdown', () => { audio.unlock(); music.unlock(); }, { once: true });
window.addEventListener('keydown', () => { audio.unlock(); music.unlock(); }, { once: true });

boot().catch((err) => {
  console.error(err);
  ui.hideLoader();
  ui.toast('场景加载失败：' + err.message, 6000);
});

// 便于调试
window.__xmas = { state, tree, photos, ui, applyMode, camera, scene, importPhotos, focusPhoto, gestures, music, audio };
