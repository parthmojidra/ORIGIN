// City traffic: hatchbacks, sedans, auto-rickshaws and buses driving on the boulevards.
// Vehicles keep left (India), stop at the junction signals, keep their distance from the vehicle ahead
// and stop for the player. Each vehicle is two meshes (body with vertex colours, lights), so traffic is cheap.
// Ambient only: the player cannot drive (cars as transport were removed in Round 16).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CITY } from '../config.js';

const PAINT = [0xe5534b, 0xf2f2ee, 0x2b3340, 0x3d9cf5, 0xc0c4ca, 0x8a1c1c, 0x2fbf71, 0xd4a846];
const LANE = CITY.laneOffset || 1.75, END = CITY.bound - 1;
const GREEN = 9, AMBER = 2; // seconds per signal phase

function part(geo, x, y, z, color) {
  geo.translate(x, y, z);
  const n = geo.attributes.position.count, c = new THREE.Color(color), arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo.index ? geo.toNonIndexed() : geo;
}
const wheel = (x, z, r = 0.34) => part(new THREE.CylinderGeometry(r, r, 0.26, 10).rotateZ(Math.PI / 2), x, r, z, 0x16181c);

/** Body and light geometries for one vehicle kind, built facing +z. */
function vehicleParts(kind, paint) {
  const body = [], lights = [];
  const glass = 0x23384d;
  if (kind === 'bus') {
    body.push(part(new THREE.BoxGeometry(2.5, 2.5, 9.6), 0, 1.65, 0, 0x2b6fb5), part(new THREE.BoxGeometry(2.52, 0.9, 9.2), 0, 2.15, 0.1, glass), part(new THREE.BoxGeometry(2.52, 0.18, 9.62), 0, 1.05, 0, 0xf2f2ee));
    for (const z of [-3.2, 3.2]) body.push(wheel(-1.2, z, 0.48), wheel(1.2, z, 0.48));
    lights.push(part(new THREE.BoxGeometry(0.4, 0.22, 0.05), -0.9, 0.9, 4.82, 0xfff4c8), part(new THREE.BoxGeometry(0.4, 0.22, 0.05), 0.9, 0.9, 4.82, 0xfff4c8));
    return { body, lights, len: 9.6 };
  }
  if (kind === 'auto') {
    body.push(part(new THREE.BoxGeometry(1.3, 0.75, 2.5), 0, 0.72, 0, 0x2f8f4e), part(new THREE.BoxGeometry(1.34, 0.12, 2.1), 0, 1.75, -0.1, 0xf0c33c));
    for (const sx of [-0.6, 0.6]) body.push(part(new THREE.BoxGeometry(0.06, 0.7, 0.06), sx, 1.4, 0.9, 0x1d1f22), part(new THREE.BoxGeometry(0.06, 0.7, 0.06), sx, 1.4, -1.0, 0x1d1f22));
    body.push(part(new THREE.BoxGeometry(1.2, 0.5, 0.05), 0, 1.35, 0.95, glass), wheel(0, 1.0, 0.28), wheel(-0.55, -0.85, 0.28), wheel(0.55, -0.85, 0.28));
    lights.push(part(new THREE.BoxGeometry(0.28, 0.2, 0.05), 0, 1.0, 1.27, 0xfff4c8));
    return { body, lights, len: 2.6 };
  }
  const L = kind === 'sedan' ? 4.4 : 3.7, cab = kind === 'sedan' ? 2.2 : 1.9;
  body.push(part(new THREE.BoxGeometry(1.75, 0.66, L), 0, 0.68, 0, paint), part(new THREE.BoxGeometry(1.6, 0.58, cab), 0, 1.3, kind === 'sedan' ? -0.15 : -0.25, glass));
  body.push(part(new THREE.BoxGeometry(1.62, 0.06, cab - 0.1), 0, 1.6, kind === 'sedan' ? -0.15 : -0.25, paint));
  const wz = L / 2 - 0.75;
  body.push(wheel(-0.85, wz), wheel(0.85, wz), wheel(-0.85, -wz), wheel(0.85, -wz));
  lights.push(part(new THREE.BoxGeometry(0.34, 0.16, 0.05), -0.6, 0.8, L / 2 + 0.01, 0xfff4c8), part(new THREE.BoxGeometry(0.34, 0.16, 0.05), 0.6, 0.8, L / 2 + 0.01, 0xfff4c8));
  lights.push(part(new THREE.BoxGeometry(0.3, 0.14, 0.05), -0.62, 0.85, -L / 2 - 0.01, 0xff3b30), part(new THREE.BoxGeometry(0.3, 0.14, 0.05), 0.62, 0.85, -L / 2 - 0.01, 0xff3b30));
  return { body, lights, len: L };
}

export function buildTraffic(scene, { preset, nightMats = [] }) {
  const count = preset.shadows ? (preset.antialias ? 16 : 11) : 6;
  const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const lightMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.15 });
  nightMats.push(lightMat); // headlights glow at night (the day/night cycle drives emissiveIntensity)
  // lanes: every boulevard in both directions
  const lanes = [];
  for (const rx of CITY.roadXs) for (const dir of [1, -1]) lanes.push({ axis: 'z', c: rx + LANE * dir, road: rx, dir });
  for (const rz of CITY.roadZs) for (const dir of [1, -1]) lanes.push({ axis: 'x', c: rz - LANE * dir, road: rz, dir });
  const kinds = ['hatch', 'sedan', 'auto', 'hatch', 'auto', 'sedan', 'bus', 'hatch'];
  const cars = [];
  for (let i = 0; i < count; i++) {
    const lane = lanes[(i * 5) % lanes.length], kind = kinds[i % kinds.length];
    const { body, lights, len } = vehicleParts(kind, PAINT[(i * 3) % PAINT.length]);
    const g = new THREE.Group();
    const bm = new THREE.Mesh(mergeGeometries(body), bodyMat); bm.castShadow = preset.shadows; g.add(bm);
    g.add(new THREE.Mesh(mergeGeometries(lights), lightMat));
    body.forEach((x) => x.dispose()); lights.forEach((x) => x.dispose());
    scene.add(g);
    const s = -END + ((i * 37) % 100) / 100 * END * 2;
    cars.push({ g, lane, len, s, v: 0, max: kind === 'bus' ? 7 : kind === 'auto' ? 7.5 : 9 + (i % 3) });
  }
  let t = 0;
  const green = (axis) => { const ph = t % ((GREEN + AMBER) * 2); return axis === 'x' ? ph < GREEN : ph >= GREEN + AMBER && ph < GREEN * 2 + AMBER; };
  const place = (c) => {
    const { lane } = c, p = c.s * lane.dir;
    if (lane.axis === 'z') { c.g.position.set(lane.c, 0, p); c.g.rotation.y = lane.dir > 0 ? 0 : Math.PI; }
    else { c.g.position.set(p, 0, lane.c); c.g.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
  };
  cars.forEach(place);
  /** dt seconds; player = {x, z} or null when the player is indoors. */
  const update = (dt, player) => {
    t += dt;
    for (const c of cars) {
      const { lane } = c, pos = c.s * lane.dir; // world coordinate along the lane axis
      let limit = c.max;
      // signal: stop before the next junction when the cross road has green
      const roads = lane.axis === 'z' ? CITY.roadZs : CITY.roadXs;
      for (const r of roads) {
        const ahead = (r - pos) * lane.dir - c.len / 2; // distance from our front bumper to the junction centre
        if (ahead > 5.6 && ahead < 12 && !green(lane.axis)) limit = Math.min(limit, Math.max(0, (ahead - 6.2) * 1.6));
      }
      // keep a gap to the vehicle ahead in the same lane
      for (const o of cars) {
        if (o === c || o.lane !== lane) continue;
        const gap = o.s - c.s - (o.len + c.len) / 2;
        if (gap > -1 && gap < 8) limit = Math.min(limit, Math.max(0, (gap - 2.2) * 1.5));
      }
      // stop for the player standing in the lane ahead
      if (player) {
        const along = lane.axis === 'z' ? (player.z - pos) * lane.dir : (player.x - pos) * lane.dir;
        const side = lane.axis === 'z' ? Math.abs(player.x - lane.c) : Math.abs(player.z - lane.c);
        if (side < 1.9 && along > 0 && along < c.len / 2 + 6) limit = 0;
      }
      c.v += Math.max(-9 * dt, Math.min(3 * dt, limit - c.v));
      c.s += c.v * dt;
      if (c.s > END) c.s = -END; // drive off the edge of the city, come back at the other end
      place(c);
    }
  };
  return { cars, update, isGreen: green };
}
