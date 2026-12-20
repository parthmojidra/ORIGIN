import * as THREE from 'three';
import { createCharacter } from '../entities/Character.js';
import { clothById } from '../data/shop.js';
import originLogoUrl from '../assets/brand/origin-logo.webp';

// Showroom showpieces for ORIGIN Mall: Volt Electronics, Swarna Gold and Trendline Fashion.
// Each piece is a small 3D model (also rendered to a thumbnail for its card), a price and one money lesson.
// Every brand is fictional; device screens show the ORIGIN logo.

/** One shared screen texture: ORIGIN logo on a dark blue glow. Redrawn once the logo image has loaded. */
const screenCache = new Map();
export function originScreen(aspect = 16 / 9, round = false) {
  const key = `${aspect.toFixed(2)}${round ? 'r' : ''}`;
  if (screenCache.has(key)) return screenCache.get(key);
  const W = 512, H = Math.round(512 / aspect), c = document.createElement('canvas'); c.width = W; c.height = H;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const draw = (img) => {
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, Math.max(W, H) * 0.7);
    gr.addColorStop(0, '#173a66'); gr.addColorStop(1, '#050a14'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (img) { const lw = W * (round ? 0.62 : 0.56), lh = lw * img.height / img.width; g.drawImage(img, (W - lw) / 2, (H - lh) / 2, lw, lh); }
    tex.needsUpdate = true;
  };
  draw(null);
  if (typeof Image !== 'undefined') { const img = new Image(); img.onload = () => draw(img); img.src = originLogoUrl; }
  screenCache.set(key, tex);
  return tex;
}

const M = {
  lam: (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o }),
  std: (c, r = 0.35, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }),
};
const gold = () => M.std(0xe8b84a, 0.22, 1);
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const screenMat = (aspect, round) => new THREE.MeshBasicMaterial({ map: originScreen(aspect, round), toneMapped: false });

// ---------------------------------------------------------------- the catalogue
// store: the shop counter id. kind: 'gadget' | 'watch' | 'gold' | 'cloth'. spot: where it stands in the showroom.
export const SHOWPIECES = [
  { id: 'volt-phone', store: 'mall-volt', kind: 'gadget', gadget: 'phone', name: 'Nova X5 smartphone', spot: 'tableL', try: 'Try it',
    lesson: 'Phones lose about half their value in two years. Pay in full and get the cash discount; "no-cost" EMI only hides a fee.' },
  { id: 'volt-laptop', store: 'mall-volt', kind: 'gadget', gadget: 'laptop', name: 'Nova Book 14 laptop', spot: 'tableR', try: 'Try it',
    lesson: 'A laptop you work on can pay for itself. Still compare the full price with the EMI total before you sign.' },
  { id: 'volt-tv', store: 'mall-volt', kind: 'gadget', gadget: 'tv', name: 'Nova Vision 55-inch TV', spot: 'wallL', try: 'Try it',
    lesson: 'Big screens go on sale every festival season. If you can wait for a sale, the wait itself is a saving.' },
  { id: 'volt-watch', store: 'mall-volt', kind: 'watch', price: 9000, name: 'Volt Pulse smartwatch', spot: 'wallR', try: 'Try it',
    lesson: '₹9,000 a year on gadgets is ₹750 a month. As a SIP for 10 years at 12%, that is about ₹1.7 lakh.' },
  { id: 'gold-chain', store: 'mall-gold', kind: 'gold', grams: 10, name: '22K gold chain, 10 g', spot: 'tableL', try: 'Try it on',
    lesson: 'Making charges and GST are gone the day you buy. A jeweller pays back the gold value only, a little below the market.' },
  { id: 'gold-bangles', store: 'mall-gold', kind: 'gold', grams: 20, name: 'Pair of gold bangles, 20 g', spot: 'tableR', try: 'Try it on',
    lesson: 'For investing, a gold ETF tracks the same price with no making charges. Buy jewellery to wear, not to invest.' },
  { id: 'gold-ring', store: 'mall-gold', kind: 'gold', grams: 4, name: 'Gold ring, 4 g', spot: 'wallL', try: 'Try it on',
    lesson: 'Check the hallmark: it certifies the purity you are paying for.' },
  { id: 'gold-earrings', store: 'mall-gold', kind: 'gold', grams: 6, name: 'Gold earrings, 6 g', spot: 'wallR', try: 'Try it on',
    lesson: 'Small pieces carry the highest making charges as a share of the gold. Ask for the break-up on the bill.' },
  { id: 'fash-kurta', store: 'mall-fashion', kind: 'cloth', cloth: 'kurta', color: 0x7a3b52, name: 'Festive kurta', spot: 'tableL', try: 'Try it on', mrp: 3600,
    lesson: '"50% off" on a ₹3,600 tag is ₹1,800, the normal price. Compare with last month\'s price, not the tag.' },
  { id: 'fash-jacket', store: 'mall-fashion', kind: 'cloth', cloth: 'jacket', color: 0x2e86de, name: 'Denim jacket', spot: 'tableR', try: 'Try it on', mrp: 4999,
    lesson: '"Buy 2, get 1 free" is 33% off only if you wanted three. Otherwise you spent more.' },
  { id: 'fash-suit', store: 'mall-fashion', kind: 'cloth', cloth: 'suit', color: 0x1b1d22, name: 'Business suit', spot: 'wallL', try: 'Try it on', mrp: 15000,
    lesson: 'Cost per wear: a ₹12,000 suit worn 60 times costs ₹200 a wear. A ₹2,000 outfit worn twice costs ₹1,000.' },
  { id: 'fash-saree', store: 'mall-fashion', kind: 'cloth', cloth: 'saree', color: 0xd4a846, name: 'Silk saree', spot: 'wallR', try: 'Try it on', mrp: 6000,
    lesson: 'Set a monthly "wants" budget (30% in the 50/30/20 rule) and buy within it.' },
];
export const showpieceById = Object.fromEntries(SHOWPIECES.map((s) => [s.id, s]));

// ---------------------------------------------------------------- models (base at y = 0, front facing +z)
export function buildShowpiece(id) {
  const g = new THREE.Group(), add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); g.add(m); return m; };
  const black = M.std(0x111316, 0.3, 0.3), silver = M.std(0xc9ced6, 0.25, 0.8);
  switch (id) {
    case 'volt-phone': // three phones on clear stands
      for (const [x, col] of [[-0.32, 0x1c2230], [0, 0xd9dde3], [0.32, 0x2a4a6e]]) {
        add(box(0.16, 0.02, 0.12, M.std(0xffffff, 0.1, 0, { transparent: true, opacity: 0.5 })), x, 0.01, 0);
        const ph = new THREE.Group(); ph.position.set(x, 0.17, 0); ph.rotation.x = -0.18; g.add(ph);
        ph.add(box(0.15, 0.31, 0.014, M.std(col, 0.3, 0.5)));
        const s = box(0.137, 0.29, 0.002, screenMat(0.137 / 0.29)); s.position.z = 0.008; ph.add(s);
      }
      break;
    case 'volt-laptop': // open laptop with a keyboard and the ORIGIN screen
      for (const x of [-0.28, 0.28]) {
        const lp = new THREE.Group(); lp.position.x = x; lp.rotation.y = x < 0 ? 0.25 : -0.25; g.add(lp);
        const base = box(0.4, 0.018, 0.27, silver); base.position.y = 0.009; lp.add(base);
        const keys = box(0.34, 0.002, 0.11, black); keys.position.set(0, 0.019, -0.02); lp.add(keys);
        const pad = box(0.11, 0.002, 0.06, M.std(0xaab0b8, 0.3, 0.6)); pad.position.set(0, 0.019, 0.085); lp.add(pad);
        const lid = new THREE.Group(); lid.position.set(0, 0.018, -0.135); lid.rotation.x = -0.32; lp.add(lid);
        const back = box(0.4, 0.26, 0.012, silver); back.position.set(0, 0.13, -0.006); lid.add(back);
        const bez = box(0.385, 0.245, 0.002, black); bez.position.set(0, 0.13, 0.001); lid.add(bez);
        const scr = box(0.36, 0.215, 0.002, screenMat(0.36 / 0.215)); scr.position.set(0, 0.133, 0.003); lid.add(scr);
      }
      break;
    case 'volt-tv': // 55-inch TV on a low cabinet
      add(box(1.9, 0.45, 0.45, M.std(0x2a2d33, 0.5)), 0, 0.225, 0);
      add(box(0.5, 0.03, 0.22, black), 0, 0.465, 0);
      add(box(0.06, 0.12, 0.04, black), 0, 0.54, 0);
      add(box(1.62, 0.94, 0.05, black), 0, 1.06, 0);
      add(box(1.56, 0.88, 0.004, screenMat(1.56 / 0.88)), 0, 1.06, 0.027);
      break;
    case 'volt-watch': { // smartwatch on a display cone
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.3, 24), M.std(0xf4f1ea, 0.3)), 0, 0.15, 0);
      const w = new THREE.Group(); w.position.set(0, 0.36, 0); g.add(w);
      w.add(new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 10, 32), M.std(0x1c2230, 0.6)));
      const face = box(0.08, 0.095, 0.022, black); face.position.z = 0.09; w.add(face);
      const s = box(0.068, 0.082, 0.002, screenMat(0.068 / 0.082)); s.position.z = 0.102; w.add(s);
      break;
    }
    case 'gold-chain': { // chain on a velvet bust
      const vel = M.std(0x2a0d18, 0.8);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.04, 24), vel), 0, 0.02, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 12), M.std(0xc9ced6, 0.3, 0.8)), 0, 0.12, 0);
      const chest = add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 28, 18, 0, Math.PI * 2, 0, Math.PI / 1.6), vel), 0, 0.2, 0); chest.scale.set(1.15, 1, 0.55);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.12, 20), vel), 0, 0.38, 0);
      const ch = add(new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.007, 8, 40), gold()), 0, 0.31, 0.035); ch.rotation.x = -1.1;
      add(new THREE.Mesh(new THREE.OctahedronGeometry(0.02), gold()), 0, 0.265, 0.1);
      break;
    }
    case 'gold-bangles': // stacked bangles on a velvet stand
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 16), M.lam(0x3a1020)), 0, 0.17, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 24), M.lam(0x3a1020)), 0, 0.01, 0);
      for (let i = 0; i < 4; i++) { const b = add(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.009, 8, 32), gold()), 0, 0.12 + i * 0.045, 0); b.rotation.x = Math.PI / 2; }
      break;
    case 'gold-ring': { // ring in an open box
      add(box(0.14, 0.07, 0.14, M.lam(0x5b1a26)), 0, 0.035, 0);
      const lid = add(box(0.14, 0.012, 0.14, M.lam(0x5b1a26)), 0, 0.12, -0.075); lid.rotation.x = -1.2;
      add(box(0.12, 0.012, 0.12, M.lam(0xf2efe8)), 0, 0.075, 0);
      add(new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 8, 28), gold()), 0, 0.105, 0);
      add(new THREE.Mesh(new THREE.OctahedronGeometry(0.012), M.std(0xffffff, 0.05, 0.2)), 0, 0.137, 0);
      break;
    }
    case 'gold-earrings': // earrings on a T-stand
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 8), M.std(0xd8dde3, 0.3, 0.8)), 0, 0.15, 0);
      add(box(0.24, 0.012, 0.012, M.std(0xd8dde3, 0.3, 0.8)), 0, 0.3, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.012, 20), M.lam(0x3a1020)), 0, 0.006, 0);
      for (const x of [-0.09, 0.09]) { add(new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 8, 24), gold()), x, 0.26, 0); add(new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), gold()), x, 0.222, 0); }
      break;
    default: { // fashion: a mannequin wearing the piece, on a round plinth
      const it = showpieceById[id]; if (!it) break;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 28), M.std(0xf4f1ea, 0.3)), 0, 0.06, 0);
      const ch = createCharacter({ skin: 0xe8e0d8, shirt: it.color, outer: it.color, pants: it.cloth === 'saree' ? it.color : 0x2a2f38, hair: 0xe8e0d8, hairStyle: 'short', top: it.cloth, accessory: 'none' }, { blobShadow: false });
      ch.root.position.y = 0.12; g.add(ch.root);
    }
  }
  return g;
}

/** Price shown on the card (and charged on Buy). fin: the Finance object. */
export function showpiecePrice(it, fin) {
  if (it.kind === 'gadget') { try { return fin.gadgetQuote(it.gadget).full; } catch { return 0; } }
  if (it.kind === 'watch') return it.price;
  if (it.kind === 'gold') { try { return fin.jewelleryQuote(it.grams).total; } catch { return 0; } }
  if (it.kind === 'cloth') return clothById[it.cloth]?.price || 0;
  return 0;
}
