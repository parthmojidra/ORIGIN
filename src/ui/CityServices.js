// Services for the round 10 city: mall shops (electronics, food court, books), cinema, restaurant,
// hospital, pharmacy, school and gym. Every price is illustrative and all money is simulated.
import { el, esc, $, $$ } from './dom.js';
import { formatINR } from '../config.js';
import { GYM_PLANS, HOSPITAL, MEDICINES, DIPLOMAS, EDU_LOAN, GADGETS, NO_COST_EMI, MALL } from '../sim/Life.js';
import { emi } from '../sim/Finance.js';
import { act, live } from './svcutil.js';
import { LINEUP, statusLabel } from '../data/lineup.js';

const PAY = { upi: 'UPI', debit: 'Debit card', card: 'Credit card' };
const note = (html) => `<div class="fw-msg info" style="margin-top:0">${html}</div>`;
const fv = (monthly, years, r = 0.12) => { const i = r / 12, n = years * 12; return monthly * (((1 + i) ** n - 1) / i); };

function view(ctx, draw) {
  const node = el('<div></div>');
  const render = () => { node.innerHTML = ''; draw(node, render); };
  render();
  return { node, destroy: live(ctx, node, render) };
}
function payLine(ctx) { return `<div class="small muted" style="margin:.3rem 0 .6rem">Paying by ${PAY[ctx.fin.life.payMethod] || 'debit card'}. Change it at any shop's payment picker or the bank.</div>`; }
function menu(ctx, items, render, what) {
  const wrap = el(`<div class="shop-grid">${items.map(([n, p, sub], i) => `<div class="card-in shop-item"><b>${esc(n)}</b>${sub ? `<div class="small muted">${esc(sub)}</div>` : ''}<div class="mono">${formatINR(p)}</div><button class="fw-btn sm green block" data-buy="${i}">Buy</button></div>`).join('')}</div>`);
  $$(wrap, '[data-buy]').forEach((b) => b.addEventListener('click', () => { const [n, p] = items[Number(b.dataset.buy)]; act(ctx, () => ctx.fin.shop(`${n}${what ? ` (${what})` : ''}`, p), `Paid ${formatINR(p)}`) && render(); }));
  return wrap;
}
/** "What if I invested this habit instead?" */
function habitBox(label, perDay, days = 22) {
  const m = perDay * days, y = m * 12;
  return `<div class="card-in"><div class="small muted">${esc(label)}</div>
    <div class="grid-3" style="margin-top:.4rem"><div class="stat"><div class="k">A month</div><div class="v">${formatINR(m)}</div></div><div class="stat"><div class="k">A year</div><div class="v">${formatINR(y)}</div></div><div class="stat"><div class="k">Invested 10 years at 12%</div><div class="v up">${formatINR(fv(m, 10))}</div></div></div>
    <div class="small muted" style="margin-top:.3rem">Illustrative: 12% a year is an assumption, not a promise. Enjoy treats on purpose, not on autopilot.</div></div>`;
}

// ---------------------------------------------------------------- mall: electronics
function electronics(ctx) {
  return view(ctx, (node, render) => {
    const f = ctx.fin, E = NO_COST_EMI;
    node.innerHTML = note(`Volt Electronics (fictional). Paying in full gets a ${E.cashDiscount * 100}% instant discount. "No-cost EMI" (${E.months} months, credit card only) keeps the list price, adds a ₹${E.fee} processing fee plus 18% GST, and GST on the interest the brand quietly pays the lender. Not free, just hidden.`) +
      `<div class="section-h">Compare before you buy</div>
      <div class="stack">${GADGETS.map((g) => { const q = f.gadgetQuote(g.id); return `<div class="card-in">
        <div class="det-head"><div><div class="det-name">${esc(g.name)}</div><div class="small muted">List price ${formatINR(g.price)}</div></div></div>
        <div class="grid-3" style="margin-top:.4rem"><div class="stat"><div class="k">Pay in full</div><div class="v up">${formatINR(q.full)}</div></div><div class="stat"><div class="k">No-cost EMI total</div><div class="v down">${formatINR(q.emiTotal)}</div></div><div class="stat"><div class="k">EMI costs you extra</div><div class="v">${formatINR(q.extra)}</div></div></div>
        <div class="small muted">${E.months} EMIs of ${formatINR(q.monthly)} on your card, plus ${formatINR(E.fee * (1 + E.gst) + q.gstOnInterest)} charged upfront.</div>
        <div class="order-row" style="margin-top:.5rem"><button class="fw-btn green" data-full="${g.id}">Pay ${formatINR(q.full)} now</button><button class="fw-btn" data-emi="${g.id}">No-cost EMI</button></div></div>`; }).join('')}</div>
      ${payLine(ctx)}<div class="small muted">Rule of thumb: if you cannot pay for a want in full today, an EMI only hides that. Save first, buy later.</div>`;
    $$(node, '[data-full]').forEach((b) => b.addEventListener('click', () => act(ctx, () => f.buyGadget(b.dataset.full, 'full'), (r) => `Bought for ${formatINR(r.paid)}`) && render()));
    $$(node, '[data-emi]').forEach((b) => b.addEventListener('click', () => act(ctx, () => f.buyGadget(b.dataset.emi, 'emi'), (r) => `EMI started: ${formatINR(r.loan.emi)} a month`) && render()));
  });
}

// ---------------------------------------------------------------- mall: food court, bookstore
function foodCourt(ctx) {
  return view(ctx, (node, render) => {
    node.innerHTML = note('Mall food court (fictional prices, GST included). Food courts are where small, frequent spends hide.') + payLine(ctx);
    node.appendChild(menu(ctx, [['Veg thali', 220], ['Chicken biryani', 340], ['Masala dosa and filter coffee', 180], ['Cold coffee, large', 260], ['Pizza slice and cola', 290], ['Kulfi', 90]], render, 'food court'));
    node.appendChild(el(`<div><div class="section-h">The daily coffee test</div>${habitBox('One ₹260 cold coffee every working day', 260)}</div>`));
  });
}
function bookstore(ctx) {
  return view(ctx, (node, render) => {
    node.innerHTML = note('BookNook (fictional titles). A good money book is often the highest-return thing in the mall.') + payLine(ctx);
    node.appendChild(menu(ctx, [['The Patient Investor', 399, 'Index funds and staying invested'], ['Budget Like You Mean It', 299, 'The 50/30/20 idea in practice'], ['Insure, Then Invest', 349, 'Term, health and emergency funds'], ['Taxes Made Simple (India)', 449, 'Old vs new regime, explained']], render, 'BookNook'));
  });
}

// ---------------------------------------------------------------- cinema
function cinemaTickets(ctx) {
  return view(ctx, (node, render) => {
    const g = ctx.game, f = ctx.fin; if (g && !g.state.cinema) g.state.cinema = { tickets: {} }; const held = g ? g.state.cinema.tickets : {};
    node.innerHTML = note('Cineplex Origin · four screens showing Origin Money Shorts, short animated films with one money tip each. Tickets are free and valid all day: walk in and sit in any free seat.') + payLine(ctx) +
      (LINEUP.length ? '' : `<div class="card-in"><b>Origin Money Shorts</b><div class="small muted">Short finance-tip films are coming to all four screens soon. Tickets open here when they arrive.</div></div>`) +
      `<div class="film-list">${LINEUP.map((m, i) => { const has = held[m.id] === f.date, name = m.title.replace(/^Money Shorts \d+:\s*/, ''); return `<div class="film-card ${has ? 'has' : ''}" style="--fc:#${m.color.toString(16).padStart(6, '0')}">
        ${m.poster ? `<img class="fc-poster" src="${m.poster}" alt="" loading="lazy">` : ''}
        <div class="fc-m"><span class="fc-scr">Screen ${i + 1}</span><b class="fc-title">${esc(name)}</b><small class="fc-sub">Money Shorts · Episode ${i + 1} · 36 sec, plays all day</small>
          <div class="fc-times">${m.times.map((t) => `<span>${t}</span>`).join('')}</div>
          ${has ? `<div class="fc-held">✓ Ticket for today · head to Screen ${i + 1}</div>` : `<div class="fc-btns">${m.price[0] ? `<button class="fw-btn sm" data-t="${m.id}:0">Seat ${formatINR(m.price[0])}</button><button class="fw-btn sm green" data-t="${m.id}:1">Recliner ${formatINR(m.price[1])}</button>` : `<button class="fw-btn sm green" data-t="${m.id}:0">Get tickets</button>`}</div>`}
        </div></div>`; }).join('')}</div>`;
    $$(node, '[data-t]').forEach((b) => b.addEventListener('click', () => {
      const [id, k] = b.dataset.t.split(':'), m = LINEUP.find((x) => x.id === id), price = m.price[Number(k)];
      if (price === 0 ? (g?.hud?.toast(`Ticket booked for ${m.title.replace(/^Money Shorts \d+:\s*/, '')}. Head to Screen ${LINEUP.indexOf(m) + 1}.`), true) : act(ctx, () => f.shop(`${m.title} ${k === '1' ? 'recliner' : 'seat'} ticket`, price), `Ticket booked for ${m.title}. Head to Screen ${LINEUP.indexOf(m) + 1}.`)) { held[id] = f.date; g?._persist?.(); g?._tutorialEvent?.('ticket'); render(); }
    }));
    node.appendChild(el(`<div><div class="section-h">Movie night maths</div>${habitBox('Two movie tickets and a combo every weekend (₹1,700)', 1700, 4.3)}</div>`));
  });
}
function cinemaSnacks(ctx) {
  return view(ctx, (node, render) => {
    node.innerHTML = note('Popcorn costs the cinema a few rupees to make and sells for hundreds: that markup is how multiplexes earn. A treat is fine; just know what you pay for.') + payLine(ctx);
    node.appendChild(menu(ctx, [['Salted popcorn, regular', 260], ['Caramel popcorn, large', 420], ['Combo: popcorn and two colas', 640], ['Nachos with cheese', 330], ['Water bottle', 60]], render, 'cinema snacks'));
  });
}

// ---------------------------------------------------------------- restaurant
function restaurant(ctx) {
  return view(ctx, (node, render) => {
    node.innerHTML = note('Spice Route (fictional). Restaurant bills carry 5% GST. A service charge is optional: you may ask for it to be removed.') + payLine(ctx);
    node.appendChild(menu(ctx, [['Lunch thali', 280], ['Dinner for two', 1650, 'Starters, mains, dessert'], ['Rooftop family dinner (4)', 3800], ['Filter coffee', 90], ['Birthday cake, 1 kg', 950]], render, 'Spice Route'));
    node.appendChild(el(`<div><div class="section-h">Eating out vs cooking</div>${habitBox('Ordering a ₹350 lunch every working day instead of a ₹90 home tiffin (₹260 difference)', 260)}</div>`));
  });
}

// ---------------------------------------------------------------- hospital and pharmacy
function hospital(ctx) {
  return view(ctx, (node, render) => {
    const f = ctx.fin, pol = f.life.policies.find((p) => p.kind === 'health' && p.active);
    node.innerHTML = note(`Origin City Hospital (fictional, illustrative prices). ${pol ? `Your health policy ${pol.id} covers ₹${(pol.cover / 100000).toLocaleString('en-IN')} lakh a year (used ₹${Math.round(pol.used).toLocaleString('en-IN')}).` : 'You have no health insurance: every bill comes from your pocket. Buy cover at the Insurance tab here or in AccoFinTra Tower.'}`) +
      `<div class="stack">${Object.entries(HOSPITAL).map(([k, h]) => `<div class="card-in"><div class="det-head"><div><div class="det-name">${esc(h.name)}</div><div class="small muted">${esc(h.note)}</div></div><div class="r mono">${formatINR(h.price)}</div></div><button class="fw-btn sm" data-h="${k}" style="margin-top:.4rem">Book</button></div>`).join('')}</div>
      <div class="small muted" style="margin-top:.5rem">Cashless claims: show your policy at a network hospital and the insurer pays the hospital directly. Elsewhere you pay first and claim back.</div>`;
    $$(node, '[data-h]').forEach((b) => b.addEventListener('click', () => act(ctx, () => f.hospitalVisit(b.dataset.h), (r) => (r.covered ? `Bill ${formatINR(r.bill)}: insurance paid ${formatINR(r.covered)}, you paid ${formatINR(r.paid)}` : `Bill ${formatINR(r.bill)} paid by you (${r.why})`)) && render()));
  });
}
function pharmacy(ctx) {
  return view(ctx, (node, render) => {
    const f = ctx.fin;
    node.innerHTML = note('24 × 7 pharmacy (fictional prices). Generic medicines contain the same active ingredient as branded ones and usually cost far less. Ask your doctor or pharmacist before switching.') + payLine(ctx) +
      `<div class="stack">${MEDICINES.map((m) => `<div class="card-in"><b>${esc(m.name)}</b><div class="order-row" style="margin-top:.4rem"><button class="fw-btn sm" data-m="${m.id}" data-g="0">Branded ${formatINR(m.branded)}</button><button class="fw-btn sm green" data-m="${m.id}" data-g="1">Generic ${formatINR(m.generic)}</button><span class="small muted">save ${Math.round((1 - m.generic / m.branded) * 100)}%</span></div></div>`).join('')}</div>`;
    $$(node, '[data-m]').forEach((b) => b.addEventListener('click', () => act(ctx, () => f.buyMedicine(b.dataset.m, b.dataset.g === '1'), (r) => (r.saved ? `Paid ${formatINR(r.price)}, saved ${formatINR(r.saved)}` : `Paid ${formatINR(r.price)}`)) && render()));
  });
}

// ---------------------------------------------------------------- school and college
function school(ctx) {
  return view(ctx, (node, render) => {
    const f = ctx.fin, mine = f.life.diplomas;
    node.innerHTML = note(`Origin Public School and College (fictional) runs evening courses for working adults. Pay the fee upfront or take an education loan at ${(EDU_LOAN.rate * 100).toFixed(1)}% for ${EDU_LOAN.months} months. Under the old tax regime, education-loan interest is deductible (Section 80E) for up to 8 years.`) +
      `<div class="stack">${DIPLOMAS.map((d) => { const on = mine.find((x) => x.id === d.id); const e = emi(d.fee, EDU_LOAN.rate, EDU_LOAN.months); return `<div class="card-in">
        <div class="det-head"><div><div class="det-name">${esc(d.name)}</div><div class="small muted">${esc(d.skill)} · ${d.months} months</div></div><div class="r mono">${formatINR(d.fee)}</div></div>
        ${on ? `<div class="holding">Enrolled ${on.start} · finishes ${on.ends}${on.loan ? ` · loan ${on.loan}` : ''}</div>` : `<div class="small muted">Loan: EMI ${formatINR(e)} × ${EDU_LOAN.months} = ${formatINR(e * EDU_LOAN.months)} (interest ${formatINR(e * EDU_LOAN.months - d.fee)})</div>
        <div class="order-row" style="margin-top:.4rem"><button class="fw-btn sm green" data-full="${d.id}">Pay fee now</button><button class="fw-btn sm" data-loan="${d.id}">Education loan</button></div>`}</div>`; }).join('')}</div>`;
    $$(node, '[data-full]').forEach((b) => b.addEventListener('click', () => act(ctx, () => f.enrolDiploma(b.dataset.full, 'full'), 'Enrolled. Classes start this week.') && render()));
    $$(node, '[data-loan]').forEach((b) => b.addEventListener('click', () => act(ctx, () => f.enrolDiploma(b.dataset.loan, 'loan'), 'Loan approved and enrolled') && render()));
  });
}

// ---------------------------------------------------------------- gym
function gym(ctx) {
  return view(ctx, (node, render) => {
    const f = ctx.fin, g = f.life.gym, on = f.gymActive();
    node.innerHTML = note('Origin Fit (fictional). The annual plan looks cheapest per month, but the real price is cost per visit: a plan you stop using is the most expensive one.') +
      (on ? `<div class="card-in"><div class="det-head"><div><div class="det-name">${esc(g.planName)} member</div><div class="small muted">Valid until ${g.until} · paid ${formatINR(g.paid)}</div></div><div class="r"><div class="mono big">${g.visits}</div><div class="small muted">visits</div></div></div>
        <div class="small" style="margin:.3rem 0">Cost per visit so far: <b>${g.visits ? formatINR(g.paid / g.visits) : formatINR(g.paid)}</b></div><button class="fw-btn green" data-visit>Work out today</button></div>` : '') +
      `<div class="section-h">Plans</div><div class="grid-3">${Object.entries(GYM_PLANS).map(([k, p]) => `<div class="card-in"><b>${p.name}</b><div class="mono">${formatINR(p.price)}</div><div class="small muted">${formatINR(p.price / (p.days / 30.4))} a month</div><button class="fw-btn sm block" data-plan="${k}" ${on ? 'disabled' : ''}>Join</button></div>`).join('')}</div>
      <div class="small muted" style="margin-top:.5rem">Free option: the open-air gym and jogging track in Central Park.</div>`;
    $(node, '[data-visit]')?.addEventListener('click', () => act(ctx, () => f.gymVisit(), (c) => `Workout logged. Cost per visit now ${formatINR(c)}`) && render());
    $$(node, '[data-plan]').forEach((b) => b.addEventListener('click', () => act(ctx, () => f.gymJoin(b.dataset.plan), 'Welcome to Origin Fit!') && render()));
  });
}

// ---------------------------------------------------------------- ORIGIN Mall: Swarna Gold
function jewellery(ctx) {
  let grams = 10;
  return view(ctx, (node, render) => {
    const f = ctx.fin, q = f.jewelleryQuote(grams), etfP = f.market.price('FWGOLD'), units = Math.floor(q.total / etfP), J = f.life.jewellery;
    node.innerHTML = note(`Swarna Gold and Jewellery (fictional). Today's simulated gold price is ${formatINR(f.metalPrice('gold'))} a gram. Jewellery adds ${MALL.making * 100}% making charges and ${MALL.gst * 100}% GST, and a jeweller usually buys back at about ${MALL.buyback * 100}% of the gold value.`) +
      `<div class="seg">${[5, 10, 20, 50].map((g) => `<button data-g="${g}" class="${g === grams ? 'on' : ''}">${g} g</button>`).join('')}</div>
      <div class="section-h">A ${grams} g gold chain</div>
      <div class="grid-3"><div class="stat"><div class="k">Gold value</div><div class="v">${formatINR(q.gold)}</div></div><div class="stat"><div class="k">Making charges</div><div class="v down">${formatINR(q.making)}</div></div><div class="stat"><div class="k">GST</div><div class="v down">${formatINR(q.gst)}</div></div></div>
      <div class="grid-3" style="margin-top:.45rem"><div class="stat"><div class="k">You pay</div><div class="v">${formatINR(q.total)}</div></div><div class="stat"><div class="k">Buyback today</div><div class="v">${formatINR(q.buyback)}</div></div><div class="stat"><div class="k">Lost on day one</div><div class="v down">${formatINR(q.lossToday)}</div></div></div>
      <div class="section-h">The same money in a gold ETF</div>
      <div class="card-in"><b>${units.toLocaleString('en-IN')} units of FWGOLD</b> (Origin Gold ETF, ${formatINR(etfP)} a unit) hold about ${(units * 0.01).toFixed(2)} g of gold, with no making charges, no locker and you can sell any trading day. Buy it at the Stock Exchange or the Gold desk in AccoFinTra Tower.</div>
      <div class="order-row" style="margin-top:.6rem"><button class="fw-btn" data-buy>Buy the chain for ${formatINR(q.total)}</button></div>
      ${J.grams ? `<div class="small muted" style="margin-top:.5rem">You own ${J.grams} g of jewellery bought for ${formatINR(J.paid)}. It counts in your net worth at buyback value.</div>` : ''}
      ${payLine(ctx)}<div class="small muted">Buy jewellery to wear and enjoy. To invest in gold, a gold ETF or gold fund is cheaper.</div>`;
    $$(node, '[data-g]').forEach((b) => b.addEventListener('click', () => { grams = Number(b.dataset.g); render(); }));
    $(node, '[data-buy]').addEventListener('click', () => act(ctx, () => f.buyJewellery(grams), (r) => `Bought ${r.grams} g for ${formatINR(r.total)}`) && render());
  });
}

// ---------------------------------------------------------------- ORIGIN Mall: Trendline sale maths
const SALE_QUIZ = [
  { q: 'A ₹2,000 shirt. Which is cheaper?', a: ['Flat 40% off', 'Buy 2, get 1 free (you need only 1)'], right: 0, why: 'Buy 2 get 1 free only helps if you need three. For one shirt, 40% off saves ₹800.' },
  { q: 'Jeans: "MRP ₹4,000, now 50% off" at ₹2,000. Last month they sold for ₹2,100. The real discount is:', a: ['50%', 'About 5%'], right: 1, why: 'Shops often raise the MRP before a sale. Compare with the price you saw before, not the printed MRP.' },
  { q: 'Shoes at ₹3,000. Which costs less?', a: ['20% off, then 10% off more', '30% off'], right: 1, why: '20% then 10% is 28% in total (₹2,160), not 30% (₹2,100). Discounts on discounts do not add up.' },
  { q: 'Spend ₹5,000 to get a ₹500 voucher for next time. Your real saving is:', a: ['₹500', 'Nothing, unless you would have shopped again anyway'], right: 1, why: 'A voucher only saves money on a purchase you already planned. Otherwise it pulls you back to spend more.' },
];
function saleMaths(ctx) {
  const state = { i: 0, picked: null, score: 0 };
  return view(ctx, (node, render) => {
    const Q = SALE_QUIZ[state.i];
    node.innerHTML = note('Trendline Fashion (fictional). Sale signs are designed to make you feel you are saving. Work out the real price first.') +
      `<div class="section-h">Sale maths ${state.i + 1} of ${SALE_QUIZ.length}</div><div class="card-in"><b>${esc(Q.q)}</b>
      <div class="stack" style="margin-top:.5rem">${Q.a.map((t, k) => `<button class="fw-btn block ${state.picked === null ? '' : k === Q.right ? 'green' : k === state.picked ? 'red' : ''}" data-a="${k}" ${state.picked === null ? '' : 'disabled'}>${esc(t)}</button>`).join('')}</div>
      ${state.picked === null ? '' : `<div class="fw-msg ${state.picked === Q.right ? 'good' : 'info'}" style="margin-top:.5rem">${state.picked === Q.right ? 'Right. ' : 'Not quite. '}${esc(Q.why)}</div><button class="fw-btn primary" data-next style="margin-top:.4rem">${state.i < SALE_QUIZ.length - 1 ? 'Next' : 'Start again'}</button>`}</div>
      <div class="small muted" style="margin-top:.4rem">Score so far: ${state.score}. Clothes are in the next tab.</div>`;
    $$(node, '[data-a]').forEach((b) => b.addEventListener('click', () => { state.picked = Number(b.dataset.a); if (state.picked === Q.right) state.score++; render(); }));
    $(node, '[data-next]')?.addEventListener('click', () => { state.i = (state.i + 1) % SALE_QUIZ.length; if (!state.i) state.score = 0; state.picked = null; render(); });
  });
}

// ---------------------------------------------------------------- ORIGIN Mall: Payzo pay later
const BNPL_ITEMS = [['Sneakers', 4500], ['Wireless earbuds', 6000], ['Smartwatch', 9000]];
function bnpl(ctx) {
  return view(ctx, (node, render) => {
    const f = ctx.fin, plans = f.life.bnpl || [];
    node.innerHTML = note(`Payzo (fictional) splits a purchase into 3 parts: one today, then every 30 days. It feels free, but it is a loan: miss a part and a ₹${MALL.bnplFee} late fee is added, and it is reported like a missed EMI, so your credit score falls.`) +
      `<div class="section-h">Your Payzo plans</div>${plans.length ? plans.map((b) => `<div class="dep"><span class="tag sip">PAYZO</span><div class="dep-m"><b>${esc(b.name)}</b><small>${b.left} part${b.left > 1 ? 's' : ''} of ${formatINR(b.part)} left · next due ${b.next}${b.late ? ` · ${b.late} missed` : ''}</small></div><button class="fw-btn sm" data-pay="${b.id}">Pay a part now</button></div>`).join('') : '<div class="pf-empty">No pay-later plans. Good.</div>'}
      <div class="section-h">Buy now, pay later</div>
      <div class="shop-grid">${BNPL_ITEMS.map(([n, p], i) => `<div class="card-in shop-item"><b>${esc(n)}</b><div class="mono">${formatINR(p)}</div><div class="small muted">3 × ${formatINR(p / 3)}</div><button class="fw-btn sm block" data-bn="${i}">Pay later</button><button class="fw-btn sm green block" data-full="${i}">Pay in full</button></div>`).join('')}</div>
      <div class="small muted" style="margin-top:.4rem">Ask yourself: if I cannot pay in full today, can I afford it at all? Pay-later plans also count against your net worth until they are cleared.</div>`;
    $$(node, '[data-pay]').forEach((b) => b.addEventListener('click', () => act(ctx, () => f.bnplPayNow(b.dataset.pay), 'Part paid') && render()));
    $$(node, '[data-bn]').forEach((b) => b.addEventListener('click', () => { const [n, p] = BNPL_ITEMS[Number(b.dataset.bn)]; act(ctx, () => f.bnplBuy(n, p), (r) => `Payzo plan started: ${formatINR(r.part)} today, 2 more parts`) && render(); }));
    $$(node, '[data-full]').forEach((b) => b.addEventListener('click', () => { const [n, p] = BNPL_ITEMS[Number(b.dataset.full)]; act(ctx, () => f.shop(n, p), `Paid ${formatINR(p)}`) && render(); }));
  });
}

// ---------------------------------------------------------------- ORIGIN Mall: Wishlist Wall
const WISH_ITEMS = [['New phone', 32000], ['Gaming console', 45000], ['Designer jacket', 8500], ['Weekend trip', 18000], ['Coffee machine', 12000]];
function wishlist(ctx) {
  return view(ctx, (node, render) => {
    const f = ctx.fin, list = f.life.wishlist || [];
    node.innerHTML = note('The 30-day rule: when you want something you did not plan for, pin it here and wait 30 game days. If you still want it, buy it with a clear head. Most wants fade, and the money stays yours.') +
      `<div class="section-h">Your wishlist</div>${list.length ? list.map((w) => { const ready = f.wishReady(w), left = 30 - Math.min(30, Math.round((Date.parse(f.date) - Date.parse(w.added)) / 864e5)); return `<div class="dep"><span class="tag ${ready ? 'fd' : 'scheme'}">${ready ? 'READY' : `${left} DAYS`}</span><div class="dep-m"><b>${esc(w.name)}</b><small>${formatINR(w.price)} · pinned ${w.added}</small></div><span style="display:flex;gap:.3rem"><button class="fw-btn sm" data-drop="${w.id}">Don't need it</button>${ready ? `<button class="fw-btn sm green" data-wbuy="${w.id}">Buy</button>` : ''}</span></div>`; }).join('') : '<div class="pf-empty">Nothing pinned yet.</div>'}
      <div class="section-h">Pin a want</div>
      <div class="shop-grid">${WISH_ITEMS.map(([n, p], i) => `<div class="card-in shop-item"><b>${esc(n)}</b><div class="mono">${formatINR(p)}</div><button class="fw-btn sm block" data-pin="${i}">Pin for 30 days</button></div>`).join('')}</div>`;
    $$(node, '[data-pin]').forEach((b) => b.addEventListener('click', () => { const [n, p] = WISH_ITEMS[Number(b.dataset.pin)]; act(ctx, () => f.wishAdd(n, p), `${n} pinned. Check back in 30 days.`) && render(); }));
    $$(node, '[data-drop]').forEach((b) => b.addEventListener('click', () => act(ctx, () => f.wishDrop(b.dataset.drop), (w) => `Skipped. ${formatINR(w.price)} stays with you.`) && render()));
    $$(node, '[data-wbuy]').forEach((b) => b.addEventListener('click', () => act(ctx, () => f.wishBuy(b.dataset.wbuy), (w) => `Bought ${w.name}`) && render()));
  });
}

// ---------------------------------------------------------------- ORIGIN Mall: Origin Bank ATM
function atm(ctx) {
  return view(ctx, (node) => {
    const f = ctx.fin, last = f.ledger.slice(-6).reverse();
    node.innerHTML = `<div class="atm-screen"><div class="atm-h">ORIGIN BANK ATM</div><div class="atm-bal"><small>Available balance</small><b>${formatINR(f.cash)}</b></div>
      <div class="atm-k">Mini statement</div>${last.map((e) => `<div class="atm-row"><span>${e.date} ${esc(String(e.name).slice(0, 32))}</span><span class="${e.amount > 0 ? 'up' : e.amount < 0 ? 'down' : ''}">${e.amount ? formatINR(e.amount) : ''}</span></div>`).join('')}</div>
      <div class="section-h">ATM charges (typical in India)</div>
      <div class="card-in small">Your own bank's ATM: 5 free transactions a month. Other banks' ATMs: 3 free in metro cities, 5 elsewhere. After that, about ₹23 a transaction plus GST. Balance checks count too, so check your balance on UPI or the bank app instead.</div>
      <div class="section-h">Stay safe at the ATM</div>
      <ol class="sh-rules"><li>Cover the keypad with your hand when you type your PIN.</li><li>Never accept help from strangers, and never share your PIN, even with bank staff.</li><li>Look for loose parts on the card slot: skimmers copy cards.</li><li>If the cash does not come out but money is debited, the bank must reverse it within 5 working days, or pay you ₹100 a day for the delay.</li></ol>`;
  });
}

export const CITY_TITLES = {
  electronics: 'Electronics', 'food-court': 'Food court', bookstore: 'Books', 'cinema-tickets': 'Movie tickets', 'cinema-snacks': 'Snacks',
  restaurant: 'Restaurant', hospital: 'Hospital services', pharmacy: 'Pharmacy', school: 'Courses and fees', gym: 'Memberships',
  jewellery: 'Gold jewellery', 'sale-maths': 'Sale maths', bnpl: 'Pay later', wishlist: 'Wishlist Wall', atm: 'ATM',
};
export const CITY_FACTORIES = {
  electronics, 'food-court': foodCourt, bookstore, 'cinema-tickets': cinemaTickets, 'cinema-snacks': cinemaSnacks,
  restaurant, hospital, pharmacy, school, gym,
  jewellery, 'sale-maths': saleMaths, bnpl, wishlist, atm,
};
