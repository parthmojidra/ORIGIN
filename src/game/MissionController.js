// Connects the mission system to the running game: listens to money and game events, keeps the mission card
// on the HUD up to date, celebrates completions and level-ups, points the route at the next place, and shows a
// report card when a month ends.
import { Missions, MISSIONS, LEVELS } from './Missions.js';
import { buildingById, doorPoint } from '../data/buildings.js';
import * as THREE from 'three';
import { findPath, dotsAlong } from './PathFind.js';
import { Achievements } from './Achievements.js';
import { el, esc } from '../ui/dom.js';
import { formatINR } from '../config.js';

const EARN = new Set(['salary', 'interest', 'dividend', 'rent-in', 'bond-coupon', 'sgb-interest', 'reit-dist', 'scss-interest', 'annuity-pay']);
const SPEND = new Set(['bill', 'spend', 'travel', 'rent', 'emi', 'premium', 'tax', 'fuel', 'card-interest', 'shop', 'card-pay']);
const INVEST = new Set(['buy', 'sip', 'fd-open', 'rd-open', 'rd-pay', 'ppf-deposit', 'nsc-buy', 'bond-buy', 'metal-buy', 'sgb-buy', 'reit-buy', 'nps', 'ssy-deposit', 'scss-open']);
const monthName = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

export class MissionController {
  constructor(game) {
    this.g = game;
    this.m = new Missions(game.state.missions);
    this.queue = []; // modals waiting until the player is free (not in a panel, dialogue or the demo)
    // existing players: quietly credit missions they had already done before missions existed
    this.silent = true; this.m.handle(null, game.fin); this.silent = false;
    this._save();
    this.m.on((e) => this._onComplete(e));
    // every ledger entry is a game event
    const fin = game.fin;
    fin.logHooks.add((entry) => queueMicrotask(() => this.event({ kind: 'ledger', entry })));
    game.state.report ||= { month: fin.date.slice(0, 7), startNW: this._netWorth() };
    // achievements: quietly credit what a player has already done, then announce new ones as they happen
    this.ach = new Achievements(game.state.achievements);
    this.ach.check(fin, this.stats(true), true); this._saveAch();
    this._card();
  }

  /** Numbers the badges look at. `full` adds the slower ones (net worth, credit score). */
  stats(full = false) {
    const s = { films: this.g.state.films || 0, missionsDone: this.m.serialize().done || [], scams: this.g.scams?.caught || 0 };
    if (full) { s.nw = this._netWorth(); try { s.score = this.g.fin.creditScore().score; } catch { s.score = 0; } }
    return s;
  }
  _saveAch() { this.g.state.achievements = this.ach.serialize(); }
  _checkAch(full = false) {
    const fresh = this.ach.check(this.g.fin, this.stats(full), full);
    if (!fresh.length) return;
    this._saveAch(); this.g._persist?.({ immediate: true });
    fresh.forEach((a, i) => setTimeout(() => this.g.hud.toast(`${a.icon} Achievement unlocked: ${a.title}. ${a.desc}`, { gold: true, ms: 5000 }), i * 1200));
  }

  get level() { return this.m.level; }
  isUnlocked(id) { return this.m.isUnlocked(id); }

  event(evt) {
    if (evt?.kind === 'film') this.g.state.films = (this.g.state.films || 0) + 1;
    this.m.handle(evt, this.g.fin); this._card();
    if (evt?.kind === 'ledger' || evt?.kind === 'film') this._checkAch(false);
  }

  /** Called after the sim moves forward: emergency fund progress, and the month-end report. */
  afterAdvance() {
    this.event({ kind: 'tick' });
    const r = this.g.state.report, ym = this.g.fin.date.slice(0, 7);
    if (r && ym !== r.month) {
      const card = this._report(r.month, r.startNW);
      this.g.state.report = { month: ym, startNW: this._netWorth() };
      if (card.earned || card.spent || card.invested) this.queue = this.queue.filter((q) => q.kind !== 'report').concat({ kind: 'report', card });
      this._save();
      this._checkAch(true); // month end: net worth and credit score badges
    }
  }

  /** Each frame: show waiting modals once the player is free. */
  update() {
    const g = this.g;
    this._t = (this._t || 0) + 1 / 60; this._marker(this._t); this._floorPath(this._t);
    const key = g.inside ? g.inside.key : '';
    if (key !== this._lastKey) { this._lastKey = key; this._card(); }
    if (!this.queue.length || g.panels.open || g.dialogue.open || g.demoOpen || g.theatreSeat) return;
    const q = this.queue.shift();
    if (q.kind === 'report') this._showReport(q.card);
  }

  /** One tap: arrive at the exact desk for the current mission, facing it, ready to press E. */
  takeMeThere() {
    const g = this.g, m = this.m.current; if (!m) return;
    const b = buildingById[m.place]; if (!b) return;
    g.panels.open && g.panels.close();
    if (g.theatreSeat) g._standUp();
    if (!b.interior || !m.counter) { g.fastTravel(b.id); return; }
    if (g.inside?.isTheatre) g.exitInterior();
    const key = m.floor || b.interior; // some counters are on an upper floor (the Cineplex is on Level 2 of the mall)
    if (g.inside && g.inside.building?.id !== b.id) g.exitInterior();
    if (g.inside && g.inside.key !== key) g.enterInterior(key, 'escalator');
    if (!g.inside) { g.fastTravel(b.id, { quiet: true }); g.enterInterior(key, key === b.interior ? 'street' : 'escalator'); }
    const c = this._counter(); if (!c) return;
    g.player.place(c.x, c.z, c.face); g.cam.snapBehind(c.face);
    if (g.waypoint?.mission) g.waypoint = null;
    g.hud.toast(`You are at counter ${c.number}: ${c.def.name}. Press ${g.input.touch ? 'TALK' : 'E'} to use the desk.`, { gold: true, ms: 5000 });
  }

  /** The counter for the current mission inside the building the player is in, if any. */
  _counter() {
    const g = this.g, m = this.m.current;
    if (!m || !m.counter || !g.inside || g.inside.building?.id !== m.place) return null;
    return g.inside.counters?.find((c) => c.def.id === m.counter) || null;
  }

  /** Where the desk is, in words: which wall, so nobody has to search 14 counters. */
  _where(c) { return this.g.inside.where(c); }

  /** Blue chevrons on the floor from the entrance to the mission desk, with a light pulse running towards the desk. */
  _floorPath(t) {
    const c = this._counter(), it = this.g.inside;
    if (this.fp && (this.fp.parent !== it?.scene || this.fp.userData.counter !== c)) { this.fp.parent?.remove(this.fp); this.fp.geometry.dispose(); this.fp = null; }
    if (!c) return;
    if (!this.fp) {
      const w = it.def.w, d = it.def.d, sp = it.spawn || { x: 0, z: d / 2 - 4.6 };
      const pts = findPath(it.collision, sp, { x: c.x, z: c.z }, { minX: -w / 2 + 0.8, maxX: w / 2 - 0.8, minZ: -d / 2 + 0.8, maxZ: d / 2 - 0.8 });
      const dots = pts ? dotsAlong(pts, 1.15, 1.4, 1.1) : [];
      if (!dots.length) { this.fp = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 0); this.fp.userData = { counter: c, dots }; it.scene.add(this.fp); return; }
      const sh = new THREE.Shape([[-0.36, -0.2], [0, 0.16], [0.36, -0.2], [0.36, 0.04], [0, 0.4], [-0.36, 0.04]].map(([x, y]) => new THREE.Vector2(x, y)));
      const geo = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2); // points along -z
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
      const mesh = new THREE.InstancedMesh(geo, mat, dots.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
      dots.forEach((p, i) => { q.setFromAxisAngle(up, p.yaw + Math.PI); m4.compose(new THREE.Vector3(p.x, 0.035, p.z), q, one); mesh.setMatrixAt(i, m4); mesh.setColorAt(i, new THREE.Color(0x3d9cf5)); });
      mesh.renderOrder = 1; mesh.frustumCulled = false;
      mesh.userData = { counter: c, dots, lo: new THREE.Color(0x1d5ea8), hi: new THREE.Color(0xa9dcff), tmp: new THREE.Color() };
      it.scene.add(mesh); this.fp = mesh;
    }
    const u = this.fp.userData; if (!u.dots.length) return;
    const pl = this.g.player.pos, near = Math.hypot(pl.x - c.x, pl.z - c.z) < 2.4;
    this.fp.visible = !near;
    if (near) return;
    u.dots.forEach((p, i) => { const wv = 0.5 + 0.5 * Math.sin(t * 5 - p.d * 1.3); this.fp.setColorAt(i, u.tmp.copy(u.lo).lerp(u.hi, wv * wv)); });
    this.fp.instanceColor.needsUpdate = true;
  }

  /** A pulsing blue beam and arrow over the desk for the current mission, while the player is in that building. */
  _marker(t) {
    const c = this._counter(), it = this.g.inside;
    if (this.mk && (this.mk.parent !== it?.scene || this.mk.userData.counter !== c)) { this.mk.parent?.remove(this.mk); this.mk = null; }
    if (!c) return;
    if (!this.mk) {
      const g = new THREE.Group(); g.userData.counter = c;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 6, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x3d9cf5, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.y = 3; g.add(beam);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.85, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8fcbff, transparent: true, opacity: 0.9, depthWrite: false }));
      ring.position.y = 0.04; g.add(ring);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0x8fcbff }));
      arrow.position.y = 3.2; g.add(arrow); g.userData.arrow = arrow; g.userData.ring = ring;
      g.position.set(c.x, 0, c.z); it.scene.add(g); this.mk = g;
    }
    this.mk.userData.arrow.position.y = 3.1 + Math.sin(t * 3) * 0.18; this.mk.userData.arrow.rotation.y = t * 1.5;
    this.mk.userData.ring.scale.setScalar(1 + 0.12 * Math.sin(t * 4));
  }

  routeToCurrent() {
    const m = this.m.current; if (!m) return;
    const b = buildingById[m.place]; if (!b) return;
    const d = doorPoint(b); this.g.waypoint = { id: b.id, name: b.name, x: d.x, z: d.z, side: b.door, mission: true };
    this.g.hud.toast(`Route set: ${b.name}. Follow the blue line, or open the map and tap Go.`);
  }

  // ---------------------------------------------------------------- internals
  _netWorth() { try { return this.g.fin.snapshot().netWorth; } catch { return 0; } }
  _save() { this.g.state.missions = this.m.serialize(); }

  _onComplete(e) {
    this._save();
    const g = this.g;
    if (g.profile) { g.profile.level = e.level; g.profile.xp = this.m.xp; }
    if (this.silent) return;
    this._checkAch(false);
    if (g.waypoint?.mission) g.waypoint = null;
    g._persist?.({ immediate: true });
    this._banner(e);
  }

  _banner(e) {
    const g = this.g; g.hudRoot.querySelector('.mission-done')?.remove();
    const next = e.next;
    const node = el(`<div class="glass mission-done" role="status">
      <div class="md-top"><span class="md-tick">✓</span><div><div class="md-k">MISSION COMPLETE · +${e.xp} XP</div><div class="md-t">${esc(e.mission.title)}</div></div></div>
      <p>${esc(e.mission.lesson)}</p>
      ${e.levelUp ? `<div class="md-level">LEVEL ${e.level}${e.level >= 3 ? ` · new desks unlocked` : ''}</div>` : ''}
      ${next ? `<div class="md-next">Next: <b>${esc(next.title)}</b></div><button class="fw-btn primary sm" data-go>Take me there</button>` : '<div class="md-next">All starter missions done. The whole city is yours.</div>'}
    </div>`);
    node.querySelector('[data-go]')?.addEventListener('click', () => { this.takeMeThere(); node.remove(); });
    g.hudRoot.appendChild(node);
    setTimeout(() => { node.classList.add('out'); setTimeout(() => node.remove(), 400); }, e.levelUp ? 11000 : 8500);
  }

  _card() {
    const g = this.g; if (!g.hudRoot) return;
    let node = g.hudRoot.querySelector('.mission-card');
    const m = this.m.current;
    if (!m) { node?.remove(); return; }
    const ch = m.chapter || 1, inCh = MISSIONS.filter((x) => (x.chapter || 1) === ch), i = inCh.indexOf(m) + 1, prog = this.m.progressText(g.fin), here = this._counter();
    const lvl = this.m.level, nextXp = LEVELS[lvl] ?? null, base = LEVELS[lvl - 1];
    const lp = nextXp ? Math.round(((this.m.xp - base) / (nextXp - base)) * 100) : 100;
    const html = `
      <div class="mc-head"><span class="mc-k">${ch > 1 ? `CHAPTER ${ch} · ` : ''}MISSION ${i} OF ${inCh.length}</span><span class="mc-lvl" title="${this.m.xp} XP">LV ${lvl}<i style="--p:${lp}%"></i></span></div>
      <div class="mc-t">${esc(m.title)}</div>
      <div class="mc-g">${esc(m.goal)}</div>
      ${prog ? `<div class="mc-bar"><i style="width:${Math.round((prog.value / prog.target) * 100)}%"></i></div><div class="mc-g">${m.count ? `${prog.value} of ${prog.target}` : `${formatINR(prog.value)} of ${formatINR(prog.target)}`}</div>` : ''}
      ${here ? `<div class="mc-here">📍 Counter ${here.number}: ${esc(here.def.name)}, ${this._where(here)}. Follow the blue arrows on the floor.</div>` : ''}
      <div class="mc-btns">${m.phone ? '<button class="fw-btn primary sm" data-phone>Open Scam Shield</button>' : m.panel ? '<button class="fw-btn primary sm" data-pf>Open portfolio</button>' : `<button class="fw-btn primary sm" data-take>Take me there</button>${here ? '' : '<button class="fw-btn sm" data-route>Walk</button>'}`}</div>`;
    if (!node) {
      node = el('<div class="glass mission-card"></div>');
      node.addEventListener('click', (e) => {
        if (e.target.closest('[data-phone]')) this.g.openPhone(this.m.current?.phone);
        else if (e.target.closest('[data-pf]')) this.g.openPortfolio?.();
        else if (e.target.closest('[data-take]')) this.takeMeThere();
        else if (e.target.closest('[data-route]')) this.routeToCurrent();
        else node.classList.toggle('min');
      });
      (g.hudRoot.querySelector('.hud-left') || g.hudRoot).appendChild(node);
    }
    if (node._html !== html) { node.innerHTML = html; node._html = html; }
  }

  _report(month, startNW) {
    const es = this.g.fin.ledger.filter((e) => e.date.startsWith(month));
    const sum = (set, sign) => es.filter((e) => set.has(e.type)).reduce((s, e) => s + Math.max(0, sign * (e.amount || 0)), 0);
    const earned = sum(EARN, 1), spent = sum(SPEND, -1), invested = sum(INVEST, -1);
    const nw = this._netWorth();
    return { month, earned, spent, invested, nwChange: nw - startNW, netWorth: nw };
  }

  _showReport(c) {
    const g = this.g;
    const rate = c.earned ? (c.earned - c.spent) / c.earned : null;
    const tip = rate === null ? 'No income this month yet. Finish the "Get your first job" mission so a salary starts arriving.'
      : rate >= 0.2 ? `You kept ${Math.round(rate * 100)}% of what you earned. That beats the 20% savings goal of the 50/30/20 rule.`
        : `You kept ${Math.round(Math.max(0, rate) * 100)}% of what you earned. Try for 20%: move savings out on salary day.`;
    const stat = (k, v, cls = '') => `<div class="stat"><div class="k">${k}</div><div class="v ${cls}">${formatINR(Math.round(v))}</div></div>`;
    const inner = el(`<div>
      <div class="panel-head"><div><div class="panel-title">${esc(monthName(c.month))} report card</div><div class="small muted">Simulated money · educational only</div></div><button class="close-x" data-close aria-label="Close">✕</button></div>
      <div class="panel-body">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem">${stat('Earned', c.earned, 'up')}${stat('Spent', c.spent, 'down')}${stat('Invested', c.invested)}${stat('Net worth change', c.nwChange, c.nwChange >= 0 ? 'up' : 'down')}</div>
        <div class="fw-msg info" style="margin-top:.8rem">${esc(tip)}</div>
        <div class="small muted" style="margin-top:.5rem">Net worth now ${formatINR(Math.round(c.netWorth))}.</div>
      </div></div>`);
    g.panels.custom?.(inner) ?? g.hud.toast(tip, { ms: 8000 });
  }
}
