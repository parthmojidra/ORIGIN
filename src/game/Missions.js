// Origin's core game loop: two chapters of eight missions, one at a time, each with a lesson, a place to go and XP.
// XP raises the player's level (1 to 5), and levels unlock the advanced products.
// Pure logic, no DOM or 3D: the game feeds it events and reads its state, so it is easy to test.

export const MISSIONS = [
  {
    id: 'kyc', title: 'Get your KYC done', place: 'accofintra-hq', counter: 'fintech',
    goal: 'Complete your video KYC and get a UPI ID at the FinTech desk in AccoFinTra Tower.',
    lesson: 'KYC (Know Your Customer) proves who you are to banks and brokers. In real life it needs your PAN and Aadhaar, so never share them with anyone who calls or messages you.',
    done: (f) => !!f.life?.kyc, on: (e) => e.kind === 'ledger' && e.entry.type === 'kyc',
  },
  {
    id: 'job', title: 'Get your first job', place: 'accofintra-hq', counter: 'job-centre',
    goal: 'Pick a job at the Jobs and Budgeting desk in AccoFinTra Tower. Salary lands on the last day of each month.',
    lesson: 'Your gross salary is not what you take home: tax, EPF and professional tax come out first. The payslip shows the difference.',
    done: (f) => !!f.life?.job, on: (e) => e.kind === 'ledger' && e.entry.type === 'job',
  },
  {
    id: 'budget', title: 'Plan your salary with 50/30/20', place: 'calc-centre', counter: 'calc-protect',
    goal: 'Open the 50/30/20 budget calculator at the Calc Centre and try it with your salary.',
    lesson: 'Half your take-home pay for needs, 30% for wants, 20% for savings. Move the savings first, on salary day, and spend the rest freely.',
    on: (e) => e.kind === 'service' && e.id === 'calc:budget',
  },
  {
    id: 'fd', title: 'Open a fixed deposit', place: 'bank', counter: 'bank-deposits',
    goal: 'Open an FD of any amount at the Deposits counter in Origin Bank.',
    lesson: 'An FD locks money for a fixed time at a fixed rate. Safe and predictable, but breaking it early costs you some interest.',
    done: (f) => (f.fds || []).length > 0, on: (e) => e.kind === 'ledger' && e.entry.type === 'fd-open',
  },
  {
    id: 'sip', title: 'Start your first SIP', place: 'accofintra-hq', counter: 'sip-desk',
    goal: 'Start a monthly SIP in any mutual fund at the SIP desk in AccoFinTra Tower.',
    lesson: 'A SIP invests the same amount every month. You buy more units when prices are low and fewer when high, and time does the compounding.',
    done: (f) => (f.sips || []).length > 0, on: (e) => e.kind === 'ledger' && e.entry.type === 'sip-start',
  },
  {
    id: 'share', title: 'Buy your first share', place: 'stock-exchange', counter: 'trading',
    goal: 'Buy at least one share or ETF unit at the trading counter in the Stock Exchange.',
    lesson: 'A share is a small piece of a company. Its price moves every day. Every trade also has charges, so check them before you buy.',
    done: (f) => (f.ledger || []).some((e) => e.type === 'buy' && e.asset !== 'fund'),
    on: (e) => e.kind === 'ledger' && e.entry.type === 'buy' && e.entry.asset !== 'fund',
  },
  {
    id: 'short', title: 'Watch a Money Short', place: 'mall', floor: 'cinema', counter: 'cine-tickets',
    goal: 'Get a free ticket at the Cineplex Box Office and watch any Money Short. The Cineplex is on Level 2 of ORIGIN Mall: take the escalator.',
    lesson: 'Short films on SIPs, emergency funds, budgets and credit cards. Rewatch them any time: tickets are always free.',
    on: (e) => e.kind === 'film',
  },
  {
    id: 'emergency', title: 'Build a 3-month emergency fund', place: 'bank', counter: 'bank-deposits', target: 100000,
    goal: 'Keep at least ₹1,00,000 safe and easy to reach: in FDs or the Origin Liquid ETF.',
    lesson: 'An emergency fund covers 3 to 6 months of expenses, for a job loss or a hospital bill. Keep it safe and liquid, never in shares.',
    progress: (f) => emergencyFund(f), done: (f) => emergencyFund(f) >= 100000,
  },
  // ---------------- Chapter 2: protect, plan and grow
  {
    id: 'insure', chapter: 2, title: 'Buy health insurance', place: 'bank', counter: 'bank-insurance',
    goal: 'Buy a health insurance policy at the new Insurance counter in Origin Bank. Hitesh can explain the options.',
    lesson: 'Life happens: in Origin a hospital visit or a surprise bill can come any month. Health cover pays hospital bills after a 30-day waiting period for illness, so buy it before you need it.',
    done: (f) => (f.life?.policies || []).some((p) => p.kind === 'health' && p.active), on: (e) => e.kind === 'ledger' && e.entry.type === 'policy',
  },
  {
    id: 'scam', chapter: 2, title: 'Catch a scam', phone: 'shield',
    goal: 'A suspicious call or message will reach your phone soon. Spot the warning signs and report it in the Scam Shield app.',
    lesson: 'Real banks, police and KYC teams never ask for your PIN, OTP or money over a call. In real life, report fraud on the 1930 helpline or at cybercrime.gov.in.',
    on: (e) => e.kind === 'scam' && e.result === 'caught',
  },
  {
    id: 'ppf', chapter: 2, title: 'Start saving for retirement', place: 'accofintra-hq', counter: 'govt-savings',
    goal: 'Open a PPF account at the Small Savings counter, or start NPS at the Retirement desk, in AccoFinTra Tower.',
    lesson: 'PPF locks money for 15 years at a government-set rate with tax-free interest. Starting early matters more than starting big: time does most of the work.',
    done: (f) => !!f.ppf || (f.ledger || []).some((e) => e.type === 'nps'), on: (e) => e.kind === 'ledger' && (e.entry.type === 'ppf-deposit' || e.entry.type === 'nps'),
  },
  {
    id: 'diversify', chapter: 2, title: 'Spread your money', place: 'accofintra-hq', counter: 'commodities', target: 4,
    goal: 'Hold 4 different kinds of assets at once, for example a mutual fund, shares, an FD and gold. Gold is at the Gold and Commodities desk.',
    lesson: 'Different assets rise and fall at different times. Spreading money across them (diversification) means one bad year does not sink everything.',
    progress: (f) => assetKinds(f), done: (f) => assetKinds(f) >= 4, count: true,
  },
  {
    id: 'credit', chapter: 2, title: 'Build your credit score', place: 'bank', counter: 'bank-accounts',
    goal: 'Get a credit card at the Accounts counter in Origin Bank, use it, and pay one bill in full and on time.',
    lesson: 'Paying the full card bill by the due date costs no interest and builds your credit score. A good score (750 or more) gets you cheaper loans later.',
    done: (f) => (f.ledger || []).some((e) => e.type === 'card-ontime'), on: (e) => e.kind === 'ledger' && e.entry.type === 'card-ontime',
  },
  {
    id: 'tax', chapter: 2, title: 'Understand your tax', place: 'accofintra-hq', counter: 'tax-office',
    goal: 'Visit the Tax Desk in AccoFinTra Tower and compare the old and new tax regimes for your salary.',
    lesson: 'Under the new regime, income up to ₹12 lakh a year has no tax after the rebate (₹12.75 lakh for salaried people). The old regime can still win if you have large deductions.',
    on: (e) => e.kind === 'service' && e.id === 'tax-filing',
  },
  {
    id: 'goal', chapter: 2, title: 'Plan a life goal', place: 'calc-centre', counter: 'calc-goal',
    goal: 'Use the Goal calculator at the Calc Centre to plan a bike, a home or a holiday, adjusted for inflation.',
    lesson: 'A goal with an amount and a date becomes a monthly SIP you can start today. Always add inflation: ₹5 lakh today costs more in five years.',
    on: (e) => e.kind === 'service' && e.id === 'calc:goal',
  },
  {
    id: 'networth', chapter: 2, title: 'Grow your net worth to ₹15 lakh', target: 1500000, panel: 'portfolio',
    goal: 'Keep earning, saving and investing until your net worth reaches ₹15 lakh. Use the Time tab in your portfolio to jump ahead.',
    lesson: 'Net worth is everything you own minus everything you owe. Salary saved, SIPs and time are what grow it, not one lucky trade.',
    progress: (f) => Math.max(0, Math.round(f.snapshot?.().netWorth || 0)), done: (f) => (f.snapshot?.().netWorth || 0) >= 1500000,
  },
];

/** How many different kinds of assets the player holds (cash and vehicles do not count). */
export function assetKinds(f) {
  try { const a = f.snapshot().alloc; return Object.entries(a).filter(([k, v]) => k !== 'Cash' && k !== 'Vehicles' && v > 1000).length; } catch { return 0; }
}

export const XP_PER_MISSION = 100;
export const LEVELS = [0, 200, 400, 600, 800, 1100, 1400, 1600]; // XP needed for levels 1 to 8
export const levelFor = (xp) => LEVELS.reduce((lvl, need, i) => (xp >= need ? i + 1 : lvl), 1);

// Advanced products open as the player levels up, so a new player is not shown everything at once.
export const UNLOCKS = { 'bond-desk': 3, 'gold-desk': 3, property: 4, epf: 4, fno: 5 };
export const unlockLevel = (serviceId) => UNLOCKS[serviceId] || 1;

/** Money kept safe and easy to reach: active FDs (principal) plus the Origin Liquid ETF at today's price. */
export function emergencyFund(f) {
  const fds = (f.fds || []).filter((d) => d.status === 'active').reduce((s, d) => s + d.principal, 0);
  let liq = 0;
  try { const q = f.qty ? f.qty('FWLIQ') : 0; if (q) liq = q * (f.market?.price?.('FWLIQ') || 0); } catch { liq = 0; }
  return Math.round(fds + liq);
}

export class Missions {
  constructor(saved = null) {
    const s = saved || {};
    this.done = Array.isArray(s.done) ? s.done.filter((id) => MISSIONS.some((m) => m.id === id)) : [];
    this.xp = Number.isFinite(s.xp) ? s.xp : this.done.length * XP_PER_MISSION;
    this.listeners = new Set();
  }
  serialize() { return { done: [...this.done], xp: this.xp }; }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit(e) { for (const fn of this.listeners) fn(e); }

  get level() { return levelFor(this.xp); }
  get current() { return MISSIONS.find((m) => !this.done.includes(m.id)) || null; }
  get allDone() { return this.done.length >= MISSIONS.length; }
  isUnlocked(serviceId) { return this.level >= unlockLevel(serviceId); }
  nextLevelXp() { return LEVELS[this.level] ?? null; }
  progressText(f) {
    const m = this.current; if (!m || !m.progress) return null;
    const v = m.progress(f); return { value: Math.min(v, m.target), target: m.target };
  }

  /** Feed any game event: { kind: 'ledger', entry } | { kind: 'service', id } | { kind: 'film' } | { kind: 'tick' }. */
  handle(evt, f) {
    let guard = 0;
    while (guard++ < MISSIONS.length) {
      const m = this.current; if (!m) return;
      const hit = (m.on && evt && m.on(evt)) || (m.done && f && m.done(f));
      if (!hit) return;
      this._complete(m);
      evt = null; // the same event never completes two missions; state checks may still chain (already done earlier)
    }
  }

  _complete(m) {
    const before = this.level;
    this.done.push(m.id); this.xp += XP_PER_MISSION;
    const after = this.level;
    this._emit({ type: 'complete', mission: m, xp: XP_PER_MISSION, level: after, levelUp: after > before, next: this.current });
  }
}
