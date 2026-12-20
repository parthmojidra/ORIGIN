// Incoming scam call on the Origin phone: a ringing banner (answer or decline), then the call or chat,
// three choices, and an outcome card with the warning signs. Logic and scripts live in game/ScamCalls.js.
import { el, esc, $, $$ } from './dom.js';
import { formatINR } from '../config.js';

const KIND = { call: ['Incoming call', '📞'], video: ['Incoming video call', '📹'], chat: ['New chat message', '💬'] };

/** Show the ringing banner. Resolves through the callbacks; returns a function that removes it. */
export function ringBanner(root, script, { onAnswer, onDecline, ms = 18000 }) {
  const [label, icon] = KIND[script.kind] || KIND.call;
  const node = el(`<div class="scam-ring glass ${script.kind}" role="alertdialog" aria-label="${esc(label)}">
    <div class="sr-ic">${icon}</div>
    <div class="sr-m"><small>${esc(label)}</small><b>${esc(script.caller)}</b><span>${esc(script.number)}</span></div>
    <div class="sr-b"><button class="sr-no" data-no aria-label="Decline">✕</button><button class="sr-yes" data-yes aria-label="${script.kind === 'chat' ? 'Open' : 'Answer'}">${script.kind === 'chat' ? 'Open' : '✓'}</button></div></div>`);
  let done = false;
  const close = () => { if (done) return; done = true; clearTimeout(t); node.classList.add('out'); setTimeout(() => node.remove(), 300); };
  const t = setTimeout(() => { close(); onDecline?.(true); }, ms);
  $(node, '[data-yes]').addEventListener('click', () => { close(); onAnswer?.(); });
  $(node, '[data-no]').addEventListener('click', () => { close(); onDecline?.(false); });
  root.appendChild(node);
  return close;
}

/** The call itself, inside a Panels modal. onPick(choice) applies the outcome and returns { loss }. */
export function callScreen(panels, script, { onPick, onClose }) {
  const [label] = KIND[script.kind] || KIND.call;
  const inner = el(`<div class="scam-call ${script.kind}">
    <div class="sc-head"><div class="sc-av">${esc(script.caller.replace(/[^A-Za-z ]/g, '').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('') || '?')}</div>
      <div><b>${esc(script.caller)}</b><small>${esc(script.sub)} · ${esc(label.replace('Incoming ', '').replace('New ', ''))}</small></div>
      <span class="sc-live">${script.kind === 'chat' ? 'online' : '● 00:00'}</span></div>
    <div class="sc-body" data-body></div>
    <div class="sc-choices" data-ch></div></div>`);
  const m = panels._modal(inner, { narrow: true, onClose: () => onClose?.() });
  m.back.querySelector('.panel').classList.add('scam-panel');
  const body = $(inner, '[data-body]'), ch = $(inner, '[data-ch]');
  let i = 0, secs = 0;
  const timer = script.kind === 'chat' ? null : setInterval(() => { secs++; const s = $(inner, '.sc-live'); if (s) s.textContent = `● ${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`; }, 1000);
  m.cleanups.push(() => clearInterval(timer));
  const next = () => {
    if (i < script.lines.length) {
      body.insertAdjacentHTML('beforeend', `<div class="sc-msg">${esc(script.lines[i++])}</div>`);
      body.scrollTop = body.scrollHeight;
      m.cleanups.push(((h) => () => clearTimeout(h))(setTimeout(next, 1400)));
      return;
    }
    ch.innerHTML = `<div class="small muted">What do you do?</div>${script.choices.map((c, k) => `<button class="fw-btn block" data-c="${k}">${esc(c.label)}</button>`).join('')}`;
    $$(ch, '[data-c]').forEach((b) => b.addEventListener('click', () => outcome(script.choices[Number(b.dataset.c)])));
  };
  const outcome = (c) => {
    const r = onPick(c) || {};
    clearInterval(timer);
    const title = c.result === 'caught' ? '🛡 Scam caught and reported' : c.result === 'safe' ? '👍 You stayed safe' : `💸 That was a scam: you lost ${formatINR(r.loss || 0)}`;
    const sub = c.result === 'caught' ? 'Well done. Reporting helps stop the same people calling others.' : c.result === 'safe' ? 'Good instinct. Next time, report it too so it can be blocked for others.' : (c.note || 'The money is gone. In real life, report it at once: quick reports can sometimes freeze the money.');
    ch.innerHTML = '';
    body.innerHTML = `<div class="sc-out ${c.result}"><div class="sc-t">${title}</div><div class="small">${esc(sub)}</div>
      <div class="section-h">Warning signs</div><ul class="sc-flags">${script.flags.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
      <div class="fw-msg info">In real life: report cyber fraud on the 1930 helpline or at cybercrime.gov.in. Everything in Origin is simulated.</div>
      <button class="fw-btn primary block" data-done>Got it</button></div>`;
    $(body, '[data-done]').addEventListener('click', () => panels.close());
  };
  next();
  return m;
}
