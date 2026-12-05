/**
 * ui.js — DOM 界面：设置面板、模式栏、相框、弹层、HUD
 */
import { DEFAULTS, state, clamp } from './core.js';

const $ = (id) => document.getElementById(id);

const SLIDERS = [
  ['camSize', 'camSizeOut', '%'],
  ['orbCount', 'orbCountOut', ' 颗'],
  ['ornamentCount', 'ornamentCountOut', ' 件'],
  ['treeBright', 'treeBrightOut', '%'],
  ['nebulaBright', 'nebulaBrightOut', '%'],
  ['halo', 'haloOut', '%'],
  ['sparkle', 'sparkleOut', '%'],
  ['musicVolume', 'musicVolumeOut', '%'],
];

const CHECKS = ['reflection', 'crystal', 'photoGlow', 'dust', 'ornament', 'bell', 'music'];

const GUIDE_HTML = `
  <h2>手势指南</h2>
  <p class="sub">对着摄像头做手势，无需触碰屏幕</p>
  <div class="gesture-list">
    <div class="gesture-item"><span class="gesture-icon">✋</span>
      <div><div class="gesture-name">张开手掌</div><div class="gesture-desc">五指张开，让星光散落</div></div>
      <span class="gesture-do">星云光</span></div>
    <div class="gesture-item"><span class="gesture-icon">✊</span>
      <div><div class="gesture-name">握拳</div><div class="gesture-desc">把星光收回成一棵树</div></div>
      <span class="gesture-do">圣诞树</span></div>
    <div class="gesture-item"><span class="gesture-icon">🖐</span>
      <div><div class="gesture-name">四指（拇指收起）</div><div class="gesture-desc">星光围成一颗心</div></div>
      <span class="gesture-do">爱心</span></div>
    <div class="gesture-item"><span class="gesture-icon">🤏</span>
      <div><div class="gesture-name">拇指与食指捏合</div><div class="gesture-desc">把一颗星星带到眼前</div></div>
      <span class="gesture-do">看照片</span></div>
    <div class="gesture-item"><span class="gesture-icon">👋</span>
      <div><div class="gesture-name">手掌左右移动</div><div class="gesture-desc">轻轻转动整棵树</div></div>
      <span class="gesture-do">转视角</span></div>
  </div>
  <p class="sub" style="margin:18px 0 0">提示：手离镜头 40～80cm，光线均匀时识别最稳。画中画里可以看到手部骨架。</p>
`;

const KEYS_HTML = `
  <h2>鼠标与键盘</h2>
  <p class="sub">没有摄像头也能完整观看</p>
  <div class="kbd-list">
    <div class="kbd-row"><span>切换形态</span><span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd></span></div>
    <div class="kbd-row"><span>散开 / 聚拢</span><span><kbd>空格</kbd></span></div>
    <div class="kbd-row"><span>查看照片 / 关闭</span><span><kbd>P</kbd><kbd>Esc</kbd></span></div>
    <div class="kbd-row"><span>上一张 / 下一张</span><span><kbd>←</kbd><kbd>→</kbd></span></div>
    <div class="kbd-row"><span>旋转视角</span><span>拖拽</span></div>
    <div class="kbd-row"><span>缩放</span><span>滚轮</span></div>
    <div class="kbd-row"><span>全屏</span><span><kbd>F</kbd></span></div>
    <div class="kbd-row"><span>手势指南 / 设置</span><span><kbd>G</kbd><kbd>S</kbd></span></div>
  </div>
`;

export function createUI(handlers = {}) {
  const ui = {};
  const emit = (k, v) => handlers[k] && handlers[k](v);

  /* ---------------- 设置面板 ---------------- */
  SLIDERS.forEach(([key, outId, unit]) => {
    const input = $(key);
    const out = $(outId);
    if (!input) return;
    const sync = () => {
      const v = Number(input.value);
      out.textContent = v + unit;
      ui.setSetting(key, v);
    };
    input.addEventListener('input', sync);
  });

  CHECKS.forEach((key) => {
    const el = $('t-' + key);
    if (!el) return;
    el.addEventListener('change', () => ui.setSetting(key, el.checked));
  });

  $('greenTone').addEventListener('change', (e) => ui.setSetting('greenTone', e.target.value));

  ui.setSetting = (key, value) => {
    state.settings[key] = value;
    emit('setting', { key, value });
  };

  ui.syncControls = () => {
    const s = state.settings;
    SLIDERS.forEach(([key, outId, unit]) => {
      const input = $(key);
      const out = $(outId);
      if (!input) return;
      input.value = s[key];
      out.textContent = s[key] + unit;
    });
    $('greenTone').value = s.greenTone;
    CHECKS.forEach((key) => { const el = $('t-' + key); if (el) el.checked = !!s[key]; });
    document.documentElement.style.setProperty('--pip-scale', s.camSize / 135);
  };
  ui.syncControls();

  $('musicBtn').addEventListener('click', () => emit('musicButton'));
  ui.openMusicPicker = () => $('musicInput').click();
  ui.setMusicChecked = (on) => {
    const el = $('t-music');
    if (el) el.checked = !!on;
    $('musicBtn').textContent = on ? '♫ 音乐 开' : '♫ 音乐';
  };

  const musicPick = $('musicPick');
  if (musicPick) {
    musicPick.addEventListener('click', () => $('musicInput').click());
    $('musicInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) emit('musicFile', f);
      e.target.value = '';
    });
  }

  $('resetBtn').addEventListener('click', () => {
    Object.assign(state.settings, DEFAULTS);
    ui.syncControls();
    emit('settingsReset', state.settings);
    ui.toast('已恢复默认设置');
  });

  $('settingsBtn').addEventListener('click', () => {
    $('settingsPanel').classList.toggle('is-hidden');
  });

  /* ---------------- 模式栏 ---------------- */
  const modeButtons = Array.from(document.querySelectorAll('.mode'));
  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => emit('modeRequest', btn.dataset.mode));
  });

  ui.setMode = (mode) => {
    modeButtons.forEach((b) => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  };

  ui.setModeMeta = (eyebrow, caption) => {
    const e = $('modeEyebrow');
    const c = $('modeCaption');
    if (e) e.textContent = eyebrow;
    if (c) {
      c.style.opacity = '0';
      setTimeout(() => { c.textContent = caption; c.style.opacity = '1'; }, 180);
    }
  };

  /* ---------------- 照片 ---------------- */
  $('importBtn').addEventListener('click', () => $('fileInput').click());
  $('fileInput').addEventListener('change', (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) emit('photosSelected', files);
    e.target.value = '';
  });

  ui.renderThumbs = (photos, activeIdx = -1) => {
    const box = $('thumbs');
    box.innerHTML = '';
    photos.slice(0, 21).forEach((p, i) => {
      const b = document.createElement('button');
      b.className = 'thumb' + (i === activeIdx ? ' is-active' : '');
      b.type = 'button';
      b.title = p.name || `照片 ${i + 1}`;
      const img = document.createElement('img');
      img.src = p.src;
      img.alt = p.name || '';
      b.appendChild(img);
      b.addEventListener('click', () => emit('photoClick', i));
      box.appendChild(b);
    });
    $('importHint').textContent = photos.length
      ? `已导入 ${photos.length} 张照片，展示 ${Math.min(state.settings.orbCount, photos.length)} 张。刷新后需要重新选择照片。`
      : '还没有照片，点上方按钮放入你们的照片。刷新后需要重新选择。';
  };

  ui.updateImportHint = () => {
    const n = state.photos.length;
    $('importHint').textContent = n
      ? `已导入 ${n} 张照片，展示 ${Math.min(state.settings.orbCount, n)} 张。刷新后需要重新选择照片。`
      : '还没有照片，点上方按钮放入你们的照片。刷新后需要重新选择。';
  };

  /* ---------------- 相框 ---------------- */
  const frameLayer = $('frameLayer');
  $('frameClose').addEventListener('click', () => ui.closeFrame());
  frameLayer.addEventListener('click', (e) => { if (e.target === frameLayer) ui.closeFrame(); });
  $('framePrev').addEventListener('click', () => emit('frameNav', -1));
  $('frameNext').addEventListener('click', () => emit('frameNav', 1));

  ui.openFrame = (src, index = 0, total = 1) => {
    $('frameImg').src = src;
    frameLayer.classList.add('is-open');
    frameLayer.setAttribute('aria-hidden', 'false');
    ui.frameOpen = true;
    ui.frameIndex = index;
    ui.frameTotal = total;
  };
  ui.closeFrame = () => {
    frameLayer.classList.remove('is-open');
    frameLayer.setAttribute('aria-hidden', 'true');
    ui.frameOpen = false;
    emit('frameClosed');
  };
  ui.navFrame = (dir) => {
    if (!state.photos.length) return;
    const n = state.photos.length;
    const idx = ((ui.frameIndex ?? 0) + dir + n) % n;
    ui.openFrame(state.photos[idx].src, idx, n);
    emit('photoClick', idx);
  };

  /* ---------------- 弹层 ---------------- */
  const modalLayer = $('modalLayer');
  const openModal = (html) => {
    $('modalBody').innerHTML = html;
    modalLayer.classList.add('is-open');
    modalLayer.setAttribute('aria-hidden', 'false');
  };
  const closeModal = () => {
    modalLayer.classList.remove('is-open');
    modalLayer.setAttribute('aria-hidden', 'true');
  };
  $('modalClose').addEventListener('click', closeModal);
  modalLayer.addEventListener('click', (e) => { if (e.target === modalLayer) closeModal(); });

  $('guideBtn').addEventListener('click', () => openModal(GUIDE_HTML));
  $('keysBtn').addEventListener('click', () => openModal(KEYS_HTML));
  ui.closeModal = closeModal;

  /* ---------------- 全屏 / 手势开关 ---------------- */
  $('fullscreenBtn').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  });

  $('gestureToggle').addEventListener('click', () => {
    state.gestureEnabled = !state.gestureEnabled;
    $('gestureToggle').textContent = state.gestureEnabled ? '停止手势' : '开启手势';
    emit('toggleGestures', state.gestureEnabled);
  });

  ui.setHandStatus = (text) => { $('handStatus').textContent = text; };

  ui.setPipMode = (on, msg) => {
    const pip = $('pip');
    pip.classList.toggle('is-off', !on);
    if (msg) $('handStatus').textContent = msg;
  };

  /* ---------------- HUD ---------------- */
  ui.updatePerf = ({ fps, gpu, cpu, latency }) => {
    $('perfFps').textContent = fps ? Math.round(fps) : '--';
    $('perfGpu').textContent = gpu ? Math.round(gpu) + '%' : '--%';
    $('perfCpu').textContent = cpu ? Math.round(cpu) + '%' : '--%';
    $('perfLat').textContent = latency ? Math.round(latency) : '--';
  };

  /* ---------------- toast ---------------- */
  let toastTimer = 0;
  ui.toast = (msg, ms = 2400) => {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-show'), ms);
  };

  ui.hideLoader = () => {
    $('loader').classList.add('is-done');
  };

  ui.setCameraList = (devices) => {
    const sel = $('deviceSel');
    if (!devices.length) { sel.innerHTML = '<option value="">未检测到摄像头</option>'; return; }
    sel.innerHTML = devices
      .map((d, i) => `<option value="${d.deviceId}">${d.label || '摄像头 ' + (i + 1)}</option>`)
      .join('');
  };

  $('deviceSel').addEventListener('change', (e) => {
    if (e.target.value) emit('cameraChange', e.target.value);
  });

  /* ---------------- 键盘 ---------------- */
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { ui.closeFrame(); closeModal(); return; }
    if (k === '1') emit('modeRequest', 'tree');
    if (k === '2') emit('modeRequest', 'nebula');
    if (k === '3') emit('modeRequest', 'wreath');
    if (k === '4') emit('modeRequest', 'heart');
    if (k === ' ') { e.preventDefault(); emit('toggleScatter'); }
    if (k === 'p') emit('simulatePinch');
    if (k === 'f') $('fullscreenBtn').click();
    if (k === 'g') $('guideBtn').click();
    if (k === 's') $('settingsBtn').click();
    if (k === 'arrowleft') emit('frameNav', -1);
    if (k === 'arrowright') emit('frameNav', 1);
  });

  return ui;
}
