// Sky dressing for the always-morning city: slow low-poly clouds that follow the camera on x/z
// (so the sky never runs out), and a small plane towing an ORIGIN logo banner around the city.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import originLogo from '../assets/brand/origin-logo.webp';

function cloudGeometry(seed) {
  let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const parts = [], n = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const r = 0.7 + rnd() * 0.6 - Math.abs(i - (n - 1) / 2) * 0.12;
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.scale(1, 0.62, 0.8);
    g.translate((i - (n - 1) / 2) * 0.95 + (rnd() - 0.5) * 0.3, (rnd() - 0.3) * 0.35, (rnd() - 0.5) * 0.6);
    parts.push(g);
  }
  const m = mergeGeometries(parts); parts.forEach((p) => p.dispose());
  return m;
}

export class Sky {
  constructor(scene, { low = false } = {}) {
    this.group = new THREE.Group(); this.group.name = 'sky';
    scene.add(this.group);
    this.items = [];

    // Clouds: soft white, flat-shaded, ignore fog so they stay crisp against the blue.
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xb9d3ea, emissiveIntensity: 0.55, flatShading: true, fog: false, transparent: true, opacity: 0.94 });
    const shapes = [1, 2, 3, 4].map(cloudGeometry);
    for (let i = 0; i < (low ? 6 : 11); i++) {
      const mesh = new THREE.Mesh(shapes[i % shapes.length], cloudMat);
      const sc = 7 + ((i * 37) % 9);
      mesh.scale.set(sc, sc, sc);
      mesh.castShadow = mesh.receiveShadow = false;
      this.group.add(mesh);
      this.items.push({ obj: mesh, a: (i / 11) * Math.PI * 2 + (i % 3) * 0.2, r: 95 + ((i * 53) % 50), y: 48 + ((i * 29) % 26), speed: 0.006 + (i % 4) * 0.0018, bob: 0, phase: i });
    }

    // A small plane circles the city towing an ORIGIN banner. It flies in world space, not with the camera.
    this.plane = buildBannerPlane();
    scene.add(this.plane.group);
    this.update(0, new THREE.Vector3(), 0);
  }

  update(dt, camPos, elapsed) {
    this.group.position.set(camPos.x, 0, camPos.z);
    for (const it of this.items) {
      it.a += it.speed * dt;
      it.obj.position.set(Math.cos(it.a) * it.r, it.y + Math.sin(elapsed * 0.35 + it.phase) * it.bob, Math.sin(it.a) * it.r);
      if (!it.bob) it.obj.rotation.y = Math.PI / 2 - it.a; // clouds keep their long side across the view
    }
    this.plane.update(dt, elapsed);
  }
}

// ------------------------------------------------------------------ banner plane
const PATH = { rx: 88, rz: 72, y: 40, speed: 0.16 }; // ellipse round the 3x3 city; one lap is about 40 s

function bannerTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 220;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, c.height); grad.addColorStop(0, '#13264a'); grad.addColorStop(1, '#0b1730');
  g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#4aa3ff'; g.lineWidth = 8; g.strokeRect(10, 10, c.width - 20, c.height - 20);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const img = new Image();
  img.onload = () => { const w = 860, h = (w * img.height) / img.width; g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h); tex.needsUpdate = true; };
  img.src = originLogo;
  return tex;
}

function buildBannerPlane() {
  const group = new THREE.Group(); group.name = 'banner-plane';
  const bank = new THREE.Group(); group.add(bank); // rolls into the turn
  const mat = (color) => new THREE.MeshLambertMaterial({ color, fog: false, flatShading: true });
  const white = mat(0xf4f7fb), blue = mat(0x2f7de1), dark = mat(0x1d2a3d);
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); bank.add(b); return b; };
  // The plane points along +x.
  box(5.2, 1.1, 1.1, white, 0, 0, 0);            // fuselage
  box(1.6, 0.7, 0.9, dark, 1.0, 0.75, 0);        // cockpit
  box(5.4, 0.12, 1.12, blue, 0, -0.1, 0);        // stripe
  box(1.4, 0.16, 8.4, white, 0.4, 0.2, 0);       // wing
  box(0.8, 0.14, 0.5, blue, 0.4, 0.22, 4.1);     // wing tips
  box(0.8, 0.14, 0.5, blue, 0.4, 0.22, -4.1);
  box(1.0, 0.12, 3.2, white, -2.4, 0.2, 0);      // tailplane
  box(1.0, 1.4, 0.14, blue, -2.4, 0.85, 0);      // fin
  box(0.5, 0.6, 0.6, dark, 2.8, 0, 0);           // nose
  // one draw call for the whole airframe: bake each box's colour into its vertices and merge
  const frame = bank.children.slice();
  bank.updateMatrix();
  const geos = frame.map((m) => { const g = m.geometry.toNonIndexed(); m.updateMatrix(); g.applyMatrix4(m.matrix); g.deleteAttribute('uv');
    const n = g.attributes.position.count, a = new Float32Array(n * 3), c = m.material.color; for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; });
  frame.forEach((m) => { bank.remove(m); m.geometry.dispose(); });
  bank.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, flatShading: true })));
  geos.forEach((g) => g.dispose());
  const prop = box(0.1, 2.4, 0.22, dark, 3.1, 0, 0);

  // Tow rope and banner trailing behind.
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 6, 4), mat(0x3a3a3a));
  rope.rotation.z = Math.PI / 2; rope.position.set(-5.6, -0.2, 0); bank.add(rope);
  const W = 22, H = 4.7;
  const geo = new THREE.PlaneGeometry(W, H, 24, 1);
  geo.translate(-W / 2, 0, 0); // hinge at the rope end, cloth flows backwards
  const base = Float32Array.from(geo.attributes.position.array);
  const tex = bannerTexture();
  const back = tex.clone(); back.repeat.x = -1; back.offset.x = 1; // reads correctly from the other side too
  const front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, fog: false, side: THREE.FrontSide }));
  const rear = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: back, fog: false, side: THREE.BackSide }));
  const cloth = new THREE.Group(); cloth.add(front, rear); cloth.position.set(-8.6, -0.4, 0); bank.add(cloth);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, H + 0.3, 5), mat(0x3a3a3a)); pole.position.set(-8.6, -0.4, 0); bank.add(pole);
  group.traverse((o) => { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = o !== front && o !== rear; });

  let a = 0.6;
  function update(dt, t) {
    a += PATH.speed * dt;
    const x = Math.cos(a) * PATH.rx, z = Math.sin(a) * PATH.rz;
    const vx = -Math.sin(a) * PATH.rx, vz = Math.cos(a) * PATH.rz;
    group.position.set(x, PATH.y + Math.sin(t * 0.4) * 1.5, z);
    group.rotation.y = Math.atan2(-vz, vx);
    bank.rotation.x = -0.18;
    prop.rotation.x += dt * 40;
    // Cloth ripple: grows towards the free end.
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3], k = -bx / W;
      pos.array[i * 3 + 2] = Math.sin(bx * 0.55 + t * 7) * 0.55 * k;
      pos.array[i * 3 + 1] = base[i * 3 + 1] - k * k * 0.4;
    }
    pos.needsUpdate = true;
  }
  function setTexture(t) { // used by the promo filming to swap the banner text
    front.material.map = t; const b = t.clone(); b.repeat.x = -1; b.offset.x = 1; b.needsUpdate = true; rear.material.map = b;
    front.material.needsUpdate = rear.material.needsUpdate = true;
  }
  return { group, update, setTexture, setAngle: (v) => { a = v; } };
}
