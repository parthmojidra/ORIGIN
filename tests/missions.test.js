import { describe, it, expect } from 'vitest';
import { Missions, MISSIONS, levelFor, LEVELS, unlockLevel, emergencyFund } from '../src/game/Missions.js';
import { Finance } from '../src/sim/Finance.js';
import { buildingById } from '../src/data/buildings.js';
import { INTERIORS } from '../src/data/interiors.js';

/** Run a fin action and feed the ledger entries it produced into the missions, as the game does. */
function act(m, f, fn) {
  const n = f.ledger.length; fn();
  for (const entry of f.ledger.slice(n)) m.handle({ kind: 'ledger', entry }, f);
}

describe('starter missions (core game loop)', () => {
  it('two chapters of eight missions, each with a real place (or the phone or portfolio), a counter that exists there, a goal and a lesson', () => {
    expect(MISSIONS).toHaveLength(16);
    expect(MISSIONS.filter((x) => (x.chapter || 1) === 2)).toHaveLength(8);
    for (const ms of MISSIONS) {
      if (ms.phone || ms.panel) { expect(ms.goal.length).toBeGreaterThan(20); continue; }
      const b = buildingById[ms.place]; expect(b, ms.id).toBeTruthy();
      if (ms.counter) expect(INTERIORS[ms.floor || b.interior].counters.some((c) => c.id === ms.counter), `${ms.id} counter`).toBe(true);
      expect(ms.goal.length).toBeGreaterThan(20); expect(ms.lesson.length).toBeGreaterThan(40);
    }
  });

  it('levels 1 to 8 from XP, and advanced desks unlock by level', () => {
    expect(levelFor(0)).toBe(1); expect(levelFor(199)).toBe(1); expect(levelFor(200)).toBe(2); expect(levelFor(800)).toBe(5); expect(levelFor(1600)).toBe(8);
    expect(LEVELS).toEqual([0, 200, 400, 600, 800, 1100, 1400, 1600]);
    expect(unlockLevel('bank-deposits')).toBe(1); expect(unlockLevel('fno')).toBe(5); expect(unlockLevel('bond-desk')).toBe(3);
  });

  it('missions run strictly in order: doing a later one first does not skip ahead', () => {
    const f = new Finance(), m = new Missions();
    act(m, f, () => f.openFD(5000, 12));
    expect(m.current.id).toBe('kyc'); expect(m.xp).toBe(0);
  });

  it('the whole chain completes through real actions and reaches Level 5', () => {
    const f = new Finance(), m = new Missions(), log = [];
    m.on((e) => log.push(e));
    act(m, f, () => f.completeKYC('Tester'));
    act(m, f, () => f.takeJob('retail'));
    m.handle({ kind: 'service', id: 'calc:budget' }, f);
    // the FD done before the SIP and share counts when its mission comes up
    act(m, f, () => f.openFD(5000, 12));
    act(m, f, () => f.startSIP('FWIF', 2000, 5));
    f.clockHour = 11; act(m, f, () => f.buyShares('AFT', 1));
    m.handle({ kind: 'film' }, f);
    expect(m.current.id).toBe('emergency');
    expect(m.progressText(f).value).toBe(5000);
    act(m, f, () => f.openFD(95000, 12));
    expect(emergencyFund(f)).toBe(100000);
    m.handle({ kind: 'tick' }, f);
    expect(m.xp).toBe(800); expect(m.level).toBe(5);
    expect(log.filter((e) => e.levelUp).map((e) => e.level)).toEqual([2, 3, 4, 5]);
    expect(m.isUnlocked('fno')).toBe(true);
    // chapter 2
    expect(m.current.id).toBe('insure');
    act(m, f, () => f.buyPolicy('health', 500000));
    expect(m.current.id).toBe('scam');
    m.handle({ kind: 'scam', result: 'lost' }, f); expect(m.current.id).toBe('scam');
    m.handle({ kind: 'scam', result: 'caught' }, f);
    expect(m.current.id).toBe('ppf');
    act(m, f, () => f.depositPPF(5000));
    expect(m.current.id).toBe('diversify'); expect(m.progressText(f).value).toBe(3); // FD, shares, PPF
    act(m, f, () => f.buyFund('FWIF', 5000));
    m.handle({ kind: 'tick' }, f);
    expect(m.current.id).toBe('credit');
    m.handle({ kind: 'ledger', entry: { type: 'card-ontime' } }, f);
    m.handle({ kind: 'service', id: 'tax-filing' }, f);
    m.handle({ kind: 'service', id: 'calc:goal' }, f);
    expect(m.current.id).toBe('networth'); expect(m.allDone).toBe(false);
    expect(m.xp).toBe(1500); expect(m.level).toBe(7);
  });

  it('progress saves and restores', () => {
    const m = new Missions(); const f = new Finance();
    act(m, f, () => f.completeKYC('A'));
    const back = new Missions(JSON.parse(JSON.stringify(m.serialize())));
    expect(back.done).toEqual(['kyc']); expect(back.xp).toBe(100); expect(back.current.id).toBe('job');
  });

  it('players who already did things before missions existed are credited in order', () => {
    const f = new Finance(); f.completeKYC('B'); f.takeJob('retail');
    const m = new Missions(); m.handle(null, f);
    expect(m.done).toEqual(['kyc', 'job']); expect(m.current.id).toBe('budget');
  });
});

import { findPath, dotsAlong } from '../src/game/PathFind.js';
import { CollisionWorld } from '../src/world/Collision.js';
describe('floor path to a desk', () => {
  it('walks around a desk in the way', () => {
    const col = new CollisionWorld(Infinity); col.addBox(0, 0, 8, 1, 1.1); // a long desk across the room
    const p = findPath(col, { x: 0, z: 6 }, { x: 0, z: -6 }, { minX: -10, maxX: 10, minZ: -8, maxZ: 8 });
    expect(p).not.toBeNull();
    expect(p[0]).toEqual({ x: 0, z: 6 }); expect(p[p.length - 1]).toEqual({ x: 0, z: -6 });
    for (let i = 1; i < p.length; i++) for (let k = 0; k <= 20; k++) {
      const x = p[i - 1].x + (p[i].x - p[i - 1].x) * k / 20, z = p[i - 1].z + (p[i].z - p[i - 1].z) * k / 20;
      expect(Math.abs(z) < 0.5 && Math.abs(x) < 4).toBe(false);
    }
  });
  it('is a straight line when nothing is in the way, and spaces arrows evenly', () => {
    const col = new CollisionWorld(Infinity);
    const p = findPath(col, { x: 0, z: 5 }, { x: 0, z: -5 }, { minX: -6, maxX: 6, minZ: -6, maxZ: 6 });
    expect(p.length).toBe(2);
    const d = dotsAlong(p, 1, 1, 1); expect(d.length).toBe(9); expect(d[0].z).toBeCloseTo(4);
  });
});

import { Achievements, ACHIEVEMENTS } from '../src/game/Achievements.js';
import { Finance } from '../src/sim/Finance.js';
describe('achievements', () => {
  it('unlock from the ledger once, and monthly badges only on the monthly check', () => {
    const f = new Finance(); const a = new Achievements();
    expect(a.check(f, {})).toEqual([]);
    f.ledger.push({ type: 'fd-open', date: f.date });
    expect(a.check(f, {}).map((x) => x.id)).toEqual(['fd']);
    expect(a.check(f, {})).toEqual([]); // not twice
    expect(a.check(f, { nw: 2e7, score: 800 }).map((x) => x.id)).toEqual([]);
    expect(a.check(f, { nw: 2e7, score: 800 }, true).map((x) => x.id).sort()).toEqual(['credit', 'crore', 'nw15']);
    const b = new Achievements(a.serialize()); expect(b.count).toBe(4);
  });
  it('list shows progress for locked numeric badges', () => {
    const a = new Achievements(); const rows = a.list(new Finance(), { nw: 7.5e5, missionsDone: ['kyc', 'job'] });
    expect(rows).toHaveLength(ACHIEVEMENTS.length);
    expect(rows.find((r) => r.id === 'nw15').pct).toBeCloseTo(0.5);
    expect(rows.find((r) => r.id === 'missions').pct).toBeCloseTo(0.25);
  });
});
