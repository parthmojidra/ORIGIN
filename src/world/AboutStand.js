import * as THREE from 'three';
import originLogoUrl from '../assets/brand/origin-logo.webp';
import { dyn } from './StaticMerge.js';

// The "About ORIGIN" stand outside Your Home: a small lit lectern with the ORIGIN logo. Press E to read
// what ORIGIN is and why it was made, or to ask the Origin Guide.

function panelTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 640;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const draw = (img) => {
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 640); gr.addColorStop(0, '#0d2340'); gr.addColorStop(1, '#06101e');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 640);
    g.strokeStyle = '#d4a846'; g.lineWidth = 10; g.strokeRect(10, 10, 492, 620);
    if (img) { const w = 380, h = w * img.height / img.width; g.drawImage(img, (512 - w) / 2, 70, w, h); }
    g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = '900 54px system-ui, Arial';
    g.fillText('WHAT IS', 256, 260); g.fillText('ORIGIN?', 256, 322);
    g.fillStyle = '#c9d6e6'; g.font = '600 30px system-ui, Arial';
    ['Learn money by living it.', 'Simulated money,', 'real lessons.'].forEach((l, i) => g.fillText(l, 256, 400 + i * 42));
    g.fillStyle = '#d4a846'; g.fillRect(40, 540, 432, 64);
    g.fillStyle = '#0d0f12'; g.font = '800 30px system-ui, Arial'; g.fillText('PRESS E · READ & ASK THE GUIDE', 256, 583);
    t.needsUpdate = true;
  };
  draw(null);
  const img = new Image(); img.onload = () => draw(img); img.src = originLogoUrl;
  return t;
}

export function buildAboutStand(scene, collision, city, { x, z, face = Math.PI }) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = face; scene.add(g);
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1f27, roughness: 0.4, metalness: 0.3 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4a846, roughness: 0.3, metalness: 0.8 });
  const add = (m, px, py, pz) => { m.position.set(px, py, pz); g.add(m); return m; };
  add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.9), dark), 0, 0.08, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.0, 0.34), dark), 0, 0.66, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.4), gold), 0, 0.2, 0);
  // the reading panel, tilted back like a lectern, framed in gold
  const head = new THREE.Group(); head.position.set(0, 1.55, 0); head.rotation.x = -0.35; g.add(head);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.14, 1.4, 0.1), gold); head.add(frame);
  const face_ = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 1.3), new THREE.MeshBasicMaterial({ map: panelTex(), toneMapped: false })); face_.position.z = 0.056; head.add(face_);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.34, 0.04), dark); back.position.z = -0.06; head.add(back);
  // glowing ring on the ground so players notice it
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.15, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3d9cf5, transparent: true, opacity: 0.6 }));
  ring.position.set(0, 0.05, 1.3); g.add(dyn(ring));
  city.animated.push((dt, t) => { ring.material.opacity = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2.6)); });
  collision.addCircle(x, z, 0.75);
  // the spot where you stand to read it (in front of the panel)
  const sx = x + Math.sin(face) * 1.4, sz = z + Math.cos(face) * 1.4;
  (city.spots ||= []).push({ kind: 'action', action: 'about', x: sx, z: sz, label: 'About ORIGIN', sub: 'What it is, why we made it, and the Origin Guide' });
  return g;
}
