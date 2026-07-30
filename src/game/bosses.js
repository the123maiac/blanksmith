// BOSSES
//
// Each boss is an argument about the Draw, not a bag of hit points:
//
//   The Long Wader  you cannot reach it — you have to take the Heft out of its legs
//   Warp & Weft     two bodies, one thread; damage moves along the thread unless you cut it
//   The Gnawmother  eats the arena you are standing on, then gives it back
//   The Index       immune to every braid it has already written down
//   Sirocco         the floor has no weight; you must spend Heft to stand still
//   The Assay       deletes a virtue from existence at every phase change
//   The First Blank uses your own build, at your own freshness

import { G } from './state.js';
import * as Combat from './combat.js';
import * as Enemies from './enemies.js';
import * as P from '../render/particles.js';
import * as Cam from '../render/camera.js';
import * as Sfx from '../audio/sfx.js';
import { vcol, glyphOf, drawGlyph, alpha } from '../render/palette.js';
import { TS, T, tileIdx, inBounds, solidPx, RW, RH, ROOM_W, ROOM_H } from '../world/gen.js';
import { TAU, dist, clamp, damp, lerp } from '../core/math.js';
import { resolve, braidName } from '../world/braids.js';
import { makeGrain, VIRTUE_IDS } from '../world/virtues.js';
import { emit } from '../core/events.js';

const px = e => Combat.pan(e.x);
const toP = e => Math.atan2(G.player.y - e.y, G.player.x - e.x);
const distP = e => dist(e.x, e.y, G.player.x, G.player.y);

export const BOSSES = {
  // -------------------------------------------------------------------------
  wader: {
    name: 'The Long Wader', title: 'that which is still waiting for the fish',
    hp: 620, r: 26, colour: '#cbbfa4', virtue: 'heft', theme: 'chalk',
    codex: 'It has stood in the Shallows since before the Tithe, waiting for a tide that was itemised and carried away. Its body is above the weather. Only the legs are down here with you.',
    init(b) {
      b.legs = [];
      growLegs(b);
      b.down = 0; b.t = 0; b.phase = 1; b.vulnerable = false;
    },
    think(b, dt) {
      b.t += dt;
      b.legs = b.legs.filter(l => !l.dead);
      // A leg counts as gone if it is dead *or* if you took its Heft out — which
      // is faster, cheaper, and leaves you holding the Heft.
      const standing = b.legs.filter(l => !l.drained);
      // Body only lands when it runs out of legs to stand on.
      if (standing.length <= 1 && b.down <= 0) {
        b.down = 6.5;
        Sfx.play('boss_slam'); Cam.shake(14);
        P.burst(b.x, b.y, 40, b.colour, { speed: 240, life: 0.9 });
        for (const l of b.legs) Combat.kill(l, { from: b });
        b.legs = [];
      }
      if (b.down > 0) {
        b.down -= dt;
        b.vulnerable = true;
        // thrashing beak
        if (b.t % 1.2 < dt) Combat.enemyShot(b, toP(b), 320, 12, { col: b.colour, long: true });
        steerBoss(b, G.player.x, G.player.y, 60, dt);
        if (b.down <= 0) { Cam.shake(8); b.y = ROOM_H / 2; growLegs(b); }
        return;
      }
      b.vulnerable = false;
      b.x = damp(b.x, ROOM_W / 2, 1.2, dt);
      b.y = damp(b.y, ROOM_H / 2 - 40, 1.2, dt);

      // legs stomp where you are going, not where you are
      b.stompT = (b.stompT || 0) + dt;
      if (b.stompT > (b.phase > 1 ? 1.5 : 2.2)) {
        b.stompT = 0;
        const leg = standing[Math.floor(Math.random() * standing.length)] || b.legs[0];
        const lead = 0.45;
        const tx = G.player.x + G.player.vx * lead, ty = G.player.y + G.player.vy * lead;
        leg.wind = 0.85; leg.tx = tx; leg.ty = ty;
        Sfx.play('boss_tell', { pan: px(b) });
      }
      for (const l of b.legs) {
        if (l.wind > 0) {
          l.wind -= dt;
          if (l.wind <= 0) {
            l.x = l.tx; l.y = l.ty;
            Combat.enemyZone(b, l.x, l.y, 64, 16, 0.45, b.colour);
            Sfx.play('boss_slam', { pan: Combat.pan(l.x) });
          }
        }
      }
      if (b.hp < b.hpMax * 0.5 && b.phase === 1) {
        b.phase = 2;
        emit('boss:phase', { boss: b, phase: 2 });
        for (let i = 0; i < 3; i++) Enemies.spawn('choir', b.x + (i - 1) * 60, b.y + 40, { groupId: 99 });
      }
    },
    draw(ctx, b) {
      // limbs reaching down out of weather you cannot see
      for (const l of b.legs) {
        if (l.dead) continue;
        ctx.save();
        ctx.strokeStyle = l.drained ? '#6f6a5d' : b.colour;
        ctx.lineWidth = l.drained ? 2 : 4;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y - 30);
        ctx.quadraticCurveTo((b.x + l.x) / 2, (b.y + l.y) / 2 - 60, l.x, l.y);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(b.x, b.y - (b.down > 0 ? 0 : 46));
      ctx.globalAlpha = b.down > 0 ? 1 : 0.45;
      ctx.strokeStyle = b.colour; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, 34, 22, 0, 0, TAU);
      ctx.fillStyle = alpha('#5d6b70', 0.5); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(20, -6); ctx.lineTo(58, 6); ctx.stroke();  // beak
      ctx.restore();
    },
  },

  // -------------------------------------------------------------------------
  warpweft: {
    name: 'Warp & Weft', title: 'the pair that share one thread',
    hp: 720, r: 18, colour: '#e2571f', virtue: 'ember', theme: 'emberloom',
    codex: 'Two shuttles and the line between them. Damage runs along the thread and is divided, which is generous of them and inconvenient for you. Cut the thread and neither can carry the other.',
    init(b) {
      b.twin = { x: b.x + 160, y: b.y, vx: 0, vy: 0, r: 16 };
      b.threadCut = 0; b.t = 0; b.phase = 1;
      b.sweep = 0;
    },
    think(b, dt) {
      b.t += dt;
      const tw = b.twin;
      const ang = b.t * (b.phase > 1 ? 1.5 : 0.9);
      const cx = ROOM_W / 2, cy = ROOM_H / 2;
      const rad = 150 + Math.sin(b.t * 0.7) * 50;
      b.x = damp(b.x, cx + Math.cos(ang) * rad, 3, dt);
      b.y = damp(b.y, cy + Math.sin(ang) * rad * 0.7, 3, dt);
      tw.x = damp(tw.x, cx + Math.cos(ang + Math.PI) * rad, 3, dt);
      tw.y = damp(tw.y, cy + Math.sin(ang + Math.PI) * rad * 0.7, 3, dt);

      b.threadCut = Math.max(0, b.threadCut - dt);

      // Cutting the thread is a real interaction: any *edge-shaped* Form
      // (Lance, Ray, Dashcut) that crosses the line between them severs it and
      // opens the only window in which they take full damage.
      if (b.threadCut <= 0) {
        const cutters = G.shots.filter(s => s.owner === 'player' &&
          (s.form === 'lance' || s.form === 'ray' || s.form === 'dashcut'));
        const dashCrosses = G.player.dash?.cut &&
          distToSeg(G.player.x, G.player.y, b.x, b.y, tw.x, tw.y) < 14;
        const shotCrosses = cutters.some(s => distToSeg(s.x, s.y, b.x, b.y, tw.x, tw.y) < 14);
        const rayCrosses = G.player.ray &&
          segsCross(G.player.x, G.player.y, G.player.ray.x2, G.player.ray.y2, b.x, b.y, tw.x, tw.y);
        if (dashCrosses || shotCrosses || rayCrosses) {
          b.threadCut = 5;
          Sfx.play('shatter'); Cam.shake(9);
          P.shards((b.x + tw.x) / 2, (b.y + tw.y) / 2, 22, vcol('ember'));
          P.floatText(b.x, b.y - 30, 'thread cut', vcol('edge'), 14, 1.4);
        }
      }

      // The thread itself burns anything it sweeps across.
      if (b.threadCut <= 0) {
        const d = distToSeg(G.player.x, G.player.y, b.x, b.y, tw.x, tw.y);
        if (d < 10) Combat.hurtPlayer(16 * dt * 8, { from: b });
        if (Math.random() < dt * 20) {
          const k = Math.random();
          P.spawn({
            x: lerp(b.x, tw.x, k), y: lerp(b.y, tw.y, k),
            vx: 0, vy: -10, life: 0.3, size: 2.5, col: vcol('ember'),
          });
        }
      }
      // bobbin volleys
      b.fireT = (b.fireT || 0) + dt;
      if (b.fireT > (b.phase > 1 ? 1.1 : 1.8)) {
        b.fireT = 0;
        for (const src of [b, tw]) {
          const a = Math.atan2(G.player.y - src.y, G.player.x - src.x);
          for (let i = -1; i <= 1; i++) {
            Combat.spawnShot({
              owner: 'enemy', from: b, x: src.x, y: src.y,
              vx: Math.cos(a + i * 0.26) * 300, vy: Math.sin(a + i * 0.26) * 300,
              r: 7, life: 2.4, dmg: 11, col: vcol('ember'), pcol: vcol('ember'),
            });
          }
        }
        Sfx.play('boss_tell', { pan: px(b) });
      }
      if (b.hp < b.hpMax * 0.5 && b.phase === 1) {
        b.phase = 2;
        emit('boss:phase', { boss: b, phase: 2 });
        Cam.shake(10);
        for (let i = 0; i < 2; i++) Enemies.spawn('warpling', b.x, b.y);
      }
    },
    damageMul(b) { return b.threadCut > 0 ? 1.35 : 0.4; },
    draw(ctx, b) {
      const tw = b.twin;
      if (b.threadCut <= 0) {
        ctx.save();
        ctx.strokeStyle = vcol('ember'); ctx.lineWidth = 3;
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(tw.x, tw.y); ctx.stroke();
        ctx.restore();
      } else {
        ctx.strokeStyle = alpha('#6b6b6b', 0.5); ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 8]);
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(tw.x, tw.y); ctx.stroke();
        ctx.setLineDash([]);
      }
      for (const s of [b, tw]) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(Math.atan2(tw.y - b.y, tw.x - b.x) + (s === b ? 0 : Math.PI));
        ctx.strokeStyle = b.colour; ctx.lineWidth = 3;
        ctx.fillStyle = alpha('#5d2d1d', 0.8);
        ctx.beginPath();
        ctx.moveTo(20, 0); ctx.lineTo(-6, 12); ctx.lineTo(-14, 0); ctx.lineTo(-6, -12);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    },
  },

  // -------------------------------------------------------------------------
  gnawmother: {
    name: 'The Gnawmother', title: 'she who is still finishing the last age',
    hp: 900, r: 30, colour: '#8fa43a', virtue: 'rot', theme: 'gnaw',
    codex: 'She does not chase. She removes the places you could have stood. Everything she swallows comes back up eventually, including the parts of the room you liked.',
    init(b) { b.t = 0; b.phase = 1; b.eaten = []; b.spew = 0; },
    think(b, dt) {
      b.t += dt;
      steerBoss(b, G.player.x, G.player.y, b.phase > 1 ? 74 : 52, dt);

      // She eats the floor. The arena gets smaller and more honest.
      b.eatT = (b.eatT || 0) + dt;
      if (b.eatT > 0.5) {
        b.eatT = 0;
        const tx = Math.floor(b.x / TS), ty = Math.floor(b.y / TS);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = tx + dx, y = ty + dy;
          if (!inBounds(x, y)) continue;
          const j = tileIdx(x, y);
          const t = G.room.tiles[j];
          if (t === T.FLOOR || t === T.DRIFT || t === T.HAZARD) {
            G.room.tiles[j] = T.PIT;
            b.eaten.push(j);
            P.burst(x * TS + 12, y * TS + 12, 3, vcol('rot'), { speed: 40, life: 0.4 });
          }
        }
      }
      // ...and gives it back, as hazard, wherever you are standing
      b.spew += dt;
      if (b.spew > (b.phase > 1 ? 3.2 : 4.6)) {
        b.spew = 0;
        Sfx.play('boss_tell', { pan: px(b) });
        const n = b.phase > 1 ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const a = toP(b) + (i - n / 2) * 0.24;
          Combat.spawnShot({
            owner: 'enemy', from: b, x: b.x, y: b.y,
            vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, r: 9, life: 1.6, dmg: 13,
            col: vcol('rot'), pcol: vcol('rot'),
            onEnd: s => Combat.spawnZone({
              owner: 'enemy', from: b, x: s.x, y: s.y, r: 8, maxR: 44, life: 4,
              grow: true, growTime: 0.3, tickRate: 0.5, dmg: 5, col: vcol('rot'), pcol: vcol('rot'),
            }),
          });
        }
        // She hands back a virtue she ate earlier this run — always one of yours.
        const give = G.stats.favouriteVirtue || 'rot';
        G.pickups.push({ x: b.x + (Math.random() - .5) * 60, y: b.y + 40, virtue: give, life: 12, r: 9, vx: 0, vy: 60, source: 'quick', potency: 1.4 });
      }
      if (b.hp < b.hpMax * 0.45 && b.phase === 1) {
        b.phase = 2; emit('boss:phase', { boss: b, phase: 2 });
        Cam.shake(12);
        for (let i = 0; i < 3; i++) Enemies.spawn('gnawl', b.x + (i - 1) * 50, b.y + 50);
      }
    },
    draw(ctx, b) {
      const t = G.time * 3;
      const chew = Math.abs(Math.sin(t * 0.8)) * 12;
      ctx.save(); ctx.translate(b.x, b.y);
      ctx.strokeStyle = b.colour; ctx.lineWidth = 3;
      ctx.fillStyle = alpha('#2c2519', 0.9);
      ctx.beginPath();
      for (let i = 0; i <= 20; i++) {
        const a = i / 20 * TAU;
        const r = 30 + Math.sin(a * 5 + t * 0.5) * 4;
        i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // maw
      ctx.beginPath();
      ctx.moveTo(-20, -chew); ctx.lineTo(20, -chew); ctx.lineTo(14, chew + 6); ctx.lineTo(-14, chew + 6);
      ctx.closePath(); ctx.fillStyle = '#08070c'; ctx.fill(); ctx.stroke();
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath(); ctx.moveTo(i * 6, -chew); ctx.lineTo(i * 6 + 2, -chew + 6); ctx.stroke();
      }
      ctx.restore();
    },
  },

  // -------------------------------------------------------------------------
  index: {
    name: 'The Index', title: 'the book that reads back',
    hp: 780, r: 22, colour: '#8a63c9', virtue: 'hush', theme: 'hush',
    codex: 'It writes down every braid it survives, and it does not survive the same one twice. To hurt the Index you must keep saying things it has not heard.',
    init(b) { b.known = new Set(); b.t = 0; b.phase = 1; b.pages = []; },
    think(b, dt) {
      b.t += dt;
      const d = distP(b);
      if (d < 190) steerBoss(b, b.x - (G.player.x - b.x), b.y - (G.player.y - b.y), 90, dt);
      else steerBoss(b, G.player.x, G.player.y, 52, dt);

      b.fireT = (b.fireT || 0) + dt;
      if (b.fireT > (b.phase > 1 ? 1.5 : 2.4)) {
        b.fireT = 0;
        // Recites a braid it has recorded.
        const list = [...b.known];
        if (list.length) {
          const key = list[Math.floor(Math.random() * list.length)];
          const [a, c] = key.split(':');
          Sfx.play('audit', { pan: px(b) });
          Enemies.fireAsEnemy(b, resolve(makeGrain(a, 'still', 1.1), c ? makeGrain(c, 'still', 1.1) : null), toP(b));
        } else {
          for (let i = 0; i < 8; i++) Combat.enemyShot(b, i * TAU / 8 + b.t, 200, 9, { col: b.colour });
        }
      }
      // Circling pages, physical hazards
      if (b.pages.length < (b.phase > 1 ? 6 : 3) && b.t > 2) {
        b.pages.push({ a: Math.random() * TAU, r: 70 + Math.random() * 40 });
      }
      for (const pg of b.pages) {
        pg.a += dt * 1.4;
        const x = b.x + Math.cos(pg.a) * pg.r, y = b.y + Math.sin(pg.a) * pg.r;
        if (dist(x, y, G.player.x, G.player.y) < 16) Combat.hurtPlayer(9, { from: b });
      }
      if (b.hp < b.hpMax * 0.5 && b.phase === 1) {
        b.phase = 2; emit('boss:phase', { boss: b, phase: 2 });
        for (let i = 0; i < 2; i++) Enemies.spawn('marginalia', b.x + (i ? 60 : -60), b.y);
      }
    },
    /** Immune to anything already in the index; every new braid teaches it one more. */
    damageMulFor(b, opts) {
      const key = opts.braidKey;
      if (!key) return 0.5;
      if (b.known.has(key)) return 0.08;
      return 1.6;
    },
    onDamaged(b, opts) {
      if (opts.braidKey && !b.known.has(opts.braidKey)) {
        b.known.add(opts.braidKey);
        P.floatText(b.x, b.y - 40, `“${braidName(opts.braidKey)}” — recorded`, b.colour, 12, 1.6);
        Sfx.play('audit');
      }
    },
    draw(ctx, b) {
      const t = G.time;
      ctx.save(); ctx.translate(b.x, b.y);
      ctx.strokeStyle = b.colour; ctx.lineWidth = 3;
      ctx.fillStyle = alpha('#1b1826', 0.9);
      // an open book, seen edge-on, that keeps turning
      ctx.beginPath();
      ctx.moveTo(-26, 0); ctx.lineTo(0, -16); ctx.lineTo(26, 0); ctx.lineTo(0, 18);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      for (let i = 1; i < 4; i++) {
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.moveTo(-26 + i * 6, 0 - i); ctx.lineTo(0, -16 - i * 2); ctx.lineTo(26 - i * 6, 0 - i);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      for (const pg of b.pages) {
        const x = b.x + Math.cos(pg.a) * pg.r, y = b.y + Math.sin(pg.a) * pg.r;
        ctx.save(); ctx.translate(x, y); ctx.rotate(pg.a * 2);
        ctx.strokeStyle = '#cdc6b7'; ctx.lineWidth = 1.5;
        ctx.strokeRect(-6, -8, 12, 16);
        ctx.restore();
      }
      // what it knows
      const n = b.known.size;
      ctx.fillStyle = alpha(b.colour, 0.8);
      ctx.font = '11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${n} braid${n === 1 ? '' : 's'} recorded`, b.x, b.y - 34);
      ctx.textAlign = 'left';
    },
  },

  // -------------------------------------------------------------------------
  sirocco: {
    name: 'Sirocco', title: 'the unweighted',
    hp: 860, r: 24, colour: '#8fd4e8', virtue: 'swift', theme: 'glasswake',
    codex: 'What is left of a district that was sold its own gravity. It is not angry. It simply no longer has any reason to stay where it is put, and neither, now, do you.',
    init(b) { b.t = 0; b.phase = 1; b.gustAng = 0; },
    think(b, dt) {
      b.t += dt;
      const cx = ROOM_W / 2, cy = ROOM_H / 2;
      b.x = damp(b.x, cx + Math.cos(b.t * 0.6) * 220, 2, dt);
      b.y = damp(b.y, cy + Math.sin(b.t * 0.9) * 130, 2, dt);

      // Continuous drift, redirected on a beat. Standing still is the skill.
      G.pressure.driftStrength = 70 + (b.phase > 1 ? 40 : 0);
      b.gustT = (b.gustT || 0) + dt;
      if (b.gustT > 3.4) {
        b.gustT = 0;
        b.gustAng = toP(b) + Math.PI + (Math.random() - 0.5);
        G.pressure.driftAng = b.gustAng;
        Sfx.play('tide');
        Cam.shake(5);
        P.ring(b.x, b.y, 40, b.colour, 0.7, 4);
      }
      // pane volleys that shatter into shards
      b.fireT = (b.fireT || 0) + dt;
      if (b.fireT > (b.phase > 1 ? 1.4 : 2.1)) {
        b.fireT = 0;
        const a = toP(b);
        Combat.spawnShot({
          owner: 'enemy', from: b, x: b.x, y: b.y,
          vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, r: 12, life: 1.4, dmg: 14,
          col: b.colour, pcol: b.colour,
          onEnd: s => {
            P.shards(s.x, s.y, 10, b.colour);
            for (let i = 0; i < 6; i++) Combat.enemyShot(b, i * TAU / 6, 210, 6, { col: b.colour, r: 5, life: 1 });
          },
        });
      }
      if (b.hp < b.hpMax * 0.5 && b.phase === 1) {
        b.phase = 2; emit('boss:phase', { boss: b, phase: 2 });
        for (let i = 0; i < 3; i++) Enemies.spawn('driftmoth', b.x, b.y);
        Cam.shake(10);
      }
    },
    draw(ctx, b) {
      const t = G.time;
      ctx.save(); ctx.translate(b.x, b.y);
      ctx.strokeStyle = b.colour; ctx.lineWidth = 2;
      for (let ring = 0; ring < 4; ring++) {
        ctx.globalAlpha = 0.8 - ring * 0.18;
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const a = i / 24 * TAU;
          const r = 14 + ring * 8 + Math.sin(a * 3 + t * (2 + ring)) * (3 + ring);
          i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath(); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      // gust direction, always legible
      ctx.save();
      ctx.strokeStyle = alpha(b.colour, 0.3); ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const ox = (G.time * 120 + i * 160) % ROOM_W;
        ctx.beginPath();
        ctx.moveTo(ox, 60 + i * 90);
        ctx.lineTo(ox + Math.cos(G.pressure.driftAng || 0) * 40, 60 + i * 90 + Math.sin(G.pressure.driftAng || 0) * 40);
        ctx.stroke();
      }
      ctx.restore();
    },
  },

  // -------------------------------------------------------------------------
  assay: {
    name: 'The Assay', title: 'what a thing is worth, and then less',
    hp: 1400, r: 34, colour: '#c04ab0', virtue: 'voidv', theme: 'assay',
    codex: 'The engine at the bottom of the Tithe. It assesses; it does not hate. Every phase it decides a virtue was never worth anything and removes it from the world, including from your hands.',
    init(b) {
      b.t = 0; b.phase = 1; b.tithed = [];
      b.pool = [...VIRTUE_IDS];
    },
    think(b, dt) {
      b.t += dt;
      const cx = ROOM_W / 2, cy = ROOM_H / 2;
      b.x = damp(b.x, cx, 1.4, dt); b.y = damp(b.y, cy - 30, 1.4, dt);

      const phaseWant = b.hp < b.hpMax * 0.66 ? (b.hp < b.hpMax * 0.33 ? 3 : 2) : 1;
      if (phaseWant > b.phase) {
        b.phase = phaseWant;
        tithe(b);
        emit('boss:phase', { boss: b, phase: b.phase });
      }

      // stamp: a slow, enormous, clearly-telegraphed judgement
      b.stampT = (b.stampT || 0) + dt;
      if (b.stampT > 3.6 - b.phase * 0.5) {
        b.stampT = 0;
        b.stamp = { x: G.player.x, y: G.player.y, t: 1.1 };
        Sfx.play('boss_tell');
      }
      if (b.stamp) {
        b.stamp.t -= dt;
        if (b.stamp.t <= 0) {
          Combat.enemyZone(b, b.stamp.x, b.stamp.y, 96, 26, 0.5, b.colour);
          Sfx.play('boss_slam'); Cam.shake(12);
          b.stamp = null;
        }
      }
      // ledger beams sweeping the room
      b.beamT = (b.beamT || 0) + dt;
      if (b.beamT > 5 - b.phase) {
        b.beamT = 0;
        const base = Math.random() * TAU;
        for (let i = 0; i < 3 + b.phase; i++) {
          const a = base + i * TAU / (3 + b.phase);
          Combat.spawnShot({
            owner: 'enemy', from: b, x: b.x, y: b.y,
            vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, r: 8, life: 3.4, dmg: 12,
            col: vcol('glim'), pcol: vcol('glim'), long: true,
          });
        }
      }
      if (b.summonT === undefined) b.summonT = 0;
      b.summonT += dt;
      if (b.summonT > 9 && G.enemies.filter(e => !e.dead && !e.boss).length < 5) {
        b.summonT = 0;
        Enemies.spawn(b.phase > 2 ? 'vainling' : 'cinderclerk', b.x + (Math.random() - .5) * 200, b.y + 80);
      }
    },
    draw(ctx, b) {
      const t = G.time;
      ctx.save(); ctx.translate(b.x, b.y);
      // a balance-scale of impossible size, half-drawn
      ctx.strokeStyle = b.colour; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 40); ctx.lineTo(0, -34); ctx.stroke();
      const tilt = Math.sin(t * 0.7) * 0.16;
      ctx.save(); ctx.rotate(tilt);
      ctx.beginPath(); ctx.moveTo(-70, -34); ctx.lineTo(70, -34); ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 70, -34); ctx.lineTo(s * 70, -10);
        ctx.arc(s * 70, -10, 16, 0, Math.PI);
        ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath(); ctx.arc(0, 0, 22 + Math.sin(t * 2) * 2, 0, TAU);
      ctx.fillStyle = alpha('#08070c', 0.9); ctx.fill(); ctx.stroke();
      ctx.restore();

      if (b.stamp) {
        const k = 1 - b.stamp.t / 1.1;
        ctx.save();
        ctx.strokeStyle = alpha(b.colour, 0.4 + k * 0.5);
        ctx.lineWidth = 3 + k * 4;
        ctx.beginPath(); ctx.arc(b.stamp.x, b.stamp.y, 96 * (1.4 - k * 0.4), 0, TAU); ctx.stroke();
        ctx.restore();
      }
      // the ledger of what it has taken
      ctx.font = '12px Georgia, serif';
      ctx.textAlign = 'center';
      b.tithed.forEach((v, i) => {
        ctx.fillStyle = alpha('#6b6b6b', 0.8);
        ctx.fillText(`${v} — tithed`, b.x, b.y - 70 - i * 15);
      });
      ctx.textAlign = 'left';
    },
  },

  // -------------------------------------------------------------------------
  firstblank: {
    name: 'The First Blank', title: 'the one who signed',
    hp: 1100, r: 12, colour: '#ece4d3', virtue: null, theme: 'nulls', secret: true,
    codex: 'The first person to be paid for what they were. They are still owed. They fight the way you fight, because you are the same document in a later draft.',
    init(b) { b.t = 0; b.phase = 1; b.slots = [null, null]; },
    think(b, dt) {
      b.t += dt;
      const d = distP(b);
      if (d > 160) steerBoss(b, G.player.x, G.player.y, 210, dt);
      else if (d < 90) steerBoss(b, b.x * 2 - G.player.x, b.y * 2 - G.player.y, 190, dt);
      else steerBoss(b, G.player.x + Math.cos(b.t * 2) * 120, G.player.y + Math.sin(b.t * 2) * 120, 160, dt);

      // It carries whatever you are carrying.
      b.copyT = (b.copyT || 0) + dt;
      if (b.copyT > 1.4) {
        b.copyT = 0;
        b.slots = G.player.slots.map(g => g ? makeGrain(g.id, g.source, g.potency) : null);
        const br = resolve(b.slots[0], b.slots[1]);
        if (br) Enemies.fireAsEnemy(b, br, toP(b));
        else Combat.enemyShot(b, toP(b), 300, 10, { col: b.colour });
      }
      if (b.hp < b.hpMax * 0.5 && b.phase === 1) {
        b.phase = 2; emit('boss:phase', { boss: b, phase: 2 });
        for (let i = 0; i < 4; i++) Enemies.spawn('hollowman', b.x + (i - 2) * 40, b.y);
      }
    },
    draw(ctx, b) {
      ctx.save(); ctx.translate(b.x, b.y);
      ctx.fillStyle = '#08070c';
      ctx.beginPath(); ctx.ellipse(0, -2, 11, 14, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = b.colour; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.restore();
      b.slots.filter(Boolean).forEach((g, i) => {
        const a = G.time * 2 + i * Math.PI;
        drawGlyph(ctx, glyphOf(g.id), b.x + Math.cos(a) * 24, b.y + Math.sin(a) * 18, 5, vcol(g.id), 2);
      });
    },
  },
};

function tithe(b) {
  const player = G.player;
  const held = player.slots.filter(Boolean).map(g => g.id);
  // It takes what you are using, not a random one. It is an auditor.
  const fav = held[0] || G.stats.favouriteVirtue || b.pool[0];
  const pick = b.pool.includes(fav) ? fav : b.pool[Math.floor(Math.random() * b.pool.length)];
  b.pool = b.pool.filter(v => v !== pick);
  b.tithed.push(pick);
  G.pressure.banned = G.pressure.banned || [];
  G.pressure.banned.push(pick);
  for (let i = 0; i < player.slots.length; i++) {
    if (player.slots[i]?.id === pick) player.slots[i] = null;
  }
  for (const p of G.room.props) if (p.virtue === pick) p.drained = true;
  Sfx.play('cinder'); Cam.shake(14); Cam.flash('#c04ab0', 0.5);
  P.floatText(G.player.x, G.player.y - 40, `${pick.toUpperCase()} TITHED`, '#c04ab0', 18, 2.4);
  emit('assay:tithe', { virtue: pick });
}

function steerBoss(b, tx, ty, speed, dt) {
  const a = Math.atan2(ty - b.y, tx - b.x);
  b.vx = damp(b.vx, Math.cos(a) * speed, 3, dt);
  b.vy = damp(b.vy, Math.sin(a) * speed, 3, dt);
}
function segsCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const s = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  const A = { x: ax, y: ay }, B = { x: bx, y: by }, C = { x: cx, y: cy }, D = { x: dx, y: dy };
  return s(A, B, C) !== s(A, B, D) && s(C, D, A) !== s(C, D, B);
}
function distToSeg(px_, py_, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((px_ - x1) * dx + (py_ - y1) * dy) / l2, 0, 1) : 0;
  return Math.hypot(px_ - (x1 + t * dx), py_ - (y1 + t * dy));
}

// ---------------------------------------------------------------------------
export function spawnBoss(id, x, y) {
  const def = BOSSES[id];
  if (!def) return null;
  const rk = 1 + (G.reckoning || 0) * 0.22;
  const b = {
    id: 'boss', type: id, boss: true, def, isBoss: true,
    x, y, vx: 0, vy: 0, r: def.r,
    hpMax: Math.round(def.hp * rk), hp: Math.round(def.hp * rk),
    virtue: def.virtue, colour: def.colour, dead: false, flash: 0, big: true,
    seed: 1, status: {}, aggro: 1, heavy: true,
    // bosses reuse the enemy pipeline
    def_think: null,
  };
  b.def = {
    name: def.name,
    think: (e, dt) => def.think(e, dt),
    draw: (ctx, e) => def.draw(ctx, e),
  };
  b.bossDef = def;
  def.init?.(b);
  G.enemies.push(b);
  G.boss = b;
  emit('boss:spawned', { boss: b });
  return b;
}

/** Boss-specific damage rules, called from the run loop's damage wrapper. */
export function bossDamageMul(b, opts) {
  const def = b.bossDef;
  if (!def) return 1;
  if (def.damageMulFor) return def.damageMulFor(b, opts);
  if (def.damageMul) return def.damageMul(b);
  if (b.vulnerable === false) return 0.15;
  return 1;
}
export function bossOnDamaged(b, opts) { b.bossDef?.onDamaged?.(b, opts); }

// ---------------------------------------------------------------------------
// The Long Wader's legs are real creatures, so every verb you already know
// works on them: shoot one, or simply take the Heft out of it and watch that
// corner of the sky sag.
// ---------------------------------------------------------------------------
Enemies.DEFS.waderleg = {
  name: 'Wader Leg', hp: 96, r: 15, speed: 0, dmg: 16, virtue: 'heft', colour: '#cbbfa4',
  codex: 'A leg of the Long Wader, planted in the flats. It is not conscious. It is load-bearing.',
  think(e, dt) {
    e.vx = 0; e.vy = 0;
    if (e.wind > 0) {
      e.wind -= dt;
      if (e.wind <= 0) {
        e.x = e.tx; e.y = e.ty;
        Combat.enemyZone(e, e.x, e.y, 64, 16, 0.45, e.colour);
        Sfx.play('boss_slam', { pan: Combat.pan(e.x) });
      }
    }
  },
  draw(ctx, e) {
    ctx.strokeStyle = e.drained ? '#6f6a5d' : e.colour;
    ctx.lineWidth = e.drained ? 2 : 3;
    ctx.fillStyle = alpha(e.colour, e.drained ? 0.08 : 0.25);
    ctx.beginPath(); ctx.ellipse(0, 0, 14, 7, 0, 0, TAU); ctx.fill(); ctx.stroke();
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(i * 6, 2); ctx.lineTo(i * 9, 10); ctx.stroke();
    }
    if (e.wind > 0) {
      ctx.save();
      ctx.translate(e.tx - e.x, e.ty - e.y);
      ctx.strokeStyle = alpha('#e2571f', 0.65);
      ctx.setLineDash([6, 5]); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 64 * (1 - e.wind / 0.85), 0, TAU); ctx.stroke();
      ctx.restore();
    }
  },
};

function growLegs(b) {
  b.legs = [];
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3 + 0.4;
    const leg = Enemies.spawn('waderleg', ROOM_W / 2 + Math.cos(a) * 200, ROOM_H / 2 + Math.sin(a) * 140, {});
    if (leg) { leg.parent = b; b.legs.push(leg); }
  }
}
