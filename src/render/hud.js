// HUD
//
// Design rule: the HUD answers exactly four questions, in the order a player
// asks them mid-fight.
//   1. What am I holding, and is it about to go off?      (slots, bottom-centre)
//   2. What happens if I press Braid right now?           (braid name above them)
//   3. How dead am I?                                     (Form arc around the slots)
//   4. What is this region doing to me?                   (pressure meter, top-left)
// Everything else — map, region title, boss bar — is peripheral and dim.

import { G } from '../game/state.js';
import { VIEW_W, VIEW_H, worldToScreen, isFPS, cam } from './camera.js';
import { on } from '../core/events.js';
import { VIRTUES } from '../world/virtues.js';
import { enemyName } from '../game/enemies.js';
import { T, tileIdx } from '../world/gen.js';
import * as Input from '../core/input.js';
import { vcol, glyphOf, drawGlyph, alpha, showGlyphs } from './palette.js';
import { REGIONS } from '../world/regions.js';
import { isOverripe } from '../world/virtues.js';
import { TAU, clamp, lerp } from '../core/math.js';
import * as Settings from '../core/settings.js';
import * as Director from '../game/director.js';

const F = (s, w = '') => `${w} ${s}px "Iowan Old Style", Georgia, serif`.trim();

export function draw(ctx, fps) {
  const p = G.player;
  if (!p) return;

  if (isFPS()) { drawCrosshair(ctx, p); drawHitArcs(ctx, p); }
  drawSlots(ctx, p);
  drawForm(ctx, p);
  drawRegion(ctx);
  drawPressure(ctx);
  drawMinimap(ctx);
  drawBoss(ctx);
  drawHints(ctx, p);
  if (Settings.get('showFps')) drawPerf(ctx, fps);
}

// --- first person: crosshair and damage direction ---------------------------
//
// The crosshair is not decoration here — it is the Draw's entire targeting UI.
// It opens when it is over something you can take, names the virtue, and fills
// as a ring while you drain it.
function drawCrosshair(ctx, p) {
  const cx = VIEW_W / 2, cy = VIEW_H / 2;
  const hit = p.lookHit;
  const drawable = hit ? p.drawableFrom(hit, G.room) : null;
  const drawing = p.drawing;
  const k = drawing ? drawing.t / drawing.need : 0;
  const vid = drawing ? p.drawVirtueOf(drawing) : (drawable ? virtueOfHit(drawable, G.room) : null);
  const col = vid ? vcol(vid) : '#ece4d3';
  const open = (drawable ? 5 : 0) + k * 4;

  ctx.save();
  ctx.lineCap = 'round';
  // drawn twice: a dark backing so it survives a bright floor, then the mark
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? alpha(col, drawable || drawing ? 0.95 : 0.6) : 'rgba(0,0,0,.55)';
    ctx.lineWidth = pass ? 1.7 : 4;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const dx = Math.cos(a), dy = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(cx + dx * (3.5 + open), cy + dy * (3.5 + open));
      ctx.lineTo(cx + dx * (9 + open), cy + dy * (9 + open));
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,.6)';
  ctx.fillRect(cx - 2, cy - 2, 4, 4);
  ctx.fillStyle = alpha(col, 0.95);
  ctx.fillRect(cx - 1, cy - 1, 2, 2);

  if (drawing) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 15, -Math.PI / 2, -Math.PI / 2 + TAU * k);
    ctx.stroke();
  }

  // what am I looking at?
  if (vid) {
    const label = drawable || drawing ? hitLabel(drawing || drawable, G.room) : '';
    ctx.textAlign = 'center';
    drawGlyph(ctx, glyphOf(vid), cx, cy + 42, 6.5, col, 2.2);
    inkText(ctx, VIRTUES[vid].name.toUpperCase(), cx, cy + 72, col, 11);
    if (label) inkText(ctx, label, cx, cy + 89, alpha('#cdc6b7', 0.8), 11);
    ctx.textAlign = 'left';
  } else if (hit && hit.kind === 'enemy' && hit.target.type === 'vainling') {
    ctx.textAlign = 'center';
    inkText(ctx, 'VAINLING — nothing to take', cx, cy + 50, alpha(vcol('voidv'), 0.95), 11);
    inkText(ctx, 'Shift + fire to put something in', cx, cy + 65, alpha('#cdc6b7', 0.8), 11);
    ctx.textAlign = 'left';
  } else if (hit && hit.kind === 'enemy' && hit.target.drained) {
    ctx.textAlign = 'center';
    inkText(ctx, 'hollow — already taken', cx, cy + 50, alpha('#8a8477', 0.9), 11);
    ctx.textAlign = 'left';
  }
  if (!Input.isLocked()) {
    // Two different situations, two different prompts: we can capture the
    // mouse and haven't, or we cannot capture it at all and the player needs to
    // know that moving the mouse and pushing to the edges is how you turn.
    const canLock = Input.lockAvailable();
    const msg = canLock ? 'click to look'
      : (G.time < 12 ? 'move the mouse to look — push to the edges to keep turning' : null);
    if (msg) {
      ctx.textAlign = 'center';
      inkText(ctx, msg, cx, cy - 46,
        alpha('#ece4d3', 0.45 + Math.abs(Math.sin(performance.now() / 500)) * 0.4), 12);
      ctx.textAlign = 'left';
    }
    if (!canLock) drawSteerIndicator(ctx);
  }
}

/**
 * Steering feedback, drawn at the crosshair rather than at the pointer.
 *
 * The OS cursor is hidden in first person, so an indicator sitting where the
 * invisible pointer happens to be would be worse than useless. Instead the
 * centre of the screen grows chevrons on the side you are turning toward, and
 * they lengthen with the turn rate — direction and speed, where you are already
 * looking. Inside the dead zone nothing is drawn, because nothing is happening.
 */
function drawSteerIndicator(ctx) {
  const edge = Settings.get('edgeTurn');
  if (edge <= 0 || !Input.mouse.inside || !Input.isSteering()) return;
  const dead = Input.STEER_DEAD;
  const ramp = v => {
    const k = (Math.abs(v) - dead) / (1 - dead);
    return k <= 0 ? 0 : Math.min(1, k * k * (3 - 2 * Math.min(1, k))) * Math.sign(v);
  };
  const rx = ramp(Input.mouse.nx), ry = ramp(Input.mouse.ny);
  const cx = VIEW_W / 2, cy = VIEW_H / 2;

  ctx.save();
  ctx.lineCap = 'round';
  const pip = (dirX, dirY, amt) => {
    const a = Math.abs(amt);
    if (a < 0.02) return;
    for (let i = 0; i < 3; i++) {
      const off = 26 + i * 9;
      const on = a > i * 0.33;
      ctx.strokeStyle = alpha('#ece4d3', on ? 0.25 + a * 0.5 : 0.08);
      ctx.lineWidth = 2;
      ctx.beginPath();
      const bx = cx + dirX * off, by = cy + dirY * off;
      // a chevron pointing the way the view is swinging
      ctx.moveTo(bx - dirY * 5 - dirX * 3, by + dirX * 5 - dirY * 3);
      ctx.lineTo(bx + dirX * 3, by + dirY * 3);
      ctx.lineTo(bx + dirY * 5 - dirX * 3, by - dirX * 5 - dirY * 3);
      ctx.stroke();
    }
  };
  pip(Math.sign(rx) || 0, 0, rx);
  pip(0, Math.sign(ry) || 0, ry);
  ctx.restore();
}

/** Centre-screen labels sit on top of whatever you are aiming at, so they ink. */
function inkText(ctx, text, x, y, col, size) {
  ctx.font = F(size);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(0,0,0,.72)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = col;
  ctx.fillText(text, x, y);
}

function virtueOfHit(d, room) {
  if (d.kind === 'tile') return d.virtue;
  return d.target.virtue;
}
function hitLabel(d, room) {
  if (d.kind === 'enemy') return enemyName(d.target.type);
  if (d.kind === 'prop') return d.target.kind;
  const t = room.tiles[tileIdx(d.target.tx, d.target.ty)];
  return t === T.WALL ? 'wall' : t === T.HAZARD ? 'hazard' : 'floor';
}

// Where did that come from? Arcs around the crosshair, one per recent hit.
const HITS = [];
on('player:hurt', ({ from }) => {
  const p = G.player;
  if (!p || !from || typeof from !== 'object' || from.x == null) return;
  HITS.push({ ang: Math.atan2(from.y - p.y, from.x - p.x), t: 1.1 });
});
on('room:entered', () => { HITS.length = 0; });

function drawHitArcs(ctx, p) {
  if (!HITS.length) return;
  const cx = VIEW_W / 2, cy = VIEW_H / 2;
  const now = performance.now();
  for (let i = HITS.length - 1; i >= 0; i--) {
    const h = HITS[i];
    h.t -= 1 / 60;
    if (h.t <= 0) { HITS.splice(i, 1); continue; }
    // relative to where the player is facing; 0 = dead ahead
    const rel = h.ang - p.aim;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rel + Math.PI / 2);
    ctx.strokeStyle = alpha('#c04ab0', Math.min(0.85, h.t));
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 72, -Math.PI / 2 - 0.32, -Math.PI / 2 + 0.32);
    ctx.stroke();
    ctx.restore();
  }
}

// --- slots ------------------------------------------------------------------
function drawSlots(ctx, p) {
  const n = p.slotCount;
  const w = 62, gap = 12;
  const totalW = n * w + (n - 1) * gap;
  const x0 = VIEW_W / 2 - totalW / 2;
  const y = VIEW_H - 74;

  // Rooms are taller than the view, so the player can end up standing exactly
  // where the slots are drawn. Fade the panel rather than hide the character.
  let behind = false;
  if (!isFPS()) {
    const ps = worldToScreen(p.x, p.y);
    behind = ps.x > x0 - 40 && ps.x < x0 + totalW + 40 && ps.y > y - 54;
  }
  ctx.save();
  ctx.globalAlpha = behind ? 0.34 : 1;

  for (let i = 0; i < n; i++) {
    const g = p.slots[i];
    const x = x0 + i * (w + gap);
    ctx.save();
    ctx.translate(x + w / 2, y + w / 2);

    // socket
    ctx.strokeStyle = alpha('#ece4d3', g ? 0.55 : 0.22);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.rect(-w / 2, -w / 2, w, w);
    ctx.stroke();

    ctx.fillStyle = alpha('#0b0a10', 0.55);
    ctx.fillRect(-w / 2, -w / 2, w, w);

    if (g) {
      const col = g.soured ? '#6b6b6b' : vcol(g.id);
      const over = isOverripe(g);
      // freshness as a draining bar under the glyph
      ctx.fillStyle = alpha(col, 0.2);
      ctx.fillRect(-w / 2, w / 2 - 7, w, 5);
      ctx.fillStyle = over ? (Math.sin(G.time * 14) > 0 ? '#ffffff' : col) : col;
      ctx.fillRect(-w / 2, w / 2 - 7, w * clamp(g.fresh, 0, 1), 5);

      const pulse = over ? 1 + Math.sin(G.time * 12) * 0.12 : 1;
      ctx.save();
      ctx.scale(pulse, pulse);
      drawGlyph(ctx, glyphOf(g.id), 0, -4, 13, col, 2.4);
      ctx.restore();

      ctx.font = F(9);
      ctx.fillStyle = alpha('#cdc6b7', 0.75);
      ctx.textAlign = 'center';
      ctx.fillText(g.source === 'quick' ? 'QUICK' : 'STILL', 0, w / 2 - 12);
      if (g.soured) {
        ctx.fillStyle = '#e2571f';
        ctx.fillText('CINDER', 0, -w / 2 + 12);
      }
    } else {
      ctx.strokeStyle = alpha('#ece4d3', 0.16);
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }

    // slot numeral + role
    ctx.font = F(9);
    ctx.fillStyle = alpha('#8a8477', 0.9);
    ctx.textAlign = 'center';
    ctx.fillText(i === 0 ? 'I · FORM' : i === 1 ? 'II · PAYLOAD' : 'III', 0, -w / 2 - 6);
    ctx.restore();
  }

  // what Braid does right now
  const braid = p.currentBraid();
  ctx.textAlign = 'center';
  if (braid) {
    ctx.font = F(17);
    ctx.fillStyle = braid.named ? '#e8b32a' : '#ece4d3';
    ctx.fillText(braid.name, VIEW_W / 2, y - 30);
    ctx.font = F(11);
    ctx.fillStyle = alpha('#cdc6b7', 0.75);
    ctx.fillText(braid.note.length > 82 ? braid.note.slice(0, 80) + '…' : braid.note, VIEW_W / 2, y - 14);
  } else {
    ctx.font = F(13);
    ctx.fillStyle = alpha('#8a8477', 0.9);
    ctx.fillText('empty — hold Draw on something that still has a virtue', VIEW_W / 2, y - 20);
  }
  ctx.textAlign = 'left';

  // cooldown pip
  if (p.braidCd > 0) {
    ctx.fillStyle = alpha('#ece4d3', 0.5);
    ctx.fillRect(VIEW_W / 2 - 30, y + 68, 60 * (1 - p.braidCd / 1.1), 2);
  }
  ctx.restore();
}

// --- form (health) ----------------------------------------------------------
function drawForm(ctx, p) {
  const x = 26, y = VIEW_H - 40;
  const w = 190, h = 12;
  ctx.save();
  ctx.fillStyle = alpha('#0b0a10', 0.6);
  ctx.fillRect(x, y, w, h);
  const k = clamp(p.hp / p.hpMax, 0, 1);
  ctx.fillStyle = k > 0.5 ? '#ece4d3' : k > 0.25 ? '#e8b32a' : '#c04ab0';
  ctx.fillRect(x, y, w * k, h);
  if (p.shield > 0) {
    ctx.fillStyle = alpha('#8a63c9', 0.8);
    ctx.fillRect(x, y - 5, w * clamp(p.shield / 40, 0, 1), 3);
  }
  ctx.strokeStyle = alpha('#ece4d3', 0.4);
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.font = F(10);
  ctx.fillStyle = alpha('#cdc6b7', 0.85);
  ctx.fillText(`FORM  ${Math.ceil(p.hp)} / ${p.hpMax}`, x, y - 6);
  ctx.restore();
}

// --- region + pressure ------------------------------------------------------
function drawRegion(ctx) {
  const reg = REGIONS[G.regionId];
  ctx.save();
  ctx.font = F(15);
  ctx.fillStyle = alpha('#ece4d3', 0.8);
  ctx.fillText(reg.name, 26, 32);
  ctx.font = F(10);
  ctx.fillStyle = alpha('#8a8477', 0.9);
  ctx.fillText(reg.subtitle, 26, 47);
  if (G.reckoning > 0) {
    ctx.fillStyle = '#c04ab0';
    ctx.fillText(`RECKONING ${G.reckoning}`, 26, 60);
  }
  ctx.restore();
}

const PRESSURE_LABEL = {
  tide: 'TIDE', heat: 'HEAT', rot: 'ROT', noise: 'NOISE', drift: 'DRIFT',
  tithe: 'TITHED', vain: 'VAIN',
};

function drawPressure(ctx) {
  const pr = G.pressure;
  const label = PRESSURE_LABEL[pr.kind];
  if (!label) return;
  const x = 26, y = 74, w = 150, h = 7;
  let v = 0, col = '#ece4d3', note = '';
  switch (pr.kind) {
    case 'tide': v = pr.tide || 0; col = '#a9c4c9'; note = v > 0.75 ? 'get high' : ''; break;
    case 'heat': v = (pr.heat || 0) / 100; col = '#e2571f'; note = v > 0.8 ? 'draw Ember out of something' : ''; break;
    case 'noise': v = clamp((pr.noise || 0) / 80, 0, 1); col = '#8a63c9'; note = pr.woke ? 'awake' : 'asleep'; break;
    case 'rot': v = clamp((G.room?.rotSeeds?.length || 0) / 8, 0, 1); col = '#8fa43a'; break;
    case 'drift': v = clamp((pr.driftStrength || 0) / 120, 0, 1); col = '#8fd4e8'; break;
    case 'vain': v = 1; col = '#9a9a9a'; note = 'nothing here to draw'; break;
    case 'tithe': v = clamp((pr.banned?.length || 0) / 3, 0, 1); col = '#c04ab0';
      note = (pr.banned || []).join(' · '); break;
  }
  ctx.save();
  ctx.font = F(9);
  ctx.fillStyle = alpha('#8a8477', 0.9);
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = alpha('#0b0a10', 0.6);
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w * v, h);
  if (note) { ctx.fillStyle = alpha(col, 0.9); ctx.fillText(note, x + w + 8, y + 7); }
  ctx.restore();
}

// --- minimap ----------------------------------------------------------------
function drawMinimap(ctx) {
  const map = G.map;
  if (!map) return;
  const cell = 13, pad = 3;
  const rooms = [...map.rooms.values()];
  const minX = Math.min(...rooms.map(r => r.gx)), maxX = Math.max(...rooms.map(r => r.gx));
  const minY = Math.min(...rooms.map(r => r.gy)), maxY = Math.max(...rooms.map(r => r.gy));
  const w = (maxX - minX + 1) * (cell + pad), h = (maxY - minY + 1) * (cell + pad);
  const ox = VIEW_W - w - 22, oy = 24;
  const showAll = G.marks.some(m => m.id === 'cartomancy');

  ctx.save();
  ctx.globalAlpha = 0.9;
  for (const r of rooms) {
    if (!r.visited && !showAll && !adjacentVisited(map, r)) continue;
    const x = ox + (r.gx - minX) * (cell + pad);
    const y = oy + (r.gy - minY) * (cell + pad);
    const isHere = r.key === G.roomKey;
    let col = '#5a564d';
    if (r.visited) col = r.cleared ? '#8a8477' : '#cdc6b7';
    if (showAll || r.visited) {
      if (r.type === 'boss') col = '#c04ab0';
      else if (r.type === 'vein') col = '#e8b32a';
      else if (r.type === 'vault') col = '#8a63c9';
      else if (r.type === 'margin') col = '#35b07a';
    }
    ctx.fillStyle = isHere ? '#ece4d3' : alpha(col, r.visited ? 0.85 : 0.3);
    ctx.fillRect(x, y, cell, cell);
    if (isHere) {
      ctx.strokeStyle = '#ece4d3'; ctx.lineWidth = 1;
      ctx.strokeRect(x - 2, y - 2, cell + 4, cell + 4);
    }
  }
  ctx.restore();
}
function adjacentVisited(map, r) {
  const D = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  for (const [d, on] of Object.entries(r.doors)) {
    if (!on || on === 'secret') continue;
    const [dx, dy] = D[d];
    const o = map.rooms.get(`${r.gx + dx},${r.gy + dy}`);
    if (o?.visited) return true;
  }
  return false;
}

// --- boss -------------------------------------------------------------------
function drawBoss(ctx) {
  const b = G.boss;
  if (!b || b.dead) return;
  const w = 460, x = VIEW_W / 2 - w / 2, y = 26;
  ctx.save();
  ctx.font = F(15);
  ctx.textAlign = 'center';
  ctx.fillStyle = alpha('#ece4d3', 0.92);
  ctx.fillText(b.def.name, VIEW_W / 2, y - 6);
  ctx.fillStyle = alpha('#0b0a10', 0.65);
  ctx.fillRect(x, y, w, 9);
  ctx.fillStyle = b.colour;
  ctx.fillRect(x, y, w * clamp(b.hp / b.hpMax, 0, 1), 9);
  ctx.strokeStyle = alpha('#ece4d3', 0.4);
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, 9);
  // phase pips
  const phases = 2 + (b.type === 'assay' ? 1 : 0);
  for (let i = 1; i < phases; i++) {
    const px = x + w * (1 - i / phases);
    ctx.fillStyle = alpha('#0b0a10', 0.9);
    ctx.fillRect(px - 1, y, 2, 9);
  }
  if (b.vulnerable === false && b.type === 'wader') {
    ctx.font = F(10);
    ctx.fillStyle = alpha('#e8b32a', 0.9);
    ctx.fillText('out of reach — take the Heft out of its legs', VIEW_W / 2, y + 24);
  }
  if (b.type === 'warpweft') {
    ctx.font = F(10);
    ctx.fillStyle = alpha(b.threadCut > 0 ? '#35b07a' : '#e8b32a', 0.9);
    ctx.fillText(b.threadCut > 0 ? 'thread cut — hit them now' : 'cut the thread with an edge (Lance · Ray · Dashcut)', VIEW_W / 2, y + 24);
  }
  ctx.textAlign = 'left';
  ctx.restore();
}

// --- contextual hints -------------------------------------------------------
function drawHints(ctx, p) {
  const room = G.room;
  ctx.save();
  ctx.font = F(11);
  ctx.textAlign = 'center';

  // the director, made visible
  const d = G.director;
  if (d && d.saturationLevel > 0.05) {
    const fav = Director.favourite(d);
    ctx.fillStyle = alpha(vcol(fav), 0.75);
    ctx.fillText(`the Vain is learning your ${fav.toUpperCase()}`, VIEW_W / 2, VIEW_H - 96);
  }

  if (room && !room.cleared && (room.type === 'fight' || room.type === 'vault')) {
    const n = G.enemies.filter(e => !e.dead && !e.isBoss).length;
    if (n > 0) {
      ctx.fillStyle = alpha('#8a8477', 0.8);
      ctx.fillText(`${n} left`, VIEW_W - 60, VIEW_H - 26);
    }
  } else if (room && room.cleared && !room.exit) {
    ctx.fillStyle = alpha('#8a8477', 0.75);
    ctx.fillText('the doors are open', VIEW_W / 2, VIEW_H - 96);
  }
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawPerf(ctx, fps) {
  ctx.save();
  ctx.font = '10px ui-monospace, monospace';
  ctx.fillStyle = alpha('#8a8477', 0.8);
  ctx.fillText(`${fps | 0} fps · ${G.enemies.length}e ${G.shots.length}s ${G.zones.length}z`, VIEW_W - 168, VIEW_H - 10);
  ctx.restore();
}
