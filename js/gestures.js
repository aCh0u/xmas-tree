/**
 * gestures.js — MediaPipe HandLandmarker 手势识别 + 骨架可视化
 */
import { FilesetResolver, HandLandmarker } from '../vendor/mediapipe/vision_bundle.js';

const LOCAL_WASM = './vendor/mediapipe';
const LOCAL_MODEL = './vendor/mediapipe/hand_landmarker.task';

// 首次加载的大文件优先走 CDN（国内访问 github.io 很慢），失败再回退本地
const CDN_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const CDN_MODEL = 'https://cdn.jsdelivr.net/gh/aCh0u/xmas-tree@main/vendor/mediapipe/hand_landmarker.task';

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createGestures({ video, canvas, onEvent }) {
  let landmarker = null;
  let stream = null;
  let rafId = 0;
  let running = false;
  let enabled = true;
  let lastVideoTime = -1;
  let lastDetect = 0;
  let latency = 0;

  // 手势稳定器
  let candidate = 'none';
  let candidateFrames = 0;
  let committed = 'none';
  let cooldown = 0;
  let pinchDown = false;
  let pinchCooldown = 0;
  let lastHandAt = 0;

  const ctx = canvas.getContext('2d');

  const emit = (type, payload) => onEvent && onEvent(type, payload);

  async function build(visionPath, modelPath) {
    const vision = await withTimeout(FilesetResolver.forVisionTasks(visionPath), 20000);
    return HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: modelPath, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5,
    });
  }

  async function init() {
    const attempts = [
      [CDN_WASM, CDN_MODEL, 'CDN'],
      [LOCAL_WASM, LOCAL_MODEL, 'LOCAL'],
    ];
    let lastErr = null;
    for (const [w, m, tag] of attempts) {
      try {
        landmarker = await build(w, m);
        emit('hand', { detected: false, source: tag });
        return tag;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('model load failed');
  }

  function listCameras() {
    return navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => devices.filter((d) => d.kind === 'videoinput'));
  }

  async function startCamera(deviceId = null) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('NO_MEDIA');
    const constraints = {
      audio: false,
      video: deviceId
        ? { deviceId: { exact: deviceId }, width: 960, height: 540 }
        : { facingMode: 'user', width: 960, height: 540 },
    };
    stream = await navigator.mediaDevices.getUserMedia(constraints);
    video.srcObject = stream;
    await new Promise((resolve) => {
      if (video.readyState >= 2) return resolve();
      video.addEventListener('loadeddata', resolve, { once: true });
    });
    await video.play().catch(() => {});
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    return true;
  }

  function stopCamera() {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    video.srcObject = null;
  }

  function start() {
    if (!landmarker || running) return;
    running = true;
    loop();
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function loop() {
    if (!running) return;
    rafId = requestAnimationFrame(loop);
    if (!enabled || !landmarker) return;
    if (video.readyState < 2) return;
    if (video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;

    const now = performance.now();
    try {
      const t0 = performance.now();
      const result = landmarker.detectForVideo(video, now);
      latency = latency * 0.8 + (performance.now() - t0) * 0.2;
      handleResult(result, now);
    } catch (err) {
      // 偶发推理异常忽略
    }
  }

  function handleResult(result, now) {
    const lm = result?.landmarks?.[0];
    if (!lm) {
      if (now - lastHandAt > 700) {
        emit('hand', { detected: false });
        committed = 'none';
        candidate = 'none';
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    lastHandAt = now;
    drawSkeleton(lm);

    const wrist = lm[0];
    const middleMcp = lm[9];
    const handSize = Math.max(dist(wrist, middleMcp), 0.0001);

    // 手指伸展判定（相对比例，抗远近）
    const fingers = [8, 12, 16, 20];
    let extended = 0;
    for (let k = 0; k < 4; k++) {
      const tip = lm[fingers[k]];
      const pip = lm[fingers[k] - 2];
      if (dist(tip, wrist) > dist(pip, wrist) * 1.13) extended++;
    }
    const thumbExt = dist(lm[4], lm[17]) / handSize > 1.25;
    const pinchRatio = dist(lm[4], lm[8]) / handSize;

    let gesture = 'idle';
    if (extended === 0) gesture = 'fist';
    else if (extended === 4 && thumbExt) gesture = 'open';
    else if (extended === 4 && !thumbExt) gesture = 'four';
    else if (extended >= 2 && pinchRatio < 0.34) gesture = 'pinch';

    // 捏合（边沿触发）
    const isPinch = pinchRatio < 0.34;
    if (isPinch && !pinchDown && now > pinchCooldown) {
      pinchDown = true;
      pinchCooldown = now + 900;
      emit('pinch', { down: true });
    } else if (!isPinch && pinchDown && pinchRatio > 0.5) {
      pinchDown = false;
      emit('pinch', { down: false });
    }

    // 模式手势需要稳定若干帧
    if (gesture !== 'fist' && gesture !== 'open' && gesture !== 'four') gesture = 'none';
    if (gesture === candidate) candidateFrames++;
    else { candidate = gesture; candidateFrames = 0; }

    if (candidateFrames >= 6 && candidate !== 'none' && candidate !== committed && now > cooldown) {
      committed = candidate;
      cooldown = now + 1300;
      emit('gesture', candidate);
    }

    // 手的位置（镜像后归一化）
    const nx = 1 - middleMcp.x;
    const ny = middleMcp.y;
    emit('hand', { detected: true, x: nx, y: ny, gesture, latency });
    emit('move', { x: nx, y: ny });
  }

  function drawSkeleton(lm) {
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(255, 226, 168, 0.85)';
    ctx.shadowColor = 'rgba(255, 214, 150, 0.9)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    for (const [a, b] of CONNECTIONS) {
      ctx.moveTo(lm[a].x * w, lm[a].y * h);
      ctx.lineTo(lm[b].x * w, lm[b].y * h);
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 246, 224, 0.98)';
    for (let i = 0; i < lm.length; i++) {
      const r = i === 4 || i === 8 ? 4.2 : 2.6;
      ctx.beginPath();
      ctx.arc(lm[i].x * w, lm[i].y * h, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  return {
    init,
    startCamera,
    stopCamera,
    listCameras,
    start,
    stop,
    setEnabled(v) { enabled = v; },
    get latency() { return latency; },
    get ready() { return !!landmarker; },
  };
}
