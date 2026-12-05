/**
 * audio.js — 轻铃音（WebAudio 合成，无外部资源）
 */
import { state } from './core.js';

export function createAudio() {
  let ctx = null;
  let master = null;

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function ping(freq, when, dur, gain) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g).connect(master);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  /** kind: 0 聚拢 1 散开 2 放照片 */
  function bell(kind = 0) {
    if (!state.settings.bell) return;
    unlock();
    if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    const base = kind === 2 ? 1046.5 : kind === 1 ? 880 : 1174.7;
    ping(base, t, 1.6, 0.5);
    ping(base * 1.5, t + 0.01, 1.2, 0.26);
    ping(base * 2.0, t + 0.02, 0.9, 0.12);
    ping(base * 2.98, t + 0.03, 0.6, 0.05);
  }

  return { unlock, bell };
}
