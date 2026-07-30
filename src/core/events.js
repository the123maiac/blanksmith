// Tiny synchronous event bus. Systems talk through this instead of reaching
// into each other: achievements, audio and the HUD all listen, none of them
// are known to the code that fires the event.

const map = new Map();

export const on = (evt, fn) => {
  if (!map.has(evt)) map.set(evt, new Set());
  map.get(evt).add(fn);
  return () => off(evt, fn);
};
export const off = (evt, fn) => { map.get(evt)?.delete(fn); };
export const once = (evt, fn) => {
  const un = on(evt, (...a) => { un(); fn(...a); });
  return un;
};
export function emit(evt, payload) {
  const set = map.get(evt);
  if (!set) return;
  for (const fn of set) {
    try { fn(payload); } catch (e) { console.error(`[events] ${evt}`, e); }
  }
}
export const clearAll = () => map.clear();
