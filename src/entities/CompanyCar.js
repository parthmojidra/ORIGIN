import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import logoUrl from '../assets/accofintra-logo.webp';

// The player's free AccoFinTra company car (brought back in Round 27): blue coupe, white roof with the
// AccoFinTra logo, twin white bonnet stripes with a gold pinstripe, gold side lines. No fuel, no loan, no costs.
// Simple "bicycle" driving model: throttle, brake and reverse, speed-sensitive steering, Space = handbrake.

const paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.28 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x5f7f92, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.5, depthWrite: false });
const col = new THREE.Color();
function paint(g, color) {
  col.setHex(color).convertSRGBToLinear();
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv');
  return g;
}
const box = (w, h, d, x, y, z, color) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);
const wheel = (r, w, x, y, z) => [
  paint(new THREE.CylinderGeometry(r, r, w, 16).rotateZ(Math.PI / 2).translate(x, y, z).toNonIndexed(), 0x141414),
  paint(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 12).rotateZ(Math.PI / 2).translate(x, y, z).toNonIndexed(), 0xb8bcc2),
];

export const CAR = { L: 4.3, W: 1.9, color: 0x1800ad };
export const CAR_SEAT = { x: -0.38, y: 0.2, z: -0.1, pose: 'sit' }; // right-hand drive; hips low so the head stays under the roof

/** The company car as a group: one merged painted body, tinted glass and the roof logo. */
export function companyCarMesh() {
  const { L, W, color: c } = CAR, r = 0.34, bodyH = 0.56, cabL = 2.0, cabH = 0.55, cabZ = -0.35, roof = 0xf2f2ee, trim = 0x101010;
  const base = r * 0.75, top = base + bodyH, cw = W - 0.16;
  const parts = [
    box(W, bodyH, L - 0.3, 0, base + bodyH / 2, 0, c),
    box(W - 0.04, bodyH * 0.55, 0.22, 0, base + bodyH * 0.3, L / 2 - 0.12, trim), box(W - 0.04, bodyH * 0.55, 0.22, 0, base + bodyH * 0.3, -L / 2 + 0.12, trim),
    box(W * 0.45, bodyH * 0.28, 0.05, 0, base + bodyH * 0.55, L / 2 - 0.14, 0x0c0c0c),
    box(0.34, 0.12, 0.06, -W / 2 + 0.28, base + bodyH * 0.7, L / 2 - 0.15, 0xfff2c0), box(0.34, 0.12, 0.06, W / 2 - 0.28, base + bodyH * 0.7, L / 2 - 0.15, 0xfff2c0),
    box(0.3, 0.1, 0.06, -W / 2 + 0.26, base + bodyH * 0.7, -L / 2 + 0.15, 0xe5534b), box(0.3, 0.1, 0.06, W / 2 - 0.26, base + bodyH * 0.7, -L / 2 + 0.15, 0xe5534b),
    box(0.05, 0.03, L - 0.6, -W / 2 - 0.005, base + bodyH * 0.55, 0, trim), box(0.05, 0.03, L - 0.6, W / 2 + 0.005, base + bodyH * 0.55, 0, trim),
    box(cw, 0.07, cabL * 0.82, 0, top + cabH - 0.035, cabZ, roof),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(0.08, cabH, 0.08, sx * (cw / 2 - 0.04), top + cabH / 2, cabZ + sz * (cabL / 2 - 0.12), roof))),
    box(0.16, 0.1, 0.2, -W / 2 - 0.08, top + 0.12, cabZ + cabL / 2 - 0.1, roof), box(0.16, 0.1, 0.2, W / 2 + 0.08, top + 0.12, cabZ + cabL / 2 - 0.1, roof),
    box(cw - 0.1, 0.25, cabL - 0.3, 0, top + 0.12, cabZ, 0x2a2a2e),
    ...[-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => wheel(r, 0.24, sx * (W / 2 - 0.1), r, sz * (L / 2 - 0.82)))),
    box(0.16, 0.02, 4.0, -0.14, 0.82, 0, 0xf2f2ee), box(0.16, 0.02, 4.0, 0.14, 0.82, 0, 0xf2f2ee), box(0.03, 0.021, 4.0, 0, 0.82, 0, 0xd4a846), // stripes
    box(0.02, 0.05, 3.7, -0.955, 0.33, 0, 0xd4a846), box(0.02, 0.05, 3.7, 0.955, 0.33, 0, 0xd4a846), // gold side lines
    box(1.9, 0.06, 0.45, 0, 1.12, -2.0, 0xf2f2ee), box(0.1, 0.28, 0.1, -0.7, 0.96, -2.0, trim), box(0.1, 0.28, 0.1, 0.7, 0.96, -2.0, trim), // spoiler
  ];
  const glass = [box(cw - 0.06, cabH - 0.05, cabL - 0.2, 0, top + (cabH - 0.05) / 2, cabZ, 0)];
  const g = new THREE.Group();
  const body = new THREE.Mesh(mergeGeometries(parts), paintMat); g.add(body);
  const gl = new THREE.Mesh(mergeGeometries(glass), glassMat); gl.renderOrder = 1; g.add(gl);
  parts.forEach((p) => p.dispose()); glass.forEach((p) => p.dispose());
  g.userData.body = body;
  if (typeof document !== 'undefined') {
    const tex = new THREE.TextureLoader().load(logoUrl, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; });
    tex.anisotropy = 8;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateZ(Math.PI).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 }));
    logo.position.set(0, top + cabH + 0.003, cabZ); g.add(logo);
  }
  return g;
}

const MAX_FWD = 13, MAX_REV = 5, ACCEL = 5.5, BRAKE = 16, DRAG = 0.35, ROLL = 1.2, WHEELBASE = 2.6, MAX_STEER = 0.55;

export class CompanyCar {
  constructor(scene, collision, { castShadow = false, saved = null, home }) {
    this.scene = scene; this.collision = collision;
    this.mesh = companyCarMesh(); this.mesh.userData.body.castShadow = castShadow; scene.add(this.mesh);
    this.L = CAR.L; this.W = CAR.W;
    this.home = home; // parking spot by Your Home: { x, z, heading }
    this.pos = { x: saved?.x ?? home.x, z: saved?.z ?? home.z };
    this.heading = saved?.heading ?? home.heading;
    this.speed = 0; this.steer = 0; this.occupied = false;
    this._sync();
  }

  get kmh() { return Math.abs(this.speed) * 3.6; }
  forward() { return { x: Math.sin(this.heading), z: Math.cos(this.heading) }; }
  circles() { const f = this.forward(), r = this.W / 2; return [-1, 0, 1].map((k) => ({ x: this.pos.x + f.x * k * (this.L / 2 - r), z: this.pos.z + f.z * k * (this.L / 2 - r), r })); }
  atHome() { return Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) < 2; }

  /** dt; input from Input.read(); traffic: list of { g: Object3D } vehicles to bump against. */
  update(dt, input, traffic = []) {
    const throttle = this.occupied ? input.moveY : 0, steerIn = this.occupied ? input.moveX : 0, handbrake = this.occupied && input.jumpHeld;
    if (throttle > 0.05) { if (this.speed < -0.3) this.speed += BRAKE * throttle * dt; else this.speed += ACCEL * throttle * (1 - this.speed / MAX_FWD) * dt; }
    else if (throttle < -0.05) { if (this.speed > 0.3) this.speed -= BRAKE * -throttle * dt; else this.speed -= ACCEL * 0.6 * -throttle * dt; }
    else { const roll = (ROLL + DRAG * Math.abs(this.speed)) * dt; this.speed = Math.abs(this.speed) <= roll ? 0 : this.speed - Math.sign(this.speed) * roll; }
    if (handbrake) { const b = BRAKE * 1.4 * dt; this.speed = Math.abs(this.speed) <= b ? 0 : this.speed - Math.sign(this.speed) * b; }
    this.speed = Math.max(-MAX_REV, Math.min(MAX_FWD, this.speed));
    const lock = MAX_STEER * (1 - Math.min(0.6, Math.abs(this.speed) / MAX_FWD * 0.7));
    this.steer += (steerIn * lock - this.steer) * Math.min(1, dt * 6);
    this.heading -= (this.speed * Math.tan(this.steer) / WHEELBASE) * dt;
    const f = this.forward();
    this.pos.x += f.x * this.speed * dt; this.pos.z += f.z * this.speed * dt;
    // collisions: the city (buildings, trees, lamps, edge) and traffic; slide along instead of bouncing
    let nx = 0, nz = 0;
    for (let it = 0; it < 3; it++) for (const c of this.circles()) {
      const p = { x: c.x, z: c.z };
      this.collision.resolve(p, c.r);
      for (const v of traffic) { const dx = p.x - v.g.position.x, dz = p.z - v.g.position.z, d = Math.hypot(dx, dz), m = c.r + 1.0; if (d < m && d > 1e-4) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); } }
      const dx = p.x - c.x, dz = p.z - c.z;
      if (dx || dz) { this.pos.x += dx; this.pos.z += dz; nx += dx; nz += dz; }
    }
    const nl = Math.hypot(nx, nz);
    if (nl > 1e-4) { const into = -(f.x * nx + f.z * nz) / nl * Math.sign(this.speed || 1); if (into > 0.15) this.speed *= Math.max(0, 1 - into * 1.15); }
    this._sync();
  }

  /** Where the driver steps out: beside the driver's door, else the other side, else behind. */
  exitPoint() {
    const f = this.forward(), right = { x: -f.z, z: f.x };
    for (const side of [-1, 1]) {
      const p = { x: this.pos.x + right.x * side * (this.W / 2 + 0.9), z: this.pos.z + right.z * side * (this.W / 2 + 0.9) };
      if (!this.collision.blocked(p.x, p.z, 0.45)) return p;
    }
    return { x: this.pos.x - f.x * (this.L / 2 + 1), z: this.pos.z - f.z * (this.L / 2 + 1) };
  }
  parkAt(x, z, heading) { this.speed = 0; this.pos.x = x; this.pos.z = z; this.heading = heading; this._sync(); }
  _sync() { this.mesh.position.set(this.pos.x, 0, this.pos.z); this.mesh.rotation.y = this.heading; }
  serialize() { return { x: Math.round(this.pos.x * 100) / 100, z: Math.round(this.pos.z * 100) / 100, heading: Math.round(this.heading * 1000) / 1000 }; }
}
