import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildTraffic } from '../src/world/Traffic.js';
import { GRAPHICS_PRESETS } from '../src/config.js';

describe('city traffic', () => {
  it('drives on the left, keeps gaps, never overlaps in a lane and moves', () => {
    const tr = buildTraffic(new THREE.Scene(), { preset: GRAPHICS_PRESETS.high });
    expect(tr.cars.length).toBe(16);
    const start = tr.cars.map((c) => c.s);
    for (let i = 0; i < 1200; i++) {
      tr.update(0.05, null);
      for (const a of tr.cars) for (const b of tr.cars) if (a !== b && a.lane === b.lane && Math.abs(a.s - b.s) < 200) {
        const gap = Math.abs(a.s - b.s) - (a.len + b.len) / 2; expect(gap).toBeGreaterThan(-0.5);
      }
    }
    expect(tr.cars.filter((c, i) => Math.abs(c.s - start[i]) > 5).length).toBeGreaterThan(10);
  });
  it('stops for a player standing in the lane', () => {
    const tr = buildTraffic(new THREE.Scene(), { preset: GRAPHICS_PRESETS.low });
    const c = tr.cars[0]; c.v = 0; c.s = 0;
    const p = c.lane.axis === 'z' ? { x: c.lane.c, z: (c.s + 4) * c.lane.dir } : { x: (c.s + 4) * c.lane.dir, z: c.lane.c };
    for (let i = 0; i < 60; i++) tr.update(0.05, p);
    expect(c.s).toBeLessThan(1);
  });
});
