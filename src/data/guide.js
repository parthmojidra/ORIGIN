// The Origin Guide: a built-in helper with our own written answers. No AI, no server, no key:
// it matches what the player taps or types against this library and the experts' money notes (knowledge.js).
// `go` points to a place: { place: building id, floor?: interior key, counter?: counter id }.

import { KB, searchKB } from './knowledge.js';

export const GUIDE = [
  // ---------------------------------------------------------------- the game
  { id: 'what', q: 'What is ORIGIN?', keys: ['origin', 'what is this', 'this game', 'about', 'purpose', 'why made'],
    a: 'ORIGIN is a city where you learn money by living it. You start with ₹10,00,000 of simulated money, get a job, pay bills, save at the bank, invest at the stock exchange and shop at the mall, and see what each choice does to your net worth. Made by AccoFinTra (Accountancy, Finance, Trading). Everything is simulated and for learning only.' },
  { id: 'first', q: 'What should I do first?', keys: ['first', 'start', 'begin', 'new player', 'what now', 'next step', 'shuru'],
    a: 'Follow your mission on the left of the screen. The usual order: 1. KYC at the FinTech counter in AccoFinTra Tower. 2. A job at the Jobs counter, same tower. 3. Plan your salary with 50/30/20 at the Calc Centre. 4. Open an FD at Origin Bank. 5. Start a SIP. 6. Buy your first share at the Stock Exchange.',
    go: { place: 'accofintra-hq', counter: 'fintech' } },
  { id: 'controls', q: 'How do I move and use things?', keys: ['controls', 'move', 'walk', 'keys', 'keyboard', 'joystick', 'how to play', 'run', 'jump'],
    a: 'PC: W A S D to walk, Shift to run, Space to jump, drag the mouse to look, E to use doors, counters and people, M for the map, P for your portfolio, T for the phone. Phone: joystick on the left, drag on the right to look, TALK to use things.' },
  { id: 'map', q: 'How do I get around fast?', keys: ['map', 'travel', 'teleport', 'fast travel', 'go to', 'reach', 'far'],
    a: 'Open the map (M, or Map and travel on your phone), pick a place and tap Go to arrive at its door at once, or Route for a blue walking line. You can also call your AccoFinTra car from the phone and drive.' },
  { id: 'car', q: 'Where is my car?', keys: ['car', 'drive', 'vehicle', 'garage', 'gaadi'],
    a: 'Your free AccoFinTra company car is in your home garage. Walk to it and press E to drive, or call it from the phone (Car app) and it parks next to you. It costs nothing to run: no fuel, no loan.' , go: { place: 'home' } },
  { id: 'save', q: 'Is my game saved?', keys: ['save', 'saved', 'progress', 'lose', 'reset'],
    a: 'Yes. ORIGIN saves on this device by itself every few seconds; a small pill shows "Saved on this device". Use the same browser to keep playing.' },
  { id: 'hours', q: 'When are places open?', keys: ['open', 'closed', 'timing', 'timings', 'hours', 'time', 'night', 'band'],
    a: 'Like India: the Stock Exchange trades Monday to Friday, 9:15 am to 3:30 pm. Origin Bank: Monday to Saturday, 10 am to 4 pm, closed on Sundays and the 2nd and 4th Saturdays. ORIGIN Mall showrooms: 10 am to 10 pm, the Cineplex until midnight. Calc Centre: 8 am to 10 pm. AccoFinTra Tower, the ATM and your home never close. One game hour is one real minute.' },
  { id: 'missions', q: 'How do missions and levels work?', keys: ['mission', 'missions', 'level', 'xp', 'chapter', 'achievement', 'badge'],
    a: 'Your current mission sits on the left. Each one teaches one money skill, earns XP and levels you up. Chapter 1 covers the basics (KYC, job, budget, FD, SIP, a share, a Money Short, an emergency fund); chapter 2 covers protection, retirement, credit, tax and goals. Badges are in the Achievements app on your phone.' },
  { id: 'phone', q: 'What is on my phone?', keys: ['phone', 'apps', 'mobile', 'messages', 'wallet'],
    a: 'Press T (or the phone button). Apps: Map and travel, Wallet, Achievements, Messages, Contacts, Avatar, Scam Shield, Car and this Origin Guide.' },
  // ---------------------------------------------------------------- places
  { id: 'tower', q: 'What is in AccoFinTra Tower?', keys: ['accofintra', 'tower', 'counters', 'agents', 'hq'],
    a: 'The tallest building, in the middle of the city. 14 counters: funds and SIPs, bonds, gold, research and IPOs, savings schemes, retirement, tax, property, jobs, your credit report, KYC and UPI, courses, plus Parth\'s cabin. Ask the receptionist which counter does what.',
    go: { place: 'accofintra-hq' } },
  { id: 'bank', q: 'What can I do at Origin Bank?', keys: ['bank', 'fd', 'rd', 'deposit', 'account', 'loan', 'card', 'insurance'],
    a: 'Savings account and debit card, fixed and recurring deposits, loans and credit cards, and insurance. The manager\'s cabin is on the side. Open Monday to Saturday, 10 am to 4 pm.',
    go: { place: 'bank' } },
  { id: 'exchange', q: 'Where do I buy shares?', keys: ['share', 'shares', 'stock', 'stocks', 'exchange', 'trading', 'buy share', 'etf', 'ipo', 'bell'],
    a: 'At the Origin Stock Exchange, east of the tower. Trade shares and ETFs at the counters, bid for IPOs, read company research and ring the bell. Outside 9:15 am to 3:30 pm your order waits as an after-market order.',
    go: { place: 'stock-exchange', counter: 'trading' } },
  { id: 'calc', q: 'Where are the calculators?', keys: ['calculator', 'calculators', 'calc', 'sip calculator', 'emi calculator', 'formula', 'hisaab'],
    a: 'The Calc Centre, behind the tower. Every calculator (SIP, lump sum, goal, inflation, FD and RD, EMI, retirement, EPF and PPF, emergency fund, budget, bonds, options, rental) with a helper who explains what to type.',
    go: { place: 'calc-centre' } },
  { id: 'mall', q: 'What is in ORIGIN Mall?', keys: ['mall', 'shop', 'shopping', 'showroom', 'buy phone', 'laptop', 'jewellery', 'clothes', 'fashion', 'wishlist', 'atm'],
    a: 'Walk-in showrooms: Volt Electronics, Swarna Gold and Trendline Fashion. Tap any piece to see its real cost and a money lesson, try it on, then decide. Also the Wishlist Wall (wait 30 days before a want) and a 24-hour ATM. The Cineplex is upstairs.',
    go: { place: 'mall' } },
  { id: 'cinema', q: 'Where is the cinema?', keys: ['cinema', 'cineplex', 'movie', 'film', 'short', 'ticket', 'picture'],
    a: 'Cineplex Origin is on Level 2 of ORIGIN Mall: walk in, take the escalator on the left. Four free Money Shorts; get a ticket at the Box Office and pick any free seat.',
    go: { place: 'mall', floor: 'cinema', counter: 'cine-tickets' } },
  { id: 'home', q: 'What is at my home?', keys: ['home', 'house', 'bed', 'sleep', 'laptop', 'wardrobe', 'fridge', 'tv', 'ghar'],
    a: 'Your laptop (portfolio and net worth), the wardrobe (change clothes), the bed (sleep to the next morning), the TV (market news), the kitchen (groceries and bills) and the garage with your car.',
    go: { place: 'home' } },
  // ---------------------------------------------------------------- money basics the experts do not cover
  { id: 'budget', q: 'What is the 50/30/20 rule?', keys: ['50/30/20', 'budget', 'budgeting', 'needs wants', 'salary plan', 'spend'],
    a: 'Split take-home pay into about 50% needs (rent, food, bills, EMIs), 30% wants (eating out, shopping, trips) and 20% savings and investments. Pay the 20% first, on salary day, with an RD or SIP.',
    go: { place: 'calc-centre', counter: 'calc-protect' } },
  { id: 'emergency', q: 'How big should my emergency fund be?', keys: ['emergency', 'emergency fund', 'safety net', 'job loss', 'hospital'],
    a: 'Three to six months of expenses, kept safe and easy to reach: a savings account, FD or liquid fund, never shares. Build it before you invest for growth.',
    go: { place: 'bank', counter: 'bank-deposits' } },
  { id: 'inflation', q: 'What is inflation?', keys: ['inflation', 'prices rise', 'mehngai', 'costly', 'value of money'],
    a: 'Prices rise over time, so ₹100 buys less every year. At 6% inflation, prices double in about 12 years. Money kept idle loses value; aim for returns above inflation.' },
  { id: 'compound', q: 'What is compounding?', keys: ['compound', 'compounding', 'interest on interest', 'grow money', 'rule of 72'],
    a: 'Compounding means your returns earn returns too. Rule of 72: divide 72 by the yearly return to see how many years money takes to double (12% doubles in about 6 years). Starting early matters more than starting big.' },
  { id: 'scam', q: 'How do I spot a scam?', keys: ['scam', 'fraud', 'otp', 'fake', 'phishing', 'collect request', 'dhokha', 'cheat'],
    a: 'Never share an OTP, UPI PIN or card PIN: no bank or company will ask. A UPI PIN only sends money, it never receives. Ignore "KYC expiring" links, prize messages, job offers that ask for a fee, and calls that rush you. Practise with the Scam Shield app.' },
  { id: 'nwhat', q: 'What is net worth?', keys: ['net worth', 'worth', 'assets', 'liabilities', 'wealth'],
    a: 'Net worth = everything you own (cash, deposits, investments, gold, property) minus everything you owe (loans, card dues). Your net worth shows under your money at the top left.' },
];

// Common Hinglish and short forms, mapped to words the library uses.
const SYNONYMS = {
  paisa: 'money', paise: 'money', kaise: 'how', kese: 'how', kahan: 'where', kaha: 'where', kya: 'what', kyu: 'why', kyun: 'why',
  bachat: 'savings', naukri: 'job', kaam: 'job', ghar: 'home', sona: 'gold', shuru: 'start', karz: 'loan', karza: 'loan', udhaar: 'loan',
  dukan: 'shop', kharid: 'buy', kharidna: 'buy', bechna: 'sell', byaj: 'interest', vyaj: 'interest', mehngai: 'inflation', dhokha: 'scam', hisaab: 'calculator',
  u: 'you', ur: 'your', pls: 'please', plz: 'please', abt: 'about', shr: 'share', mf: 'mutual fund',
};
export const normalise = (s) => String(s || '').toLowerCase().split(/\s+/).map((w) => SYNONYMS[w.replace(/[^a-z]/g, '')] || w).join(' ');

/** Best answers for a question: the guide's own entries first, then the experts' notes. */
export function askGuide(question, limit = 3) {
  const q = normalise(question);
  const qs = ` ${q.replace(/[^a-z0-9%/+.\- ]/g, ' ').replace(/\s+/g, ' ')} `;
  const words = new Set(qs.trim().split(' ').filter((w) => w.length > 1));
  const scored = GUIDE.map((e) => {
    let s = 0;
    for (const k of e.keys) {
      if (k.includes(' ') || k.includes('/')) { if (qs.includes(` ${k} `) || qs.includes(k)) s += 2.5 + k.split(' ').length * 0.5; }
      else if (words.has(k) || words.has(k + 's') || (k.length > 4 && qs.includes(k))) s += 1.6;
    }
    for (const w of e.q.toLowerCase().split(/\W+/)) if (w.length > 3 && words.has(w)) s += 0.5;
    return { e: { ...e, src: 'guide' }, s };
  }).filter((x) => x.s >= 1.5);
  const kb = searchKB(q, null, limit).map(({ e, s }) => ({ e: { ...e, src: 'kb' }, s: s * 0.95 }));
  const all = [...scored, ...kb].sort((a, b) => b.s - a.s);
  const seen = new Set();
  return all.filter((x) => { const k = x.e.q; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, limit);
}

export const guideById = Object.fromEntries(GUIDE.map((g) => [g.id, g]));
export const KB_COUNT = KB.length;

/** "My money": a short checklist from fixed rules (no AI). f: Finance. Returns [{ text, go? }]. */
export function moneyChecklist(f, { emergency = 0, missionTitle = null } = {}) {
  const out = [], L = f.life || {}, snap = f.snapshot();
  const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  if (!L.kyc) out.push({ text: 'Your KYC is not done yet. You need it for a UPI ID, a demat account and a pay-later or card.', go: { place: 'accofintra-hq', counter: 'fintech' } });
  if (!L.job) out.push({ text: 'You have no job yet, so no salary comes in. Pick one at the Jobs counter.', go: { place: 'accofintra-hq', counter: 'job-centre' } });
  const monthly = 25000;
  const months = emergency / monthly;
  if (months < 3) out.push({ text: `Your emergency fund (FDs and the liquid ETF) is ${inr(emergency)}, about ${months.toFixed(1)} months of a typical ₹25,000 month. Aim for 3 to 6 months.`, go: { place: 'bank', counter: 'bank-deposits' } });
  if (!(f.sips || []).some((s) => s.active)) out.push({ text: 'No SIP running. Even a small monthly SIP builds the habit and uses compounding.', go: { place: 'accofintra-hq', counter: 'sip-desk' } });
  if (snap.loans > 0) out.push({ text: `You owe ${inr(snap.loans)} in loans and card dues. Pay the costliest first and never pay only the minimum due on a card.`, go: { place: 'bank', counter: 'bank-accounts' } });
  const cashShare = snap.netWorth > 0 ? f.cash / snap.netWorth : 1;
  if (cashShare > 0.6 && f.cash > 200000) out.push({ text: `${Math.round(cashShare * 100)}% of your net worth is idle cash (${inr(f.cash)}). Idle money loses value to inflation; plan where it should go.`, go: { place: 'calc-centre' } });
  if (missionTitle) out.push({ text: `Current mission: ${missionTitle}.` });
  if (!out.length) out.push({ text: 'Looking good: KYC done, a job, an emergency fund, a SIP and no costly debt. Next, set a goal at the Calc Centre and review it every few months.', go: { place: 'calc-centre', counter: 'calc-goal' } });
  return { netWorth: snap.netWorth, cash: f.cash, items: out };
}
