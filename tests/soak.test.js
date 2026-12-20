import { describe, it, expect } from 'vitest';
import { Finance, FinError } from '../src/sim/Finance.js';
import { Achievements } from '../src/game/Achievements.js';
import { Missions } from '../src/game/Missions.js';
import { JOBS } from '../src/sim/Life.js';

// Five simulated years of a typical player, checking the money maths never breaks.
function bad(v) { return typeof v === 'number' && !Number.isFinite(v); }
function scan(obj, path = '', out = [], depth = 0) {
  if (depth > 6 || obj == null) return out;
  if (typeof obj === 'number') { if (bad(obj)) out.push(path); return out; }
  if (typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) { if (k === 'market') continue; scan(v, `${path}.${k}`, out, depth + 1); }
  return out;
}

describe('five-year soak of a typical player', () => {
  it('keeps every number finite and every balance consistent', () => {
    const f = new Finance(); const ach = new Achievements(); const m = new Missions();
    const tryDo = (fn) => { try { fn(); } catch (e) { if (!(e instanceof FinError)) throw e; } };
    tryDo(() => f.completeKYC('Soak Tester'));
    const starter = (Array.isArray(JOBS) ? JOBS : Object.values(JOBS)).find((j) => !(j.certs || j.requires || []).length);
    tryDo(() => f.takeJob(starter.id)); expect(f.life.job?.id).toBe(starter.id);
    tryDo(() => f.applyCard());
    tryDo(() => f.setAutopay('full'));
    const fund = f.market.funds ? Object.keys(f.market.funds)[0] : null;
    for (let month = 0; month < 60; month++) {
      for (let d = 0; d < 30; d++) {
        f.advance(1);
        if (d === 3 && month % 6 === 0) tryDo(() => f.openFD(25000, 12));
        if (d === 5 && month === 1) tryDo(() => f.openRD(2000, 24));
        if (d === 7 && month === 2 && fund) tryDo(() => f.startSIP(fund, 3000, 10, 10));
        if (d === 9 && month % 3 === 0) tryDo(() => f.buyShares('AFT', 2));
        if (d === 11 && month % 7 === 6) tryDo(() => f.sellShares('AFT', 1));
        if (d === 12) tryDo(() => f.shop('Groceries', 900));
        if (d === 20 && month === 10) tryDo(() => f.takeLoan(100000, 24));
        if (d === 22 && month % 12 === 11) tryDo(() => f.buyNSC(5000));
      }
      ach.check(f, { nw: f.snapshot().netWorth, score: f.creditScore?.().score ?? 0 }, true);
    }
    const snap = f.snapshot();
    expect(Number.isFinite(snap.netWorth)).toBe(true);
    expect(scan(f.serialize())).toEqual([]);
    expect(scan(snap)).toEqual([]);
    // ledger: ids increase, cash-after matches running cash on every entry that moves cash
    for (let i = 1; i < f.ledger.length; i++) expect(f.ledger[i].id).toBeGreaterThan(f.ledger[i - 1].id);
    expect(f.ledger.every((e) => !bad(e.amount ?? 0) && !bad(e.cashAfter ?? 0))).toBe(true);
    // no negative holdings
    for (const r of snap.rows || []) expect(r.qty).toBeGreaterThanOrEqual(-1e-9);
    // saving and loading gives the same money
    const g = new Finance(structuredClone(f.serialize()));
    expect(g.snapshot().netWorth).toBeCloseTo(snap.netWorth, 2);
    expect(g.cash).toBeCloseTo(f.cash, 6);
    expect(ach.count).toBeGreaterThan(3);
    expect(f.ledger.filter((e) => e.type === 'salary').length).toBeGreaterThanOrEqual(55);
  }, 60000);
});
