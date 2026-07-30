// Adaptive score. Each region owns a *theme* (root, mode, tempo, timbre) and
// the same theme is played by four layers whose gains follow gameplay:
//
//   drone   always on, the region's identity
//   pulse   a bass ostinato; enters as threat rises
//   motif   the region's melody; strongest when the room is calm or a boss is present
//   percuss rhythmic layer; only in real danger
//
// Because it is generated rather than streamed, intensity changes are seamless:
// there is no loop point to wait for.

import * as A from './audio.js';
import { RNG } from '../core/rng.js';

const MODES = {
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  wholetone: [0, 2, 4, 6, 8, 10],
  pentatonic: [0, 3, 5, 7, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

export const THEMES = {
  menu: { name: 'Blank', root: 50, mode: 'aeolian', bpm: 54, drone: 'sine', lead: 'sine', colour: 0.3 },
  chalk: { name: 'Tideline', root: 50, mode: 'dorian', bpm: 62, drone: 'sine', lead: 'triangle', colour: 0.45 },
  emberloom: { name: 'Warp and Weft', root: 52, mode: 'phrygian', bpm: 104, drone: 'sawtooth', lead: 'square', colour: 0.8 },
  gnaw: { name: 'The Chewing Song', root: 45, mode: 'harmonicMinor', bpm: 86, drone: 'triangle', lead: 'sawtooth', colour: 0.6 },
  hush: { name: 'The Index Hums', root: 48, mode: 'wholetone', bpm: 50, drone: 'sine', lead: 'sine', colour: 0.25 },
  glasswake: { name: 'Unweighted', root: 55, mode: 'pentatonic', bpm: 92, drone: 'triangle', lead: 'triangle', colour: 0.5 },
  assay: { name: 'Ledgerfall', root: 41, mode: 'chromatic', bpm: 118, drone: 'sawtooth', lead: 'square', colour: 1 },
  nulls: { name: 'Nothing Sings', root: 36, mode: 'pentatonic', bpm: 40, drone: 'sine', lead: 'sine', colour: 0.1 },
};

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

let theme = THEMES.menu;
let intensity = 0;      // 0 calm .. 1 boss
let target = 0;
let nextNote = 0;
let step = 0;
let timer = null;
let rng = new RNG(7);
let layers = null;
let running = false;
let stinger = 0;

export function init() {
  if (!A.ready() || layers) return;
  const ctx = A.context();
  const mk = v => { const g = ctx.createGain(); g.gain.value = v; g.connect(A.music()); return g; };
  layers = { drone: mk(0.0), pulse: mk(0), motif: mk(0), perc: mk(0) };
  // A gentle low-pass on the whole score keeps synth harshness out of long sessions.
  running = true;
  timer = setInterval(tick, 90);
  startDrone();
}

export function setTheme(id) {
  const t = THEMES[id] || THEMES.menu;
  if (t === theme) return;
  theme = t;
  rng = new RNG(id.length * 977 + t.root);
  step = 0;
  restartDrone();
}
export function setIntensity(v) { target = Math.max(0, Math.min(1, v)); }
export const getTheme = () => theme;
export function sting() { stinger = 1; }

export function stop() {
  clearInterval(timer); timer = null; running = false;
  if (droneNodes) { for (const n of droneNodes) { try { n.stop(); } catch { } } droneNodes = null; }
  layers = null;
}

let droneNodes = null;
function startDrone() {
  if (!A.ready() || !layers) return;
  const ctx = A.context();
  droneNodes = [];
  const scale = MODES[theme.mode];
  // Root + fifth + a mode-coloured third, all slightly detuned against each other.
  const tones = [0, scale[Math.min(2, scale.length - 1)], 7];
  tones.forEach((semi, i) => {
    const o = A.osc(theme.drone, midi(theme.root - 12 + semi) * (1 + (i - 1) * 0.0015));
    const f = A.filter('lowpass', 400 + theme.colour * 900, 0.9);
    const g = A.gain(i === 0 ? 0.5 : 0.22);
    const lfo = A.osc('sine', 0.05 + i * 0.017);
    const lfoG = A.gain(6);
    lfo.connect(lfoG); lfoG.connect(o.detune);
    o.connect(f); f.connect(g); g.connect(layers.drone);
    o.start(); lfo.start();
    droneNodes.push(o, lfo);
  });
}
function restartDrone() {
  if (!droneNodes) { startDrone(); return; }
  const t = A.now();
  for (const n of droneNodes) { try { n.stop(t + 1.2); } catch { } }
  const old = layers.drone;
  old.gain.setTargetAtTime(0, t, 0.4);
  const ctx = A.context();
  const g = ctx.createGain(); g.gain.value = 0; g.connect(A.music());
  layers.drone = g;
  setTimeout(() => { droneNodes = null; startDrone(); }, 60);
}

function tick() {
  if (!A.ready() || !layers) return;
  const ctx = A.context();
  const t = ctx.currentTime;

  intensity += (target - intensity) * 0.06;
  stinger *= 0.94;
  const i = intensity;
  const s = 0.06 * stinger;
  layers.drone.gain.setTargetAtTime(0.5 + i * 0.1, t, 0.5);
  layers.pulse.gain.setTargetAtTime(Math.max(0, i - 0.15) * 0.5 + s, t, 0.4);
  layers.motif.gain.setTargetAtTime((i < 0.3 ? 0.34 : i > 0.75 ? 0.4 : 0.12) + s, t, 0.6);
  layers.perc.gain.setTargetAtTime(Math.max(0, i - 0.45) * 0.7, t, 0.35);

  const spb = 60 / theme.bpm / 2;   // eighth notes
  if (nextNote < t) nextNote = t + 0.05;
  while (nextNote < t + 0.4) {
    schedule(nextNote, step++);
    nextNote += spb;
  }
}

function schedule(t, s) {
  const scale = MODES[theme.mode];
  const bar = Math.floor(s / 8) % 4;

  // pulse: root-fifth walk, syncopated on the off-beats of odd bars
  if (s % 4 === 0 || (s % 8 === 3 && bar % 2)) {
    const semi = s % 8 === 3 ? 7 : 0;
    voice(layers.pulse, theme.drone === 'sine' ? 'triangle' : 'sawtooth',
      midi(theme.root - 12 + semi), t, 0.22, 0.3, 260);
  }

  // motif: a fixed 16-step phrase per theme, generated once from the theme seed
  if (!theme._phrase) {
    const r = new RNG(theme.root * 31 + theme.bpm);
    theme._phrase = Array.from({ length: 16 }, () =>
      r.chance(0.42) ? null : r.int(scale.length) + (r.chance(0.25) ? scale.length : 0));
  }
  const n = theme._phrase[s % 16];
  if (n != null) {
    const oct = Math.floor(n / scale.length);
    const semi = scale[n % scale.length] + oct * 12;
    voice(layers.motif, theme.lead, midi(theme.root + 12 + semi), t, 0.09, 0.55, 2200);
    if (intensity > 0.7) voice(layers.motif, theme.lead, midi(theme.root + semi), t + 0.01, 0.05, 0.4, 1400);
  }

  // percussion: noise hits on 1 and the "and" of 3, plus a hat grid
  if (s % 8 === 0 || s % 8 === 5) perc(t, 0.28, 180, 0.16);
  if (s % 2 === 0 && intensity > 0.6) perc(t, 0.07, 6000, 0.04);
}

function voice(bus, type, freq, t, peak, dur, cutoff) {
  const o = A.osc(type, freq), g = A.gain(0), f = A.filter('lowpass', cutoff, 1.1);
  o.connect(f); f.connect(g); g.connect(bus);
  A.env(g, t, peak, 0.012, dur, 0.5);
  o.start(t); o.stop(t + dur + 0.05);
}
function perc(t, peak, cutoff, dur) {
  const src = A.noise(), f = A.filter(cutoff > 1000 ? 'highpass' : 'lowpass', cutoff), g = A.gain(0);
  src.connect(f); f.connect(g); g.connect(layers.perc);
  A.env(g, t, peak, 0.002, dur);
  src.start(t); src.stop(t + dur + 0.05);
}
