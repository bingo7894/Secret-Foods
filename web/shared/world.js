// Map layout, ported from scripts/diner_world.gd. Shared by server, browser and tests.

export const ENTRANCE = { x: -1.8, z: 3.85 };
export const RESTROOM_DOOR = { x: -4.2, z: -0.8 };
export const RESTROOM_SPOT = { x: -4.85, z: -2.75 };
export const ALLEY_SIDE_DOOR = { x: 2.6, z: 0.85 };
export const SMOKING_SPOT = { x: 4.85, z: -1.05 };

export const TABLE_CENTERS = [{ x: -4.5, z: 1.4 }, { x: -1.8, z: 1.4 }, { x: 0.85, z: 1.4 }];
export const TABLE_APPROACH = [{ x: -4.08, z: 2.15 }, { x: -1.38, z: 2.15 }, { x: 1.27, z: 2.15 }];
export const TABLE_SEATS = [{ x: -4.08, z: 1.4 }, { x: -1.38, z: 1.4 }, { x: 1.27, z: 1.4 }];
export const SEAT_Y = 0.2;

export const WET_SIGN_DOCK = { x: -3.3, z: -0.38 };
export const WET_SIGN_DEPLOY = { x: -4.2, z: -0.76 };
export const RADIO_POS = { x: 2.05, z: 2.35 };

export const CHEF_SPAWNS = [{ x: -0.5, z: -2.6 }, { x: 0.4, z: 2.8 }];

export const STATIONS = [
  { id: 'crate_starter', kind: 'crate', x: -1.6, z: -1.55, title: 'START MEAT', prompt: 'START MEAT [E]', itemY: 0.9, model: 'prop_starter_crate' },
  { id: 'processor', kind: 'processor', x: 0.15, z: -1.55, title: 'PROCESSOR', prompt: 'MEAT PROCESSOR [E]', itemY: 0.96, model: 'prop_meat_processor' },
  { id: 'chop_board', kind: 'chop', x: -1.55, z: -3.65, title: 'CHOP BOARD', prompt: 'CHOP BOARD [E]', itemY: 0.88, model: 'prop_chop_station' },
  { id: 'grill_1', kind: 'grill', x: -0.25, z: -3.65, title: 'GRILL 1', prompt: 'GRILL 1 [E]', itemY: 0.88, model: 'prop_grill_station' },
  { id: 'grill_2', kind: 'grill', x: 0.85, z: -3.65, title: 'GRILL 2', prompt: 'GRILL 2 [E]', itemY: 0.88, model: 'prop_grill_station' },
  { id: 'incinerator', kind: 'incinerator', x: 1.9, z: -3.65, title: 'INCINERATOR', prompt: 'BURN EVIDENCE [E]', itemY: 0.88, model: 'prop_incinerator' },
  { id: 'soda_machine', kind: 'soda', x: -5.75, z: 0.25, title: 'CHILI SODA', prompt: 'CHILI SODA [E]', itemY: 0.88, model: 'prop_soda_machine' },
];

export const HIDE_SPOTS = [
  { id: 'restroom_hide', name: 'STALL', x: -5.85, z: -3.45, model: 'prop_restroom_stall', lid: 'Stall_Door' },
  { id: 'dumpster_hide', name: 'DUMPSTER', x: 5.6, z: -3.65, model: 'prop_dumpster', lid: 'Dumpster_Lid' },
];

// Walls block movement AND vision. `h` is the visible (cutaway) height, `mat` the look.
const wall = (x, z, w, d, h, mat = 'wall') => ({ x, z, w, d, h, mat });
export const WALLS = [
  wall(-2.0, -4.55, 9.4, 0.28, 1.3),
  wall(-6.55, -0.15, 0.28, 9.0, 0.92),
  wall(-4.6, 4.25, 3.95, 0.24, 0.44),
  wall(0.85, 4.25, 3.75, 0.24, 0.44),
  wall(-2.45, -2.7, 0.26, 3.7, 1.12),
  wall(-5.72, -0.8, 1.6, 0.26, 0.72),
  wall(-2.98, -0.8, 1.1, 0.26, 0.72),
  wall(-0.7, -0.8, 3.55, 0.28, 0.56, 'trim'),
  wall(2.6, -3.98, 0.3, 1.15, 1.15, 'brick'),
  wall(2.6, -0.98, 0.3, 2.25, 1.05, 'brick'),
  wall(2.6, 2.95, 0.3, 2.75, 0.72, 'brick'),
  wall(6.45, -0.15, 0.26, 9.0, 0.62, 'brick'),
];

// Props block movement only.
export const PROPS = [
  ...TABLE_CENTERS.map((t) => ({ x: t.x, z: t.z, w: 1.34, d: 0.82 })),
  { x: -5.85, z: -3.45, w: 0.96, d: 1.06 },
  { x: -3.35, z: -4.05, w: 0.74, d: 0.48 },
  { x: 5.6, z: -3.65, w: 1.22, d: 0.84 },
  { x: 5.85, z: -1.05, w: 0.22, d: 0.22 },
  { x: 5.45, z: -0.35, w: 0.34, d: 0.34 },
  { x: RADIO_POS.x, z: RADIO_POS.z, w: 0.5, d: 0.36 },
  ...STATIONS.map((s) => ({ x: s.x, z: s.z, w: 0.78, d: 0.68 })),
];

// The Godot map has open edges (alley ends, front door). These keep chefs on the board;
// customers never walk there, so nothing about their routes changes.
const EDGES = [
  { x: 4.5, z: -4.75, w: 4.2, d: 0.3 },
  { x: 4.5, z: 4.5, w: 4.2, d: 0.3 },
  { x: -1.8, z: 4.6, w: 2.4, d: 0.3 },
];

const box = (b) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 });
const WALL_BOXES = WALLS.map(box);
const SOLID_BOXES = [...WALLS, ...PROPS, ...EDGES].map(box);

/** Push a circle out of every solid box (gives natural wall sliding). Mutates `p`. */
export function collide(p, r) {
  for (let pass = 0; pass < 3; pass++) {
    let hit = false;
    for (const b of SOLID_BOXES) {
      const cx = Math.min(Math.max(p.x, b.x0), b.x1);
      const cz = Math.min(Math.max(p.z, b.z0), b.z1);
      const dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      hit = true;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        p.x = cx + (dx / d) * r;
        p.z = cz + (dz / d) * r;
      } else {
        // Centre is inside the box: leave through the closest face.
        const l = p.x - b.x0, rr = b.x1 - p.x, t = p.z - b.z0, bt = b.z1 - p.z;
        const m = Math.min(l, rr, t, bt);
        if (m === l) p.x = b.x0 - r;
        else if (m === rr) p.x = b.x1 + r;
        else if (m === t) p.z = b.z0 - r;
        else p.z = b.z1 + r;
      }
    }
    if (!hit) return;
  }
}

/** Fraction (0..1) of the segment a->b that is free before the first wall; 1 = nothing in the way. */
export function clearFraction(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  let free = 1;
  for (const b of WALL_BOXES) {
    let t0 = 0, t1 = 1, ok = true;
    for (const [o, d, lo, hi] of [[ax, dx, b.x0, b.x1], [az, dz, b.z0, b.z1]]) {
      if (Math.abs(d) < 1e-9) {
        if (o < lo || o > hi) { ok = false; break; }
      } else {
        let u = (lo - o) / d, v = (hi - o) / d;
        if (u > v) [u, v] = [v, u];
        t0 = Math.max(t0, u);
        t1 = Math.min(t1, v);
        if (t0 > t1) { ok = false; break; }
      }
    }
    if (ok) free = Math.min(free, t0);
  }
  return free;
}
/** True when a wall sits between two points (vision occlusion). */
export const wallBetween = (ax, az, bx, bz) => clearFraction(ax, az, bx, bz) < 1;
