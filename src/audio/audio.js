// WebAudio plumbing. Everything the game makes noise with is synthesised at
// runtime — no audio files ship with the build, so the whole soundtrack costs
// zero bytes and can react to gameplay sample-accurately.

import * as Settings from '../core/settings.js';

let ctx = null;
let master = null, musicBus = null, sfxBus = null, compressor = null;
let noiseBuf = null;
let started = false;

export function ready() { return !!ctx && ctx.state === 'running'; }
export const context = () => ctx;
export const music = () => musicBus;
export const sfxOut = () => sfxBus;
export const now = () => (ctx ? ctx.currentTime : 0);

/** Must be called from a user gesture. Safe to call repeatedly. */
export function start() {
  if (started) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  started = true;

  compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 22;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;

  master = ctx.createGain();
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  musicBus.connect(master); sfxBus.connect(master);
  master.connect(compressor); compressor.connect(ctx.destination);

  // 2 s of pink-ish noise, reused by every breath, sweep and impact.
  const len = ctx.sampleRate * 2;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.0990460;
    b1 = 0.96300 * b1 + w * 0.2965164;
    b2 = 0.57000 * b2 + w * 1.0526913;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
  }
  applyVolumes();
  addEventListener('visibilitychange', onFocus);
  addEventListener('blur', onFocus);
  addEventListener('focus', onFocus);
}

function onFocus() {
  if (!ctx) return;
  const muted = Settings.get('muteBlur') && (document.hidden || !document.hasFocus());
  master.gain.setTargetAtTime(muted ? 0 : Settings.get('volMaster'), ctx.currentTime, 0.05);
}

export function applyVolumes() {
  if (!ctx) return;
  master.gain.value = Settings.get('volMaster');
  musicBus.gain.value = Settings.get('volMusic');
  sfxBus.gain.value = Settings.get('volSfx');
}

export function noise() {
  if (!ctx) return null;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  return src;
}

/** Envelope helper: attack to `peak`, decay to zero by `dur`. */
export function env(gain, t0, peak, attack, dur, sustain = 0) {
  const g = gain.gain;
  g.cancelScheduledValues(t0);
  g.setValueAtTime(0.0001, t0);
  g.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + attack);
  if (sustain > 0) {
    g.exponentialRampToValueAtTime(Math.max(peak * sustain, 0.0002), t0 + attack + (dur - attack) * 0.35);
  }
  g.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

export function gain(v = 1) { const g = ctx.createGain(); g.gain.value = v; return g; }
export function osc(type, freq) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; return o; }
export function filter(type, freq, q = 1) {
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  return f;
}
/** Cheap stereo placement from a -1..1 pan value. */
export function panner(p = 0) {
  if (!ctx.createStereoPanner) return gain(1);
  const n = ctx.createStereoPanner();
  n.pan.value = Math.max(-1, Math.min(1, p));
  return n;
}
