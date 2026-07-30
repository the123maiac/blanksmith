// Deterministic seeded RNG. Every run is reproducible from its seed word, which
// is what makes "Seeded Descent" (share a seed with a friend) possible.

const A = 0x9E3779B9;

/** Hash any string into a 32-bit seed. */
export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export class RNG {
  constructor(seed = Date.now()) {
    this.s = (typeof seed === 'string' ? hashSeed(seed) : seed >>> 0) || 1;
  }
  /** mulberry32 — fast, small state, good enough distribution for level gen. */
  next() {
    this.s = (this.s + A) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n) { return Math.floor(this.next() * n); }
  range(a, b) { return a + this.next() * (b - a); }
  irange(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p) { return this.next() < p; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  /** Weighted pick. `items` is [{w, ...}] or a parallel weights array. */
  weighted(items, weightOf = it => it.w ?? 1) {
    let total = 0;
    for (const it of items) total += weightOf(it);
    let r = this.next() * total;
    for (const it of items) { r -= weightOf(it); if (r <= 0) return it; }
    return items[items.length - 1];
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  /** Pick n distinct entries. */
  sample(arr, n) { return this.shuffle(arr.slice()).slice(0, n); }
  /** A child generator, so consuming numbers in one system can't desync another. */
  fork() { return new RNG((this.s ^ Math.imul(this.int(0xffffff) | 1, A)) >>> 0); }
  angle() { return this.next() * Math.PI * 2; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
}

// --- Seed words -------------------------------------------------------------
// Human-typable, in-fiction seeds. "MARL-KETTLE-9" reads like a ledger entry.
const S1 = ['MARL', 'CHALK', 'SILT', 'EMBER', 'GNAW', 'HUSH', 'GLASS', 'VAIN', 'TITHE', 'RIME',
  'SPINE', 'CLINK', 'BRINE', 'WICK', 'LOAM', 'SALT'];
const S2 = ['KETTLE', 'WADER', 'LOOM', 'MOTH', 'INDEX', 'BLOOM', 'PANE', 'SHUTTLE', 'LEDGER',
  'MARGIN', 'ASSAY', 'HOLLOW', 'CHOIR', 'CRUMB', 'STILT'];

export function makeSeedWord(rng = new RNG(Date.now())) {
  return `${rng.pick(S1)}-${rng.pick(S2)}-${rng.irange(1, 99)}`;
}

/** 1D value noise — used for tide lines, drift fields, cave walls. */
export function valueNoise1D(rng, len, octaves = 3) {
  const out = new Float32Array(len);
  let amp = 1, freq = 4, norm = 0;
  for (let o = 0; o < octaves; o++) {
    const pts = [];
    for (let i = 0; i <= freq; i++) pts.push(rng.next() * 2 - 1);
    for (let i = 0; i < len; i++) {
      const t = i / len * freq;
      const i0 = Math.floor(t), f = t - i0;
      const s = f * f * (3 - 2 * f);
      out[i] += (pts[i0] * (1 - s) + pts[i0 + 1] * s) * amp;
    }
    norm += amp; amp *= 0.5; freq *= 2;
  }
  for (let i = 0; i < len; i++) out[i] /= norm;
  return out;
}
