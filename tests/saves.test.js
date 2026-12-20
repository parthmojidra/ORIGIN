import { describe, it, expect } from 'vitest';
import { migrateState, defaultState } from '../src/core/Game.js';
import { STATE_VERSION, FIN_VERSION, upgrade, STATE_STEPS } from '../src/core/SaveVersions.js';
import { Finance } from '../src/sim/Finance.js';

describe('numbered save versions', () => {
  it('upgrades a version 1 game save from the old big city', () => {
    const old = { v: 1, player: { x: 240, z: -10, yaw: 1 }, activeCar: 'CAR0', journal: [{ a: 1 }], settings: { graphics: 'high' } };
    const s = migrateState(old, false);
    expect(s.v).toBe(STATE_VERSION);
    expect(s.activeCar).toBeUndefined();
    expect(s.player).toEqual(defaultState(false).player); // outside today's city, so back home
    expect(s.journal).toEqual([{ a: 1 }]); expect(s.settings.graphics).toBe('high');
    expect(old.activeCar).toBe('CAR0'); // the saved object itself is not changed
  });
  it('keeps a player who is inside the city and drops broken mission data', () => {
    const s = migrateState({ v: 2, player: { x: 10, z: 20, yaw: 0 }, missions: 'bad', report: { month: 5 } }, false);
    expect(s.player.x).toBe(10); expect(s.missions).toBeUndefined(); expect(s.report).toBeUndefined();
  });
  it('leaves saves from a newer version alone', () => {
    const o = { v: 99, x: 1 };
    expect(upgrade(o, 99, STATE_VERSION, STATE_STEPS)).toBe(o);
  });
  it('sells cars from a version 1 money save back at their value', () => {
    const f = new Finance();
    const saved = f.serialize(); saved.v = 1;
    saved.garage = [{ id: 'CAR0', catalogId: 'coupe', price: 0, bought: saved.start, gift: true }, { id: 'C1', catalogId: 'hatch', price: 600000, bought: saved.start }];
    const cash0 = saved.cash;
    const g = new Finance(saved);
    expect(g.v).toBe(FIN_VERSION); expect(g.garage).toEqual([]);
    expect(g.cash).toBeGreaterThan(cash0);
    expect(g.ledger.at(-1).type).toBe('car-sold');
    const again = new Finance(g.serialize()); expect(again.cash).toBe(g.cash); // upgrades run once
  });
  it('new games start on the latest versions', () => {
    expect(new Finance().v).toBe(FIN_VERSION); expect(defaultState(false).v).toBe(STATE_VERSION);
  });
});

describe('Round 25 save upgrade: JP Mojidra Bank becomes Origin Bank', () => {
  it('renames holdings, the bond and history in an old save', async () => {
    const { Finance } = await import('../src/sim/Finance.js');
    const f = new Finance(); f.completeKYC('Old Saver'); f.clockHour = 11; f.buyShares('ORIB', 5);
    let old = JSON.stringify(f.serialize ? f.serialize() : f).replace(/ORIB29/g, 'JPM29').replace(/ORIB/g, 'JPM').replace(/Origin Bank/g, 'JP Mojidra Bank');
    old = JSON.parse(old); old.v = 2;
    const g = new Finance(old);
    expect(g.v).toBe(3);
    expect(g.qty('ORIB')).toBe(5);
    expect(g.qty('JPM')).toBe(0);
    expect(JSON.stringify(g.ledger)).not.toContain('JPM');
    expect(g.market.price('ORIB')).toBeGreaterThan(0);
  });
});
