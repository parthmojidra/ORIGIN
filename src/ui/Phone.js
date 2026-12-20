import { el, esc, $, $$, initials } from './dom.js';
import { formatINR } from '../config.js';
import { KEY_NPCS, npcById } from '../data/npcs.js';
import { carById, clothById, SKIN_TONES, HAIR_COLORS, HAIR_STYLES, BODY_FORMS, BUILDS, HEIGHTS, FACIAL } from '../data/shop.js';
import { BUILDINGS } from '../data/buildings.js';
import { NPC_NAMES } from '../data/npcNames.js';
import { SCAMS } from '../game/ScamCalls.js';
import { guideChat } from './OriginGuide.js';

// The in-game Origin phone: Map, Wallet, Avatar, Garage, Messages, Contacts.
// Opened from the HUD phone button or the T key. Rendered inside a Panels modal.

const hexCss = (n) => '#' + n.toString(16).padStart(6, '0');
const APPS = [
  ['map', 'Map and travel', '🗺'], ['wallet', 'Wallet', '₹'], ['badges', 'Achievements', '🏆'],
  ['messages', 'Messages', '✉'], ['contacts', 'Contacts', '☎'], ['avatar', 'Avatar', '☺'], ['shield', 'Scam Shield', '🛡'],
  ['guide', 'Origin Guide', '💬'], ['car', 'Car', '🚗'],
];

export function openPhone(panels, g, startApp = null) {
  const inner = el(`<div class="phone"><div class="phone-bar"><span data-time></span><span class="origin-logo" role="img" aria-label="ORIGIN"></span><button class="close-x sm" data-close aria-label="Put phone away">✕</button></div><div class="phone-screen" data-screen></div></div>`);
  const m = panels._modal(inner, { narrow: true, onClose: () => g.onPhoneClosed() });
  m.back.querySelector('.panel').classList.add('phone-panel');
  const screen = $(inner, '[data-screen]');
  let app = startApp;
  const head = (title) => `<div class="app-head"><button class="fw-btn sm ghost" data-home>‹ Home</button><b>${esc(title)}</b><span></span></div>`;
  const bindHome = () => $(screen, '[data-home]')?.addEventListener('click', () => { app = null; render(); });

  const render = () => {
    $(inner, '[data-time]').textContent = `${g.clockText()} · ${g.fin.date}`;
    g.onPhoneApp(app);
    if (!app) {
      const unread = g.state.messages.filter((x) => !x.read).length;
      screen.innerHTML = `<div class="home-greet">Hi ${esc(g.profile.fullName.split(' ')[0])}</div><div class="home-nw">Net worth ${formatINR(g.fin.snapshot().netWorth)}</div>
        <div class="app-grid">${APPS.map(([id, label, icon]) => `<button class="app" data-app="${id}"><span class="app-ic">${icon}${id === 'messages' && unread ? `<i class="badge">${unread}</i>` : ''}</span><span>${label}</span></button>`).join('')}</div>`;
      $$(screen, '[data-app]').forEach((b) => b.addEventListener('click', () => { app = b.dataset.app; render(); }));
      return;
    }
    if (app === 'map') { panels.close(); g.openMap(); return; }
    if (app === 'wallet') { panels.close(); g.openPortfolio(); return; }
    if (app === 'avatar') return avatar();
    if (app === 'messages') return messages();
    if (app === 'contacts') return contacts();
    if (app === 'badges') return badges();
    if (app === 'shield') return shield();
    if (app === 'guide') { screen.innerHTML = head('Origin Guide'); bindHome(); screen.appendChild(guideChat(g, { compact: true })); return undefined; }
    if (app === 'car') return carApp();
  };

  function carApp() {
    const st = g.carStatus ? g.carStatus() : { has: false };
    screen.innerHTML = `${head('Car')}<div class="app-body"><div class="card-in"><b>AccoFinTra company car</b><div class="small muted">Free to use: no fuel, no loan, no running costs.</div>
      <div style="margin-top:.4rem">${st.driving ? 'You are driving it now.' : st.inGarage ? 'Parked in your home garage.' : 'Parked in the city.'}</div></div>
      <div class="order-row" style="margin-top:.6rem"><button class="fw-btn primary" data-call ${st.driving ? 'disabled' : ''}>Call my car here</button><button class="fw-btn" data-garage ${st.driving ? 'disabled' : ''}>Send it home</button></div>
      <div class="small muted" style="margin-top:.5rem">Walk up to the car and press ${g.input?.touch ? 'TALK' : 'E'} to drive. ${g.input?.touch ? 'Use the joystick to steer' : 'W/S to drive and brake, A/D to steer'}, and E again to get out. Keep left and stop at red lights.</div></div>`;
    bindHome();
    $(screen, '[data-call]')?.addEventListener('click', () => { panels.close(); g.callCar?.(); });
    $(screen, '[data-garage]')?.addEventListener('click', () => { g.sendCarHome?.(); render(); });
    return undefined;
  }

  function shield() {
    const sc = g.scams, names = Object.fromEntries(SCAMS.map((x) => [x.id, x.caller]));
    const RES = { caught: ['Caught', 'up'], safe: ['Stayed safe', ''], lost: ['Lost', 'down'], missed: ['Missed call', 'muted'] };
    screen.innerHTML = head('Scam Shield') + `
      <div class="sh-stats"><div class="stat"><div class="k">Caught</div><div class="v up">${sc.caught}</div></div><div class="stat"><div class="k">Fell for</div><div class="v ${sc.fell ? 'down' : ''}">${sc.fell}</div></div><div class="stat"><div class="k">Lost</div><div class="v ${sc.lost ? 'down' : ''}">${formatINR(sc.lost)}</div></div></div>
      <button class="fw-btn primary block" data-practice>Take a practice call</button>
      <div class="section-h">Golden rules</div>
      <ol class="sh-rules"><li>Never share an OTP, PIN or password. Not with the bank, not with the police.</li><li>You never enter a UPI PIN to receive money.</li><li>No one in India can arrest you over a video call.</li><li>Guaranteed high returns are always a lie.</li><li>Call back on a number you already trust.</li></ol>
      <div class="section-h">Your calls</div>
      ${sc.log.length ? sc.log.slice().reverse().map((x) => `<div class="sh-row"><span><b>${esc(names[x.id] || x.id)}</b><small>${esc(x.date || '')}</small></span><span class="${RES[x.result]?.[1] || ''}">${RES[x.result]?.[0] || x.result}${x.loss ? ` · ${formatINR(x.loss)}` : ''}</span></div>`).join('') : '<div class="small muted">No calls yet. Scam calls and messages can arrive while you play.</div>'}
      <div class="fw-msg info">In real life, report cyber fraud on the 1930 helpline or at cybercrime.gov.in. Everything here is simulated.</div>`;
    $(screen, '[data-practice]').addEventListener('click', () => { panels.close(); setTimeout(() => g.ringScam(), 400); });
    bindHome();
  }

  function badges() {
    const mc = g.missions, rows = mc.ach.list(g.fin, mc.stats(true));
    const got = rows.filter((r) => r.date).length;
    screen.innerHTML = head(`Achievements · ${got} of ${rows.length}`) + `<div class="ach-grid">${rows.map((r) => `
      <div class="ach ${r.date ? 'got' : ''}">
        <div class="ach-ic">${r.date ? r.icon : '🔒'}</div>
        <div class="ach-t">${esc(r.title)}</div>
        <div class="ach-d">${esc(r.desc)}</div>
        ${r.date ? `<div class="ach-when">Unlocked ${esc(r.date)}</div>` : r.pct !== null ? `<div class="ach-bar"><i style="width:${Math.round(r.pct * 100)}%"></i></div>` : ''}
      </div>`).join('')}</div>`;
    bindHome();
  }

  function avatar() {
    const a = g.state.avatar, eq = a.equipped;
    const byKind = (k) => g.fin.wardrobe.filter((w) => clothById[w.itemId]?.kind === k);
    const slot = (w) => { const it = clothById[w.itemId]; return it.kind === 'acc' ? it.style : it.kind; };
    const isOn = (w) => eq[slot(w)] === w.id;
    const item = (w) => `<button class="ward ${isOn(w) ? 'on' : ''}" data-w="${w.id}"><span class="sw-dot" style="background:${hexCss(w.color)}"></span>${esc(clothById[w.itemId].name)}</button>`;
    screen.innerHTML = `${head('Avatar')}<p class="small muted" style="margin:.2rem 0 .6rem">Changes show on your character straight away. Look features are free.</p>
      <div class="section-h">Skin tone</div><div class="swatches">${SKIN_TONES.map((c) => `<button class="sw ${a.skin === c ? 'on' : ''}" data-skin="${c}" style="background:${hexCss(c)}"></button>`).join('')}</div>
      <div class="section-h">Hair colour</div><div class="swatches">${HAIR_COLORS.map((c) => `<button class="sw ${a.hair === c ? 'on' : ''}" data-hair="${c}" style="background:${hexCss(c)}"></button>`).join('')}</div>
      <div class="section-h">Hairstyle</div><div class="seg" style="grid-template-columns:repeat(4,1fr)">${HAIR_STYLES.map((s) => `<button class="${a.hairStyle === s ? 'on' : ''}" data-hs="${s}">${s}</button>`).join('')}</div>
      <div class="section-h">Wardrobe</div>
      ${g.fin.wardrobe.length ? `${[['top', 'Tops'], ['bottom', 'Bottoms'], ['acc', 'Accessories']].map(([k, l]) => byKind(k).length ? `<div class="small muted" style="margin:.4rem 0 .2rem">${l}</div><div class="chips">${byKind(k).map(item).join('')}</div>` : '').join('')}<button class="fw-btn sm" data-reset style="margin-top:.6rem">Back to the starter outfit</button>` : '<div class="small muted">Your wardrobe is empty.</div>'}`;
    bindHome();
    const set = (patch) => { Object.assign(a, patch); g.applyAvatar(); avatar(); };
    $$(screen, '[data-skin]').forEach((b) => b.addEventListener('click', () => set({ skin: Number(b.dataset.skin) })));
    $$(screen, '[data-hair]').forEach((b) => b.addEventListener('click', () => set({ hair: Number(b.dataset.hair) })));
    $$(screen, '[data-hs]').forEach((b) => b.addEventListener('click', () => set({ hairStyle: b.dataset.hs })));
    $$(screen, '[data-body]').forEach((b) => b.addEventListener('click', () => set({ body: b.dataset.body, ...(b.dataset.body === 'f' ? { facial: 'none' } : {}) })));
    $$(screen, '[data-build]').forEach((b) => b.addEventListener('click', () => set({ build: b.dataset.build })));
    $$(screen, '[data-height]').forEach((b) => b.addEventListener('click', () => set({ height: Number(b.dataset.height) })));
    $$(screen, '[data-facial]').forEach((b) => b.addEventListener('click', () => set({ facial: b.dataset.facial })));
    $$(screen, '[data-w]').forEach((b) => b.addEventListener('click', () => { g.wear(b.dataset.w, true); avatar(); }));
    $(screen, '[data-reset]')?.addEventListener('click', () => { a.equipped = {}; g.applyAvatar(); avatar(); });
  }

  function messages() {
    const list = g.state.messages.slice().reverse();
    list.forEach((x) => (x.read = true));
    screen.innerHTML = `${head('Messages')}${list.length ? list.map((x) => {
      const who = x.scam ? x.sender : (npcById[x.from]?.name || 'Origin');
      return `<div class="msg ${x.scam ? 'scamish' : ''}"><div class="msg-top"><b>${esc(who)}</b><span class="small muted">${esc(x.date)}</span></div><div>${esc(x.text)}</div>
        ${x.scam && !x.answered ? `<div class="order-row"><button class="fw-btn sm" data-rep="${x.id}">Report as scam</button><button class="fw-btn sm ghost" data-open="${x.id}">Open the link</button></div>` : ''}
        ${x.scam && x.answered ? `<div class="small ${x.correct ? 'up' : 'down'}">${x.correct ? 'Reported. Well spotted.' : 'That was a scam.'} ${esc(x.why)}</div>` : ''}</div>`;
    }).join('') : '<div class="small muted">No messages yet. Agents text you when SIPs run, EMIs are due, deposits mature or the market moves.</div>'}`;
    bindHome(); g.updatePhoneBadge();
    const answer = (id, correct) => { const x = g.state.messages.find((y) => y.id === id); x.answered = true; x.correct = correct; g.scamAnswered(correct); messages(); };
    $$(screen, '[data-rep]').forEach((b) => b.addEventListener('click', () => answer(b.dataset.rep, true)));
    $$(screen, '[data-open]').forEach((b) => b.addEventListener('click', () => answer(b.dataset.open, false)));
  }

  function contacts() {
    screen.innerHTML = `${head('Contacts')}<p class="small muted" style="margin:.2rem 0 .6rem">Call anyone to ask a question from wherever you are, or get walking directions.</p>${KEY_NPCS.map((n) => `<div class="contact"><span class="av" style="background:${hexCss(n.look.shirt)}">${esc(initials(n.name))}</span><div style="flex:1;min-width:0"><b>${esc(n.name)}</b><div class="small muted">${esc(n.role)}</div></div><button class="fw-btn sm" data-call="${n.id}">Call</button><button class="fw-btn sm ghost" data-dir="${n.id}">⌖</button></div>`).join('')}`;
    bindHome();
    $$(screen, '[data-call]').forEach((b) => b.addEventListener('click', () => { panels.close(); g.callNpc(b.dataset.call); }));
    $$(screen, '[data-dir]').forEach((b) => b.addEventListener('click', () => { panels.close(); g.findNpc(b.dataset.dir); }));
  }

  const b0 = (id) => id;
  render();
  m.cleanups.push(g.fin.on(() => { if (!app) render(); }));
}
