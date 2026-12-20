import { describe, it, expect } from 'vitest';
import { SCAMS, ScamShield, SCAM_GAP, SCAM_GAP_MISSION } from '../src/game/ScamCalls.js';
import { Finance } from '../src/sim/Finance.js';

describe('Scam Shield', () => {
  it('every script has lines, one way to catch it, one way to lose, and warning signs', () => {
    expect(SCAMS.length).toBeGreaterThanOrEqual(6);
    for (const s of SCAMS) {
      expect(s.lines.length).toBeGreaterThanOrEqual(2);
      expect(s.choices.some((c) => c.result === 'caught')).toBe(true);
      expect(s.choices.some((c) => c.result === 'lost' && c.loss > 0)).toBe(true);
      expect(s.flags.length).toBeGreaterThanOrEqual(3);
    }
  });
  it('rings after a long gap normally, and soon while the mission is active', () => {
    const a = new ScamShield(); let t = 0; while (!a.tick(1, false, () => 0.5)) t++;
    expect(t).toBeGreaterThanOrEqual(SCAM_GAP[0] - 1);
    const b = new ScamShield(); t = 0; while (!b.tick(1, true, () => 0.5)) t++;
    expect(t).toBeLessThanOrEqual(SCAM_GAP_MISSION[1]);
    const c = new ScamShield({ wait: 600 }); c.tick(0, true); expect(c.wait).toBeLessThanOrEqual(SCAM_GAP_MISSION[1]);
  });
  it('does not repeat the last three scripts, records results and saves', () => {
    const s = new ScamShield();
    for (let i = 0; i < 12; i++) { const p = s.pick(); expect(s.log.slice(-3).map((x) => x.id)).not.toContain(p.id); s.record(p.id, i % 3 ? 'caught' : 'lost', i % 3 ? 0 : 1000); }
    expect(s.caught).toBe(8); expect(s.fell).toBe(4); expect(s.lost).toBe(4000);
    const back = new ScamShield(JSON.parse(JSON.stringify(s.serialize()))); expect(back.caught).toBe(8);
  });
  it('a scam takes simulated money from the wallet, never more than is there', () => {
    const f = new Finance(); const before = f.cash;
    expect(f.scamLoss(40000, 'Voice clone')).toBe(40000); expect(Math.round(before - f.cash)).toBe(40000);
    f.cash = 1000; expect(f.scamLoss(50000, 'Fake group')).toBe(1000); expect(f.cash).toBe(0);
    expect(f.ledger.filter((e) => e.type === 'scam').length).toBe(2);
  });
});
