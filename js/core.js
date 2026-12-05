/**
 * core.js — 全局状态、模式配置、数学与贴图工具
 */
import * as THREE from 'three';

export const MODES = ['tree', 'nebula', 'wreath', 'heart'];

export const MODE_META = {
  tree: { eyebrow: 'THE CHRISTMAS TREE', caption: '让美好，慢慢聚拢' },
  nebula: { eyebrow: 'EVERY STAR TELLS A STORY', caption: '每一颗星，都有故事' },
  wreath: { eyebrow: 'ALL THE LOVE WE KEEP', caption: '把心意，藏进星光' },
  heart: { eyebrow: 'A LITTLE CHRISTMAS MAGIC', caption: '把心动，交给冬夜' },
};

export const GREEN_TONES = {
  deep: { h: 0.38, s: 0.52, l: 0.2, name: '浓绿' },
  pine: { h: 0.35, s: 0.4, l: 0.24, name: '松绿' },
  teal: { h: 0.46, s: 0.42, l: 0.22, name: '青绿' },
  emerald: { h: 0.4, s: 0.7, l: 0.26, name: '翠绿' },
};

export const DEFAULTS = {
  camSize: 135,
  orbCount: 1,
  ornamentCount: 21,
  greenTone: 'deep',
  treeBright: 125,
  nebulaBright: 141,
  halo: 113,
  sparkle: 98,
  reflection: true,
  crystal: true,
  photoGlow: true,
  dust: true,
  ornament: true,
  bell: true,
  music: true,
  musicVolume: 45,
};

export const state = {
  mode: 'tree',
  settings: { ...DEFAULTS },
  photos: [],
  focusedPhoto: -1,
  gestureEnabled: true,
  handDetected: false,
  cameraReady: false,
  hover: { x: 0.5, y: 0.5 },
  perf: { fps: 0, cpu: 0, gpu: 0, latency: 0 },
};

const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function emit(type, payload) { listeners.forEach((fn) => fn(type, payload)); }

export function setMode(mode) {
  if (!MODES.includes(mode) || state.mode === mode) return;
  state.mode = mode;
  emit('mode', mode);
}
export function setSetting(key, value) {
  state.settings[key] = value;
  emit('setting', { key, value });
}

/* ------------------------------------------------------------------ math */
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const gauss = () => {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const hslToRgb = (h, s, l) => {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
};

/* ------------------------------------------------------------------ 贴图 */
function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

let _circle, _glow, _ring, _flare, _diamond, _starFlare;

/** 柔和圆点（粒子主体） */
export function circleTexture() {
  if (_circle) return _circle;
  const s = 64, c = makeCanvas(s), g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.62, 'rgba(255,255,255,0.28)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  _circle = new THREE.CanvasTexture(c);
  return _circle;
}

/** 大范围柔光（做光晕 sprite） */
export function glowTexture() {
  if (_glow) return _glow;
  const s = 256, c = makeCanvas(s), g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,238,196,0.95)');
  grd.addColorStop(0.22, 'rgba(255,224,160,0.55)');
  grd.addColorStop(0.55, 'rgba(255,206,130,0.16)');
  grd.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  _glow = new THREE.CanvasTexture(c);
  return _glow;
}

/** 金色细环（照片球描边） */
export function ringTexture() {
  if (_ring) return _ring;
  const s = 256, c = makeCanvas(s), g = c.getContext('2d');
  g.clearRect(0, 0, s, s);
  g.strokeStyle = 'rgba(255,226,168,0.95)';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(s / 2, s / 2, s / 2 - 10, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = 'rgba(255,214,140,0.35)';
  g.lineWidth = 14;
  g.beginPath();
  g.arc(s / 2, s / 2, s / 2 - 10, 0, Math.PI * 2);
  g.stroke();
  _ring = new THREE.CanvasTexture(c);
  return _ring;
}

/** 四芒星（星芒 / 十字 flare） */
export function flareTexture() {
  if (_flare) return _flare;
  const s = 512, c = makeCanvas(s), g = c.getContext('2d');
  const cx = s / 2;
  // 核心
  const core = g.createRadialGradient(cx, cx, 0, cx, cx, s * 0.16);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.4, 'rgba(255,244,214,0.7)');
  core.addColorStop(1, 'rgba(255,230,180,0)');
  g.fillStyle = core;
  g.fillRect(0, 0, s, s);
  // 十字光条
  const drawRay = (w, h, rot) => {
    g.save();
    g.translate(cx, cx);
    g.rotate(rot);
    const lg = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    lg.addColorStop(0, 'rgba(255,240,205,0)');
    lg.addColorStop(0.38, 'rgba(255,246,220,0.5)');
    lg.addColorStop(0.5, 'rgba(255,252,238,0.95)');
    lg.addColorStop(0.62, 'rgba(255,246,220,0.5)');
    lg.addColorStop(1, 'rgba(255,240,205,0)');
    g.fillStyle = lg;
    g.fillRect(-w / 2, -h / 2, w, h);
    g.restore();
  };
  drawRay(s * 0.96, s * 0.035, 0);
  drawRay(s * 0.96, s * 0.035, Math.PI / 2);
  drawRay(s * 0.5, s * 0.016, Math.PI / 4);
  drawRay(s * 0.5, s * 0.016, -Math.PI / 4);
  _flare = new THREE.CanvasTexture(c);
  return _flare;
}

/** 菱形水晶 */
export function diamondTexture() {
  if (_diamond) return _diamond;
  const s = 128, c = makeCanvas(s), g = c.getContext('2d');
  g.translate(s / 2, s / 2);
  const grd = g.createRadialGradient(0, 0, 0, 0, 0, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.5, 'rgba(214,240,255,0.5)');
  grd.addColorStop(1, 'rgba(190,230,255,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(0, -s * 0.42);
  g.lineTo(s * 0.22, 0);
  g.lineTo(0, s * 0.42);
  g.lineTo(-s * 0.22, 0);
  g.closePath();
  g.fill();
  _diamond = new THREE.CanvasTexture(c);
  return _diamond;
}

/** 圆形裁切照片贴图 */
export function photoCircleTexture(img, size = 512) {
  const s = size, c = makeCanvas(s), g = c.getContext('2d');
  const imgAspect = (img.width || 1) / (img.height || 1);
  g.save();
  g.beginPath();
  g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2);
  g.clip();
  // cover 填充
  let dw = s, dh = s;
  if (imgAspect > 1) dw = s * imgAspect; else dh = s / imgAspect;
  g.drawImage(img, (s - dw) / 2, (s - dh) / 2, dw, dh);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 给圆图上加一点暖调与暗角，更像“回忆” */
export function vintageify(canvas) {
  const g = canvas.getContext('2d');
  g.save();
  g.globalCompositeOperation = 'overlay';
  const grd = g.createRadialGradient(canvas.width / 2, canvas.height / 2, 0, canvas.width / 2, canvas.height / 2, canvas.width * 0.62);
  grd.addColorStop(0, 'rgba(255,226,170,0.16)');
  grd.addColorStop(1, 'rgba(10,12,18,0.55)');
  g.fillStyle = grd;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.restore();
}

export const isMobile = () => window.matchMedia('(max-width: 900px)').matches;
