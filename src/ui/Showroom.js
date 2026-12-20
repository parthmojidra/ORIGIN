import * as THREE from 'three';
import { el, esc } from './dom.js';
import { formatINR } from '../config.js';
import { showpieceById, buildShowpiece, showpiecePrice } from '../world/Showpieces.js';
import originLogoUrl from '../assets/brand/origin-logo.webp';

// Showroom cards for ORIGIN Mall: a photo of the piece (rendered from the game's own 3D model), its price,
// one money lesson, "Try it" / "Try it on", and Buy. Prices and brands are fictional; money is simulated.

let thumbRenderer = null;
const thumbs = new Map();

/** A 512 × 384 picture of a showpiece, rendered once from its 3D model and cached. */
export function showpieceThumb(id) {
  if (thumbs.has(id)) return thumbs.get(id);
  let url = '';
  try {
    if (!thumbRenderer) {
      thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
      thumbRenderer.setSize(512, 384, false); thumbRenderer.setPixelRatio(1);
      thumbRenderer.outputColorSpace = THREE.SRGBColorSpace; thumbRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef1f5);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f98, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 4, 3); scene.add(key);
    const rim = new THREE.DirectionalLight(0xdfe9ff, 0.8); rim.position.set(-3, 2, -2); scene.add(rim);
    const model = buildShowpiece(id); scene.add(model);
    const box = new THREE.Box3().setFromObject(model), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y * 1.25, s.z) * 0.5 + 0.02;
    const cam = new THREE.PerspectiveCamera(30, 512 / 384, 0.01, 50);
    const dist = r / Math.tan((30 * Math.PI) / 360) * 1.25;
    cam.position.set(c.x + dist * 0.35, c.y + dist * 0.32, c.z + dist * 0.88); cam.lookAt(c);
    thumbRenderer.render(scene, cam);
    url = thumbRenderer.domElement.toDataURL('image/jpeg', 0.88);
    scene.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  } catch { url = ''; }
  // screens use the logo image, which loads asynchronously: only cache once it is in
  if (url && logoReady) thumbs.set(id, url);
  return url;
}
let logoReady = false;
if (typeof Image !== 'undefined') { const img = new Image(); img.onload = () => { logoReady = true; thumbs.clear(); }; img.src = originLogoUrl; }

/**
 * Open the card for a showpiece. g: the Game. openNow: { open, why } from the opening hours.
 */
export function openShowpiece(g, id, openNow = { open: true }) {
  const it = showpieceById[id]; if (!it) return;
  const fin = g.fin, price = showpiecePrice(it, fin);
  const store = { 'mall-volt': 'Volt Electronics', 'mall-gold': 'Swarna Gold', 'mall-fashion': 'Trendline Fashion' }[it.store];
  let extra = '';
  if (it.kind === 'gadget') { try { const q = fin.gadgetQuote(it.gadget); extra = `<div class="sp-row"><span>List price</span><b>${formatINR(q.g.price)}</b></div><div class="sp-row"><span>Pay in full (cash discount)</span><b class="up">${formatINR(q.full)}</b></div><div class="sp-row"><span>"No-cost" EMI, real total</span><b class="down">${formatINR(q.emiTotal)}</b></div>`; } catch { /* no quote */ } }
  if (it.kind === 'gold') { try { const q = fin.jewelleryQuote(it.grams); extra = `<div class="sp-row"><span>Gold value</span><b>${formatINR(q.gold)}</b></div><div class="sp-row"><span>Making charges (12%)</span><b>${formatINR(q.making)}</b></div><div class="sp-row"><span>GST (3%)</span><b>${formatINR(q.gst)}</b></div><div class="sp-row"><span>A jeweller pays back today</span><b class="down">${formatINR(q.buyback)}</b></div>`; } catch { /* no quote */ } }
  if (it.kind === 'cloth') extra = `<div class="sp-row"><span>Tag price</span><b><s>${formatINR(it.mrp)}</s></b></div><div class="sp-row"><span>Sale price (${Math.round((1 - price / it.mrp) * 100)}% off)</span><b class="up">${formatINR(price)}</b></div>`;
  const pic = showpieceThumb(id);
  const inner = el(`<div class="sp-card">
    <div class="panel-head"><div><div class="panel-title">${esc(it.name)}</div><div class="small muted">${esc(store)} · fictional brand · simulated money</div></div><button class="close-x" data-close aria-label="Close">✕</button></div>
    <div class="panel-body">
      ${pic ? `<img class="sp-pic" src="${pic}" alt="${esc(it.name)}">` : ''}
      <div class="sp-price">${formatINR(price)}</div>
      <div class="sp-rows">${extra}</div>
      <div class="sp-lesson"><b>Money lesson</b><div>${esc(it.lesson)}</div></div>
      ${openNow.open ? '' : `<div class="fw-msg info">${esc(store)} is closed now (${esc(openNow.why)}). You can still look and try; billing reopens in shop hours.</div>`}
      <div class="order-row sp-actions">
        <button class="fw-btn" data-try>${esc(it.try)}</button>
        <button class="fw-btn green" data-buy ${openNow.open ? '' : 'disabled'}>Buy for ${formatINR(price)}</button>
      </div>
      <div class="small muted">Want to compare EMI, sale maths or making charges first? The billing counter inside the showroom has the full calculator.</div>
    </div></div>`);
  inner.querySelector('[data-try]').addEventListener('click', () => { g.panels.close(); g.tryOn(it); });
  inner.querySelector('[data-buy]').addEventListener('click', () => {
    try {
      if (it.kind === 'gadget') fin.buyGadget(it.gadget, 'full');
      else if (it.kind === 'watch') fin.shop(`${it.name} (Volt Electronics)`, it.price);
      else if (it.kind === 'gold') fin.buyJewellery(it.grams);
      else if (it.kind === 'cloth') { const w = fin.buyClothing(it.cloth, it.color); g.clearTryOn(false); g.wear(w.id); }
      g._walletHud(); g._saveFinance(); g.panels.close();
      g.hud.toast(`Bought: ${it.name} for ${formatINR(price)}. ${it.kind === 'gold' ? 'Making charges and GST are spent; the gold counts in your net worth at buyback value.' : it.kind === 'cloth' ? 'It is in your wardrobe and you are wearing it.' : 'Gadgets are spending, not investing.'}`, { gold: true, ms: 6500 });
    } catch (e) { g.hud.toast(e?.message || 'Could not complete the purchase.', { ms: 5000 }); }
  });
  g.panels.custom(inner);
}

/** "Try it" for electronics: the device boots to the ORIGIN screen, with what it is really for. */
export function openDeviceDemo(g, it) {
  const frame = it.gadget === 'tv' ? 'tv' : it.gadget === 'laptop' ? 'laptop' : it.kind === 'watch' ? 'watch' : 'phone';
  const tips = {
    phone: ['Camera, UPI, banking apps: a phone is a tool.', 'A ₹15,000 phone does all of this too. The extra ₹17,000 buys extras.'],
    laptop: ['A laptop you earn with is closer to an investment in yourself.', 'Check the warranty and the full price before EMI.'],
    tv: ['Screens get cheaper every year.', 'Festival sales often cut 15 to 25%: waiting is a saving.'],
    watch: ['Steps, heart rate, notifications.', 'Ask: will I still use this in six months?'],
  }[frame];
  const inner = el(`<div class="sp-demo"><div class="panel-head"><div><div class="panel-title">Trying: ${esc(it.name)}</div><div class="small muted">Volt Electronics demo unit</div></div><button class="close-x" data-close aria-label="Close">✕</button></div>
    <div class="panel-body"><div class="dev dev-${frame}"><div class="dev-screen"><img src="${originLogoUrl}" alt="ORIGIN"><div class="dev-boot"><i></i></div></div></div>
    <div class="sp-lesson"><b>${esc(tips[0])}</b><div>${esc(tips[1])}</div></div>
    <div class="order-row sp-actions"><button class="fw-btn green" data-back>Back to the price card</button></div></div></div>`);
  inner.querySelector('[data-back]').addEventListener('click', () => openShowpiece(g, it.id, g._shopHours(it.store)));
  g.panels.custom(inner);
}

/** A soft bell: two struck partials with a long decay (WebAudio, no files). */
export function ringBell(ctx, { strikes = 3, volume = 0.5 } = {}) {
  if (!ctx) return;
  try {
    ctx.resume?.();
    const out = ctx.createGain(); out.gain.value = volume; out.connect(ctx.destination);
    for (let s = 0; s < strikes; s++) {
      const t0 = ctx.currentTime + s * 0.55;
      for (const [f, a, d] of [[880, 0.5, 2.4], [1760 * 1.003, 0.22, 1.4], [2640 * 0.997, 0.12, 0.9], [440, 0.18, 2.8]]) {
        const o = ctx.createOscillator(), gn = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(a, t0 + 0.006); gn.gain.exponentialRampToValueAtTime(0.0008, t0 + d);
        o.connect(gn); gn.connect(out); o.start(t0); o.stop(t0 + d + 0.05);
      }
    }
  } catch { /* audio blocked */ }
}
