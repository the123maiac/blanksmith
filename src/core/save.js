// Persistence. One key holds the profile (permanent), one holds a suspended run.
// Writes are debounced and wrapped: a full disk/quota failure must never take
// the game down mid-fight, it just means this session won't persist.

const KEY_PROFILE = 'blanksmith.profile.v1';
const KEY_RUN = 'blanksmith.run.v1';

const DEFAULT_PROFILE = {
  version: 1,
  tithe: 0,
  unlocks: [],            // ledger node ids
  achievements: {},       // id -> unlocked timestamp
  codex: {},              // id -> true once seen
  cutscenes: {},          // scene id -> true once watched (and replayable)
  cosmetic: { skin: 'blank', palette: 'chalk' },
  ownedCosmetics: ['blank', 'chalk'],
  stats: {
    runs: 0, wins: 0, deaths: 0, bestDepth: 0, bestReckoning: 0,
    virtuesDrawn: 0, braids: 0, propsDrained: 0, bossesFelled: 0,
    timePlayed: 0, deepestRegion: '', braidsUsed: {},
  },
  endings: {},            // ending id -> true
  settings: null,         // filled by settings.js
};

let mem = null;           // in-memory profile
let dirty = false;
let timer = null;
let storageOk = true;

function read(key) {
  try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : null; }
  catch (e) { storageOk = false; console.warn('[save] read failed', e); return null; }
}
function write(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch (e) { storageOk = false; console.warn('[save] write failed', e); return false; }
}

/** Deep-ish merge so profiles written by older builds keep working. */
function migrate(raw) {
  if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_PROFILE);
  const p = structuredClone(DEFAULT_PROFILE);
  for (const k of Object.keys(p)) {
    if (raw[k] == null) continue;
    if (k === 'stats' || k === 'cosmetic') Object.assign(p[k], raw[k]);
    else p[k] = raw[k];
  }
  p.version = DEFAULT_PROFILE.version;
  return p;
}

export function loadProfile() {
  if (!mem) mem = migrate(read(KEY_PROFILE));
  return mem;
}
export const profile = () => mem || loadProfile();
export const storageAvailable = () => storageOk;

export function markDirty() {
  dirty = true;
  if (timer) return;
  timer = setTimeout(flush, 800);
}
export function flush() {
  clearTimeout(timer); timer = null;
  if (!dirty || !mem) return;
  dirty = false;
  write(KEY_PROFILE, mem);
}
export function update(fn) { fn(profile()); markDirty(); }

export function bumpStat(name, by = 1) {
  const s = profile().stats;
  s[name] = (s[name] || 0) + by;
  markDirty();
}
export function maxStat(name, v) {
  const s = profile().stats;
  if ((s[name] || 0) < v) { s[name] = v; markDirty(); }
}

// --- suspended run ----------------------------------------------------------
export const saveRun = snap => write(KEY_RUN, snap);
export const loadRun = () => read(KEY_RUN);
export function clearRun() {
  try { localStorage.removeItem(KEY_RUN); } catch { /* ignore */ }
}
export const hasRun = () => !!read(KEY_RUN);

export function wipeAll() {
  try { localStorage.removeItem(KEY_PROFILE); localStorage.removeItem(KEY_RUN); } catch { /* ignore */ }
  mem = structuredClone(DEFAULT_PROFILE);
  dirty = true; flush();
}

// Best-effort final write when the tab goes away.
addEventListener('pagehide', flush);
addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
