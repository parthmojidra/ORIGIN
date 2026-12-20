import { describe, it, expect } from 'vitest';
import { askGuide, GUIDE, moneyChecklist } from '../src/data/guide.js';
import { Finance } from '../src/sim/Finance.js';
import { INTERIORS } from '../src/data/interiors.js';
import { buildingById } from '../src/data/buildings.js';

describe('Origin Guide (built-in, no AI)', () => {
  it('answers game questions from its own library', () => {
    expect(askGuide('where is the cinema?')[0].e.id).toBe('cinema');
    expect(askGuide('what should i do first')[0].e.id).toBe('first');
    expect(askGuide('when is the bank open')[0].e.q).toMatch(/open/i);
  });
  it("uses the experts' money notes too", () => {
    expect(askGuide('what is a sip')[0].e.q).toMatch(/SIP/);
    expect(askGuide('how is emi calculated')[0].e.q).toMatch(/EMI/);
  });
  it('understands common Hinglish words', () => {
    expect(askGuide('cinema kahan hai').length).toBeGreaterThan(0);
    expect(askGuide('dhokha se kaise bache')[0].e.id).toBe('scam');
  });
  it('every "take me there" points at a real building and counter', () => {
    for (const g of GUIDE.filter((x) => x.go)) {
      const b = buildingById[g.go.place]; expect(b, g.id).toBeTruthy();
      if (g.go.counter) expect(INTERIORS[g.go.floor || b.interior].counters.some((c) => c.id === g.go.counter), `${g.id} counter`).toBe(true);
    }
  });
  it('"My money" gives a checklist from fixed rules', () => {
    const f = new Finance(); f.lifeEvents = false;
    const r = moneyChecklist(f, { emergency: 0 });
    expect(r.items.some((x) => /KYC/.test(x.text))).toBe(true);
    expect(r.items.some((x) => /emergency fund/.test(x.text))).toBe(true);
  });
});
