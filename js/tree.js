/**
 * tree.js — 粒子圣诞树 / 星云 / 花环 / 爱心 四形态点云
 */
import * as THREE from 'three';
import {
  GREEN_TONES, clamp, rand, hslToRgb, circleTexture, diamondTexture,
  flareTexture, glowTexture,
} from './core.js';

const H = 8.2;
const R0 = 3.55;
const BASE_Y = 0.75;

const N_FOLIAGE = 52000;
const N_GARLAND = 9000;
const N_LIGHTS = 2400;
const N_ORNAMENT = 90;
const N_TOTAL = N_FOLIAGE + N_GARLAND + N_LIGHTS + N_ORNAMENT;

const LIGHT_COLORS = ['#fff6da', '#ffd070', '#ff5f5f', '#7ef0b0', '#8fd0ff', '#ff9ad0', '#ffb347'];
const ORNAMENT_COLORS = ['#c62f38', '#e6c46a', '#f2ece0', '#8fbf9a', '#b0455a', '#d8a141'];

const coneRadius = (t) => R0 * Math.pow(1 - clamp(t, 0, 1), 0.92);

/** 枝条锚点：让树体由一条条下垂的枝条组成，而不是光滑圆锥 */
function buildBranches(count) {
  const arr = [];
  for (let b = 0; b < count; b++) {
    const t = Math.pow(Math.random(), 0.9);
    const y0 = BASE_Y + t * H;
    const cr = coneRadius(t);
    const ang = Math.random() * Math.PI * 2;
    const tier = 0.86 + 0.14 * Math.sin(t * Math.PI * 12.0);
    const bottomShrink = 0.6 + 0.4 * Math.min(1, t * 5.0);
    const len = cr * rand(0.76, 1.0) * tier * bottomShrink;
    const droop = len * rand(0.16, 0.36);
    arr.push({ t, y0, cr, ang, len, droop });
  }
  return arr;
}

const BRANCHES = buildBranches(2600);
const perBranch = Math.ceil((N_FOLIAGE + 1) / BRANCHES.length);

/** 沿枝条取点 */
function sampleBranch(branch, s) {
  const jitterA = (Math.random() - 0.5) * 0.34;
  const ang = branch.ang + jitterA;
  const rr = branch.len * (0.12 + 0.9 * s);
  return {
    x: Math.cos(ang) * rr + (Math.random() - 0.5) * 0.05,
    y: branch.y0 - branch.droop * Math.pow(s, 1.7) + (Math.random() - 0.5) * 0.06,
    z: Math.sin(ang) * rr + (Math.random() - 0.5) * 0.05,
    s,
    t: branch.t,
    cr: branch.cr,
  };
}

function sampleTree() {
  const branch = BRANCHES[Math.floor(Math.random() * BRANCHES.length)];
  const s = Math.pow(Math.random(), 0.55);
  return sampleBranch(branch, s);
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
}

function makeStars(count, radiusMin, radiusMax, yCenter, spreadY, flat) {
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = radiusMin + Math.pow(Math.random(), 0.65) * (radiusMax - radiusMin);
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(rand(-1, 1));
    arr[i * 3] = Math.sin(ph) * Math.cos(th) * r * 1.55;
    arr[i * 3 + 1] = yCenter + Math.cos(ph) * r * spreadY;
    arr[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r * flat - 2.2;
  }
  return arr;
}

function heartXY(u) {
  const x = 16 * Math.pow(Math.sin(u), 3);
  const y = 13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u);
  return [x / 17, y / 17];
}

export function createTree() {
  const group = new THREE.Group();

  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N_TOTAL * 3);
  const col = new Float32Array(N_TOTAL * 3);
  const size = new Float32Array(N_TOTAL);
  const orbitDelay = new Float32Array(N_TOTAL);
  const twinkle = new Float32Array(N_TOTAL);
  const kinds = new Uint8Array(N_TOTAL); // 0 foliage 1 garland 2 light 3 ornament

  const neb = makeStars(N_TOTAL, 5.5, 16, 4.6, 0.85, 0.55);
  const wreath = new Float32Array(N_TOTAL * 3);
  const heart = new Float32Array(N_TOTAL * 3);

  const W_Y = 4.5;
  const W_R = 2.92;

  let i = 0;

  /* ---------------- 树体 ---------------- */
  for (let k = 0; k < N_FOLIAGE; k++, i++) {
    const branch = BRANCHES[Math.floor(k / perBranch) % BRANCHES.length];
    const p = sampleBranch(branch, Math.pow(Math.random(), 0.55));
    pos[i * 3] = p.x;
    pos[i * 3 + 1] = p.y;
    pos[i * 3 + 2] = p.z;

    const tip = p.s > 0.82 && Math.random() < 0.55;
    const tone = GREEN_TONES.deep;
    const h = tone.h + rand(-0.022, 0.022);
    const sat = tip ? rand(0.5, 0.68) : rand(0.45, 0.66);
    const lig = tip ? rand(0.28, 0.4) : rand(0.08, 0.16) + p.s * 0.1;
    const c = hslToRgb(h, sat, lig);
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];

    size[i] = tip ? rand(0.03, 0.05) : rand(0.018, 0.038);
    orbitDelay[i] = Math.random();
    twinkle[i] = Math.random() * 0.6;
    kinds[i] = 0;

    // 星云：铺满画面的星场
    const r = 6 + Math.pow(Math.random(), 0.6) * 9;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(rand(-1, 1));
    neb[i * 3] = Math.sin(ph) * Math.cos(th) * r * 1.7;
    neb[i * 3 + 1] = 4.6 + Math.cos(ph) * r * 0.95;
    neb[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r * 0.55 - 2.0;

    // 花环：蓬松圆环
    const u = Math.random() * Math.PI * 2;
    const tubeR = 0.78 * Math.sqrt(Math.random());
    const v = Math.random() * Math.PI * 2;
    const rr = W_R + tubeR * Math.cos(v);
    wreath[i * 3] = Math.cos(u) * rr + (Math.random() - 0.5) * 0.08;
    wreath[i * 3 + 1] = W_Y + Math.sin(u) * rr + (Math.random() - 0.5) * 0.08;
    wreath[i * 3 + 2] = tubeR * Math.sin(v) * 0.75;

    // 爱心：体积填充
    const hu = Math.random() * Math.PI * 2;
    const hFill = Math.pow(Math.random(), 0.5);
    const [hx, hy] = heartXY(hu);
    heart[i * 3] = hx * 3.15 * hFill + (Math.random() - 0.5) * 0.06;
    heart[i * 3 + 1] = W_Y - 0.25 + (hy * 3.15 + 0.15) * hFill + (Math.random() - 0.5) * 0.06;
    heart[i * 3 + 2] = (Math.random() - 0.5) * 0.6 * (1 - hFill * 0.5);
  }

  /* ---------------- 金色螺旋彩带 ---------------- */
  const strands = 3;
  const perStrand = Math.floor(N_GARLAND / strands);
  for (let s = 0; s < strands; s++) {
    for (let k = 0; k < perStrand; k++, i++) {
      const t = k / perStrand;
      const y = BASE_Y + 0.25 + t * (H - 0.5);
      const ang = t * Math.PI * 2 * 7.2 + s * ((Math.PI * 2) / strands) + Math.sin(t * 7.2) * 0.3;
      const cr = coneRadius(t);
      const rr = cr * 1.022 + 0.035;
      pos[i * 3] = Math.cos(ang) * rr + (Math.random() - 0.5) * 0.05;
      pos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.06;
      pos[i * 3 + 2] = Math.sin(ang) * rr + (Math.random() - 0.5) * 0.05;

      const g = hslToRgb(0.108, 0.9, rand(0.62, 0.8));
      col[i * 3] = g[0] * 1.7;
      col[i * 3 + 1] = g[1] * 1.62;
      col[i * 3 + 2] = g[2] * 1.35;
      size[i] = rand(0.04, 0.062);
      orbitDelay[i] = Math.random();
      twinkle[i] = rand(0.45, 1);
      kinds[i] = 1;

      // 星云
      const r = 6 + Math.pow(Math.random(), 0.6) * 9;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(rand(-1, 1));
      neb[i * 3] = Math.sin(ph) * Math.cos(th) * r * 1.7;
      neb[i * 3 + 1] = 4.6 + Math.cos(ph) * r * 0.95;
      neb[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r * 0.55 - 2.0;

      // 花环上的金色缠带
      const u = -t * Math.PI * 2 * 3.4 + s * 1.4;
      const v = t * Math.PI * 2 * 5.5;
      const tr = 0.66;
      const rr2 = W_R + tr * Math.cos(v);
      wreath[i * 3] = Math.cos(u) * rr2;
      wreath[i * 3 + 1] = W_Y + Math.sin(u) * rr2;
      wreath[i * 3 + 2] = tr * Math.sin(v) * 0.8;

      // 爱心描边
      const [hx, hy] = heartXY(t * Math.PI * 2);
      heart[i * 3] = hx * 3.15;
      heart[i * 3 + 1] = W_Y - 0.25 + hy * 3.15 + 0.15;
      heart[i * 3 + 2] = (Math.random() - 0.5) * 0.12;
    }
  }

  /* ---------------- 灯点 ---------------- */
  for (let k = 0; k < N_LIGHTS; k++, i++) {
    const p = sampleTree();
    const rr = p.cr * rand(0.94, 1.06);
    const ang = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(ang) * rr;
    pos[i * 3 + 1] = p.y + rand(-0.1, 0.1);
    pos[i * 3 + 2] = Math.sin(ang) * rr;

    const c = hexToRgb(LIGHT_COLORS[Math.floor(Math.random() * LIGHT_COLORS.length)]);
    col[i * 3] = c[0] * 1.6;
    col[i * 3 + 1] = c[1] * 1.6;
    col[i * 3 + 2] = c[2] * 1.6;
    size[i] = rand(0.075, 0.16);
    orbitDelay[i] = Math.random();
    twinkle[i] = rand(0.6, 1);
    kinds[i] = 2;

    const r = 6 + Math.pow(Math.random(), 0.6) * 9;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(rand(-1, 1));
    neb[i * 3] = Math.sin(ph) * Math.cos(th) * r * 1.7;
    neb[i * 3 + 1] = 4.6 + Math.cos(ph) * r * 0.95;
    neb[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r * 0.55 - 2.0;

    const u = Math.random() * Math.PI * 2;
    const tr = 0.7;
    const v = Math.random() * Math.PI * 2;
    const rr2 = W_R + tr * Math.cos(v);
    wreath[i * 3] = Math.cos(u) * rr2;
    wreath[i * 3 + 1] = W_Y + Math.sin(u) * rr2;
    wreath[i * 3 + 2] = tr * Math.sin(v) * 0.8;

    const hu = Math.random() * Math.PI * 2;
    const [hx, hy] = heartXY(hu);
    const f = rand(0.3, 1);
    heart[i * 3] = hx * 3.15 * f;
    heart[i * 3 + 1] = W_Y - 0.25 + (hy * 3.15 + 0.15) * f;
    heart[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
  }

  /* ---------------- 挂饰 ---------------- */
  const ornamentBaseSize = new Float32Array(N_ORNAMENT);
  for (let k = 0; k < N_ORNAMENT; k++, i++) {
    const p = sampleTree();
    const rr = p.cr * rand(1.0, 1.1);
    const ang = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(ang) * rr;
    pos[i * 3 + 1] = p.y + rand(-0.15, 0.15);
    pos[i * 3 + 2] = Math.sin(ang) * rr;

    const c = hexToRgb(ORNAMENT_COLORS[Math.floor(Math.random() * ORNAMENT_COLORS.length)]);
    col[i * 3] = c[0] * 1.8;
    col[i * 3 + 1] = c[1] * 1.8;
    col[i * 3 + 2] = c[2] * 1.8;
    const s = rand(0.4, 0.62);
    ornamentBaseSize[k] = s;
    size[i] = s;
    orbitDelay[i] = Math.random();
    twinkle[i] = rand(0.2, 0.5);
    kinds[i] = 3;

    const r = 6 + Math.pow(Math.random(), 0.6) * 9;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(rand(-1, 1));
    neb[i * 3] = Math.sin(ph) * Math.cos(th) * r * 1.7;
    neb[i * 3 + 1] = 4.6 + Math.cos(ph) * r * 0.95;
    neb[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r * 0.55 - 2.0;

    const u = Math.random() * Math.PI * 2;
    const v = Math.random() * Math.PI * 2;
    const tr = 0.58;
    const rr2 = W_R + tr * Math.cos(v);
    wreath[i * 3] = Math.cos(u) * rr2;
    wreath[i * 3 + 1] = W_Y + Math.sin(u) * rr2;
    wreath[i * 3 + 2] = tr * Math.sin(v) * 0.9;

    const hu = Math.random() * Math.PI * 2;
    const [hx, hy] = heartXY(hu);
    heart[i * 3] = hx * 3.15 * rand(0.7, 1);
    heart[i * 3 + 1] = W_Y - 0.25 + (hy * 3.15 + 0.15) * rand(0.7, 1);
    heart[i * 3 + 2] = (Math.random() - 0.5) * 0.3;
  }

  const nrm = new Float32Array(N_TOTAL * 3);
  for (let k = 0; k < N_TOTAL; k++) {
    const nx = pos[k * 3], nz = pos[k * 3 + 2];
    const len = Math.hypot(nx, nz);
    if (len < 1e-4) { nrm[k * 3] = 0; nrm[k * 3 + 1] = 0; nrm[k * 3 + 2] = 1; }
    else { nrm[k * 3] = nx / len; nrm[k * 3 + 1] = 0.12; nrm[k * 3 + 2] = nz / len; }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aNormal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('aNebula', new THREE.BufferAttribute(neb, 3));
  geo.setAttribute('aWreath', new THREE.BufferAttribute(wreath, 3));
  geo.setAttribute('aHeart', new THREE.BufferAttribute(heart, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aDelay', new THREE.BufferAttribute(orbitDelay, 1));
  geo.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkle, 1));
  geo.computeBoundingSphere();

  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    uSizeScale: { value: 1 },
    uFrom: { value: 0 },
    uTo: { value: 0 },
    uProgress: { value: 1 },
    uBright: { value: 1.25 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uTwinkleAmt: { value: 0.98 },
    uOcc: { value: 1 },
    uRecolor: { value: 0 },
    uBaseHue: { value: new THREE.Color(1, 0.62, 0.62) },
    uMap: { value: circleTexture() },
  };

  const vertexShader = /* glsl */ `
    attribute vec3 aNebula;
    attribute vec3 aWreath;
    attribute vec3 aHeart;
    attribute vec3 aNormal;
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aDelay;
    attribute float aTwinkle;

    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uSizeScale;
    uniform float uFrom;
    uniform float uTo;
    uniform float uProgress;
    uniform float uBright;
    uniform float uTwinkleAmt;
    uniform float uOcc;
    uniform float uRecolor;
    uniform vec3 uBaseHue;
    uniform vec3 uTint;

    varying vec3 vColor;

    vec3 statePos(float s) {
      if (s < 0.5) return position;
      if (s < 1.5) return aNebula;
      if (s < 2.5) return aWreath;
      return aHeart;
    }

    void main() {
      float d = aDelay * 0.42;
      float p = clamp((uProgress - d) / 0.58, 0.0, 1.0);
      p = p * p * (3.0 - 2.0 * p);
      vec3 pos = mix(statePos(uFrom), statePos(uTo), p);
      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      gl_Position = projectionMatrix * mv;
      float px = aSize * uSizeScale * uPixelRatio * (420.0 / max(-mv.z, 0.6));
      gl_PointSize = clamp(px, 0.7, 46.0);
      float tw = 1.0 + uTwinkleAmt * 0.55 * sin(uTime * 1.7 + aTwinkle * 6.2831853);
      vec3 wPos = (modelMatrix * vec4(pos, 1.0)).xyz;
      vec3 wN = normalize(mat3(modelMatrix) * aNormal);
      vec3 vDir = normalize(cameraPosition - wPos);
      float occ = smoothstep(-0.45, 0.55, dot(wN, vDir));
      float shade = mix(1.0, 0.34 + 0.66 * occ, uOcc);
      float lum = (aColor.r + aColor.g + aColor.b) / 3.0;
      vec3 recolored = uBaseHue * (0.3 + 1.9 * lum);
      vec3 base = mix(aColor, recolored, uRecolor);
      vColor = base * uTint * (uBright * tw) * shade;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform sampler2D uMap;
    varying vec3 vColor;
    void main() {
      vec4 t = texture2D(uMap, gl_PointCoord);
      if (t.a < 0.02) discard;
      gl_FragColor = vec4(vColor * t.rgb, t.a);
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: true,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  group.add(points);

  /* ---------------- 地面倒影 ---------------- */
  const reflUniforms = THREE.UniformsUtils.clone(uniforms);
  reflUniforms.uMap.value = uniforms.uMap.value;
  reflUniforms.uBright.value = 0.1;
  const reflMaterial = new THREE.ShaderMaterial({
    uniforms: reflUniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const reflection = new THREE.Points(geo, reflMaterial);
  reflection.scale.set(1, -0.16, 1);
  reflection.position.y = BASE_Y * 1.16;
  reflection.frustumCulled = false;
  reflection.renderOrder = -1;
  group.add(reflection);

  /* ---------------- 地面光池 ---------------- */
  const poolCount = 2400;
  const poolPos = new Float32Array(poolCount * 3);
  const poolCol = new Float32Array(poolCount * 3);
  for (let k = 0; k < poolCount; k++) {
    const r = 1.5 + Math.pow(Math.random(), 0.8) * 1.9;
    const a = Math.random() * Math.PI * 2;
    poolPos[k * 3] = Math.cos(a) * r;
    poolPos[k * 3 + 1] = 0.02 + Math.random() * 0.05;
    poolPos[k * 3 + 2] = Math.sin(a) * r * 0.72;
    const fall = clamp(1 - (r - 1.5) / 1.9, 0, 1) * 0.22;
    poolCol[k * 3] = 1.0 * fall;
    poolCol[k * 3 + 1] = 0.82 * fall;
    poolCol[k * 3 + 2] = 0.52 * fall;
  }
  const poolGeo = new THREE.BufferGeometry();
  poolGeo.setAttribute('position', new THREE.BufferAttribute(poolPos, 3));
  poolGeo.setAttribute('aColor', new THREE.BufferAttribute(poolCol, 3));
  poolGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(poolCount).fill(0.05), 1));
  poolGeo.setAttribute('aNebula', new THREE.BufferAttribute(poolPos, 3));
  poolGeo.setAttribute('aWreath', new THREE.BufferAttribute(poolPos, 3));
  poolGeo.setAttribute('aHeart', new THREE.BufferAttribute(poolPos, 3));
  poolGeo.setAttribute('aNormal', new THREE.BufferAttribute(new Float32Array(poolCount * 3), 3));
  poolGeo.setAttribute('aDelay', new THREE.BufferAttribute(new Float32Array(poolCount), 1));
  poolGeo.setAttribute('aTwinkle', new THREE.BufferAttribute(new Float32Array(poolCount).fill(0.3), 1));
  const poolMat = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(uniforms), uBright: { value: 0.26 }, uTwinkleAmt: { value: 0.35 }, uOcc: { value: 0 } },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  poolMat.uniforms.uMap.value = uniforms.uMap.value;
  const pool = new THREE.Points(poolGeo, poolMat);
  pool.frustumCulled = false;
  group.add(pool);

  /* ---------------- 顶星 ---------------- */
  const starShape = new THREE.Shape();
  const spikes = 5, outerR = 0.72, innerR = 0.28;
  for (let s = 0; s < spikes * 2; s++) {
    const r = s % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (s * Math.PI) / spikes;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (s === 0) starShape.moveTo(x, y); else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.09, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 2,
  });
  starGeo.center();
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xfff6dd, emissive: 0xffd98a, emissiveIntensity: 1.6, metalness: 1, roughness: 0.22,
    transparent: true, opacity: 1,
  });
  const star = new THREE.Mesh(starGeo, starMat);
  star.position.set(0, BASE_Y + H + 0.55, 0);
  group.add(star);

  const flare = new THREE.Sprite(new THREE.SpriteMaterial({
    map: flareTexture(), color: 0xfff3cf, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95,
  }));
  flare.scale.set(2.15, 2.15, 1);
  flare.position.copy(star.position);
  group.add(flare);

  /* ---------------- 枝头水晶 ---------------- */
  const crystalCount = 130;
  const cPos = new Float32Array(crystalCount * 3);
  for (let k = 0; k < crystalCount; k++) {
    const p = sampleTree();
    const rr = p.cr * rand(1.0, 1.08);
    const ang = Math.random() * Math.PI * 2;
    cPos[k * 3] = Math.cos(ang) * rr;
    cPos[k * 3 + 1] = p.y + rand(-0.2, 0.2);
    cPos[k * 3 + 2] = Math.sin(ang) * rr;
  }
  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  const cMat = new THREE.PointsMaterial({
    map: diamondTexture(), size: 0.16, color: 0xdfefff, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const crystals = new THREE.Points(cGeo, cMat);
  group.add(crystals);


  /* ---------------- 花环蝴蝶结 ---------------- */
  const bowMat = new THREE.MeshStandardMaterial({
    color: 0x9c1c2b, emissive: 0x5a0d14, emissiveIntensity: 0.85,
    roughness: 0.52, metalness: 0.18,
  });
  const bow = new THREE.Group();
  const loopGeo = new THREE.TorusGeometry(0.42, 0.115, 10, 32, Math.PI * 1.55);
  for (const dir of [-1, 1]) {
    const loop = new THREE.Mesh(loopGeo, bowMat);
    loop.scale.set(1, 0.85, 0.6);
    loop.rotation.z = dir > 0 ? 0.75 : Math.PI - 0.75;
    loop.position.set(dir * 0.42, 0.05, 0);
    bow.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.06), bowMat);
    tail.position.set(dir * 0.34, -0.52, 0.01);
    tail.rotation.z = dir * 0.38;
    bow.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), bowMat);
  knot.scale.set(1.25, 0.92, 0.85);
  bow.add(knot);
  bow.position.set(0, W_Y + W_R + 0.12, 0.18);
  bow.scale.setScalar(0.001);
  bow.visible = false;
  group.add(bow);

  const keyLight = new THREE.PointLight(0xffd8a6, 26, 26, 2);
  keyLight.position.set(1.6, 7.2, 4.2);
  group.add(keyLight);
  const rimLight = new THREE.PointLight(0xffb87a, 14, 22, 2);
  rimLight.position.set(-2.4, 3.2, 3.0);
  group.add(rimLight);

  /* ---------------- 状态 ---------------- */
  const api = {
    group,
    points,
    uniforms,
    progress: 1,
    from: 0,
    to: 0,
    duration: 1.75,
    starAmount: 1,
    starTarget: 1,
    occ: 1,
    occTarget: 1,
    bowScale: 0,
    recolor: 0,
    recolorTarget: 0,
    hueTarget: new THREE.Color(1, 0.62, 0.62),
    greenTone: 'deep',
    ornamentCount: 21,
    ornamentOn: true,

    transition(fromIdx, toIdx) {
      this.from = fromIdx;
      this.to = toIdx;
      this.progress = 0;
      this.occTarget = toIdx === 0 ? 1 : 0;
      this.recolorTarget = toIdx === 3 ? 0.94 : toIdx === 1 ? 0.3 : 0;
      if (toIdx === 3) this.hueTarget.setRGB(1.0, 0.42, 0.52);
      else if (toIdx === 1) this.hueTarget.setRGB(1.0, 0.88, 0.72);
      else this.hueTarget.setRGB(1, 1, 1);
    },

    setGreenTone(toneKey) {
      const tone = GREEN_TONES[toneKey] || GREEN_TONES.deep;
      this.greenTone = toneKey;
      const attr = geo.getAttribute('aColor');
      const arr = attr.array;
      for (let k = 0; k < N_FOLIAGE; k++) {
        const hue = tone.h + rand(-0.02, 0.02);
        const tip = Math.random() < 0.06;
        const sat = tip ? rand(0.45, 0.62) : rand(0.34, 0.6);
        const lig = tip ? rand(0.3, 0.44) : rand(tone.l * 0.45, tone.l * 1.25);
        const c = hslToRgb(hue, sat, lig);
        arr[k * 3] = c[0];
        arr[k * 3 + 1] = c[1];
        arr[k * 3 + 2] = c[2];
      }
      attr.needsUpdate = true;
    },

    setOrnamentCount(n) {
      this.ornamentCount = n;
      const attr = geo.getAttribute('aSize');
      const base = N_FOLIAGE + N_GARLAND + N_LIGHTS;
      const on = this.ornamentOn;
      for (let k = 0; k < N_ORNAMENT; k++) {
        attr.array[base + k] = on && k < n ? ornamentBaseSize[k] : 0;
      }
      attr.needsUpdate = true;
    },

    setOrnamentVisible(v) {
      this.ornamentOn = v;
      this.setOrnamentCount(this.ornamentCount);
    },

    setCrystalVisible(v) { crystals.visible = v; },

    update(dt, elapsed) {
      uniforms.uTime.value = elapsed;
      uniforms.uProgress.value = this.progress;
      uniforms.uFrom.value = this.from;
      uniforms.uTo.value = this.to;

      if (this.progress < 1) {
        this.progress = Math.min(1, this.progress + dt / this.duration);
        uniforms.uProgress.value = this.progress;
      }

      this.occ += (this.occTarget - this.occ) * Math.min(1, dt * 2.6);
      uniforms.uOcc.value = this.occ;
      this.recolor += (this.recolorTarget - this.recolor) * Math.min(1, dt * 2.4);
      uniforms.uRecolor.value = this.recolor;
      uniforms.uBaseHue.value.lerp(this.hueTarget, Math.min(1, dt * 2.4));

      // 倒影
      reflUniforms.uTime.value = elapsed;
      reflUniforms.uOcc.value = this.occ;
      reflUniforms.uProgress.value = this.progress;
      reflUniforms.uFrom.value = this.from;
      reflUniforms.uTo.value = this.to;

      poolMat.uniforms.uTime.value = elapsed;

      // 顶星与光池只在“树”形态出现
      const target = this.to === 0 && this.progress > 0.55 ? 1 : this.to === 0 ? 0.2 : 0;
      this.starAmount += (target - this.starAmount) * Math.min(1, dt * 3.2);
      starMat.opacity = this.starAmount;
      starMat.emissiveIntensity = 1.35 + Math.sin(elapsed * 2.1) * 0.22;
      star.scale.setScalar(this.starAmount * 1.0 + 0.001);
      flare.material.opacity = 0.42 * this.starAmount;
      flare.scale.setScalar((2.85 + Math.sin(elapsed * 1.8) * 0.12) * (0.6 + 0.4 * this.starAmount) + 0.001);
      poolMat.uniforms.uBright.value = 0.26 * this.starAmount;
      pool.visible = this.starAmount > 0.02;
      reflection.visible = this.starAmount > 0.02;

      const bowTarget = this.to === 2 && this.progress > 0.25 ? 1 : 0;
      this.bowScale += (bowTarget - this.bowScale) * Math.min(1, dt * 3.4);
      bow.visible = this.bowScale > 0.02;
      bow.scale.setScalar(Math.max(0.001, this.bowScale * 1.15));
      reflection.scale.y = -0.13 * (0.35 + 0.65 * this.starAmount);
    },

    setSizeScale(v) { uniforms.uSizeScale.value = v; },
    setPixelRatio(v) {
      uniforms.uPixelRatio.value = v;
      reflUniforms.uPixelRatio.value = v;
      poolMat.uniforms.uPixelRatio.value = v;
    },
  };

  return api;
}
