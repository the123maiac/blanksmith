// The cutscene overlay: letterbox, chapter card, dialogue, skip prompt.
//
// Drawn on the same 2D canvas as the HUD, after the world and after the post
// pass, so a cutscene looks like the game with the furniture taken out rather
// than like a different program.

import * as Cut from '../game/cutscene.js';
import { VIEW_W, VIEW_H } from './camera.js';
import { alpha } from './palette.js';
import { clamp } from '../core/math.js';

const F = (s, w = '') => `${w} ${s}px "Iowan Old Style", Georgia, serif`.trim();
const BAR = 0.115;             // letterbox height, fraction of the view

export function draw(ctx) {
  if (!Cut.active()) return;
  const t = Cut.elapsed();
  const p = Cut.progress();

  // The bars slide in over the first third of a second and out at the end.
  const inK = clamp(t / 0.35, 0, 1);
  const outK = clamp((1 - p) / 0.06, 0, 1);
  const h = VIEW_H * BAR * Math.min(inK, outK);
  ctx.save();
  ctx.fillStyle = '#07070b';
  ctx.fillRect(0, 0, VIEW_W, h);
  ctx.fillRect(0, VIEW_H - h, VIEW_W, h);

  // A hairline of chalk on the inner edge — the ledger rule again.
  ctx.fillStyle = alpha('#ece4d3', 0.16);
  ctx.fillRect(0, h - 1, VIEW_W, 1);
  ctx.fillRect(0, VIEW_H - h, VIEW_W, 1);

  drawCard(ctx, t, h);
  drawLine(ctx, h);
  drawSkip(ctx, t, h);
  ctx.restore();
}

/** The chapter card: region name and subtitle, held for the first few seconds. */
function drawCard(ctx, t, h) {
  const title = Cut.sceneTitle();
  if (!title) return;
  const k = clamp(t / 0.8, 0, 1) * clamp((4.6 - t) / 0.9, 0, 1);
  if (k <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = k;
  ctx.textAlign = 'left';
  ctx.font = F(30);
  ctx.fillStyle = '#ece4d3';
  ctx.fillText(title.toUpperCase(), 64, VIEW_H * 0.42);
  const card = Cut.sceneCard();
  if (card) {
    ctx.font = F(13);
    ctx.fillStyle = alpha('#cdc6b7', 0.85);
    ctx.fillText(card, 64, VIEW_H * 0.42 + 24);
  }
  // a rule that draws itself in
  ctx.strokeStyle = alpha('#ece4d3', 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, VIEW_H * 0.42 + 40);
  ctx.lineTo(64 + 300 * clamp(t / 1.4, 0, 1), VIEW_H * 0.42 + 40);
  ctx.stroke();
  ctx.restore();
}

/** Subtitles, in the lower bar, with the speaker named above them. */
function drawLine(ctx, h) {
  const line = Cut.currentLine();
  if (!line) return;
  const y = VIEW_H - h - 40;
  ctx.save();
  ctx.textAlign = 'center';
  if (line.who) {
    ctx.font = F(10);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.strokeText(line.who, VIEW_W / 2, y - 27);
    ctx.fillStyle = alpha('#b0309b', 1);
    ctx.fillText(line.who, VIEW_W / 2, y - 27);
  }
  ctx.font = F(16);
  const text = line.text;
  // wrap to a comfortable measure
  const max = VIEW_W * 0.72;
  const words = text.split(' ');
  const rows = [];
  let row = '';
  for (const w of words) {
    const test = row ? row + ' ' + w : w;
    if (ctx.measureText(test).width > max && row) { rows.push(row); row = w; }
    else row = test;
  }
  if (row) rows.push(row);
  rows.forEach((r, i) => {
    const ry = y + i * 21;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.strokeText(r, VIEW_W / 2, ry);
    ctx.fillStyle = '#ece4d3';
    ctx.fillText(r, VIEW_W / 2, ry);
  });
  ctx.restore();
}

function drawSkip(ctx, t, h) {
  if (t < 1.1) return;
  ctx.save();
  ctx.textAlign = 'right';
  ctx.font = F(11);
  ctx.fillStyle = alpha('#8a8477', 0.85);
  ctx.fillText('any key — skip', VIEW_W - 24, VIEW_H - h / 2 + 4);
  // a thin progress rule along the bottom bar
  ctx.fillStyle = alpha('#ece4d3', 0.22);
  ctx.fillRect(0, VIEW_H - 2, VIEW_W * Cut.progress(), 2);
  ctx.restore();
}
