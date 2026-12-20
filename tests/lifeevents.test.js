import { describe, it, expect } from 'vitest';
import { Finance } from '../src/sim/Finance.js';

describe('life happens events', () => {
  it('brings surprise bills and good news over two years, all logged with a lesson', () => {
    const f = new Finance(); f.completeKYC('Event Tester');
    f.advance(730);
    const ev = f.ledger.filter((e) => e.type === 'event' && e.amount >= 0); // the story entries; the payments are logged separately
    expect(ev.length).toBeGreaterThan(4);
    for (const e of ev) expect((e.note || '').length).toBeGreaterThan(10);
    expect(Number.isFinite(f.cash)).toBe(true);
  });
  it('health insurance pays hospital bills after the waiting period', () => {
    const f = new Finance(); f.completeKYC('Insured Tester');
    f.buyPolicy('health', 1000000);
    f.advance(1500);
    const bills = f.ledger.filter((e) => e.type === 'event' && /Hospital bill/.test(e.name));
    const paid = bills.filter((e) => /insurance paid/.test(e.note || ''));
    if (bills.length) expect(paid.length).toBeGreaterThan(0);
    expect(f.life.policies.find((p) => p.kind === 'health')).toBeTruthy();
  });
  it('can be switched off', () => {
    const f = new Finance(); f.completeKYC('Quiet Tester'); f.lifeEvents = false;
    f.advance(365);
    expect(f.ledger.filter((e) => e.type === 'event').length).toBe(0);
  });
});
