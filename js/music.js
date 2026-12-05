/**
 * music.js — 背景音乐（循环播放 + 淡入）
 * 音频版权归权利人所有，这里只做播放器；文件由使用者自行放入 music/ 或从本机选择。
 */
import { state } from './core.js';

const CANDIDATES = [
  './music/lonely-christmas.mp3',
  './music/lonely_christmas.mp3',
  './music/bgm.mp3',
];

export function createMusic() {
  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'auto';
  audio.playsInline = true;
  audio.crossOrigin = 'anonymous';
  audio.volume = (state.settings.musicVolume ?? 45) / 100;

  let idx = -1;
  let hasSource = false;
  let unlocked = false;
  let fadeTimer = 0;

  const fadeTo = (target, ms = 1400) => {
    cancelAnimationFrame(fadeTimer);
    const from = audio.volume;
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      audio.volume = Math.min(1, Math.max(0, from + (target - from) * k));
      if (k < 1) fadeTimer = requestAnimationFrame(step);
    };
    step();
  };

  const nextCandidate = () => {
    idx += 1;
    if (idx >= CANDIDATES.length) return false;
    audio.src = CANDIDATES[idx];
    hasSource = true;
    return true;
  };

  audio.addEventListener('error', () => {
    // 候选文件不存在就换下一个，全部失败则静默（改用「选择音乐文件」）
    if (!nextCandidate()) {
      hasSource = false;
      audio.removeAttribute('src');
    } else {
      audio.load();
    }
  });

  const play = () => {
    if (!state.settings.music || !hasSource) return;
    if (!unlocked) return; // 等第一次用户交互
    const p = audio.play();
    if (p && p.then) {
      p.then(() => fadeTo((state.settings.musicVolume ?? 45) / 100)).catch(() => {});
    }
  };

  const pause = () => {
    cancelAnimationFrame(fadeTimer);
    audio.pause();
  };

  const api = {
    unlock() {
      unlocked = true;
      play();
    },
    play,
    pause,
    setEnabled(on) {
      if (on) play(); else pause();
    },
    setVolume(v) {
      audio.volume = Math.min(1, Math.max(0, v / 100));
      if (state.settings.music && audio.paused && unlocked) play();
    },
    useFile(file) {
      if (!file) return;
      audio.src = URL.createObjectURL(file);
      hasSource = true;
      state.settings.music = true;
      unlocked = true;
      const p = audio.play();
      if (p && p.then) p.then(() => fadeTo((state.settings.musicVolume ?? 45) / 100)).catch(() => {});
      return file.name;
    },
    get available() { return hasSource; },
    get paused() { return audio.paused; },
    get element() { return audio; },
  };

  // 预先探测 music/ 目录里的候选文件
  if (nextCandidate()) audio.load();

  return api;
}
