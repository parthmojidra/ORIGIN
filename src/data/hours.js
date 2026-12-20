// Opening hours for Origin, modelled on real Indian hours. The game clock runs 1 game hour = 1 real minute.
// Buildings can always be walked into; counters show "closed" outside their hours.
// Always open: the ATM, the Stock Exchange counters (orders placed after hours wait as after-market orders),
// AccoFinTra Tower (named agents 9 am to 6 pm, the desk team at other hours) and your home.

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const parse = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };

export const HOURS = {
  'stock-exchange': { open: 9.25, close: 15.5, days: [1, 2, 3, 4, 5], text: 'Shares trade Monday to Friday, 9:15 am to 3:30 pm (pre-open from 9:00).' },
  bank: { open: 10, close: 16, days: [1, 2, 3, 4, 5, 6], bankSat: true, text: 'Monday to Saturday, 10 am to 4 pm. Closed on Sundays and the 2nd and 4th Saturdays. ATMs work 24 hours.' },
  'accofintra-hq': { open: 9, close: 18, text: 'Agents 9 am to 6 pm; the desk team covers the counters at other hours.' },
  mall: { open: 10, close: 22, text: 'Showrooms 10 am to 10 pm. The Cineplex runs until midnight. The ATM works 24 hours.' },
  cinema: { open: 10, close: 24, text: 'Cineplex Origin: 10 am to midnight.' },
  'calc-centre': { open: 8, close: 22, text: '8 am to 10 pm.' },
};

/** Counters that never close. */
const ALWAYS = new Set(['mall-atm']);

export const dayName = (date) => DAYS[parse(date).getUTCDay()];

export function fmtHour(h) {
  const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60 + 1e-6);
  const ap = hh < 12 ? 'am' : 'pm', h12 = hh % 12 || 12;
  return mm ? `${h12}:${String(mm).padStart(2, '0')} ${ap}` : `${h12} ${ap}`;
}

/** Is a place open? key is a building id, or 'cinema' for the Cineplex floor. Returns { open, why, text }. */
export function isOpen(key, hour, date) {
  const H = HOURS[key]; if (!H) return { open: true };
  const d = parse(date), wd = d.getUTCDay();
  if (H.days && !H.days.includes(wd)) return { open: false, why: `closed on ${DAYS[wd]}s`, text: H.text };
  if (H.bankSat && wd === 6) { const nth = Math.ceil(d.getUTCDate() / 7); if (nth === 2 || nth === 4) return { open: false, why: `closed on the ${nth === 2 ? '2nd' : '4th'} Saturday`, text: H.text }; }
  if (key === 'accofintra-hq') return { open: true, text: H.text };
  if (hour < H.open || hour >= H.close) return { open: false, why: `open ${fmtHour(H.open)} to ${fmtHour(H.close % 24)}`, text: H.text };
  return { open: true, text: H.text };
}

/**
 * Can this counter serve right now? interiorKey: 'mall', 'cinema', 'bank', ... counterId: the counter's id.
 * The exchange always serves (after hours the orders wait for the next open); the tower always serves.
 */
export function counterOpen(interiorKey, buildingId, counterId, hour, date) {
  if (ALWAYS.has(counterId)) return { open: true };
  if (buildingId === 'stock-exchange' || buildingId === 'accofintra-hq' || buildingId === 'home') return { open: true };
  const key = interiorKey === 'cinema' ? 'cinema' : buildingId;
  return isOpen(key, hour, date);
}
