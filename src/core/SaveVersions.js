// Numbered save versions. Each step upgrades a save from version n to n + 1, and saves climb the steps in order,
// so a player's progress survives every update. Add a new step (and bump the version) whenever the save shape changes.
import { CITY } from '../config.js';

export const STATE_VERSION = 3;
export const FIN_VERSION = 3;

/** Game state (position, settings, missions, ...). */
export const STATE_STEPS = {
  // v1 -> v2: Round 16 core city. Cars and transport are gone, and the map is smaller.
  1(s) {
    delete s.activeCar; delete s.ride; delete s.driving;
    const p = s.player;
    if (p && (Math.abs(p.x) > CITY.bound || Math.abs(p.z) > CITY.boundZ)) delete s.player; // outside today's city: start at home
    return s;
  },
  // v2 -> v3: Round 18-19 missions. Drop malformed mission or report data so it is rebuilt from the money save.
  2(s) {
    if (s.missions && (typeof s.missions !== 'object' || !Array.isArray(s.missions.done))) delete s.missions;
    if (s.report && (typeof s.report.month !== 'string' || typeof s.report.startNW !== 'number')) delete s.report;
    return s;
  },
};

/** Money save. Runs inside Finance after loading, so it can use its methods (`f` is the Finance object). */
export const FIN_STEPS = {
  // v1 -> v2: vehicles were removed in Round 16. Bought cars still paid insurance every year, so sell them back
  // at today's value; the company car (a gift) just goes.
  1(f) {
    for (const car of f.garage || []) {
      if (car.gift) continue;
      const value = Math.round(f.carValueNow(car) * 100) / 100;
      if (value > 0) {
        f.cash += value;
        f._log({ type: 'car-sold', asset: 'vehicle', code: car.id, name: 'Vehicle sold back (cars left the city)', amount: value, note: 'Cars were removed from Origin, so your vehicle was sold at its current value.' });
      }
    }
    f.garage = [];
    return f;
  },
  // v2 -> v3: Round 25. JP Mojidra Bank (JPM) became Origin Bank (ORIB): the listed share, its bond and its
  // F&O contracts. Holdings, orders, prices, history and ledger lines are renamed in place, so nothing is lost.
  2(f) { return f; }, // the rename itself runs on the raw save before loading: see renameOldBank
};

const RENAME = { JPM: 'ORIB', JPM29: 'ORIB29' };
const fixStr = (s) => RENAME[s] ?? s.replace(/JP Mojidra Bank/g, 'Origin Bank').replace(/\bJPM29\b/g, 'ORIB29').replace(/\bJPM\b/g, 'ORIB');
function renameDeep(o, seen) {
  if (!o || typeof o !== 'object' || seen.has(o) || Object.isFrozen(o)) return;
  seen.add(o);
  if (o instanceof Map) { for (const [k, v] of [...o]) { const nk = typeof k === 'string' ? fixStr(k) : k; if (typeof v === 'string') o.set(k, fixStr(v)); else renameDeep(v, seen); if (nk !== k) { o.set(nk, o.get(k)); o.delete(k); } } return; }
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (typeof v === 'string') o[k] = fixStr(v); else if (typeof v === 'object') renameDeep(v, seen);
    const nk = fixStr(k);
    if (nk !== k && !(nk in o)) { o[nk] = o[k]; delete o[k]; }
  }
}
export { renameDeep };
/** Raw money saves from before v3 (Round 25): rename JPM to ORIB before the market loads, so it is not retired. */
export function renameOldBank(saved) { if (!saved || (saved.v || 1) >= 3) return saved; const c = structuredClone(saved); renameDeep(c, new WeakSet()); return c; }

/** Climb from `from` to `to` with the given steps. Unknown or future versions are left as they are. */
export function upgrade(obj, from, to, steps) {
  let v = Number.isInteger(from) && from > 0 ? from : 1;
  while (v < to) { if (steps[v]) obj = steps[v](obj) || obj; v++; }
  return obj;
}
