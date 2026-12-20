import * as THREE from 'three';
import { CITY } from '../config.js';
import { BUILDINGS } from '../data/buildings.js';
import signBank from '../assets/brand/sign-bank.webp';
import signExchange from '../assets/brand/sign-stock-exchange.webp';
import signCinema from '../assets/brand/sign-cinema.webp';
import signMall from '../assets/brand/sign-mall.webp';
import signCalc from '../assets/brand/sign-calc-centre.webp';
import { signTexture } from '../utils/textures.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createCharacter } from '../entities/Character.js';
import { dyn } from './StaticMerge.js';
import { LINEUP, statusLabel, COMING_SOON } from '../data/lineup.js';

// Round 10 city: the mall, cinema, restaurant, hospital, school and gym exteriors, Central Park,
// the elevated Origin Metro with running trains, traffic signals, billboards and street furniture.

const hex = (c) => '#' + new THREE.Color(c).getHexString();
const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const glow = (color, k = 0.35) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: k });
const signMat = (title, accent, sub, w, h) => new THREE.MeshBasicMaterial({ map: signTexture(title, accent, sub, w / h) });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Window-band facade (horizontal strips of glass between solid spandrels), tiled per floor. */
function bandTex(wall, glassCol, floors = 1) {
  const t = canvasTex(64, 64, (g) => {
    g.fillStyle = hex(wall); g.fillRect(0, 0, 64, 64);
    g.fillStyle = hex(glassCol); g.fillRect(0, 18, 64, 30);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 18, 64, 4);
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 0; x < 64; x += 16) g.fillRect(x, 18, 2, 30);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, floors); return t;
}
function brickTex() {
  const t = canvasTex(128, 128, (g) => {
    g.fillStyle = '#9c4a33'; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) for (let x = (y / 8) % 2 ? -8 : 0; x < 128; x += 16) { g.fillStyle = `hsl(12, ${45 + ((x * 7 + y) % 15)}%, ${33 + ((x + y * 3) % 9)}%)`; g.fillRect(x + 1, y + 1, 14, 6); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/** A poster image as a texture (loaded once, shared). */
const posterCache = new Map();
export function posterImg(url) {
  if (!posterCache.has(url)) { const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; posterCache.set(url, t); }
  return posterCache.get(url);
}

// ================================================================ building styles
// Each style builds in a local frame whose entrance faces +z (see `styled` in City.js): L.fw wide, L.fd deep.

export const EXTRA_STYLES = {
  cinema({ L, b, city }) {
    const { fw, fd } = L, H = b.h;
    const black = lam(0x1b1d24), red = glow(0xe5534b, 0.35), gold = glow(0xd4a846, 0.3);
    L.add(new THREE.Mesh(new THREE.BoxGeometry(fw, H, fd), black), 0, H / 2, 0);
    // ribbed red facade fins
    for (let i = -6; i <= 6; i++) L.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, H - 5, 0.6), red), i * (fw / 13), 5 + (H - 5) / 2, fd / 2 + 0.3);
    // vertical blade sign
    const blade = canvasTex(96, 512, (g) => {
      g.fillStyle = '#e5534b'; g.fillRect(0, 0, 96, 512); g.fillStyle = '#fff'; g.font = '900 64px system-ui'; g.textAlign = 'center';
      'CINEPLEX'.split('').forEach((ch, i) => g.fillText(ch, 48, 70 + i * 60));
    });
    L.add(new THREE.Mesh(new THREE.BoxGeometry(2, 12, 0.6), [red, red, red, red, new THREE.MeshBasicMaterial({ map: blade, toneMapped: false }), red]), fw / 2 - 2.5, H - 4, fd / 2 + 1.6);
    // marquee canopy with chasing bulbs
    L.add(new THREE.Mesh(new THREE.BoxGeometry(fw * 0.7, 1.6, 4), lam(0x2a1418)), 0, 5, fd / 2 + 2);
    L.add(new THREE.Mesh(new THREE.PlaneGeometry(fw * 0.66, 1.2), signMat(LINEUP.length ? 'THE LINEUP' : 'COMING SOON', 0x4aa3ff, LINEUP.length ? LINEUP.map((m) => m.short).join(' · ') : COMING_SOON.sub.toUpperCase(), fw * 0.66, 1.2)), 0, 5, fd / 2 + 4.02);
    const bm = [new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), new THREE.MeshBasicMaterial({ color: 0x4a3a1a })];
    // chasing marquee bulbs: three merged sets, so the chase costs three draw calls
    const sets = [[], [], []];
    let n = 0;
    for (let x = -fw * 0.35; x <= fw * 0.35; x += 0.7, n++) sets[n % 3].push(new THREE.SphereGeometry(0.09, 6, 4).translate(x, 4.1, fd / 2 + 4.05));
    const bulbs = sets.map((gs) => { const m = dyn(new THREE.Mesh(mergeGeometries(gs), bm[0])); gs.forEach((g) => g.dispose()); L.add(m, 0, 0, 0).castShadow = false; return m; });
    city.animated.push((dt, t) => { const k = Math.floor(t * 5); bulbs.forEach((s, i) => { s.material = bm[(i + k) % 3 === 0 ? 1 : 0]; }); });
    // lineup posters in lit light boxes either side of the doors, each with a NOW SHOWING / COMING SOON strip
    if (!LINEUP.length) for (const x of [-fw * 0.31, fw * 0.31]) {
      L.add(new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.3), signMat('COMING SOON', 0x4aa3ff, COMING_SOON.title.toUpperCase(), 4.4, 3.3)), x, 2.35, fd / 2 + 0.12);
      L.add(new THREE.Mesh(new THREE.BoxGeometry(4.7, 3.6, 0.12), gold), x, 2.35, fd / 2 + 0.01);
    }
    LINEUP.slice(0, 4).forEach((m, i) => {
      const x = [-fw * 0.38, -fw * 0.25, fw * 0.25, fw * 0.38][i];
      L.add(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.3), new THREE.MeshBasicMaterial({ map: posterImg(m.poster), toneMapped: false })), x, 2.35, fd / 2 + 0.12);
      L.add(new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.6, 0.12), gold), x, 2.35, fd / 2 + 0.01);
      L.add(new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.42), signMat(statusLabel(m), m.status === 'now' ? 0x2fbf71 : 0xf0c868, '', 2.5, 0.42)), x, 0.3, fd / 2 + 0.14);
    });
    L.add(new THREE.Mesh(new THREE.PlaneGeometry(fw * 0.5, 2.4), signMat('CINEPLEX ORIGIN', 0xe5534b, '4 SCREENS · DOLBY SOUND · RECLINERS', fw * 0.5, 2.4)), 0, H - 1.8, fd / 2 + 0.62);
  },

  school({ L, b, city }) {
    const { fw, fd } = L, H = b.h;
    const brick = brickTex(); brick.repeat.set(fw / 6, H / 6);
    const wall = new THREE.MeshLambertMaterial({ map: brick }), trim = lam(0xf2f2ee), roof = lam(0x5b4636);
    const winM = new THREE.MeshLambertMaterial({ color: 0x2e3e4c, emissive: 0xfff0c8, emissiveIntensity: 0 }); city.nightMats.push(winM);
    L.add(new THREE.Mesh(new THREE.BoxGeometry(fw, H, fd * 0.55), wall), 0, H / 2, -fd * 0.2);
    for (const s of [-1, 1]) L.add(new THREE.Mesh(new THREE.BoxGeometry(fw * 0.22, H, fd), wall), s * (fw / 2 - fw * 0.11), H / 2, 0); // two wings forming a courtyard
    for (const y of [3.9, 7.9]) L.add(new THREE.Mesh(new THREE.BoxGeometry(fw + 0.2, 0.25, fd * 0.55 + 0.2), trim), 0, y, -fd * 0.2);
    for (let f = 0; f < 3; f++) for (let i = -5; i <= 5; i++) {
      if (Math.abs(i) < 1) continue;
      L.add(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.8), winM), i * (fw / 12), 2 + f * 4, -fd * 0.2 + fd * 0.275 + 0.02);
    }
    L.add(new THREE.Mesh(new THREE.BoxGeometry(fw + 0.6, 0.6, fd * 0.55 + 0.6), roof), 0, H + 0.3, -fd * 0.2);
    // clock tower over the entrance
    L.add(new THREE.Mesh(new THREE.BoxGeometry(4.2, H + 8, 4.2), wall), 0, (H + 8) / 2, -fd * 0.2 + fd * 0.275);
    L.add(new THREE.Mesh(new THREE.ConeGeometry(3.4, 4, 4).rotateY(Math.PI / 4), roof), 0, H + 10, -fd * 0.2 + fd * 0.275);
    const clock = canvasTex(128, 128, () => {}), cg = clock.image.getContext('2d');
    L.add(new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ map: clock })), 0, H + 5, -fd * 0.2 + fd * 0.275 + 2.12);
    let lastMin = -1;
    city.animated.push(() => {
      const hr = city.clockHour ?? 10, min = Math.floor(hr * 60); if (min === lastMin) return; lastMin = min;
      cg.fillStyle = '#f7f3e8'; cg.beginPath(); cg.arc(64, 64, 62, 0, Math.PI * 2); cg.fill(); cg.strokeStyle = '#2b2f38'; cg.lineWidth = 5; cg.stroke();
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; cg.fillStyle = '#2b2f38'; cg.fillRect(64 + Math.sin(a) * 50 - 2, 64 - Math.cos(a) * 50 - 2, 4, 4); }
      const hand = (a, len, w) => { cg.lineWidth = w; cg.beginPath(); cg.moveTo(64, 64); cg.lineTo(64 + Math.sin(a) * len, 64 - Math.cos(a) * len); cg.stroke(); };
      hand(((hr % 12) / 12) * Math.PI * 2, 30, 6); hand(((min % 60) / 60) * Math.PI * 2, 46, 3);
      clock.needsUpdate = true;
    });
    // gate arch between the wings carrying the school's name
    for (const s of [-1, 1]) L.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.6, 0.6), trim), s * fw * 0.27, 2.8, fd / 2 - 0.3);
    L.add(new THREE.Mesh(new THREE.BoxGeometry(fw * 0.56, 1.6, 0.4), roof), 0, 5.4, fd / 2 - 0.3);
    L.add(new THREE.Mesh(new THREE.PlaneGeometry(fw * 0.5, 1.3), signMat('ORIGIN PUBLIC SCHOOL', 0xd4a846, 'AND COLLEGE · EVENING DIPLOMAS FOR ADULTS', fw * 0.5, 1.3)), 0, 5.4, fd / 2 - 0.08);
    // courtyard: flagpole and a basketball hoop
    L.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 10, 8), lam(0xdedede)), -fw * 0.2, 5, fd * 0.3);
    L.add(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), lam(0xf08a3c, { side: THREE.DoubleSide })), -fw * 0.2 + 0.95, 9.3, fd * 0.3);
    L.add(new THREE.Mesh(new THREE.PlaneGeometry(fw * 0.36, fd * 0.3).rotateX(-Math.PI / 2), lam(0x3d6fa8)), fw * 0.05, 0.14, fd * 0.24);
    L.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.2, 8), lam(0x333333)), fw * 0.22, 1.6, fd * 0.24);
    L.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 1.6), lam(0xffffff)), fw * 0.22 - 0.2, 3.2, fd * 0.24);
  },

  calc({ L, b, city }) {
    const { fw, fd } = L, H = b.h;
    const body = lam(0x20252d), gold = glow(0xf0c868, 0.5), white = lam(0xf2f2ee);
    L.add(new THREE.Mesh(new THREE.BoxGeometry(fw, H, fd), body), 0, H / 2, 0);
    L.add(new THREE.Mesh(new THREE.BoxGeometry(fw + 0.4, 0.5, fd + 0.4), gold), 0, H + 0.25, 0);
    // the facade is a giant calculator: an LCD band and a keypad of lit keys
    const keys = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '%', '₹', '='];
    keys.forEach((k, i) => {
      const col = i % 4, row = Math.floor(i / 4);
      const x = -fw / 2 + 3.4 + col * 2.4, y = H - 4.6 - row * 2.1;
      const tex = canvasTex(128, 112, (g) => { g.fillStyle = k === '=' ? '#f0c868' : '#2e3440'; g.fillRect(0, 0, 128, 112); g.fillStyle = k === '=' ? '#17130a' : '#ffffff'; g.font = '800 64px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, 64, 60); });
      L.add(new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.8), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })), x, y, fd / 2 + 0.05);
    });
    const lcd = canvasTex(512, 96, () => {}), lg = lcd.image.getContext('2d');
    const sums = ['₹5,000 × 12 × 10 yrs @ 12% = ₹11.6 L', '72 ÷ 8% = 9 years to double', 'EMI ₹20 L, 9%, 20 yrs = ₹17,995', '₹1 L today = ₹1.8 L in 10 yrs @ 6%'];
    let k = -1;
    const draw = (n) => { lg.fillStyle = '#9bbf8a'; lg.fillRect(0, 0, 512, 96); lg.fillStyle = '#1b2a14'; lg.font = '700 30px ui-monospace, Menlo, monospace'; lg.textAlign = 'right'; lg.textBaseline = 'middle'; let f = 30; while (lg.measureText(sums[n]).width > 490 && f > 16) { f -= 2; lg.font = `700 ${f}px ui-monospace, monospace`; } lg.fillText(sums[n], 500, 50); lcd.needsUpdate = true; };
    draw(0);
    L.add(new THREE.Mesh(new THREE.PlaneGeometry(9.8, 1.8), new THREE.MeshBasicMaterial({ map: lcd })), -fw / 2 + 7, H - 2, fd / 2 + 0.06);
    city.animated.push((dt, t) => { const n = Math.floor(t / 5) % sums.length; if (n !== k) { k = n; draw(n); } });
    // entrance canopy and name
    L.add(new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 2), white), 8.5, 5.4, fd / 2 + 1);
    L.add(new THREE.Mesh(new THREE.PlaneGeometry(10, 1.5), signMat('CALCULATOR CENTRE', 0xf0c868, 'EVERY MONEY CALCULATOR · FREE HELP', 10, 1.5)), 8.5, H - 2.5, fd / 2 + 0.06);
    const shop = new THREE.MeshStandardMaterial({ color: 0x1d2733, emissive: 0xffd9a0, emissiveIntensity: 0.1, roughness: 0.08, metalness: 0.5 });
    L.add(new THREE.Mesh(new THREE.PlaneGeometry(9.5, 4.6), shop), 8.6, 2.5, fd / 2 + 0.04);
    for (let x = 4.1; x <= 13.2; x += 2.3) L.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.6, 0.1), lam(0x111418)), x, 2.5, fd / 2 + 0.08);
    L.add(new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.12, 0.1), lam(0x111418)), 8.6, 4.8, fd / 2 + 0.08);
  },

  // ORIGIN Mall: a white and glass shopping centre with a lit atrium, shop banners and a rooftop name sign
  mall({ L, b, city }) {
    const { fw, fd } = L, H = b.h;
    const white = lam(0xf2f4f6), frameM = lam(0x2b3340), blue = glow(0x3d9cf5, 0.55);
    const bands = lam(0xffffff, { map: bandTex(0xf2f4f6, 0x5f86a8, 4) }); bands.map.repeat.set(6, 4);
    // body: glass bands on the sides, a solid white crown
    L.add(new THREE.Mesh(new THREE.BoxGeometry(fw, H - 2, fd), [bands, bands, white, white, bands, bands]), 0, (H - 2) / 2, 0);
    L.add(new THREE.Mesh(new THREE.BoxGeometry(fw + 0.6, 2, fd + 0.6), white), 0, H - 1, 0);
    L.add(new THREE.Mesh(new THREE.BoxGeometry(fw + 0.7, 0.25, fd + 0.7), blue), 0, H - 2.05, 0);
    // full-height glass atrium in the middle of the front, lit warm at night
    const atrium = new THREE.MeshStandardMaterial({ color: 0x9cc3e0, emissive: 0xffe2b0, emissiveIntensity: 0.08, roughness: 0.06, metalness: 0.35 });
    city.nightMats.push(atrium);
    const aw = Math.min(16, fw * 0.5), z0 = fd / 2;
    // glass above the entrance, and either side of the doors (the door itself is added by City.js at the centre)
    L.add(new THREE.Mesh(new THREE.BoxGeometry(aw, H - 7.4, 0.3), atrium), 0, 4.4 + (H - 7.4) / 2, z0 + 0.15);
    for (const sx of [-1, 1]) L.add(new THREE.Mesh(new THREE.BoxGeometry(aw / 2 - 2.4, 4.4, 0.3), atrium), sx * (aw / 4 + 1.2), 2.2, z0 + 0.15);
    for (let x = -aw / 2; x <= aw / 2 + 0.01; x += aw / 6) if (Math.abs(x) > 2) L.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, H - 3, 0.2), frameM), x, (H - 3) / 2, z0 + 0.4);
    for (let y = 4.4; y < H - 3; y += 3.2) L.add(new THREE.Mesh(new THREE.BoxGeometry(aw, 0.14, 0.2), frameM), 0, y, z0 + 0.4);
    // entrance canopy
    L.add(new THREE.Mesh(new THREE.BoxGeometry(aw * 0.6, 0.35, 3.6), white), 0, 4.0, z0 + 1.8);
    L.add(new THREE.Mesh(new THREE.BoxGeometry(aw * 0.6 + 0.1, 0.12, 3.7), blue), 0, 3.8, z0 + 1.8);
    // name banner above the entrance canopy, in the same style as the AccoFinTra Tower sign (the logo sign is on the roof)
    const nb = aw * 0.85;
    L.add(new THREE.Mesh(new THREE.BoxGeometry(nb + 0.3, 2.1, 0.25), frameM), 0, 5.6, z0 + 0.45);
    L.add(new THREE.Mesh(new THREE.PlaneGeometry(nb, 1.9), signMat('ORIGIN MALL', 0xd4a846, 'SHOWROOMS · CINEPLEX ON LEVEL 2 · OPEN 10 AM TO 10 PM', nb, 1.9)), 0, 5.6, z0 + 0.6);
    const side = (fw - aw) / 2; // (the six small shop banners on the facade were removed in R29)
    // street-level shop windows along the front
    const win = new THREE.MeshStandardMaterial({ color: 0x23384d, emissive: 0xffe6c0, emissiveIntensity: 0.12, roughness: 0.08, metalness: 0.4 });
    city.nightMats.push(win);
    for (const sx of [-1, 1]) L.add(new THREE.Mesh(new THREE.PlaneGeometry(side - 1.5, 3.2), win), sx * (aw / 2 + side / 2), 1.9, fd / 2 + 0.05);
    // planters by the entrance
    for (const sx of [-1, 1]) {
      L.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 1.2), lam(0x9aa3ad)), sx * (aw / 2 + 2), 0.35, fd / 2 + 1.4);
      L.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), lam(0x3f7d3a)), sx * (aw / 2 + 2), 1.2, fd / 2 + 1.4);
    }
  },
};
export const EXTRA_STYLE_NAMES = Object.keys(EXTRA_STYLES);

// ================================================================ Central Park
export function buildCentralPark(scene, collision, city, { grass, shadows, bx, bz, trees }) {
  const gm = new THREE.MeshLambertMaterial({ map: grass });
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(39, 39).rotateX(-Math.PI / 2), gm); lawn.position.set(bx, 0.09, bz); lawn.receiveShadow = shadows; scene.add(lawn);
  // jogging track ring, cross paths to the fountain
  const track = new THREE.Mesh(new THREE.RingGeometry(13, 15, 64).rotateX(-Math.PI / 2), lam(0xb0553e)); track.position.set(bx, 0.1, bz); scene.add(track);
  const lane = new THREE.Mesh(new THREE.RingGeometry(13.95, 14.05, 64).rotateX(-Math.PI / 2), lam(0xf2f2ee)); lane.position.set(bx, 0.105, bz); scene.add(lane);
  const pathM = lam(0xbdb6a6);
  for (const [w, d] of [[3, 39], [39, 3]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), pathM); p.position.set(bx, 0.1, bz); scene.add(p); }
  // fountain
  const stone = lam(0xd9d2c3);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.7, 40), stone); basin.position.set(bx, 0.35, bz); basin.castShadow = shadows; scene.add(basin);
  const water = dyn(new THREE.Mesh(new THREE.CircleGeometry(3.9, 40).rotateX(-Math.PI / 2), lam(0x3f8fb8, { emissive: 0x0b2a3a }))); water.position.set(bx, 0.66, bz); scene.add(water);
  const tier = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 0.6, 1.6, 24), stone); tier.position.set(bx, 1.4, bz); scene.add(tier);
  const jetM = new THREE.MeshLambertMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.55, emissive: 0x5a8aa8, emissiveIntensity: 0.3 });
  const jet = dyn(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.5, 3.2, 14, 1, true), jetM)); jet.position.set(bx, 3.6, bz); scene.add(jet);
  const jets = [];
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) { const j = dyn(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.12, 1.4, 8, 1, true), jetM)); j.position.set(bx + Math.cos(a) * 3, 1.3, bz + Math.sin(a) * 3); j.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); scene.add(j); jets.push(j); }
  city.animated.push((dt, t) => { jet.scale.y = 1 + Math.sin(t * 2) * 0.15; jets.forEach((j, i) => { j.scale.y = 0.8 + Math.sin(t * 3 + i) * 0.25; }); water.position.y = 0.66 + Math.sin(t * 1.5) * 0.008; });
  collision.addCircle(bx, bz, 4.5);
  // playground (north-west quadrant): swings and a slide
  const px = bx - 8, pz = bz - 8, metal = lam(0xe5534b), yellow = lam(0xf0c868);
  const sand = new THREE.Mesh(new THREE.CircleGeometry(4.2, 24).rotateX(-Math.PI / 2), lam(0xe3cf9e)); sand.position.set(px, 0.11, pz); scene.add(sand);
  for (const s of [-1.6, 1.6]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3, 6), metal); leg.position.set(px + s, 1.5, pz - 1.6); scene.add(leg); }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 6).rotateZ(Math.PI / 2), metal); top.position.set(px, 3, pz - 1.6); scene.add(top);
  const swings = [];
  for (const s of [-0.7, 0.7]) { const sw = dyn(new THREE.Group()); sw.position.set(px + s, 3, pz - 1.6); const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.25), yellow); seat.position.y = -2.3; sw.add(seat); for (const r of [-0.22, 0.22]) { const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.3, 4), lam(0x333333)); rope.position.set(r, -1.15, 0); sw.add(rope); } scene.add(sw); swings.push(sw); }
  city.animated.push((dt, t) => { swings.forEach((s, i) => { s.rotation.x = Math.sin(t * 1.6 + i * 1.3) * 0.35; }); });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 4).rotateX(0.55), yellow); slide.position.set(px + 1.5, 1.1, pz + 1.6); scene.add(slide);
  const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.9), metal); ladder.position.set(px + 1.5, 1.1, pz - 0.1); scene.add(ladder);
  collision.addBox(px, pz - 1.6, 3.6, 0.6, 3); collision.addBox(px + 1.5, pz + 0.8, 1, 3.4, 2.2);
  // open-air gym (south-east quadrant)
  const gx = bx + 8, gz = bz + 8;
  for (let i = 0; i < 3; i++) {
    const x = gx - 2.5 + i * 2.5;
    for (const s of [-0.7, 0.7]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), lam(0x2fbf71)); p.position.set(x + s, 1.1, gz); scene.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6).rotateZ(Math.PI / 2), lam(0xc9ccd1)); bar.position.set(x, 2.1 - i * 0.4, gz); scene.add(bar);
    collision.addBox(x, gz, 1.6, 0.3, 2.2);
  }
  // benches facing the fountain
  const wood = lam(0x8a6440), iron = lam(0x2b2f38);
  for (const [dx, dz, r] of [[0, -7.5, 0], [0, 7.5, Math.PI], [-7.5, 0, Math.PI / 2], [7.5, 0, -Math.PI / 2]]) for (const o of [-2.6, 2.6]) {
    const g = new THREE.Group(); g.position.set(bx + dx + (dz ? o : 0), 0, bz + dz + (dx ? o : 0)); g.rotation.y = r;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.5), wood); seat.position.set(0, 0.46, 0); g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.08), wood); back.position.set(0, 0.75, -0.24); g.add(back);
    for (const s of [-0.8, 0.8]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.45), iron); leg.position.set(s, 0.23, 0); g.add(leg); }
    scene.add(g); collision.addBox(g.position.x, g.position.z, r ? 0.6 : 1.8, r ? 1.8 : 0.6, 0.9);
  }
  // entrance arch on the south side (towards AccoFinTra Plaza)
  for (const s of [-2.2, 2.2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4, 0.5), stone); p.position.set(bx + s, 2, bz - 19.2); p.castShadow = shadows; scene.add(p); collision.addCircle(bx + s, bz - 19.2, 0.35); }
  const arch = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 0.9), signMat('CENTRAL PARK', 0x2fbf71, 'OPEN 5 AM TO 10 PM · FREE ENTRY', 5.4, 0.9)); arch.position.set(bx, 4.2, bz - 19.5); arch.rotation.y = Math.PI; scene.add(arch);
  const arch2 = arch.clone(); arch2.rotation.y = 0; arch2.position.z = bz - 18.9; scene.add(arch2);
  // trees around the track, never on paths
  for (let a = 0.2; a < Math.PI * 2; a += 0.42) {
    const r = 17.4, x = bx + Math.cos(a) * r, z = bz + Math.sin(a) * r;
    if (Math.abs(x - bx) < 2.6 || Math.abs(z - bz) < 2.6) continue;
    trees.push([x, z]);
  }
  for (const [dx, dz] of [[-8, 8], [8, -8], [-10, 4], [4, -10]]) trees.push([bx + dx, bz + dz]);
  city.noTrees = [...(city.noTrees || []), [bx, bz]];
}

const ADS = [
  ['START A SIP TODAY', 'Origin Funds · small amounts, every month', 0x2fbf71],
  ['NEVER SHARE YOUR OTP', 'Origin Cyber Cell · banks never ask for it', 0xe5534b],
  ['INSURE BEFORE YOU NEED IT', 'Term and health cover · AccoFinTra Tower', 0x9b7fd4],
  ['PAY YOUR CARD BILL IN FULL', 'Interest on unpaid balances can top 40% a year', 0xd4a846],
  ['EMERGENCY FUND FIRST', 'Six months of expenses, then invest', 0x5aa9e6],
  ['CINEPLEX ORIGIN', LINEUP.length ? LINEUP.map((m) => m.title).join(' · ') : COMING_SOON.sub, 0xe5534b],
];
export function buildStreetProps(scene, collision, city, { shadows }) {
  buildBrandSigns(scene);
  // roadside billboards in parks and on corners, facing the boulevards
  // in park blocks, on the edge facing the boulevard to the south (width along the road)
  const spots = (city.parkBlocks || []).filter(([bx, bz]) => true).slice(0, 6).map(([bx, bz]) => [bx, bz - 17.5, 0]);
  spots.forEach(([x, z, r], i) => {
    const [title, sub, c] = ADS[i % ADS.length];
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; scene.add(g);
    for (const s of [-2.5, 2.5]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 6, 8), lam(0x2b2f38)); p.position.set(s, 3, 0); p.castShadow = shadows; g.add(p); }
    const back = new THREE.Mesh(new THREE.BoxGeometry(8.4, 3.6, 0.3), lam(0x1c1f24)); back.position.set(0, 7.6, -0.1); back.castShadow = shadows; g.add(back);
    for (const s of [1, -1]) { const face = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.2), signMat(title, c, sub, 8, 3.2)); face.position.set(0, 7.6, s * 0.06); if (s < 0) face.rotation.y = Math.PI; g.add(face); }
    const wx = Math.cos(r), wz = -Math.sin(r);
    for (const s of [-2.5, 2.5]) collision.addCircle(x + wx * s, z + wz * s, 0.25);
    city.noTrees = [...(city.noTrees || []), [x, z], [x + wx * 3.5, z + wz * 3.5], [x - wx * 3.5, z - wz * 3.5]];
  });
  // litter bins and bollards beside every street lamp in the core
  const binPts = [], bollards = [];
  for (const bx of CITY.blocks) for (const bz of (CITY.blocksZ || CITY.blocks)) {
    if (Math.max(Math.abs(bx), Math.abs(bz)) > 100) continue;
    for (const [sx, sz] of [[-1, -1], [1, 1]]) binPts.push([bx + sx * 19 + sx * -1.2, bz + sz * 19]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const k of [1.4, 2.6]) bollards.push([bx + sx * 19.6, bz + sz * (19.6 - k * 0.1) - sz * k]);
  }
  const bin = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.24, 0.9, 10).translate(0, 0.45, 0), lam(0x2f6b3a), binPts.length);
  binPts.forEach(([x, z], i) => { bin.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.04, z)); collision.addCircle(x, z, 0.3); });
  bin.computeBoundingSphere(); bin.castShadow = shadows; scene.add(bin);
  const bol = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 0.8, 8).translate(0, 0.4, 0), lam(0x9aa0a6), bollards.length);
  bollards.forEach(([x, z], i) => bol.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.04, z)));
  bol.computeBoundingSphere(); scene.add(bol);
  // a few people relaxing in Central Park (decorative)
  [[-3, 46, 0], [4.5, 58, Math.PI], [-12, 52, 1.2]].forEach(([x, z, r], i) => {
    const ch = createCharacter([{ skin: 0xc08a64, shirt: 0x2fbf71, pants: 0x2a3340, hair: 0x15110d, hairStyle: 'short', top: 'tshirt' }, { skin: 0xa77450, shirt: 0xf08a3c, pants: 0x22262c, hair: 0x1a120c, hairStyle: 'bun', top: 'kurta' }, { skin: 0xd1a27c, shirt: 0x5aa9e6, pants: 0x1c2333, hair: 0x241811, hairStyle: 'bob', top: 'shirt' }][i], { blobShadow: true });
    ch.root.position.set(x, 0, z); ch.root.rotation.y = r; scene.add(ch.root); collision.addCircle(x, z, 0.4);
  });
}

// ================================================================ Origin building signs
// Each core building shows one big Origin sign (logo + name) centred on its front, like the AccoFinTra logo on the tower.
// depth: metres from the building centre along the door direction; y: centre height; u: offset along the facade.
const BRAND_SIGNS = {
  bank: { url: signBank, size: 5.2, y: 10, depth: (b) => b.w / 2 - 0.4 },                 // hangs from the entablature, in front of the colonnade
  'stock-exchange': { url: signExchange, size: 10, y: 16.5, depth: (b) => -1 + (b.d - 8) / 2 + 1.6 }, // on the tower shaft, in front of the fins
  mall: [
    { url: signMall, size: 6.4, y: 10.2, depth: (b) => b.w / 2 + 0.75 }, // on the glass atrium, just above the ORIGIN MALL banner (moved down from the roof in R29)
  ],
  'calc-centre': { url: signCalc, size: 5.2, y: 8.3, depth: (b) => b.d / 2 + 0.1, u: 0.2 }, // above the door, between keypad and name sign
};

function buildBrandSigns(scene) {
  const loader = new THREE.TextureLoader();
  const N = { '+z': [0, 1], '-z': [0, -1], '+x': [1, 0], '-x': [-1, 0] };
  const frameMat = lam(0x1a1f27);
  for (const b of BUILDINGS) {
    for (const sp of [BRAND_SIGNS[b.id]].flat()) { if (!sp) continue;
    const tex = loader.load(sp.url); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const [nx, nz] = N[b.door] || [0, 1];
    const d = sp.depth(b), u = sp.u || 0;
    const g = new THREE.Group();
    g.position.set(b.x + nx * d - nz * u, sp.y, b.z + nz * d + nx * u); g.rotation.y = Math.atan2(nx, nz);
    // the frame sits well behind the face (not 2 cm), and the face wins the depth test, so far-away views never stripe or flicker
    const frame = new THREE.Mesh(new THREE.BoxGeometry(sp.size + 0.3, sp.size + 0.3, 0.2), frameMat); frame.position.z = -0.35; g.add(frame);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(sp.size, sp.size), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    g.add(face);
    scene.add(g);
    }
  }
}
