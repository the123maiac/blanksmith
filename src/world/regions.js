// THE VAIN — seven places, five of them on the way down.
//
// A region is not a reskin. Each one owns a *systemic pressure* that changes
// what a good decision looks like:
//
//   Chalk Shallows  the tide strips virtues out of your slots — hold nothing long
//   Emberloom       you overheat unless you keep taking Ember out of the world
//   The Gnaw        the floor rots and spreads while you fight in it
//   Hush Vault      enemies sleep until you make noise; every braid is a shout
//   Glasswake       the floor has no weight; you slide unless you spend Heft
//   The Assay       each phase deletes a virtue from existence for the rest of the fight
//   Nulls' Row      nothing here has any virtue at all. You brought what you brought.

export const REGIONS = {
  chalk: {
    id: 'chalk', name: 'The Chalk Shallows', depth: 1, theme: 'chalk',
    subtitle: 'a tideflat of bones that were never alive',
    pressure: 'tide',
    rooms: [7, 9],
    palette: { floor: '#d9cdb2', floor2: '#cec0a1', wall: '#6f6857', accent: '#7fb0bb', deep: '#2e3a40' },
    virtues: { heft: 3, hush: 2, bind: 3, glim: 1, spring: 1, voidv: 1 },
    hazardVirtue: 'voidv',       // the tide itself is an absence
    wallVirtue: 'bind',
    floorVirtue: 'heft',
    enemies: { stilt: 4, kettleback: 3, choir: 2, vainling: 1 },
    elite: 'kettleback',
    boss: 'wader',
    props: ['cairn', 'kettle', 'stake', 'shell'],
    tide: { period: 22, rise: 5.5, dwell: 7 },
    lore: [
      'The Shallows were a harbour. Everything wet about it was sold in the third year of the Tithe.',
      'Chalk is what is left of a thing after every virtue is taken but its shape.',
      'The waders came for the fish. The fish were taken first. The waders stayed.',
    ],
  },

  emberloom: {
    id: 'emberloom', name: 'Emberloom', depth: 2, theme: 'emberloom',
    subtitle: 'a mill that has been weaving the same hour for nine hundred years',
    pressure: 'heat',
    rooms: [8, 10],
    palette: { floor: '#2a1a17', floor2: '#33201b', wall: '#5d2d1d', accent: '#e2571f', deep: '#120a09' },
    virtues: { ember: 4, swift: 3, edge: 2, bind: 2, heft: 1, glim: 2 },
    hazardVirtue: 'ember',
    wallVirtue: 'bind',
    floorVirtue: 'ember',
    enemies: { warpling: 4, cinderclerk: 3, kettleback: 2, stilt: 1, vainling: 1 },
    elite: 'cinderclerk',
    boss: 'warpweft',
    props: ['loom', 'brazier', 'spindle', 'bobbin'],
    heat: { gain: 12, drain: 9, damage: 7 },
    lore: [
      'The looms weave heat into cloth. The cloth is sent down. Nobody has seen it arrive.',
      'A shift-clerk is paid in warmth. When they stop being paid they do not stop working.',
      'Take the Ember out of a loom and it keeps weaving. It just weaves nothing, coldly, forever.',
    ],
  },

  gnaw: {
    id: 'gnaw', name: 'The Gnaw', depth: 3, theme: 'gnaw',
    subtitle: 'the part of the world that is still digesting the rest of it',
    pressure: 'rot',
    rooms: [9, 11],
    palette: { floor: '#241f18', floor2: '#2c2519', wall: '#4a3b22', accent: '#8fa43a', deep: '#0f0d09' },
    virtues: { rot: 4, bind: 3, spring: 2, heft: 2, ember: 1, voidv: 2 },
    hazardVirtue: 'rot',
    wallVirtue: 'bind',
    floorVirtue: 'rot',
    enemies: { gnawl: 4, sporewright: 3, choir: 1, warpling: 1, vainling: 2 },
    elite: 'gnawl',
    boss: 'gnawmother',
    props: ['fruitbody', 'gullet', 'stump', 'midden'],
    rotspread: { seed: 3, rate: 0.55, cap: 160 },
    lore: [
      'The Gnaw is not hungry. Hunger is a virtue and it was taken from here early.',
      'It eats because eating is the only shape it was left with.',
      'Everything the Tithe threw away came down here. It is still coming down.',
    ],
  },

  hush: {
    id: 'hush', name: 'The Hush Vault', depth: 4, theme: 'hush',
    subtitle: 'where the Tithe wrote down what it took, so it could not be argued with',
    pressure: 'noise',
    rooms: [8, 10],
    palette: { floor: '#1b1826', floor2: '#221e2f', wall: '#3b3350', accent: '#8a63c9', deep: '#0b0910' },
    virtues: { hush: 4, glim: 3, edge: 2, voidv: 2, bind: 2, swift: 1 },
    hazardVirtue: 'hush',
    wallVirtue: 'hush',
    floorVirtue: 'hush',
    enemies: { hushbeetle: 4, marginalia: 3, cinderclerk: 2, choir: 2, vainling: 1 },
    elite: 'marginalia',
    boss: 'index',
    props: ['stack', 'lectern', 'bell', 'candle'],
    noise: { braid: 34, vent: 55, decay: 16, wake: 60 },
    lore: [
      'Every virtue ever taken has a line in here. Yours is near the end and it is very short.',
      'The Vault is quiet because a quiet ledger cannot be contradicted.',
      'The beetles are not guards. They are punctuation.',
    ],
  },

  glasswake: {
    id: 'glasswake', name: 'The Glasswake', depth: 5, theme: 'glasswake',
    subtitle: 'the sky the Tithe forgot to take the weight out of gently',
    pressure: 'drift',
    rooms: [8, 10],
    palette: { floor: '#16283a', floor2: '#1b3145', wall: '#3d6a8c', accent: '#8fd4e8', deep: '#050a10' },
    virtues: { edge: 4, swift: 3, glim: 3, heft: 1, spring: 2, voidv: 1 },
    hazardVirtue: 'edge',
    wallVirtue: 'bind',
    floorVirtue: 'heft',
    enemies: { driftmoth: 4, panehound: 3, stilt: 2, hushbeetle: 1, vainling: 2 },
    elite: 'panehound',
    boss: 'sirocco',
    props: ['pane', 'weathervane', 'anchorstone', 'chime'],
    drift: { strength: 62, gust: 15 },
    lore: [
      'When they drew the Heft out of the upper districts, the districts did not fall. That was the problem.',
      'Glass remembers being sand and would like to go back.',
      'Set weight into the floor and the floor will hold you. Take it back and see how sincere it was.',
    ],
  },

  assay: {
    id: 'assay', name: 'The Assay', depth: 6, theme: 'assay',
    subtitle: 'the engine that decides what a thing is worth, and then takes it',
    pressure: 'tithe',
    rooms: [3, 3],
    palette: { floor: '#17141c', floor2: '#1d1924', wall: '#403550', accent: '#c04ab0', deep: '#08070c' },
    virtues: { voidv: 3, glim: 3, heft: 2, edge: 2, ember: 2, bind: 2, hush: 2, rot: 2, spring: 2, swift: 2 },
    hazardVirtue: 'voidv',
    wallVirtue: 'bind',
    floorVirtue: 'glim',
    enemies: { cinderclerk: 3, marginalia: 3, panehound: 2, choir: 2, vainling: 3 },
    elite: 'cinderclerk',
    boss: 'assay',
    props: ['balance', 'ledgerstone', 'stamp', 'coffer'],
    lore: [
      'The Assay does not want anything. It assesses. Wanting was assessed and found unnecessary.',
      'It has one question and it has asked it of everything: what are you without that?',
      'You are the answer it liked least.',
    ],
  },

  nulls: {
    id: 'nulls', name: "Nulls' Row", depth: 0, theme: 'nulls', secret: true,
    subtitle: 'a street of houses with every virtue taken, including the ones holding them up',
    pressure: 'vain',
    rooms: [4, 5],
    palette: { floor: '#191919', floor2: '#1e1e1e', wall: '#333', accent: '#9a9a9a', deep: '#080808' },
    virtues: {},
    hazardVirtue: null,
    wallVirtue: null,
    floorVirtue: null,
    enemies: { vainling: 6, hollowman: 4 },
    elite: 'hollowman',
    boss: 'firstblank',
    props: [],
    lore: [
      'Nobody drew anything here. There is nothing to draw. That is the whole street.',
      'The Row was the first payment. Everyone on it agreed. That was recorded carefully.',
      'A Blank remembers being from somewhere. This is the somewhere.',
    ],
  },
};

/** The normal descent, in order. */
export const DESCENT = ['chalk', 'emberloom', 'gnaw', 'hush', 'glasswake', 'assay'];
export const region = id => REGIONS[id];
export const regionAt = i => REGIONS[DESCENT[Math.min(i, DESCENT.length - 1)]];

/** Weighted virtue table -> flat array, for cheap picking during generation. */
export function virtueBag(reg) {
  const bag = [];
  for (const [id, w] of Object.entries(reg.virtues || {})) for (let i = 0; i < w; i++) bag.push(id);
  return bag.length ? bag : ['voidv'];
}
