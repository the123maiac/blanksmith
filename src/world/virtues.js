// THE TEN VIRTUES
//
// A virtue is a property that a thing has: its heat, its weight, its sharpness.
// In the Vain these are physical and removable. Everything in the game — the
// player's whole moveset, every hazard, every locked route — is expressed in
// this one vocabulary, which is why ten of them is enough.
//
// Each virtue plays three roles:
//   FORM     (slot I) — the *shape* of an act: where it goes, how it travels.
//   PAYLOAD  (slot II) — what the act *does* when it lands.
//   IN WORLD — what a thing loses when you take this virtue out of it.

export const VIRTUES = {
  ember: {
    id: 'ember', name: 'Ember', glyph: 'triangle', order: 0,
    colour: '#e2571f', dim: '#7c3216',
    form: { id: 'flare', name: 'Flare', cd: 0.55, cost: 0.10,
      desc: 'A ring of fire bursts outward from you.' },
    payload: { id: 'burn', name: 'Burn', desc: 'Sets the struck alight: damage over time that spreads on contact.' },
    world: 'Fire goes out. Forges cool. Warm floors turn to cold, brittle slag.',
    flavour: '"Heat is only a thing being in a hurry." — margin note, Emberloom shift-ledger',
  },
  heft: {
    id: 'heft', name: 'Heft', glyph: 'square', order: 1,
    colour: '#4a6fd4', dim: '#22376b',
    form: { id: 'slam', name: 'Slam', cd: 0.8, cost: 0.14,
      desc: 'A falling mass that lands where you aimed and shocks the ground.' },
    payload: { id: 'stagger', name: 'Stagger', desc: 'Throws the struck back and interrupts whatever it was doing.' },
    world: 'Things drift. Floors stop holding you down. Rubble floats out of your way.',
    flavour: '"We sold the weight of a mountain and could not say where it went."',
  },
  edge: {
    id: 'edge', name: 'Edge', glyph: 'chevron', order: 2,
    colour: '#d6dbe4', dim: '#6d7280',
    form: { id: 'lance', name: 'Lance', cd: 0.42, cost: 0.09,
      desc: 'A thin line that pierces everything on it.' },
    payload: { id: 'rend', name: 'Rend', desc: 'Heavy direct damage and a bleed that worsens while the target moves.' },
    world: 'Blades dull. Spikes soften into knuckles. Broken glass becomes pebbles.',
    flavour: '"Sharpness is a shape, and shapes can be argued with."',
  },
  hush: {
    id: 'hush', name: 'Hush', glyph: 'crescent', order: 3,
    colour: '#8a63c9', dim: '#43315f',
    form: { id: 'veil', name: 'Veil', cd: 1.0, cost: 0.16,
      desc: 'A still field around you. Everything inside it is touched, slowly.' },
    payload: { id: 'silence', name: 'Silence', desc: 'The struck cannot use its abilities and forgets where you are.' },
    world: 'Alarms die. Singing stops. Doors that listened for a password never hear one.',
    flavour: '"The Vault keeps its books quiet so the books cannot agree on anything."',
  },
  glim: {
    id: 'glim', name: 'Glim', glyph: 'star', order: 4,
    colour: '#e8b32a', dim: '#7a5c11',
    form: { id: 'ray', name: 'Ray', cd: 0.9, cost: 0.15,
      desc: 'A held beam that sweeps where you look.' },
    payload: { id: 'mark', name: 'Mark', desc: 'The struck is lit: it takes a third more from everything, through walls.' },
    world: 'Lamps go out. Glowing fungus greys. Hidden things stop being visible at all.',
    flavour: '"Light was the first thing anyone thought to steal, and the first thing missed."',
  },
  spring: {
    id: 'spring', name: 'Spring', glyph: 'arc', order: 5,
    colour: '#35b07a', dim: '#1a5b3f',
    form: { id: 'ricochet', name: 'Ricochet', cd: 0.5, cost: 0.10,
      desc: 'A bounding shot that keeps going off walls.' },
    payload: { id: 'carom', name: 'Carom', desc: 'The struck is flung into whatever is nearest, hurting both.' },
    world: 'Bounce leaves the world. Pads go flat. Living things stop being able to leap.',
    flavour: '"Give a thing its spring back and it will remember every fall it ever took."',
  },
  rot: {
    id: 'rot', name: 'Rot', glyph: 'hex', order: 6,
    colour: '#8fa43a', dim: '#4a561c',
    form: { id: 'bloom', name: 'Bloom', cd: 0.85, cost: 0.13,
      desc: 'A spreading patch on the ground that stays where you put it.' },
    payload: { id: 'melt', name: 'Melt', desc: 'Eats away resistance — the struck takes steadily more from every source.' },
    world: 'Decay stops. Fungus goes inert. Corpses stop feeding the floor. Bridges hold longer.',
    flavour: '"The Gnaw does not eat you. It removes the part of you that was holding on."',
  },
  swift: {
    id: 'swift', name: 'Swift', glyph: 'slash', order: 7,
    colour: '#2fb6cf', dim: '#175966',
    form: { id: 'dashcut', name: 'Dashcut', cd: 0.65, cost: 0.11,
      desc: 'You cross the gap yourself, and everything on the way is struck.' },
    payload: { id: 'quicken', name: 'Quicken', desc: 'Every hit hurries you: stacking speed that decays if you stop hitting.' },
    world: 'Currents still. Fast machinery grinds down. Fleeing enemies can no longer flee.',
    flavour: '"Speed is borrowed from the future. It always wants paying."',
  },
  bind: {
    id: 'bind', name: 'Bind', glyph: 'knot', order: 8,
    colour: '#b07a3a', dim: '#5c3d1a',
    form: { id: 'snare', name: 'Snare', cd: 0.7, cost: 0.12,
      desc: 'A line that catches the first thing it touches and hauls it to you.' },
    payload: { id: 'root', name: 'Root', desc: 'The struck is pinned in place, and pinned things take more from Slam and Lance.' },
    world: 'Things stop cohering. Walls sag into passable dust. Chains fall apart. Floors give way.',
    flavour: '"Bind is the only virtue the Assay never sold. Guess why."',
  },
  voidv: {
    id: 'voidv', name: 'Void', glyph: 'ring', order: 9,
    colour: '#c04ab0', dim: '#5f2455',
    form: { id: 'rift', name: 'Rift', cd: 1.1, cost: 0.18,
      desc: 'A hole that pulls everything toward it, then closes hard.' },
    payload: { id: 'siphon', name: 'Siphon', desc: 'Takes a virtue out of the struck and gives it to you — and mends your Form.' },
    world: 'Nothing is lost, because there was nothing there. Void is what a drained thing leaks.',
    flavour: '"A Blank is a person-shaped absence. You are what is left when the Tithe is paid."',
  },
};

export const VIRTUE_IDS = Object.keys(VIRTUES);
export const VIRTUE_LIST = VIRTUE_IDS.map(id => VIRTUES[id]);
export const virtue = id => VIRTUES[id] || null;
export const virtueByOrder = i => VIRTUE_LIST[((i % 10) + 10) % 10];

/** A held grain: the virtue plus how it was taken and how fresh it still is. */
export function makeGrain(id, source = 'still', potency = 1) {
  return {
    id,
    source,                 // 'still' (from a prop/tile) | 'quick' (from a living thing)
    fresh: 1,               // 1 -> 0 as it sours
    potency,                // scales damage; boss and elite grains are richer
    soured: false,
  };
}

// A quick grain is stronger but perishable — taking a virtue out of something
// that is trying to kill you is always the greedier line.
export const SOUR_RATE = { still: 1 / 26, quick: 1 / 13 };
export const QUICK_BONUS = 1.35;

/** Damage/effect multiplier for a grain, including the overripe gamble. */
export function grainPower(g) {
  if (!g) return 0;
  const base = g.potency * (g.source === 'quick' ? QUICK_BONUS : 1);
  if (g.fresh <= 0) return base * 0.35;            // soured: a cinder, nearly useless
  if (g.fresh < 0.25) return base * 1.6;           // overripe: the gamble
  return base * (0.85 + 0.3 * g.fresh);
}
export const isOverripe = g => g && !g.soured && g.fresh < 0.25;
