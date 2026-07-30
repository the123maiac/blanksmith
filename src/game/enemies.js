// THE THINGS THAT ARE LEFT
//
// Nothing here is a "goblin with more hit points at depth 4". Each creature is
// a *question about the Draw*: the Kettleback wants you to take its Ember at
// exactly the wrong moment, the Vainling cannot be killed at all until you give
// something up, the Cinderclerk punishes you for having a favourite braid.
//
// Every enemy carries a virtue. Killing it drops that virtue; drawing it out
// first leaves a hollowed, faster, weaker version of the creature. That choice
// — kill it for the grain, or rob it and fight what is left — is the whole
// combat economy in one decision.

import { G, hasMark } from './state.js';
import * as Combat from './combat.js';
import * as P from '../render/particles.js';
import { vcol, glyphOf, drawGlyph, alpha, showGlyphs } from '../render/palette.js';
import {
  TS, T, tileIdx, tileAtPx, moveCircle, solidPx, lineOfSight, inBounds, RW, RH,
} from '../world/gen.js';
import { TAU, dist, clamp, angDiff, damp, lerp } from '../core/math.js';
import { resolve } from '../world/braids.js';
import { makeGrain } from '../world/virtues.js';
import * as Sfx from '../audio/sfx.js';

// --- shared movement helpers ------------------------------------------------
function steer(e, tx, ty, speed, dt) {
  const a = Math.atan2(ty - e.y, tx - e.x);
  e.vx = damp(e.vx, Math.cos(a) * speed, 6, dt);
  e.vy = damp(e.vy, Math.sin(a) * speed, 6, dt);
}
function orbit(e, tx, ty, radius, speed, dt, dir = 1) {
  const d = dist(e.x, e.y, tx, ty);
  const a = Math.atan2(e.y - ty, e.x - tx);
  const want = a + dir * 0.9 * (d < radius * 1.4 ? 1 : 0.4);
  const px = tx + Math.cos(want) * radius, py = ty + Math.sin(want) * radius;
  steer(e, px, py, speed, dt);
}
const seesPlayer = e => G.player && lineOfSight(G.room, e.x, e.y, G.player.x, G.player.y);
const toPlayer = e => Math.atan2(G.player.y - e.y, G.player.x - e.x);
const rangeToPlayer = e => dist(e.x, e.y, G.player.x, G.player.y);

// ---------------------------------------------------------------------------
export const DEFS = {
  stilt: {
    name: 'Stilt', hp: 34, r: 13, speed: 96, dmg: 9, virtue: 'heft', colour: '#cbbfa4',
    codex: 'A wader on brittle chalk legs. It came for fish that were sold before it hatched. Take its Heft and the legs cannot hold the rest of it up.',
    think(e, dt) {
      if (!seesPlayer(e)) { steer(e, G.player.x, G.player.y, e.speed * 0.6, dt); return; }
      const d = rangeToPlayer(e);
      e.t = (e.t || 0) + dt;
      if (e.charge > 0) {
        e.charge -= dt;
        const s = 460 * (e.speedMul || 1);
        e.vx = Math.cos(e.chargeAng) * s; e.vy = Math.sin(e.chargeAng) * s;
        if (rangeToPlayer(e) < e.r + 12) {
          Combat.hurtPlayer(e.dmg * (e.dmgMul || 1), { from: e });
          e.charge = 0;
        }
        return;
      }
      if (e.wind > 0) {
        e.wind -= dt;
        e.vx *= 0.8; e.vy *= 0.8;
        if (e.wind <= 0) { e.charge = 0.42; e.chargeAng = toPlayer(e); Sfx.play('dodge', { pan: Combat.pan(e.x) }); }
        return;
      }
      if (d < 210 && e.t > 1.9) { e.t = 0; e.wind = 0.55; e.windAng = toPlayer(e); Sfx.play('boss_tell', { throttle: 900, pan: Combat.pan(e.x) }); return; }
      orbit(e, G.player.x, G.player.y, 150, e.speed * (e.speedMul || 1), dt, e.dir || 1);
    },
    draw(ctx, e) {
      const t = G.time * 2 + e.seed;
      ctx.strokeStyle = e.hollow ? '#8d8779' : e.colour;
      ctx.lineWidth = 2;
      // legs
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 4, 2);
        ctx.lineTo(s * (7 + Math.sin(t + s) * 2), 15);
        ctx.stroke();
      }
      // body: a long tilted teardrop
      ctx.beginPath();
      ctx.ellipse(0, -6, 8, 12, Math.sin(t * 0.6) * 0.2, 0, TAU);
      ctx.fillStyle = alpha(e.colour, e.hollow ? 0.1 : 0.22);
      ctx.fill(); ctx.stroke();
      // beak
      ctx.beginPath();
      ctx.moveTo(0, -14); ctx.lineTo(Math.cos(e.aimA || 0) * 16, -14 + Math.sin(e.aimA || 0) * 8);
      ctx.stroke();
      if (e.wind > 0) telegraph(ctx, e, e.windAng, 210, '#e2571f');
    },
  },

  kettleback: {
    name: 'Kettleback', hp: 52, r: 15, speed: 58, dmg: 11, virtue: 'ember', colour: '#e2571f', heavy: true,
    codex: 'It boils. It has always boiled. If it dies still full it empties itself over everything nearby — including whatever you were about to draw from.',
    think(e, dt) {
      steer(e, G.player.x, G.player.y, e.speed * (e.speedMul || 1), dt);
      e.boil = (e.boil || 0) + dt;
      if (e.boil > 2.6 && rangeToPlayer(e) < 190 && !e.hollow) {
        e.boil = 0;
        for (let i = 0; i < 5; i++) {
          const a = toPlayer(e) + (i - 2) * 0.22;
          Combat.enemyShot(e, a, 190, 7, { col: vcol('ember'), r: 6, life: 1.6 });
        }
      }
      if (Math.random() < dt * 3) P.smoke(e.x, e.y - 8, e.hollow ? '#555' : '#e2571f', 1);
    },
    onDeath(e) {
      if (e.hollow) return;
      Combat.enemyZone(e, e.x, e.y, 78, 14, 0.5, vcol('ember'));
      P.burst(e.x, e.y, 20, vcol('ember'), { speed: 190, life: 0.7 });
    },
    draw(ctx, e) {
      const t = G.time * 3 + e.seed;
      ctx.lineWidth = 2;
      ctx.strokeStyle = e.hollow ? '#8d8779' : e.colour;
      ctx.fillStyle = alpha(e.hollow ? '#3a3846' : '#5d2d1d', 0.75);
      ctx.beginPath();
      ctx.arc(0, 0, 13 + Math.sin(t) * 0.6, Math.PI * 0.1, Math.PI * 0.9, true);
      ctx.lineTo(-13, 6); ctx.lineTo(13, 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // spout
      ctx.beginPath(); ctx.moveTo(9, -6); ctx.lineTo(17, -12); ctx.stroke();
      if (!e.hollow) {
        ctx.fillStyle = alpha(vcol('ember'), 0.5 + Math.sin(t * 2) * 0.3);
        ctx.beginPath(); ctx.arc(0, -2, 5, 0, TAU); ctx.fill();
      }
    },
  },

  choir: {
    name: 'Chalk Choir', hp: 22, r: 10, speed: 74, dmg: 7, virtue: 'hush', colour: '#a9c4c9', group: 3,
    codex: 'Three heads that only agree about one thing. Silence one and the other two sing louder. Silence all three within a breath and none of them come back.',
    think(e, dt) {
      const kin = G.enemies.filter(o => !o.dead && o.type === 'choir' && o.groupId === e.groupId && o !== e);
      // Heals its siblings unless it has been silenced.
      if (!Combat.hasStatus(e, 'silence')) {
        e.sing = (e.sing || 0) + dt;
        if (e.sing > 2.2) {
          e.sing = 0;
          for (const k of kin) { k.hp = Math.min(k.hpMax, k.hp + 7); P.ring(k.x, k.y, 16, e.colour, 0.4, 2); }
          if (seesPlayer(e)) {
            const a = toPlayer(e);
            Combat.enemyShot(e, a, 230, 6, { col: e.colour, r: 5 });
          }
        }
      }
      orbit(e, G.player.x, G.player.y, 190, e.speed, dt, e.dir);
    },
    draw(ctx, e) {
      const t = G.time * 4 + e.seed;
      const silenced = Combat.hasStatus(e, 'silence');
      ctx.strokeStyle = silenced ? '#6b6b6b' : e.colour;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.stroke();
      ctx.fillStyle = alpha(e.colour, 0.12); ctx.fill();
      // mouth: open when singing
      const open = silenced ? 0.5 : 1.6 + Math.sin(t) * 1.2;
      ctx.beginPath(); ctx.ellipse(0, 3, 3.4, open, 0, 0, TAU); ctx.stroke();
      if (!silenced) {
        for (let i = 1; i <= 2; i++) {
          ctx.globalAlpha = 0.35 / i;
          ctx.beginPath(); ctx.arc(0, 0, 9 + i * 7 + (t % 1) * 6, 0, TAU); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    },
  },

  warpling: {
    name: 'Warpling', hp: 30, r: 10, speed: 250, dmg: 8, virtue: 'swift', colour: '#f0a03c',
    codex: 'A loom shuttle that kept its errand after the loom forgot it. It runs a straight line and the line stays hot behind it.',
    think(e, dt) {
      e.t = (e.t || 0) + dt;
      if (!e.runAng || e.t > 1.2) {
        e.t = 0;
        e.runAng = toPlayer(e) + (Math.random() - 0.5) * 0.7;
      }
      const s = e.speed * (e.speedMul || 1);
      e.vx = Math.cos(e.runAng) * s; e.vy = Math.sin(e.runAng) * s;
      if (solidPx(G.room, e.x + e.vx * dt * 2, e.y + e.vy * dt * 2)) e.runAng += Math.PI * (0.6 + Math.random() * 0.8);
      // burning thread
      e.thread = (e.thread || 0) + dt;
      if (e.thread > 0.14 && !e.hollow) {
        e.thread = 0;
        Combat.spawnZone({
          owner: 'enemy', from: e, x: e.x, y: e.y, r: 9, maxR: 9, life: 2.2,
          tickRate: 0.4, dmg: 4, col: vcol('ember'), pcol: vcol('ember'),
        });
      }
      if (rangeToPlayer(e) < e.r + G.player.r) Combat.hurtPlayer(e.dmg * (e.dmgMul || 1), { from: e });
    },
    draw(ctx, e) {
      ctx.rotate(Math.atan2(e.vy, e.vx));
      ctx.strokeStyle = e.hollow ? '#8d8779' : e.colour;
      ctx.fillStyle = alpha(e.colour, 0.2);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(13, 0); ctx.lineTo(-4, 7); ctx.lineTo(-9, 0); ctx.lineTo(-4, -7);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    },
  },

  cinderclerk: {
    name: 'Cinderclerk', hp: 46, r: 12, speed: 84, dmg: 10, virtue: 'glim', colour: '#e8b32a',
    codex: 'It audits. Whatever braid you used last, it writes down and returns to you at cost. Clerks are why no favourite stays a favourite.',
    think(e, dt) {
      const d = rangeToPlayer(e);
      if (d < 150) orbit(e, G.player.x, G.player.y, 190, e.speed, dt, e.dir);
      else steer(e, G.player.x, G.player.y, e.speed, dt);
      e.t = (e.t || 0) + dt;
      if (e.t > 2.8 && seesPlayer(e) && !Combat.hasStatus(e, 'silence')) {
        e.t = 0;
        const key = G.player.lastBraidKey;
        Sfx.play('audit', { pan: Combat.pan(e.x) });
        P.floatText(e.x, e.y - 22, 'audited', vcol('glim'), 11, 1);
        if (key && key.includes(':')) {
          // Fires the player's own last braid back, at a discount.
          const [a, b] = key.split(':');
          const br = resolve(makeGrain(a, 'still', 0.75), b ? makeGrain(b, 'still', 0.75) : null);
          const ang = toPlayer(e);
          fireAsEnemy(e, br, ang);
        } else {
          Combat.enemyShot(e, toPlayer(e), 260, 8, { col: e.colour });
        }
      }
    },
    draw(ctx, e) {
      const t = G.time * 2 + e.seed;
      ctx.strokeStyle = e.hollow ? '#8d8779' : e.colour;
      ctx.lineWidth = 2;
      // hunched figure with a ledger
      ctx.beginPath();
      ctx.moveTo(-7, 12); ctx.lineTo(-5, -6); ctx.lineTo(0, -12); ctx.lineTo(5, -6); ctx.lineTo(7, 12);
      ctx.closePath();
      ctx.fillStyle = alpha('#2a2418', 0.8); ctx.fill(); ctx.stroke();
      ctx.strokeRect(4, -4, 10, 8);
      ctx.beginPath();
      for (let i = 0; i < 3; i++) { ctx.moveTo(5, -2 + i * 3); ctx.lineTo(13, -2 + i * 3); }
      ctx.globalAlpha = 0.5 + Math.sin(t * 3) * 0.3; ctx.stroke(); ctx.globalAlpha = 1;
    },
  },

  gnawl: {
    name: 'Gnawl', hp: 62, r: 14, speed: 108, dmg: 13, virtue: 'rot', colour: '#8fa43a',
    codex: 'A mouth that grew legs to reach further. It prefers scenery to people: it will eat the very thing you were saving to draw from.',
    think(e, dt) {
      // Prefers props — and eating one removes it from the room for good.
      if (!e.meal || e.meal.drained === undefined || e.mealGone) e.meal = null;
      if (!e.meal) {
        let best = null, bd = 1e9;
        for (const p of G.room.props) {
          if (p.eaten) continue;
          const d = dist(e.x, e.y, p.x, p.y);
          if (d < bd) { bd = d; best = p; }
        }
        e.meal = bd < 320 ? best : null;
      }
      if (e.meal && !e.meal.eaten) {
        steer(e, e.meal.x, e.meal.y, e.speed * (e.speedMul || 1), dt);
        if (dist(e.x, e.y, e.meal.x, e.meal.y) < e.r + 10) {
          e.meal.eaten = true;
          e.hp = Math.min(e.hpMax * 1.4, e.hp + 16);
          e.fed = (e.fed || 0) + 1;
          P.burst(e.meal.x, e.meal.y, 12, vcol('rot'), { speed: 120, life: 0.5 });
          Sfx.play('edie', { pan: Combat.pan(e.x) });
          e.meal = null;
        }
        return;
      }
      steer(e, G.player.x, G.player.y, e.speed * (e.speedMul || 1) * 1.15, dt);
      if (rangeToPlayer(e) < e.r + G.player.r + 4) {
        e.bite = (e.bite || 0) - dt;
        if (e.bite <= 0) { e.bite = 0.9; Combat.hurtPlayer(e.dmg * (e.dmgMul || 1), { from: e }); }
      }
    },
    draw(ctx, e) {
      const t = G.time * 6 + e.seed;
      const chew = Math.abs(Math.sin(t)) * 5;
      ctx.strokeStyle = e.hollow ? '#8d8779' : e.colour;
      ctx.fillStyle = alpha('#2c2519', 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill(); ctx.stroke();
      // maw
      ctx.beginPath();
      ctx.moveTo(-9, -chew); ctx.lineTo(9, -chew);
      ctx.lineTo(6, chew + 2); ctx.lineTo(-6, chew + 2);
      ctx.closePath();
      ctx.fillStyle = '#0d0c08'; ctx.fill(); ctx.stroke();
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 4, -chew); ctx.lineTo(i * 4 + 1.5, -chew + 3);
        ctx.stroke();
      }
      if (e.fed) { ctx.fillStyle = vcol('rot'); ctx.fillRect(-13, 14, Math.min(26, e.fed * 6), 2); }
    },
  },

  sporewright: {
    name: 'Sporewright', hp: 38, r: 12, speed: 62, dmg: 6, virtue: 'bind', colour: '#b07a3a',
    codex: 'It plants. What it plants is not ready yet, which is the point: a Sporewright fights you three rooms from now.',
    think(e, dt) {
      const d = rangeToPlayer(e);
      if (d < 220) orbit(e, G.player.x, G.player.y, 240, e.speed, dt, e.dir);
      else steer(e, G.player.x, G.player.y, e.speed, dt);
      e.t = (e.t || 0) + dt;
      if (e.t > 3.4 && !Combat.hasStatus(e, 'silence')) {
        e.t = 0;
        const a = toPlayer(e) + (Math.random() - 0.5);
        const px = e.x + Math.cos(a) * 90, py = e.y + Math.sin(a) * 90;
        if (!solidPx(G.room, px, py)) {
          G.room.rotSeeds.push({ x: px, y: py, t: 0, mature: 3.2 });
          P.ring(px, py, 12, vcol('rot'), 0.5, 2);
        }
      }
    },
    draw(ctx, e) {
      const t = G.time + e.seed;
      ctx.strokeStyle = e.hollow ? '#8d8779' : e.colour;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, -6); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = i * TAU / 4 + t * 0.4;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 7, -8 + Math.sin(a) * 3, 5, 3, a, 0, TAU);
        ctx.fillStyle = alpha(vcol('rot'), 0.3); ctx.fill(); ctx.stroke();
      }
    },
  },

  hushbeetle: {
    name: 'Hushbeetle', hp: 40, r: 11, speed: 130, dmg: 12, virtue: 'hush', colour: '#8a63c9',
    codex: 'Punctuation with legs. While the Vault is quiet you cannot see it, and it cannot see you. Both of those stop being true at the same instant.',
    think(e, dt) {
      const noise = G.pressure.noise || 0;
      e.woke = noise > 25 || e.hp < e.hpMax;
      if (!e.woke) {
        e.vx *= 0.9; e.vy *= 0.9;
        e.alpha = damp(e.alpha ?? 0.08, 0.08, 4, dt);
        return;
      }
      e.alpha = damp(e.alpha ?? 0.08, 1, 6, dt);
      e.t = (e.t || 0) + dt;
      if (e.t > 1.6) {
        e.t = 0; e.lungeAng = toPlayer(e); e.lunge = 0.4;
      }
      if (e.lunge > 0) {
        e.lunge -= dt;
        e.vx = Math.cos(e.lungeAng) * 380; e.vy = Math.sin(e.lungeAng) * 380;
        if (rangeToPlayer(e) < e.r + 10) { Combat.hurtPlayer(e.dmg * (e.dmgMul || 1), { from: e }); e.lunge = 0; }
      } else steer(e, G.player.x, G.player.y, e.speed * 0.5, dt);
    },
    draw(ctx, e) {
      ctx.globalAlpha = e.alpha ?? 1;
      ctx.strokeStyle = e.hollow ? '#8d8779' : e.colour;
      ctx.fillStyle = alpha('#1b1826', 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, 11, 8, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * 7, -6); ctx.lineTo(s * 12, -12); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  },

  marginalia: {
    name: 'Marginalia', hp: 44, r: 11, speed: 92, dmg: 9, virtue: 'bind', colour: '#c9c2b3',
    codex: 'Annotations that outlived their book. They write in the margins of the room, and what they write becomes wall.',
    think(e, dt) {
      orbit(e, G.player.x, G.player.y, 170, e.speed, dt, e.dir);
      e.t = (e.t || 0) + dt;
      if (e.t > 2.4 && !Combat.hasStatus(e, 'silence')) {
        e.t = 0;
        // scribble a short wall between itself and the player
        const a = toPlayer(e) + Math.PI / 2;
        const cx = (e.x + G.player.x) / 2, cy = (e.y + G.player.y) / 2;
        for (let i = -2; i <= 2; i++) {
          const x = cx + Math.cos(a) * i * TS, y = cy + Math.sin(a) * i * TS;
          const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
          if (!inBounds(tx, ty)) continue;
          const j = tileIdx(tx, ty);
          if (G.room.tiles[j] === T.FLOOR || G.room.tiles[j] === T.DRIFT) {
            if (G.player && dist(x, y, G.player.x, G.player.y) < 22) continue;
            G.room.tiles[j] = T.WALL;
            G.room.virt[j] = 9; // bind — you can draw it straight back out
            P.burst(x, y, 5, e.colour, { speed: 50, life: 0.4 });
          }
        }
        Sfx.play('shatter', { pan: Combat.pan(e.x), throttle: 300 });
      }
    },
    draw(ctx, e) {
      const t = G.time * 3 + e.seed;
      ctx.strokeStyle = e.hollow ? '#8d8779' : e.colour;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * TAU + t * 0.3;
        const r = 9 + Math.sin(t + i) * 3;
        i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        ctx.moveTo(-8, -6 + i * 4); ctx.lineTo(-8 + Math.sin(t + i) * 14, -6 + i * 4);
      }
      ctx.globalAlpha = 0.6; ctx.stroke(); ctx.globalAlpha = 1;
    },
  },

  driftmoth: {
    name: 'Driftmoth', hp: 30, r: 12, speed: 70, dmg: 8, virtue: 'heft', colour: '#8fd4e8',
    codex: 'It carries stolen weight in its abdomen and drops it nowhere in particular. Where it has been, the floor stops caring which way is down.',
    think(e, dt) {
      const a = G.time * 0.8 + e.seed;
      const tx = G.player.x + Math.cos(a) * 150, ty = G.player.y + Math.sin(a * 1.3) * 120;
      steer(e, tx, ty, e.speed, dt);
      e.t = (e.t || 0) + dt;
      if (e.t > 1.1) {
        e.t = 0;
        const tx2 = Math.floor(e.x / TS), ty2 = Math.floor(e.y / TS);
        if (inBounds(tx2, ty2)) {
          const j = tileIdx(tx2, ty2);
          if (G.room.tiles[j] === T.FLOOR) { G.room.tiles[j] = T.DRIFT; P.burst(e.x, e.y, 4, e.colour, { speed: 30, life: 0.5 }); }
        }
      }
      if (rangeToPlayer(e) < 150 && Math.random() < dt * 0.8) {
        Combat.enemyShot(e, toPlayer(e), 150, 6, { col: e.colour, r: 6, life: 2 });
      }
    },
    draw(ctx, e) {
      const t = G.time * 7 + e.seed;
      const flap = Math.sin(t) * 0.5 + 0.6;
      ctx.strokeStyle = e.hollow ? '#8d8779' : e.colour;
      ctx.lineWidth = 1.8;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * 8, 0, 9 * flap, 12, s * 0.5, 0, TAU);
        ctx.fillStyle = alpha(e.colour, 0.14); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.ellipse(0, 0, 3.5, 9, 0, 0, TAU);
      ctx.fillStyle = alpha(vcol('heft'), 0.6); ctx.fill(); ctx.stroke();
    },
  },

  panehound: {
    name: 'Pane Hound', hp: 56, r: 13, speed: 150, dmg: 12, virtue: 'edge', colour: '#cfe6f2',
    codex: 'Glass that learned to run. Shots that travel in straight lines come straight back; it is the reason the Glasswake teaches you to curve things.',
    reflects: true,
    think(e, dt) {
      const d = rangeToPlayer(e);
      e.t = (e.t || 0) + dt;
      if (d > 220) steer(e, G.player.x, G.player.y, e.speed, dt);
      else if (e.t > 1.5) {
        e.t = 0; e.pounce = 0.45; e.pounceAng = toPlayer(e);
      } else if (e.pounce > 0) {
        e.pounce -= dt;
        e.vx = Math.cos(e.pounceAng) * 430; e.vy = Math.sin(e.pounceAng) * 430;
        if (rangeToPlayer(e) < e.r + 10) { Combat.hurtPlayer(e.dmg * (e.dmgMul || 1), { from: e }); e.pounce = 0; }
      } else orbit(e, G.player.x, G.player.y, 170, e.speed * 0.7, dt, e.dir);
    },
    draw(ctx, e) {
      ctx.strokeStyle = e.hollow ? '#8d8779' : e.colour;
      ctx.lineWidth = 1.8;
      ctx.fillStyle = alpha(e.colour, 0.14);
      ctx.beginPath();
      ctx.moveTo(-13, 6); ctx.lineTo(-6, -8); ctx.lineTo(8, -6); ctx.lineTo(14, 2); ctx.lineTo(4, 9);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, -8); ctx.lineTo(4, 9); ctx.moveTo(8, -6); ctx.lineTo(-13, 6);
      ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
    },
  },

  vainling: {
    // Optional on purpose: a Vainling is not an enemy you must beat, it is a
    // cost you may choose to pay. It never blocks a door.
    name: 'Vainling', hp: 9999, r: 12, speed: 58, dmg: 0, virtue: null,
    colour: '#c04ab0', immune: true, optional: true,
    codex: 'A hole with intent. Nothing you do to it matters, because there is no it. Put something *into* it and it stops being a hole.',
    think(e, dt) {
      steer(e, G.player.x, G.player.y, e.speed * (1 + (G.reckoning || 0) * 0.06), dt);
      // Its presence sours what you are carrying.
      if (rangeToPlayer(e) < 110 && G.player) {
        for (const g of G.player.slots) if (g) g.fresh = Math.max(0, g.fresh - dt * 0.22);
        if (Math.random() < dt * 4) {
          P.spawn({
            x: G.player.x + (Math.random() - .5) * 20, y: G.player.y + (Math.random() - .5) * 20,
            vx: (e.x - G.player.x) * 0.6, vy: (e.y - G.player.y) * 0.6, life: 0.4, size: 2, col: e.colour,
          });
        }
      }
    },
    draw(ctx, e) {
      const t = G.time * 1.5 + e.seed;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const a = i / 16 * TAU;
        const r = 12 + Math.sin(a * 4 + t * 2) * 1.6;
        i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = '#08070c'; ctx.fill();
      ctx.strokeStyle = e.colour; ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]); ctx.lineDashOffset = -t * 12; ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    },
  },

  hollowman: {
    name: 'Hollowman', hp: 70, r: 11, speed: 190, dmg: 14, virtue: null, colour: '#9a9a9a',
    codex: "Someone from Nulls' Row who agreed to the Tithe. They kept the shape of agreeing. They move the way you move because there is nothing else left to copy.",
    think(e, dt) {
      // Mirrors the player's own movement, delayed.
      e.hist = e.hist || [];
      e.hist.push({ x: G.player.x, y: G.player.y });
      if (e.hist.length > 34) e.hist.shift();
      const tgt = e.hist[0];
      steer(e, 2 * G.player.x - tgt.x, 2 * G.player.y - tgt.y, e.speed, dt);
      if (rangeToPlayer(e) < e.r + 12) {
        e.bite = (e.bite || 0) - dt;
        if (e.bite <= 0) { e.bite = 0.7; Combat.hurtPlayer(e.dmg, { from: e }); }
      }
    },
    draw(ctx, e) {
      ctx.strokeStyle = e.colour; ctx.lineWidth = 2;
      ctx.fillStyle = '#0b0a10';
      ctx.beginPath(); ctx.ellipse(0, -2, 9, 11, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 7, 9, 4, 0, 0, TAU);
      ctx.globalAlpha = 0.4; ctx.stroke(); ctx.globalAlpha = 1;
    },
  },
};

function telegraph(ctx, e, ang, len, col) {
  ctx.save();
  ctx.rotate(ang);
  ctx.strokeStyle = alpha(col, 0.35 + Math.sin(G.time * 30) * 0.2);
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** Enemies fire the player's own vocabulary — same code path, hostile owner. */
export function fireAsEnemy(e, braid, ang) {
  if (!braid) return;
  const dmg = Combat.BASE_DAMAGE * braid.power * 0.55;
  const col = vcol(braid.formV.id);
  switch (braid.form.id) {
    case 'lance': case 'ray':
      Combat.enemyShot(e, ang, 640, dmg, { col, long: true, r: 6 });
      break;
    case 'ricochet':
      Combat.enemyShot(e, ang, 400, dmg, { col, bounces: 3 });
      break;
    case 'slam': case 'flare': case 'rift':
      Combat.enemyZone(e, G.player.x, G.player.y, 70, dmg, 0.5, col);
      break;
    case 'bloom':
      Combat.spawnZone({
        owner: 'enemy', from: e, x: G.player.x, y: G.player.y, r: 10, maxR: 60,
        life: 3.5, grow: true, growTime: 0.4, tickRate: 0.5, dmg: dmg * 0.35, col, pcol: col,
      });
      break;
    default:
      for (let i = -1; i <= 1; i++) Combat.enemyShot(e, ang + i * 0.2, 300, dmg * 0.6, { col });
  }
}

// ---------------------------------------------------------------------------
let nextId = 1;
export function spawn(type, x, y, opts = {}) {
  const def = DEFS[type];
  if (!def) return null;
  const depth = opts.depth ?? G.regionIdx;
  const rk = 1 + (G.reckoning || 0) * 0.18;
  const e = {
    id: nextId++, type, def, x, y, vx: 0, vy: 0,
    r: def.r, hpMax: Math.round(def.hp * (1 + depth * 0.22) * rk * (opts.elite ? 2.4 : 1)),
    speed: def.speed, dmg: def.dmg * (1 + depth * 0.1) * rk,
    virtue: opts.virtue ?? def.virtue,
    colour: def.colour, dead: false, flash: 0, seed: Math.random() * 10,
    dir: Math.random() < 0.5 ? 1 : -1, elite: !!opts.elite, big: !!def.big,
    heavy: !!def.heavy, immune: !!def.immune, reflects: !!def.reflects,
    saturation: opts.saturation || null, aggro: 0, status: {}, groupId: opts.groupId || 0,
  };
  e.hp = e.hpMax;
  if (opts.elite) { e.r *= 1.25; e.speed *= 0.92; }
  G.enemies.push(e);
  return e;
}

export function update(dt) {
  const room = G.room;
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    if (e.dead) {
      e.fade = (e.fade || 0) + dt;
      if (e.fade > 0.4) G.enemies.splice(i, 1);
      continue;
    }
    e.flash = Math.max(0, e.flash - dt * 5);
    Combat.tickStatuses(e, dt);

    const stunned = Combat.hasStatus(e, 'stun') || Combat.hasStatus(e, 'root');
    if (!stunned && G.player && !G.player.dead) {
      try { e.def.think(e, dt); } catch (err) { console.error('[ai]', e.type, err); }
    } else { e.vx *= 0.86; e.vy *= 0.86; }

    if (e.tether && G.player) {
      const a = Math.atan2(G.player.y - e.y, G.player.x - e.x);
      e.vx += Math.cos(a) * 900 * dt; e.vy += Math.sin(a) * 900 * dt;
      e.tether.t -= dt;
      if (e.tether.t <= 0) e.tether = null;
    }

    if (e.isBoss) {
      // Bosses ignore terrain: they are larger than the doorways they came
      // through, and a boss wedged behind a rubble blob is not a fight.
      e.x = clamp(e.x + e.vx * dt, 60, RW * TS - 60);
      e.y = clamp(e.y + e.vy * dt, 60, RH * TS - 60);
    } else {
      moveCircle(room, e, e.vx * dt, e.vy * dt, e.r);
    }
    e.vx *= Math.pow(0.86, dt * 60); e.vy *= Math.pow(0.86, dt * 60);

    // separation so packs do not stack into one sprite
    if (e.isBoss) continue;
    for (const o of G.enemies) {
      if (o === e || o.dead || o.isBoss) continue;
      const d = dist(e.x, e.y, o.x, o.y);
      const min = e.r + o.r;
      if (d < min && d > 0.01) {
        const a = Math.atan2(e.y - o.y, e.x - o.x);
        const push = (min - d) * 0.5;
        e.x += Math.cos(a) * push; e.y += Math.sin(a) * push;
      }
    }
  }
}

export function draw(ctx) {
  for (const e of G.enemies) {
    const fade = e.dead ? Math.max(0, 1 - (e.fade || 0) / 0.4) : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    // Bosses paint in world space (their attacks reach across the whole arena);
    // everything else is drawn in its own local space.
    const ox = e.isBoss ? e.x : 0, oy = e.isBoss ? e.y : 0;
    if (!e.isBoss) ctx.translate(e.x, e.y);

    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(ox, oy + e.r * 0.75, e.r * 0.8, e.r * 0.35, 0, 0, TAU); ctx.fill();

    if (e.elite) {
      ctx.strokeStyle = alpha('#e8b32a', 0.5);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(ox, oy, e.r + 7 + Math.sin(G.time * 3) * 1.5, 0, TAU); ctx.stroke();
    }

    ctx.save();
    if (e.flash > 0) { ctx.globalCompositeOperation = 'lighter'; }
    try { e.def.draw(ctx, e); } catch (err) { /* keep rendering the rest */ }
    ctx.restore();

    if (e.flash > 0) {
      ctx.globalAlpha = e.flash * 3 * fade;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(ox, oy, e.r, 0, TAU); ctx.fill();
      ctx.globalAlpha = fade;
    }
    ctx.restore();

    if (e.dead) continue;

    // The virtue it is carrying, and what the director has armoured it against.
    if (e.virtue && showGlyphs()) {
      drawGlyph(ctx, glyphOf(e.virtue), e.x, e.y - e.r - 9, 4.6, alpha(vcol(e.virtue), 0.9), 1.6);
    }
    if (e.saturation) {
      ctx.save();
      ctx.strokeStyle = alpha(vcol(e.saturation), 0.5);
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 4, 0, TAU); ctx.stroke();
      ctx.restore();
      if (showGlyphs()) drawGlyph(ctx, glyphOf(e.saturation), e.x + e.r + 7, e.y - e.r - 2, 4, vcol(e.saturation), 1.4);
    }
    if (Combat.hasStatus(e, 'mark')) {
      ctx.strokeStyle = alpha(vcol('glim'), 0.8);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 9, 0, TAU); ctx.stroke();
    }

    // health, only once damaged (bosses get the banner at the top instead)
    if (e.hp < e.hpMax && !e.immune && !e.isBoss) {
      const w = e.r * 2.2;
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 6, w, 2.6);
      ctx.fillStyle = e.hollow ? '#8d8779' : '#ece4d3';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 6, w * Math.max(0, e.hp / e.hpMax), 2.6);
    }
  }
}

export const enemyName = t => DEFS[t]?.name || t;
export const enemyCodex = t => DEFS[t]?.codex || '';
