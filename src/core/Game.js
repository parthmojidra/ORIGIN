import * as THREE from 'three';
import { Sky } from '../world/Sky.js';
import { CITY, CLOCK, GRAPHICS_PRESETS, INTERACT, PLAYER, SAVE, formatINR } from '../config.js';
import { CollisionWorld } from '../world/Collision.js';
import { buildCity, drawTicker } from '../world/City.js';
import { buildTraffic } from '../world/Traffic.js';
import { buildPlaces, spurSegments } from '../world/Places.js';
import { NavGraph } from '../npc/NavGraph.js';
import { NPCManager } from '../npc/NPCManager.js';
import { Player } from '../entities/Player.js';
import { CameraRig } from './CameraRig.js';
import { Input } from './Input.js';
import { Finance } from '../sim/Finance.js';
import { GPS } from '../world/GPS.js';
import { buildAgentTree } from '../data/agentTrees.js';
import { KEY_NPCS, npcById } from '../data/npcs.js';
import { get as storeGet, set as storeSet } from '../services/storage.js';
import { HUD } from '../ui/HUD.js';
import { DialogueView } from '../ui/DialogueView.js';
import { Panels } from '../ui/Panels.js';
import { el, esc, $ } from '../ui/dom.js';
import { DIALOGUES } from '../data/dialogues.js';
import { doorPoint, buildingById } from '../data/buildings.js';
import { SaveService } from '../services/SaveService.js';
import { openPhone } from '../ui/Phone.js';
import { showDemo } from '../ui/Demo.js';
import { ScamShield } from '../game/ScamCalls.js';
import { ringBanner, callScreen } from '../ui/ScamCall.js';
import { MissionController } from '../game/MissionController.js';
import { clothById } from '../data/shop.js';
import { DEFAULT_LOOK } from '../entities/Player.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Interior } from '../world/Interiors.js';
import { AGENT_COUNTER, onDuty, INTERIORS } from '../data/interiors.js';
import { BUILDINGS } from '../data/buildings.js';
import { CinemaHall, audioContext } from '../world/CinemaHall.js';
import { counterOpen, isOpen, fmtHour, dayName, HOURS } from '../data/hours.js';
import { openShowpiece, openDeviceDemo, ringBell } from '../ui/Showroom.js';
import { openGuide, openAbout } from '../ui/OriginGuide.js';
import { buildAboutStand } from '../world/AboutStand.js';
import { CompanyCar, CAR_SEAT, companyCarMesh } from '../entities/CompanyCar.js';
import { filmById, LINEUP } from '../data/lineup.js';

import { STATE_VERSION, STATE_STEPS, upgrade } from './SaveVersions.js';
export { STATE_VERSION };
const NO_CARS = [];

const SCAM_TEXTS = [
  { sender: '+91 98XXX 11223', text: 'Your Origin Bank KYC expires TODAY. Update now or your account is blocked: fv-kyc-update.link', why: 'Urgency plus a link from an unknown number. Banks never ask you to update KYC through a text link.' },
  { sender: 'VIP-STOCKS', text: 'Congratulations! Join our premium group for 5% guaranteed profit every week. Only 3 seats left.', why: 'Guaranteed profits and fake scarcity. No legitimate investment guarantees returns.' },
  { sender: 'CashBack-UPI', text: 'You have won ₹2,000 cashback! Enter your UPI PIN in the request to receive it.', why: 'A UPI PIN is only ever used to pay. You never enter it to receive money.' },
  { sender: '+91 70XXX 44551', text: 'Instant loan ₹50,000 approved! Pay ₹999 processing fee to release funds.', why: 'Fees before a loan is paid out are a classic fake lending app trick.' },
  { sender: 'Electricity Dept', text: 'Your power will be cut tonight at 9:30 pm due to unpaid bill. Call this officer immediately.', why: 'Fake bill threats push you to call scammers who then ask for remote access or payment.' },
];

export function defaultState(touch) {
  return {
    v: STATE_VERSION,
    player: { x: PLAYER.spawn.x, z: PLAYER.spawn.z, yaw: PLAYER.spawn.rot },
    clockHour: CLOCK.startHour,
    settings: { graphics: touch ? 'low' : 'medium', sensitivity: 1, invertY: false, showFps: false, autoTime: true },
    journal: [],
    visited: [],
    talkedTo: [],
    tutorial: { done: false, step: 0 },
    welcomed: false,
    avatar: { skin: DEFAULT_LOOK.skin, hair: DEFAULT_LOOK.hair, hairStyle: 'short', body: 'm', build: 'average', height: 1, facial: 'none', equipped: {} },
    messages: [],
  };
}

/** Merge a saved state over defaults so older saves gain new fields without losing data. */
export function migrateState(saved, touch) {
  const d = defaultState(touch);
  if (!saved || typeof saved !== 'object') return d;
  saved = upgrade(structuredClone(saved), saved.v, STATE_VERSION, STATE_STEPS); // numbered upgrades first, then fill new fields
  return {
    ...d, ...saved,
    player: { ...d.player, ...(saved.player || {}) },
    settings: { ...d.settings, ...(saved.settings || {}) },
    tutorial: { ...d.tutorial, ...(saved.tutorial || {}) },
    journal: Array.isArray(saved.journal) ? saved.journal : [],
    visited: Array.isArray(saved.visited) ? saved.visited : [],
    talkedTo: Array.isArray(saved.talkedTo) ? saved.talkedTo : [],
    avatar: { ...d.avatar, ...(saved.avatar || {}), equipped: { ...((saved.avatar && saved.avatar.equipped) || {}) } },
    messages: Array.isArray(saved.messages) ? saved.messages.slice(-60) : [],
    v: STATE_VERSION,
  };
}

export class Game {
  constructor({ canvas, hudRoot, overlayRoot, profile, supabase, onLogout, onRename, onPasswordReset }) {
    this.canvas = canvas; this.hudRoot = hudRoot; this.overlayRoot = overlayRoot;
    this.profile = profile;
    this.callbacks = { onLogout, onRename, onPasswordReset };
    this.input = new Input(canvas, hudRoot);

    this.input.onLockChange = () => this._lockHint();
    this.save = new SaveService({
      supabase, profile,
      onStatus: (s) => this.hud?.setSave(s),
      onConflict: (info) => this._onConflict(info),
    });
    this.waypoint = null;
    this.clock = { t: 0 };
  }

  async start() {
    const pre = {}; let p0 = performance.now(); const pm = (k) => { const t = performance.now(); pre[k] = Math.round(t - p0); p0 = t; };
    let saved = null;
    try { saved = await this.save.load(); }
    catch (e) { console.error(e); this.saveLoadError = e; }
    this.state = migrateState(saved, this.input.touch);
    this.finKey = `finworld:finance:${this.profile.id}`;
    let finSaved = null;
    pm('gameSave');
    try { finSaved = await storeGet(this.finKey); } catch (e) { console.warn(e); }
    pm('moneySave');
    try { this.fin = new Finance(finSaved || undefined); } catch (e) { console.error('Finance save unreadable, starting fresh', e); this.fin = new Finance(); }
    pm('finance');
    this.simTimer = 0;
    this.preset = GRAPHICS_PRESETS[this.state.settings.graphics] || GRAPHICS_PRESETS.medium;
    const bt = this._bootTimes = { ...pre }; let t0 = performance.now(); const mark = (k) => { const t = performance.now(); bt[k] = Math.round(t - t0); t0 = t; };
    this._initRenderer(); mark('renderer');
    this._initWorld(); mark('world');
    this._initUI(); mark('ui');
    this.missions = new MissionController(this); // the core game loop: missions, XP, levels, monthly report
    this.scams = new ScamShield(this.state.scam); // Scam Shield: surprise scam calls on the phone
    this._applySettings(this.state.settings, true); mark('settings');
    this._bindLifecycle();
    this.last = performance.now();
    this.fpsAcc = { t: 0, n: 0, fps: 60, low: 0, high: 0 };
    try { this.renderer.compile(this.scene, this.camera); } catch { /* optional warm-up */ }
    mark('compile');
    this.renderer.setAnimationLoop(() => this._frame());
    // every session starts at home: wake up, check the laptop, then head out into the city
    try { this.enterInterior('home'); } catch (e) { console.warn('home spawn failed', e); }
    mark('home');
    this._prewarm(); // build the other buildings quietly in idle time, so walking in has no pause
    if (this.saveLoadError) this.hud.toast('Could not load cloud save. Playing from defaults; nothing will overwrite your cloud data until it reconnects.', { ms: 6000 });
    if (!this.state.welcomed) {
      this.input.enabled = false;
      this.panels.welcome(this.profile, () => {
        this.state.welcomed = true; this.input.enabled = true;
        this._persist({ immediate: true });
        if (!this.state.tutorial.done && this.state.tutorial.step === 0) this.showDemo(); else this._renderTutorial();
      });
    } else {
      this._renderTutorial();
      this.hud.toast(`Welcome back, ${this.profile.fullName.split(' ')[0]}.`, { gold: true });
    }
  }

  // ---------------------------------------------------------------- setup
  _initRenderer() {
    const p = this.preset;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: p.antialias, powerPreference: 'high-performance', stencil: false });
    } catch (e) {
      throw new Error('WebGL is not available on this device or browser. Origin needs WebGL to draw the 3D city.');
    }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.type = p.antialias ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this._applyPR(p);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, p.fogFar + 40); // nothing past the fog is drawn
    this._resize();
    window.addEventListener('resize', () => this._resize());

    this.hemi = new THREE.HemisphereLight(0xdfefff, 0x4a4030, 1);
    this.sun = new THREE.DirectionalLight(0xfff2dc, 1.5);
    this.sun.shadow.camera.left = -45; this.sun.shadow.camera.right = 45;
    this.sun.shadow.camera.top = 45; this.sun.shadow.camera.bottom = -45;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 160;
    this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.scene.fog = new THREE.Fog(0x9fc4e0, 60, p.fogFar);
    // Image-based lighting: gives glass, car paint, metal and polished floors real reflections.
    try { const pm = new THREE.PMREMGenerator(this.renderer); this.envMap = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); this.scene.environment = this.envMap; this.scene.environmentIntensity = 0.55; } catch { this.envMap = null; }
    this.scene.background = new THREE.Color(0x9fc4e0);
  }

  _initWorld() {
    this.collision = new CollisionWorld(CITY.bound); this.collision.boundZ = CITY.boundZ;
    this.nav = new NavGraph(CITY.roadXs, CITY.roadZs);
    this.places = buildPlaces();
    this.market = this.fin.market;
    const spurs = spurSegments(this.places, this.nav);
    this.city = buildCity(this.scene, this.collision, { preset: this.preset, spurs, market: this.market });
    this.traffic = buildTraffic(this.scene, { preset: this.preset, nightMats: this.city.nightMats }); // cars, autos and buses on the boulevards
    // About ORIGIN: at the end of the hedge in front of Your Home, where the pavement meets the road (moved there in R29)
    { const hb = buildingById.home; buildAboutStand(this.scene, this.collision, this.city, { x: hb.x - 1.8, z: hb.z - hb.d / 2 - 8, face: 0.55 }); }
    // the free AccoFinTra company car, parked on the drive in front of Your Home
    { const hb = buildingById.home; this.car = new CompanyCar(this.scene, this.collision, { castShadow: this.preset.shadows, saved: this.state.vehicle, home: { x: hb.x - 5, z: hb.z - hb.d / 2 - 3.6, heading: Math.PI } }); this.driving = false; }

    this.player = new Player(this.scene, this.collision, { castShadow: this.preset.shadows, look: this.computeLook() });
    const sp = this.state.player;
    this.player.place(sp.x, sp.z, sp.yaw);
    this.driving = false; // walking-only city: travel is on foot or by fast travel from the map
    this.cam = new CameraRig(this.camera, this.collision);
    this.cam.snapBehind(this.player.yaw);
    this.npcs = new NPCManager(this.scene, this.nav, this.places, { castShadow: this.preset.shadows, citizens: this.preset.citizens, nameTagRange: this.preset.nameTagRange });

    this.gps = new GPS(this.scene, this.nav);
    this.sky = new Sky(this.scene, { low: this.state.settings.graphics === 'low' });
    this.interiors = {}; this.inside = null; this.ride = null;
    // Waypoint beacon
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 60, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xf0c868, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.beacon.visible = false;
    this.scene.add(this.beacon);
  }

  _initUI() {
    this.hud = new HUD(this.hudRoot, { profile: this.profile, onMenu: () => this.openMenu(), onMap: () => this.openMap(), onPortfolio: () => this.openPortfolio(), onPhone: () => this.openPhone() });
    this._lastLedgerSeen = this.fin.ledger.length ? this.fin.ledger[this.fin.ledger.length - 1].id : 0;
    this.fin.on((e) => { if (e.type === 'advance') this._phoneMessages(e.news); });
    this.updatePhoneBadge();
    this._walletHud();
    this.dialogue = new DialogueView(this.overlayRoot);
    this.panels = new Panels(this.overlayRoot);
    this._lockHint();
    this.hud.setSave(this.profile.mode === 'cloud' ? (navigator.onLine ? 'saved' : 'offline') : 'local');
  }

  _bindLifecycle() {
    const leave = () => { this._captureState(); this.save.schedule(this.state, { immediate: true }); this._saveFinance(true); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
    window.addEventListener('pagehide', leave);
    this.periodic = setInterval(() => { this._captureState(); this.save.schedule(this.state); }, SAVE.periodicMs);
  }

  _resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 70 : 60; // wider view in portrait phones
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- settings
  /** Returns true if some change needs a reload to take full effect. */
  _applySettings(patch, initial = false) {
    const s = Object.assign(this.state.settings, patch);
    this.input.sensitivity = s.sensitivity;
    this.cam.invertY = s.invertY;
    let reload = false;
    if (patch.graphics && !initial) {
      const old = this.preset, p = GRAPHICS_PRESETS[patch.graphics];
      this.preset = p;
      this._applyPR(p); this._resize();
      this.scene.fog.far = p.fogFar; this.camera.far = p.fogFar + 40; this.camera.updateProjectionMatrix();
      reload = old.citizens !== p.citizens || old.antialias !== p.antialias || old.treeDensity !== p.treeDensity;
      if ((old === GRAPHICS_PRESETS.low) !== (p === GRAPHICS_PRESETS.low)) { // rebuild buildings at the new detail level
        // rebuilt lazily on the next visit, so switching graphics never freezes the game
        for (const k of Object.keys(this.interiors)) if (this.interiors[k] !== this.inside && !k.startsWith('theatre:')) delete this.interiors[k];
      }
    }
    const p = this.preset;
    this.renderer.shadowMap.enabled = p.shadows;
    this.sun.castShadow = p.shadows;
    if (p.shadows) { this.sun.shadow.mapSize.set(p.shadowMap, p.shadowMap); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    this.scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true)); });
    this.npcs.nameTagRange = p.nameTagRange;
    if (!initial) this._persist();
    return reload;
  }

  // ---------------------------------------------------------------- persistence
  _captureState() {
    if (!this.player) return;
    this.state.player = { x: round(this.player.pos.x), z: round(this.player.pos.z), yaw: round(this.player.yaw) };
    this.state.clockHour = round(this.hour);
    this.clock.t = 0;
    if (this.car) this.state.vehicle = this.car.serialize();
  }

  _persist(opts) { this._captureState(); this.save.schedule(this.state, opts); }

  _onConflict(info) {
    this.hud?.toast('Newer progress was found on another device, so this session now follows the cloud copy. Your local copy was kept as a backup.', { ms: 7000 });
    if (info.cloudState && this.player) {
      this.state = migrateState(info.cloudState, this.input.touch);
      this.player.place(this.state.player.x, this.state.player.z, this.state.player.yaw);
    }
  }

  // ---------------------------------------------------------------- menus
  get overlayOpen() { return this.dialogue.open || this.panels.open; }

  _setOverlay(open) {
    this.input.enabled = !open;
    this.input.setTouchVisible(!open);
    if (open) this.input.unlock();
    this._lockHint();
  }

  /** Desktop hint: how to capture / release the mouse. */
  _lockHint() {
    if (this.input.touch || !this.hud) return;
    if (this.input.locked) this._lockedOnce = true;
    const show = !this._lockedOnce && !this.input.locked && !this.overlayOpen; // a one-time hint until the player first captures the mouse
    if (!this._hintEl) { this._hintEl = el('<div class="glass lock-hint">Click the game to look around with your mouse · Esc frees the cursor</div>'); this.hudRoot.appendChild(this._hintEl); }
    this._hintEl.classList.toggle('hidden', !show);
  }

  openMenu(tab = 'settings') {
    if (this.dialogue.open) this.dialogue.close();
    this._setOverlay(true);
    this.panels.menu({
      onReplayDemo: () => this.restartTour(),
      settings: this.state.settings, journal: this.state.journal, profile: this.profile,
      onSettings: (patch) => this._applySettings(patch),
      onReload: async () => { this._captureState(); await this.save.schedule(this.state, { immediate: true }); location.reload(); },
      onLogout: async () => { this._captureState(); await this.save.schedule(this.state, { immediate: true }); this.callbacks.onLogout(); },
      onRename: async (name) => { await this.callbacks.onRename(name); this.profile.fullName = name.trim(); },
      onPasswordReset: () => this.callbacks.onPasswordReset(this.profile.email),
      onClose: () => this._setOverlay(false),
    }, tab);
  }

  openMap() {
    if (this.overlayOpen) return;
    this._setOverlay(true);
    this.panels.map({
      player: this.player, npcs: this.npcs.npcs, waypoint: this.waypoint, route: this.waypoint ? this.gps.route : null,
      onSetWaypoint: (b) => { const d = doorPoint(b); this.waypoint = { id: b.id, name: b.name, x: d.x, z: d.z, side: b.door }; this.hud.toast(`Waypoint set: ${b.name}`); },
      onTravel: (b) => { this.panels.close(); this.fastTravel(b.id); },
    });
    this.panels.current.onClose = () => this._setOverlay(false);
  }

  // ---------------------------------------------------------------- interaction
  _findTarget() {
    const p = this.player.pos, f = this.player.forward();
    if (this.inside) {
      if (this.theatreSeat) return { kind: 'spot', spot: { kind: 'stand' }, label: 'Stand up', sub: 'Walk around or leave' };
      const s = this.inside.nearest(p);
      return s ? { kind: 'spot', spot: s, label: s.label, sub: s.sub } : null;
    }
    if (this.driving) return { kind: 'exit-car', label: 'Get out of the car', sub: this.car.kmh > 7 ? 'slow down first' : 'AccoFinTra company car' };
    let best = null, bestScore = Infinity;
    if (this.car) { const dc = Math.hypot(this.car.pos.x - p.x, this.car.pos.z - p.z); if (dc < 3.4) { best = { kind: 'car', label: 'Drive your car', sub: 'AccoFinTra company car · free to use' }; bestScore = dc - 0.5; } }
    for (const n of this.npcs.npcs) {
      if (n.onDuty) continue; // working at their counter inside
      const dx = n.pos.x - p.x, dz = n.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d > INTERACT.npcRange) continue;
      const facing = (dx * f.x + dz * f.z) / (d || 1);
      const score = d - facing * 0.8 - (n.keyNpc ? 0.6 : 0);
      if (score < bestScore) { bestScore = score; best = { kind: 'npc', npc: n, label: n.keyNpc ? `Talk to ${n.def.name}` : 'Say hello', sub: n.keyNpc ? n.def.role : 'Resident' }; }
    }
    for (const s of this.city.spots || []) {
      const dist = Math.hypot(s.x - p.x, s.z - p.z);
      if (dist < 1.9 && dist - 0.5 < bestScore) { bestScore = dist - 0.5; best = { kind: 'spot', spot: s, label: s.label, sub: s.sub }; }
    }
    for (const d of this.city.doors) {
      const dist = Math.hypot(d.x - p.x, d.z - p.z);
      if (dist > INTERACT.doorRange) continue;
      const score = dist < 1.6 ? dist - 1.5 : dist + 0.3; // standing on the door ring always means "enter"
      if (!d.building) continue;
      if (score < bestScore) { bestScore = score; best = { kind: 'door', door: d, label: d.building.interior === 'home' ? 'Go inside your home' : `Enter ${d.building.name}`, sub: this._doorSub(d.building) }; }
    }
    return best;
  }

  _interact(t) {
    this._tutorialEvent('interact');
    if (t.kind === 'spot') return this._spot(t.spot);
    if (t.kind === 'car') return this._enterCar();
    if (t.kind === 'exit-car') return this._exitCar();
    if (t.kind === 'npc') {
      const n = t.npc;
      if (!n.keyNpc) { this.hud.toast(`Resident: “${n.def.line}”`, { ms: 4500 }); return; }
      n.startTalk();
      this.player.faceTowards(n.pos.x, n.pos.z);
      if (!this.state.talkedTo.includes(n.def.id)) this.state.talkedTo.push(n.def.id);
      const tree = n.def.dialogue ? DIALOGUES[n.def.dialogue] : buildAgentTree(n.def.id);
      this._openDialogue(tree, { name: n.def.name, role: n.def.hasName ? n.def.role : 'Origin helper', color: n.def.look.shirt }, () => n.endTalk(), n.def.id);
    } else {
      const b = t.door.building;
      if (!this.state.visited.includes(b.id)) { this.state.visited.push(b.id); this._persist(); }
      if (this.waypoint?.id === b.id) this.waypoint = null;
      if (b.interior) this.enterInterior(b.interior); else this.openBuilding(b);
    }
  }

  openBuilding(b, startTab = 0) {
    this._setOverlay(true);
    this.panels.building(b, {
      svcCtx: this._svcCtx(),
      startTab,
      helpers: b.counter ? (b.staffId ? [npcById[b.staffId]] : []) : KEY_NPCS.filter((h) => h.office === b.id),
      onFindHelper: (id) => (b.counter ? this.talkTo(id) : this._findNpc(id)),
      onTalkDesk: (bb) => { const tree = DIALOGUES[bb.desk]; this._openDialogue(tree, tree.speaker, null); },
      onClose: () => { if (!this.dialogue.open) this._setOverlay(false); },
    });
  }

  // ---------------------------------------------------------------- interiors
  enterInterior(key, where = 'street', dir = 0) {
    const prevInside = this.inside;
    const it = (this.interiors[key] ||= key.startsWith('theatre:') ? new CinemaHall(key.slice(8), { environment: this.envMap }) : new Interior(key, { environment: this.envMap, market: this.market, lowDetail: this.state.settings.graphics === 'low' }));
    this.inside = it;
    this.player.scene = it.scene; it.scene.add(this.player.object);
    this.player.collision = it.collision; this.cam.collision = it.collision;
    if (!prevInside) this._camDist = this.cam.targetDistance;
    const sp = it.spawnAt ? it.spawnAt(where) : it.spawn;
    this.player.place(sp.x, sp.z, sp.yaw);
    this.cam.targetDistance = 4.4; this.cam.pitch = 0.2; this.cam.snapBehind(sp.yaw);
    this.hud.setInside(it.def.title);
    this.hud.setSpeed(null);
    if (key === 'home' && it.setGarageVehicle) it.setGarageVehicle(this.car?.atHome() ? companyCarMesh() : null);
    if (it.isTheatre) this._startFilm(it);
    else if (key === 'home') this.hud.toast('Welcome home. Your laptop, TV, kitchen, wardrobe and bed are here.', { gold: true, ms: 5000 });
    else this.hud.toast(this._enterText(key, it), { gold: true, ms: 6500 });
    if (prevInside && prevInside !== it && (prevInside.key === 'mall' || prevInside.key === 'cinema')) this.clearTryOn();
    this._tutorialEvent('enter', 0, it.building?.id || key);
  }

  exitInterior() {
    const it = this.inside; if (!it) return;
    if (it === this.interiors.home) setTimeout(() => this._tutorialEvent('leave-home'), 0);
    if (it.isTheatre) {
      // leaving a screen: back into the Cineplex lobby, by that screen's door
      if (this.theatreSeat) this._standUp();
      it.stop(); this._theatreUi(null);
      this.inside = null;
      this.enterInterior('cinema');
      const door = this.inside.screenDoors?.[it.film.id];
      if (door) { this.player.place(door.x, door.z + 1.2, 0); this.cam.snapBehind(0); }
      return;
    }
    if (it.key === 'cinema') return this.enterInterior('mall', 'escalator'); // Level 2 of the mall: out is down the escalator
    this.clearTryOn();
    this.inside = null;
    this.player.scene = this.scene; this.scene.add(this.player.object);
    this.player.collision = this.collision; this.cam.collision = this.collision;
    const d = doorPoint(it.building, 2.4);
    this.player.place(d.x, d.z, d.face + Math.PI);
    this.cam.targetDistance = this._camDist || 7.5; this.cam.snapBehind(d.face + Math.PI);
    this.hud.setInside(null);
    this._persist();
  }

  // ---------------------------------------------------------------- Cineplex screens
  _theatreSpot(s) {
    const it = this.inside;
    if (s.kind === 'theatre') {
      const m = filmById[s.film], held = (this.state.cinema ||= { tickets: {} }).tickets;
      if (held[m.id] !== this.fin.date) {
        this.hud.toast((m.price[0] ? `You need a ticket for ${m.title} (from ₹${m.price[0]}). Buy one at the Box Office.` : `You need a ticket for ${m.title}. Tickets are free at the Box Office.`), { ms: 5000 });
        const c = it.counters?.find((x) => x.def.id === 'cine-tickets');
        if (c) { this.player.faceTowards(c.spot?.x ?? 0, c.spot?.z ?? 0); }
        return true;
      }
      audioContext()?.resume?.(); // unlock sound inside this tap
      this.enterInterior(`theatre:${m.id}`);
      return true;
    }
    if (s.kind === 'seat') {
      const seat = new THREE.Group(); seat.position.set(s.seat.x, 0, s.seat.z); seat.rotation.y = Math.PI; it.scene.add(seat);
      this.player.seatIn(seat, { x: 0, y: 0.5, z: 0.05, pose: 'sit' });
      this.player.pos.x = s.seat.x; this.player.pos.z = s.seat.z; this.player.yaw = Math.PI;
      this.theatreSeat = seat;
      this.cam.firstPerson = 1.15; this.player.object.visible = false; this.cam.pitch = -0.3; this.cam.snapBehind(Math.PI);
      this.hud.toast('Enjoy the show! Look around freely. Tap STAND (or press E) to get up.', { ms: 3500 });
      return true;
    }
    if (s.kind === 'stand') { this._standUp(); return true; }
    return false;
  }

  _standUp() {
    const seat = this.theatreSeat; if (!seat) return;
    this.theatreSeat = null; this.cam.firstPerson = 0; this.cam.pitch = 0.2;
    this.player.standUp(); this.player.object.visible = true;
    this.player.place(seat.position.x, seat.position.z + 0.95, Math.PI);
    seat.parent?.remove(seat);
    this.cam.targetDistance = 4.4;
  }

  _startFilm(it) {
    it.onError = (msg) => { this._theatreUi(it); this.hud.toast(msg, { ms: 8000 }); };
    const p = it.start();
    this.missions?.event({ kind: 'film', id: it.film?.id });
    it.setMuted(!!this.state.cinemaMuted);
    this._theatreUi(it);
    const fail = (e) => { if (e && e.name === 'NotAllowedError') this._theatreUi(it, true); };
    if (p && p.catch) p.catch(fail);
    this.hud.toast(`Screen ${it.screenNo} · ${it.film.title}. Walk anywhere and sit in any free seat.`, { gold: true, ms: 6000 });
  }

  /** Mute toggle while in a screen, and a "tap to start" button if the browser blocked playback. */
  _theatreUi(it, blocked = false) {
    this._thUi?.remove(); this._thUi = null;
    if (!it) return;
    const ui = el(`<div class="theatre-ui">${blocked ? '<button class="fw-btn primary" data-play>▶ Tap to start the film with sound</button>' : ''}<button class="glass icon-btn" data-mute aria-label="Mute">${this.state.cinemaMuted ? '🔇' : '🔊'}</button></div>`);
    ui.querySelector('[data-mute]').addEventListener('click', () => { this.state.cinemaMuted = !this.state.cinemaMuted; it.setMuted(this.state.cinemaMuted); ui.querySelector('[data-mute]').textContent = this.state.cinemaMuted ? '🔇' : '🔊'; this._persist(); });
    ui.querySelector('[data-play]')?.addEventListener('click', () => { audioContext()?.resume?.(); it.video.play().then(() => this._theatreUi(it)).catch((e) => this.hud.toast(e && e.name === 'NotAllowedError' ? 'The browser is still blocking sound. Tap the screen once, then try again.' : `The trailer could not load (${it.film.clip}). Keep the "trailers" folder next to index.html.`, { ms: 7000 })); });
    this.hudRoot.appendChild(ui); this._thUi = ui;
  }

  /** Reception desk: every counter in the building with where it is, and a button that walks you straight there. */
  _reception(it) {
    const rows = it.counters.map((c) => `<div class="rc-row"><span class="rc-n">${c.number}</span><div class="rc-t"><b>${esc(c.def.name)}</b><div class="small muted">${esc(it.where(c))}</div></div><button class="fw-btn sm" data-n="${c.number}">Go</button></div>`).join('');
    const rcp = it.receptionist, day = this.hour >= 9 && this.hour < 18;
    const who = rcp ? (day ? rcp.day : rcp.night) : null;
    const greet = who ? `<div class="rc-greet"><b>${esc(who.name)}, ${esc(who.role)}:</b> ${esc(this._greeting())}, welcome to ${esc(it.building?.name || 'ORIGIN')}. Tell me what you need and I will point you to the right counter.</div>` : '';
    const inner = el(`<div><div class="panel-head"><div><div class="panel-title">Reception · who does what</div><div class="small muted">${esc(it.building?.name || '')} · ${it.counters.length} desks</div></div><button class="close-x" data-close aria-label="Close">✕</button></div>
      <div class="panel-body">${greet}<button class="fw-btn primary block" data-guide style="margin:.2rem 0 .6rem">Ask the Origin Guide</button><div class="rc-list">${rows}</div></div></div>`);
    inner.querySelector('[data-guide]').addEventListener('click', () => openGuide(this));
    inner.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => {
      const c = it.counters.find((x) => String(x.number) === b.dataset.n); if (!c) return;
      this.panels.close(); this.player.place(c.x, c.z, c.face); this.cam.snapBehind(c.face);
      this.hud.toast(`Counter ${c.number}: ${c.def.name}. Press ${this.input.touch ? 'TALK' : 'E'} to use the desk.`, { gold: true, ms: 4000 });
    }));
    this.panels.custom(inner);
  }

  _greeting() { const h = this.hour; return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }

  _spot(s) {
    const it = this.inside;
    if (this._theatreSpot(s)) return;
    if (s.kind === 'exit') return this.exitInterior();
    if (s.kind === 'floor') return this.enterInterior(s.to, 'escalator');
    if (s.kind === 'item') return openShowpiece(this, s.item, this._shopHours(s.store));
    if (s.kind === 'counter') {
      const c = s.counter;
      const hrs = this.hoursOff ? { open: true } : counterOpen(it.key, it.building?.id, c.def.id, this.hour, this.fin.date); // hoursOff: automated tests only
      if (!hrs.open) return this.hud.toast(`${c.def.name} is closed now: ${hrs.why}. ${hrs.text || ''}`, { ms: 6500 });
      if (it.building?.id === 'stock-exchange' && !this.fin.marketOpen()) this.hud.toast('The market is closed now. Orders you place wait as after-market orders and run at 9:15 am on the next trading day.', { ms: 6000 });
      const token = it.issueToken(c), who = it.serving(c, this.hour);
      const b = it.counterPanel(c, this.hour); b.staffId = who ? who.id : null;
      this.player.faceTowards(c.x - Math.sin(c.face) * 2, c.z - Math.cos(c.face) * 2);
      if (c.def.helper && !who) this.hud.toast(`${c.def.helper.name}: ${c.def.helper.tip}`, { gold: true, ms: 7000 });
      else if (c.def.cabin) this.hud.toast(who ? `${who.name} welcomes you into the cabin.` : 'The assistant is covering the cabin after office hours.', { ms: 3500 });
      else this.hud.toast(`Token ${token}: please go to counter ${c.number}. ${who ? `${who.name} will help you.` : 'The desk team will help you.'}`, { ms: 3500 });
      return this.openBuilding(b);
    }
    if (s.kind === 'reception') return this._reception(it);
    switch (s.action) {
      case 'laptop': this._tutorialEvent('laptop'); return this.openPortfolio();
      case 'wardrobe': return this.openPhone('avatar');
      case 'tv': return this.openBuilding({ id: 'tv', name: 'Origin Business · Live', blurb: 'Simulated market news and prices on your TV.', services: ['market-board', 'results'] });
      case 'fridge': this.hud.toast('A cold mango lassi. Cooking at home is one of the easiest ways to save money.'); return this.openBuilding({ id: 'home-kitchen', name: 'Kitchen · groceries and bills', blurb: 'Order groceries online and pay your monthly bills from home.', services: ['supermart'] });
      case 'bed': {
        this.state.clockHour = 7; this.clock.t = 0; this._advanceSim(1);
        return this.hud.toast(`Good morning! A new day: ${this.fin.date}.`, { gold: true });
      }
      case 'bell': ringBell(audioContext(), { strikes: 3, volume: this.state.cinemaMuted ? 0 : 0.5 }); return this.hud.toast(this.fin.marketOpen() ? 'Ding! The market is open (9:15 am to 3:30 pm).' : 'Ding! The market is closed now. It opens at 9:15 am on weekdays.', { gold: true });
      case 'about': return openAbout(this, { onDemo: () => this.showDemo() });
      case 'token': { const c = it.counters.find((x) => !x.def.cabin); const tk = c ? it.issueToken(c) : 'B-000'; return this.hud.toast(`Your token: ${tk}. Watch the token board, then go to the counter it shows. Tokens keep queues fair.`, { gold: true, ms: 5500 }); }
      case 'atm': return this.openBuilding({ id: 'bank-atm', name: 'Origin Bank ATM', blurb: 'Open 24 hours. Balance, mini statement, ATM fees and PIN safety.', services: ['atm'] });
      case 'formulas': return this.openBuilding({ id: 'formulas', name: 'Origin Calculator Centre · Formula wall', blurb: 'Every calculator in the city with its formula. Simulated, educational, not financial advice.', services: ['all-calcs'] });
      case 'board': return this.openBuilding({ id: 'board', name: 'Origin Stock Exchange · Market board', blurb: 'Live simulated prices for every listed company and ETF.', services: ['market-board'] });
      default: return undefined;
    }
  }

  // ---------------------------------------------------------------- opening hours, clock, bell
  _shopHours(storeId) { const it = this.inside; if (this.hoursOff) return { open: true }; return counterOpen(it?.key || 'mall', 'mall', storeId, this.hour, this.fin.date); }

  _doorSub(b) {
    if (!b.interior) return 'Open now';
    if (b.interior === 'home') return 'Walk in';
    if (!HOURS[b.id] || b.id === 'accofintra-hq' || b.id === 'stock-exchange') return b.id === 'stock-exchange' ? (this.fin.marketOpen() ? 'Market open' : 'Market closed · after-market orders only') : 'Walk in';
    const o = isOpen(b.id, this.hour, this.fin.date);
    return o.open ? 'Open now' : `Closed · ${o.why}`;
  }

  _enterText(key, it) {
    const act = this.input.touch ? 'TALK' : 'E';
    if (key === 'mall') { const o = isOpen('mall', this.hour, this.fin.date); return `ORIGIN Mall, ground floor. Walk into the Volt, Swarna and Trendline showrooms to look at and try things; the escalator on the left goes up to the Cineplex.${o.open ? '' : ` Shops are closed now (${o.why}); the ATM works 24 hours.`}`; }
    if (key === 'cinema') { const o = isOpen('cinema', this.hour, this.fin.date); return `Level 2: Cineplex Origin.${o.open ? '' : ` The Cineplex is closed now (${o.why}).`} The escalator by the posters goes back down.`; }
    const b = it.building; const o = b && HOURS[b.id] && b.id !== 'accofintra-hq' && b.id !== 'stock-exchange' ? isOpen(b.id, this.hour, this.fin.date) : { open: true };
    if (!o.open) return `${it.def.title} is closed now (${o.why}). ${o.text || ''}`;
    if (b?.id === 'stock-exchange') return `${it.def.title}. ${this.fin.marketOpen() ? 'The market is open until 3:30 pm.' : 'The market is closed: orders wait as after-market orders.'} Walk to a counter and press ${act}.`;
    return `${it.def.title}. Walk to a counter and press ${act}. Agents serve 9 am to 6 pm; the desk team covers other hours.`;
  }

  _clockText() {
    const h = this.hour, m = Math.floor(h * 60);
    if (m === this._clockMin && this.fin.date === this._clockDate) return null;
    this._clockMin = m; this._clockDate = this.fin.date;
    return `${fmtHour(Math.floor(h) + Math.floor((h % 1) * 60) / 60)} · ${dayName(this.fin.date).slice(0, 3)} · ${this.fin.marketOpen() ? 'Market open' : 'Market closed'}`;
  }

  /** The opening and closing bell at the exchange, heard inside the hall or nearby on the street. */
  _autoBell(h) {
    const prev = this._bellHour ?? h; this._bellHour = h;
    const crossed = (t) => prev < t && h >= t;
    const wd = new Date(`${this.fin.date}T00:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6 || !(crossed(9.25) || crossed(15.5))) return;
    const ex = buildingById['stock-exchange'];
    const near = this.inside ? this.inside.building?.id === 'stock-exchange' : Math.hypot(this.player.pos.x - ex.x, this.player.pos.z - ex.z) < 70;
    const opening = crossed(9.25);
    if (near) ringBell(audioContext(), { strikes: opening ? 4 : 3, volume: this.state.cinemaMuted ? 0 : 0.45 });
    this.hud.toast(opening ? 'Ding! The opening bell: the Origin Stock Exchange is open until 3:30 pm.' : 'Ding! The closing bell: the market is closed. Orders now wait for 9:15 am on the next trading day.', { gold: true, ms: 5000 });
  }

  // ---------------------------------------------------------------- showroom try-on
  tryOn(it) {
    if (it.kind === 'gadget' || it.kind === 'watch') return openDeviceDemo(this, it);
    this.clearTryOn(it.kind !== 'cloth');
    if (it.kind === 'cloth') {
      this.player.setLook({ ...this.computeLook(), top: it.cloth, shirt: it.color, outer: it.color, ...(it.cloth === 'saree' ? { pants: it.color } : {}) });
      this._tryOn = { kind: 'cloth', id: it.id };
    } else if (it.kind === 'gold') {
      const c = this.player.char, gm = new THREE.MeshStandardMaterial({ color: 0xe8b84a, metalness: 1, roughness: 0.22 });
      const parts = [];
      const put = (parent, mesh, x, y, z, rx = 0) => { mesh.position.set(x, y, z); mesh.rotation.x = rx; parent.add(mesh); parts.push(mesh); };
      if (it.id === 'gold-chain') { put(c.body, new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 8, 32), gm), 0, 1.52, 0.03, Math.PI / 2.3); put(c.body, new THREE.Mesh(new THREE.OctahedronGeometry(0.035), gm), 0, 1.4, 0.17); }
      if (it.id === 'gold-bangles') for (const sh of [c.shL, c.shR]) for (const dy of [0, 0.05]) put(sh, new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.016, 8, 24), gm), 0, -0.56 - dy, 0, Math.PI / 2);
      if (it.id === 'gold-ring') put(c.shR, new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 8, 24), gm), 0, -0.68, 0, Math.PI / 2);
      if (it.id === 'gold-earrings') for (const x of [-0.16, 0.16]) put(c.head || c.body, new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), gm), x, c.head ? -0.05 : 1.78, 0);
      this._tryOn = { kind: 'gold', id: it.id, parts };
    }
    // turn round to face the shop door and bring the camera in front, so you see yourself
    this.player.place(this.player.pos.x, this.player.pos.z, 0); this.cam.targetDistance = 3.8; this.cam.pitch = 0.12; this.cam.snapBehind(Math.PI);
    this.hud.toast(`Trying on: ${it.name}. Walk around and take a look. It comes off when you leave the mall, or tap Try again on another piece.`, { gold: true, ms: 6000 });
  }

  clearTryOn(restore = true) {
    const t = this._tryOn; if (!t) return;
    this._tryOn = null;
    if (t.kind === 'gold') for (const m of t.parts) { m.parent?.remove(m); m.geometry.dispose(); }
    if (t.kind === 'cloth' && restore) this.applyAvatar();
  }

  // ---------------------------------------------------------------- the AccoFinTra company car
  _enterCar() {
    if (this.inside || !this.car) return;
    this.driving = true; this.car.occupied = true;
    this.player.seatIn(this.car.mesh, CAR_SEAT);
    this._camDistWalk = this.cam.targetDistance; this.cam.targetDistance = 10; this.cam.pitch = 0.32; this.cam.snapBehind(this.car.heading);
    this.hud.toast(this.input.touch ? 'Joystick up to drive, down to brake or reverse, left and right to steer. JUMP is the handbrake. TALK to get out.' : 'W to drive, S to brake or reverse, A and D to steer, Space for the handbrake. E to get out. Keep left.', { gold: true, ms: 6000 });
    this.hud.setSpeed(0);
  }
  _exitCar() {
    if (!this.driving) return;
    if (this.car.kmh > 7) { this.hud.toast('Slow down before getting out.'); return; }
    this.car.speed = 0; this.driving = false; this.car.occupied = false;
    const p = this.car.exitPoint();
    this.player.standUp(); this.player.place(p.x, p.z, this.car.heading);
    this.cam.targetDistance = this._camDistWalk || 7.5; this.cam.snapBehind(this.car.heading);
    this.hud.setSpeed(null); this._persist();
  }
  carStatus() { return { has: !!this.car, driving: !!this.driving, inGarage: !!this.car?.atHome() }; }
  /** Phone "Call my car here": park it beside the player on a free spot. */
  callCar() {
    if (!this.car || this.driving) return;
    if (this.inside) { this.hud.toast('Step outside first, then call your car.'); return; }
    const p = this.player.pos, f = this.player.forward(), right = { x: -f.z, z: f.x };
    for (const [a, b] of [[3, 0], [-3, 0], [0, 4], [3, 3], [-3, 3], [0, -4], [5, 0], [-5, 0]]) {
      const x = p.x + right.x * a + f.x * b, z = p.z + right.z * a + f.z * b, h = this.player.yaw;
      const ok = [-1.2, 0, 1.2].every((k) => !this.collision.blocked(x + Math.sin(h) * k, z + Math.cos(h) * k, 1.0));
      if (ok) { this.car.parkAt(x, z, h); this._persist(); this.hud.toast('Your AccoFinTra car is here. Walk up and press ' + (this.input.touch ? 'TALK' : 'E') + ' to drive.', { gold: true }); return; }
    }
    this.hud.toast('No free space right here. Step onto a road or an open pavement and call again.');
  }
  sendCarHome() { if (!this.car || this.driving) return; const h = this.car.home; this.car.parkAt(h.x, h.z, h.heading); this._persist(); this.hud.toast('Your car is parked at home.'); }

  /** Origin Guide "Take me there": to a building, a floor and a counter. */
  guideGo(go) {
    if (!go) return;
    const b = buildingById[go.place]; if (!b) return;
    this.panels.open && this.panels.close();
    if (!go.counter || !b.interior) return this.fastTravel(b.id);
    if (this.theatreSeat) this._standUp();
    if (this.inside?.isTheatre) this.exitInterior();
    const key = go.floor || b.interior;
    for (let k = 0; k < 3 && this.inside && this.inside.building?.id !== b.id; k++) this.exitInterior();
    if (this.inside && this.inside.key !== key) this.enterInterior(key, 'escalator');
    if (!this.inside) { this.fastTravel(b.id, { quiet: true }); this.enterInterior(key, key === b.interior ? 'street' : 'escalator'); }
    const c = this.inside?.counters?.find((x) => x.def.id === go.counter);
    if (!c) return;
    this.player.place(c.x, c.z, c.face); this.cam.snapBehind(c.face);
    this.hud.toast(`You are at counter ${c.number}: ${c.def.name}. Press ${this.input.touch ? 'TALK' : 'E'} to use the desk.`, { gold: true, ms: 5000 });
  }

  talkTo(id) {
    const def = npcById[id]; if (!def) return;
    const tree = def.dialogue ? DIALOGUES[def.dialogue] : buildAgentTree(def.id);
    this._openDialogue(tree, { name: def.name, role: def.hasName ? def.role : 'Origin helper', color: def.look.shirt }, null, def.id);
  }

  _svcCtx() {
    return {
      fin: this.fin,
      game: this,
      onService: (id) => this.missions?.event({ kind: 'service', id }),
      isUnlocked: (id) => this.missions?.isUnlocked(id) ?? true,
      level: () => this.missions?.level ?? 1,
      wear: (wid) => this.wear(wid),
      activeCar: () => null,
      useCar: () => {},
      journal: () => this.state.journal,
      playerName: () => this.profile?.name || this.state.name,
      carNear: () => false,
      changed: (msg) => { if (msg) this.hud.toast(msg); this._walletHud(); this._saveFinance(); },
      error: (msg) => this.hud.toast(msg, { ms: 4500 }),
    };
  }

  // ---------------------------------------------------------------- phone, avatar, garage
  openPhone(app = null) {
    if (this.overlayOpen) return;
    this._setOverlay(true);
    this._phoneCamYaw = null;
    openPhone(this.panels, this, app);
  }
  onPhoneClosed() { this._setOverlay(false); this._phoneCamYaw = null; }
  onPhoneApp(app) {
    this.panels.current?.back.classList.toggle('side', app === 'avatar');
    if (app === 'avatar') { this._phoneCamYaw = this.player.yaw; this.cam.targetDistance = 6; }
    else if (this._phoneCamYaw !== null) { this._phoneCamYaw = null; this.cam.targetDistance = 7.5; }
  }
  clockText() { const h = this.hour; return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`; }
  /** Fast travel: step out of wherever you are and arrive at a building's door. */
  fastTravel(buildingId, { quiet = false } = {}) {
    const b = buildingById[buildingId]; if (!b) return;
    if (this.driving) { this.car.speed = 0; this.driving = false; this.car.occupied = false; this.player.standUp(); this.hud.setSpeed(null); }
    if (this.theatreSeat) this._standUp();
    if (this.inside?.isTheatre) this.exitInterior(); // a screen exits into the Cineplex lobby first
    if (this.inside) this.exitInterior();
    const d = doorPoint(b, 4.5);
    this.player.place(d.x, d.z, d.face); // facing the entrance, a few steps away
    this.cam.snapBehind(d.face);
    if (this.waypoint?.id === b.id || this.waypoint?.tour) this.waypoint = null;
    if (!quiet) this.hud.toast(`You are at ${b.name}. Press ${this.input.touch ? 'ENTER' : 'E'} at the glowing door to go in.`, { gold: true, ms: 4500 });
    this._persist();
  }
  goTo(buildingId) { const b = buildingById[buildingId]; if (!b) return; const d = doorPoint(b); this.waypoint = { id: b.id, name: b.name, x: d.x, z: d.z, side: b.door }; this.hud.toast(`Waypoint set: ${b.name}`); }
  findNpc(id) { this._findNpc(id); }
  callNpc(id) {
    const n = this.npcs.byId(id); if (!n) return;
    const tree = n.def.dialogue ? DIALOGUES[n.def.dialogue] : buildAgentTree(n.def.id);
    this._openDialogue(tree, { name: n.def.name, role: `${n.def.hasName ? n.def.role : 'Origin helper'} · on call`, color: n.def.look.shirt }, null, n.def.id);
  }

  computeLook() {
    const a = this.state.avatar, eq = a.equipped || {}, look = { ...DEFAULT_LOOK, skin: a.skin, hair: a.hair, hairStyle: a.hairStyle, body: a.body || 'm', build: a.build || 'average', height: a.height || 1, facial: a.facial || 'none', accs: [] };
    const item = (slot) => { const w = this.fin?.wardrobe.find((x) => x.id === eq[slot]); return w ? { w, it: clothById[w.itemId] } : null; };
    const top = item('top');
    if (top) { look.top = top.it.style; if (top.it.outer) { look.outer = top.w.color; look.shirt = top.it.style === 'saree' ? top.w.color : 0xf2f2ee; } else look.shirt = top.w.color; if (top.it.style === 'suit') look.pants = top.w.color; }
    const bottom = item('bottom'); if (bottom && !(top && top.it.style === 'saree')) look.pants = bottom.w.color;
    const shoes = item('shoes'); if (shoes) look.shoes = shoes.w.color;
    for (const acc of ['cap', 'glasses', 'watch', 'bag']) { const x = item(acc); if (x) { look.accs.push(acc); if (acc === 'cap') look.cap = x.w.color; if (acc === 'bag') look.bag = x.w.color; } }
    return look;
  }
  applyAvatar() { this.player.setLook(this.computeLook()); this._persist(); }
  wear(wid, toggle = false) {
    const w = this.fin.wardrobe.find((x) => x.id === wid); if (!w) return;
    const it = clothById[w.itemId], slot = it.kind === 'acc' ? it.style : it.kind;
    const eq = this.state.avatar.equipped;
    if (toggle && eq[slot] === wid) delete eq[slot]; else eq[slot] = wid;
    this.applyAvatar();
  }
  updatePhoneBadge() { this.hud?.setBadge(this.state.messages.filter((m) => !m.read).length); }
  _msg(from, text, extra = {}) {
    this.state.messages.push({ id: `M${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, from, text, date: this.fin.date, read: false, ...extra });
    if (this.state.messages.length > 60) this.state.messages.splice(0, this.state.messages.length - 60);
  }
  _phoneMessages(news = []) {
    const fresh = this.fin.ledger.filter((e) => e.id > this._lastLedgerSeen);
    if (fresh.length) this._lastLedgerSeen = fresh[fresh.length - 1].id;
    const groups = {};
    for (const e of fresh) (groups[e.type] ||= []).push(e);
    const say = (type, from, one, many) => { const g = groups[type]; if (g) this._msg(from, g.length === 1 ? one(g[0]) : many(g)); };
    say('sip', 'sip-coach', (e) => `Your SIP of ${formatINR(-e.amount)} into ${e.name} went through on ${e.date}.`, (g) => `${g.length} SIP instalments went through, ${formatINR(g.reduce((t, e) => t - e.amount, 0))} invested in total.`);
    say('sip-failed', 'sip-coach', () => 'A SIP instalment failed: not enough balance in your wallet.', (g) => `${g.length} SIP instalments failed for lack of balance.`);
    say('emi', 'loan-officer', (e) => `EMI of ${formatINR(-e.amount)} paid. ${e.note || ''}`, (g) => `${g.length} EMIs paid, ${formatINR(g.reduce((t, e) => t - e.amount, 0))} in total.`);
    say('emi-missed', 'loan-officer', () => 'You missed an EMI. Interest and a late fee were added. Top up your wallet!', (g) => `You missed ${g.length} EMIs. That hurts your credit score in real life.`);
    say('fd-mature', 'deposits-officer', (e) => `Your fixed deposit matured: ${formatINR(e.amount)} credited.`, (g) => `${g.length} FDs matured.`);
    say('rd-mature', 'deposits-officer', (e) => `Your recurring deposit matured: ${formatINR(e.amount)} credited.`, (g) => `${g.length} RDs matured.`);
    say('interest', 'deposits-officer', (e) => `Savings interest of ${formatINR(e.amount)} credited.`, (g) => `Savings interest credited ${g.length} times.`);
    say('scss-interest', 'savings-agent', (e) => `SCSS interest of ${formatINR(e.amount)} paid to your wallet.`, (g) => `${g.length} SCSS interest payouts received.`);
    say('ppf-interest', 'savings-agent', (e) => `${e.name}. ${e.note}`, (g) => `PPF interest credited ${g.length} times.`);
    say('nsc-mature', 'savings-agent', (e) => `Your NSC matured: ${formatINR(e.amount)} credited.`, (g) => `${g.length} NSCs matured.`);
    say('car-cost', 'budget-coach', (e) => `${e.name}: ${formatINR(-e.amount)}. Cars cost money every month.`, (g) => `Vehicle costs this period: ${formatINR(g.reduce((t, e) => t - e.amount, 0))} across ${g.length} bills.`);
    say('car-cost-missed', 'budget-coach', () => 'A vehicle bill could not be paid. Running costs do not stop when money runs out.', (g) => `${g.length} vehicle bills went unpaid.`);
    const big = news.filter((n) => n.kind === 'market' || Math.abs(n.move) >= 0.06);
    if (big.length) this._msg('reporter', `${big[big.length - 1].text} (${(big[big.length - 1].move * 100).toFixed(1)}%, simulated).${big.length > 1 ? ` Plus ${big.length - 1} more big ${big.length === 2 ? "story" : "stories"}.` : ''}`);
    // Now and then, a scam text to spot
    if (Math.random() < Math.min(0.5, (fresh.length ? 0.12 : 0.06) * Math.max(1, Math.log2(news.length + 2)))) {
      const s = SCAM_TEXTS[Math.floor(Math.random() * SCAM_TEXTS.length)];
      this._msg(null, s.text, { scam: true, sender: s.sender, why: s.why });
    }
    this.updatePhoneBadge();
  }
  scamAnswered(correct) {
    this.hud.toast(correct ? 'Scam reported. Nice catch!' : 'Ouch, that was a scam. Never open links in unexpected messages.', { gold: correct });
    if (correct && !this.state.journal.some((j) => j.id === 'scam-text')) this.state.journal.push({ id: 'scam-text', title: 'Spotting scam texts', summary: 'Unknown senders, urgency, links and requests for PIN or OTP are red flags. Report and delete; never click.', from: 'Your phone', at: new Date().toISOString() });
    this._persist();
  }

  // ---------------------------------------------------------------- Scam Shield
  /** Count play time; when it is time, ring the phone with a scam call (never over an open panel or a film). */
  _scamTick(dt) {
    if (!this.scams || this._ringing || !this.state.welcomed || !this.input.enabled || this.overlayOpen || this.panels.open || this.dialogue.open || this.theatreSeat) return;
    const cur = this.missions?.m.current, mission = cur?.id === 'scam', started = (this.missions?.m.done || []).includes('kyc');
    if (!mission && !started) return;
    if (this.scams.tick(dt, mission)) this.ringScam();
  }
  /** Ring the phone now (also used by "Take a practice call" in the Scam Shield app). */
  ringScam(script = null) {
    if (this._ringing) return;
    const s = script || this.scams.pick();
    this._ringing = ringBanner(this.hudRoot, s, {
      onAnswer: () => { this._ringing = null; this._scamCall(s); },
      onDecline: (timedOut) => { this._ringing = null; this._scamResult(s, { result: 'missed' }, 0); if (!timedOut) this.hud.toast('Call declined. Unknown callers can always leave a message.', { ms: 3000 }); },
    });
  }
  _scamCall(s) {
    if (this.overlayOpen) { this.ringScam(s); return; }
    this._setOverlay(true);
    callScreen(this.panels, s, {
      onPick: (c) => { const loss = c.result === 'lost' ? this.fin.scamLoss(c.loss || 0, s.caller) : 0; this._scamResult(s, c, loss); return { loss }; },
      onClose: () => { this._setOverlay(false); this._walletHud(); this._saveFinance(); },
    });
  }
  _scamResult(s, c, loss) {
    this.scams.record(s.id, c.result, loss, this.fin.date);
    this.state.scam = this.scams.serialize();
    if (c.result === 'caught' && !this.state.journal.some((j) => j.id === `scam-${s.id}`)) this.state.journal.push({ id: `scam-${s.id}`, title: `Scam spotted: ${s.caller}`, summary: s.flags[0], from: 'Scam Shield', at: new Date().toISOString() });
    this.missions?.event({ kind: 'scam', result: c.result, id: s.id });
    this.missions?._checkAch?.();
    this._persist();
  }

  openPortfolio() {
    if (this.overlayOpen) return;
    this._setOverlay(true);
    this.panels.portfolio({
      fin: this.fin,
      autoAdvance: () => this.state.settings.autoTime !== false,
      onToggleAuto: (v) => { this.state.settings.autoTime = v; this._persist(); },
      onAdvance: (days) => this._advanceSim(days),
      onClose: () => this._setOverlay(false),
    });
  }

  _advanceSim(days) {
    const news = this.fin.advance(days);
    this._lifeAlerts();
    drawTicker(this.city, this.market);
    this._walletHud();
    this._saveFinance();
    this._announce(news, days > 1);
    this.missions?.afterAdvance();
  }

  /** Salary, bills, card statements, life events: toast the latest and file them in the phone's Messages. */
  _lifeAlerts() {
    const ev = this.fin.takeEvents();
    if (!ev.length) return;
    for (const e of ev.slice(-6)) this._msg(null, e.text);
    this.updatePhoneBadge();
    const top = ev.filter((e) => e.kind !== 'info').slice(-2);
    (top.length ? top : ev.slice(-1)).forEach((e, i) => setTimeout(() => this.hud.toast(e.text, { gold: e.kind === 'good', ms: 5500 }), i * 1800));
  }

  /** The Market Reporter announces notable simulated news. */
  _announce(news, summary = false) {
    const big = news.filter((n) => n.kind === 'market' || Math.abs(n.move) >= 0.06);
    if (!big.length) return;
    const rep = npcById.reporter.name;
    if (summary && big.length > 1) this.hud.toast(`${rep}: ${big.length} big stories while time skipped. Latest: ${big[big.length - 1].text} (simulated)`, { gold: true, ms: 6000 });
    else this.hud.toast(`${rep}: ${big[big.length - 1].text} (simulated)`, { gold: true, ms: 6000 });
    const r = this.npcs.byId('reporter'); if (r?.bubble) { r.bubble.visible = true; setTimeout(() => { if (r.state !== 'chat') r.bubble.visible = false; }, 6000); }
  }

  newsText() {
    const n = this.market.news.slice(-3).reverse();
    if (!n.length) return 'No big stories yet today. Markets are calm. Remember, every headline in Origin is simulated.';
    return 'Latest simulated headlines: ' + n.map((x) => `${x.date}: ${x.text} (${x.move >= 0 ? '+' : ''}${(x.move * 100).toFixed(1)}%)`).join(' · ') + '. None of this is real news.';
  }

  _walletHud() {
    if (!this.hud || !this.fin) return;
    const s = this.fin.snapshot();
    this.hud.setWallet(this.fin.cash, s.netWorth, this.fin.date);
  }

  _saveFinance(now = false) {
    clearTimeout(this._finTimer);
    const write = () => storeSet(this.finKey, this.fin.serialize()).catch((e) => console.warn('finance save failed', e));
    if (now) write(); else this._finTimer = setTimeout(write, 1500);
  }

  _findNpc(id) {
    const n = this.npcs.byId(id);
    if (!n) return;
    this.dialogue.close();
    if (n.onDuty) {
      const ac = AGENT_COUNTER[id], b = buildingById[INTERIORS[ac.interior].building], d = doorPoint(b);
      this.waypoint = { id: b.id, name: b.name, x: d.x, z: d.z, side: b.door };
      this.hud.toast(`${n.def.name} is working at the ${ac.name} counter inside ${b.name}. Waypoint set.`);
      return;
    }
    this.waypoint = { id: `npc:${id}`, name: n.def.name, npc: n, x: n.pos.x, z: n.pos.z };
    this.hud.toast(`Following ${n.def.name}. Look for the gold beam.`);
  }

  _openDialogue(tree, speaker, onClose, agentId = null) {
    this._setOverlay(true);
    const h = this.hour;
    const greeting = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const names = Object.fromEntries(KEY_NPCS.map((n) => [n.id, n.name]));
    this.dialogue.show(tree, speaker, { firstName: this.profile.fullName.split(' ')[0], greeting, self: speaker.name, names, newsText: () => this.newsText() }, {
      agentId,
      onFind: (id) => this._findNpc(id),
      onService: (bid) => { const b = buildingById[bid]; if (!b) return; const d = doorPoint(b); this.waypoint = { id: b.id, name: b.name, x: d.x, z: d.z, side: b.door }; this.hud.toast(`Waypoint set: ${b.name}`); },
      onLearn: (l) => {
        if (this.state.journal.some((j) => j.id === l.id)) return false;
        this.state.journal.push({ id: l.id, title: l.title, summary: l.summary, from: speaker.name, at: new Date().toISOString() });
        this._persist();
        return true;
      },
      onClose: () => { onClose?.(); this._setOverlay(false); },
    });
  }

  // ---------------------------------------------------------------- demo and guided tour
  showDemo() {
    if (this.demoOpen) return;
    this.demoOpen = true; const was = this.input.enabled; this.input.enabled = false;
    showDemo(document.body, { touch: this.input.touch, onDone: () => { this.demoOpen = false; this.input.enabled = was || true; this._renderTutorial(); } });
  }

  restartTour() { this.state.tutorial = { done: false, step: 0 }; this._persist(); this.showDemo(); }

  _tourSteps() {
    const touch = this.input.touch, E = touch ? 'tap TALK' : 'press E';
    return [
      { text: touch ? 'Use the joystick on the left to walk around your home.' : 'Walk with W A S D. Hold Shift to run.' },
      { text: touch ? 'Drag on the right side of the screen to look around.' : 'Drag with the mouse to look around. Scroll to zoom.' },
      { text: `Walk to the desk and ${E} to open your laptop: your wallet, portfolio and net worth.` },
      { text: `Head out: walk to the front door and ${E} to step into the city.` },
    ];
  }

  _renderTutorial() {
    this.tutorialEl?.remove();
    const t = this.state.tutorial;
    if (t.done || this.demoOpen) return;
    const steps = this._tourSteps(), st = steps[t.step];
    if (!st) { t.done = true; return; }
    if (st.target && (!this.waypoint || this.waypoint.tour)) {
      const b = buildingById[st.target];
      if (b) { const d = doorPoint(b); this.waypoint = { id: b.id, name: b.name, x: d.x, z: d.z, side: b.door, tour: true }; }
    }
    this.tutorialEl = el(`<div class="glass tutorial"><span class="step">${t.step + 1}/${steps.length}</span><p>${esc(st.text)}</p><button class="tut-skip" aria-label="Skip the tour">Skip</button></div>`);
    this.tutorialEl.querySelector('.tut-skip').addEventListener('click', (e) => { e.stopPropagation(); t.done = true; this.tutorialEl.remove(); if (this.waypoint?.tour) this.waypoint = null; this._persist(); });
    this.hudRoot.appendChild(this.tutorialEl);
    this.tutorialAcc = 0;
  }

  _tutorialEvent(kind, amount = 0, info = null) {
    const t = this.state.tutorial;
    if (t.done || this.demoOpen) return;
    const steps = this._tourSteps();
    const advance = () => {
      if (this.waypoint?.tour) this.waypoint = null;
      t.step++;
      if (t.step >= steps.length) {
        t.done = true; this.tutorialEl?.remove();
        this.hud.toast('You are ready. Your first mission is on the left: tap "Show me where" and follow the blue route.', { gold: true, ms: 6500 });
        this._persist();
      } else { this._renderTutorial(); this._persist(); }
    };
    const st = steps[t.step];
    if (t.step === 0 && kind === 'move') { this.tutorialAcc += amount; if (this.tutorialAcc > 4) advance(); }
    else if (t.step === 1 && kind === 'look') { this.tutorialAcc += amount; if (this.tutorialAcc > 1.2) advance(); }
    else if (t.step === 2 && kind === 'laptop') advance();
    else if (t.step === 3 && kind === 'leave-home') advance();
    else if (st?.target && st.target !== 'cinema' && kind === 'enter' && info === st.target) advance();
    else if (st?.target === 'cinema' && kind === 'ticket') advance();
  }

  // ---------------------------------------------------------------- loop
  get hour() { return CLOCK.fixedHour ?? (this.state.clockHour + this.clock.t / CLOCK.realSecondsPerGameHour) % 24; }

  _frame() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000); // up to 100 ms so slow devices still run in real time
    this.last = now;
    this.clock.t += dt;
    const elapsed = now / 1000;

    this._scamTick(dt);
    const inp = this.input.read();
    if (this.dialogue.open) this.dialogue.handle(inp.pressed);
    else if (this.panels.open) this.panels.handle(inp.pressed);
    else {
      if (inp.pressed.has('pause')) this.openMenu();
      else if (inp.pressed.has('map')) this.openMap();
      else if (inp.pressed.has('journal')) this.openMenu('journal');
      else if (inp.pressed.has('portfolio')) this.openPortfolio();
      else if (inp.pressed.has('phone')) this.openPhone();
      // Esc while the mouse is captured only releases it (the browser handles that); next Esc opens the menu.
    }

    const prevDist = this.player.distanceWalked;
    if (this.theatreSeat) {
      this.cam.ignoreFoliage = false; // seated in a cinema: the camera looks around, the body stays put
    } else if (this.driving) {
      for (let k = 0, n = Math.ceil(dt / 0.034), h = dt / n; k < n; k++) this.car.update(h, inp, this.traffic?.cars || []);
      this.player.pos.x = this.car.pos.x; this.player.pos.z = this.car.pos.z; this.player.yaw = this.car.heading;
      if (Math.abs(this.car.speed) > 2 && !inp.lookDX && !inp.lookDY) { let d = this.car.heading + Math.PI - this.cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.cam.yaw += d * Math.min(1, dt * 2.2); }
      this.hud.setSpeed(this.car.kmh);
    } else {
      this.cam.ignoreFoliage = false;
      this.player.update(dt, inp, this.cam.yaw);
      if (this.car && !this.inside) for (const c of this.car.circles()) { const dx = this.player.pos.x - c.x, dz = this.player.pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + PLAYER.radius; if (d < m && d > 1e-4) { this.player.pos.x += dx / d * (m - d); this.player.pos.z += dz / d * (m - d); } }
      this.player._sync();
    }
    this._tutorialEvent('move', this.player.distanceWalked - prevDist);
    this._tutorialEvent('look', Math.abs(inp.lookDX) + Math.abs(inp.lookDY));
    if (this._phoneCamYaw !== null && this._phoneCamYaw !== undefined) { let d = this._phoneCamYaw - this.cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.cam.yaw += d * Math.min(1, dt * 4); }
    this.cam.update(dt, inp, { x: this.player.pos.x, y: this.player.y, z: this.player.pos.z });
    this.missions?.update();
    const hourNow = this.hour, duty = onDuty(hourNow);
    this.fin.clockHour = hourNow;
    this._autoBell(hourNow);
    if (this.fin.amo?.length && this.fin.marketOpen()) {
      const res = this.fin.executeAMO();
      if (res.length) { this._walletHud(); this._saveFinance(); this.hud.toast(`Market open: ${res.filter((r) => r.ok).length} after-market order${res.length > 1 ? 's' : ''} executed${res.some((r) => !r.ok) ? `, ${res.filter((r) => !r.ok).length} rejected` : ''}.`, { gold: true }); }
    }
    for (const n of this.npcs.npcs) n.onDuty = n.keyNpc && duty && !!AGENT_COUNTER[n.def.id];
    if (this.inside) this.inside.update(dt, hourNow, elapsed, this.camera);
    else this.npcs.update(dt, hourNow, this.player.pos, this.camera, Math.min(this.preset.cullRange, 70)); // people further than 70 m are a few pixels tall: skip drawing them

    // Interaction prompt
    const target = this.overlayOpen ? null : this._findTarget();
    this.target = target;
    this.hud.setPrompt(target);
    this.input.setInteractLabel(target ? ({ door: 'ENTER', spot: target.spot?.kind === 'exit' ? 'EXIT' : target.spot?.kind === 'seat' ? 'SIT' : target.spot?.kind === 'stand' ? 'STAND' : target.spot?.kind === 'theatre' ? 'ENTER' : target.spot?.kind === 'floor' ? 'GO' : target.spot?.kind === 'item' ? 'LOOK' : 'USE' }[target.kind] || 'TALK') : '');
    if (target && inp.pressed.has('interact')) this._interact(target);

    // World animation
    this.city.clockHour = hourNow;
    for (const fn of this.city.animated) fn(dt, elapsed);
    this.traffic?.update(dt, this.inside ? null : this.player.pos);
    if (this.state.settings.autoTime !== false) {
      this.simTimer += dt;
      if (this.simTimer > 20) { this.simTimer = 0; this._advanceSim(1); }
    }
    if (!this.inside) { this._dayNight(); this.sky.update(dt, this.camera.position, elapsed); }

    // Waypoint
    if (this.waypoint?.npc) { this.waypoint.x = this.waypoint.npc.pos.x; this.waypoint.z = this.waypoint.npc.pos.z; }
    if (this.waypoint && !this.inside) {
      const d = Math.hypot(this.waypoint.x - this.player.pos.x, this.waypoint.z - this.player.pos.z);
      this.beacon.visible = true; this.beacon.position.set(this.waypoint.x, 30, this.waypoint.z);
      this.gps.update(dt, this.player.pos, this.waypoint, elapsed);
      const left = Math.max(d, this.gps.length());
      this.hud.setWaypoint(`${this.waypoint.name} · ${left >= 1000 ? (left / 1000).toFixed(1) + ' km' : Math.round(left) + ' m'}`);
      if (d < (this.waypoint.npc ? 2.5 : 3)) { this.hud.toast(this.waypoint.npc ? `You found ${this.waypoint.name}. Press ${this.input.touch ? 'TALK' : 'E'} to talk.` : `Arrived at ${this.waypoint.name}`); this.waypoint = null; }
    } else if (!this.inside) { this.beacon.visible = false; this.hud.setWaypoint(null); this.gps.clear(); }

    this.hud.setClock(this.hour, this._clockText());
    if (!this.inside) this.hud.drawMinimap(dt, this.player, this._visibleNpcs(), this.waypoint, NO_CARS, this.cam.yaw, this.waypoint ? this.gps.route : null);
    // shadows are redrawn every other frame: half the shadow cost, no visible difference at walking speed
    const sm = this.renderer.shadowMap;
    if (sm.enabled) { sm.autoUpdate = false; this._shadowTick = ((this._shadowTick || 0) + 1) % 2; if (this._shadowTick === 0) sm.needsUpdate = true; }
    this.renderer.render(this.inside ? this.inside.scene : this.scene, this.camera);
    this._perf(dt);
  }

  _visibleNpcs() { const a = this._vn || (this._vn = []); a.length = 0; for (const n of this.npcs.npcs) if (!n.onDuty) a.push(n); return a; }

  _dayNight() {
    const h = this.hour;
    const ang = ((h - 6) / 12) * Math.PI;
    const sunY = Math.sin(ang);
    const day = THREE.MathUtils.clamp(sunY * 1.6 + 0.25, 0, 1);
    const dusk = THREE.MathUtils.clamp(1 - Math.abs(sunY) * 3.5, 0, 1) * (sunY > -0.3 ? 1 : 0);
    const sky = new THREE.Color(0x0b1424).lerp(new THREE.Color(0x9fc4e0), day).lerp(new THREE.Color(0xe39a5b), dusk * 0.45);
    this.scene.background.copy(sky); this.scene.fog.color.copy(sky);
    this.hemi.intensity = 0.35 + day * 0.75;
    this.sun.intensity = 0.15 + day * 1.45;
    this.sun.color.setHex(0xfff2dc).lerp(new THREE.Color(0xffb070), dusk * 0.6);
    const sx = Math.cos(ang) * 0.8, sy = Math.max(0.25, sunY), sz = 0.45;
    const p = this.player.pos;
    this.sun.position.set(p.x + sx * 70, sy * 70, p.z + sz * 70);
    this.sun.target.position.set(p.x, 0, p.z);
    const night = 1 - day;
    if (Math.abs((this._lastNight ?? -1) - night) > 0.01) {
      this._lastNight = night;
      for (const m of this.city.nightMats) m.emissiveIntensity = night * 0.85;
      this.city.lampMat.emissiveIntensity = night * 1.8;
    }
  }

  /** Phones get a sharper floor: small screens with high DPR look smeared below ~1.3x. */
  _applyPR(p) {
    const dpr = window.devicePixelRatio || 1;
    this.isPhone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const low = p === GRAPHICS_PRESETS.low;
    // phones: sharp enough for small high-DPR screens, but Low starts lighter and may step down further to hold 60 fps
    this.maxPR = this.isPhone ? Math.min(dpr, low ? 1.25 : Math.max(1.5, p.maxPixelRatio)) : Math.min(dpr, p.maxPixelRatio);
    this.pixelRatio = this.isPhone ? this.maxPR : this.maxPR * p.pixelScale;
    this.minPR = this.isPhone ? Math.min(this.maxPR, 0.85) : 0.55;
    this.renderer.setPixelRatio(this.pixelRatio);
  }

  /** Adaptive resolution: drop render scale when FPS stays low, recover when there is headroom. */
  _perf(dt) {
    const a = this.fpsAcc;
    a.t += dt; a.n++;
    if (a.t < 1) return;
    a.fps = Math.round(a.n / a.t); a.t = 0; a.n = 0;
    this.hud.setFps(a.fps, this.state.settings.showFps);
    if (document.hidden) return;
    // aim for 60 fps or more: step the render resolution down when below 50, back up when comfortably above 58
    if (a.fps < 50) { a.low++; a.high = 0; } else if (a.fps > 58) { a.high++; a.low = 0; } else { a.low = a.high = 0; }
    const target = this.isPhone ? this.maxPR : this.maxPR * this.preset.pixelScale;
    if (a.low >= 2 && this.pixelRatio > this.minPR) {
      this.pixelRatio = Math.max(this.minPR, this.pixelRatio * 0.85); this.renderer.setPixelRatio(this.pixelRatio); this._resize(); a.low = 0;
      if (!this._perfWarned && this.state.settings.graphics !== 'low') { this._perfWarned = true; this.hud.toast('Lowering render resolution to keep things smooth. Try Low graphics in Settings.'); }
    } else if (a.high >= 4 && this.pixelRatio < target) {
      this.pixelRatio = Math.min(target, this.pixelRatio * 1.1); this.renderer.setPixelRatio(this.pixelRatio); this._resize(); a.high = 0;
    }
  }

  /** Build every building interior and compile its shaders in idle moments after start-up, one per idle slot. */
  _prewarm() {
    const keys = Object.keys(INTERIORS).filter((k) => !this.interiors[k]);
    if (!this._inputWatch) { this._inputWatch = true; const t = () => { this._lastInput = performance.now(); }; addEventListener('pointerdown', t, true); addEventListener('keydown', t, true); }
    const idle = window.requestIdleCallback || ((fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 120));
    const step = () => {
      // only while the player is standing still with no screen open, so it never lands on a tap or a step
      if (this.player.vel.lengthSq() > 0.04 || this.overlayOpen || performance.now() - (this._lastInput || 0) < 1200) { setTimeout(() => idle(step, { timeout: 1500 }), 700); return; }
      const k = keys.shift(); if (!k) return;
      if (!this.interiors[k]) {
        try {
          const it = (this.interiors[k] = new Interior(k, { environment: this.envMap, market: this.market, lowDetail: this.state.settings.graphics === 'low' }));
          if (this.renderer.compileAsync) this.renderer.compileAsync(it.scene, this.camera).catch(() => {}); // shaders compile off the frame where supported
          else this.renderer.compile(it.scene, this.camera);
        } catch (e) { console.warn('prewarm', k, e); }
      }
      idle(step, { timeout: 1500 });
    };
    setTimeout(() => idle(step, { timeout: 1500 }), 1500);
  }

  /** Debug/testing hook (used by automated playtests). */
  debugSnapshot() {
    return {
      player: { ...this.player.pos, yaw: this.player.yaw },
      hour: this.hour,
      target: this.target ? this.target.label : null,
      npcs: this.npcs.npcs.filter((n) => n.keyNpc).map((n) => ({ id: n.def.id, x: n.pos.x, z: n.pos.z, state: n.state })),
      inside: this.inside ? this.inside.key : null,
      cash: this.fin.cash, simDate: this.fin.date, ledger: this.fin.ledger.length,
      journal: this.state.journal.length,
      fps: this.fpsAcc.fps,
      pixelRatio: this.pixelRatio,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }
}

const round = (v) => Math.round(v * 100) / 100;
