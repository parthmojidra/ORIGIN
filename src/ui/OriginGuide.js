import { el, esc } from './dom.js';
import { GUIDE, guideById, askGuide, moneyChecklist } from '../data/guide.js';
import { emergencyFund } from '../game/Missions.js';
import { formatINR } from '../config.js';

// The Origin Guide chat: tap a topic or type a question. Answers come from ORIGIN's own written library
// (no AI, no internet). Used in the phone app, at the About ORIGIN stand and at the tower reception.

const TOPICS = [
  ['first', 'What should I do first?'], ['where', 'Where is...?'], ['basics', 'Money basics'],
  ['money', 'My money'], ['missions', 'Missions'], ['scam', 'Scams'], ['controls', 'Controls'],
];
const WHERE = ['tower', 'bank', 'exchange', 'mall', 'cinema', 'calc', 'home', 'car'];
const BASICS = ['budget', 'emergency', 'inflation', 'compound', 'nwhat'];
const BASIC_KB = ['What is a SIP?', 'How is an EMI calculated?', 'How does my credit score work?', 'Should I get a credit card?', 'What is NAV?', 'Direct plan or regular plan?'];

/** Build the chat into a node. g: the Game. Returns the node. */
export function guideChat(g, { compact = false } = {}) {
  const S = (g.state.guide ||= { log: [] });
  const node = el(`<div class="guide ${compact ? 'compact' : ''}">
    <div class="guide-log" data-log></div>
    <div class="guide-topics" data-topics></div>
    <form class="guide-ask" autocomplete="off"><input class="fw-input" maxlength="160" placeholder="Ask anything, e.g. how do I start a SIP? / paisa kaise bachaye?"><button class="fw-btn primary">Ask</button></form>
    <div class="guide-foot small muted"><span>Simulated money, for learning only, not financial advice.</span><button class="link-btn" data-clear>Clear chat</button></div>
  </div>`);
  const log = node.querySelector('[data-log]'), topics = node.querySelector('[data-topics]');
  const save = () => { S.log = S.log.slice(-40); g._persist?.(); };

  const bubble = (m) => {
    const b = el(`<div class="gmsg ${m.me ? 'me' : 'bot'}">${m.me ? '' : '<div class="gwho">Origin Guide</div>'}<div class="gtxt">${esc(m.text).replace(/\n/g, '<br>')}</div></div>`);
    if (m.go || m.more?.length) {
      const row = el('<div class="gbtns"></div>');
      if (m.go) { const btn = el('<button class="fw-btn sm green">Take me there</button>'); btn.addEventListener('click', () => g.guideGo(m.go)); row.appendChild(btn); }
      for (const q of m.more || []) { const btn = el(`<button class="fw-btn sm">${esc(q)}</button>`); btn.addEventListener('click', () => ask(q)); row.appendChild(btn); }
      b.appendChild(row);
    }
    return b;
  };
  const render = () => {
    log.innerHTML = '';
    if (!S.log.length) log.appendChild(bubble({ text: `Namaste ${g.profile?.fullName?.split(' ')[0] || ''}! I am the Origin Guide. Tap a topic below or type a question about the game or about money. I answer from ORIGIN's own notes.` }));
    for (const m of S.log) log.appendChild(bubble(m));
    log.scrollTop = log.scrollHeight;
  };
  const say = (m) => { S.log.push(m); save(); render(); };
  const answerEntry = (e) => say({ text: e.a, go: e.go || null });

  function ask(q) {
    const text = String(q || '').trim(); if (!text) return;
    S.log.push({ me: true, text });
    const hits = askGuide(text, 3);
    if (!hits.length) return say({ text: 'I could not find that in my notes yet. Try one of these, or ask in other words.', more: ['What should I do first?', 'Where is the cinema?', 'What is a SIP?'] });
    const [top, ...rest] = hits;
    say({ text: top.e.a, go: top.e.go || null, more: rest.map((x) => x.e.q) });
  }

  function topic(id) {
    if (id === 'first') return S.log.push({ me: true, text: 'What should I do first?' }), answerEntry(guideById.first);
    if (id === 'missions') return S.log.push({ me: true, text: 'Missions' }), answerEntry(guideById.missions);
    if (id === 'scam') return S.log.push({ me: true, text: 'Scams' }), answerEntry(guideById.scam);
    if (id === 'controls') return S.log.push({ me: true, text: 'Controls' }), answerEntry(guideById.controls);
    if (id === 'where') return S.log.push({ me: true, text: 'Where is...?' }), say({ text: 'Pick a place:', more: WHERE.map((k) => guideById[k].q) });
    if (id === 'basics') return S.log.push({ me: true, text: 'Money basics' }), say({ text: 'Pick a topic:', more: [...BASICS.map((k) => guideById[k].q), ...BASIC_KB] });
    if (id === 'money') {
      S.log.push({ me: true, text: 'My money' });
      const cur = g.missions?.m?.current;
      const r = moneyChecklist(g.fin, { emergency: emergencyFund(g.fin), missionTitle: cur?.title || null });
      const lines = r.items.map((x, i) => `${i + 1}. ${x.text}`).join('\n');
      const go = r.items.find((x) => x.go)?.go || null;
      return say({ text: `Net worth ${formatINR(r.netWorth)}, cash ${formatINR(r.cash)}.\n${lines}`, go });
    }
    return undefined;
  }

  topics.innerHTML = TOPICS.map(([k, t]) => `<button class="fw-btn sm" data-t="${k}">${esc(t)}</button>`).join('');
  topics.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => topic(b.dataset.t)));
  node.querySelector('form').addEventListener('submit', (ev) => { ev.preventDefault(); const i = node.querySelector('input'); ask(i.value); i.value = ''; });
  node.querySelector('[data-clear]').addEventListener('click', () => { S.log = []; save(); render(); });
  // typing in the box must not move the player
  node.querySelector('input').addEventListener('keydown', (ev) => ev.stopPropagation());
  render();
  return node;
}

/** The guide as a window (About stand, reception). */
export function openGuide(g, intro = null) {
  const inner = el(`<div><div class="panel-head"><div><div class="panel-title">Origin Guide</div><div class="small muted">ORIGIN's built-in helper · ${GUIDE.length} game topics and the experts' money notes</div></div><button class="close-x" data-close aria-label="Close">✕</button></div><div class="panel-body"></div></div>`);
  inner.querySelector('.panel-body').appendChild(guideChat(g));
  g.panels.custom(inner);
  if (intro) g.hud.toast(intro, { ms: 4000 });
}

/** The About ORIGIN stand card. */
export function openAbout(g, { onDemo } = {}) {
  const inner = el(`<div class="about-card"><div class="panel-head"><div><div class="panel-title">What is ORIGIN?</div><div class="small muted">and why we made it</div></div><button class="close-x" data-close aria-label="Close">✕</button></div>
    <div class="panel-body">
      <div class="about-logo"><span class="origin-logo" role="img" aria-label="ORIGIN"></span></div>
      <h4>What is ORIGIN</h4>
      <p>ORIGIN is a city where you learn money by living it. You start with ₹10,00,000 of simulated money, get a job, pay bills, save at the bank, invest at the stock exchange and shop at the mall, and see what each choice does to your net worth.</p>
      <h4>Why we made it</h4>
      <p>Most of us learn about money only after making costly mistakes. Schools rarely teach budgeting, EMIs, SIPs or how scams work. ORIGIN lets you make those mistakes safely, with simulated money, so you are ready for the real thing.</p>
      <p class="small muted">Made by AccoFinTra (Accountancy, Finance, Trading). Everything here is simulated and for learning only. It is not financial advice.</p>
      <div class="order-row sp-actions"><button class="fw-btn primary" data-guide>Ask the Origin Guide</button><button class="fw-btn" data-demo>Replay the demo</button><button class="fw-btn ghost" data-close>Close</button></div>
    </div></div>`);
  inner.querySelector('[data-guide]').addEventListener('click', () => openGuide(g));
  inner.querySelector('[data-demo]').addEventListener('click', () => { g.panels.close(); onDemo?.(); });
  g.panels.custom(inner);
}
