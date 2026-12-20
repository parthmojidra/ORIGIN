import { describe, it, expect } from 'vitest';
import { Finance } from '../src/sim/Finance.js';
import { MALL } from '../src/sim/Life.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { INTERIORS } from '../src/data/interiors.js';
import { CITY_FACTORIES } from '../src/ui/CityServices.js';

describe('ORIGIN Mall', () => {
  it('ground floor: three showrooms, the Wishlist Wall and the ATM (SuperMart and Payzo removed)', () => {
    const b = BUILDINGS.find((x) => x.id === 'mall'); expect(b.interior).toBe('mall');
    const m = INTERIORS.mall; expect(m.counters.map((c) => c.id)).toEqual(['mall-volt', 'mall-gold', 'mall-fashion', 'mall-wish', 'mall-atm']);
    for (const c of m.counters) expect(c.services.length).toBeGreaterThan(0);
    for (const id of ['jewellery', 'sale-maths', 'bnpl', 'wishlist', 'atm']) expect(typeof CITY_FACTORIES[id]).toBe('function');
  });
  it('jewellery: making charges and GST are lost on day one; it counts at buyback value', () => {
    const f = new Finance(); f.lifeEvents = false; const nw0 = f.snapshot().netWorth;
    const q = f.buyJewellery(10);
    expect(q.total).toBeCloseTo(q.gold * (1 + MALL.making) * (1 + MALL.gst), 0);
    expect(q.lossToday).toBeGreaterThan(q.gold * 0.15);
    const nw1 = f.snapshot().netWorth; expect(nw0 - nw1).toBeCloseTo(q.lossToday, -1);
  });
  it('pay later: three parts, a missed part costs a late fee and is reported like a missed EMI', () => {
    const f = new Finance(); f.lifeEvents = false; f.completeKYC('Payzo');
    const before = f.cash; const b = f.bnplBuy('Sneakers', 4500);
    expect(Math.round(before - f.cash)).toBe(1500);
    expect(f.snapshot().netWorth).toBeLessThan(before - 4400); // the two parts still owed count against net worth
    f.cash = 100; f.advance(31);
    expect(f.ledger.some((e) => e.type === 'emi-missed' && e.asset === 'bnpl')).toBe(true);
    f.cash = 50000; f.advance(60);
    expect(f.life.bnpl.length).toBe(0);
  });
  it('wishlist: cannot buy before 30 days; skipping keeps the money', () => {
    const f = new Finance(); f.lifeEvents = false;
    const w = f.wishAdd('New phone', 32000);
    expect(() => f.wishBuy(w.id)).toThrow();
    f.advance(30); const c = f.cash; f.wishBuy(w.id); expect(Math.round(c - f.cash)).toBe(32000);
    const w2 = f.wishAdd('Jacket', 8500); f.wishDrop(w2.id); expect(f.ledger.at(-1).type).toBe('wish-skip');
  });
});

import { isOpen, counterOpen } from '../src/data/hours.js';
import { SHOWPIECES } from '../src/world/Showpieces.js';
describe('R26 opening hours and showrooms', () => {
  it('exchange trades 9:15 to 3:30 on weekdays only', () => {
    expect(isOpen('stock-exchange', 10, '2026-04-01').open).toBe(true); // Wednesday
    expect(isOpen('stock-exchange', 16, '2026-04-01').open).toBe(false);
    expect(isOpen('stock-exchange', 10, '2026-04-05').open).toBe(false); // Sunday
  });
  it('bank closes on Sundays and 2nd and 4th Saturdays; the ATM never closes', () => {
    expect(isOpen('bank', 11, '2026-04-11').open).toBe(false); // 2nd Saturday
    expect(isOpen('bank', 11, '2026-04-04').open).toBe(true); // 1st Saturday
    expect(isOpen('bank', 17, '2026-04-01').open).toBe(false);
    expect(counterOpen('mall', 'mall', 'mall-atm', 3, '2026-04-05').open).toBe(true);
  });
  it('mall showrooms close at 10 pm, the Cineplex at midnight', () => {
    expect(counterOpen('mall', 'mall', 'mall-volt', 22.5, '2026-04-01').open).toBe(false);
    expect(counterOpen('cinema', 'mall', 'cine-tickets', 22.5, '2026-04-01').open).toBe(true);
    expect(counterOpen('cinema', 'mall', 'cine-tickets', 0.5, '2026-04-01').open).toBe(false);
  });
  it('each showroom has four showpieces with a lesson and a try-on', () => {
    for (const s of ['mall-volt', 'mall-gold', 'mall-fashion']) {
      const list = SHOWPIECES.filter((p) => p.store === s); expect(list).toHaveLength(4);
      for (const p of list) { expect(p.lesson.length).toBeGreaterThan(20); expect(p.try).toMatch(/Try/); }
    }
  });
});
