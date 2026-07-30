// Colour is never the only channel. Every virtue also owns a glyph, and the
// glyph is drawn on the grain, on the socket, on the enemy that is saturated
// with it and on the tile that still holds it. The colourblind palettes below
// exist so colour stays *useful*, not so it becomes unnecessary.

import * as Settings from '../core/settings.js';
import { VIRTUES, VIRTUE_IDS } from '../world/virtues.js';
import { TAU } from '../core/math.js';

const BASE = Object.fromEntries(VIRTUE_IDS.map(id => [id, VIRTUES[id].colour]));

export const PALETTES = {
  chalk: { paper: '#ece4d3', ink: '#14131a', virtues: BASE },
  ash: {
    paper: '#c9c3b6', ink: '#191820',
    virtues: Object.fromEntries(VIRTUE_IDS.map(id => [id, mix(BASE[id], '#8d8a92', 0.35)])),
  },
  vellum: {
    paper: '#221f1b', ink: '#efe7d6', light: true,
    virtues: Object.fromEntries(VIRTUE_IDS.map(id => [id, shade(BASE[id], -0.15)])),
  },
  // Deficiency-safe sets: hues pulled apart along the axes each type can still see.
  protanopia: {
    paper: '#ece4d3', ink: '#14131a',
    virtues: {
      ember: '#c9a227', heft: '#3b5fc0', edge: '#e6e6e6', hush: '#7a68c4', glim: '#f2d64b',
      spring: '#4b9fd6', rot: '#8b8b3a', swift: '#2fc3d8', bind: '#a08a4a', voidv: '#8f5ad0',
    },
  },
  deuteranopia: {
    paper: '#ece4d3', ink: '#14131a',
    virtues: {
      ember: '#d98d1c', heft: '#3559c7', edge: '#eaeaea', hush: '#8f5fd0', glim: '#f5d33a',
      spring: '#3fb7d9', rot: '#9a8f2e', swift: '#2ad2e0', bind: '#b08a3c', voidv: '#b45fd0',
    },
  },
  tritanopia: {
    paper: '#ece4d3', ink: '#14131a',
    virtues: {
      ember: '#e2571f', heft: '#c02f6a', edge: '#e8e8e8', hush: '#9b2fa0', glim: '#e88a2a',
      spring: '#2fa8a0', rot: '#8f6a20', swift: '#22b2b8', bind: '#a05a2a', voidv: '#d43fa8',
    },
  },
  mono: {
    paper: '#ece4d3', ink: '#101016',
    virtues: Object.fromEntries(VIRTUE_IDS.map((id, i) => [id, `hsl(0 0% ${34 + i * 6}%)`])),
    forceGlyphs: true,
  },
};

let cur = PALETTES.chalk;
export function refresh() { cur = PALETTES[Settings.get('palette')] || PALETTES.chalk; }
export const active = () => cur;
export const paper = () => cur.paper;
export const inkc = () => cur.ink;
export const vcol = id => (cur.virtues[id] || '#fff');
export const showGlyphs = () =>
  cur.forceGlyphs || Settings.get('glyphs') === 'always';

export function mix(a, b, t) {
  const pa = hex(a), pb = hex(b);
  return `rgb(${Math.round(pa[0] + (pb[0] - pa[0]) * t)},${Math.round(pa[1] + (pb[1] - pa[1]) * t)},${Math.round(pa[2] + (pb[2] - pa[2]) * t)})`;
}
export function shade(c, amt) {
  const p = hex(c);
  const f = v => Math.max(0, Math.min(255, Math.round(v + 255 * amt)));
  return `rgb(${f(p[0])},${f(p[1])},${f(p[2])})`;
}
export function alpha(c, a) {
  const p = hex(c);
  return `rgba(${p[0]},${p[1]},${p[2]},${a})`;
}
function hex(c) {
  if (c.startsWith('rgb')) return c.match(/\d+/g).slice(0, 3).map(Number);
  if (c.startsWith('hsl')) return [128, 128, 128];
  let h = c.replace('#', '');
  if (h.length === 3) h = h.split('').map(ch => ch + ch).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

// ---------------------------------------------------------------------------
// Glyphs — ten shapes, readable at 8px
// ---------------------------------------------------------------------------
export function drawGlyph(ctx, glyph, x, y, s, colour, lw = 2) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = colour; ctx.fillStyle = colour;
  ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  switch (glyph) {
    case 'triangle':
      ctx.moveTo(0, -s); ctx.lineTo(s * 0.88, s * 0.7); ctx.lineTo(-s * 0.88, s * 0.7);
      ctx.closePath(); ctx.stroke(); break;
    case 'square':
      ctx.rect(-s * 0.75, -s * 0.75, s * 1.5, s * 1.5); ctx.stroke(); break;
    case 'chevron':
      ctx.moveTo(-s * 0.8, s * 0.5); ctx.lineTo(0, -s * 0.7); ctx.lineTo(s * 0.8, s * 0.5);
      ctx.stroke(); break;
    case 'crescent':
      ctx.arc(0, 0, s * 0.85, Math.PI * 0.35, Math.PI * 1.65); ctx.stroke(); break;
    case 'star':
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6;
        ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      }
      ctx.stroke(); break;
    case 'arc':
      ctx.arc(0, s * 0.3, s * 0.85, Math.PI, TAU); ctx.stroke();
      ctx.moveTo(-s * 0.85, s * 0.3); ctx.lineTo(s * 0.85, s * 0.3); ctx.stroke(); break;
    case 'hex':
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6 + Math.PI / 6;
        i ? ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s) : ctx.moveTo(Math.cos(a) * s, Math.sin(a) * s);
      }
      ctx.closePath(); ctx.stroke(); break;
    case 'slash':
      ctx.moveTo(-s * 0.75, s * 0.8); ctx.lineTo(s * 0.2, -s * 0.8);
      ctx.moveTo(s * 0.1, s * 0.8); ctx.lineTo(s * 0.95, -s * 0.8);
      ctx.stroke(); break;
    case 'knot':
      ctx.moveTo(-s * 0.9, 0); ctx.lineTo(s * 0.9, 0);
      ctx.moveTo(0, -s * 0.9); ctx.lineTo(0, s * 0.9);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, TAU); ctx.stroke(); break;
    case 'ring':
    default:
      ctx.arc(0, 0, s * 0.8, 0, TAU); ctx.stroke(); break;
  }
  ctx.restore();
}
export const glyphOf = id => VIRTUES[id]?.glyph || 'ring';
