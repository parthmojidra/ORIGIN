// Achievements: badges for real money milestones. Pure logic (no DOM), so it is unit tested.
// Most badges unlock from the money ledger as things happen; a few (net worth, credit score) are checked monthly.

const L = (type, asset) => (f) => f.ledger.some((e) => e.type === type && (!asset || e.asset === asset));

export const ACHIEVEMENTS = [
  { id: 'kyc', icon: '🪪', title: 'Verified', desc: 'Complete your KYC and get a UPI ID.', test: L('kyc') },
  { id: 'salary', icon: '💼', title: 'First Payday', desc: 'Receive your first salary.', test: L('salary') },
  { id: 'fd', icon: '🏦', title: 'Safe Keeper', desc: 'Open your first fixed deposit.', test: L('fd-open') },
  { id: 'rd', icon: '🧱', title: 'Brick by Brick', desc: 'Start a recurring deposit.', test: L('rd-open') },
  { id: 'sip', icon: '🌱', title: 'Seed Planted', desc: 'Start your first SIP.', test: L('sip-start') },
  { id: 'share', icon: '📈', title: 'Shareholder', desc: 'Buy your first share on the Exchange.', test: L('buy', 'stock') },
  { id: 'etf', icon: '🧺', title: 'Whole Market', desc: 'Buy an ETF.', test: L('buy', 'etf') },
  { id: 'ipo', icon: '🔔', title: 'Day One', desc: 'Get shares allotted in an IPO.', test: L('ipo-allot') },
  { id: 'dividend', icon: '🎁', title: 'Paid to Own', desc: 'Receive your first dividend.', test: L('dividend') },
  { id: 'gold', icon: '🥇', title: 'Golden Touch', desc: 'Buy gold or silver.', test: (f) => L('metal-buy')(f) || L('sgb-buy')(f) || L('buy', 'etf')(f) && f.ledger.some((e) => e.type === 'buy' && /GOLD|SILV/.test(e.code || '')) },
  { id: 'card', icon: '💳', title: 'Never Late', desc: 'Pay your credit card bill on time.', test: L('card-ontime') },
  { id: 'itr', icon: '🧾', title: 'Taxpayer', desc: 'File your income tax return.', test: L('itr') },
  { id: 'film', icon: '🎬', title: 'Money Shorts Fan', desc: 'Watch a Money Short at the Cineplex.', test: (f, s) => (s.films || 0) >= 1 },
  { id: 'emergency', icon: '🛟', title: 'Safety Net', desc: 'Finish the Emergency Fund mission.', test: (f, s) => (s.missionsDone || []).includes('emergency') },
  { id: 'missions', icon: '🏁', title: 'Origin Graduate', desc: 'Finish all 8 missions of chapter 1.', test: (f, s) => (s.missionsDone || []).length >= 8, progress: (f, s) => [(s.missionsDone || []).length, 8] },
  { id: 'insured', icon: '☂️', title: 'Protected', desc: 'Buy health insurance.', test: (f) => (f.life?.policies || []).some((p) => p.kind === 'health') },
  { id: 'shield', icon: '🛡', title: 'Scam Buster', desc: 'Catch and report 5 scams on your phone.', test: (f, s) => (s.scams || 0) >= 5, progress: (f, s) => [Math.min(5, s.scams || 0), 5] },
  { id: 'chapter2', icon: '🎓', title: 'Origin Pro', desc: 'Finish all 8 missions of chapter 2.', test: (f, s) => (s.missionsDone || []).length >= 16, progress: (f, s) => [Math.max(0, (s.missionsDone || []).length - 8), 8] },
  { id: 'credit', icon: '⭐', title: 'Trusted Borrower', desc: 'Reach a credit score of 750.', monthly: true, test: (f, s) => (s.score || 0) >= 750, progress: (f, s) => [Math.max(300, s.score || 300) - 300, 450] },
  { id: 'nw15', icon: '🚀', title: 'Growing', desc: 'Grow your net worth to ₹15 lakh.', monthly: true, test: (f, s) => (s.nw || 0) >= 15e5, progress: (f, s) => [Math.max(0, s.nw || 0), 15e5] },
  { id: 'crore', icon: '👑', title: 'Crorepati', desc: 'Grow your net worth to ₹1 crore.', monthly: true, test: (f, s) => (s.nw || 0) >= 1e7, progress: (f, s) => [Math.max(0, s.nw || 0), 1e7] },
];

export class Achievements {
  /** @param {Record<string,string>} [saved] id -> date unlocked */
  constructor(saved) { this.got = { ...(saved || {}) }; }
  serialize() { return { ...this.got }; }
  has(id) { return !!this.got[id]; }
  get count() { return Object.keys(this.got).length; }

  /**
   * Check badges against the money save and stats. Returns the badges newly unlocked.
   * @param {object} f  Finance
   * @param {{films?:number, missionsDone?:string[], score?:number, nw?:number}} stats
   * @param {boolean} [monthly] also check the monthly badges (net worth, credit score)
   */
  check(f, stats, monthly = false) {
    const fresh = [];
    for (const a of ACHIEVEMENTS) {
      if (this.got[a.id] || (a.monthly && !monthly)) continue;
      let ok = false; try { ok = !!a.test(f, stats); } catch { ok = false; }
      if (ok) { this.got[a.id] = f.date; fresh.push(a); }
    }
    return fresh;
  }

  /** Rows for the phone app: every badge with unlocked date or progress. */
  list(f, stats) {
    return ACHIEVEMENTS.map((a) => {
      const p = !this.got[a.id] && a.progress ? a.progress(f, stats) : null;
      return { ...a, date: this.got[a.id] || null, pct: p ? Math.max(0, Math.min(1, p[0] / p[1])) : null };
    });
  }
}
