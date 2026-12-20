// Walking route inside a building, on a grid over the room, avoiding the room's colliders (desks, walls, cabins).
// Pure maths, no Three.js, so it is unit tested. Used for the blue floor path from the entrance to a mission desk.

/**
 * @param {{blocked:(x:number,z:number,r:number)=>boolean}} col  collision world of the room
 * @param {{x:number,z:number}} from
 * @param {{x:number,z:number}} to
 * @param {{minX:number,maxX:number,minZ:number,maxZ:number}} box  walkable area
 * @param {{step?:number, r?:number}} [opt]
 * @returns {{x:number,z:number}[]|null} smoothed points from `from` to `to`, or null if no route
 */
export function findPath(col, from, to, box, opt = {}) {
  const step = opt.step ?? 0.5, r = opt.r ?? 0.55;
  const nx = Math.max(1, Math.round((box.maxX - box.minX) / step)), nz = Math.max(1, Math.round((box.maxZ - box.minZ) / step));
  const cx = (i) => box.minX + (i + 0.5) * ((box.maxX - box.minX) / nx);
  const cz = (j) => box.minZ + (j + 0.5) * ((box.maxZ - box.minZ) / nz);
  const ci = (x) => Math.min(nx - 1, Math.max(0, Math.floor(((x - box.minX) / (box.maxX - box.minX)) * nx)));
  const cj = (z) => Math.min(nz - 1, Math.max(0, Math.floor(((z - box.minZ) / (box.maxZ - box.minZ)) * nz)));
  const free = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) free[j * nx + i] = col.blocked(cx(i), cz(j), r) ? 0 : 1;
  const s = cj(from.z) * nx + ci(from.x), g = cj(to.z) * nx + ci(to.x);
  free[s] = 1; free[g] = 1; // the ends are where people already stand

  // A* with 8 neighbours (no corner cutting)
  const N = nx * nz, gs = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const gi = g % nx, gj = (g / nx) | 0;
  const h = (k) => { const dx = Math.abs((k % nx) - gi), dz = Math.abs(((k / nx) | 0) - gj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const open = [[h(s), s]]; gs[s] = 0;
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  let found = false;
  while (open.length) {
    let bi = 0; for (let q = 1; q < open.length; q++) if (open[q][0] < open[bi][0]) bi = q;
    const [, k] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (closed[k]) continue; closed[k] = 1;
    if (k === g) { found = true; break; }
    const i = k % nx, j = (k / nx) | 0;
    for (const [di, dj, c] of D) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
      const kk = jj * nx + ii; if (!free[kk] || closed[kk]) continue;
      if (di && dj && (!free[j * nx + ii] || !free[jj * nx + i])) continue;
      const ng = gs[k] + c; if (ng < gs[kk]) { gs[kk] = ng; came[kk] = k; open.push([ng + h(kk), kk]); }
    }
  }
  if (!found) return null;
  const cells = []; for (let k = g; k !== -1; k = came[k]) cells.push({ x: cx(k % nx), z: cz((k / nx) | 0) });
  cells.reverse(); cells[0] = { x: from.x, z: from.z }; cells[cells.length - 1] = { x: to.x, z: to.z };

  // string pulling: keep only the turns that are needed
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (step * 0.5)); for (let t = 1; t < n; t++) if (col.blocked(a.x + ((b.x - a.x) * t) / n, a.z + ((b.z - a.z) * t) / n, r * 0.9)) return false; return true; };
  const out = [cells[0]]; let a = 0;
  while (a < cells.length - 1) { let b = cells.length - 1; while (b > a + 1 && !clear(cells[a], cells[b])) b--; out.push(cells[b]); a = b; }
  return out;
}

/** Points every `gap` metres along a polyline, each with the heading of its segment (for floor arrows). */
export function dotsAlong(pts, gap = 1.1, skipStart = 1.2, skipEnd = 1.0) {
  const out = []; let total = 0; const segs = [];
  for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); segs.push([pts[i - 1], pts[i], total, L]); total += L; }
  for (let d = skipStart; d <= total - skipEnd; d += gap) {
    const sg = segs.find(([, , s0, L]) => d <= s0 + L) || segs[segs.length - 1]; const [a, b, s0, L] = sg; const t = L ? (d - s0) / L : 0;
    out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z), d });
  }
  return out;
}
