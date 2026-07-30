// PROGRESSION
//
// Two layers, deliberately different in kind:
//
//   MARKS   are taken during a run, at each region boundary. They change what a
//           good decision *is* — several of them are outright downsides traded
//           for power, and none of them are "+7% damage".
//   LEDGER  is permanent, bought with Tithe carried out of runs. It widens the
//           option space (more starting virtues, a third slot, access to a
//           secret region) rather than raising numbers, so a veteran's run is
//           more *interesting*, not easier.

import { G, hasMark } from './state.js';
import { profile, markDirty } from '../core/save.js';
import { VIRTUE_IDS } from '../world/virtues.js';

export const MARKS = [
  // --- economy of souring ---------------------------------------------------
  { id: 'patience', name: 'Slow Hand', kind: 'Souring', rare: 0,
    text: 'Virtues sour 30% slower. You will hold things long enough to regret them.' },
  { id: 'greed', name: 'Grasping', kind: 'Souring', rare: 1,
    text: 'Virtues sour 40% faster — but every grain you take is 45% more potent.',
    apply: () => { G.potencyBonus = (G.potencyBonus || 0) + 0.45; } },
  { id: 'ashblood', name: 'Ashblood', kind: 'Souring', rare: 1,
    text: 'Soured grains and overripe braids no longer hurt you. Cinders just sit there, useless and safe.' },
  { id: 'thrift', name: 'Thrift', kind: 'Souring', rare: 0,
    text: 'Braiding spends 30% less freshness.' },

  // --- the Draw -------------------------------------------------------------
  { id: 'quickfingers', name: 'Quick Fingers', kind: 'Draw', rare: 0,
    text: 'Drawing is 28% faster from everything, including things that are trying to bite you.' },
  { id: 'longreach', name: 'Long Reach', kind: 'Draw', rare: 0,
    text: 'Draw range +45%. You can rob a room before you enter the fight in it.' },
  { id: 'doubledraw', name: 'Twinned Draw', kind: 'Draw', rare: 2,
    text: 'Every completed Draw has a 30% chance to yield a second grain of the same virtue.' },
  { id: 'gravecall', name: 'Gravecall', kind: 'Draw', rare: 1,
    text: 'Enemies you drained drop their virtue again when they die. Rob them twice.' },

  // --- braids ---------------------------------------------------------------
  { id: 'fluency', name: 'Fluency', kind: 'Braid', rare: 0,
    text: 'Braid cooldowns are 15% shorter.' },
  { id: 'purist', name: 'Purist', kind: 'Braid', rare: 1,
    text: 'Pure braids (the same virtue in both slots) deal 55% more.' },
  { id: 'polyglot', name: 'Polyglot', kind: 'Braid', rare: 1,
    text: 'Each *new* braid you throw this run permanently adds 2% damage to everything. Repeats add nothing.' },
  { id: 'echo', name: 'Second Saying', kind: 'Braid', rare: 2,
    text: 'Every fourth braid fires twice.' },

  // --- venting --------------------------------------------------------------
  { id: 'bellows', name: 'Bellows', kind: 'Vent', rare: 0,
    text: 'Venting hits 60% harder and pushes further.' },
  { id: 'holdfast', name: 'Holdfast', kind: 'Vent', rare: 1,
    text: 'Venting keeps slot I. You dodge without losing the good half of your build.' },
  { id: 'flinch', name: 'Flinch', kind: 'Vent', rare: 0,
    text: 'Vent invulnerability lasts twice as long.' },

  // --- body -----------------------------------------------------------------
  { id: 'lightfoot', name: 'Lightfoot', kind: 'Body', rare: 0,
    text: 'Move 12% faster and drift floors carry you 30% less.' },
  { id: 'thirdsocket', name: 'Third Socket', kind: 'Body', rare: 2, unlock: 'socket3',
    text: 'A third slot. Grains take longer to fall out the end — and Swap now rotates all three.',
    apply: () => G.player.addSlot() },
  { id: 'vesselwork', name: 'Vesselwork', kind: 'Body', rare: 0,
    text: '+30 Form, restored now.',
    apply: () => { G.player.hpMax += 30; G.player.hp = Math.min(G.player.hpMax, G.player.hp + 30); } },
  { id: 'quiet', name: 'Quietness', kind: 'Body', rare: 0,
    text: 'You make half as much noise. The Vault stays asleep a great deal longer.' },

  // --- outright gambles -----------------------------------------------------
  { id: 'hollowpact', name: 'Hollow Pact', kind: 'Pact', rare: 2,
    text: 'Your maximum Form is halved. Every braid deals 60% more.',
    apply: () => { G.player.hpMax = Math.max(30, Math.round(G.player.hpMax / 2)); G.player.hp = Math.min(G.player.hp, G.player.hpMax); } },
  { id: 'tithepact', name: 'Tithe Pact', kind: 'Pact', rare: 2,
    text: 'One virtue is chosen at random and can never be drawn again this run. All others are 25% more potent.',
    apply: () => {
      const banned = VIRTUE_IDS[Math.floor(Math.random() * VIRTUE_IDS.length)];
      G.pressure.banned = (G.pressure.banned || []).concat(banned);
      G.potencyBonus = (G.potencyBonus || 0) + 0.25;
    } },
  { id: 'debt', name: 'Standing Debt', kind: 'Pact', rare: 2,
    text: 'You start each room with both slots full of random quick grains — already half soured.' },
  { id: 'witness', name: 'Witness', kind: 'Pact', rare: 1,
    text: 'Enemies never arrive saturated against you. In exchange, they arrive 25% more numerous.' },

  // --- world ----------------------------------------------------------------
  { id: 'cartomancy', name: 'Cartomancy', kind: 'World', rare: 0,
    text: 'The map shows Veins, Vaults and Margins from the moment you enter a region.' },
  { id: 'reclaim', name: 'Reclamation', kind: 'World', rare: 1,
    text: 'Drained props slowly refill. A room you have stripped becomes a room you can strip again.' },
  { id: 'ferryman', name: 'Ferryman', kind: 'World', rare: 1,
    text: 'Pits no longer hurt you; you drift across them slowly instead.' },
  { id: 'harvest', name: 'Harvest', kind: 'World', rare: 0,
    text: 'Clearing a room without taking damage leaves a free grain of your choice of the two most common virtues there.' },
];

export const MARK_BY_ID = Object.fromEntries(MARKS.map(m => [m.id, m]));

/** Three offers, weighted away from what you already hold. */
export function offerMarks(rng, count = 3) {
  const owned = new Set(G.marks.map(m => m.id));
  const unlocked = new Set(profile().unlocks);
  const pool = MARKS.filter(m => !owned.has(m.id) && (!m.unlock || unlocked.has(m.unlock)));
  const weighted = pool.map(m => ({ m, w: m.rare === 0 ? 6 : m.rare === 1 ? 3 : 1.2 }));
  const out = [];
  for (let i = 0; i < count && weighted.length; i++) {
    const pick = rng.weighted(weighted, x => x.w);
    out.push(pick.m);
    weighted.splice(weighted.indexOf(pick), 1);
  }
  return out;
}

export function takeMark(mark) {
  G.marks.push(mark);
  mark.apply?.();
}

// ---------------------------------------------------------------------------
// The Ledger (permanent)
// ---------------------------------------------------------------------------
export const LEDGER = [
  { id: 'socket3', name: 'A Third Socket', cost: 240, kind: 'Body',
    text: 'Unlocks the Third Socket mark. Three slots means Swap becomes a rotation, and the shift register gets one more place to hide something.' },
  { id: 'startgrain', name: 'Pocketed Grain', cost: 120, kind: 'Start',
    text: 'Begin every descent with one still grain of a virtue you choose at the gate.' },
  { id: 'form1', name: 'Thicker Outline', cost: 150, kind: 'Body', text: '+20 starting Form.' },
  { id: 'form2', name: 'Thicker Still', cost: 320, kind: 'Body', text: '+20 more starting Form.', needs: 'form1' },
  { id: 'marks4', name: 'Wider Choice', cost: 260, kind: 'Marks', text: 'You are offered four Marks at each boundary instead of three.' },
  { id: 'reroll', name: 'Second Thoughts', cost: 200, kind: 'Marks', text: 'One Mark reroll per descent.' },
  { id: 'shortcut2', name: 'The Emberloom Stair', cost: 180, kind: 'Route', text: 'Begin a descent at Emberloom.' },
  { id: 'shortcut3', name: 'The Gnaw Chute', cost: 300, kind: 'Route', text: 'Begin a descent at The Gnaw.', needs: 'shortcut2' },
  { id: 'shortcut4', name: 'The Vault Door', cost: 420, kind: 'Route', text: 'Begin a descent at the Hush Vault.', needs: 'shortcut3' },
  { id: 'nulls', name: "Nulls' Row", cost: 500, kind: 'Route',
    text: "A door that should not be there. Once per descent, if you have filled a Vainling, the way to Nulls' Row opens after the Glasswake.", needs: 'shortcut2' },
  { id: 'codexfull', name: 'The Complete Index', cost: 220, kind: 'Codex',
    text: 'Braids you have never thrown are still listed in the Codex, so you can plan a build before you own it.' },
  { id: 'seeded', name: 'Seeded Descent', cost: 90, kind: 'Codex', text: 'Type a seed at the gate. The same words make the same Vain.' },
  { id: 'skin_chalk', name: 'Cosmetic — Chalkbound', cost: 60, kind: 'Cosmetic', cosmetic: 'chalkbound',
    text: 'An outline drawn in white chalk that leaves dust behind you. Appearance only.' },
  { id: 'skin_ink', name: 'Cosmetic — Inkfall', cost: 60, kind: 'Cosmetic', cosmetic: 'inkfall',
    text: 'You are drawn as spilled ink, and drip. Appearance only.' },
  { id: 'skin_gilt', name: 'Cosmetic — Gilt Margin', cost: 140, kind: 'Cosmetic', cosmetic: 'gilt',
    text: 'A gold-leaf edge, as on an expensive ledger. Appearance only.' },
];

export const owned = id => profile().unlocks.includes(id);
export function canBuy(node) {
  const p = profile();
  if (owned(node.id)) return false;
  if (node.needs && !owned(node.needs)) return false;
  return p.tithe >= node.cost;
}
export function buy(node) {
  const p = profile();
  if (!canBuy(node)) return false;
  p.tithe -= node.cost;
  p.unlocks.push(node.id);
  if (node.cosmetic) p.ownedCosmetics.push(node.cosmetic);
  markDirty();
  return true;
}

/** Applied to a fresh run. */
export function applyLedgerToRun(player) {
  if (owned('form1')) player.hpMax += 20;
  if (owned('form2')) player.hpMax += 20;
  player.hp = player.hpMax;
}
export const markOffers = () => (owned('marks4') ? 4 : 3);
export const startRegionOptions = () => {
  const list = ['chalk'];
  if (owned('shortcut2')) list.push('emberloom');
  if (owned('shortcut3')) list.push('gnaw');
  if (owned('shortcut4')) list.push('hush');
  return list;
};
