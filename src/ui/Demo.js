// First-play demo: a short animated walkthrough of how Origin works, shown to new players after the welcome
// card (and any time from Menu > Controls > Replay the demo). It ends by starting the guided city tour.
import { el } from './dom.js';

const tile = (c, r, fill, l1, l2 = '', cls = '') => {
  const x = 14 + c * 66, y = 12 + r * 62, cx = x + 29;
  return `<rect x="${x}" y="${y}" width="58" height="54" rx="7" fill="${fill}" ${cls ? `class="${cls}"` : ''}/>` +
    (l2 ? `<text x="${cx}" y="${y + 24}" text-anchor="middle">${l1}</text><text x="${cx}" y="${y + 37}" text-anchor="middle">${l2}</text>`
      : `<text x="${cx}" y="${y + 31}" text-anchor="middle">${l1}</text>`);
};
const MAP = `<svg viewBox="0 0 220 200" class="demo-map" aria-hidden="true">
  <rect x="0" y="0" width="220" height="200" rx="14" fill="#0e1622"/>
  ${tile(0, 0, '#4a4f5c', 'HOMES')}${tile(1, 0, '#5a4a8a', 'CALC', 'CENTRE')}${tile(2, 0, '#2a6b48', 'GARDEN')}
  ${tile(0, 1, '#1d5fae', 'BANK', '', 'pulse')}${tile(1, 1, '#3d9cf5', 'ACCO', 'FINTRA', 'pulse d2')}${tile(2, 1, '#1d5fae', 'STOCK', 'EXCH.', 'pulse d3')}
  ${tile(0, 2, '#2b7fd0', 'ORIGIN', 'MALL')}${tile(1, 2, '#2a6b48', 'PARK')}${tile(2, 2, '#2a6b48', 'HOME')}
  <circle cx="175" cy="182" r="5" fill="#8fcbff" class="you"/>
</svg>`;

const SLIDES = (touch) => [
  { icon: '🏙️', kicker: 'Welcome to ORIGIN', title: 'Learn money by living it',
    body: 'Origin is a small city where every building teaches a money skill. You start at home with ₹10,00,000 of simulated money. Spend it, save it, invest it and see what happens, with no real money at risk.' },
  { icon: touch ? '🕹️' : '⌨️', kicker: 'Controls', title: 'Walk, look and talk',
    body: touch ? 'Left joystick to walk. Drag on the right to look around. Tap TALK near a glowing door, a counter or anyone with a name tag.'
      : 'W A S D to walk, Shift to run. Drag the mouse to look, scroll to zoom. Press E at a glowing door, a counter or anyone with a name tag.',
    keys: touch ? ['Joystick', 'Drag', 'TALK'] : ['W A S D', 'E', 'M map', 'P portfolio', 'T phone'] },
  { map: true, kicker: 'The city', title: 'Money district in the middle',
    body: 'One simple loop. Earn and budget at AccoFinTra Tower, save and borrow at Origin Bank, invest at the Stock Exchange. The Calc Centre sits behind the Tower. In front: ORIGIN Mall (with the Cineplex upstairs), Central Park and your home.' },
  { icon: '🗺️', kicker: 'Getting around', title: 'Walk, or jump anywhere from the map',
    body: 'Everything is a short walk away. In a hurry? Open the map (M, or Map and travel on your phone), pick a place and tap Go to arrive at its door instantly.',
    keys: touch ? ['Map', 'Go', 'Route'] : ['M map', 'Go', 'Route'] },
  { icon: '🛍️', kicker: 'ORIGIN Mall', title: 'Look, try, then decide',
    body: 'Walk into the Volt, Swarna and Trendline showrooms. Tap any piece to see its price, the real cost behind it and a money lesson. Try it on before you buy, or park it on the Wishlist Wall for 30 days.' },
  { icon: '🎬', kicker: 'ORIGIN Mall · Cineplex', title: 'Free Money Shorts upstairs',
    body: 'Take the escalator to Level 2. Four short films on SIPs, emergency funds, the 50/30/20 rule and the credit card minimum due trap. Tickets are free at the Box Office.' },
  { icon: '🎯', kicker: 'Missions', title: 'One clear goal at a time',
    body: 'Your current mission sits on the left of the screen: get your KYC, a job, a budget, an FD, a SIP, your first share, a Money Short, then an emergency fund. Each one teaches a money skill, earns XP and levels you up. Everything is simulated and for learning only, not financial advice.' },
];

export function showDemo(root, { touch = false, onDone } = {}) {
  const slides = SLIDES(touch);
  const back = el(`<div class="demo-back" role="dialog" aria-modal="true" aria-label="How to play Origin">
    <div class="demo-card">
      <div class="demo-top"><span class="origin-logo" role="img" aria-label="ORIGIN"></span><button class="demo-skip" data-demo-skip>Skip demo</button></div>
      <div class="demo-stage"></div>
      <div class="demo-dots">${slides.map((_, i) => `<i data-i="${i}"></i>`).join('')}</div>
      <div class="demo-nav"><button class="fw-btn ghost" data-prev>Back</button><button class="fw-btn primary" data-next>Next</button></div>
    </div></div>`);
  const stage = back.querySelector('.demo-stage'), next = back.querySelector('[data-next]'), prev = back.querySelector('[data-prev]');
  let i = 0, done = false;
  const finish = () => { if (done) return; done = true; back.classList.add('out'); setTimeout(() => back.remove(), 250); onDone?.(); };
  const show = () => {
    const s = slides[i];
    stage.innerHTML = `<div class="demo-slide">
      ${s.map ? MAP : `<div class="demo-icon">${s.icon}</div>`}
      <div class="demo-kicker">${s.kicker}</div><h2>${s.title}</h2><p>${s.body}</p>
      ${s.keys ? `<div class="demo-keys">${s.keys.map((k) => `<kbd>${k}</kbd>`).join('')}</div>` : ''}</div>`;
    back.querySelectorAll('.demo-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
    prev.style.visibility = i ? 'visible' : 'hidden';
    next.textContent = i === slides.length - 1 ? 'Let\'s go' : 'Next';
  };
  next.addEventListener('click', () => { if (i < slides.length - 1) { i++; show(); } else finish(); });
  prev.addEventListener('click', () => { if (i) { i--; show(); } });
  back.querySelector('[data-demo-skip]').addEventListener('click', finish);
  back.querySelectorAll('.demo-dots i').forEach((d) => d.addEventListener('click', () => { i = Number(d.dataset.i); show(); }));
  const key = (e) => { if (!back.isConnected) return document.removeEventListener('keydown', key);
    if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next.click(); } else if (e.key === 'ArrowLeft') prev.click(); else if (e.key === 'Escape') finish(); };
  document.addEventListener('keydown', key);
  show(); root.appendChild(back);
  return { close: finish };
}
