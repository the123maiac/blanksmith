// Every sound effect is a tiny synth patch. They are grouped by *meaning*:
// the player must be able to tell "I took a virtue" from "I lost one" with
// their eyes shut, so those two share no timbre, register or envelope.

import * as A from './audio.js';
import * as Settings from '../core/settings.js';
import { emit } from '../core/events.js';

const CAPTIONS = {
  sour: 'a virtue sours',
  cinder: 'cinder — vent!',
  boss_tell: 'the boss winds up',
  boss_slam: 'heavy impact incoming',
  hurt: 'you are struck',
  low: 'your form is failing',
  tide: 'the vain tide rises',
  secret: 'something opens nearby',
  audit: 'an enemy copies your braid',
};

let lastAt = new Map();   // crude voice limiter per sound name

function throttled(name, ms) {
  const t = performance.now();
  if ((lastAt.get(name) || 0) + ms > t) return true;
  lastAt.set(name, t);
  return false;
}

export function play(name, opts = {}) {
  if (Settings.get('captions') && CAPTIONS[name]) emit('caption', CAPTIONS[name]);
  if (!A.ready()) return;
  const fn = PATCHES[name];
  if (!fn) return;
  if (throttled(name, opts.throttle ?? 24)) return;
  try { fn(A.now(), opts); } catch (e) { /* never let audio kill a frame */ }
}

function out(node, pan = 0) {
  const p = A.panner(pan);
  node.connect(p); p.connect(A.sfxOut());
  return p;
}

const PATCHES = {
  // --- the core verbs -------------------------------------------------------
  draw_begin(t, o) {
    const src = A.noise(), f = A.filter('bandpass', 300, 6), g = A.gain(0);
    src.connect(f); f.connect(g); out(g, o.pan || 0);
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.5);
    A.env(g, t, 0.16 * (o.vol ?? 1), 0.08, 0.55);
    src.start(t); src.stop(t + 0.6);
  },
  draw_take(t, o) {
    // Pitch encodes which virtue arrived: a ten-note scale, one per virtue.
    const base = 330 * Math.pow(2, ((o.step ?? 0) % 10) / 10);
    for (let i = 0; i < 2; i++) {
      const osc = A.osc(i ? 'sine' : 'triangle', base * (i ? 2.01 : 1));
      const g = A.gain(0);
      osc.connect(g); out(g, o.pan || 0);
      A.env(g, t, (i ? 0.06 : 0.13) * (o.vol ?? 1), 0.006, 0.26);
      osc.frequency.exponentialRampToValueAtTime(base * (i ? 2.4 : 1.18), t + 0.2);
      osc.start(t); osc.stop(t + 0.3);
    }
  },
  draw_deny(t, o) {
    const osc = A.osc('square', 92), g = A.gain(0), f = A.filter('lowpass', 500);
    osc.connect(f); f.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.09, 0.004, 0.13);
    osc.start(t); osc.stop(t + 0.15);
  },
  set(t, o) {
    const osc = A.osc('sine', 240), g = A.gain(0);
    osc.frequency.exponentialRampToValueAtTime(72, t + 0.3);
    osc.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.2, 0.005, 0.34);
    osc.start(t); osc.stop(t + 0.36);
  },
  swap(t) {
    const osc = A.osc('triangle', 520), g = A.gain(0);
    osc.frequency.setValueAtTime(390, t + 0.05);
    osc.connect(g); out(g, 0);
    A.env(g, t, 0.07, 0.003, 0.1);
    osc.start(t); osc.stop(t + 0.12);
  },
  vent(t, o) {
    const src = A.noise(), f = A.filter('highpass', 200), g = A.gain(0);
    src.connect(f); f.connect(g); out(g, o.pan || 0);
    f.frequency.exponentialRampToValueAtTime(4000, t + 0.25);
    A.env(g, t, 0.28 * (o.vol ?? 1), 0.005, 0.4);
    src.start(t); src.stop(t + 0.45);
    const sub = A.osc('sine', 140), sg = A.gain(0);
    sub.frequency.exponentialRampToValueAtTime(44, t + 0.28);
    sub.connect(sg); out(sg, 0);
    A.env(sg, t, 0.3, 0.004, 0.32);
    sub.start(t); sub.stop(t + 0.34);
  },
  dodge(t) {
    const src = A.noise(), f = A.filter('bandpass', 900, 3), g = A.gain(0);
    src.connect(f); f.connect(g); out(g, 0);
    f.frequency.exponentialRampToValueAtTime(240, t + 0.18);
    A.env(g, t, 0.1, 0.004, 0.2);
    src.start(t); src.stop(t + 0.22);
  },
  sour(t) {
    for (const d of [1, 1.06]) {
      const osc = A.osc('sawtooth', 196 * d), g = A.gain(0), f = A.filter('lowpass', 900);
      osc.connect(f); f.connect(g); out(g, 0);
      osc.frequency.exponentialRampToValueAtTime(140 * d, t + 0.7);
      A.env(g, t, 0.09, 0.02, 0.8);
      osc.start(t); osc.stop(t + 0.85);
    }
  },
  cinder(t) {
    const src = A.noise(), f = A.filter('bandpass', 1600, 8), g = A.gain(0);
    src.connect(f); f.connect(g); out(g, 0);
    A.env(g, t, 0.16, 0.01, 0.5);
    src.start(t); src.stop(t + 0.55);
  },

  // --- braid voices, one per Form -------------------------------------------
  braid(t, o) {
    const kind = o.form || 'flare';
    (BRAID[kind] || BRAID.flare)(t, o);
  },

  // --- impacts --------------------------------------------------------------
  hit(t, o) {
    const src = A.noise(), f = A.filter('bandpass', 1200 + (o.pitch || 0) * 400, 2), g = A.gain(0);
    src.connect(f); f.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.12, 0.002, 0.09);
    src.start(t); src.stop(t + 0.1);
  },
  crit(t, o) {
    const osc = A.osc('square', 1400), g = A.gain(0);
    osc.frequency.exponentialRampToValueAtTime(600, t + 0.1);
    osc.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.1, 0.002, 0.14);
    osc.start(t); osc.stop(t + 0.16);
  },
  edie(t, o) {
    const src = A.noise(), f = A.filter('lowpass', 2600), g = A.gain(0);
    src.connect(f); f.connect(g); out(g, o.pan || 0);
    f.frequency.exponentialRampToValueAtTime(200, t + 0.3);
    A.env(g, t, 0.2, 0.003, 0.34);
    src.start(t); src.stop(t + 0.38);
  },
  hurt(t) {
    const osc = A.osc('sawtooth', 180), g = A.gain(0), f = A.filter('lowpass', 700);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.35);
    osc.connect(f); f.connect(g); out(g, 0);
    A.env(g, t, 0.3, 0.003, 0.4);
    osc.start(t); osc.stop(t + 0.45);
  },
  low(t) {
    const osc = A.osc('sine', 58), g = A.gain(0);
    osc.connect(g); out(g, 0);
    A.env(g, t, 0.34, 0.02, 0.5);
    osc.start(t); osc.stop(t + 0.55);
  },
  shatter(t, o) {
    for (let i = 0; i < 5; i++) {
      const osc = A.osc('triangle', 900 + Math.random() * 2400), g = A.gain(0);
      osc.connect(g); out(g, o.pan || 0);
      A.env(g, t + i * 0.02, 0.05, 0.002, 0.18);
      osc.start(t + i * 0.02); osc.stop(t + i * 0.02 + 0.2);
    }
  },
  drain(t, o) {
    const osc = A.osc('sine', 700), g = A.gain(0);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.4);
    osc.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.12, 0.01, 0.45);
    osc.start(t); osc.stop(t + 0.5);
  },

  // --- world / ui -----------------------------------------------------------
  boss_tell(t) {
    for (const [i, f] of [220, 330].entries()) {
      const osc = A.osc('triangle', f), g = A.gain(0);
      osc.connect(g); out(g, 0);
      A.env(g, t + i * 0.14, 0.18, 0.02, 0.3);
      osc.start(t + i * 0.14); osc.stop(t + i * 0.14 + 0.34);
    }
  },
  boss_slam(t) {
    const osc = A.osc('sine', 110), g = A.gain(0);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.5);
    osc.connect(g); out(g, 0);
    A.env(g, t, 0.45, 0.004, 0.6);
    osc.start(t); osc.stop(t + 0.65);
    const src = A.noise(), f = A.filter('lowpass', 900), ng = A.gain(0);
    src.connect(f); f.connect(ng); out(ng, 0);
    A.env(ng, t, 0.2, 0.003, 0.35);
    src.start(t); src.stop(t + 0.4);
  },
  tide(t) {
    const src = A.noise(), f = A.filter('lowpass', 400, 1), g = A.gain(0);
    src.connect(f); f.connect(g); out(g, 0);
    f.frequency.exponentialRampToValueAtTime(1600, t + 1.4);
    A.env(g, t, 0.18, 0.9, 2.2);
    src.start(t); src.stop(t + 2.4);
  },
  door(t) {
    const osc = A.osc('sine', 90), g = A.gain(0);
    osc.frequency.exponentialRampToValueAtTime(260, t + 0.5);
    osc.connect(g); out(g, 0);
    A.env(g, t, 0.16, 0.05, 0.6);
    osc.start(t); osc.stop(t + 0.65);
  },
  secret(t) {
    [523, 659, 880, 1174].forEach((f, i) => {
      const osc = A.osc('sine', f), g = A.gain(0);
      osc.connect(g); out(g, 0);
      A.env(g, t + i * 0.09, 0.09, 0.01, 0.5);
      osc.start(t + i * 0.09); osc.stop(t + i * 0.09 + 0.55);
    });
  },
  unlock(t) {
    [392, 523, 784].forEach((f, i) => {
      const osc = A.osc('triangle', f), g = A.gain(0);
      osc.connect(g); out(g, 0);
      A.env(g, t + i * 0.11, 0.12, 0.01, 0.6);
      osc.start(t + i * 0.11); osc.stop(t + i * 0.11 + 0.7);
    });
  },
  audit(t) {
    const osc = A.osc('square', 660), g = A.gain(0), f = A.filter('bandpass', 900, 9);
    osc.connect(f); f.connect(g); out(g, 0);
    osc.frequency.setValueAtTime(880, t + 0.07);
    osc.frequency.setValueAtTime(660, t + 0.14);
    A.env(g, t, 0.1, 0.004, 0.26);
    osc.start(t); osc.stop(t + 0.3);
  },
  ui_move(t) {
    const osc = A.osc('sine', 640), g = A.gain(0);
    osc.connect(g); out(g, 0);
    A.env(g, t, 0.05, 0.002, 0.06);
    osc.start(t); osc.stop(t + 0.08);
  },
  ui_pick(t) {
    const osc = A.osc('triangle', 420), g = A.gain(0);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.09);
    osc.connect(g); out(g, 0);
    A.env(g, t, 0.09, 0.003, 0.16);
    osc.start(t); osc.stop(t + 0.2);
  },
};

// Ten Forms, ten distinct attack voices. Players learn these before they learn
// the icons — the sound tells you what you just fired.
const BRAID = {
  flare(t, o) {
    const src = A.noise(), f = A.filter('bandpass', 700, 1.4), g = A.gain(0);
    src.connect(f); f.connect(g); out(g, o.pan || 0);
    f.frequency.exponentialRampToValueAtTime(2600, t + 0.22);
    A.env(g, t, 0.2, 0.004, 0.34);
    src.start(t); src.stop(t + 0.4);
  },
  slam(t, o) {
    const osc = A.osc('sine', 160), g = A.gain(0);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.32);
    osc.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.3, 0.004, 0.42);
    osc.start(t); osc.stop(t + 0.5);
  },
  lance(t, o) {
    const osc = A.osc('sawtooth', 1500), g = A.gain(0), f = A.filter('highpass', 700);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.14);
    osc.connect(f); f.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.13, 0.002, 0.2);
    osc.start(t); osc.stop(t + 0.24);
  },
  veil(t, o) {
    for (const d of [1, 1.5]) {
      const osc = A.osc('sine', 150 * d), g = A.gain(0);
      osc.connect(g); out(g, 0);
      A.env(g, t, 0.09, 0.14, 0.9);
      osc.start(t); osc.stop(t + 1);
    }
  },
  ray(t, o) {
    const osc = A.osc('square', 300), g = A.gain(0), f = A.filter('bandpass', 1500, 12);
    osc.connect(f); f.connect(g); out(g, o.pan || 0);
    f.frequency.exponentialRampToValueAtTime(3200, t + 0.3);
    A.env(g, t, 0.11, 0.02, 0.36);
    osc.start(t); osc.stop(t + 0.42);
  },
  ricochet(t, o) {
    const osc = A.osc('triangle', 880), g = A.gain(0);
    osc.frequency.setValueAtTime(1180, t + 0.06);
    osc.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.12, 0.002, 0.18);
    osc.start(t); osc.stop(t + 0.22);
  },
  bloom(t, o) {
    const src = A.noise(), f = A.filter('lowpass', 700), g = A.gain(0);
    src.connect(f); f.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.12, 0.14, 0.9);
    src.start(t); src.stop(t + 1);
  },
  dashcut(t, o) {
    const src = A.noise(), f = A.filter('highpass', 1400), g = A.gain(0);
    src.connect(f); f.connect(g); out(g, 0);
    A.env(g, t, 0.16, 0.003, 0.22);
    src.start(t); src.stop(t + 0.26);
    const osc = A.osc('sawtooth', 700), og = A.gain(0);
    osc.frequency.exponentialRampToValueAtTime(1900, t + 0.16);
    osc.connect(og); out(og, 0);
    A.env(og, t, 0.07, 0.003, 0.2);
    osc.start(t); osc.stop(t + 0.24);
  },
  snare(t, o) {
    const osc = A.osc('sawtooth', 120), g = A.gain(0), f = A.filter('lowpass', 800, 6);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.28);
    osc.connect(f); f.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.13, 0.01, 0.34);
    osc.start(t); osc.stop(t + 0.4);
  },
  rift(t, o) {
    const osc = A.osc('sine', 420), g = A.gain(0);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.55);
    osc.connect(g); out(g, o.pan || 0);
    A.env(g, t, 0.2, 0.03, 0.7);
    osc.start(t); osc.stop(t + 0.8);
  },
};
