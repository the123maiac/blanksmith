// WORLD RENDERER
//
// Art direction: *chalk on ink*. Everything is drawn as if someone recorded it
// in a ledger — flat fills, hand-cut outlines, a paper grain over the top. The
// rule the whole look serves is legibility: a tile that still holds a virtue is
// visibly marked, a tile that has been drained is visibly hatched out, and a
// hazard never shares a colour with a floor you can stand on.

import { G } from '../game/state.js';
import {
  TS, T, RW, RH, ROOM_W, ROOM_H, tileIdx, vFromIndex,
} from '../world/gen.js';
import { REGIONS } from '../world/regions.js';
import { vcol, glyphOf, drawGlyph, alpha, mix, showGlyphs, paper, inkc } from './palette.js';
import { cam, VIEW_W, VIEW_H, visible } from './camera.js';
import * as P from './particles.js';
import * as Enemies from '../game/enemies.js';
import { drawPlayer } from '../game/player.js';
import * as Settings from '../core/settings.js';
import { TAU, clamp, lerp } from '../core/math.js';

// Deterministic per-tile jitter so the "hand-drawn" wobble does not crawl.
const jitter = (i, k) => ((Math.imul(i + k * 7919, 2654435761) >>> 16) % 1000) / 1000;

let grainCanvas = null;
function buildGrain() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 46;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 22;
  }
  g.putImageData(img, 0, 0);
  grainCanvas = c;
}

export function drawWorld(ctx) {
  const room = G.room;
  if (!room) return;
  const reg = REGIONS[G.regionId];
  const pal = reg.palette;

  ctx.fillStyle = pal.deep;
  ctx.fillRect(0, 0, ROOM_W, ROOM_H);

  drawTiles(ctx, room, pal);
  drawRotSeeds(ctx, room);
  drawProps(ctx, room);
  drawLock(ctx, room);
  drawExit(ctx, room);
  drawPickups(ctx);
  drawZones(ctx);
  drawShots(ctx);

  Enemies.draw(ctx);
  if (G.player && !G.player.dead) drawPlayer(ctx, G.player);

  P.draw(ctx);
  P.drawText(ctx);

  drawPressureOverlay(ctx, reg);
}

// ---------------------------------------------------------------------------
function drawTiles(ctx, room, pal) {
  const x0 = Math.max(0, Math.floor((cam.x - VIEW_W / 2 / cam.zoom) / TS) - 1);
  const x1 = Math.min(RW - 1, Math.ceil((cam.x + VIEW_W / 2 / cam.zoom) / TS) + 1);
  const y0 = Math.max(0, Math.floor((cam.y - VIEW_H / 2 / cam.zoom) / TS) - 1);
  const y1 = Math.min(RH - 1, Math.ceil((cam.y + VIEW_H / 2 / cam.zoom) / TS) + 1);
  const t = G.time;

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const i = tileIdx(tx, ty);
      const type = room.tiles[i];
      const x = tx * TS, y = ty * TS;
      const j = jitter(i, 1);

      switch (type) {
        case T.FLOOR:
        case T.DOOR:
          ctx.fillStyle = j > 0.5 ? pal.floor : pal.floor2;
          ctx.fillRect(x, y, TS, TS);
          if (j > 0.93) {
            ctx.fillStyle = alpha(pal.wall, 0.25);
            ctx.fillRect(x + 4 + j * 10, y + 3 + jitter(i, 3) * 14, 2, 2);
          }
          break;

        case T.DRIFT: {
          ctx.fillStyle = mix(pal.floor2, pal.deep, 0.35);
          ctx.fillRect(x, y, TS, TS);
          const a = G.pressure.driftAng || 0;
          const ph = (t * 0.6 + j) % 1;
          ctx.strokeStyle = alpha(pal.accent, 0.32);
          ctx.lineWidth = 1;
          ctx.beginPath();
          const cxp = x + TS / 2 + Math.cos(a) * (ph - 0.5) * TS;
          const cyp = y + TS / 2 + Math.sin(a) * (ph - 0.5) * TS;
          ctx.moveTo(cxp, cyp);
          ctx.lineTo(cxp + Math.cos(a) * 7, cyp + Math.sin(a) * 7);
          ctx.stroke();
          break;
        }

        case T.WALL: {
          ctx.fillStyle = pal.wall;
          ctx.fillRect(x, y, TS, TS);
          // An ink line wherever a wall meets something walkable. This one
          // detail is what stops a room reading as a beige smear.
          ctx.strokeStyle = alpha('#000000', 0.55);
          ctx.lineWidth = 2;
          ctx.beginPath();
          const solidN = ty > 0 && room.tiles[tileIdx(tx, ty - 1)] === T.WALL;
          const solidS = ty < RH - 1 && room.tiles[tileIdx(tx, ty + 1)] === T.WALL;
          const solidW = tx > 0 && room.tiles[tileIdx(tx - 1, ty)] === T.WALL;
          const solidE = tx < RW - 1 && room.tiles[tileIdx(tx + 1, ty)] === T.WALL;
          if (!solidN) { ctx.moveTo(x, y + 1); ctx.lineTo(x + TS, y + 1); }
          if (!solidS) { ctx.moveTo(x, y + TS - 1); ctx.lineTo(x + TS, y + TS - 1); }
          if (!solidW) { ctx.moveTo(x + 1, y); ctx.lineTo(x + 1, y + TS); }
          if (!solidE) { ctx.moveTo(x + TS - 1, y); ctx.lineTo(x + TS - 1, y + TS); }
          ctx.stroke();
          if (!solidN) {
            ctx.fillStyle = alpha('#ffffff', 0.12);
            ctx.fillRect(x, y + 2, TS, 3);
          }
          break;
        }

        case T.PIT: {
          ctx.fillStyle = pal.deep;
          ctx.fillRect(x, y, TS, TS);
          ctx.strokeStyle = alpha('#000', 0.5);
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let k = 0; k < 3; k++) {
            ctx.moveTo(x, y + k * 8 + 4);
            ctx.lineTo(x + TS, y + k * 8 + 4 - 6);
          }
          ctx.stroke();
          break;
        }

        case T.HAZARD: {
          const pulse = 0.55 + Math.sin(t * 3 + j * 6) * 0.2;
          ctx.fillStyle = alpha(pal.accent, pulse * 0.55);
          ctx.fillRect(x, y, TS, TS);
          ctx.fillStyle = alpha(pal.accent, pulse);
          ctx.fillRect(x + 3 + j * 4, y + 3 + jitter(i, 5) * 6, TS - 8, TS - 10);
          break;
        }

        case T.EXIT: {
          ctx.fillStyle = pal.floor;
          ctx.fillRect(x, y, TS, TS);
          break;
        }
      }

      // What is still worth taking out of this tile.
      const v = vFromIndex(room.virt[i]);
      if (v && showGlyphs() && type !== T.PIT) {
        drawGlyph(ctx, glyphOf(v), x + TS / 2, y + TS / 2, 4.5,
          alpha(vcol(v), type === T.WALL ? 0.5 : 0.34), 1.2);
      } else if (v && type !== T.PIT) {
        ctx.fillStyle = alpha(vcol(v), 0.28);
        ctx.beginPath(); ctx.arc(x + TS / 2, y + TS / 2, 3, 0, TAU); ctx.fill();
      }
      // Drained: hatched out, like a struck-through ledger line.
      if (room.vain[i]) {
        ctx.strokeStyle = alpha('#000', 0.22);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + TS - 2); ctx.lineTo(x + TS - 2, y + 2);
        ctx.stroke();
      }
    }
  }
}

function drawRotSeeds(ctx, room) {
  if (!room.rotSeeds) return;
  for (const s of room.rotSeeds) {
    const k = s.t / s.mature;
    ctx.strokeStyle = alpha(vcol('rot'), 0.4 + k * 0.5);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(s.x, s.y, 4 + k * 10, 0, TAU); ctx.stroke();
  }
}

// --- props ------------------------------------------------------------------
const PROP_SHAPES = {
  cairn: (ctx, p) => { for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, 4 - i * 6, 9 - i * 2, 4, 0, 0, TAU); ctx.fill(); ctx.stroke(); } },
  kettle: (ctx, p) => { ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(6, -6); ctx.lineTo(12, -10); ctx.stroke(); },
  stake: (ctx) => { ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(0, -12); ctx.moveTo(-5, -4); ctx.lineTo(5, -8); ctx.stroke(); },
  shell: (ctx) => { ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(i * 4, -8); ctx.stroke(); } },
  loom: (ctx) => { ctx.strokeRect(-10, -11, 20, 22); for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 6, -11); ctx.lineTo(i * 6, 11); ctx.stroke(); } },
  brazier: (ctx) => { ctx.beginPath(); ctx.moveTo(-9, 10); ctx.lineTo(-6, -4); ctx.lineTo(6, -4); ctx.lineTo(9, 10); ctx.closePath(); ctx.fill(); ctx.stroke(); },
  spindle: (ctx) => { ctx.beginPath(); ctx.ellipse(0, 0, 5, 12, 0, 0, TAU); ctx.fill(); ctx.stroke(); },
  bobbin: (ctx) => { ctx.strokeRect(-6, -9, 12, 18); ctx.beginPath(); ctx.moveTo(-9, -9); ctx.lineTo(9, -9); ctx.moveTo(-9, 9); ctx.lineTo(9, 9); ctx.stroke(); },
  fruitbody: (ctx) => { ctx.beginPath(); ctx.arc(0, -4, 9, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 10); ctx.stroke(); },
  gullet: (ctx) => { ctx.beginPath(); ctx.ellipse(0, 0, 10, 7, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, 4, 3, 0, 0, TAU); ctx.stroke(); },
  stump: (ctx) => { ctx.beginPath(); ctx.ellipse(0, 0, 10, 6, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, 5, 3, 0, 0, TAU); ctx.stroke(); },
  midden: (ctx) => { for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc((i - 1.5) * 5, (i % 2) * 4 - 2, 4, 0, TAU); ctx.fill(); ctx.stroke(); } },
  stack: (ctx) => { for (let i = 0; i < 4; i++) { ctx.strokeRect(-9 + i, -10 + i * 5, 18 - i * 2, 4); } },
  lectern: (ctx) => { ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(10, -10); ctx.lineTo(10, -2); ctx.lineTo(-10, 2); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, 11); ctx.stroke(); },
  bell: (ctx) => { ctx.beginPath(); ctx.moveTo(-8, 8); ctx.quadraticCurveTo(0, -14, 8, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); },
  candle: (ctx) => { ctx.strokeRect(-3, -6, 6, 16); ctx.beginPath(); ctx.ellipse(0, -10, 3, 5, 0, 0, TAU); ctx.fill(); ctx.stroke(); },
  pane: (ctx) => { ctx.strokeRect(-9, -11, 18, 22); ctx.beginPath(); ctx.moveTo(-9, -11); ctx.lineTo(9, 11); ctx.stroke(); },
  weathervane: (ctx) => { ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, -10); ctx.moveTo(-8, -6); ctx.lineTo(8, -10); ctx.lineTo(2, -3); ctx.stroke(); },
  anchorstone: (ctx) => { ctx.beginPath(); ctx.moveTo(-9, 8); ctx.lineTo(-5, -8); ctx.lineTo(7, -6); ctx.lineTo(9, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); },
  chime: (ctx) => { for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 5, -10); ctx.lineTo(i * 5, 4 + Math.abs(i) * 4); ctx.stroke(); } },
  balance: (ctx) => { ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, -8); ctx.moveTo(-10, -8); ctx.lineTo(10, -8); ctx.stroke(); for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 10, -4, 4, 0, Math.PI); ctx.stroke(); } },
  ledgerstone: (ctx) => { ctx.strokeRect(-8, -11, 16, 22); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-5, -7 + i * 5); ctx.lineTo(5, -7 + i * 5); ctx.stroke(); } },
  stamp: (ctx) => { ctx.beginPath(); ctx.arc(0, -2, 7, 0, TAU); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, 12); ctx.stroke(); },
  coffer: (ctx) => { ctx.strokeRect(-10, -6, 20, 14); ctx.beginPath(); ctx.moveTo(-10, -6); ctx.quadraticCurveTo(0, -16, 10, -6); ctx.stroke(); },
};

function drawProps(ctx, room) {
  for (const p of room.props) {
    if (p.eaten) continue;
    if (!visible(p.x, p.y, 40)) continue;
    const col = p.drained ? '#6f6a5d' : vcol(p.virtue);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath(); ctx.ellipse(0, 9, 9, 3.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = col;
    ctx.fillStyle = alpha(col, p.drained ? 0.05 : 0.18);
    ctx.lineWidth = p.drained ? 1.2 : 2;
    if (!p.drained) {
      const glow = 0.25 + Math.sin(G.time * 2 + p.wob) * 0.12;
      ctx.shadowColor = alpha(col, glow); ctx.shadowBlur = 10;
    }
    (PROP_SHAPES[p.kind] || PROP_SHAPES.cairn)(ctx, p);
    ctx.shadowBlur = 0;
    if (p.drained) {
      ctx.strokeStyle = alpha('#000', 0.4);
      ctx.beginPath(); ctx.moveTo(-11, 9); ctx.lineTo(11, -11); ctx.stroke();
    } else if (showGlyphs()) {
      drawGlyph(ctx, glyphOf(p.virtue), 0, -17, 4, alpha(col, 0.85), 1.4);
    }
    ctx.restore();
  }
}

function drawLock(ctx, room) {
  const l = room.lock;
  if (!l) return;
  const col = vcol(l.virtue);
  ctx.save();
  ctx.translate(l.x, l.y);
  ctx.strokeStyle = l.open ? '#6f6a5d' : col;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.stroke();
  if (!l.open) {
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = -G.time * 20;
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    drawGlyph(ctx, glyphOf(l.virtue), 0, 0, 8, col, 2);
    ctx.fillStyle = alpha('#cdc6b7', 0.8);
    ctx.font = '11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('set this virtue', 0, 40);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

function drawExit(ctx, room) {
  if (!room.exit) return;
  const { x, y } = room.exit;
  const t = G.time;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = alpha('#ece4d3', 0.7 - i * 0.2);
    ctx.lineWidth = 2;
    const r = 14 + i * 9 + Math.sin(t * 2 + i) * 3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  }
  ctx.fillStyle = '#08070c';
  ctx.beginPath(); ctx.arc(x, y, 12, 0, TAU); ctx.fill();
  ctx.fillStyle = alpha('#cdc6b7', 0.9);
  ctx.font = '12px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('down', x, y + 44);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawPickups(ctx) {
  for (const p of G.pickups) {
    const t = G.time * 3 + p.x;
    const y = p.y + Math.sin(t) * 2;
    const c = vcol(p.virtue);
    ctx.save();
    ctx.globalAlpha = p.life < 3 ? 0.35 + Math.abs(Math.sin(p.life * 8)) * 0.65 : 1;
    ctx.shadowColor = c; ctx.shadowBlur = 12;
    drawGlyph(ctx, glyphOf(p.virtue), p.x, y, 6, c, 2);
    ctx.shadowBlur = 0;
    ctx.restore();
  }
}

function drawZones(ctx) {
  for (const z of G.zones) {
    const k = clamp(z.life / z.max, 0, 1);
    const r = z.cur ?? z.r;
    ctx.save();
    if (z.maxR <= 14) {
      // Small persistent zones are threads and embers, not shockwaves: draw
      // them as a soft mark on the floor so they read as terrain, not as an attack.
      ctx.fillStyle = alpha(z.col, 0.5 * k + 0.15);
      ctx.beginPath(); ctx.arc(z.x, z.y, r * 0.9, 0, TAU); ctx.fill();
      ctx.fillStyle = alpha(z.col, 0.14);
      ctx.beginPath(); ctx.arc(z.x, z.y, r * 1.7, 0, TAU); ctx.fill();
    } else if (z.ground) {
      ctx.fillStyle = alpha(z.col, 0.16 * k + 0.06);
      ctx.beginPath(); ctx.arc(z.x, z.y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = alpha(z.col, 0.5 * k);
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = Settings.get('flash') > 0.05 ? 'lighter' : 'source-over';
      ctx.strokeStyle = alpha(z.col, 0.65 * k + 0.15);
      ctx.lineWidth = z.implode ? 3 : 4 * k + 1;
      ctx.beginPath(); ctx.arc(z.x, z.y, Math.max(1, r), 0, TAU); ctx.stroke();
      if (z.owner === 'enemy') {
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = alpha('#ffffff', 0.35 * k);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }
}

function drawShots(ctx) {
  for (const s of G.shots) {
    ctx.save();
    const ang = Math.atan2(s.vy, s.vx);
    ctx.translate(s.x, s.y);
    ctx.rotate(ang);
    if (s.long) {
      ctx.strokeStyle = s.col;
      ctx.lineWidth = s.r * 0.9;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-s.r * 2.6, 0); ctx.lineTo(s.r * 1.6, 0); ctx.stroke();
    } else {
      ctx.fillStyle = s.col;
      ctx.beginPath(); ctx.ellipse(0, 0, s.r * 1.3, s.r * 0.9, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = alpha('#000', 0.35); ctx.lineWidth = 1; ctx.stroke();
    }
    if (s.owner === 'enemy') {
      ctx.strokeStyle = alpha('#ffffff', 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, s.r + 2.5, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
}

// --- per-region overlay -----------------------------------------------------
function drawPressureOverlay(ctx, reg) {
  const pr = G.pressure;
  if (pr.kind === 'tide' && pr.tideLine != null) {
    const y = pr.tideLine;
    ctx.save();
    ctx.fillStyle = alpha('#5d6b70', 0.34);
    ctx.fillRect(0, y, ROOM_W, ROOM_H - y);
    ctx.strokeStyle = alpha('#a9c4c9', 0.8);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= ROOM_W; x += 16) {
      const yy = y + Math.sin(x * 0.03 + G.time * 2) * 4;
      x ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy);
    }
    ctx.stroke();
    ctx.restore();
  }
  if (pr.kind === 'rot') {
    // nothing extra: the rot is in the tiles
  }
}

// --- screen-space passes ----------------------------------------------------
export function drawPost(ctx) {
  const grainAmt = Settings.get('grain');
  if (grainAmt > 0.02) {
    if (!grainCanvas) buildGrain();
    ctx.save();
    ctx.globalAlpha = grainAmt * 0.5;
    const pat = ctx.createPattern(grainCanvas, 'repeat');
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }

  // vignette
  const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.85);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // heat haze
  if (G.pressure.kind === 'heat' && G.pressure.heat > 40) {
    const k = (G.pressure.heat - 40) / 60;
    ctx.fillStyle = alpha('#e2571f', k * 0.22);
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // near death
  if (G.player && G.player.hp / G.player.hpMax < 0.28) {
    const k = 1 - (G.player.hp / G.player.hpMax) / 0.28;
    ctx.strokeStyle = alpha('#c04ab0', 0.25 + Math.abs(Math.sin(G.time * 3)) * 0.35 * k);
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, VIEW_W, VIEW_H);
  }
  if (cam.flash > 0.01) {
    ctx.fillStyle = alpha(cam.flashColour, Math.min(0.6, cam.flash * 0.6));
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}
