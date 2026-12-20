import * as THREE from 'three';
import { CollisionWorld } from './Collision.js';
import { LINEUP, statusLabel } from '../data/lineup.js';
import { posterImg } from './CityExtras.js';
import { createCharacter, animateCharacter, seatPose } from '../entities/Character.js';
import { mergeStatic, dyn, bakeCharacter } from './StaticMerge.js';
import { signTexture, labelTexture } from '../utils/textures.js';
import { INTERIORS, COLLEAGUE_LOOKS, onDuty } from '../data/interiors.js';
import { npcById } from '../data/npcs.js';
import { buildingById } from '../data/buildings.js';
import { RATES, FD_SLABS } from '../sim/Finance.js';
import logoUrl from '../assets/accofintra-logo.webp';
import { SHOWPIECES, buildShowpiece, originScreen } from './Showpieces.js';
import mallLogoUrl from '../assets/brand/sign-mall.webp';

// Walk-in interiors. Each one is its own small scene with its own colliders, entered through a building door.
// Rooms are drawn with inward-facing walls and a ceiling that faces down, so the third-person camera can
// pass outside a wall without hiding the room.

const hex = (c) => '#' + new THREE.Color(c).getHexString();

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texOf(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

const THEMES = {
  tower: { floor: 0xe9e4da, floorRough: 0.18, wall: 0x2b2f36, wainscot: 0x8a6440, ceiling: 0xf4f1ea, desk: 0xf2efe8, deskTrim: 0xd4a846, light: 0xfff4de, bg: 0x1a1c20 },
  bank: { floor: 0xdcd3c2, floorRough: 0.22, wall: 0xf0e8d8, wainscot: 0x5b3a22, ceiling: 0xfaf6ee, desk: 0x5b3a22, deskTrim: 0x2fbf71, light: 0xfff1d6, bg: 0x2a241c },
  exchange: { floor: 0x1d222b, floorRough: 0.3, wall: 0x141a24, wainscot: 0x0b0e13, ceiling: 0x1a1f28, desk: 0x2a313d, deskTrim: 0xd4a846, light: 0xdfe9ff, bg: 0x07090c },
  calc: { floor: 0xeceae4, floorRough: 0.2, wall: 0x20252d, wainscot: 0xd4a846, ceiling: 0xf7f5ef, desk: 0xffffff, deskTrim: 0xf0c868, light: 0xfff6e6, bg: 0x14171c },
  mall: { floor: 0xcfc7ba, floorRough: 0.16, wall: 0xd9dde3, wainscot: 0x8f99a6, ceiling: 0xeceff2, desk: 0xffffff, deskTrim: 0x5aa9e6, light: 0xfff6e6, bg: 0x1d2026 },
  cinema: { floor: 0x2a1c22, floorRough: 0.6, wall: 0x1a1418, wainscot: 0x3a1e26, ceiling: 0x120e10, desk: 0x2b1f24, deskTrim: 0xe5534b, light: 0xffd9b0, bg: 0x070506 },
  home: { floor: 0xb8875a, floorRough: 0.45, wall: 0xf3ede2, wainscot: 0xe0d5c2, ceiling: 0xfbf8f2, desk: 0x8a6440, deskTrim: 0xb5563c, light: 0xffe9c8, bg: 0x241c14 },
};

export class Interior {
  constructor(key, { environment = null, market = null, lowDetail = false } = {}) {
    this.key = key; this.lowDetail = lowDetail;
    this.def = INTERIORS[key];
    this.building = buildingById[this.def.building];
    this.theme = THEMES[this.def.theme];
    this.market = market;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.bg);
    this.scene.environment = environment; this.scene.environmentIntensity = 0.5;
    this.collision = new CollisionWorld(Infinity);
    this.spots = [];
    this.counters = [];
    this.animated = [];
    this.tokenNo = 10 + Math.floor(Math.random() * 20);
    this.calls = [];
    this._lastDuty = null;
    const { w, d } = this.def;
    this.spawn = { x: 0, z: d / 2 - 4.6, yaw: Math.PI };
    this._lights();
    this._shell();
    if (key === 'home') this._home(); else this._counters();
    if (key === 'tower') this._towerDecor();
    if (key === 'bank') this._bankDecor();
    if (key === 'exchange') this._exchangeDecor();
    if (key === 'calc') this._calcDecor();
    if (key === 'cinema') this._cinemaDecor();
    if (key === 'mall') this._mallDecor();
    if (key === 'mall') this._walkers([
      [[-5, -6], [5, -6], [6, 3], [0, 8], [-6, 3]],
      [[-14, -6.5], [-14, -10.5], [-11, -12], [-14, -10.5], [-14, -6.5], [-3, 7]],
      [[0, -6], [0, -10], [3.5, -10.5], [0, -10], [0, -6], [8, 6], [12, 12], [8, 6]],
      [[14, -6.5], [14, -10.5], [11, -11.5], [14, -10.5], [14, -6.5], [16, 4]],
      [[3, 14], [-13, 13], [-12, 6], [3, 10]],
      [[6, 3], [-6, 3], [-5, -6], [5, -6]],
    ]);
    if (key === 'cinema') this._walkers([
      [[0, -8], [-2, -11], [2, -11], [0, -8], [4, 0], [-4, 2]],
      [[-15, -9], [-16, -12], [-10, -6], [-2, 4], [10, 4], [15, -9], [15.5, -12], [10, -6]],
      [[-9, 3], [-9, -6], [9, -6], [9, 3]],
      [[-11, 2], [-11, 5], [2, 8], [8, 2]],
    ]);
    if (key !== 'cinema') this.spots.push({ kind: 'exit', x: 0, z: d / 2 - 1.2, label: `Leave ${this.building.name}`, sub: 'Back to the city' });
    // Performance: bake everything that never moves into a few meshes per material (Tower went from ~500 meshes and
    // ~200 draw calls to far fewer). Staff (animated, swapped at shift change), their name plates, chasing bulbs and
    // glass that needs its own draw order stay as they are.
    for (const c of this.counters) {
      for (const ch of [c.staff.agent, c.staff.colleague]) if (ch) { dyn(ch.root); if (lowDetail) bakeCharacter(ch.root); } // Low: one draw call per person
      dyn(c.plate);
    }
    for (const b of this._bulbs || []) dyn(b);
    this.scene.traverse((o) => { if (o.isMesh && o.renderOrder) dyn(o); });
    this.mergeStats = mergeStatic(this.scene, this.scene.children.slice());
    this.update(0, 10, 0);
  }

  _lights() {
    const t = this.theme;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5a48, this.key === 'exchange' ? 1.0 : 0.95));
    const key = new THREE.DirectionalLight(t.light, 0.8); key.position.set(6, 12, 8); this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.35); fill.position.set(-8, 6, -6); this.scene.add(fill);
  }

  _add(mesh, x = 0, y = 0, z = 0) { mesh.position.set(x, y, z); this.scene.add(mesh); return mesh; }

  _shell() {
    const { w, d, h } = this.def, t = this.theme;
    const floorMat = new THREE.MeshStandardMaterial({ color: t.floor, roughness: t.floorRough, metalness: 0.05, map: this.key === 'bank' ? checkerTex() : this.key === 'home' ? plankTex() : null });
    if (floorMat.map) floorMat.map.repeat.set(w / 2, d / 2);
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), floorMat));
    // walls as one inward-facing box (back faces culled from outside), plus a wainscot band
    const wallMat = new THREE.MeshLambertMaterial({ color: t.wall, side: THREE.BackSide });
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [wallMat, wallMat, new THREE.MeshLambertMaterial({ color: t.ceiling, side: THREE.BackSide }), new THREE.MeshBasicMaterial({ visible: false }), wallMat, wallMat]);
    this._add(shell, 0, h / 2, 0);
    const wain = new THREE.MeshLambertMaterial({ color: t.wainscot, side: THREE.BackSide });
    this._add(new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 1.1, d - 0.02), [wain, wain, new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshBasicMaterial({ visible: false }), wain, wain]), 0, 0.55, 0);
    // ceiling light panels
    const lp = new THREE.MeshBasicMaterial({ color: 0xfffaf0 });
    for (let x = -w / 2 + 4; x <= w / 2 - 4; x += 6) for (let z = -d / 2 + 4; z <= d / 2 - 4; z += 6) {
      if (this.key === 'home') continue;
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.9).rotateX(Math.PI / 2), lp), x, h - 0.02, z);
    }
    // walls for the camera and the player
    for (const [x, z, bw, bd] of [[0, -d / 2 - 0.5, w + 2, 1], [0, d / 2 + 0.5, w + 2, 1], [-w / 2 - 0.5, 0, 1, d + 2], [w / 2 + 0.5, 0, 1, d + 2]]) this.collision.addBox(x, z, bw, bd, h);
    // entrance doors (glass) on the south wall. Level 2 of the mall (the Cineplex floor) has no street door: its way out is the escalator.
    if (this.key === 'cinema') return;
    const doorM = new THREE.MeshLambertMaterial({ color: 0x9fc2d4, transparent: true, opacity: 0.5, emissive: 0x6f9fbf, emissiveIntensity: 0.4 });
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.8).rotateY(Math.PI), doorM), 0, 1.4, d / 2 - 0.02);
    const mat = new THREE.MeshBasicMaterial({ map: signTexture('EXIT', 0x2fbf71, 'BACK TO THE CITY') });
    // keep the whole sign below the ceiling (the home is only 3.2 m tall) and above the glass door
    const sh = h < 4 ? 0.36 : 0.45, sy = Math.min(3.2, h - sh / 2 - 0.08);
    // two single-sided faces back to back, so the text reads correctly from inside (and is not mirrored from behind)
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(sh * 4, sh), mat), 0, sy, d / 2 - 0.05).rotation.y = Math.PI;
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(sh * 4, sh), mat), 0, sy, d / 2 - 0.03);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2fbf71, transparent: true, opacity: 0.7 }));
    this._add(ring, 0, 0.02, d / 2 - 1.2);
  }

  // ---------------------------------------------------------------- counters with staff
  _counters() {
    const { w, d } = this.def, t = this.theme;
    const list = this.def.counters.filter((c) => !c.cabin), cabins = this.def.counters.filter((c) => c.cabin);
    const slots = [];
    if (this.key === 'tower') {
      const north = list.slice(0, 6), east = list.slice(6, 11), west = list.slice(11);
      north.forEach((c, i) => slots.push({ c, x: -w / 2 + 6 + i * ((w - 12) / 5), z: -d / 2 + 1.7, yaw: 0 }));
      east.forEach((c, i) => slots.push({ c, x: w / 2 - 1.7, z: -d / 2 + 7 + i * ((d - 15) / 4), yaw: -Math.PI / 2 }));
      west.forEach((c, i) => slots.push({ c, x: -w / 2 + 1.7, z: -d / 2 + 7 + i * ((d - 15) / 4), yaw: Math.PI / 2 }));
    } else if (this.key === 'bank') {
      list.forEach((c, i) => slots.push({ c, x: -w / 2 + 5 + i * ((w - 10) / (list.length - 1)), z: -d / 2 + 1.7, yaw: 0 }));
    } else if (this.key === 'exchange') {
      list.filter((c) => !c.floor).forEach((c, i) => slots.push({ c, x: -w / 2 + 1.7, z: -d / 2 + 8 + i * 7, yaw: Math.PI / 2 }));
      // the floor help desk faces the entrance, in front of the terminal rows
      list.filter((c) => c.floor).forEach((c) => slots.push({ c, x: -7, z: 8.6, yaw: 0 }));
    } else if (this.key === 'mall') {
      // three walk-in showrooms on the back wall (billing counter inside each), kiosks on the side walls, the ATM by the entrance
      list.slice(0, 3).forEach((c, i) => slots.push({ c, x: -14 + i * 14, z: -d / 2 + 1.7, yaw: 0 }));
      // the Wishlist Wall on the east wall, the ATM by the entrance
      const rest = list.slice(3), atm = rest.find((c) => c.id === 'mall-atm');
      rest.filter((c) => c !== atm).forEach((c, i) => slots.push({ c, x: w / 2 - 1.7, z: 1 + i * 9, yaw: -Math.PI / 2 }));
      if (atm) slots.push({ c: atm, x: 12, z: d / 2 - 1.7, yaw: Math.PI });
    } else if (this.key === 'cinema') {
      // Level 2: the box office in the middle of the back wall
      list.forEach((c, i) => slots.push({ c, x: i * 18, z: -d / 2 + 1.7, yaw: 0 }));
    } else if (this.key === 'calc') {
      // four on the back wall, two on each side wall
      list.slice(0, 4).forEach((c, i) => slots.push({ c, x: -15 + i * 10, z: -d / 2 + 1.7, yaw: 0 }));
      list.slice(4, 6).forEach((c, i) => slots.push({ c, x: w / 2 - 1.7, z: -3 + i * 8, yaw: -Math.PI / 2 }));
      list.slice(6, 8).forEach((c, i) => slots.push({ c, x: -w / 2 + 1.7, z: -3 + i * 8, yaw: Math.PI / 2 }));
    }
    // private cabins: tower on the south wall either side of the entrance, bank on the side walls
    if (this.key === 'tower') cabins.forEach((c, i) => slots.push({ c, x: (i ? 1 : -1) * (w / 2 - 6), z: d / 2 - 1.7, yaw: Math.PI }));
    if (this.key === 'bank') cabins.forEach((c, i) => slots.push({ c, x: (i ? 1 : -1) * (w / 2 - 1.7), z: i ? -3 : 0, yaw: i ? -Math.PI / 2 : Math.PI / 2 }));
    const deskM = new THREE.MeshStandardMaterial({ color: t.desk, roughness: 0.35, metalness: 0.05 });
    const glassM = new THREE.MeshLambertMaterial({ color: 0xcfe3ee, transparent: true, opacity: 0.25, depthWrite: false });
    slots.forEach(({ c, x, z, yaw }, i) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; this.scene.add(g);
      const accent = new THREE.MeshLambertMaterial({ color: c.accent, emissive: c.accent, emissiveIntensity: 0.25 });
      const agentDef = c.agent ? npcById[c.agent] : null;
      if (c.cabin) this._cabinRoom(g, c, agentDef, x, z, yaw);
      else {
      const desk = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.05, 0.9), deskM); desk.position.set(0, 0.525, 0.4); g.add(desk);
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 1.0), new THREE.MeshStandardMaterial({ color: 0xf6f3ee, roughness: 0.15 })); top.position.set(0, 1.08, 0.4); g.add(top);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.12, 0.12, 0.02), accent); stripe.position.set(0, 0.85, 0.86); g.add(stripe);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.7, 0.03), glassM); pane.position.set(0, 1.45, 0.75); pane.renderOrder = 2; g.add(pane);
      const mon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 0.04), new THREE.MeshBasicMaterial({ color: 0x1b2a3a })); mon.position.set(0.8, 1.32, 0.25); mon.rotation.y = Math.PI; g.add(mon);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.75), new THREE.MeshBasicMaterial({ map: signTexture(`${i + 1}  ${c.name.toUpperCase()}`, c.accent, c.agent ? 'COUNTER' : c.helper?.role ? c.helper.role.toUpperCase() : this.key === 'mall' || this.key === 'cinema' ? 'OPEN NOW' : 'COUNTER · DESK TEAM', (3.0) / (0.75)) }));
      sign.position.set(0, 3.05, -0.15); g.add(sign);
      if (this.key === 'tower' || this.key === 'bank') this._counterKit(g, c, i);
      else { const chair = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5), new THREE.MeshLambertMaterial({ color: 0x2a2d33 })); chair.position.set(0, 0.45, -0.45); g.add(chair); }
      }
      // staff: the named agent in office hours, a desk colleague (or the calculator helper) otherwise
      const staff = {};
      if (agentDef) { staff.agent = createCharacter(agentDef.look, { blobShadow: false }); staff.agent.root.position.set(0, 0, -0.35); g.add(staff.agent.root); }
      staff.colleague = createCharacter(c.helper ? c.helper.look : COLLEAGUE_LOOKS[i % COLLEAGUE_LOOKS.length], { blobShadow: false }); staff.colleague.root.position.set(0, 0, -0.35); g.add(staff.colleague.root);
      const plateMat = new THREE.MeshBasicMaterial({ transparent: true });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.32), plateMat); plate.position.set(-0.7, 1.2, 0.93); plate.rotation.x = -0.25; g.add(plate);
      const plates = { agent: agentDef ? labelTexture(agentDef.name, agentDef.role, hex(c.accent)) : null, colleague: c.helper ? labelTexture(c.helper.name, c.helper.role || 'Calculator helper', hex(c.accent)) : labelTexture(c.cabin ? 'Assistant' : this.key === 'mall' || this.key === 'cinema' ? 'Store team' : 'Desk team', c.cabin ? 'Back at 9 am' : `Counter ${i + 1}`, hex(c.accent)) };
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      const fx = x + sin * 1.8, fz = z + cos * 1.8; // customer stands in front of the desk
      this.collision.addBox(x + sin * 0.4, z + cos * 0.4, Math.abs(cos) * 3.2 + Math.abs(sin) * 1.0, Math.abs(cos) * 1.0 + Math.abs(sin) * 3.2, 1.1);
      const mark = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.6 }));
      mark.position.set(fx, 0.02, fz); this.scene.add(mark);
      const counter = { def: c, number: i + 1, staff, plate, plateMat, plates, agentDef, x: fx, z: fz, face: yaw + Math.PI };
      this.counters.push(counter);
      this.spots.push({ kind: 'counter', counter, x: fx, z: fz, label: c.cabin && agentDef ? `${agentDef.name}'s cabin · ${agentDef.role}` : `Counter ${i + 1}: ${c.name}`, sub: '' });
    });
  }

  /** Real-looking service counter fittings (tower and bank): agent's monitor and keyboard, card reader, document slot,
   *  token display, an office chair; in the bank also a cash tray, note counter and passbook printer. Local frame: customer at +z. */
  _counterKit(g, c, i) {
    const add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };
    const black = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.35 }), grey = new THREE.MeshStandardMaterial({ color: 0x8c9096, roughness: 0.4, metalness: 0.4 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.8, roughness: 0.3 }), beige = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.4 });
    const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    // monitor stand, back and keyboard for the agent (the monitor itself is drawn with the desk)
    add(box(0.06, 0.2, 0.06, black), 0.8, 1.2, 0.29); add(box(0.2, 0.02, 0.14, black), 0.8, 1.115, 0.29);
    add(box(0.58, 0.38, 0.02, black), 0.8, 1.32, 0.28);
    add(box(0.44, 0.02, 0.15, black), 0.75, 1.12, 0.02); add(box(0.08, 0.02, 0.11, black), 1.12, 1.12, 0.02);
    // customer side: card reader with a little screen, a document slot under the glass, a pen on a chain
    const pos = add(box(0.1, 0.035, 0.17, black), -1.05, 1.13, 0.72); pos.rotation.x = -0.2;
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.05), new THREE.MeshBasicMaterial({ color: 0x2fbf71 })), -1.05, 1.155, 0.68).rotation.x = -Math.PI / 2 - 0.2;
    add(box(0.7, 0.02, 0.24, grey), 0, 1.115, 0.75); // document slot tray under the glass
    add(box(0.015, 0.015, 0.16, metal), -0.55, 1.12, 0.82);
    // token display above the counter: counter number and the token now serving
    const tc = canvas(256, 96), tg = tc.getContext('2d');
    tg.fillStyle = '#0a0c0f'; tg.fillRect(0, 0, 256, 96); tg.fillStyle = '#ff5a3c'; tg.font = '800 44px ui-monospace, Menlo, monospace';
    tg.fillText(String(i + 1).padStart(2, '0'), 16, 62); tg.fillStyle = '#ffd166'; tg.font = '700 22px ui-monospace, Menlo, monospace'; tg.fillText('COUNTER', 92, 40); tg.fillStyle = '#9fe0a8'; tg.fillText('NOW SERVING', 92, 72);
    add(box(0.86, 0.34, 0.06, black), 0, 2.32, 0.72);
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.3), new THREE.MeshBasicMaterial({ map: texOf(tc), toneMapped: false })), 0, 2.32, 0.755);
    add(box(0.03, 0.62, 0.03, metal), 0, 2.8, 0.72);
    // an office chair for the agent: five-star base, gas lift, seat, back and arms
    const ch = new THREE.Group(); ch.position.set(0, 0, -0.95); g.add(ch);
    const cm = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); ch.add(o); return o; };
    const fab = new THREE.MeshLambertMaterial({ color: 0x24282f });
    for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5; cm(new THREE.BoxGeometry(0.05, 0.04, 0.32), black, Math.sin(a) * 0.15, 0.05, Math.cos(a) * 0.15).rotation.y = a; }
    cm(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), metal, 0, 0.27, 0);
    cm(new THREE.BoxGeometry(0.52, 0.09, 0.5), fab, 0, 0.5, 0);
    cm(new THREE.BoxGeometry(0.48, 0.6, 0.07), fab, 0, 0.86, -0.25).rotation.x = -0.1;
    for (const sx of [-0.28, 0.28]) cm(new THREE.BoxGeometry(0.05, 0.05, 0.3), black, sx, 0.68, 0);
    if (this.key === 'bank') {
      add(box(0.5, 0.05, 0.3, grey), -0.1, 1.135, 0.55); // cash and cheque tray
      const nc = add(box(0.3, 0.2, 0.26, beige), -0.55, 1.21, 0.12); // note counting machine
      add(box(0.22, 0.02, 0.06, black), -0.55, 1.32, 0.18); add(new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.04), new THREE.MeshBasicMaterial({ color: 0x5aff8a })), -0.55, 1.25, 0.251);
      add(box(0.42, 0.18, 0.3, black), -1.15, 1.2, 0.12); add(box(0.3, 0.015, 0.06, grey), -1.15, 1.3, 0.25); // passbook printer
      nc.userData.kind = 'note-counter';
    }
  }

  /** Real-life fittings for the tower service hall and the bank branch: floor inlays, signs, notices, CCTV,
   *  waiting-area extras; in the bank a token machine, slip desk, cheque drop box, rates board, guard, fans and an ATM. */
  _hallFittings(kind) {
    const { w, d, h } = this.def;
    const black = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.35 }), metal = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.8, roughness: 0.3 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.4 }), gold = new THREE.MeshStandardMaterial({ color: 0xd4a846, metalness: 0.8, roughness: 0.3 });
    const B = (bw, bh, bd, m, x, y, z, ry = 0) => { const o = this._add(new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m), x, y, z); o.rotation.y = ry; return o; };
    const sign = (t, col, sub, sw, sh, x, y, z, ry = 0, two = false) => {
      const mat = new THREE.MeshBasicMaterial({ map: signTexture(t, col, sub, sw / sh) });
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), mat), x, y, z).rotation.y = ry;
      if (two) this._add(new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), mat), x - Math.sin(ry) * 0.02, y, z - Math.cos(ry) * 0.02).rotation.y = ry + Math.PI;
    };
    const notice = (title, lines, col, x, y, z, ry, nw = 1.6, nh = 1.2) => {
      const c = canvas(512, Math.round(512 * nh / nw)), g = c.getContext('2d');
      g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = col; g.fillRect(0, 0, c.width, 70);
      g.fillStyle = '#fff'; g.font = '800 30px system-ui, Arial'; g.fillText(title, 20, 46);
      g.fillStyle = '#20242b'; g.font = '500 21px system-ui, Arial'; lines.forEach((l, k) => g.fillText(l, 20, 110 + k * 34));
      B(nw + 0.1, nh + 0.1, 0.04, black, x, y, z, ry);
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(nw, nh), new THREE.MeshBasicMaterial({ map: texOf(c) })), x + Math.sin(ry) * 0.025, y, z + Math.cos(ry) * 0.025).rotation.y = ry;
    };
    // CCTV domes in the corners and a green fire exit sign over the entrance
    for (const [x, z] of [[-w / 2 + 1, -d / 2 + 1], [w / 2 - 1, -d / 2 + 1], [-w / 2 + 1, d / 2 - 1], [w / 2 - 1, d / 2 - 1]]) {
      this._add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 16), white), x, h - 0.03, z);
      this._add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.1, metalness: 0.3 })), x, h - 0.05, z);
    }
    if (kind === 'tower') {
      // marble-look floor with gold inlay lines
      const inlay = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.3, metalness: 0.5 });
      for (let x = -w / 2 + 6; x < w / 2; x += 8) this._add(new THREE.Mesh(new THREE.PlaneGeometry(0.06, d - 2).rotateX(-Math.PI / 2), inlay), x, 0.004, 0);
      for (let z = -d / 2 + 6; z < d / 2; z += 8) this._add(new THREE.Mesh(new THREE.PlaneGeometry(w - 2, 0.06).rotateX(-Math.PI / 2), inlay), 0, 0.005, z);
      this._add(new THREE.Mesh(new THREE.RingGeometry(3.4, 3.5, 48).rotateX(-Math.PI / 2), inlay), 0, 0.006, 1);
      // hanging direction boards (two-sided)
      sign('COUNTERS 1 TO 6', 0xd4a846, 'BACK WALL ↑', 4.2, 0.8, 0, h - 1.3, -6, 0, true);
      sign('COUNTERS 7 TO 11', 0xd4a846, 'RIGHT WALL →', 4.2, 0.8, 13, h - 1.3, 3, 0, true);
      sign('COUNTERS 12 TO 14', 0xd4a846, '← LEFT WALL', 4.2, 0.8, -13, h - 1.3, 3, 0, true);
      // waiting area extras: water dispenser and a leaflet rack
      B(0.36, 1.0, 0.36, white, -10.5, 0.5, 11.5); this._add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 16), new THREE.MeshStandardMaterial({ color: 0x7cc4f0, transparent: true, opacity: 0.6, roughness: 0.05 })), -10.5, 1.22, 11.5).renderOrder = 2;
      B(0.04, 0.06, 0.04, black, -10.42, 0.78, 11.69); this.collision.addCircle(-10.5, 11.5, 0.3);
      B(0.9, 1.4, 0.3, new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.4 }), 10.5, 0.7, 11.6);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) B(0.22, 0.3, 0.02, new THREE.MeshLambertMaterial({ color: [0xd4a846, 0x1800ad, 0x2fbf71][(r + k) % 3] }), 10.2 + k * 0.29, 0.45 + r * 0.42, 11.44, 0).rotation.x = -0.2;
      this.collision.addBox(10.5, 11.6, 0.9, 0.35, 1.4);
      // notices on the entrance wall, facing in
      notice('KNOW YOUR RIGHTS', ['Ask for a written receipt for every', 'transaction. Read before you sign.', 'No agent may ask for your OTP or PIN.', 'Grievances: AccoFinTra Help Desk,', 'then the regulator if unresolved.'], '#1800ad', -9, 2.4, d / 2 - 0.06, Math.PI);
      notice('SERVICE TIMINGS', ['Hall open 24 hours, every day.', 'Named agents: 9 am to 6 pm.', 'Desk team covers other hours.', 'Cabins: by appointment, 9 to 6.'], '#7a5a10', 9, 2.4, d / 2 - 0.06, Math.PI);
    }
    if (kind === 'bank') {
      // ceiling fans, turning
      const fans = [];
      for (const [x, z] of [[-9, 2], [0, 2], [9, 2], [-9, 8], [9, 8]]) {
        const f = new THREE.Group(); f.position.set(x, h - 0.45, z); this.scene.add(dyn(f));
        const m = (geo, mat, px, py, pz) => { const o = new THREE.Mesh(geo, mat); o.position.set(px, py, pz); f.add(o); return o; };
        m(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 6), metal, 0, 0.25, 0); m(new THREE.CylinderGeometry(0.14, 0.12, 0.12, 14), white, 0, 0, 0);
        for (let k = 0; k < 3; k++) { const bl = m(new THREE.BoxGeometry(0.16, 0.015, 0.75), new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.5 }), 0, -0.02, 0); bl.geometry.translate(0, 0, 0.45); bl.rotation.y = k * Math.PI * 2 / 3; }
        fans.push(f);
      }
      this.animated.push((dt) => { for (const f of fans) f.rotation.y += dt * 4.5; });
      // token machine by the entrance (press to take a token)
      const tx = 3.4, tz = d / 2 - 2.6;
      B(0.6, 1.35, 0.45, new THREE.MeshStandardMaterial({ color: 0x2fbf71, roughness: 0.4 }), tx, 0.675, tz, Math.PI);
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshBasicMaterial({ map: signTexture('TAKE A TOKEN', 0x2fbf71, 'PRESS HERE', 0.42 / 0.3) })), tx, 1.12, tz - 0.23).rotation.y = Math.PI;
      B(0.2, 0.03, 0.06, black, tx, 0.8, tz - 0.24, Math.PI);
      this.collision.addBox(tx, tz, 0.65, 0.5, 1.4);
      this.spots.push({ kind: 'action', action: 'token', x: tx, z: tz - 1.1, label: 'Token machine', sub: 'Take a token for the counters' });
      // slip and form desk with pens on chains, and a cheque drop box
      const sx = -11, sz = d / 2 - 4.5;
      B(2.4, 0.05, 0.8, new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.4 }), sx, 1.05, sz);
      B(0.12, 1.03, 0.12, black, sx, 0.515, sz); B(1.2, 0.04, 0.5, black, sx, 0.03, sz);
      for (let k = 0; k < 4; k++) { B(0.22, 0.005, 0.3, new THREE.MeshLambertMaterial({ color: [0xffffff, 0xdff2e6, 0xfdf2c8, 0xe4ecff][k] }), sx - 0.85 + k * 0.56, 1.078, sz + 0.05); B(0.012, 0.012, 0.14, black, sx - 0.7 + k * 0.56, 1.085, sz + 0.25); }
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.36), new THREE.MeshBasicMaterial({ map: signTexture('SLIPS AND FORMS', 0x5b3a22, 'DEPOSIT · WITHDRAWAL · KYC', 5) })), sx, 1.4, sz - 0.38);
      this.collision.addBox(sx, sz, 2.4, 0.8, 1.1);
      const cx = -15.5, cz = d / 2 - 1.2;
      B(0.6, 1.1, 0.45, new THREE.MeshStandardMaterial({ color: 0x8a1c1c, roughness: 0.4 }), cx, 0.55, cz, Math.PI); B(0.36, 0.03, 0.05, black, cx, 0.9, cz - 0.23, Math.PI);
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.24), new THREE.MeshBasicMaterial({ map: signTexture('CHEQUE DROP BOX', 0x8a1c1c, 'ORIGIN BANK', 0.5 / 0.24) })), cx, 0.65, cz - 0.231).rotation.y = Math.PI;
      this.collision.addBox(cx, cz, 0.6, 0.5, 1.1);
      // rates of interest board (from the game's own rate card) and notices, on the entrance wall facing in
      const rates = [['Savings account', RATES.savings], ...FD_SLABS.map((sl) => [`FD ${sl.minM === sl.maxM ? sl.minM : `${sl.minM}-${sl.maxM}`} months`, sl.rate])];
      notice('RATES OF INTEREST', [...rates.map(([n, r]) => `${n.padEnd(22, ' ')}${(r * 100).toFixed(2)}% a year`), 'RD: same as an FD of the same term.', 'Illustrative rates, fictional bank.'], '#1d6b45', -8.5, 2.5, d / 2 - 0.06, Math.PI, 1.9, 1.7);
      notice('GRIEVANCES AND KYC', ['Complaint? Ask the branch manager first.', 'Not resolved in 30 days: Banking', 'Ombudsman (fictional in ORIGIN).', 'KYC: PAN, Aadhaar, photo, address proof.', 'We never ask for your OTP or PIN.'], '#20242b', 9, 2.5, d / 2 - 0.06, Math.PI, 1.9, 1.5);
      // ATM lobby by the door, open 24 hours
      const ax = w / 2 - 2.6, az = d / 2 - 1.1;
      B(0.9, 1.75, 0.6, new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.35 }), ax, 0.875, az, Math.PI);
      B(0.95, 0.35, 0.64, new THREE.MeshStandardMaterial({ color: 0x2fbf71, roughness: 0.4 }), ax, 1.92, az, Math.PI);
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), new THREE.MeshBasicMaterial({ map: originScreen(0.42 / 0.32), toneMapped: false })), ax, 1.3, az - 0.31).rotation.y = Math.PI;
      B(0.4, 0.05, 0.2, black, ax, 1.02, az - 0.35, Math.PI); B(0.3, 0.03, 0.04, black, ax, 0.82, az - 0.31, Math.PI);
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28), new THREE.MeshBasicMaterial({ map: signTexture('ATM', 0x2fbf71, 'OPEN 24 HOURS', 0.9 / 0.28) })), ax, 1.92, az - 0.33).rotation.y = Math.PI;
      this.collision.addBox(ax, az, 0.95, 0.65, 2.1);
      this.spots.push({ kind: 'action', action: 'atm', x: ax, z: az - 1.3, label: 'Origin Bank ATM', sub: 'Open 24 hours' });
      // a security guard at the entrance
      const guard = createCharacter({ skin: 0x8f5d3c, shirt: 0x6b6a4a, pants: 0x2a2b22, hair: 0x0d0d0d, hairStyle: 'short', top: 'shirt', accs: ['cap'], cap: 0x2a2b22 }, { blobShadow: false });
      guard.root.position.set(-2.6, 0, d / 2 - 1.8); guard.root.rotation.y = Math.PI * 0.85; this.scene.add(guard.root); this.collision.addCircle(-2.6, d / 2 - 1.8, 0.4);
    }
  }

  /** A curved reception counter (front faces +z) centred at (x, z), with the receptionist behind it. */
  _receptionDesk(x, z) {
    const R = 2.6, half = [-Math.PI / 2, Math.PI];
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.25 });
    const stone = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.18, metalness: 0.2 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x9a7048, roughness: 0.45 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4a846, roughness: 0.3, metalness: 0.8 });
    const arc = (r, h, mat, y, side = THREE.FrontSide) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48, 1, true, ...half), mat.clone()); m.material.side = side; return this._add(m, x, y, z); };
    const ring = (r0, r1, mat, y) => this._add(new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48, 1, Math.PI, Math.PI).rotateX(-Math.PI / 2), mat), x, y, z);
    arc(R, 1.0, white, 0.5);                       // front panel
    arc(R - 0.55, 1.0, white, 0.5, THREE.BackSide); // inside panel (seen from the staff side)
    arc(R + 0.02, 0.12, stone, 0.06);               // kick plate
    arc(R + 0.025, 0.06, gold, 0.86);               // gold trim line
    ring(R - 0.6, R + 0.12, stone, 1.06);           // raised ledge for visitors
    ring(R - 1.15, R - 0.55, wood, 0.78);           // lower work surface for the receptionist
    for (const sx of [-1, 1]) this._add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.0, 0.04), white), x + sx * (R - 0.28), 0.5, z).rotation.y = Math.PI / 2;
    // name panel on the front, monitor, keyboard, phone and a small reception sign
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.42), new THREE.MeshBasicMaterial({ map: signTexture('ACCOFINTRA', 0xd4a846, 'RECEPTION · ASK HERE', 2.2 / 0.42) })), x, 0.47, z + R + 0.03);
    const mon = new THREE.Group(); mon.position.set(x + 0.75, 0.78, z + 1.6); mon.rotation.y = Math.PI - 0.35; this.scene.add(mon);
    const mk = (w, h, d, m, px, py, pz) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(px, py, pz); mon.add(b); return b; };
    const black = new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.3 });
    mk(0.06, 0.18, 0.06, black, 0, 0.09, 0); mk(0.2, 0.02, 0.14, black, 0, 0.01, 0);
    mk(0.56, 0.34, 0.03, black, 0, 0.36, 0);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.3), new THREE.MeshBasicMaterial({ map: originScreen(0.52 / 0.3), toneMapped: false })); scr.position.set(0, 0.36, 0.017); mon.add(scr);
    mk(0.42, 0.02, 0.14, black, 0, 0.01, 0.28);
    this._add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.16), black), x - 0.8, 0.81, z + 1.65);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.24), new THREE.MeshBasicMaterial({ map: signTexture('RECEPTION', 0x3d9cf5, 'WHO DOES WHAT?', 0.9 / 0.24) }));
    sign.position.set(x + 0.55, 1.2, z + R - 0.02); sign.rotation.x = -0.3; this.scene.add(sign);
    this._add(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 0.12), gold), x + 0.55, 1.08, z + R - 0.08);
    this.collision.addCircle(x, z, R);
    // receptionist by day, a night-desk colleague after 6 pm (the tower never closes)
    const day = createCharacter({ skin: 0xc68d63, shirt: 0xf2f2ee, outer: 0x1800ad, pants: 0x1a1d22, hair: 0x15100c, hairStyle: 'bun', top: 'suit', accessory: 'badge' }, { blobShadow: false });
    const night = createCharacter({ skin: 0xa8734f, shirt: 0xf2f2ee, outer: 0x1800ad, pants: 0x1a1d22, hair: 0x0d0d0d, hairStyle: 'short', top: 'suit', accessory: 'tie' }, { blobShadow: false });
    for (const ch of [day, night]) { ch.root.position.set(x, 0, z + 0.85); this.scene.add(ch.root); dyn(ch.root); if (this.lowDetail) bakeCharacter(ch.root); }
    const plateMat = new THREE.MeshBasicMaterial({ transparent: true });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.3), plateMat); plate.position.set(x - 0.65, 1.2, z + R - 0.02); plate.rotation.x = -0.3; this.scene.add(dyn(plate));
    this.receptionist = { day: { name: 'Riya', role: 'Receptionist' }, night: { name: 'Arjun', role: 'Night desk' }, chars: { day, night }, plateMat,
      plates: { day: labelTexture('Riya', 'Receptionist', '#d4a846'), night: labelTexture('Arjun', 'Night desk', '#d4a846') } };
  }

  /** Where to stand when arriving: 'escalator' puts you at the foot or head of the mall escalator. */
  spawnAt(where) { return where === 'escalator' && this.escalatorSpawn ? this.escalatorSpawn : this.spawn; }

  /** Coloured back wall, glowing header and display props behind a mall counter. */
  _shopfront(c, shelfM, chrome) {
    const def = c.def, acc = def.accent, fx = Math.sin(c.face), fz = Math.cos(c.face);
    const bx = c.x + fx * 3.25, bz = c.z + fz * 3.25; // behind the staff (the customer stands 1.8 m in front of the desk)
    const g = new THREE.Group(); g.position.set(bx, 0, bz); g.rotation.y = c.face + Math.PI; this.scene.add(g);
    const back = new THREE.Mesh(new THREE.BoxGeometry(7.6, 4.6, 0.12), new THREE.MeshLambertMaterial({ color: new THREE.Color(acc).lerp(new THREE.Color(0xffffff), 0.72) }));
    back.position.set(0, 2.3, -0.4); g.add(back);
    const head = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.6, 0.3), new THREE.MeshLambertMaterial({ color: acc, emissive: acc, emissiveIntensity: 0.45 }));
    head.position.set(0, 4.6, -0.3); g.add(head);
    for (const sx of [-3.85, 3.85]) { const pil = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.9, 0.3), chrome); pil.position.set(sx, 2.45, -0.3); g.add(pil); }
    this._shopProps(g, def.id, acc, shelfM, chrome);
  }

  /** Walk-in showrooms for Volt Electronics, Swarna Gold and Trendline Fashion: glass fronts, a billing counter inside, tappable showpieces. */
  _showrooms(glass, chrome) {
    const ROOMS = { 'mall-volt': { floor: 0xe9edf2, sub: 'TRY BEFORE YOU BUY' }, 'mall-gold': { floor: 0xd9c7a8, sub: 'HALLMARKED · ASK FOR THE BREAK-UP' }, 'mall-fashion': { floor: 0xf3e6ee, sub: 'TRIAL ROOMS · SALE MATHS' } };
    const z0 = -this.def.d / 2, zf = -8, depth = zf - z0, H = 5.4, roomW = 14;
    const white = new THREE.MeshLambertMaterial({ color: 0xf6f6f4 });
    // partitions between the rooms and a roof slab over all three
    for (const x of [-21, -7, 7, 21]) { this._add(new THREE.Mesh(new THREE.BoxGeometry(0.25, H, depth), white), x, H / 2, z0 + depth / 2); this.collision.addBox(x, z0 + depth / 2, 0.3, depth, H); }
    this._add(new THREE.Mesh(new THREE.BoxGeometry(42.4, 0.3, depth + 0.2), white), 0, H + 0.15, z0 + depth / 2);
    this._add(new THREE.Mesh(new THREE.BoxGeometry(42.4, 0.12, 0.12), chrome), 0, H + 0.3, zf + 0.05);
    const panel = new THREE.MeshBasicMaterial({ color: 0xfff6e6 });
    for (const c of this.counters) {
      const R = ROOMS[c.def.id]; if (!R) continue;
      const cx = c.x;
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(roomW - 0.3, depth).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: R.floor, roughness: 0.25 })), cx, 0.006, z0 + depth / 2);
      for (const lx of [-4, 0, 4]) this._add(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.7).rotateX(Math.PI / 2), panel), cx + lx, H - 0.01, z0 + depth / 2);
      // glass front with a doorway in the middle, chrome door posts and a lit fascia sign
      for (const sx of [-1, 1]) {
        const pane = this._add(new THREE.Mesh(new THREE.BoxGeometry(5.3, H - 1.1, 0.06), glass), cx + sx * 4.3, (H - 1.1) / 2, zf); pane.renderOrder = 2;
        this.collision.addBox(cx + sx * 4.3, zf, 5.4, 0.25, H);
        this._add(new THREE.Mesh(new THREE.BoxGeometry(0.12, H - 1.1, 0.14), chrome), cx + sx * 1.62, (H - 1.1) / 2, zf);
      }
      this._add(new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.3, 1.1, 0.16), new THREE.MeshLambertMaterial({ color: 0x1b1f26 })), cx, H - 0.55, zf);
      const fascia = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.9), new THREE.MeshBasicMaterial({ map: signTexture(c.def.name.toUpperCase(), c.def.accent, R.sub, 6.4 / 0.9), toneMapped: false }));
      this._add(fascia, cx, H - 0.55, zf + 0.1);
      // showpieces: two display tables in front, two wall displays by the billing counter
      const P = { tableL: [cx - 4, -11.6, -10.15], tableR: [cx + 4, -11.6, -10.15], wallL: [cx - 5.4, -15.4, -13.85], wallR: [cx + 5.4, -15.4, -13.85] };
      for (const it of SHOWPIECES.filter((p) => p.store === c.def.id)) {
        const [x, z, sz] = P[it.spot]; let top = 0;
        if (it.store === 'mall-volt' && it.id !== 'volt-tv') {
          const tall = it.id === 'volt-watch';
          this._add(new THREE.Mesh(new THREE.BoxGeometry(tall ? 0.55 : 1.5, tall ? 1.0 : 0.9, tall ? 0.55 : 0.8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })), x, tall ? 0.5 : 0.45, z);
          top = tall ? 1.0 : 0.9; this.collision.addBox(x, z, tall ? 0.6 : 1.55, tall ? 0.6 : 0.85, top);
        } else if (it.store === 'mall-gold') {
          const wide = it.spot.startsWith('table');
          this._add(new THREE.Mesh(new THREE.BoxGeometry(wide ? 1.4 : 0.6, wide ? 0.95 : 1.05, wide ? 0.7 : 0.6), new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.4 })), x, wide ? 0.475 : 0.525, z);
          top = wide ? 0.95 : 1.05;
          const cover = this._add(new THREE.Mesh(new THREE.BoxGeometry(wide ? 1.4 : 0.6, 0.55, wide ? 0.7 : 0.6), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, roughness: 0.04, depthWrite: false })), x, top + 0.275, z);
          cover.renderOrder = 3;
          this.collision.addBox(x, z, wide ? 1.45 : 0.65, wide ? 0.75 : 0.65, top + 0.55);
        } else this.collision.addCircle(x, z, it.id === 'volt-tv' ? 1.0 : 0.5);
        const model = buildShowpiece(it.id); model.position.set(x, top, z); this.scene.add(model);
        if (it.id === 'volt-tv') this.collision.addBox(x, z, 1.95, 0.5, 1.6);
        this.spots.push({ kind: 'item', item: it.id, store: c.def.id, x, z: sz, label: it.name, sub: `${c.def.name} · look closer, try it, see the money lesson` });
      }
    }
  }

  /** Escalator from the ground floor up to Level 2 (Cineplex Origin), along the west side. */
  _escalatorUp(x, chrome, glass) {
    const zB = 15, zT = 3, rise = this.def.h, run = zB - zT, L = Math.hypot(rise, run), ang = Math.atan2(rise, run);
    const g = new THREE.Group(); g.position.set(x, rise / 2, (zB + zT) / 2); g.rotation.x = ang; this.scene.add(g);
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.5, metalness: 0.4 });
    const add = (m, px, py, pz) => { m.position.set(px, py, pz); g.add(m); return m; };
    add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.5, L), dark), 0, -0.25, 0);
    for (let k = -L / 2 + 0.2; k < L / 2; k += 0.42) add(new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.03, 0.05), chrome), 0, 0.01, k);
    for (const sx of [-0.72, 0.72]) {
      add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, L), glass), sx, 0.5, 0).renderOrder = 2;
      add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, L), new THREE.MeshLambertMaterial({ color: 0x111316 })), sx, 1.0, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, L), new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 0.7, roughness: 0.3 })), sx, -0.2, 0);
    }
    // comb plate at the foot, a dark opening in the ceiling at the top, a big hanging sign
    this._add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 1.2), chrome), x, 0.02, zB + 0.6);
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x15171b })), x, rise - 0.015, zT + 1.2);
    const mat = new THREE.MeshBasicMaterial({ map: signTexture('LEVEL 2 ↑', 0xe5534b, 'CINEPLEX ORIGIN · 4 SCREENS', 3.4 / 0.85), toneMapped: false });
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), mat), x, 3.9, zB + 0.2);
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), mat), x, 3.9, zB + 0.18).rotation.y = Math.PI;
    this.collision.addBox(x, (zB + zT) / 2 - 0.5, 1.7, run + 1, rise);
    this.spots.push({ kind: 'floor', to: 'cinema', x, z: zB + 1.5, label: 'Escalator up to Level 2', sub: 'Cineplex Origin: four free Money Shorts' });
    this.escalatorSpawn = { x: x + 2.4, z: zB + 0.6, yaw: Math.PI };
  }

  /** Level 2: the head of the escalator back down to the shops (an opening in the floor with glass rails). */
  _escalatorDown(x, chrome, glass) {
    const zT = 6, zB = 14;
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(1.9, zB - zT).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0b0c0e })), x, 0.012, (zT + zB) / 2);
    for (let k = zT + 0.3; k < zT + 1.6; k += 0.42) this._add(new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.03, 0.05), chrome), x, 0.03, k);
    for (const sx of [-1.05, 1.05]) {
      this._add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, zB - zT + 0.4), glass), x + sx, 0.5, (zT + zB) / 2).renderOrder = 2;
      this._add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, zB - zT + 0.4), new THREE.MeshLambertMaterial({ color: 0x111316 })), x + sx, 1.02, (zT + zB) / 2);
    }
    this._add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.06), glass), x, 0.5, zB + 0.2).renderOrder = 2;
    this._add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 1.0), chrome), x, 0.02, zT - 0.5);
    const mat = new THREE.MeshBasicMaterial({ map: signTexture('SHOPS ↓', 0x3d9cf5, 'ESCALATOR DOWN · GROUND FLOOR', 3.4 / 0.85), toneMapped: false });
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), mat), x, 4.9, zT + 0.4).rotation.y = Math.PI;
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), mat), x, 4.9, zT + 0.42);
    this.collision.addBox(x, (zT + zB) / 2 + 0.2, 2.3, zB - zT + 0.6, 1.2);
    this.spots.push({ kind: 'floor', to: 'mall', x, z: zT - 1.3, label: 'Escalator down to the shops', sub: 'Ground floor: showrooms, Wishlist Wall, ATM and the exit' });
    this.escalatorSpawn = { x: x + 2.6, z: zT - 2.6, yaw: Math.PI };
  }

  /** Office hours: named agent at the desk; otherwise a desk colleague. Returns who is serving. */
  /** Plain-words position of a counter, as seen walking in from the entrance. */
  where(c) {
    const d = this.def.d, w = this.def.w;
    if (c.z < -d / 2 + 4) return c.x < -w / 6 ? 'back wall, on the left' : c.x > w / 6 ? 'back wall, on the right' : 'back wall, in the middle';
    if (c.z > d / 2 - 4) return c.x < 0 ? 'by the entrance, on the left' : 'by the entrance, on the right';
    return c.x < 0 ? 'left wall as you walk in' : 'right wall as you walk in';
  }
  serving(counter, hour) { return counter.agentDef && onDuty(hour) ? counter.agentDef : null; }

  issueToken(counter) {
    const token = `${this.def.token}-${String(++this.tokenNo).padStart(3, '0')}`;
    this.calls.unshift({ token, counter: counter.number });
    this.calls = this.calls.slice(0, 4);
    this._drawTokens();
    return token;
  }

  _towerDecor() {
    const { w, d, h } = this.def;
    // reception: a curved counter at desk height in front of the AccoFinTra logo wall, with a receptionist
    this._receptionDesk(0, 1);
    const logoTex = new THREE.TextureLoader().load(logoUrl, (t) => { t.colorSpace = THREE.SRGBColorSpace; });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(6, 4.2, 0.3), new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.4 })); this._add(wall, 0, 2.6, -2.2);
    this.collision.addBox(0, -2.2, 6, 0.4, 4);
    for (const side of [1, -1]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: logoTex, toneMapped: false })); this._add(l, 0, 2.7, -2.2 + side * 0.16); if (side < 0) l.rotation.y = Math.PI; }
    this._tokenBoard(0, 5.6, d / 2 - 0.1, Math.PI, 5.4);
    this._indexScreen(-9, 4.3, -2.2, 0, 7);
    this._indexScreen(9, 4.3, -2.2, 0, 7);
    // waiting area
    this._seats(-7, 8, 3); this._seats(7, 8, 3); this._seats(-7, 11.5, 3); this._seats(7, 11.5, 3);
    for (const [x, z] of [[-w / 2 + 1.2, d / 2 - 1.2], [w / 2 - 1.2, d / 2 - 1.2], [-4, -2.2], [4, -2.2]]) this._plant(x, z);
    for (const [x, z] of [[-13, -4], [13, -4], [-13, 6], [13, 6]]) { this._add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, h, 16), new THREE.MeshStandardMaterial({ color: 0xd4a846, roughness: 0.3, metalness: 0.6 })), x, h / 2, z); this.collision.addCircle(x, z, 0.5); }
    this.spots.push({ kind: 'reception', x: 0, z: 4.4, label: 'Reception: who does what?', sub: 'Riya at reception, and the Origin Guide' });
    this._hallFittings('tower');
  }

  _bankDecor() {
    const { w, d } = this.def;
    this._tokenBoard(0, 5.2, d / 2 - 0.1, Math.PI, 4.6);
    this._seats(-8, 6, 4); this._seats(8, 6, 4);
    // queue barriers in front of the counters
    const post = new THREE.MeshStandardMaterial({ color: 0xc9c9c9, metalness: 0.8, roughness: 0.3 }), rope = new THREE.MeshLambertMaterial({ color: 0x8a1c1c });
    for (let x = -w / 2 + 3; x <= w / 2 - 3; x += 3) { this._add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 1, 10), post), x, 0.5, -d / 2 + 4.6); }
    this._add(new THREE.Mesh(new THREE.BoxGeometry(w - 6, 0.05, 0.05), rope), 0, 0.9, -d / 2 + 4.6);
    // vault door on the east wall
    const vault = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.4, 32).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8c9096, metalness: 0.9, roughness: 0.3 }));
    this._add(vault, w / 2 - 0.25, 2.2, 3);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.07, 8, 24).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd4a846, metalness: 0.9, roughness: 0.25 }));
    this._add(wheel, w / 2 - 0.5, 2.2, 3);
    this._plant(-w / 2 + 1.2, d / 2 - 1.2);
    this._hallFittings('bank');
  }

  _exchangeDecor() {
    const { w, d, h } = this.def;
    // giant index board on the north wall and an LED ticker ribbon around the hall
    this._indexScreen(0, 5.9, -d / 2 + 0.12, 0, 20, true); // top edge stays under the 11 m ceiling
    const c = canvas(2048, 64), tex = texOf(c); tex.wrapS = THREE.RepeatWrapping;
    this._ticker = { c, tex };
    for (const [x, z, ry, len] of [[0, -d / 2 + 0.1, 0, w], [w / 2 - 0.1, 0, -Math.PI / 2, d], [-w / 2 + 0.1, 0, Math.PI / 2, d], [0, d / 2 - 0.1, Math.PI, w]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.8), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      this._add(m, x, h - 1.6, z).rotation.y = ry;
    }
    this.animated.push((dt) => { tex.offset.x = (tex.offset.x + dt * 0.03) % 1; });
    // trading floor: rows of terminals
    const deskM = new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.4 });
    // trading screens: six shared canvases (stock charts, the ORIGIN 8 index, a watchlist, an order book), reused across desks
    const KINDS = [['chart', 'AFT'], ['watch'], ['chart', 'STR'], ['index'], ['chart', 'ORIB'], ['depth', 'MJDR'], ['chart', 'SMNI'], ['watch']];
    this._terms = KINDS.map(([kind, sym]) => { const c = canvas(512, 320), tex = texOf(c); return { c, tex, kind, sym, mat: new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) }; });
    const bezel = new THREE.MeshStandardMaterial({ color: 0x0e1014, roughness: 0.35 });
    let termNo = 0;
    const monitor = (x, z, ry = 0) => {
      const g = new THREE.Group(); g.position.set(x, 0.9, z); g.rotation.y = ry; this.scene.add(g);
      const add = (m, px, py, pz) => { m.position.set(px, py, pz); g.add(m); return m; };
      add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.16), bezel), 0, 0.01, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.05), bezel), 0, 0.11, -0.02);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.49, 0.04), bezel), 0, 0.42, 0);
      add(new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.45), this._terms[termNo++ % this._terms.length].mat), 0, 0.42, 0.021);
    };
    // traders at the terminals: seated in front of the screens, facing them (static, so they bake into the floor mesh)
    const chairM = new THREE.MeshLambertMaterial({ color: 0x1d2128 });
    const TRADER_LOOKS = [...COLLEAGUE_LOOKS,
      { skin: 0xb98a62, shirt: 0x9db7d6, pants: 0x1c2333, hair: 0x15110d, hairStyle: 'short', accessory: 'tie', top: 'shirt' },
      { skin: 0x8f5d3c, shirt: 0xf2f2ee, pants: 0x2a2f38, hair: 0x0d0d0d, hairStyle: 'long', accessory: 'badge', top: 'shirt' },
      { skin: 0xc68d63, shirt: 0x31465e, pants: 0x1a1d22, hair: 0x241811, hairStyle: 'short', accessory: 'tie', top: 'suit', outer: 0x31465e }];
    let seatNo = 0;
    for (let r = 0; r < 3; r++) for (let k = -2; k <= 2; k++) {
      const x = 2 + k * 4.2, z = -6 + r * 5.5;
      this._add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 1.2), deskM), x, 0.45, z);
      for (const o of [-0.8, 0.8]) {
        monitor(x + o, z - 0.3, o < 0 ? 0.12 : -0.12); // the screen faces the trader's chair
        this._add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.16), bezel), x + o, 0.91, z + 0.2); // keyboard
        // chair at every screen; most seats are taken
        this._add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.55), chairM), x + o, 0.5, z + 1.05);
        this._add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 0.08), chairM), x + o, 0.82, z + 1.33);
        this._add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.46, 6), chairM), x + o, 0.23, z + 1.05);
        const n = seatNo++;
        if (n % 5 === 3) continue; // a few empty seats so the floor looks lived in
        const ch = createCharacter(TRADER_LOOKS[(n * 3 + r) % TRADER_LOOKS.length], { blobShadow: false });
        ch.root.position.set(x + o, 0.54 - 0.9, z + 0.98); ch.root.rotation.y = Math.PI;
        seatPose(ch, 'sit'); ch.shL.rotation.set(-1.25, 0, 0.18); ch.shR.rotation.set(-1.25, 0, -0.18); // hands on the keyboard
        if ((n % 7) === 1) ch.head.rotation.y = 0.35; // someone glancing at a neighbour's screen
        this.scene.add(ch.root);
      }
      this.collision.addBox(x, z + 0.35, 3.4, 2.0, 0.9);
    }
    // opening bell podium: at the front of the trading floor, the first thing you see from the entrance
    const BX = 7, BZ = 9.2;
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.8, 24), new THREE.MeshStandardMaterial({ color: 0xd4a846, metalness: 0.7, roughness: 0.3 }));
    this._add(pod, BX, 0.4, BZ); this.collision.addCircle(BX, BZ, 1.4);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12, 0, Math.PI * 2, 0, Math.PI / 1.6), new THREE.MeshStandardMaterial({ color: 0xd4a846, metalness: 0.9, roughness: 0.2 }));
    this._add(bell, BX, 1.5, BZ).rotation.x = Math.PI;
    this.spots.push({ kind: 'action', action: 'bell', x: BX, z: BZ + 1.9, label: 'Ring the opening bell', sub: 'Market hours 9:15 am to 3:30 pm' });
    this.spots.push({ kind: 'action', action: 'board', x: 0, z: -d / 2 + 3.5, label: 'Read the market board', sub: 'Live simulated prices' });
    this._tokenBoard(-8, 5.2, d / 2 - 0.1, Math.PI, 4.6);
  }

  // ---------------------------------------------------------------- private cabin: glass walls, desk, shelf, nameplate
  _cabinRoom(g, c, agentDef, x, z, yaw) {
    const cw = 6.2, back = -1.7, front = 3.9, cos = Math.cos(yaw), sin = Math.sin(yaw);
    const box = (lx, lz, lw, ld, h = 2.9) => this.collision.addBox(x + lx * cos + lz * sin, z - lx * sin + lz * cos, Math.abs(cos) * lw + Math.abs(sin) * ld, Math.abs(cos) * ld + Math.abs(sin) * lw, h);
    const glass = new THREE.MeshLambertMaterial({ color: 0xcfe3ee, transparent: true, opacity: 0.22, depthWrite: false });
    const frame = new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.6, roughness: 0.35 });
    const add = (m, px, py, pz) => { m.position.set(px, py, pz); g.add(m); return m; };
    const depth = front - back, mid = (front + back) / 2;
    // floor rug and carpet tone
    add(new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.2, depth - 0.2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6b5a4a })), 0, 0.012, mid);
    add(new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.8).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: c.accent })), 0, 0.016, 1.4);
    // glass side walls and the front wall with a door gap
    for (const sx of [-1, 1]) { add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.8, depth), glass), sx * cw / 2, 1.4, mid).renderOrder = 2; box(sx * cw / 2, mid, 0.2, depth); }
    const gapL = 0.9, gapR = 2.5; // door opening (local x)
    const fl = gapL + cw / 2, fr = cw / 2 - gapR;
    add(new THREE.Mesh(new THREE.BoxGeometry(fl, 2.8, 0.05), glass), -cw / 2 + fl / 2, 1.4, front).renderOrder = 2; box(-cw / 2 + fl / 2, front, fl, 0.2);
    add(new THREE.Mesh(new THREE.BoxGeometry(fr, 2.8, 0.05), glass), cw / 2 - fr / 2, 1.4, front).renderOrder = 2; box(cw / 2 - fr / 2, front, fr, 0.2);
    const door = add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.04), glass), gapL + 0.05, 1.15, front + 0.7); door.rotation.y = -1.25; door.renderOrder = 2;
    // aluminium frame
    for (const [px, pz] of [[-cw / 2, back], [cw / 2, back], [-cw / 2, front], [cw / 2, front], [gapL, front], [gapR, front]]) add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 0.08), frame), px, 1.4, pz);
    add(new THREE.Mesh(new THREE.BoxGeometry(cw, 0.08, 0.08), frame), 0, 2.8, front);
    for (const sx of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, depth), frame), sx * cw / 2, 2.8, mid);
    // frosted band with the name, and a sign above the door
    const band = add(new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.1, 0.32), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })), 0, 1.25, front + 0.03);
    band.renderOrder = 3;
    const nm = agentDef ? agentDef.name.toUpperCase() : c.name.toUpperCase();
    add(new THREE.Mesh(new THREE.PlaneGeometry(cw, 0.75), new THREE.MeshBasicMaterial({ map: signTexture(nm, c.accent, `${agentDef ? agentDef.role.toUpperCase() : 'CABIN'} · CABIN`, cw / 0.75) })), 0, 3.25, front + 0.02);
    const plate = add(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.36), new THREE.MeshBasicMaterial({ map: labelTexture(agentDef ? agentDef.name : c.name, agentDef ? agentDef.role : 'Cabin', hex(c.accent)), transparent: true })), (gapL + gapR) / 2, 1.85, front + 0.04);
    plate.renderOrder = 3;
    // executive desk, laptop, lamp, visitor chairs
    const wood = new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.45 });
    add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.1), wood), 0, 0.78, 0.4);
    for (const sx of [-1.2, 1.2]) add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.76, 1.0), wood), sx, 0.38, 0.4);
    add(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.5, 0.05), wood), 0, 0.5, 0.92);
    const lap = add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.03), new THREE.MeshBasicMaterial({ color: 0x2b6aa8 })), 0.5, 0.98, 0.2); lap.rotation.x = -0.25;
    add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.36), new THREE.MeshLambertMaterial({ color: 0x9aa0a6 })), 0.5, 0.83, 0.38);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.06, 0.45, 8), frame), -0.9, 1.0, 0.2);
    add(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.16, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe9b0, side: THREE.DoubleSide })), -0.9, 1.25, 0.24);
    const leather = new THREE.MeshLambertMaterial({ color: 0x2a2d33 });
    add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.2, 0.18), leather), 0, 0.85, -0.85);
    for (const sx of [-1.25, 1.25]) { add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), leather), sx, 0.23, 1.9); add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.1), leather), sx, 0.68, 2.12); box(sx, 1.95, 0.5, 0.55, 0.9); }
    // bookshelf, certificates, plant
    add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 0.35), wood), -2.15, 1.1, back + 0.22);
    const books = [0xe5534b, 0x5aa9e6, 0xd4a846, 0x2fbf71, 0x9b7fd4];
    for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.25), new THREE.MeshLambertMaterial({ color: books[(k + r) % 5] })), -2.7 + k * 0.27, 0.45 + r * 0.66, back + 0.3);
    box(-2.15, back + 0.22, 1.5, 0.4, 2.2);
    for (const px of [1.3, 2.3]) add(new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5), new THREE.MeshLambertMaterial({ color: 0xf6f1e4 })), px, 1.9, back + 0.02);
    this._plantIn(g, 2.6, back + 0.6);
    box(2.6, back + 0.6, 0.7, 0.7, 1.4);
  }

  _plantIn(g, px, pz) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.5, 12), new THREE.MeshLambertMaterial({ color: 0xe8e4da })); pot.position.set(px, 0.25, pz); g.add(pot);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshLambertMaterial({ color: 0x3f8a4a, flatShading: true })); leaf.position.set(px, 0.95, pz); g.add(leaf);
  }

  // ---------------------------------------------------------------- calculator centre: keypad wall, formula island, help desk
  _calcDecor() {
    const { w, d, h } = this.def;
    // giant keypad mural on the south wall, either side of the doors
    const keys = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '%', '=', '+'];
    for (const side of [-1, 1]) keys.forEach((k, i) => {
      const col = i % 4, row = Math.floor(i / 4), kx = side * (9 + col * 1.5), ky = 5.4 - row * 1.25;
      const tex = signTexture(k, 0xf0c868, '', 1);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.0), new THREE.MeshBasicMaterial({ map: tex }));
      this._add(m, kx, ky, d / 2 - 0.06).rotation.y = Math.PI;
    });
    // formula island in the middle with an LCD that cycles worked examples
    const isl = new THREE.Mesh(new THREE.BoxGeometry(7, 1.1, 2.4), new THREE.MeshStandardMaterial({ color: 0x20252d, roughness: 0.3 })); this._add(isl, 0, 0.55, 2);
    this.collision.addBox(0, 2, 7, 2.4, 1.1);
    const c = canvas(1024, 256), tex = texOf(c), g2 = c.getContext('2d');
    const lines = ['SIP: ₹5,000 a month × 10 yrs at 12% ≈ ₹11.6 lakh', 'Rule of 72: money doubles in about 72 ÷ rate years', 'EMI = P × r × (1+r)^n ÷ ((1+r)^n − 1)', 'Inflation 6%: ₹1 lakh today ≈ ₹1.8 lakh in 10 yrs', 'Emergency fund = 6 × monthly expenses'];
    let k = -1;
    const draw = (i) => { g2.fillStyle = '#0b1a10'; g2.fillRect(0, 0, 1024, 256); g2.fillStyle = '#7dff9a'; g2.font = '700 40px ui-monospace, Menlo, Consolas, monospace'; g2.textBaseline = 'middle'; let f = 40; while (g2.measureText(lines[i]).width > 980 && f > 20) { f -= 2; g2.font = `700 ${f}px ui-monospace, Menlo, monospace`; } g2.fillText(lines[i], 24, 128); tex.needsUpdate = true; };
    draw(0);
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    for (const s of [1, -1]) { const m = lcd.clone(); this._add(m, 0, 2.3, 2 + s * 0.06); if (s < 0) m.rotation.y = Math.PI; }
    this._add(new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.8, 0.1), new THREE.MeshStandardMaterial({ color: 0x14171c })), 0, 2.3, 2);
    this.animated.push((dt, t) => { const n = Math.floor(t / 5) % lines.length; if (n !== k) { k = n; draw(n); } });
    this.spots.push({ kind: 'action', action: 'formulas', x: 0, z: 4.4, label: 'Formula wall: every calculator', sub: 'All formulas in one place' });
    this.spots.push({ kind: 'reception', x: 0, z: -0.4, label: 'Help desk: which calculator do I need?', sub: 'Lists every counter' });
    this._seats(-10, 9, 3); this._seats(10, 9, 3);
    for (const [x, z] of [[-w / 2 + 1.2, d / 2 - 1.2], [w / 2 - 1.2, d / 2 - 1.2]]) this._plant(x, z);
    this._crowd([[-6, 7], [7, 6], [-12, -4]]);
  }

  // ---------------------------------------------------------------- ORIGIN Mall: shopfronts, atrium, lesson screen
  _mallDecor() {
    const { w, d, h } = this.def;
    const glass = new THREE.MeshStandardMaterial({ color: 0xbfd9ee, metalness: 0.2, roughness: 0.08, transparent: true, opacity: 0.28 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 0.8, roughness: 0.25 });
    const shelfM = new THREE.MeshLambertMaterial({ color: 0xf4f1ea });
    // a shopfront behind every counter: coloured back wall, glowing header, display props
    for (const c of this.counters) this._shopfront(c, shelfM, chrome);
    this._showrooms(glass, chrome);
    this._escalatorUp(-17, chrome, glass);
    // central atrium: fountain, planters and benches
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.6, 40), new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.35 })); this._add(basin, 0, 0.3, -1);
    const water = new THREE.Mesh(new THREE.CircleGeometry(2.95, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4aa3d8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 })); this._add(water, 0, 0.58, -1);
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 1.8, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.55 })); this._add(dyn(jet), 0, 1.45, -1);
    this.animated.push((dt, t) => { jet.scale.y = 0.85 + Math.sin(t * 2.4) * 0.15; jet.position.y = 0.6 + 0.9 * jet.scale.y; });
    this.collision.addCircle(0, -1, 3.5);
    for (const [x, z] of [[-9, -1], [9, -1]]) this._seats(x, z, 4);
    for (const [x, z] of [[-w / 2 + 1.4, d / 2 - 1.4], [w / 2 - 1.4, d / 2 - 1.4], [-5, 5.5], [5, 5.5]]) this._plant(x, z);
    // a skylight strip in the ceiling
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(10, d - 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xeaf6ff })); this._add(sky, 0, h - 0.02, 1);
    // big lesson screen above the entrance, facing in: rotating money lessons and the market
    const c = canvas(1024, 384), tex = texOf(c), g2 = c.getContext('2d');
    const lessons = [
      ['80% OFF?', 'Check the price before the sale. A real deal is cheaper than last month.'],
      ['₹180 A DAY', 'is ₹65,700 a year. As a SIP for 10 years at 12%: about ₹15 lakh.'],
      ['"NO-COST" EMI', 'adds a processing fee and GST. Paying in full often gets a discount.'],
      ['GOLD JEWELLERY', 'Making charges and GST are lost the day you buy. Gold ETFs have none.'],
      ['PAY LATER = A LOAN', 'Miss a part and pay a late fee, and your credit score falls.'],
      ['WANT IT?', 'Add it to the Wishlist Wall and wait 30 days. Still want it? Then buy.'],
    ];
    let k = -1;
    const draw = (i) => {
      const grad = g2.createLinearGradient(0, 0, 1024, 384); grad.addColorStop(0, '#0d2340'); grad.addColorStop(1, '#16365e');
      g2.fillStyle = grad; g2.fillRect(0, 0, 1024, 384);
      g2.fillStyle = '#3d9cf5'; g2.fillRect(0, 0, 1024, 10);
      g2.fillStyle = '#9fc7f0'; g2.font = '700 28px system-ui, Arial'; g2.fillText('ORIGIN MALL · SMART SHOPPING', 40, 62);
      g2.fillStyle = '#ffffff'; g2.font = '900 84px system-ui, Arial'; g2.fillText(lessons[i][0], 40, 170);
      g2.fillStyle = '#dbe7f5'; g2.font = '500 34px system-ui, Arial';
      const words = lessons[i][1].split(' '); let line = '', y = 240;
      for (const wd of words) { const t = line ? `${line} ${wd}` : wd; if (g2.measureText(t).width > 940) { g2.fillText(line, 40, y); line = wd; y += 46; } else line = t; }
      g2.fillText(line, 40, y); tex.needsUpdate = true;
    };
    draw(0);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.375), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    this._add(scr, -6, 6.2, d / 2 - 0.12).rotation.y = Math.PI;
    this._add(new THREE.Mesh(new THREE.BoxGeometry(9.3, 3.6, 0.1), new THREE.MeshStandardMaterial({ color: 0x14171c })), -6, 6.2, d / 2 - 0.06);
    this.animated.push((dt, t) => { const n = Math.floor(t / 6) % lessons.length; if (n !== k) { k = n; draw(n); } });
    // hanging sale banners
    const bannerTex = (txt, col) => signTexture(txt, col, 'ORIGIN MALL', 2.4 / 3.2);
    [[-12, 'MEGA SALE', 0xe5534b], [12, 'COMPARE FIRST', 0x3d9cf5], [0, 'SHOP SMART', 0x2fbf71]].forEach(([x, t, col]) => {
      // two single-sided faces back to back, so the text reads correctly from both sides
      const mat = new THREE.MeshBasicMaterial({ map: bannerTex(t, col) });
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2), mat), x, h - 2.2, 7.01);
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2), mat), x, h - 2.2, 6.99).rotation.y = Math.PI;
    });
    this._crowd([[-6, 9], [7, 8], [-11, 3], [15, -6], [4, -6], [-3, 12]]);
  }

  /** Display props for each shop, built in the shopfront's local frame (front faces +z, toward the customer). */
  _shopProps(g, id, acc, shelfM, chrome) {
    const add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };
    const box = (bw, bh, bd, col) => new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), new THREE.MeshLambertMaterial({ color: col }));
    if (id === 'mall-volt') {
      for (const sx of [-2.6, 2.6]) { add(box(1.8, 0.9, 0.6, 0xf4f1ea), sx, 0.45, 0); for (let i = 0; i < 3; i++) { add(box(0.28, 0.5, 0.04, 0x111316), sx - 0.55 + i * 0.55, 1.2, 0); add(new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.44), new THREE.MeshBasicMaterial({ map: originScreen(0.24 / 0.44), toneMapped: false })), sx - 0.55 + i * 0.55, 1.2, 0.03); } }
      add(box(2.2, 1.3, 0.06, 0x0b0d10), 0, 3.1, -0.3); add(new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.15), new THREE.MeshBasicMaterial({ map: originScreen(2.05 / 1.15), toneMapped: false })), 0, 3.1, -0.26);
    } else if (id === 'mall-gold') {
      const gold = new THREE.MeshStandardMaterial({ color: 0xe8b84a, metalness: 1, roughness: 0.25 });
      for (const sx of [-2.6, 2.6]) { add(box(1.8, 1.0, 0.7, 0x2a2018), sx, 0.5, 0); const case_ = add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.7), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, roughness: 0.05 })), sx, 1.25, 0); for (let i = 0; i < 3; i++) add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 24), gold), sx - 0.5 + i * 0.5, 1.2, 0).rotation.x = -Math.PI / 2.4; }
    } else if (id === 'mall-fashion') {
      for (const sx of [-2.8, 2.8]) { add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6).rotateZ(Math.PI / 2), chrome), sx, 1.9, 0); for (let i = 0; i < 5; i++) add(box(0.32, 0.8, 0.08, [0xe86aa6, 0x3d5a80, 0xf2f2ee, 0xd4a846, 0x2fbf71][i]), sx - 0.7 + i * 0.35, 1.45, 0); }
    } else if (id === 'mall-wish') {
      for (let i = 0; i < 9; i++) add(box(0.9, 0.6, 0.04, [0xfff3a8, 0xbfe9ff, 0xffd1e8][i % 3]), -2.4 + (i % 3) * 1.1 + (i > 5 ? 2.2 : 0) * 0, 1.6 + Math.floor(i / 3) * 0.8, -0.25).rotation.z = ((i * 37) % 7 - 3) * 0.03;
    }
  }

  // ---------------------------------------------------------------- cinema: posters, now-showing board, screen doors
  _cinemaDecor() {
    const { w, d, h } = this.def;
    const titles = LINEUP.length ? LINEUP.map((m) => [m.short, m.color, m.times]) : [['ORIGIN MONEY SHORTS', 0x4aa3ff, ['COMING SOON']]];
    LINEUP.forEach((m, i) => {
      const side = i < 2 ? -1 : 1, z = -8 + (i % 2) * 7;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.6), new THREE.MeshBasicMaterial({ map: posterImg(m.poster), toneMapped: false }));
      this._add(p, side * (w / 2 - 0.12), 2.6, z).rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.4), new THREE.MeshBasicMaterial({ map: signTexture(statusLabel(m), m.status === 'now' ? 0x2fbf71 : 0xf0c868, '', 6) }));
      this._add(tag, side * (w / 2 - 0.13), 0.55, z).rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.9, 2.7), new THREE.MeshLambertMaterial({ color: 0xd4a846, emissive: 0xd4a846, emissiveIntensity: 0.3 }));
      this._add(frame, side * (w / 2 - 0.06), 2.6, z);
    });
    // four screen entrances on the back wall, two either side of the counters, one per film
    this.screenDoors = {};
    LINEUP.forEach((m, i) => {
      const x = [-17, -13.4, 13.4, 17][i];
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3), new THREE.MeshLambertMaterial({ color: 0x0c0a0b })), x, 1.5, -d / 2 + 0.05);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: signTexture(`SCREEN ${i + 1}`, m.color, m.short, 4) })); this._add(s, x, 3.55, -d / 2 + 0.06);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.08), new THREE.MeshBasicMaterial({ color: m.color })); this._add(glow, x, 3.02, -d / 2 + 0.07);
      const spot = { kind: 'theatre', film: m.id, x, z: -d / 2 + 1.8, label: `Screen ${i + 1}: ${m.title}`, sub: 'Show your ticket' };
      this.spots.push(spot); this.screenDoors[m.id] = spot;
    });
    // no films yet: four closed screen doors with a coming-soon sign
    if (!LINEUP.length) [-17, -13.4, 13.4, 17].forEach((x, i) => {
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3), new THREE.MeshLambertMaterial({ color: 0x0c0a0b })), x, 1.5, -d / 2 + 0.05);
      this._add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: signTexture(`SCREEN ${i + 1}`, 0x4aa3ff, 'COMING SOON', 4) })), x, 3.55, -d / 2 + 0.06);
    });
    // now-showing LED board over the counters
    const board = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), new THREE.MeshBasicMaterial({ map: showtimesTex(titles), toneMapped: false })); this._add(board, 0, h - 2.2, -d / 2 + 0.08);
    // carpet runner, velvet queue ropes and lobby sofas
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(5, d - 4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x7a1c2a })), 0, 0.01, 1);
    const post = new THREE.MeshStandardMaterial({ color: 0xd4a846, metalness: 0.9, roughness: 0.25 }), rope = new THREE.MeshLambertMaterial({ color: 0x8a1c1c });
    for (const x of [-12, -6, 6, 12]) this._add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 1, 10), post), x, 0.5, -d / 2 + 4.8);
    for (const x of [-9, 9]) this._add(new THREE.Mesh(new THREE.BoxGeometry(6, 0.06, 0.06), rope), x, 0.9, -d / 2 + 4.8);
    const sofa = new THREE.MeshLambertMaterial({ color: 0x5b1a26 });
    for (const [x, z] of [[-6.5, 11.5], [5.5, 11.5]]) { this._add(new THREE.Mesh(new THREE.BoxGeometry(4, 0.5, 1.2), sofa), x, 0.25, z); this._add(new THREE.Mesh(new THREE.BoxGeometry(4, 0.8, 0.3), sofa), x, 0.65, z + 0.5); this.collision.addBox(x, z, 4, 1.3, 1); }
    // Level 2 of ORIGIN Mall: the escalator back down to the shops
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 0.8, roughness: 0.25 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xbfd9ee, metalness: 0.2, roughness: 0.08, transparent: true, opacity: 0.28 });
    this._escalatorDown(-14, chrome, glass);
    // the ORIGIN MALL logo on the lobby wall facing the escalator
    const ml = new THREE.TextureLoader().load(mallLogoUrl, (t) => { t.colorSpace = THREE.SRGBColorSpace; });
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: ml, toneMapped: false })), -w / 2 + 0.1, 4.6, 6).rotation.y = Math.PI / 2;
    // marquee bulbs around the ceiling edge, chasing
    const bulbs = [];
    const bm = [new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), new THREE.MeshBasicMaterial({ color: 0x5a4a2a })];
    for (let x = -w / 2 + 1; x <= w / 2 - 1; x += 1.4) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), bm[0]); this._add(b, x, h - 0.4, -d / 2 + 0.2); bulbs.push(b); }
    this._bulbs = bulbs;
    this.animated.push((dt, t) => { const k = Math.floor(t * 6); bulbs.forEach((b, i) => { b.material = bm[(i + k) % 3 === 0 ? 1 : 0]; }); });
    for (const [x, z] of [[-w / 2 + 1.2, d / 2 - 1.2], [w / 2 - 1.2, d / 2 - 1.2]]) this._plant(x, z);
    this._crowd([[-4, 6], [5, 3], [-9, 1], [13, -3], [14.5, 9.5]]);
  }

  /** People walking around the floor on fixed, obstacle-free loops, pausing now and then (decorative, no AI). */
  _walkers(paths) {
    const n = this.lowDetail ? Math.ceil(paths.length / 2) : paths.length;
    this.walkers = paths.slice(0, n).map((path, i) => {
      const ch = createCharacter({ ...CROWD_LOOKS[(i + 2) % CROWD_LOOKS.length] }, { blobShadow: false });
      dyn(ch.root); this.scene.add(ch.root);
      const k = i % path.length; ch.root.position.set(path[k][0], 0, path[k][1]);
      let tgt = (k + 1) % path.length, wait = 0, speed = 1.05 + (i % 3) * 0.18;
      return { ch, update: (dt) => {
        const p = ch.root.position;
        if (wait > 0) { wait -= dt; animateCharacter(ch, dt, 0); return; }
        const [tx, tz] = path[tgt], dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz);
        if (dist < 0.15) { tgt = (tgt + 1) % path.length; if ((tgt * 7 + i) % 3 === 0) wait = 1.2 + ((tgt + i) % 4) * 0.8; return; }
        const step = Math.min(dist, speed * dt); p.x += dx / dist * step; p.z += dz / dist * step;
        const yaw = Math.atan2(dx, dz); let dy = yaw - ch.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); ch.root.rotation.y += dy * Math.min(1, dt * 8);
        animateCharacter(ch, dt, speed);
      } };
    });
  }

  /** A few people standing around (decorative, no AI). */
  _crowd(spots) {
    spots.forEach(([x, z], i) => {
      const ch = createCharacter({ ...CROWD_LOOKS[i % CROWD_LOOKS.length] }, { blobShadow: false });
      ch.root.position.set(x, 0, z); ch.root.rotation.y = (i * 2.3) % (Math.PI * 2); this.scene.add(ch.root);
      this.collision.addCircle(x, z, 0.45);
    });
  }

  _home() {
    const { w, d, h } = this.def, wall = new THREE.MeshLambertMaterial({ color: 0xf3ede2 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.5 }), fabric = new THREE.MeshLambertMaterial({ color: 0x3d5a80 });
    const part = (x, z, bw, bd) => { this._add(new THREE.Mesh(new THREE.BoxGeometry(bw, h, bd), wall), x, h / 2, z); this.collision.addBox(x, z, bw, bd, h); };
    // interior walls: garage on the east (x > 4), bedroom at the back west
    part(4, -d / 2 + 3, 0.2, 6); part(4, d / 2 - 4, 0.2, 8); // garage wall with a doorway in the middle
    part(-6.5, -2, 9, 0.2); // bedroom wall with a doorway on the east end
    // ---------- living room: rug, sofa with arms and cushions, coffee table on legs, TV on a stand
    const B = (bw, bh, bd, m, x, y, z, ry = 0) => { const o = this._add(new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m), x, y, z); o.rotation.y = ry; return o; };
    const C = (rt, rb, h, m, x, y, z, seg = 16) => this._add(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m), x, y, z);
    const darkWood = new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.5 }), metal = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.8, roughness: 0.3 });
    const black = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.35 }), white = new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.4 });
    const cushion = new THREE.MeshLambertMaterial({ color: 0x4a6a96 }), accentM = new THREE.MeshLambertMaterial({ color: 0xd4a846 });
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(5, 3.4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xb5563c })), -4, 0.01, 3.6);
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.0).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe6c79a })), -4, 0.012, 3.6);
    B(3.4, 0.42, 1.0, fabric, -4, 0.33, 5.6); B(3.4, 0.62, 0.24, fabric, -4, 0.78, 6.0); // seat and back
    for (const sx of [-1, 1]) B(0.24, 0.62, 1.0, fabric, -4 + sx * 1.82, 0.42, 5.6); // arms
    for (const sx of [-1.05, 0, 1.05]) B(1.0, 0.16, 0.85, cushion, -4 + sx, 0.62, 5.55); // seat cushions
    for (const sx of [-1.2, 1.2]) B(0.5, 0.42, 0.14, accentM, -4 + sx, 0.92, 5.8, sx > 0 ? -0.15 : 0.15); // throw pillows
    for (const sx of [-1.8, 1.8]) for (const sz of [5.2, 5.95]) C(0.04, 0.03, 0.12, darkWood, -4 + sx, 0.06, sz, 8);
    this.collision.addBox(-4, 5.6, 3.9, 1.1, 0.9);
    B(1.7, 0.06, 0.85, new THREE.MeshStandardMaterial({ color: 0x9a7048, roughness: 0.3 }), -4, 0.42, 3.4); // table top
    B(1.5, 0.03, 0.65, darkWood, -4, 0.16, 3.4); // shelf
    for (const sx of [-0.75, 0.75]) for (const sz of [-0.33, 0.33]) B(0.06, 0.4, 0.06, darkWood, -4 + sx, 0.2, 3.4 + sz);
    B(0.22, 0.03, 0.3, new THREE.MeshLambertMaterial({ color: 0x3d9cf5 }), -4.4, 0.465, 3.35, 0.3); // a magazine
    C(0.07, 0.06, 0.12, white, -3.5, 0.51, 3.5, 12); // a cup
    this.collision.addBox(-4, 3.4, 1.7, 0.85, 0.45);
    const tvc = canvas(512, 288), tvTex = texOf(tvc); this._tv = { c: tvc, tex: tvTex };
    B(3, 0.5, 0.48, darkWood, -4, 0.3, 0.75); // TV cabinet with doors
    for (const sx of [-0.75, 0.75]) { B(1.4, 0.4, 0.02, new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.45 }), -4 + sx, 0.3, 1.0); B(0.16, 0.03, 0.03, metal, -4 + sx * 0.25, 0.3, 1.02); }
    for (const sx of [-1.4, 1.4]) B(0.06, 0.06, 0.4, black, -4 + sx, 0.03, 0.75);
    B(0.5, 0.03, 0.22, black, -4, 0.565, 0.75); B(0.08, 0.12, 0.05, black, -4, 0.63, 0.75); // TV foot and neck
    B(2.6, 1.5, 0.06, black, -4, 1.45, 0.82);
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(2.48, 1.39), new THREE.MeshBasicMaterial({ map: tvTex, toneMapped: false })), -4, 1.45, 0.855);
    B(0.4, 0.12, 0.14, black, -5.2, 0.61, 0.75); // soundbar speaker
    this.collision.addBox(-4, 0.75, 3, 0.5, 0.5);
    // floor lamp and wall art in the living room
    C(0.18, 0.18, 0.03, black, -6.3, 0.015, 6.4); C(0.02, 0.02, 1.5, metal, -6.3, 0.77, 6.4, 8);
    this._add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 16, 1, true), new THREE.MeshLambertMaterial({ color: 0xfff1d6, emissive: 0xffe2a8, emissiveIntensity: 0.5, side: THREE.DoubleSide })), -6.3, 1.6, 6.4);
    this.collision.addCircle(-6.3, 6.4, 0.25);
    const art = (x, z, ry, cols) => { const g = new THREE.Group(); g.position.set(x, 1.85, z); g.rotation.y = ry; this.scene.add(g);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.04), darkWood); g.add(fr);
      cols.forEach((c, i) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.62), new THREE.MeshLambertMaterial({ color: c })); p.position.set(-0.34 + i * 0.34, 0, 0.025); g.add(p); }); };
    art(-4, d / 2 - 0.06, Math.PI, [0xd4a846, 0x3d9cf5, 0xb5563c]);
    // window with curtains on the back wall
    const wnx = -0.6, wnz = -d / 2 + 0.05;
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2), new THREE.MeshBasicMaterial({ color: 0xbfdcf2 })), wnx, 1.75, wnz);
    B(1.66, 0.08, 0.08, white, wnx, 2.39, wnz + 0.03); B(1.66, 0.08, 0.08, white, wnx, 1.11, wnz + 0.03); B(0.05, 1.2, 0.05, white, wnx, 1.75, wnz + 0.03);
    for (const sx of [-0.95, 0.95]) B(0.36, 1.7, 0.06, new THREE.MeshLambertMaterial({ color: 0x7a9a7a }), wnx + sx, 1.6, wnz + 0.12);
    B(2.4, 0.05, 0.05, metal, wnx, 2.55, wnz + 0.14);
    // ---------- kitchen along the west wall: base cabinets with doors and handles, worktop, sink, hob, wall cabinets, fridge
    const kx = -w / 2 + 0.45, cab = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.35 }), top = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.2 });
    B(0.7, 0.86, 4.5, cab, kx, 0.43, 4.2); B(0.76, 0.05, 4.56, top, kx + 0.02, 0.885, 4.2);
    for (let i = 0; i < 6; i++) { const z = 4.2 - 2.25 + 0.375 + i * 0.75; B(0.02, 0.72, 0.7, new THREE.MeshStandardMaterial({ color: 0xd9d3c6, roughness: 0.35 }), kx + 0.36, 0.44, z); B(0.03, 0.03, 0.22, metal, kx + 0.38, 0.7, z); }
    B(0.45, 0.06, 0.6, metal, kx + 0.05, 0.89, 5.6); B(0.4, 0.04, 0.5, new THREE.MeshStandardMaterial({ color: 0x8c9096, metalness: 0.6 }), kx + 0.05, 0.9, 5.6); // sink
    C(0.025, 0.025, 0.3, metal, kx - 0.22, 1.05, 5.6, 8); B(0.2, 0.025, 0.025, metal, kx - 0.12, 1.2, 5.6); // tap
    B(0.55, 0.03, 0.6, black, kx + 0.02, 0.92, 3.0); // hob
    for (const [dz, dx] of [[-0.14, -0.12], [0.14, -0.12], [-0.14, 0.12], [0.14, 0.12]]) this._add(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x555a60, metalness: 0.6 })), kx + 0.02 + dx, 0.94, 3.0 + dz);
    C(0.13, 0.11, 0.16, metal, kx + 0.1, 1.02, 2.86, 14); // a pressure cooker
    B(0.38, 0.6, 4.5, cab, -w / 2 + 0.21, 2.2, 4.2); // wall cabinets
    for (let i = 0; i < 6; i++) B(0.03, 0.025, 0.18, metal, -w / 2 + 0.41, 2.02, 4.2 - 2.25 + 0.375 + i * 0.75);
    this.collision.addBox(kx, 4.2, 0.7, 4.5, 1);
    const fz = 1.2, fx = -w / 2 + 0.5, steel = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, metalness: 0.6, roughness: 0.3 });
    B(0.8, 1.95, 0.8, steel, fx, 0.975, fz);
    B(0.02, 0.012, 0.78, black, fx + 0.41, 1.32, fz); // door gap: freezer above, fridge below
    for (const y of [1.0, 1.62]) B(0.04, y > 1.3 ? 0.3 : 0.55, 0.04, metal, fx + 0.43, y, fz + 0.28);
    this.collision.addBox(fx, fz, 0.8, 0.8, 1.95);
    // ---------- bedroom: bed with headboard, legs, mattress, sheet, pillows and a blanket; bedside table and lamp
    const bx = -7.5, bz = -5.6, headM = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.5 });
    B(2.1, 0.3, 2.4, darkWood, bx, 0.3, bz); // frame
    for (const sx of [-0.95, 0.95]) for (const sz of [-1.1, 1.1]) B(0.1, 0.16, 0.1, darkWood, bx + sx, 0.08, bz + sz);
    B(2.2, 1.1, 0.12, headM, bx, 0.75, bz - 1.24); // headboard
    B(2.2, 0.08, 0.16, darkWood, bx, 1.32, bz - 1.24);
    B(1.96, 0.22, 2.25, white, bx, 0.56, bz + 0.02); // mattress
    B(1.98, 0.04, 1.5, new THREE.MeshLambertMaterial({ color: 0xf2f2ee }), bx, 0.68, bz + 0.38); // sheet
    B(2.0, 0.08, 1.05, new THREE.MeshLambertMaterial({ color: 0x5aa9e6 }), bx, 0.72, bz + 0.62); // folded blanket
    for (const sx of [-0.48, 0.48]) B(0.78, 0.14, 0.42, new THREE.MeshLambertMaterial({ color: 0xfaf8f2 }), bx + sx, 0.75, bz - 0.88);
    this.collision.addBox(bx, bz, 2.2, 2.5, 0.9);
    const nx = bx + 1.55, nz = bz - 0.85;
    B(0.5, 0.5, 0.45, darkWood, nx, 0.25, nz); B(0.44, 0.02, 0.02, metal, nx, 0.3, nz + 0.23);
    C(0.08, 0.1, 0.04, metal, nx, 0.52, nz, 12); C(0.015, 0.015, 0.3, metal, nx, 0.68, nz, 6);
    this._add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.18, 14, 1, true), new THREE.MeshLambertMaterial({ color: 0xfff1d6, emissive: 0xffe2a8, emissiveIntensity: 0.45, side: THREE.DoubleSide })), nx, 0.88, nz);
    this.collision.addBox(nx, nz, 0.5, 0.45, 0.6);
    art(bx, -d / 2 + 0.06, 0, [0x2fbf71, 0xf0c868, 0x3d5a80]);
    // wardrobe: two doors with handles, a mirror on the right door
    const wx = -3.6, wz = -7.6;
    B(2.2, 2.3, 0.62, darkWood, wx, 1.15, wz);
    for (const sx of [-0.545, 0.545]) B(1.06, 2.16, 0.02, headM, wx + sx, 1.15, wz + 0.32);
    for (const sx of [-0.08, 0.08]) B(0.03, 0.4, 0.04, metal, wx + sx, 1.2, wz + 0.35);
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.6), new THREE.MeshStandardMaterial({ color: 0xdfe8ef, metalness: 0.9, roughness: 0.05 })), wx + 0.545, 1.25, wz + 0.335);
    B(2.24, 0.06, 0.66, headM, wx, 2.33, wz);
    this.collision.addBox(wx, wz, 2.2, 0.65, 2.3);
    // study desk with legs and a drawer, an office chair and an open laptop with the ORIGIN screen
    const dx = 1.8, dz = -7.5;
    B(1.6, 0.05, 0.7, new THREE.MeshStandardMaterial({ color: 0x9a7048, roughness: 0.35 }), dx, 0.75, dz);
    for (const sx of [-0.75, 0.75]) for (const sz of [-0.3, 0.3]) B(0.05, 0.73, 0.05, black, dx + sx, 0.365, dz + sz);
    B(0.5, 0.16, 0.6, darkWood, dx + 0.45, 0.64, dz); B(0.16, 0.025, 0.025, metal, dx + 0.45, 0.64, dz + 0.31);
    const lp = new THREE.Group(); lp.position.set(dx - 0.1, 0.775, dz - 0.02); this.scene.add(lp);
    const lpm = (bw, bh, bd, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); o.position.set(x, y, z); lp.add(o); return o; };
    lpm(0.4, 0.018, 0.27, metal, 0, 0.009, 0); lpm(0.34, 0.003, 0.11, black, 0, 0.019, -0.02); lpm(0.11, 0.003, 0.06, new THREE.MeshStandardMaterial({ color: 0xaab0b8, metalness: 0.6 }), 0, 0.019, 0.085);
    const lid = new THREE.Group(); lid.position.set(0, 0.018, -0.135); lid.rotation.x = -0.3; lp.add(lid);
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.26, 0.012), metal); lb.position.set(0, 0.13, -0.006); lid.add(lb);
    const ls = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.215), new THREE.MeshBasicMaterial({ map: originScreen(0.36 / 0.215), toneMapped: false })); ls.position.set(0, 0.133, 0.002); lid.add(ls);
    C(0.04, 0.035, 0.1, white, dx + 0.55, 0.82, dz - 0.15, 10); // mug
    this.collision.addBox(dx, dz, 1.6, 0.7, 0.8);
    const ch = new THREE.Group(); ch.position.set(dx, 0, dz + 0.75); ch.rotation.y = Math.PI; this.scene.add(ch);
    const chm = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); ch.add(o); return o; };
    for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5; const leg = chm(new THREE.BoxGeometry(0.05, 0.04, 0.32), black, Math.sin(a) * 0.16, 0.05, Math.cos(a) * 0.16); leg.rotation.y = a; }
    chm(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 8), metal, 0, 0.25, 0);
    chm(new THREE.BoxGeometry(0.5, 0.08, 0.48), new THREE.MeshLambertMaterial({ color: 0x2a2f38 }), 0, 0.47, 0);
    const back = chm(new THREE.BoxGeometry(0.46, 0.55, 0.06), new THREE.MeshLambertMaterial({ color: 0x2a2f38 }), 0, 0.8, -0.24); back.rotation.x = -0.1;
    this.collision.addCircle(dx, dz + 0.75, 0.3);
    this._plant(-w / 2 + 1, -d / 2 + 1); this._plant(3, 6.8);
    // garage: concrete floor and the active vehicle
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(6.8, d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8d8a83 })), w / 2 - 3.4, 0.012, 0);
    this.garageSpot = { x: w / 2 - 3.4, z: 0 };
    this.spots.push(
      { kind: 'action', action: 'laptop', x: 1.8, z: -6.3, label: 'Open your laptop', sub: 'Portfolio and net worth' },
      { kind: 'action', action: 'wardrobe', x: -3.6, z: -6.4, label: 'Wardrobe', sub: 'Change clothes' },
      { kind: 'action', action: 'bed', x: -6.0, z: -4.0, label: 'Sleep until tomorrow', sub: 'Skips to the next morning' },
      { kind: 'action', action: 'tv', x: -4, z: 2.4, label: 'Watch market news', sub: 'Origin Business channel' },
      { kind: 'action', action: 'fridge', x: -w / 2 + 1.6, z: 1.2, label: 'Kitchen and fridge', sub: 'Groceries and monthly bills' },
    );
  }

  setGarageVehicle(mesh) {
    if (this._garageCar) this.scene.remove(this._garageCar);
    this._garageCar = mesh;
    if (mesh) { mesh.position.set(this.garageSpot.x, 0.02, this.garageSpot.z - 1); mesh.rotation.y = Math.PI; this.scene.add(mesh); }
  }

  // ---------------------------------------------------------------- props and screens
  _seats(x, z, n) {
    const m = new THREE.MeshLambertMaterial({ color: 0x2f3b4a }), leg = new THREE.MeshStandardMaterial({ color: 0xbbbbbb, metalness: 0.7, roughness: 0.3 });
    for (let i = 0; i < n; i++) {
      const sx = x + (i - (n - 1) / 2) * 0.7;
      this._add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.55), m), sx, 0.48, z);
      this._add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.55, 0.08), m), sx, 0.78, z + 0.26);
    }
    this._add(new THREE.Mesh(new THREE.BoxGeometry(n * 0.7, 0.05, 0.4), leg), x, 0.25, z);
    this.collision.addBox(x, z, n * 0.7, 0.7, 0.9);
  }

  _plant(x, z) {
    this._add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.6, 12), new THREE.MeshLambertMaterial({ color: 0x3a3a3c })), x, 0.3, z);
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshLambertMaterial({ color: 0x3f7d3a }));
    this._add(leaves, x, 1.15, z).scale.set(1, 1.4, 1);
    this.collision.addCircle(x, z, 0.35);
  }

  _tokenBoard(x, y, z, ry, width) {
    const c = canvas(768, 256), tex = texOf(c);
    this._tokens = { c, tex };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 3), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    this._add(m, x, y, z).rotation.y = ry;
    this._drawTokens();
  }

  _drawTokens() {
    if (!this._tokens) return;
    const { c, tex } = this._tokens, g = c.getContext('2d');
    g.fillStyle = '#07090c'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#d4a846'; g.font = '800 34px system-ui, Arial'; g.fillText('NOW SERVING', 24, 46);
    g.fillStyle = '#8a8f98'; g.font = '600 20px system-ui, Arial'; g.fillText('Token          Counter', 400, 46);
    const rows = this.calls.length ? this.calls : [{ token: `${this.def.token}-${String(this.tokenNo).padStart(3, '0')}`, counter: 1 }];
    rows.forEach((r, i) => {
      g.fillStyle = i === 0 ? '#2fbf71' : '#ecebe6'; g.font = `${i === 0 ? 800 : 600} ${i === 0 ? 40 : 30}px ui-monospace, Menlo, monospace`;
      g.fillText(r.token, 400, 96 + i * 42); g.fillText(String(r.counter), 640, 96 + i * 42);
    });
    g.fillStyle = '#ecebe6'; g.font = '600 22px system-ui, Arial'; g.fillText('Walk to a counter and press E', 24, 100);
    g.fillStyle = '#8a8f98'; g.font = '500 18px system-ui, Arial'; g.fillText('Agents serve 9 am to 6 pm. The desk team', 24, 140); g.fillText('covers the counters at other hours.', 24, 164);
    tex.needsUpdate = true;
  }

  _indexScreen(x, y, z, ry, width, big = false) {
    const c = canvas(1024, big ? 512 : 384), tex = texOf(c);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width * c.height / c.width), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    this._add(m, x, y, z + (ry === 0 ? 0.17 : 0)).rotation.y = ry;
    (this._screens ||= []).push({ c, tex, big });
  }

  /** Trader terminals: price charts, the ORIGIN 8 index, a watchlist and an order book, from the simulated market. */
  _drawTerminals() {
    const mk = this.market; if (!mk || !this._terms) return;
    const up = '#2fbf71', down = '#e5534b';
    for (const t of this._terms) {
      const g = t.c.getContext('2d'), W = t.c.width, H = t.c.height;
      g.fillStyle = '#070a0f'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#0f1724'; g.fillRect(0, 0, W, 34);
      g.font = '700 18px ui-monospace, Menlo, monospace'; g.textBaseline = 'middle';
      const chartOf = (hist, x0, y0, w, h, candles) => {
        const pts = hist.slice(-60); if (pts.length < 2) return;
        const lo = Math.min(...pts), hi = Math.max(...pts), sx = w / (pts.length - 1), sy = (v) => y0 + h - ((v - lo) / (hi - lo || 1)) * h;
        g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;
        for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x0, y0 + h * k / 4); g.lineTo(x0 + w, y0 + h * k / 4); g.stroke(); }
        if (candles) {
          for (let i = 1; i < pts.length; i++) { const o = pts[i - 1], c = pts[i], col = c >= o ? up : down, x = x0 + i * sx;
            g.strokeStyle = col; g.beginPath(); g.moveTo(x, sy(Math.max(o, c) * 1.004)); g.lineTo(x, sy(Math.min(o, c) * 0.996)); g.stroke();
            g.fillStyle = col; g.fillRect(x - sx * 0.3, sy(Math.max(o, c)), sx * 0.6, Math.max(1.5, Math.abs(sy(o) - sy(c)))); }
        } else {
          const rise = pts[pts.length - 1] >= pts[0];
          g.beginPath(); pts.forEach((v, i) => (i ? g.lineTo : g.moveTo).call(g, x0 + i * sx, sy(v)));
          g.strokeStyle = rise ? up : down; g.lineWidth = 3; g.stroke();
          g.lineTo(x0 + w, y0 + h); g.lineTo(x0, y0 + h); g.closePath(); g.fillStyle = rise ? 'rgba(47,191,113,.14)' : 'rgba(229,83,75,.14)'; g.fill();
        }
      };
      const head = (left, val, ch) => {
        g.fillStyle = '#d4a846'; g.fillText(left, 12, 17);
        if (val != null) { g.textAlign = 'right'; g.fillStyle = ch >= 0 ? up : down; g.fillText(`${val} ${ch >= 0 ? '▲' : '▼'}${Math.abs(ch).toFixed(2)}%`, W - 12, 17); g.textAlign = 'left'; }
      };
      if (t.kind === 'chart' || t.kind === 'depth') {
        const s = mk.stocks.find((x) => x.symbol === t.sym) || mk.stocks[0], ch = (s.price / s.prev - 1) * 100;
        head(`${s.symbol} · ${s.name || ''}`.slice(0, 26), s.price.toFixed(2), ch);
        if (t.kind === 'chart') chartOf(s.hist || [], 10, 46, W - 20, H - 70, true);
        else { // order book: bids and asks around the last price
          g.font = '600 16px ui-monospace, Menlo, monospace';
          g.fillStyle = '#8b98a8'; g.fillText('BID QTY   BID', 20, 52); g.fillText('ASK    ASK QTY', 280, 52);
          for (let k = 0; k < 7; k++) {
            const bid = s.price * (1 - 0.0008 * (k + 1)), ask = s.price * (1 + 0.0008 * (k + 1)), q1 = 120 + ((k * 37 + Math.round(s.price)) % 900), q2 = 90 + ((k * 53 + Math.round(s.price * 3)) % 900);
            g.fillStyle = 'rgba(47,191,113,.15)'; g.fillRect(20, 68 + k * 32, q1 / 1000 * 230, 26); g.fillStyle = 'rgba(229,83,75,.15)'; g.fillRect(W - 20 - q2 / 1000 * 230, 68 + k * 32, q2 / 1000 * 230, 26);
            g.fillStyle = '#ecebe6'; g.fillText(String(q1).padStart(6, ' '), 20, 82 + k * 32); g.fillStyle = up; g.fillText(bid.toFixed(2), 120, 82 + k * 32);
            g.fillStyle = down; g.fillText(ask.toFixed(2), 280, 82 + k * 32); g.fillStyle = '#ecebe6'; g.fillText(String(q2).padStart(6, ' '), 400, 82 + k * 32);
          }
        }
      } else if (t.kind === 'index') {
        const idx = mk.indexLevel, prev = mk.indexHist?.[mk.indexHist.length - 2] ?? idx;
        head('ORIGIN 8 INDEX', idx.toFixed(2), (idx / prev - 1) * 100);
        chartOf(mk.indexHist || [], 10, 46, W - 20, H - 70, false);
      } else { // watchlist
        head('WATCHLIST', null, 0);
        g.font = '600 19px ui-monospace, Menlo, monospace';
        mk.stocks.slice(0, 8).forEach((s, k) => {
          const ch = (s.price / s.prev - 1) * 100, y = 54 + k * 33;
          if (k % 2) { g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(0, y - 15, W, 32); }
          g.fillStyle = '#ecebe6'; g.fillText(s.symbol, 14, y); g.textAlign = 'right'; g.fillText(s.price.toFixed(2), 330, y);
          g.fillStyle = ch >= 0 ? up : down; g.fillText(`${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%`, W - 14, y); g.textAlign = 'left';
        });
      }
      g.fillStyle = '#56606e'; g.font = '500 12px system-ui, Arial'; g.fillText('Fictional companies · simulated prices', 12, H - 10);
      t.tex.needsUpdate = true;
    }
  }

  _drawScreens() {
    const mk = this.market; if (!mk) return;
    const idx = mk.indexLevel, prev = mk.indexHist?.[mk.indexHist.length - 2] ?? idx, ch = (idx / prev - 1) * 100;
    for (const s of this._screens || []) {
      const g = s.c.getContext('2d'), W = s.c.width, H = s.c.height;
      g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#d4a846'; g.font = '800 44px system-ui, Arial'; g.fillText('ORIGIN 8', 30, 62);
      g.fillStyle = '#ecebe6'; g.font = '800 92px ui-monospace, Menlo, monospace'; g.fillText(idx.toFixed(2), 30, 165);
      g.fillStyle = ch >= 0 ? '#2fbf71' : '#e5534b'; g.font = '700 44px ui-monospace, Menlo, monospace'; g.fillText(`${ch >= 0 ? '▲' : '▼'} ${Math.abs(ch).toFixed(2)}%`, 30, 222);
      const hist = (mk.indexHist || []).slice(-60);
      if (hist.length > 2) {
        const lo = Math.min(...hist), hi = Math.max(...hist), x0 = 520, x1 = W - 30, y0 = 40, y1 = 230;
        g.strokeStyle = ch >= 0 ? '#2fbf71' : '#e5534b'; g.lineWidth = 4; g.beginPath();
        hist.forEach((v, i) => { const x = x0 + (x1 - x0) * i / (hist.length - 1), y = y1 - (y1 - y0) * (v - lo) / ((hi - lo) || 1); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
      }
      if (s.big) mk.stocks.forEach((st, i) => {
        const c2 = (st.price / st.prev - 1) * 100, col = i % 2, row = Math.floor(i / 2), x = 30 + col * 500, y = 300 + row * 50;
        g.fillStyle = '#ecebe6'; g.font = '700 32px ui-monospace, Menlo, monospace'; g.fillText(st.symbol, x, y); g.fillText(st.price.toFixed(2), x + 130, y);
        g.fillStyle = c2 >= 0 ? '#2fbf71' : '#e5534b'; g.fillText(`${c2 >= 0 ? '+' : ''}${c2.toFixed(2)}%`, x + 330, y);
      });
      g.fillStyle = '#5b616b'; g.font = '500 20px system-ui, Arial'; g.fillText('Fictional companies · simulated prices', 30, H - 18);
      s.tex.needsUpdate = true;
    }
    if (this._ticker) {
      const g = this._ticker.c.getContext('2d'); g.fillStyle = '#020304'; g.fillRect(0, 0, 2048, 64); g.font = '700 34px ui-monospace, Menlo, monospace';
      let x = 10; for (let rep = 0; rep < 3; rep++) for (const st of mk.stocks) { const c2 = (st.price / st.prev - 1) * 100; g.fillStyle = '#ecebe6'; const a = `${st.symbol} ${st.price.toFixed(2)} `; g.fillText(a, x, 44); x += g.measureText(a).width; g.fillStyle = c2 >= 0 ? '#2fbf71' : '#e5534b'; const b = `${c2 >= 0 ? '▲' : '▼'}${Math.abs(c2).toFixed(2)}%   `; g.fillText(b, x, 44); x += g.measureText(b).width; }
      this._ticker.tex.needsUpdate = true;
    }
    if (this._tv) {
      const g = this._tv.c.getContext('2d'); g.fillStyle = '#0b1a2e'; g.fillRect(0, 0, 512, 288);
      g.fillStyle = '#d4a846'; g.fillRect(0, 0, 512, 44); g.fillStyle = '#0b1a2e'; g.font = '800 26px system-ui, Arial'; g.fillText('ORIGIN BUSINESS · LIVE', 14, 31);
      g.fillStyle = '#ecebe6'; g.font = '800 54px ui-monospace, Menlo, monospace'; g.fillText(idx.toFixed(0), 18, 120);
      g.fillStyle = ch >= 0 ? '#2fbf71' : '#e5534b'; g.font = '700 32px ui-monospace, Menlo, monospace'; g.fillText(`${ch >= 0 ? '▲' : '▼'}${Math.abs(ch).toFixed(2)}%`, 260, 118);
      const news = (mk.news || []).slice(-3).reverse();
      g.fillStyle = '#c9ced6'; g.font = '500 17px system-ui, Arial';
      news.forEach((n, i) => g.fillText(String(n.text).slice(0, 52), 18, 170 + i * 32));
      this._tv.tex.needsUpdate = true;
    }
  }

  /** Per-frame: staff animation, office-hours switch, screens. */
  update(dt, hour, t) {
    const duty = this.key !== 'home' && hour >= 9 && hour < 18;
    if (duty !== this._lastDuty) {
      this._lastDuty = duty;
      for (const c of this.counters) {
        const agentOn = !!(c.agentDef && duty);
        if (c.staff.agent) c.staff.agent.root.visible = agentOn;
        c.staff.colleague.root.visible = !agentOn;
        c.plateMat.map = agentOn ? c.plates.agent : c.plates.colleague; c.plateMat.needsUpdate = true;
        const spot = this.spots.find((s) => s.counter === c);
        if (spot) spot.sub = agentOn ? `${c.agentDef.name} · ${c.agentDef.role}` : c.def.helper ? `${c.def.helper.name} · ${(c.def.helper.role || 'calculator helper').toLowerCase()}` : c.def.cabin ? 'Assistant on duty' : 'Desk team on duty';
      }
    }
    for (const c of this.counters) { const ch = c.staff.agent?.root.visible ? c.staff.agent : c.staff.colleague; if (!ch.root.userData.baked) animateCharacter(ch, dt, 0); }
    const rc = this.receptionist;
    if (rc) {
      const on = hour >= 9 && hour < 18;
      if (rc._on !== on) { rc._on = on; rc.chars.day.root.visible = on; rc.chars.night.root.visible = !on; rc.plateMat.map = on ? rc.plates.day : rc.plates.night; rc.plateMat.needsUpdate = true; }
      const ch = on ? rc.chars.day : rc.chars.night; if (!ch.root.userData.baked) animateCharacter(ch, dt, 0);
    }
    for (const w of this.walkers || []) w.update(dt);
    for (const f of this.animated) f(dt, t);
    this._screenTimer = (this._screenTimer || 0) - dt;
    if (this._screenTimer <= 0) { this._screenTimer = 2; this._drawScreens(); if (((this._termTick = (this._termTick || 0) + 1) % 3) === 1) this._drawTerminals(); }
  }

  nearest(p) {
    let best = null, bd = 2.3;
    for (const s of this.spots) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; best = s; } }
    return best;
  }

  /** The counter as a building-like object for the service panel. */
  counterPanel(counter, hour) {
    const who = this.serving(counter, hour);
    return {
      id: counter.def.id, name: counter.def.cabin && counter.agentDef ? `${this.building.name} · ${counter.agentDef.name}'s cabin` : `${this.building.name} · Counter ${counter.number}: ${counter.def.name}`, short: counter.def.name.toUpperCase(),
      blurb: `${counter.def.blurb} ${who ? `${who.name} (${who.role}) is serving you.` : counter.def.helper ? `${counter.def.helper.name} says: ${counter.def.helper.tip}` : 'The desk team is serving you.'}`,
      services: counter.def.services, desk: counter.def.desk, counter: true,
    };
  }
}

const CROWD_LOOKS = [
  { skin: 0xc08a64, shirt: 0x5aa9e6, pants: 0x2a3340, hair: 0x15110d, hairStyle: 'short', top: 'tshirt' },
  { skin: 0xa77450, shirt: 0xc0577a, pants: 0xc0577a, hair: 0x1a120c, hairStyle: 'long', top: 'saree' },
  { skin: 0xd1a27c, shirt: 0xf08a3c, pants: 0x22262c, hair: 0x241811, hairStyle: 'bob', top: 'kurta' },
  { skin: 0x8f5d3c, shirt: 0xf2f2ee, pants: 0x3d5a80, hair: 0x0d0d0d, hairStyle: 'short', top: 'shirt' },
  { skin: 0xb98a6a, shirt: 0x2fbf71, pants: 0x1c2333, hair: 0x1a120c, hairStyle: 'bun', top: 'kurta' },
];

/** A fictional film poster: title, a simple graphic and a tagline. */
function posterTex(title, color) {
  const c = canvas(256, 360), g = c.getContext('2d'), col = hex(color);
  const gr = g.createLinearGradient(0, 0, 0, 360); gr.addColorStop(0, '#0b0d12'); gr.addColorStop(1, col); g.fillStyle = gr; g.fillRect(0, 0, 256, 360);
  g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(128, 150, 30 + i * 22, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '800 30px system-ui, sans-serif';
  const words = title.split(' '); const lines = words.length > 2 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : [title];
  lines.forEach((l, i) => { let f = 30; g.font = `800 ${f}px system-ui, sans-serif`; while (g.measureText(l).width > 230 && f > 14) { f -= 2; g.font = `800 ${f}px system-ui, sans-serif`; } g.fillText(l, 128, 270 + i * 34); });
  g.font = '600 13px system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('A ORIGIN PICTURES FILM · FICTIONAL', 128, 345);
  return texOf(c);
}
function showtimesTex(titles) {
  const c = canvas(1024, 192), g = c.getContext('2d');
  g.fillStyle = '#050405'; g.fillRect(0, 0, 1024, 192);
  g.font = '700 22px ui-monospace, Menlo, Consolas, monospace'; g.textBaseline = 'middle';
  const times = ['10:30', '13:15', '16:00', '18:45', '21:30'];
  titles.slice(0, 4).forEach(([t, col, tm], i) => { const y = 30 + i * 44; g.fillStyle = hex(col); g.fillText(t, 20, y); g.fillStyle = '#f0c868'; g.fillText((tm || times.slice(i % 2, i % 2 + 4)).join('   '), 520, y); });
  return texOf(c);
}
function directoryTex() {
  const c = canvas(240, 320), g = c.getContext('2d');
  g.fillStyle = '#141a24'; g.fillRect(0, 0, 240, 320); g.fillStyle = '#5aa9e6'; g.fillRect(0, 0, 240, 44);
  g.fillStyle = '#fff'; g.font = '800 20px system-ui'; g.fillText('MALL DIRECTORY', 16, 29);
  g.font = '600 15px system-ui'; ['G  TechNova', 'G  Urban Thread', 'G  BookNook', 'G  Food Court', 'G  Bank ATM', '1  Gallery', '2  Cineplex (across town)'].forEach((l, i) => { g.fillStyle = i % 2 ? '#cfd6df' : '#fff'; g.fillText(l, 16, 80 + i * 32); });
  return texOf(c);
}

function checkerTex() {
  const c = canvas(64, 64), g = c.getContext('2d');
  g.fillStyle = '#e8e0d0'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#5b4a3a'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32);
  const t = texOf(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function plankTex() {
  const c = canvas(64, 128), g = c.getContext('2d');
  g.fillStyle = '#b8875a'; g.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#a9784d' : '#c09164'; g.fillRect(i * 16, 0, 15, 128); g.fillStyle = '#7a5434'; g.fillRect(i * 16 + 15, 0, 1, 128); g.fillRect(i * 16, (i * 37) % 128, 15, 1); }
  const t = texOf(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
