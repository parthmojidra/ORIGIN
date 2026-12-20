import { describe, it, expect } from 'vitest';
import { Finance } from '../src/sim/Finance.js';
import { GYM_PLANS, HOSPITAL, MEDICINES, DIPLOMAS, NO_COST_EMI } from '../src/sim/Life.js';
import { BUILDINGS, DISTRICTS, buildingById } from '../src/data/buildings.js';
import { INTERIORS } from '../src/data/interiors.js';
import { CITY } from '../src/config.js';
import { AGENT_COUNTER } from '../src/data/interiors.js';

describe('round 16 core city', () => {
  it('is a compact 3 × 3 grid with six core places: Bank, Tower and Exchange in the middle', () => {
    expect(CITY.blocks.length).toBe(3); expect(CITY.blocksZ.length).toBe(3);
    expect(BUILDINGS.map((b) => b.id).sort()).toEqual(['accofintra-hq', 'bank', 'calc-centre', 'home', 'mall', 'stock-exchange']);
    for (const id of ['school', 'car-showroom', 'clothing-store', 'fuel-station', 'supermart', 'hospital']) expect(buildingById[id]).toBeFalsy();
    expect(buildingById.bank.z).toBe(0); expect(buildingById['stock-exchange'].z).toBe(0); expect(Math.abs(buildingById['accofintra-hq'].z)).toBeLessThan(10);
    for (const b of BUILDINGS) { expect(Math.abs(b.x) + b.w / 2).toBeLessThan(CITY.bound); expect(Math.abs(b.z) + b.d / 2).toBeLessThan(CITY.boundZ); }
    for (const a of BUILDINGS) for (const b of BUILDINGS) if (a !== b) expect(Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2).toBe(false);
    for (const list of [DISTRICTS.residential, DISTRICTS.business, DISTRICTS.parks]) for (const [x, z] of list) expect(BUILDINGS.some((b) => Math.abs(b.x - x) < 25 && Math.abs(b.z - z) < 25)).toBe(false);
    expect(DISTRICTS.centralPark).toEqual([[0, 50]]);
  });
  it('the Cineplex is Level 2 of ORIGIN Mall, with the box office (snacks and food court removed)', () => {
    expect(INTERIORS.cinema.building).toBe('mall'); expect(buildingById.mall.interior).toBe('mall');
    expect(INTERIORS.cinema.counters.map((c) => c.id)).toEqual(['cine-tickets']);
    expect(buildingById.mall.x).toBe(-50); expect(buildingById.mall.z).toBe(50);
  });
  it('protection products are gone: no insurance counter, no insurance agent', () => {
    expect(INTERIORS.tower.counters.some((c) => c.id === 'insurance' || c.services.includes('insurance-desk'))).toBe(false);
    expect(Object.keys(AGENT_COUNTER)).not.toContain('insurance-consultant');
  });
});

describe('city life services', () => {
  it('gym: cost per visit falls the more you go', () => {
    const f = new Finance(); const c0 = f.cash;
    f.gymJoin('annual'); expect(f.cash).toBe(c0 - GYM_PLANS.annual.price);
    expect(f.gymVisit()).toBe(GYM_PLANS.annual.price);
    expect(() => f.gymVisit()).toThrow(/tomorrow/);
    f.advance(1); expect(f.gymVisit()).toBe(GYM_PLANS.annual.price / 2);
    expect(() => f.gymJoin('monthly')).toThrow(/runs until/);
  });
  it('hospital: no insurance means you pay; a health policy pays day care after the waiting period', () => {
    const f = new Finance();
    expect(f.hospitalVisit('daycare')).toMatchObject({ covered: 0, paid: HOSPITAL.daycare.price });
    f.buyPolicy('health', 500000);
    expect(f.hospitalVisit('daycare').why).toMatch(/waiting/);
    f.advance(31);
    expect(f.hospitalVisit('daycare')).toMatchObject({ covered: HOSPITAL.daycare.price, paid: 0 });
    expect(f.hospitalVisit('checkup').covered).toBe(HOSPITAL.checkup.price);
    expect(f.hospitalVisit('checkup').covered).toBe(0); // one free check-up a year
    expect(f.hospitalVisit('opd').covered).toBe(0);
  });
  it('pharmacy: generics save money', () => {
    const f = new Finance(), m = MEDICINES[1];
    expect(f.buyMedicine(m.id, true)).toEqual({ price: m.generic, saved: m.branded - m.generic });
  });
  it('school: pay upfront or with an education loan', () => {
    const f = new Finance(), d = DIPLOMAS[0], c0 = f.cash;
    f.enrolDiploma(d.id, 'loan'); expect(f.cash).toBe(c0); expect(f.loans.at(-1).kind).toBe('education');
    expect(() => f.enrolDiploma(d.id, 'full')).toThrow(/already/);
    f.enrolDiploma(DIPLOMAS[2].id, 'full'); expect(f.cash).toBe(c0 - DIPLOMAS[2].fee);
  });
  it('electronics: "no-cost" EMI costs more than paying in full', () => {
    const f = new Finance(), q = f.gadgetQuote('phone');
    expect(q.full).toBeCloseTo(q.g.price * (1 - NO_COST_EMI.cashDiscount), 2);
    expect(q.emiTotal).toBeGreaterThan(q.full);
    expect(() => f.buyGadget('phone', 'emi')).toThrow(/credit card/);
    const c0 = f.cash; f.buyGadget('phone', 'full'); expect(f.cash).toBeCloseTo(c0 - q.full, 2);
  });
});

describe('round 11', () => {
  it('Calculator Centre: one counter per calculator group, each with a named helper, covering every calculator', async () => {
    const { CALCULATORS } = await import('../src/sim/calculators.js');
    const cs = INTERIORS.calc.counters;
    expect(cs.length).toBe(8);
    for (const c of cs) { expect(c.helper.name).toBeTruthy(); expect(c.helper.tip.length).toBeGreaterThan(30); }
    const covered = new Set(cs.flatMap((c) => c.services.map((s) => s.replace('calc:', ''))));
    for (const k of CALCULATORS) expect(covered.has(k.id)).toBe(true);
  });
  it('cabins: Praney and Ujwal in the bank, Parth and Aanya in the tower', () => {
    expect(AGENT_COUNTER['bank-manager'].interior).toBe('bank');
    expect(AGENT_COUNTER['analyst'].interior).toBe('bank');
    expect(AGENT_COUNTER['financial-expert'].interior).toBe('tower');
    expect(AGENT_COUNTER['fund-manager'].interior).toBe('tower');
    for (const id of ['bank-manager', 'analyst-cabin', 'parth-cabin', 'aanya-cabin']) expect([...INTERIORS.bank.counters, ...INTERIORS.tower.counters].find((c) => c.id === id).cabin).toBe(true);
    expect(INTERIORS.tower.counters.find((c) => c.id === 'parth-cabin').services).not.toContain('ai-chat');
  });
});
