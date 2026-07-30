// BRAIDS
//
// Slot I supplies the Form, slot II the Payload. Ten by ten gives a hundred
// ordered braids, all of them legal and all of them systemically resolved.
// On top of that sits a hand-written layer: braids that are famous enough to
// have names, and the ten Pure braids (same virtue twice) which are the
// specialist's reward.
//
// This is the whole "deep mastery from simple controls" claim in one file: the
// player only ever presses one button, but which two grains happen to be in
// their slots when they press it is a hundred-way decision.

import { VIRTUES, grainPower } from './virtues.js';

/** Named braids. Anything not listed still works — it just has a plain name. */
export const NAMED = {
  'ember:heft': { name: 'Cinderfall', note: 'The ring detonates twice — once out, once back in.', mods: { echo: true } },
  'ember:edge': { name: 'Shear-Flame', note: 'Flame drawn to an edge. Cuts before it burns.', mods: { dmg: 1.2 } },
  'ember:voidv': { name: 'Hungry Light', note: 'A ring that takes as it burns.', mods: { radius: 1.25 } },
  'ember:ember': { name: 'Pyre', note: 'PURE — a slow, enormous ring that keeps burning where it passed.', mods: { pure: true, radius: 1.5, lingering: true } },

  'heft:ember': { name: 'Slagfall', note: 'A burning weight. The crater stays hot.', mods: { lingering: true } },
  'heft:bind': { name: 'Gravemark', note: 'Everything caught is pinned under the landing.', mods: { radius: 1.2 } },
  'heft:heft': { name: 'Verdict', note: 'PURE — one enormous mass. Nothing standing where it lands.', mods: { pure: true, dmg: 1.7, radius: 1.4 } },
  'heft:spring': { name: 'Skipstone', note: 'The mass bounces onward, lighter each time.', mods: { echo: true } },

  'edge:swift': { name: 'Hairsbreadth', note: 'The lance arrives before the sound of it.', mods: { speed: 1.6 } },
  'edge:glim': { name: 'Sunline', note: 'A lit line. Everything on it stays lit.', mods: { pierce: 99 } },
  'edge:edge': { name: 'The Long Argument', note: 'PURE — pierces the room and comes back through it.', mods: { pure: true, pierce: 99, echo: true } },
  'edge:voidv': { name: 'Tithe-Cut', note: 'Cuts a virtue out of whatever it passes through.', mods: { pierce: 3 } },

  'hush:rot': { name: 'Quiet Rot', note: 'Nothing inside the field can call for help, or hold together.', mods: { radius: 1.2 } },
  'hush:hush': { name: 'The Long Silence', note: 'PURE — the room forgets you entirely for a while.', mods: { pure: true, radius: 1.6, cloak: true } },
  'hush:voidv': { name: 'Confession', note: 'They give up what they were carrying without a sound.' },
  'hush:bind': { name: 'Held Breath', note: 'Everything in the field simply stops.', mods: { radius: 1.15 } },

  'glim:edge': { name: 'Assay-Beam', note: 'A cutting light that reads what it touches.', mods: { dmg: 1.15 } },
  'glim:glim': { name: 'Full Account', note: 'PURE — every enemy in the region is lit, permanently.', mods: { pure: true, global: true } },
  'glim:rot': { name: 'Sunblight', note: 'Light that ages what it lands on.' },

  'spring:spring': { name: 'Perpetuity', note: 'PURE — it does not stop bouncing until it has nothing left to hit.', mods: { pure: true, bounces: 12 } },
  'spring:heft': { name: 'Wrecking Song', note: 'Every bounce lands heavier than the last.', mods: { growing: true } },
  'spring:edge': { name: 'Scissorwork', note: 'Two blades crossing and crossing again.', mods: { bounces: 6 } },

  'rot:rot': { name: 'The Gnawmother\'s Gift', note: 'PURE — the patch spreads on its own, and keeps spreading.', mods: { pure: true, spreading: true } },
  'rot:bind': { name: 'Tarpit', note: 'A patch that holds what it eats.' },
  'rot:swift': { name: 'Wildfire Rot', note: 'It races along the floor faster than you can walk.', mods: { speed: 2 } },

  'swift:swift': { name: 'Elsewhere', note: 'PURE — you cross the whole room and arrive twice.', mods: { pure: true, echo: true, range: 1.6 } },
  'swift:edge': { name: 'Openwork', note: 'You pass through them. They come apart behind you.', mods: { dmg: 1.3 } },
  'swift:voidv': { name: 'Pickpocket', note: 'You take something from everything you pass.' },

  'bind:heft': { name: 'Anchor-Haul', note: 'They come to you, and they come hard.', mods: { dmg: 1.25 } },
  'bind:bind': { name: 'The Knot', note: 'PURE — catches several and ties them to each other.', mods: { pure: true, multi: 4 } },
  'bind:ember': { name: 'Fuse', note: 'A burning line. Whatever it caught burns down it.', mods: { lingering: true } },

  'voidv:voidv': { name: 'Unmaking', note: 'PURE — a hole that takes a virtue from everything it swallows.', mods: { pure: true, radius: 1.4 } },
  'voidv:glim': { name: 'Black Lantern', note: 'The hole lights everything it pulls.' },
  'voidv:heft': { name: 'Collapse', note: 'It shuts with the weight of a falling floor.', mods: { dmg: 1.4 } },
};

/** Resolve an ordered pair of grains into a fully described braid. */
export function resolve(gA, gB) {
  if (!gA && !gB) return null;
  // One grain only: a raw, weak version of that virtue's Form.
  if (!gA || !gB) {
    const g = gA || gB;
    const v = VIRTUES[g.id];
    return {
      raw: true, form: v.form, payload: null, formV: v, payloadV: v,
      name: `Raw ${v.form.name}`,
      note: 'Half a braid. It works, barely.',
      mods: { dmg: 0.55 },
      power: grainPower(g) * 0.55,
      cd: v.form.cd * 0.8, cost: v.form.cost * 0.6,
      key: `${g.id}:`,
    };
  }
  const fv = VIRTUES[gA.id], pv = VIRTUES[gB.id];
  const key = `${gA.id}:${gB.id}`;
  const named = NAMED[key];
  const pure = gA.id === gB.id;
  return {
    raw: false,
    form: fv.form, payload: pv.payload, formV: fv, payloadV: pv,
    name: named?.name || `${fv.form.name} of ${pv.payload.name}`,
    note: named?.note || `${fv.form.desc} ${pv.payload.desc}`,
    mods: named?.mods || (pure ? { pure: true, dmg: 1.3 } : {}),
    power: (grainPower(gA) * 0.55 + grainPower(gB) * 0.75) * (pure ? 1.15 : 1),
    cd: fv.form.cd * (named?.mods?.speed ? 0.85 : 1),
    cost: fv.form.cost,
    key,
    named: !!named,
  };
}

/** Stable list of every braid, for the codex. */
export function allBraidKeys() {
  const ids = Object.keys(VIRTUES);
  const out = [];
  for (const a of ids) for (const b of ids) out.push(`${a}:${b}`);
  return out;
}
export const braidName = key => {
  const [a, b] = key.split(':');
  if (!a || !b) return 'Raw';
  return NAMED[key]?.name || `${VIRTUES[a].form.name} of ${VIRTUES[b].payload.name}`;
};
export const TOTAL_BRAIDS = 100;
