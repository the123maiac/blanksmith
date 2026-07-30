// All out-of-game UI is real DOM: focusable buttons, selectable text, native
// scrolling, and everything a screen reader already knows how to announce.
// The canvas draws the world; the DOM draws the words about it.

import { G } from '../game/state.js';
import * as Run from '../game/run.js';
import * as Prog from '../game/progression.js';
import * as Settings from '../core/settings.js';
import * as Input from '../core/input.js';
import * as Palette from '../render/palette.js';
import * as Audio from '../audio/audio.js';
import * as Music from '../audio/music.js';
import * as Sfx from '../audio/sfx.js';
import { profile, hasRun, wipeAll, markDirty } from '../core/save.js';
import { on, emit } from '../core/events.js';
import { VIRTUE_LIST, VIRTUES } from '../world/virtues.js';
import { NAMED, braidName, allBraidKeys } from '../world/braids.js';
import { REGIONS, DESCENT } from '../world/regions.js';
import { DEFS as ENEMY_DEFS } from '../game/enemies.js';
import { BOSSES } from '../game/bosses.js';
import { ACHIEVEMENTS, has as hasAch, unlockedCount } from '../game/achievements.js';
import * as Cutscene from '../game/cutscene.js';
import { makeSeedWord } from '../core/rng.js';
import { RNG } from '../core/rng.js';

const $ = id => document.getElementById(id);
let stack = [];
let current = 'scr-title';

export function show(id, push = true) {
  const el = $(id);
  if (!el) return;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  el.classList.add('active');
  Input.setMenuOpen(true);
  if (push && current !== id) stack.push(current);
  current = id;
  const first = el.querySelector('button, select, input');
  if (first && Settings.get('touch') !== 'on') first.focus({ preventScroll: true });
}
export function hideAll() {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  current = '';
  Input.setMenuOpen(false);
}
export const isOpen = () => !!document.querySelector('.screen.active');
function back() {
  const prev = stack.pop() || 'scr-title';
  if (prev === 'game') { hideAll(); current = 'game'; return; }
  show(prev, false);
}

// ---------------------------------------------------------------------------
export function init() {
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    Audio.start();
    Sfx.play('ui_pick');
    handle(btn.dataset.act, btn);
  });
  document.addEventListener('mouseover', e => {
    if (e.target.closest('.menu button, .card')) Sfx.play('ui_move', { throttle: 60 });
  });

  on('toast', text => toast(text));
  on('caption', text => caption(text));
  on('marks:offer', ({ offers, next }) => showMarks(offers, next));
  on('run:ending', ({ canBreak }) => showEndingChoice(canBreak));
  on('run:won', d => showEnd(true, d));
  on('run:lost', d => showEnd(false, d));
  on('boss:intro', ({ def }) => bossIntro(def));
  on('region:entered', ({ region }) => toast(`${region.name} — ${region.subtitle}`));

  refreshTitle();
  show('scr-title', false);
}

function handle(act, btn) {
  switch (act) {
    case 'new': newRun(); break;
    case 'continue':
      if (Run.resume()) { hideAll(); Music.init(); }
      else newRun();
      break;
    case 'ledger': buildLedger(); show('scr-ledger'); break;
    case 'codex': buildCodex(); show('scr-codex'); break;
    case 'settings': buildSettings(); show('scr-settings'); break;
    case 'help': show('scr-help'); break;
    case 'back': back(); break;
    case 'resume': hideAll(); G.mode = 'playing'; break;
    case 'abandon':
      Run.abandon();
      break;
    case 'title': refreshTitle(); stack = []; show('scr-title', false); break;
    case 'reset-settings': Settings.resetAll(); Palette.refresh(); buildSettings(); break;
    case 'wipe':
      if (confirm('Erase all progress, unlocks and achievements? This cannot be undone.')) {
        wipeAll(); Settings.load(); refreshTitle(); show('scr-title', false);
      }
      break;
    case 'mark': {
      const idx = +btn.dataset.idx;
      const mark = pendingMarks[idx];
      hideAll();
      Run.chooseMark(mark);
      break;
    }
    case 'mark-skip': hideAll(); Run.chooseMark(null); break;
    case 'reroll': {
      const offers = Prog.offerMarks(G.rng, Prog.markOffers());
      showMarks(offers, null, false);
      break;
    }
    case 'ending': Run.pickEnding(btn.dataset.id); break;
    case 'buy': {
      const node = Prog.LEDGER.find(n => n.id === btn.dataset.id);
      if (node && Prog.buy(node)) { Sfx.play('unlock'); buildLedger(); refreshTitle(); }
      else Sfx.play('draw_deny');
      break;
    }
    case 'codex-tab': buildCodex(btn.dataset.tab); break;
    case 'replay':
      hideAll();
      G.mode = 'playing';
      Cutscene.play(btn.dataset.id, { force: true });
      break;
    case 'reckoning': {
      const r = +btn.dataset.r;
      newRun({ reckoning: r });
      break;
    }
  }
}

function newRun(opts = {}) {
  const p = profile();
  let seed = undefined;
  if (p.unlocks.includes('seeded')) {
    const input = prompt('Seed word (blank for a new Vain):', '');
    if (input) seed = input.trim().toUpperCase();
  }
  const starts = Prog.startRegionOptions();
  let region = 'chalk';
  if (starts.length > 1) {
    const pick = prompt(`Begin at which depth?\n${starts.map((s, i) => `${i + 1}. ${REGIONS[s].name}`).join('\n')}`, '1');
    const i = Math.max(1, Math.min(starts.length, parseInt(pick || '1', 10))) - 1;
    region = starts[i];
  }
  hideAll();
  Audio.start();
  Music.init();
  Run.startRun({ seed, region, ...opts });
}

// ---------------------------------------------------------------------------
function refreshTitle() {
  const p = profile();
  $('btn-continue').disabled = !hasRun();
  const s = p.stats;
  $('title-stats').textContent =
    `${p.tithe} tithe held · ${s.runs || 0} descents · ${s.wins || 0} returned · ` +
    `${unlockedCount()}/${ACHIEVEMENTS.length} marks of note` +
    (s.bestReckoning ? ` · best Reckoning ${s.bestReckoning}` : '');
}

// --- toasts / captions ------------------------------------------------------
let toastN = 0;
export function toast(text) {
  const wrap = $('toasts');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 4400);
  if (++toastN > 4) wrap.firstChild?.remove();
}
let capTimer = null;
export function caption(text) {
  const el = $('caption');
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
  clearTimeout(capTimer);
  capTimer = setTimeout(() => { el.hidden = true; }, 1800);
}
function bossIntro(def) {
  if (!def) return;
  toast(`${def.name} — ${def.title}`);
  caption(def.name);
}

// --- settings ---------------------------------------------------------------
function buildSettings() {
  const body = $('settings-body');
  body.innerHTML = '';
  for (const item of Settings.SCHEMA) {
    if (item.group) {
      const h = document.createElement('div');
      h.className = 'group';
      h.textContent = item.group;
      body.appendChild(h);
      continue;
    }
    const row = document.createElement('div');
    row.className = 'row';
    const label = document.createElement('label');
    label.textContent = item.label;
    label.htmlFor = `set-${item.id}`;
    if (item.hint) {
      const hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = item.hint;
      label.appendChild(hint);
    }
    row.appendChild(label);

    if (item.type === 'range') {
      const val = document.createElement('span');
      val.className = 'val';
      const input = document.createElement('input');
      input.type = 'range'; input.id = `set-${item.id}`;
      input.min = item.min; input.max = item.max; input.step = item.step;
      input.value = Settings.get(item.id);
      const render = () => { val.textContent = Number(input.value).toFixed(2).replace(/\.00$/, ''); };
      render();
      input.addEventListener('input', () => {
        Settings.set(item.id, +input.value);
        render();
        if (item.id.startsWith('vol')) Audio.applyVolumes();
      });
      row.appendChild(input); row.appendChild(val);
    } else if (item.type === 'select') {
      const sel = document.createElement('select');
      sel.id = `set-${item.id}`;
      for (const [v, t] of item.options) {
        const o = document.createElement('option');
        o.value = v; o.textContent = t;
        if (Settings.get(item.id) === v) o.selected = true;
        sel.appendChild(o);
      }
      sel.addEventListener('change', () => {
        Settings.set(item.id, sel.value);
        if (item.id === 'palette' || item.id === 'glyphs') Palette.refresh();
      });
      row.appendChild(sel);
    } else {
      const b = document.createElement('button');
      b.className = 'toggle'; b.id = `set-${item.id}`;
      const render = () => { b.textContent = Settings.get(item.id) ? 'On' : 'Off'; };
      render();
      b.addEventListener('click', () => {
        Settings.set(item.id, !Settings.get(item.id));
        render();
        if (item.id.startsWith('vol') || item.id === 'muteBlur') Audio.applyVolumes();
      });
      row.appendChild(b);
    }
    body.appendChild(row);
  }

  const danger = document.createElement('div');
  danger.className = 'group';
  danger.textContent = 'Data';
  body.appendChild(danger);
  const row = document.createElement('div');
  row.className = 'row';
  row.innerHTML = '<label>Erase all progress<span class="hint">Unlocks, achievements, codex and settings.</span></label>';
  const b = document.createElement('button');
  b.className = 'toggle'; b.dataset.act = 'wipe'; b.textContent = 'Erase';
  row.appendChild(b);
  body.appendChild(row);
}

// --- ledger -----------------------------------------------------------------
function buildLedger() {
  const p = profile();
  $('tithe-count').textContent = `You hold ${p.tithe} tithe.`;
  const body = $('ledger-body');
  body.innerHTML = '';
  const cards = document.createElement('div');
  cards.className = 'cards';
  for (const node of Prog.LEDGER) {
    const owned = Prog.owned(node.id);
    const locked = node.needs && !Prog.owned(node.needs);
    const el = document.createElement('button');
    el.className = `card${owned ? ' owned' : locked ? ' locked' : ''}`;
    el.dataset.act = owned || locked ? '' : 'buy';
    el.dataset.id = node.id;
    el.disabled = owned || locked;
    el.innerHTML =
      `<div class="kind">${node.kind}</div><h4>${node.name}</h4><p>${node.text}</p>` +
      `<div class="cost">${owned ? 'held' : locked ? `needs ${Prog.LEDGER.find(n => n.id === node.needs)?.name}` : `${node.cost} tithe`}</div>`;
    cards.appendChild(el);
  }
  body.appendChild(cards);
}

// --- codex ------------------------------------------------------------------
let codexTab = 'virtues';
function buildCodex(tab = codexTab) {
  codexTab = tab;
  const tabs = $('codex-tabs');
  const TABS = [
    ['story', 'Story'], ['virtues', 'Virtues'], ['braids', 'Braids'], ['creatures', 'Creatures'],
    ['bosses', 'Bosses'], ['regions', 'The Vain'], ['achievements', 'Marks of Note'],
  ];
  // Build the tab strip once. Rebuilding it on every switch would destroy the
  // button the keyboard user is standing on.
  if (!tabs.children.length) {
    for (const [id, name] of TABS) {
      const b = document.createElement('button');
      b.dataset.act = 'codex-tab'; b.dataset.tab = id;
      b.textContent = name;
      tabs.appendChild(b);
    }
  }
  for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === tab));

  const body = $('codex-body');
  body.innerHTML = '';
  const p = profile();
  const add = html => { const d = document.createElement('div'); d.innerHTML = html; body.appendChild(d); };

  if (tab === 'story') {
    const seenAny = Cutscene.unlocked();
    add(`<p class="lede">${seenAny.length} of ${Object.keys(Cutscene.SCENES).length} scenes recovered.
      Everything the Vain has said to you, kept. Replay is available while a descent is in progress.</p>`);
    for (const [id, sc] of Object.entries(Cutscene.SCENES)) {
      const got = Cutscene.seen(id);
      if (!got) {
        add(`<div class="entry sealed"><span class="tag">unrecovered</span><h4>— — —</h4>
          <p>A scene you have not reached.</p></div>`);
        continue;
      }
      const lines = (sc.lines || []).map(l =>
        `<p>${l.who ? `<b>${l.who}</b> — ` : ''}${l.text}</p>`).join('');
      const canReplay = G.mode === 'playing' || G.mode === 'paused';
      add(`<div class="entry"><span class="tag">${sc.card ? 'chapter' : 'scene'}</span>
        <h4>${sc.title || (sc.lines?.[0]?.who || 'Scene')}</h4>
        ${sc.card ? `<p class="flavour">${sc.card}</p>` : ''}
        ${lines}
        ${canReplay ? `<p><button class="toggle" data-act="replay" data-id="${id}">Replay in engine</button></p>` : ''}
      </div>`);
    }
  } else if (tab === 'virtues') {
    for (const v of VIRTUE_LIST) {
      add(`<div class="entry">
        <span class="tag">${v.name}</span>
        <h4>Slot I — ${v.form.name}</h4><p>${v.form.desc}</p>
        <h4>Slot II — ${v.payload.name}</h4><p>${v.payload.desc}</p>
        <p><b>Taken from the world:</b> ${v.world}</p>
        <p class="flavour">${v.flavour}</p></div>`);
    }
  } else if (tab === 'braids') {
    const showAll = p.unlocks.includes('codexfull');
    const used = p.stats.braidsUsed || {};
    let shown = 0;
    for (const key of allBraidKeys()) {
      const named = NAMED[key];
      const seen = used[key] > 0;
      if (!seen && !showAll && !named) continue;
      if (!seen && !showAll) {
        add(`<div class="entry sealed"><span class="tag">unrecorded</span><h4>— — —</h4>
          <p>A named braid you have not yet thrown.</p></div>`);
        shown++;
        continue;
      }
      const [a, b] = key.split(':');
      add(`<div class="entry"><span class="tag">${VIRTUES[a].name} → ${VIRTUES[b].name}${named ? ' · named' : ''}</span>
        <h4>${braidName(key)}</h4><p>${named ? named.note : `${VIRTUES[a].form.desc} ${VIRTUES[b].payload.desc}`}</p>
        <p class="flavour">thrown ${used[key] || 0} times</p></div>`);
      shown++;
    }
    if (!shown) add('<p class="lede">Nothing recorded yet. Throw some braids.</p>');
  } else if (tab === 'creatures') {
    for (const [id, def] of Object.entries(ENEMY_DEFS)) {
      const seen = p.codex[`enemy:${id}`];
      add(`<div class="entry${seen ? '' : ' sealed'}">
        <span class="tag">${def.virtue ? VIRTUES[def.virtue].name : 'no virtue'}</span>
        <h4>${seen ? def.name : '— — —'}</h4>
        <p>${seen ? def.codex : 'Not yet met.'}</p></div>`);
    }
  } else if (tab === 'bosses') {
    for (const [id, def] of Object.entries(BOSSES)) {
      const seen = p.codex[`boss:${id}`];
      add(`<div class="entry${seen ? '' : ' sealed'}">
        <span class="tag">${def.secret ? 'unlisted' : REGIONS[Object.keys(REGIONS).find(r => REGIONS[r].boss === id)]?.name || ''}</span>
        <h4>${seen ? `${def.name} — ${def.title}` : '— — —'}</h4>
        <p>${seen ? def.codex : 'Not yet met.'}</p></div>`);
    }
  } else if (tab === 'regions') {
    for (const id of [...DESCENT, 'nulls']) {
      const r = REGIONS[id];
      const seen = p.codex[`region:${id}`];
      add(`<div class="entry${seen ? '' : ' sealed'}">
        <span class="tag">${r.secret ? 'unlisted' : `depth ${r.depth}`} · pressure: ${r.pressure}</span>
        <h4>${seen ? r.name : '— — —'}</h4>
        <p>${seen ? r.subtitle : 'Not yet walked.'}</p>
        ${seen ? r.lore.map(l => `<p class="flavour">${l}</p>`).join('') : ''}</div>`);
    }
  } else {
    add(`<p class="lede">${unlockedCount()} of ${ACHIEVEMENTS.length}.</p>`);
    for (const a of ACHIEVEMENTS) {
      const got = hasAch(a.id);
      if (a.hidden && !got) {
        add(`<div class="entry sealed"><span class="tag">sealed</span><h4>— — —</h4><p>Something you have not done yet.</p></div>`);
        continue;
      }
      add(`<div class="entry${got ? '' : ' sealed'}"><span class="tag">${got ? 'earned' : 'open'}</span>
        <h4>${a.name}</h4><p>${a.text}</p></div>`);
    }
  }
}

// --- marks ------------------------------------------------------------------
let pendingMarks = [];
function showMarks(offers, next, allowReroll = true) {
  pendingMarks = offers;
  $('marks-lede').textContent = next
    ? `The way down opens onto ${REGIONS[next]?.name || 'somewhere lower'}. Take one thing with you.`
    : 'Take one thing with you.';
  const body = $('marks-body');
  body.innerHTML = '';
  offers.forEach((m, i) => {
    const el = document.createElement('button');
    el.className = 'card';
    el.dataset.act = 'mark'; el.dataset.idx = String(i);
    el.innerHTML = `<div class="kind">${m.kind}${m.rare === 2 ? ' · rare' : ''}</div>
      <h4>${m.name}</h4><p>${m.text}</p>`;
    body.appendChild(el);
  });
  const skip = document.createElement('button');
  skip.className = 'card';
  skip.dataset.act = 'mark-skip';
  skip.innerHTML = `<div class="kind">Refuse</div><h4>Take nothing</h4>
    <p>Descend unchanged. Some Reckonings reward a Blank that stayed blank.</p>`;
  body.appendChild(skip);

  if (allowReroll && profile().unlocks.includes('reroll') && !G.flags.rerolled) {
    const rr = document.createElement('button');
    rr.className = 'card';
    rr.dataset.act = 'reroll';
    rr.innerHTML = `<div class="kind">Second Thoughts</div><h4>Reroll</h4><p>Once per descent.</p>`;
    body.appendChild(rr);
    G.flags.rerolled = true;
  }
  show('scr-marks', false);
  stack = [];
}

// --- endings ----------------------------------------------------------------
function showEndingChoice(canBreak) {
  const body = $('marks-body');
  $('marks-title').textContent = 'The Assay is still.';
  $('marks-lede').textContent =
    'Everything the Tithe ever took is in here, itemised, and none of it is yours. Decide.';
  body.innerHTML = '';
  const opts = [
    { id: 'repay', name: 'Repay', text: 'Push every virtue back out into the Vain. The world will be loud and dangerous and alive, and you will be nothing at all. Begins the next Reckoning.' },
    { id: 'keep', name: 'Keep', text: 'Take the engine. You become the thing that decides what a thing is worth. Nobody will ever take anything from you again, which is the trouble.' },
  ];
  if (canBreak) opts.push({
    id: 'break', name: 'Break', text: "Use what you found in Nulls' Row. Unmake the ledger itself so that nothing was ever owed — including the debt that made you.",
  });
  for (const o of opts) {
    const el = document.createElement('button');
    el.className = 'card';
    el.dataset.act = 'ending'; el.dataset.id = o.id;
    el.innerHTML = `<div class="kind">Ending</div><h4>${o.name}</h4><p>${o.text}</p>`;
    body.appendChild(el);
  }
  show('scr-marks', false);
}

const ENDING_TEXT = {
  repay: `You open your hands and the Vain takes it all back at once.\n\nThe Chalk Shallows flood. The Emberloom catches. Somewhere above, a district remembers its weight and comes down like a decision. None of it is yours and none of it is quiet.\n\nThe Ledger begins again, one line lower.`,
  keep: `You step into the balance and the balance accepts you.\n\nThe assessing does not stop. It was never the engine's idea. Things come to be weighed, and you weigh them, because there is a shape in you where that goes now.\n\nSomewhere down the line, something person-shaped and empty will come for you. You will recognise it.`,
  break: `You put the thing from Nulls' Row into the Assay and let go.\n\nThe ledger does not burn. It simply stops meaning anything: the columns fall out of agreement with each other, the debts unhook, and every virtue ever tithed is suddenly *nowhere in particular* — which is where they were all along.\n\nThe Vain does not become good. It becomes unowed. You go out of it the way a word goes out of use.`,
};

function showEnd(won, d) {
  const p = profile();
  $('end-title').textContent = won
    ? (d.ending === 'break' ? 'Unowed' : d.ending === 'keep' ? 'New Management' : 'Repaid')
    : 'Unmade';
  const body = $('end-body');
  const s = G.stats || {};
  body.innerHTML = won
    ? `<p style="white-space:pre-line">${ENDING_TEXT[d.ending] || ENDING_TEXT.repay}</p><hr>`
    : `<p class="lede">You come apart along the outline. Whatever you were holding sours where it falls, and the room goes on without you.</p>`;
  body.innerHTML += `
    <h3>The account</h3>
    <p>Seed <b>${d.seed}</b> · depth <b>${d.depth}</b> · ${fmtTime(d.time)}</p>
    <p>Virtues drawn <b>${s.virtuesDrawn || 0}</b> · braids thrown <b>${s.braids || 0}</b> ·
       things unmade <b>${s.kills || 0}</b> · props stripped <b>${s.propsDrained || 0}</b></p>
    <p>Marks taken: ${G.marks.length ? G.marks.map(m => m.name).join(', ') : 'none'}</p>
    <p><b>${d.tithe} tithe</b> carried out. You now hold ${p.tithe}.</p>`;

  if (won) {
    body.innerHTML += `<h3>Reckoning</h3><p>Descend again with the Vain paying closer attention.</p>
      <p>${[1, 2, 3, 4, 5].map(r => `<button class="toggle" data-act="reckoning" data-r="${r}">Reckoning ${r}</button>`).join(' ')}</p>`;
  }
  show('scr-end', false);
  stack = [];
  refreshTitle();
}

const fmtTime = t => `${Math.floor(t / 60)}m ${String(Math.floor(t % 60)).padStart(2, '0')}s`;

// Codex discovery — anything you meet is written down.
export function noteCodex(key) {
  const p = profile();
  if (p.codex[key]) return;
  p.codex[key] = true;
  markDirty();
}
