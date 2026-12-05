/**
 * photos.js — 照片光球、星云分布、捏合放大与占位“回忆”图
 */
import * as THREE from 'three';
import { photoCircleTexture, ringTexture, glowTexture, clamp, rand, damp, vintageify } from './core.js';

const TREE_BASE_Y = 0.4;

/* ---------------------------------------------------------------- 占位图 */
const PALETTES = [
  { sky: ['#1b2740', '#6d5a6e', '#e9b27c'], sun: '#ffd9a0', land: ['#141a24', '#232b33'] }, // 黄昏
  { sky: ['#0c1622', '#1d3a4a', '#7fb0b8'], sun: '#dff2f4', land: ['#0a1216', '#152025'] }, // 海雾
  { sky: ['#2a1f2c', '#5a3a45', '#c98a72'], sun: '#ffcf9e', land: ['#1a1116', '#2a1b20'] }, // 暖光
  { sky: ['#101a1a', '#26403a', '#88a68e'], sun: '#e8f0d8', land: ['#0a1210', '#16211d'] }, // 林间
  { sky: ['#0a0e1a', '#1b2540', '#4a5f8a'], sun: '#cfe0ff', land: ['#070a12', '#101726'] }, // 夜蓝
  { sky: ['#1a1612', '#3a2c20', '#d8a86a'], sun: '#ffe2b0', land: ['#120e0a', '#201811'] }, // 烛光
];

export function makePlaceholderPhotos(count = 12) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const p = PALETTES[i % PALETTES.length];
    const w = 900, h = 640;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');

    // 天空
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, p.sky[0]);
    sky.addColorStop(0.55, p.sky[1]);
    sky.addColorStop(1, p.sky[2]);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    // 光源
    const sx = rand(w * 0.2, w * 0.8), sy = rand(h * 0.3, h * 0.55);
    const glow = g.createRadialGradient(sx, sy, 0, sx, sy, w * 0.5);
    glow.addColorStop(0, p.sun + 'ff');
    glow.addColorStop(0.14, p.sun + '88');
    glow.addColorStop(1, p.sun + '00');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);

    // 远山
    const drawHill = (baseY, amp, color, seed) => {
      g.beginPath();
      g.moveTo(0, h);
      g.lineTo(0, baseY);
      let y = baseY;
      for (let x = 0; x <= w; x += 24) {
        y = baseY + Math.sin(x * 0.006 + seed) * amp + Math.sin(x * 0.017 + seed * 2) * amp * 0.35;
        g.lineTo(x, y);
      }
      g.lineTo(w, h);
      g.closePath();
      g.fillStyle = color;
      g.fill();
    };
    drawHill(h * rand(0.62, 0.72), rand(20, 46), p.land[0], rand(0, 6));
    drawHill(h * rand(0.78, 0.88), rand(14, 30), p.land[1], rand(0, 6));

    // 水面反光
    const water = g.createLinearGradient(0, h * 0.82, 0, h);
    water.addColorStop(0, 'rgba(255,220,170,0.12)');
    water.addColorStop(1, 'rgba(255,220,170,0)');
    g.fillStyle = water;
    g.fillRect(0, h * 0.82, w, h * 0.18);

    // 光斑
    for (let b = 0; b < 16; b++) {
      const bx = rand(0, w), by = rand(h * 0.45, h * 0.95), br = rand(4, 26);
      const bg = g.createRadialGradient(bx, by, 0, bx, by, br);
      bg.addColorStop(0, 'rgba(255,232,190,0.5)');
      bg.addColorStop(1, 'rgba(255,232,190,0)');
      g.fillStyle = bg;
      g.beginPath();
      g.arc(bx, by, br, 0, Math.PI * 2);
      g.fill();
    }

    // 颗粒
    const img = g.getImageData(0, 0, w, h);
    for (let k = 0; k < img.data.length; k += 4) {
      const n = (Math.random() - 0.5) * 10;
      img.data[k] += n; img.data[k + 1] += n; img.data[k + 2] += n;
    }
    g.putImageData(img, 0, 0);
    vintageify(c);

    out.push({ canvas: c, name: `回忆 ${String(i + 1).padStart(2, '0')}.jpg` });
  }
  return out;
}

/* ---------------------------------------------------------------- 光球 */
export function createPhotoCloud() {
  const group = new THREE.Group();
  group.renderOrder = 3;
  let items = [];

  const ring = ringTexture();
  const glow = glowTexture();

  const clear = () => {
    items.forEach((it) => {
      it.tex?.dispose?.();
      it.holder.traverse((o) => { if (o.material) o.material.dispose(); });
      group.remove(it.holder);
    });
    items = [];
  };

  const pick = (arr, n) => {
    if (!arr.length) return [];
    const out = [];
    for (let i = 0; i < n; i++) out.push(arr[i % arr.length]);
    return out;
  };

  /** photos: [{image|canvas, name}] */
  function setPhotos(photos) {
    clear();
    const n = photos.length;
    const nebulaPos = [];
    for (let i = 0; i < n; i++) {
      const holder = new THREE.Group();

      const tex = photoCircleTexture(photos[i].image || photos[i].canvas, 512);
      const photoMat = new THREE.SpriteMaterial({
        map: tex, transparent: true, depthWrite: false, opacity: 1, color: 0xffffff,
      });
      const photo = new THREE.Sprite(photoMat);
      photo.scale.set(1.25, 1.25, 1);

      const ringMat = new THREE.SpriteMaterial({
        map: ring, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, color: 0xffe2a8, opacity: 0.62,
      });
      const ringSprite = new THREE.Sprite(ringMat);
      ringSprite.scale.set(1.5, 1.5, 1);

      const glowMat = new THREE.SpriteMaterial({
        map: glow, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, color: 0xffd79a, opacity: 0.38,
      });
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.scale.set(3.1, 3.1, 1);

      holder.add(glowSprite, ringSprite, photo);
      holder.position.set(0, -50, 0);
      group.add(holder);

      // 星云散布位置（避免完全随机、保持疏密）
      const ringIdx = i / Math.max(n, 1);
      const r = 6.6 + (i % 4) * 1.7 + rand(-0.5, 0.5);
      const th = ringIdx * Math.PI * 2 * 0.62 + rand(-0.6, 0.6);
      const y = 3.4 + Math.sin(ringIdx * Math.PI * 2 * 1.3) * 3.2 + rand(-0.9, 0.9);
      const x = Math.cos(th) * r * 1.25;
      nebulaPos.push(new THREE.Vector3(x < -4.5 ? x + 3.2 : x, y, Math.sin(th) * r * 0.5 - 1.4));

      items.push({
        holder, photo, ringSprite, glowSprite,
        tex, name: photos[i].name,
        cur: new THREE.Vector3(0, -50, 0),
        target: new THREE.Vector3(0, -50, 0),
        curScale: 0.001, targetScale: 1,
        nebula: nebulaPos[i],
        opacity: 1, targetOpacity: 1,
        idx: i,
      });
    }
    return items;
  }

  /** 各形态的布局 */
  function layout(mode, opts = {}) {
    const { orbCount = 12, heart = null, wreath = null } = opts;
    items.forEach((it, i) => {
      it.targetScale = 1;
      if (mode === 'tree') {
        const visible = i < orbCount;
        it.targetScale = visible ? 0.72 : 0.001;
        const t = 0.34 + (i % 3) * 0.09;
        const ang = 0.62 + i * 2.399;
        const cr = 3.35 * Math.pow(1 - t, 0.92);
        it.target.set(Math.cos(ang) * cr * 1.06, TREE_BASE_Y + t * 8.3, Math.sin(ang) * cr * 1.06);
        it.targetOpacity = visible ? 1 : 0;
      } else if (mode === 'nebula') {
        it.target.copy(it.nebula);
        it.targetOpacity = 1;
      } else if (mode === 'wreath') {
        const a = (i / Math.max(items.length, 1)) * Math.PI * 2 + 0.42;
        it.target.set(Math.cos(a) * 3.08, 4.4 + Math.sin(a) * 3.08, 0.62);
        it.targetScale = 0.44;
        it.targetOpacity = 1;
      } else if (mode === 'heart') {
        const a = (i / Math.max(items.length, 1)) * Math.PI * 2 + 0.26;
        const hx = 16 * Math.pow(Math.sin(a), 3) / 17;
        const hy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17;
        it.target.set(hx * 4.2, 4.15 + hy * 4.2, 0.6);
        it.targetScale = 0.4;
        it.targetOpacity = 1;
      }
    });
  }

  function focus(idx) {
    const it = items[idx];
    if (!it) return;
    items.forEach((o, i) => {
      o.targetOpacity = i === idx ? 1 : 0.25;
      o.targetScale = i === idx ? 3.4 : 0.45;
    });
    it.target.set(0, 4.55, 8.2);
  }

  function unfocus() {
    items.forEach((o) => { o.targetOpacity = 1; o.targetScale = 0.8; });
  }

  /** 立即到位（调试/截图用） */
  function snap() {
    items.forEach((it) => {
      it.cur.copy(it.target);
      it.curScale = it.targetScale;
      it.opacity = it.targetOpacity;
      it.holder.position.copy(it.cur);
      it.holder.scale.setScalar(it.curScale);
      it.holder.visible = it.curScale > 0.02;
      it.photo.material.opacity = it.targetOpacity;
      it.ringSprite.material.opacity = it.targetOpacity * 0.62;
      it.glowSprite.material.opacity = it.targetOpacity * 0.34;
    });
  }

  function update(dt, elapsed) {
    items.forEach((it, i) => {
      const k = 1 - Math.exp(-3.4 * dt);
      it.cur.lerp(it.target, k);
      it.curScale += (it.targetScale - it.curScale) * (1 - Math.exp(-5.5 * dt));
      it.holder.position.copy(it.cur);

      // 轻微漂浮
      if (it.curScale > 0.05) {
        const bob = Math.sin(elapsed * 0.7 + i * 1.7) * 0.08;
        it.holder.position.y += bob;
        it.holder.position.x += Math.cos(elapsed * 0.5 + i) * 0.05;
      }
      it.holder.scale.setScalar(it.curScale);

      const op = (it.opacity += (it.targetOpacity - it.opacity) * (1 - Math.exp(-4 * dt)));
      it.photo.material.opacity = clamp(op, 0, 1);
      it.ringSprite.material.opacity = clamp(op * 0.62, 0, 1);
      it.glowSprite.material.opacity = clamp(op * 0.34, 0, 1);
      it.holder.visible = it.curScale > 0.02;
    });
  }

  return { group, setPhotos, layout, focus, unfocus, update, snap, items: () => items };
}
