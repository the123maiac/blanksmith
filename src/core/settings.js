// Settings are declared as data so the options screen can render itself and so
// new options never need UI work. Accessibility options are first-class here,
// not a sub-menu afterthought: several of them (aim assist, game speed, hold
// modes) are things the simulation reads every frame.

import { profile, markDirty } from './save.js';
import { emit } from './events.js';

export const SCHEMA = [
  { group: 'Display' },
  { id: 'renderer', label: 'Presentation', type: 'select', def: 'fps',
    options: [['fps', 'First person'], ['3d', 'Third person (diorama)'], ['2d', 'Flat (classic)']],
    hint: 'Identical rules in all three. Flat is also the automatic fallback if WebGL is unavailable.' },
  { id: 'fov', label: 'Field of view', type: 'range', def: 74, min: 60, max: 100, step: 1,
    hint: 'First person only. Wider sees more and feels faster; narrower reduces motion discomfort.' },
  { id: 'sensitivity', label: 'Look sensitivity', type: 'range', def: 1.35, min: 0.2, max: 3, step: 0.05 },
  { id: 'edgeTurn', label: 'Edge steering', type: 'range', def: 1, min: 0, max: 2, step: 0.05,
    hint: 'Used when the mouse is not captured: pushing the cursor toward the edge of the view keeps turning you. Set to 0 if you only ever play with the pointer locked.' },
  { id: 'invertY', label: 'Invert vertical look', type: 'toggle', def: false },
  { id: 'headBob', label: 'Head bob', type: 'range', def: 0.6, min: 0, max: 1, step: 0.1,
    hint: 'Set to 0 for a completely steady camera.' },
  { id: 'camTilt', label: 'Camera tilt', type: 'range', def: 1.02, min: 0.75, max: 1.35, step: 0.01,
    hint: 'Third person only. Higher looks more directly down.' },
  { id: 'camDist', label: 'Camera distance', type: 'range', def: 18, min: 14, max: 28, step: 0.5,
    hint: 'Third person only.' },
  { id: 'palette', label: 'Palette', type: 'select', def: 'chalk',
    options: [['chalk', 'Chalk on Ink (default)'], ['ash', 'Ash (low contrast)'],
      ['vellum', 'Vellum (light)'], ['protanopia', 'Protanopia-safe'],
      ['deuteranopia', 'Deuteranopia-safe'], ['tritanopia', 'Tritanopia-safe'],
      ['mono', 'Monochrome + glyphs']],
    hint: 'Virtues are always identified by shape as well as colour.' },
  { id: 'glyphs', label: 'Virtue glyphs', type: 'select', def: 'always',
    options: [['always', 'Always shown'], ['hud', 'HUD only'], ['off', 'Off']],
    hint: 'Shape-coding on every virtue in the world, not just the HUD.' },
  { id: 'scale', label: 'Interface size', type: 'select', def: 'normal',
    options: [['normal', 'Normal'], ['big', 'Large'], ['huge', 'Largest']] },
  { id: 'grain', label: 'Paper grain', type: 'range', def: 0.5, min: 0, max: 1, step: 0.05 },
  { id: 'showFps', label: 'Show performance readout', type: 'toggle', def: false },

  { group: 'Comfort & Accessibility' },
  { id: 'shake', label: 'Screen shake', type: 'range', def: 1, min: 0, max: 1, step: 0.1 },
  { id: 'flash', label: 'Flashes & bloom', type: 'range', def: 1, min: 0, max: 1, step: 0.1,
    hint: 'Set to 0 for a photosensitivity-safe presentation.' },
  { id: 'particles', label: 'Particle density', type: 'range', def: 1, min: 0.2, max: 1, step: 0.1 },
  { id: 'speed', label: 'Game speed', type: 'range', def: 1, min: 0.5, max: 1, step: 0.05,
    hint: 'Slows the whole simulation. No penalty, no achievement locked out.' },
  { id: 'aimAssist', label: 'Aim assist', type: 'range', def: 0.25, min: 0, max: 1, step: 0.05,
    hint: 'Pulls the Draw beam toward a valid source.' },
  { id: 'holdDraw', label: 'Draw input', type: 'select', def: 'hold',
    options: [['hold', 'Hold to draw'], ['toggle', 'Press to start / press to stop']] },
  { id: 'autoSet', label: 'Set modifier', type: 'select', def: 'shift',
    options: [['shift', 'Hold Shift'], ['toggle', 'Toggle with F']] },
  { id: 'captions', label: 'Audio captions', type: 'toggle', def: false,
    hint: 'Prints important sounds as text — a boss winding up, a virtue souring.' },
  { id: 'souring', label: 'Souring rate', type: 'select', def: 'normal',
    options: [['normal', 'Normal'], ['slow', 'Patient (-35%)'], ['off', 'Never sours']],
    hint: 'Patient and Never change the pace, not the depth.' },
  { id: 'assistHp', label: 'Extra Form', type: 'select', def: 'off',
    options: [['off', 'Off'], ['half', '+50% Form'], ['double', '+100% Form']] },

  { group: 'Audio' },
  { id: 'volMaster', label: 'Master volume', type: 'range', def: 0.8, min: 0, max: 1, step: 0.05 },
  { id: 'volMusic', label: 'Music', type: 'range', def: 0.6, min: 0, max: 1, step: 0.05 },
  { id: 'volSfx', label: 'Effects', type: 'range', def: 0.8, min: 0, max: 1, step: 0.05 },
  { id: 'muteBlur', label: 'Mute when unfocused', type: 'toggle', def: true },

  { group: 'Controls' },
  { id: 'keyLayout', label: 'Keyboard layout', type: 'select', def: 'wasd',
    options: [['wasd', 'WASD'], ['arrows', 'Arrows'], ['esdf', 'ESDF'],
      ['onehand', 'One-handed (left)']] },
  { id: 'gamepadDead', label: 'Stick deadzone', type: 'range', def: 0.22, min: 0.05, max: 0.5, step: 0.01 },
  { id: 'touch', label: 'Touch controls', type: 'select', def: 'auto',
    options: [['auto', 'Auto-detect'], ['on', 'Always on'], ['off', 'Off']] },
];

const DEFAULTS = Object.fromEntries(SCHEMA.filter(s => s.id).map(s => [s.id, s.def]));

let values = { ...DEFAULTS };

export function load() {
  const saved = profile().settings;
  values = { ...DEFAULTS, ...(saved || {}) };
  apply();
  return values;
}
export const get = id => values[id];
export const all = () => values;

export function set(id, v) {
  values[id] = v;
  profile().settings = values;
  markDirty();
  apply();
  emit('settings:changed', { id, value: v });
}
export function resetAll() {
  values = { ...DEFAULTS };
  profile().settings = values;
  markDirty();
  apply();
  emit('settings:changed', { id: '*', value: null });
}

/** Push the settings that the DOM (rather than the canvas) owns. */
function apply() {
  const b = document.body;
  if (!b) return;
  b.classList.toggle('big-text', values.scale === 'big');
  b.classList.toggle('huge-text', values.scale === 'huge');
  b.classList.toggle('no-flash', values.flash <= 0.01);
  b.classList.toggle('flat', values.renderer === '2d');
  b.classList.toggle('fps', values.renderer === 'fps');
}

/** Multipliers the simulation reads directly. */
export const souringMul = () =>
  values.souring === 'off' ? 0 : values.souring === 'slow' ? 0.65 : 1;
export const formMul = () =>
  values.assistHp === 'double' ? 2 : values.assistHp === 'half' ? 1.5 : 1;
