// Achievements are written as *instructions in disguise*: most of them name a
// technique the game never teaches directly. Reading the list is a tutorial for
// the second half of the skill ceiling.

import { G } from './state.js';
import { profile, markDirty, bumpStat } from '../core/save.js';
import { on, emit } from '../core/events.js';
import { breadth } from './director.js';
import * as Sfx from '../audio/sfx.js';

export const ACHIEVEMENTS = [
  { id: 'first_draw', name: 'First Theft', text: 'Draw a virtue out of anything.' },
  { id: 'first_braid', name: 'A Complete Sentence', text: 'Throw a braid with both slots filled.' },
  { id: 'first_boss', name: 'Something Fell', text: 'Fell any boss.' },
  { id: 'fill_vainling', name: 'Charity', text: 'Fill a Vainling by Setting a virtue into it.' },
  { id: 'margin', name: 'In the Margin', text: 'Find a Margin by drawing the Bind out of a wall.' },
  { id: 'vault', name: 'Correct Paperwork', text: 'Open a Vault lock with the right virtue.' },
  { id: 'ten_braids', name: 'Ten Ways to Say It', text: 'Use ten different braids in one descent.', hidden: false },
  { id: 'all_named', name: 'The Long Argument', text: 'Discover twenty named braids across all descents.' },
  { id: 'pure_five', name: 'Specialist', text: 'Throw five different Pure braids in one descent.' },
  { id: 'no_vent', name: 'Nothing Wasted', text: 'Clear a region without venting once.' },
  { id: 'overripe10', name: 'Playing With Cinders', text: 'Braid ten times with an overripe grain in one descent.' },
  { id: 'untouched', name: 'Unread', text: 'Clear five rooms in a row without taking damage.' },
  { id: 'strip', name: 'Nothing Left', text: 'Drain every prop in a single room.' },
  { id: 'wader', name: 'The Tide Went Out', text: 'Fell The Long Wader.' },
  { id: 'warpweft', name: 'Cut the Thread', text: 'Fell Warp & Weft.' },
  { id: 'gnawmother', name: 'Indigestion', text: 'Fell The Gnawmother.' },
  { id: 'index', name: 'Unrecorded', text: 'Fell The Index.' },
  { id: 'sirocco', name: 'Weighted Down', text: 'Fell Sirocco.' },
  { id: 'assay', name: 'Assessed', text: 'Fell The Assay.' },
  { id: 'firstblank', name: 'The Earlier Draft', text: 'Fell The First Blank.', hidden: true },
  { id: 'ending_repay', name: 'Paid Back', text: 'Choose to repay the Tithe.', hidden: true },
  { id: 'ending_keep', name: 'New Management', text: 'Choose to keep the Assay.', hidden: true },
  { id: 'ending_break', name: 'Unmade', text: 'Break the Assay. This requires something from Nulls\' Row.', hidden: true },
  { id: 'reck5', name: 'Reckoning V', text: 'Win a descent at Reckoning 5 or higher.' },
  { id: 'pacifist_room', name: 'Talked Past', text: 'Leave a fight room with every enemy still alive.' },
  { id: 'index_zero', name: 'Never Said Twice', text: 'Fell The Index without repeating a single braid.', hidden: true },
  { id: 'thrifty', name: 'Frugal', text: 'Fell a boss holding only still grains.' },
  { id: 'lore', name: 'The Whole Margin', text: 'Read fifteen fragments of the Vain.' },
];

const BY_ID = Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, a]));

export function has(id) { return !!profile().achievements[id]; }
export function unlock(id) {
  if (has(id)) return;
  const a = BY_ID[id];
  if (!a) return;
  profile().achievements[id] = Date.now();
  markDirty();
  Sfx.play('unlock');
  emit('toast', `Achievement — ${a.name}`);
}
export const unlockedCount = () => Object.keys(profile().achievements).length;

// --- run-scoped counters ----------------------------------------------------
let run = null;
export function beginRun() {
  run = {
    braidKeys: new Set(), pures: new Set(), vents: 0, overripe: 0,
    cleanRooms: 0, lore: 0, stillOnly: true,
  };
}

export function install() {
  on('player:drew', () => unlock('first_draw'));
  on('player:braided', ({ braid }) => {
    if (!run || !braid) return;
    if (!braid.raw) unlock('first_braid');
    run.braidKeys.add(braid.key);
    if (braid.mods?.pure) run.pures.add(braid.key);
    if (run.braidKeys.size >= 10) unlock('ten_braids');
    if (run.pures.size >= 5) unlock('pure_five');
    if (G.player?.slots.some(g => g && g.fresh > 0 && g.fresh < 0.25)) {
      run.overripe++;
      if (run.overripe >= 10) unlock('overripe10');
    }
    const named = new Set(Object.keys(profile().codex).filter(k => k.startsWith('braid:')));
    if (named.size >= 20) unlock('all_named');
  });
  on('player:vented', () => { if (run) run.vents++; });
  on('vainling:filled', () => unlock('fill_vainling'));
  on('secret:opened', () => unlock('margin'));
  on('vault:opened', () => unlock('vault'));
  on('lore:read', () => {
    if (!run) return;
    run.lore++;
    bumpStat('loreRead', 1);
    if ((profile().stats.loreRead || 0) >= 15) unlock('lore');
  });
  on('room:cleared', ({ damage, killed, total }) => {
    if (!run) return;
    if (damage === 0) { run.cleanRooms++; if (run.cleanRooms >= 5) unlock('untouched'); }
    else run.cleanRooms = 0;
    if (total > 0 && killed === 0) unlock('pacifist_room');
  });
  on('room:allDrained', () => unlock('strip'));
  on('boss:felled', ({ type }) => {
    unlock('first_boss');
    if (BY_ID[type]) unlock(type);
    if (G.player?.slots.every(g => !g || g.source === 'still')) unlock('thrifty');
    if (type === 'index' && run && run.braidKeys.size === G.player.braidHistory.length) unlock('index_zero');
  });
  on('region:cleared', () => {
    if (run && run.vents === 0) unlock('no_vent');
    if (run) run.vents = 0;
  });
  on('run:won', ({ ending, reckoning }) => {
    if (ending) unlock(`ending_${ending}`);
    if ((reckoning || 0) >= 5) unlock('reck5');
  });
}
