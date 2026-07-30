// CUTSCENES
//
// In-engine, in-world, GTA-style: the camera comes off the player's head, runs
// a rail through the room you are actually standing in, and the Vain talks over
// it. Nothing is pre-rendered — a cutscene is a list of shots and a list of
// lines, played against the same renderer that draws the game.
//
// Three rules, all of them about respect for the player's time:
//   1. Everything is skippable, always, with any key.
//   2. Story scenes play once per profile and are replayable from the Codex.
//   3. The simulation is frozen while one runs, so nothing kills you during a
//      speech you did not ask for.
//
// Shots are authored in ROOM-RELATIVE world units (1 = one tile), with the
// convention that (0,0) is the room's north-west corner, so a script works in
// any procedurally generated room. `focus` shots instead orbit a live entity.

import { G } from './state.js';
import * as Cam from '../render/camera.js';
import { RW, RH, TS } from '../world/gen.js';
import { REGIONS } from '../world/regions.js';
import * as Music from '../audio/music.js';
import * as Sfx from '../audio/sfx.js';
import { profile, markDirty } from '../core/save.js';
import { emit } from '../core/events.js';
import { clamp, smoothstep } from '../core/math.js';

const CX = RW / 2, CZ = RH / 2;   // room centre, in tiles

// ---------------------------------------------------------------------------
// Scripts
//
// shot: { t, from:[x,y,z], to:[x,y,z], look:[x,y,z], lookTo:[x,y,z], fov, ease }
//   from/to  — camera start and end, room-relative tiles
//   look     — what it points at (lookTo to pan)
//   focus    — 'player' | 'boss' : resolve the look target from live entities
// line: { at, who, text }  — `at` is seconds from the start of the scene
// ---------------------------------------------------------------------------

export const SCENES = {
  // The opening. Establishes the Tithe, the Vain and what a Blank is.
  opening: {
    title: 'The Tithe',
    once: true,
    theme: 'menu',
    shots: [
      // wide, high, cold — the world as an inventory
      { t: 6.6, from: [CX - 14, 9, CZ + 16], to: [CX - 6, 5.5, CZ + 11], look: [CX, 0.6, CZ], fov: 48 },
      // down to eye level, in among it
      { t: 6.6, from: [CX + 9, 1.4, CZ + 7], to: [CX + 2.5, 1.1, CZ + 3], look: [CX - 3, 0.9, CZ - 2], fov: 58 },
      // close on the Blank itself while the verbs are explained
      { t: 8.4, from: [CX - 2.4, 0.75, CZ + 2.6], to: [CX - 1.4, 0.6, CZ + 1.6], look: [CX, 0.5, CZ], fov: 62, focusPlayer: true },
      // a slow drift past the props you will be robbing
      { t: 5.0, from: [CX + 5, 0.9, CZ - 4], to: [CX + 1, 0.9, CZ - 1], look: [CX - 4, 0.8, CZ + 2], fov: 64 },
      // crane out and away: go down
      { t: 5.4, from: [CX, 2.2, CZ - 1], to: [CX, 12, CZ - 1], look: [CX, 0, CZ], lookTo: [CX, 0, CZ + 3], fov: 52 },
    ],
    lines: [
      { at: 0.4, who: 'THE LEDGER', text: 'Properties are things. The heat of a fire. The weight of a floor. The sharpness of a blade.' },
      { at: 3.4, who: 'THE LEDGER', text: 'A thing that can be moved can be owed. So we assessed the world and took what it was worth.' },
      { at: 7.0, who: 'THE LEDGER', text: 'What is left of a thing once every virtue is gone is its shape. We call that the Vain.' },
      { at: 10.2, who: '', text: 'You are a Blank — the hole left where a debt was paid in full. You own nothing at all.' },
      { at: 13.4, who: '', text: 'So this is the whole game: put the crosshair on anything, hold fire, and take its virtue out.' },
      { at: 16.6, who: '', text: 'You hold two. The left one is the SHAPE of your attack. The right one is what it DOES.' },
      { at: 19.4, who: '', text: 'Ten virtues, two slots — a hundred different weapons, and no gun to find.' },
      { at: 21.8, who: '', text: 'They rot in your hands. Spend them fast. A nearly-rotten one hits hardest, then burns you.' },
      { at: 24.6, who: '', text: 'And whatever you take, the room does not get back. Drain a wall and it falls down.' },
      { at: 27.2, who: '', text: 'Go down. Six places, each trying to kill you differently. Take everything on the way.' },
    ],
  },

  // Region arrivals — an establishing crane, a chapter card, two lines.
  chalk: {
    title: 'The Chalk Shallows', card: 'a tideflat of bones that were never alive',
    shots: [
      { t: 4.2, from: [CX - 11, 7, CZ + 12], to: [CX - 4, 3.2, CZ + 7], look: [CX, 0.4, CZ], fov: 50 },
      { t: 5.0, from: [CX + 5, 1.0, CZ + 5], to: [CX + 1, 0.9, CZ + 3], look: [CX - 6, 0.8, CZ - 4], fov: 62 },
    ],
    lines: [
      { at: 0.6, who: 'THE LEDGER', text: 'Item: one harbour. Everything wet about it, itemised in the third year.' },
      { at: 3.4, who: 'THE LEDGER', text: 'The tide still comes in. There is nothing in it any more.' },
      { at: 5.6, who: '', text: 'WATCH THE TIDE METER. Under the water your virtues rot four times faster.' },
    ],
  },
  emberloom: {
    title: 'Emberloom', card: 'a mill that has been weaving the same hour for nine hundred years',
    shots: [
      { t: 4.0, from: [CX + 12, 6.5, CZ - 10], to: [CX + 5, 3, CZ - 5], look: [CX, 0.5, CZ], fov: 50 },
      { t: 4.6, from: [CX - 4, 1.1, CZ + 4], to: [CX - 1, 1.0, CZ + 1], look: [CX + 6, 1.2, CZ - 4], fov: 64 },
    ],
    lines: [
      { at: 0.6, who: 'THE LEDGER', text: 'The looms weave heat into cloth. The cloth is sent down.' },
      { at: 3.2, who: 'THE LEDGER', text: 'Nobody has confirmed that it arrives. The shift continues regardless.' },
      { at: 5.4, who: '', text: 'YOU WILL OVERHEAT. The only way to cool down is to drain Ember out of the mill.' },
    ],
  },
  gnaw: {
    title: 'The Gnaw', card: 'the part of the world that is still digesting the rest of it',
    shots: [
      { t: 4.0, from: [CX, 9, CZ + 13], to: [CX, 3.4, CZ + 6], look: [CX, 0.3, CZ - 2], fov: 52 },
      { t: 5.0, from: [CX - 6, 0.8, CZ - 2], to: [CX - 2, 0.85, CZ - 1], look: [CX + 7, 1.4, CZ + 3], fov: 66 },
    ],
    lines: [
      { at: 0.6, who: 'THE LEDGER', text: 'Everything the Tithe discarded came down here. It is still coming down.' },
      { at: 3.6, who: 'THE LEDGER', text: 'It is not hungry. Hunger was taken from here early. It simply has the shape.' },
      { at: 5.6, who: '', text: 'THE FLOOR ROTS AND SPREADS while you fight on it. Kill the planters early.' },
    ],
  },
  hush: {
    title: 'The Hush Vault', card: 'where the Tithe wrote down what it took, so it could not be argued with',
    shots: [
      { t: 4.2, from: [CX - 9, 5.5, CZ - 11], to: [CX - 3, 2.6, CZ - 5], look: [CX, 0.9, CZ], fov: 48 },
      { t: 4.6, from: [CX + 3, 1.0, CZ + 3], to: [CX + 0.5, 1.0, CZ + 1], look: [CX - 5, 1.4, CZ - 5], fov: 60 },
    ],
    lines: [
      { at: 0.6, who: 'THE LEDGER', text: 'Every virtue ever taken has a line in this room.' },
      { at: 3.4, who: 'THE LEDGER', text: 'Yours is near the end, and it is very short. Please be quiet.' },
      { at: 5.4, who: '', text: 'EVERYTHING HERE IS ASLEEP. Braiding is loud. Wake the room and it all comes at once.' },
    ],
  },
  glasswake: {
    title: 'The Glasswake', card: 'the sky the Tithe forgot to take the weight out of gently',
    shots: [
      { t: 4.2, from: [CX + 10, 8, CZ + 11], to: [CX + 3, 3.4, CZ + 5], look: [CX, 0.4, CZ], fov: 52 },
      { t: 4.6, from: [CX - 2, 1.0, CZ - 3], to: [CX - 2, 1.6, CZ - 3], look: [CX + 5, 0.2, CZ + 6], fov: 64 },
    ],
    lines: [
      { at: 0.6, who: 'THE LEDGER', text: 'When the upper districts were drained of their Heft, they did not fall.' },
      { at: 3.6, who: 'THE LEDGER', text: 'That was the problem. They are still up here, and so are you.' },
      { at: 5.6, who: '', text: 'THE FLOOR HAS NO WEIGHT — you slide. Put Heft into it to anchor a patch and stand still.' },
    ],
  },
  assay: {
    title: 'The Assay', card: 'what a thing is worth, and then less',
    shots: [
      { t: 4.6, from: [CX, 1.0, CZ + 12], to: [CX, 1.1, CZ + 6], look: [CX, 3.4, CZ], fov: 56 },
      { t: 6.6, from: [CX - 7, 4.5, CZ + 4], to: [CX - 2, 5.5, CZ + 2], look: [CX, 2.5, CZ], fov: 46 },
    ],
    lines: [
      { at: 0.6, who: 'THE ASSAY', text: 'You have been assessed on the way down. I have the figures.' },
      { at: 3.4, who: 'THE ASSAY', text: 'A person-shaped absence, carrying property that is not theirs.' },
      { at: 6.2, who: 'THE ASSAY', text: 'I have one question, and I have asked it of everything.' },
      { at: 7.6, who: 'THE ASSAY', text: 'What are you without that?' },
      { at: 9.4, who: '', text: 'EVERY PHASE IT DELETES A VIRTUE — the one in your hand first. Do not have a favourite.' },
    ],
  },
  nulls: {
    title: "Nulls' Row", card: 'a street of houses with every virtue taken, including the ones holding them up',
    shots: [
      { t: 9.0, from: [CX - 8, 1.0, CZ + 9], to: [CX - 2, 1.0, CZ + 3], look: [CX + 2, 1.0, CZ - 6], fov: 60 },
    ],
    lines: [
      { at: 0.5, who: '', text: 'Nobody drew anything here. There is nothing to draw.' },
      { at: 2.8, who: '', text: 'This street signed first. Everyone on it agreed.' },
      { at: 5.0, who: '', text: 'You are from here. That was the part nobody wrote down.' },
      { at: 7.2, who: '', text: 'NOTHING HERE CAN BE DRAWN. You fight with exactly what you carried in.' },
    ],
  },

  // Boss introductions — a slow push onto the thing that is about to fight you.
  boss_wader: {
    shots: [{ t: 5.4, from: [CX, 0.9, CZ + 9], to: [CX, 1.4, CZ + 6], look: [CX, 1.5, CZ], lookTo: [CX, 4.5, CZ], fov: 58, focusBoss: true }],
    lines: [{ at: 0.5, who: 'THE LONG WADER', text: 'It has been waiting for a tide that was carried away in crates.' },
    { at: 2.4, who: '', text: 'You cannot reach the body. Take the HEFT out of its legs — that counts as killing them.' }],
  },
  boss_warpweft: {
    shots: [{ t: 5.4, from: [CX - 8, 2.6, CZ + 7], to: [CX - 3, 1.6, CZ + 4], look: [CX, 1.2, CZ], fov: 56, focusBoss: true }],
    lines: [{ at: 0.5, who: 'WARP & WEFT', text: 'Two shuttles and the line between them. Damage runs along the thread.' },
    { at: 2.4, who: '', text: 'They shrug off 60% until you CUT THE THREAD — Lance, Ray or Dashcut, straight through it.' }],
  },
  boss_gnawmother: {
    shots: [{ t: 5.4, from: [CX, 1.0, CZ + 10], to: [CX, 1.2, CZ + 6], look: [CX, 1.6, CZ], fov: 58, focusBoss: true }],
    lines: [{ at: 0.5, who: 'THE GNAWMOTHER', text: 'She does not chase. She removes the places you could have stood.' },
    { at: 2.4, who: '', text: 'She eats the floor into pits. The arena shrinks. Do not get cornered.' }],
  },
  boss_index: {
    shots: [{ t: 5.4, from: [CX + 7, 2.4, CZ + 6], to: [CX + 2, 1.8, CZ + 4], look: [CX, 1.4, CZ], fov: 54, focusBoss: true }],
    lines: [{ at: 0.5, who: 'THE INDEX', text: 'It writes down every braid it survives. It does not survive one twice.' },
    { at: 2.4, who: '', text: 'Repeats do almost nothing. KEEP CHANGING BRAIDS and every new one hits for 160%.' }],
  },
  boss_sirocco: {
    shots: [{ t: 5.4, from: [CX - 9, 3.4, CZ + 8], to: [CX - 3, 2.4, CZ + 5], look: [CX, 1.8, CZ], fov: 56, focusBoss: true }],
    lines: [{ at: 0.5, who: 'SIROCCO', text: 'It is not angry. It simply has no reason to stay where it is put.' },
    { at: 2.4, who: '', text: 'It re-aims the wind every few seconds. Set HEFT into the floor to anchor yourself.' }],
  },
  boss_assay: {
    shots: [{ t: 5.4, from: [CX, 0.9, CZ + 11], to: [CX, 2.2, CZ + 7], look: [CX, 1.5, CZ], lookTo: [CX, 4, CZ], fov: 54, focusBoss: true }],
    lines: [{ at: 0.5, who: 'THE ASSAY', text: 'Every time you hurt me I will decide a virtue was never worth anything.' },
    { at: 2.6, who: 'THE ASSAY', text: 'Starting with the one in your hand.' }],
  },
  boss_firstblank: {
    shots: [{ t: 5.4, from: [CX + 6, 1.2, CZ + 6], to: [CX + 2, 1.0, CZ + 3], look: [CX, 0.9, CZ], fov: 58, focusBoss: true }],
    lines: [{ at: 0.5, who: 'THE FIRST BLANK', text: 'The first person to be paid for what they were. Still owed.' },
    { at: 2.6, who: 'THE FIRST BLANK', text: 'It fights the way you fight. You are the same document, later.' }],
  },
};

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------
let cur = null;

export const active = () => !!cur;
export const current = () => cur;

/** Has this profile already watched a `once` scene? */
export const seen = id => !!profile().cutscenes?.[id];
function markSeen(id) {
  const p = profile();
  p.cutscenes = p.cutscenes || {};
  p.cutscenes[id] = true;
  markDirty();
}

/**
 * Start a scene. Returns false (and does nothing) if it is a once-only scene
 * that has already played, so callers can fire freely.
 */
export function play(id, opts = {}) {
  const scene = SCENES[id];
  if (!scene || cur) return false;
  if (scene.once && seen(id) && !opts.force) return false;
  if (!G.room) return false;

  cur = {
    id, scene, shot: 0, st: 0, total: 0,
    dur: scene.shots.reduce((a, s) => a + s.t, 0),
    onDone: opts.onDone || null,
    fade: 0,
  };
  Cam.beginCine();
  applyShot(0);
  markSeen(id);
  Music.setIntensity(scene.theme === 'menu' ? 0.1 : 0.25);
  Music.sting();
  emit('cutscene:started', { id });
  return true;
}

export function skip() {
  if (!cur) return;
  finish();
}

function finish() {
  const done = cur?.onDone;
  cur = null;
  Cam.endCine();
  emit('cutscene:ended', {});
  if (done) done();
}

function applyShot(i) {
  const s = cur.scene.shots[i];
  if (!s) return;
  place(s, 0);
}

/** Resolve a room-relative authored point into world units. */
function place(s, k) {
  const e = lerp3(s.from, s.to, k);
  let look = s.lookTo ? lerp3(s.look, s.lookTo, k) : s.look;

  // Boss shots aim at the live entity instead of an authored point, because the
  // boss is wherever the generator and its own AI put it.
  if (s.focusBoss && G.boss && !G.boss.dead) {
    look = [G.boss.x / TS, (G.boss.r / TS) * 1.2 + 0.6, G.boss.y / TS];
  }
  if (s.focusPlayer && G.player) {
    look = [G.player.x / TS, 0.55, G.player.y / TS];
  }
  Cam.setCine(e[0], e[1], e[2], look[0], look[1], look[2], s.fov);
}
const lerp3 = (a, b, k) => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

export function update(dt) {
  if (!cur) return;
  cur.st += dt;
  cur.total += dt;
  const s = cur.scene.shots[cur.shot];
  if (!s) { finish(); return; }

  // ease each shot so the camera settles rather than stopping dead
  const k = clamp(cur.st / s.t, 0, 1);
  place(s, smoothstep(k * 0.9 + 0.05));

  if (cur.st >= s.t) {
    cur.shot++;
    cur.st = 0;
    if (cur.shot >= cur.scene.shots.length) { finish(); return; }
    applyShot(cur.shot);
    Sfx.play('ui_move', { throttle: 0 });
  }
}

/** The line that should be on screen right now, if any. */
export function currentLine() {
  if (!cur) return null;
  const lines = cur.scene.lines || [];
  let best = null;
  for (const l of lines) {
    if (cur.total >= l.at && cur.total < l.at + (l.hold || 3.2)) best = l;
  }
  return best;
}

export const progress = () => (cur ? clamp(cur.total / cur.dur, 0, 1) : 0);
export const sceneTitle = () => (cur ? cur.scene.title : null);
export const sceneCard = () => (cur ? cur.scene.card : null);
export const elapsed = () => (cur ? cur.total : 0);

/** Every scene the player has unlocked, for the Codex replay list. */
export function unlocked() {
  const p = profile();
  return Object.keys(SCENES).filter(id => p.cutscenes?.[id]);
}
