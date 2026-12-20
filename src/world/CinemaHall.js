import * as THREE from 'three';
import { CollisionWorld } from './Collision.js';
import { createCharacter, seatPose } from '../entities/Character.js';
import { bakeCharacter } from './StaticMerge.js';
import { signTexture } from '../utils/textures.js';
import { LINEUP } from '../data/lineup.js';

// A big-screen auditorium for one film. The trailer plays on a 32 m screen; sound runs through
// Sound: the film's stereo mix played cleanly, with a light room ambience; pan and level follow where you
// sit and face (see _audio and _listen).

const W = 44, D = 52, H = 24;
const SCREEN_W = 32, SCREEN_H = 18; // 16:9, big screen
const SCREEN_Y = 3 + SCREEN_H / 2, SCREEN_Z = -D / 2 + 0.6;
const ROWS = 12, ROW0 = -6, PITCH = 1.9, PER_SIDE = 22, SEAT_W = 0.72, AISLE = 1.1;
const RISE = 0.0; // flat floor so you can walk anywhere

let sharedCtx = null;
export function audioContext() {
  if (!sharedCtx) { const C = window.AudioContext || window.webkitAudioContext; if (C) sharedCtx = new C(); }
  return sharedCtx;
}

/** Seat centres: row r, column c on the left (-1) or right (+1) block. */
function seatPos(r, side, c) {
  return { x: side * (AISLE + SEAT_W / 2 + c * SEAT_W), z: ROW0 + r * PITCH };
}

export class CinemaHall {
  constructor(filmId, { environment = null } = {}) {
    this.isTheatre = true;
    this.film = LINEUP.find((m) => m.id === filmId);
    this.screenNo = LINEUP.indexOf(this.film) + 1;
    this.key = `theatre:${filmId}`;
    this.def = { title: `Screen ${this.screenNo} · ${this.film.title}`, counters: [] };
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020203);
    this.scene.environment = environment; this.scene.environmentIntensity = 0.15;
    this.collision = new CollisionWorld(Infinity);
    this.spots = [];
    this.animated = [];
    this.spawn = { x: W / 2 - 3.5, z: D / 2 - 3, yaw: Math.PI };
    this._build();
  }

  _add(m, x = 0, y = 0, z = 0) { m.position.set(x, y, z); this.scene.add(m); return m; }

  _build() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight(0x8090b0, 0x1a1012, 0.45); s.add(this.hemi);
    this.spill = new THREE.PointLight(0xffffff, 0, 70, 1.2); this.spill.position.set(0, SCREEN_Y, SCREEN_Z + 10); s.add(this.spill);
    // shell: dark acoustic walls, carpet
    const wall = new THREE.MeshLambertMaterial({ color: 0x15161c, side: THREE.BackSide });
    this._add(new THREE.Mesh(new THREE.BoxGeometry(W, H, D), wall), 0, H / 2, 0);
    for (const [x, z, bw, bd] of [[0, -D / 2 - 0.5, W + 2, 1], [0, D / 2 + 0.5, W + 2, 1], [-W / 2 - 0.5, 0, 1, D + 2], [W / 2 + 0.5, 0, 1, D + 2]]) this.collision.addBox(x, z, bw, bd, H);
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2a1a24 })), 0, 0.01, 0);
    // side-wall acoustic panels (alternating tones) and wall-wash lights
    const panA = new THREE.MeshLambertMaterial({ color: 0x1d1f28 }), panB = new THREE.MeshLambertMaterial({ color: 0x24202c });
    for (const sx of [-1, 1]) for (let z = -D / 2 + 6; z < D / 2 - 2; z += 4) {
      const p = this._add(new THREE.Mesh(new THREE.BoxGeometry(0.2, H - 6, 3.6), (z / 4) % 2 ? panA : panB), sx * (W / 2 - 0.15), (H - 6) / 2 + 2, z);
      const wash = this._add(new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6).rotateY(-sx * Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.film.color })), sx * (W / 2 - 0.3), 1.2, z);
      wash.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.film.color).multiplyScalar(0.6) });
      void p;
    }
    // the screen: black masking frame, silver border and the picture
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ color: 0x050506 })), 0, H / 2, -D / 2 + 0.05);
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_W + 0.6, SCREEN_H + 0.6), new THREE.MeshBasicMaterial({ color: 0x1a1a1c })), 0, SCREEN_Y, SCREEN_Z - 0.02);
    this.screenMat = new THREE.MeshBasicMaterial({ color: 0x0a0a0c, toneMapped: false });
    this.screen = this._add(new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H), this.screenMat), 0, SCREEN_Y, SCREEN_Z);
    // stage in front of the screen
    this._add(new THREE.Mesh(new THREE.BoxGeometry(W, 1, 3), new THREE.MeshLambertMaterial({ color: 0x0d0d10 })), 0, 0.5, -D / 2 + 1.5);
    this.collision.addBox(0, -D / 2 + 1.5, W, 3, 1);
    // speakers you can see: screen channels behind the masking edges, surrounds on walls, height arrays above
    const spk = new THREE.MeshLambertMaterial({ color: 0x0b0b0d }), grille = new THREE.MeshLambertMaterial({ color: 0x24262c });
    const speakerBox = (x, y, z, ry = 0, scale = 1) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(scale); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.6), spk)); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.25), grille); f.position.z = 0.31; g.add(f); s.add(g); };
    for (const sx of [-1, 1]) for (const z of [-8, 2, 12, 20]) speakerBox(sx * (W / 2 - 0.5), 9, z, -sx * Math.PI / 2);
    for (const x of [-12, -4, 4, 12]) speakerBox(x, 9, D / 2 - 0.5, Math.PI);
    for (const sx of [-1, 1]) for (const z of [-4, 10]) { const g = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 1), spk); this._add(g, sx * 9, H - 0.4, z); }
    // seats: two blocks with a centre aisle and side aisles; instanced for speed
    const seatGeo = new THREE.BoxGeometry(0.62, 0.5, 0.62).translate(0, 0.25, 0);
    const backGeo = new THREE.BoxGeometry(0.62, 0.8, 0.14).translate(0, 0.85, 0.3);
    const armGeo = new THREE.BoxGeometry(0.08, 0.3, 0.6).translate(-0.35, 0.6, 0);
    const n = ROWS * PER_SIDE * 2;
    const seatMat = new THREE.MeshLambertMaterial({ color: 0x8a1a28 }), armMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1e });
    const seats = new THREE.InstancedMesh(seatGeo, seatMat, n), backs = new THREE.InstancedMesh(backGeo, seatMat, n), arms = new THREE.InstancedMesh(armGeo, armMat, n);
    const m4 = new THREE.Matrix4();
    this.seatList = [];
    let k = 0;
    for (let r = 0; r < ROWS; r++) for (const side of [-1, 1]) for (let c = 0; c < PER_SIDE; c++) {
      const p = seatPos(r, side, c);
      m4.makeTranslation(p.x, RISE * r, p.z); seats.setMatrixAt(k, m4); backs.setMatrixAt(k, m4); arms.setMatrixAt(k, m4); k++;
      this.seatList.push({ r, side, c, x: p.x, z: p.z });
    }
    for (const im of [seats, backs, arms]) { im.computeBoundingSphere(); s.add(im); }
    for (let r = 0; r < ROWS; r++) for (const side of [-1, 1]) {
      const x0 = seatPos(r, side, 0).x, x1 = seatPos(r, side, PER_SIDE - 1).x, cx = (x0 + x1) / 2, w = Math.abs(x1 - x0) + SEAT_W;
      this.collision.addBox(cx, ROW0 + r * PITCH + 0.1, w, 0.85, 1.2);
      // row number lights on the aisle ends
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ map: signTexture(String.fromCharCode(65 + r), 0xf0c868, '', 1.5) }));
      this._add(lab, side * (AISLE - 0.05), 0.5, ROW0 + r * PITCH - 0.32).rotation.y = 0;
    }
    // aisle step lights
    const stepM = new THREE.MeshBasicMaterial({ color: 0xffc070 });
    for (let r = 0; r < ROWS; r++) for (const x of [-AISLE + 0.15, AISLE - 0.15, -W / 2 + 1.2, W / 2 - 1.2]) this._add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.08), stepM), x, 0.03, ROW0 + r * PITCH);
    // back wall: exits
    const exitX = W / 2 - 3.5;
    this._add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3), new THREE.MeshLambertMaterial({ color: 0x0a0a0c })), exitX, 1.5, D / 2 - 0.05).rotation.y = Math.PI;
    const ex = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshBasicMaterial({ map: signTexture('EXIT', 0x2fbf71, 'TO LOBBY', 3.2), toneMapped: false })); this._add(ex, exitX, 3.4, D / 2 - 0.08).rotation.y = Math.PI;
    this.spots.push({ kind: 'exit', x: exitX, z: D / 2 - 1.4, label: 'Exit to the lobby', sub: `Screen ${this.screenNo}` });
    // a few other moviegoers already seated
    const looks = [
      { skin: 0xc08a64, shirt: 0x5aa9e6, pants: 0x2a3340, hair: 0x15110d, hairStyle: 'short', top: 'tshirt' },
      { skin: 0xa77450, shirt: 0xc0577a, pants: 0xc0577a, hair: 0x1a120c, hairStyle: 'long', top: 'saree' },
      { skin: 0xd1a27c, shirt: 0xf08a3c, pants: 0x22262c, hair: 0x241811, hairStyle: 'bob', top: 'kurta' },
      { skin: 0x8f5d3c, shirt: 0xf2f2ee, pants: 0x3d5a80, hair: 0x0d0d0d, hairStyle: 'short', top: 'shirt' },
      { skin: 0xb98a6a, shirt: 0x2fbf71, pants: 0x1c2333, hair: 0x1a120c, hairStyle: 'bun', top: 'kurta' },
      { skin: 0xc68d63, shirt: 0x3d5a80, pants: 0x22262c, hair: 0x15110d, hairStyle: 'short', top: 'hoodie', outer: 0x3d5a80 },
      { skin: 0x9c6b48, shirt: 0xd4a846, pants: 0x2a2f38, hair: 0x0d0d0d, hairStyle: 'long', top: 'tshirt' },
    ];
    this.audience = [];
    this.taken = new Set();
    // a fuller house: couples and families spread over the hall, never on the aisle seats the player walks past
    const SEATS = [[4, -1, 6], [4, -1, 7], [6, 1, 3], [7, 1, 12], [8, -1, 15], [5, 1, 8], [9, -1, 2], [3, 1, 18],
      [2, -1, 4], [2, -1, 5], [3, -1, 10], [5, -1, 12], [5, -1, 13], [6, -1, 8], [7, 1, 5], [7, 1, 6], [8, 1, 10], [9, 1, 14], [10, -1, 7], [10, -1, 8], [4, 1, 11], [6, 1, 16]];
    SEATS.forEach(([r, side, c], i) => {
      const p = seatPos(r, side, c), ch = createCharacter(looks[(i * 5 + r) % looks.length], { blobShadow: false });
      ch.root.position.set(p.x, 0.5 - 0.9, p.z + 0.05); ch.root.rotation.y = Math.PI;
      seatPose(ch, 'sit');
      s.add(ch.root); bakeCharacter(ch.root); this.audience.push(ch); this.taken.add(`${r}:${side}:${c}`);
    });
  }

  /** Static spots first (exit), else the nearest free seat. */
  nearest(p) {
    let best = null, bd = 2.2;
    for (const s of this.spots) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; best = s; } }
    if (best) return best;
    let seat = null, sd = 1.15;
    for (const st of this.seatList) {
      if (this.taken.has(`${st.r}:${st.side}:${st.c}`)) continue;
      const d = Math.hypot(st.x - p.x, st.z + 0.75 - p.z);
      if (d < sd) { sd = d; seat = st; }
    }
    if (!seat) return null;
    return { kind: 'seat', seat, x: seat.x, z: seat.z, label: `Sit in seat ${String.fromCharCode(65 + seat.r)}${seat.side < 0 ? PER_SIDE - seat.c : PER_SIDE + 1 + seat.c}`, sub: 'Enjoy the show' };
  }

  spawnAt() { return this.spawn; }

  // ------------------------------------------------------------------ video and 3D sound
  /** All-in-one build: trailers are embedded in the page as base64 and turned into same-origin blob URLs on demand. */
  static embedded(id) { return typeof document !== 'undefined' && document.getElementById(`clip-${id}`); }
  /** The all-in-one page may still be streaming the films in when the game starts; wait until it has finished. */
  static pageLoaded() {
    if (typeof document === 'undefined' || document.readyState !== 'loading') return Promise.resolve();
    return new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
  }
  static async blobUrl(id) {
    const el = CinemaHall.embedded(id); if (!el) return null;
    if (!el._url) { const r = await fetch(`data:video/mp4;base64,${el.textContent.trim()}`); el._url = URL.createObjectURL(await r.blob()); el.textContent = ''; }
    return el._url;
  }

  async start() {
    await CinemaHall.pageLoaded();
    const emb = CinemaHall.embedded(this.film.id);
    // Opened from disk (file://) with separate trailer files: browsers forbid drawing that video onto the 3D screen
    // and routing it through Web Audio, so the film plays in a cinema overlay instead. Embedded trailers (blob URLs)
    // are same-origin, so they always get the full 3D screen and surround sound.
    const local = !emb && typeof location !== 'undefined' && location.protocol === 'file:';
    if (!this.video) {
      const v = document.createElement('video');
      if (!local && !emb) v.crossOrigin = 'anonymous';
      v.src = emb ? await CinemaHall.blobUrl(this.film.id) : this.film.clip; v.loop = true; v.playsInline = true; v.preload = 'auto';
      v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
      v.addEventListener('error', () => { this.overlay?.remove(); this.overlay = null; } );
      v.addEventListener('error', () => this.onError?.(`Trailer file not found: ${this.film.clip}. Keep the "trailers" folder next to index.html.`));
      this.video = v;
      if (local) {
        this.overlay = document.createElement('div'); this.overlay.className = 'cine-overlay';
        const frame = document.createElement('div'); frame.className = 'cine-frame'; frame.appendChild(v);
        const cap = document.createElement('div'); cap.className = 'cine-cap'; cap.textContent = `Screen ${this.screenNo} · ${this.film.title}`;
        this.overlay.append(frame, cap);
      } else {
        const tex = new THREE.VideoTexture(v); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
        this.videoTex = tex;
        v.addEventListener('loadedmetadata', () => {
          const a = v.videoWidth / v.videoHeight, sa = SCREEN_W / SCREEN_H;
          this.screen.scale.set(a >= sa ? 1 : a / sa, a >= sa ? sa / a : 1, 1);
        });
        this._audio(v);
      }
    }
    if (this.overlay) { const hud = document.getElementById('hud-root'); hud ? hud.parentNode.insertBefore(this.overlay, hud) : document.body.appendChild(this.overlay); }
    else { this.screenMat.map = this.videoTex; this.screenMat.color.set(0xffffff); this.screenMat.needsUpdate = true; }
    try { this.video.currentTime = 0; } catch { /* not loaded yet */ }
    if (!local) audioContext()?.resume?.();
    return this.video.play();
  }

  stop() { if (this.video) this.video.pause(); this.overlay?.remove(); }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.master.context.currentTime, 0.05); if (!this.master && this.video) this.video.muted = m; }

  _audio(v) {
    const ctx = audioContext(); if (!ctx) return;
    let src;
    try { src = ctx.createMediaElementSource(v); } catch { return; } // file:// or blocked: plain video sound
    // One clean stereo path. The track is played as mixed (no copies, so no phasing), with a gentle low-end lift,
    // a light room ambience, a pan and level that follow where you sit and face, and a limiter that only
    // catches peaks. All changes are smoothed, so moving the camera never clicks.
    const master = ctx.createGain(); this.master = master; master.gain.value = this.muted ? 0 : 1;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.25;
    master.connect(lim); lim.connect(ctx.destination);
    const body = ctx.createBiquadFilter(); body.type = 'lowshelf'; body.frequency.value = 95; body.gain.value = 2.5;
    const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 9000; air.gain.value = -1;
    const seat = ctx.createGain(); seat.gain.value = 0.92; this.seatGain = seat;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null; this.pan = pan;
    src.connect(body); body.connect(air); air.connect(seat);
    if (pan) { seat.connect(pan); pan.connect(master); } else seat.connect(master);
    // room ambience: a smooth, deterministic decay (no random crackle), mixed low
    const rev = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let seed = 1234 + ch * 77, lp = 0;
      for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; const n = seed / 1073741823.5 - 1; lp += (n - lp) * 0.18; d[i] = lp * Math.exp(-i / (ctx.sampleRate * 0.38)) * Math.min(1, i / (ctx.sampleRate * 0.012)); }
    }
    rev.buffer = ir; rev.normalize = true;
    const wet = ctx.createGain(); wet.gain.value = 0.1; air.connect(rev); rev.connect(wet); wet.connect(master);
  }

  /** Pan and level follow the listener: the screen sounds from where it is, a little quieter from the back rows. */
  _listen(camera) {
    const ctx = sharedCtx; if (!ctx || !this.master) return;
    const p = camera.position, right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const to = new THREE.Vector3(0, SCREEN_Y, SCREEN_Z).sub(p), dist = to.length();
    const side = THREE.MathUtils.clamp(to.normalize().dot(right), -1, 1) * 0.45;
    const lvl = THREE.MathUtils.clamp(1.12 - dist / 110, 0.72, 1.0);
    const now = ctx.currentTime;
    if (this.pan && Math.abs(side - (this._side ?? 9)) > 0.01) { this.pan.pan.setTargetAtTime(side, now, 0.12); this._side = side; }
    if (Math.abs(lvl - (this._lvl ?? 9)) > 0.01) { this.seatGain.gain.setTargetAtTime(lvl, now, 0.2); this._lvl = lvl; }
  }

  update(dt, hour, t, camera) {
    if (camera) this._listen(camera);
    // the screen lights the room: brightness follows the picture roughly (cheap: a slow flicker while playing)
    const playing = this.video && !this.video.paused;
    this.spill.intensity = playing ? 22 + Math.sin(t * 2.3) * 4 + Math.sin(t * 7.1) * 2 : 0;
    this.hemi.intensity = playing ? 0.3 : 0.55;
    for (const f of this.animated) f(dt, t);
  }
}
