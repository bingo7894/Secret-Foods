// The diners. Each layout is plain data; makeMap() turns one into collision, sight lines and walking routes.
// Shared by server, browser and tests. `if: 'x'` marks things that only exist once a level has feature x.
//
// 'alley' is the map from the master brief (scripts/diner_world.gd) with the tables 0.8 m further south: guests look
// west, so a chef who hugs the kitchen wall can now slip a body past them. West is -x, north (the back wall) is -z.

export const SEAT_Y = 0.2;
export const ALIEN_R = 0.28;
const wall = (x, z, w, d, h, mat = 'wall') => ({ x, z, w, d, h, mat });
/** Cut doorways, given as [from, to], out of a straight run. */
const pieces = (a, b, gaps) => [...gaps, [b, b]].reduce(([out, from], [g0, g1]) => [g0 > from ? [...out, [from, g0]] : out, g1], [[], a])[0];
const alongX = (z, x0, x1, h, gaps = [], mat = 'wall', d = 0.28) => pieces(x0, x1, gaps).map(([a, b]) => wall((a + b) / 2, z, b - a, d, h, mat));
const alongZ = (x, z0, z1, h, gaps = [], mat = 'wall', w = 0.26) => pieces(z0, z1, gaps).map(([a, b]) => wall(x, (a + b) / 2, w, b - a, h, mat));
const table = (x, z) => ({ x, z, seats: [1, -1].map((s) => ({ x: x + 0.42 * s, z, fx: -s, ax: x + 0.42 * s, az: z + 0.75 })) });

const KINDS = {
  lettuce: { title: 'Lettuce', itemY: 1, model: 'bin_lettuce', w: 0.62, d: 0.6 },
  tomato: { title: 'Tomatoes', itemY: 1, model: 'bin_tomato', w: 0.62, d: 0.6 },
  carrot: { title: 'Carrots', itemY: 1, model: 'bin_carrot', w: 0.62, d: 0.6, if: 'carrot' },
  bun: { title: 'Buns', itemY: 1, model: 'bin_bun', w: 0.62, d: 0.6 },
  plate: { title: 'Plating counter', itemY: 0.87, model: 'plating' },
  processor: { title: 'Processor', itemY: 0.96, model: 'prop_meat_processor' },
  chop: { title: 'Chop board', itemY: 0.88, model: 'prop_chop_station' },
  grill: { title: 'Grill', itemY: 0.88, model: 'prop_grill_station' },
  incinerator: { title: 'Incinerator', itemY: 0.88, model: 'prop_incinerator' },
  soda: { title: 'Chili soda', itemY: 0.88, model: 'prop_soda_machine', if: 'soda' },
};
const HIDES = {
  stall: { name: 'Stall', model: 'prop_restroom_stall', lid: 'Stall_Door', w: 0.96, d: 1.06, if: 'stall' },
  dumpster: { name: 'Dumpster', model: 'prop_dumpster', lid: 'Dumpster_Lid', w: 1.22, d: 0.84, if: 'dumpster' },
};
const st = (kind, x, z, extra) => ({ kind, x, z, ...extra });
const [N, SOUTH, E] = [[0, -1], [0, 1], [1, 0]];
/** Where a police officer stops, and which way they look first. */
const post = (x, z, [fx, fz]) => ({ x, z, fx, fz });

const ROAD_WALLS = [
  wall(-2.0, -4.55, 9.4, 0.28, 1.3), wall(-6.55, -0.15, 0.28, 9.0, 0.92),
  wall(-4.6, 4.25, 3.95, 0.24, 0.44), wall(0.85, 4.25, 3.75, 0.24, 0.44),
  wall(-3.3, -2.7, 0.26, 3.7, 1.12), wall(-5.98, -0.8, 1.08, 0.26, 0.72), wall(-3.61, -0.8, 0.89, 0.26, 0.72),
  wall(-1.045, -0.8, 4.24, 0.28, 0.56, 'trim'),
];
const ROAD = {
  theme: 'road',
  entrance: { x: -1.8, z: 3.85 }, mat: { x: -1.8, z: 3.96 }, openSign: { x: -0.5, z: 3.74 },
  tables: [table(-4.5, 2.2), table(-1.8, 2.2), table(0.85, 2.2)],
  restroom: { door: { x: -4.75, z: -0.8 }, spots: [{ x: -4.75, z: -2.75 }, { x: -4.1, z: -2.2 }], fx: 0, fz: 1 },
  sink: { x: -4.2, z: -4.05 },
  cart: { if: 'cart', x: -5.88, z: -1.42, w: 0.92, d: 0.76 },
  sign: { if: 'sign', dock: { x: -3.7, z: -0.38 }, deploy: { x: -4.75, z: -0.76 } },
  patrol: [post(-1.8, 0.7, N), post(-4.75, -1.7, N), post(1.75, -0.25, N)],
  radio: { if: 'radio', x: 2.05, z: 2.35 },
  spawns: [{ x: -0.5, z: -2.6 }, { x: 0.4, z: -2.6 }],
  stations: [
    st('lettuce', -2.8, -1.5), st('tomato', -2.14, -1.5), st('carrot', -1.48, -1.5), st('bun', -0.82, -1.5), st('plate', -0.04, -1.55), st('plate', 0.82, -1.55, { if: 'plate2' }),
    st('chop', -2.7, -3.65), st('chop', -1.84, -3.65, { if: 'chop2' }), st('grill', -0.98, -3.65), st('grill', -0.12, -3.65, { if: 'grill2' }),
    st('processor', 0.88, -3.65), st('incinerator', 1.95, -3.65), st('soda', -5.75, 0.25),
  ],
  rooms: {
    restroom: { name: 'Restroom', x0: -6.5, x1: -3.3, z0: -4.6, z1: -0.8, at: [-4.7, -2.5] },
    kitchen: { name: 'Kitchen', x0: -3.3, x1: 2.6, z0: -4.6, z1: -0.8, at: [1.7, -2.2] },
    dining: { name: 'Dining room', x0: -6.5, x1: 2.6, z0: -0.8, z1: 4.3, at: [-1.8, 3] },
  },
  staff: [{ x: -0.35, z: -2.7, w: 5.9, d: 3.8 }], // guests never walk here
  onWall: { board: -2.0, clock: 1.95, pans: 0.9, poster: -4.95 },
};

const LAYOUTS = {
  /** Levels 1 to 3: the diner before the alley is opened. */
  small: {
    ...ROAD,
    walls: [...ROAD_WALLS, wall(2.6, -0.1, 0.3, 8.95, 1.05, 'brick')],
    ducks: [{ x: 2.15, z: 3.72 }, { x: -3.72, z: -3.1 }, { x: -6.1, z: 3.72 }],
    hides: [st('stall', -5.85, -3.45, { out: { x: -5.0, z: -2.6 } })],
    edges: [{ x: -1.8, z: 4.6, w: 2.4, d: 0.3 }],
    bounds: [-5.8, 2.1, -3.9, 3.6], span: [-6.7, 2.75], boarded: [[2.6, -2.75], [2.6, 0.85]],
  },
  /** Levels 4 and 5: the full map of the brief. */
  alley: {
    ...ROAD,
    walls: [...ROAD_WALLS, ...alongZ(2.6, -4.55, 4.32, 1.05, [[-3.4, -2.1], [0.14, 1.57]], 'brick', 0.3), wall(6.45, -0.15, 0.26, 9.0, 0.62, 'brick')],
    ducks: [{ x: 6.0, z: 3.85 }, { x: 3.1, z: -4.05 }], den: [3.7, 2.6],
    rooms: { ...ROAD.rooms, alley: { name: 'Smoking alley', x0: 2.6, x1: 6.5, z0: -4.7, z1: 4.6, at: [4.3, 0.9] } },
    smoke: { door: { x: 2.6, z: 0.85 }, spots: [{ x: 4.85, z: -1.05 }, { x: 4.6, z: 0.3 }], fx: -1, fz: 0 },
    patrol: [post(-1.8, 0.7, N), post(-4.75, -1.7, N), post(1.75, -0.25, N), post(4.0, 0.4, N)],
    hides: [st('stall', -5.85, -3.45, { out: { x: -5.0, z: -2.6 } }), st('dumpster', 5.6, -3.65, { out: { x: 5.1, z: -2.8 } })],
    lamp: { x: 5.85, z: -1.05 }, ashtray: { x: 5.45, z: -0.35 }, lights: [[6.5, -4.3], [6.5, 4.1]], junk: { bags: [6.05, -4.3], hole: [3.7, 2.6] },
    edges: [{ x: 4.5, z: -4.75, w: 4.2, d: 0.3 }, { x: 4.5, z: 4.5, w: 4.2, d: 0.3 }, { x: -1.8, z: 4.6, w: 2.4, d: 0.3 }],
    bounds: [-5.8, 5.8, -3.9, 3.6], span: [-6.7, 6.7],
  },
  /** Levels 6 to 8: prep and grill sit at opposite ends, with the restroom between them. */
  beach: {
    theme: 'beach',
    ducks: [{ x: -6.1, z: 3.8 }, { x: 0.2, z: -3.1 }, { x: 3.5, z: 3.85 }],
    entrance: { x: 2.0, z: 3.85 }, mat: { x: 2.0, z: 3.96 }, openSign: { x: 0.65, z: 3.74 },
    patrol: [post(-2.2, 0.6, N), post(-4.55, -0.25, N), post(-0.85, -1.7, N), post(1.95, -0.25, N), post(4.4, 1.4, E)],
    walls: [
      ...alongX(-4.55, -6.69, 6.58, 1.3), ...alongZ(-6.55, -4.65, 4.37, 0.92), ...alongZ(6.45, -4.65, -0.8, 0.92), ...alongZ(6.45, -0.8, 4.37, 0.44),
      ...alongX(4.25, -6.6, 6.5, 0.44, [[1.2, 2.8]]),
      ...alongX(-0.8, -6.5, 6.4, 0.6, [[-5.2, -3.9], [-1.5, -0.2], [1.3, 2.6], [3.6, 4.9]], 'trim'),
      ...alongZ(-2.7, -4.5, -0.8, 1.12), ...alongZ(0.55, -4.5, -0.8, 1.12), ...alongZ(3.1, -0.8, 4.25, 0.6, [[1.3, 2.7]]),
    ],
    tables: [table(-5.0, 2.25), table(-2.2, 2.25), table(0.6, 2.25)],
    restroom: { door: { x: -0.85, z: -0.8 }, spots: [{ x: -0.5, z: -2.75 }, { x: -0.6, z: -1.75 }], fx: 0, fz: 1 },
    sink: { x: -0.05, z: -4.05 },
    cart: { if: 'cart', x: -2.06, z: -1.42, w: 0.92, d: 0.76 },
    smoke: { door: { x: 3.1, z: 2.0 }, spots: [{ x: 5.1, z: 2.3 }, { x: 4.6, z: 3.4 }], fx: -1, fz: 0 },
    sign: { if: 'sign', dock: { x: 0.35, z: -0.4 }, deploy: { x: -0.85, z: -0.76 } },
    radio: { if: 'radio', x: -6.05, z: 0.2 },
    chute: { if: 'chute', x: -2.1, z: -3.6, w: 0.8, d: 0.72, out: { x: -3.5, z: -2.2 } }, // replaces the stall
    spawns: [{ x: -4.6, z: -2.4 }, { x: 2.3, z: -2.4 }],
    stations: [
      st('lettuce', -6.08, -2.72), st('tomato', -6.08, -2.06), st('carrot', -6.08, -1.4), st('chop', -5.95, -3.65), st('chop', -5.09, -3.65, { if: 'chop2' }), st('plate', -4.23, -3.65), st('processor', -3.3, -3.65),
      st('bun', 1.05, -3.65), st('plate', 1.83, -3.65, { if: 'plate2' }), st('grill', 2.72, -3.65), st('grill', 3.58, -3.65, { if: 'grill2' }), st('incinerator', 4.6, -3.65), st('soda', 5.75, -3.65),
    ],
    hides: [st('dumpster', 5.65, 0.05, { out: { x: 5.2, z: 1.1 } })],
    lamp: { x: 6.0, z: 3.7 }, ashtray: { x: 5.75, z: 2.9 }, lights: [[6.45, -0.5], [6.45, 4.2]],
    rooms: {
      prep: { name: 'Prep', floor: 'kitchen', x0: -6.5, x1: -2.7, z0: -4.6, z1: -0.8, at: [-4.6, -1.7] },
      restroom: { name: 'Restroom', x0: -2.7, x1: 0.55, z0: -4.6, z1: -0.8, at: [-0.9, -2.2] },
      kitchen: { name: 'Grill', x0: 0.55, x1: 6.5, z0: -4.6, z1: -0.8, at: [3.6, -1.9] },
      dining: { name: 'Dining room', x0: -6.5, x1: 3.1, z0: -0.8, z1: 4.3, at: [-2.6, 3.2] },
      alley: { name: 'Sun deck', x0: 3.1, x1: 6.5, z0: -0.8, z1: 4.3, at: [4.5, 1.5] },
    },
    staff: [{ x: -4.6, z: -2.7, w: 3.7, d: 3.9 }, { x: 3.5, z: -2.7, w: 5.8, d: 3.9 }],
    edges: [{ x: 2.0, z: 4.6, w: 2.4, d: 0.3 }],
    bounds: [-5.8, 5.8, -3.9, 3.6], span: [-6.7, 6.7],
    onWall: { board: -5.2, clock: 4.6, pans: 1.4, poster: -1.0 },
  },
  /** Levels 9 and 10: guests in the north, staff rooms in the south, joined by a one-way belt. */
  moon: {
    theme: 'moon',
    ducks: [{ x: -3.0, z: 3.85 }, { x: 3.95, z: 3.85 }],
    entrance: { x: -6.05, z: -2.4 }, mat: { x: -6.2, z: -2.4, side: 'w' }, openSign: { x: -5.7, z: -3.8 },
    patrol: [post(-1.6, -1.8, E), post(0, -1.45, SOUTH), post(4.25, 0.6, SOUTH), post(-4.65, 0.6, SOUTH)],
    walls: [
      ...alongX(-4.55, -6.69, 6.58, 1.3), ...alongZ(-6.55, -4.65, 4.37, 0.8, [[-3.2, -1.6]]), ...alongZ(6.45, -4.65, 4.37, 0.8),
      ...alongX(4.25, -6.6, 6.5, 0.44),
      ...alongX(-0.9, -6.5, 6.4, 0.6, [[-5.3, -4.0], [-0.7, 0.7], [3.6, 4.9]], 'trim'),
      ...alongZ(-2.6, -0.9, 4.25, 0.6, [[2.4, 3.7]]), ...alongZ(3.5, -0.9, 4.25, 0.6, [[2.4, 3.7]]),
    ],
    tables: [table(-3.3, -3.45), table(0.2, -3.45), table(3.7, -3.45)],
    restroom: { door: { x: -4.65, z: -0.9 }, spots: [{ x: -4.7, z: 1.5 }, { x: -3.5, z: 1.7 }], fx: 0, fz: 1 },
    sink: { x: -5.95, z: -0.42 },
    cart: { if: 'cart', x: -5.88, z: 1.15, w: 0.92, d: 0.76 },
    smoke: { door: { x: 4.25, z: -0.9 }, spots: [{ x: 5.0, z: 1.6 }, { x: 4.2, z: 1.0 }], fx: -1, fz: 0 },
    sign: { if: 'sign', dock: { x: -3.65, z: -1.28 }, deploy: { x: -4.65, z: -0.96 } },
    radio: { if: 'radio', x: 6.0, z: -1.6 },
    belt: { if: 'belt', x0: -5.4, x1: 5.2, z0: 2.6, z1: 3.5, vx: 1.7 },
    spawns: [{ x: -0.5, z: 0.5 }, { x: 0.5, z: 0.5 }],
    stations: [
      st('chop', -2.05, -0.4), st('chop', -1.18, -0.4, { if: 'chop2' }), st('grill', 1.18, -0.4), st('grill', 2.04, -0.4, { if: 'grill2' }), st('incinerator', 2.95, -0.4),
      st('lettuce', -1.3, 1.45), st('tomato', -0.64, 1.45), st('carrot', 0.02, 1.45), st('bun', 0.68, 1.45), st('plate', 1.46, 1.45), st('plate', 2.32, 1.45, { if: 'plate2' }),
      st('processor', 1.6, 3.82, { d: 0.6 }), st('soda', 5.85, -3.7),
    ],
    hides: [st('stall', -3.25, -0.15, { out: { x: -3.6, z: 1.0 } }), st('dumpster', 5.65, -0.3, { out: { x: 5.2, z: 0.7 } })],
    lamp: { x: 6.0, z: 2.0 }, ashtray: { x: 5.95, z: 1.2 }, lights: [[6.45, -0.6], [6.45, 4.1]],
    rooms: {
      dining: { name: 'Dining room', x0: -6.5, x1: 6.5, z0: -4.6, z1: -0.9, at: [3.9, -1.9] },
      restroom: { name: 'Restroom', x0: -6.5, x1: -2.6, z0: -0.9, z1: 4.3, at: [-5.3, 2.1] },
      kitchen: { name: 'Kitchen', x0: -2.6, x1: 3.5, z0: -0.9, z1: 4.3, at: [0.1, 2.3] },
      alley: { name: 'Crater', x0: 3.5, x1: 6.5, z0: -0.9, z1: 4.3, at: [4.2, 2.2] },
    },
    staff: [{ x: 0.45, z: 1.7, w: 6.1, d: 5.0 }],
    edges: [{ x: -6.9, z: -2.4, w: 0.3, d: 2.4 }],
    bounds: [-5.8, 5.8, -3.9, 3.8], span: [-6.7, 6.7], toss: 3.6, // things fly further up here
    onWall: { board: 2.1, clock: 0.2, pans: 0, poster: -1.9 },
  },
};

const box = (b) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 });
export const inside = (r, p) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;

class DinerMap {
  constructor(layout, tables, has) {
    const def = LAYOUTS[layout], on = (o) => !!o && (!o.if || has.includes(o.if));
    Object.assign(this, def, { layout, tables: def.tables.slice(0, tables) });
    this.stations = def.stations.map((s) => ({ w: 0.78, d: 0.68, ...KINDS[s.kind], ...s })).filter(on);
    this.hides = def.hides.map((h) => ({ ...HIDES[h.kind], ...h })).filter(on);
    for (const k of ['sign', 'radio', 'chute', 'belt', 'cart']) this[k] = on(def[k]) ? def[k] : null;
    this.toss ??= 2.5;
    const size = (o, w, d) => o && { x: o.x, z: o.z, w, d };
    this.props = [ // block movement, not sight
      ...this.tables.map((t) => size(t, 1.34, 0.82)), ...this.stations.map((s) => size(s, s.w, s.d)), ...this.hides, size(this.openSign, 0.84, 0.26), size(this.sink, 0.74, 0.48),
      size(this.lamp, 0.22, 0.22), size(this.ashtray, 0.34, 0.34), size(this.radio, 0.5, 0.36), this.chute, this.cart,
    ].filter(Boolean);
    this.sight = this.walls.map(box);
    this.barrier = [...this.sight, ...this.edges.map(box)];
    this.solid = [...this.walls, ...this.props, ...this.edges].map(box);
    this.guests = new Nav([...this.solid, ...this.staff.map(box)], ALIEN_R + 0.02);
  }
  station(kind) { return this.stations.findIndex((s) => s.kind === kind); }

  /** Push a circle out of every solid box (gives natural wall sliding). Mutates `p`. */
  collide(p, r) {
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      for (const b of this.solid) {
        const cx = Math.min(Math.max(p.x, b.x0), b.x1), cz = Math.min(Math.max(p.z, b.z0), b.z1);
        const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          p.x = cx + (dx / d) * r;
          p.z = cz + (dz / d) * r;
        } else {
          // Centre is inside the box: leave through the closest face.
          const l = p.x - b.x0, rr = b.x1 - p.x, t = p.z - b.z0, bt = b.z1 - p.z, m = Math.min(l, rr, t, bt);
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
  clearFraction(ax, az, bx, bz, boxes = this.sight) {
    const dx = bx - ax, dz = bz - az;
    let free = 1;
    for (const b of boxes) {
      let t0 = 0, t1 = 1, ok = true;
      for (let axis = 0; axis < 2; axis++) {
        const o = axis ? az : ax, d = axis ? dz : dx, lo = axis ? b.z0 : b.x0, hi = axis ? b.z1 : b.x1;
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
  wallBetween(ax, az, bx, bz) { return this.clearFraction(ax, az, bx, bz) < 1; }

  onBelt(p) { const b = this.belt; return !!b && inside(b, p); }
}

// ------------------------------------------------------------------ walking routes
const CELL = 0.2, X0 = -6.6, Z0 = -4.8, NX = 67, NZ = 48;

/** Shortest walks on a coarse grid, straightened afterwards. One distance field per destination, kept for reuse. */
export class Nav {
  constructor(boxes, r) {
    this.boxes = boxes;
    this.r = r;
    this.fields = new Map();
    this.open = new Uint8Array(NX * NZ);
    for (let i = 0; i < NX * NZ; i++) this.open[i] = this.free(X0 + (i % NX) * CELL, Z0 + Math.floor(i / NX) * CELL, r) ? (this.free(X0 + (i % NX) * CELL, Z0 + Math.floor(i / NX) * CELL, r + 0.14) ? 2 : 1) : 0;
  }
  free(x, z, r = this.r) {
    if (x < X0 || z < Z0 || x > X0 + (NX - 1) * CELL || z > Z0 + (NZ - 1) * CELL) return false;
    for (const b of this.boxes) {
      const dx = x - Math.min(Math.max(x, b.x0), b.x1), dz = z - Math.min(Math.max(z, b.z0), b.z1);
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }
  cell(p) {
    const cx = Math.round((p.x - X0) / CELL), cz = Math.round((p.z - Z0) / CELL);
    let best = -1, bd = Infinity;
    for (let z = Math.max(0, cz - 5); z <= Math.min(NZ - 1, cz + 5); z++) for (let x = Math.max(0, cx - 5); x <= Math.min(NX - 1, cx + 5); x++) {
      const d = (X0 + x * CELL - p.x) ** 2 + (Z0 + z * CELL - p.z) ** 2;
      if (d < bd && this.open[z * NX + x]) { bd = d; best = z * NX + x; }
    }
    return best;
  }
  field(to) {
    const goal = this.cell(to);
    let f = this.fields.get(goal);
    if (f) return f;
    f = new Float32Array(NX * NZ).fill(Infinity);
    f[goal] = 0;
    let ring = [goal];
    while (ring.length) { // small grid: relax ring by ring until nothing improves
      const next = new Set();
      for (const i of ring) {
        const x = i % NX, z = (i - x) / NX;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const a = x + dx, b = z + dz, j = b * NX + a;
          if ((!dx && !dz) || a < 0 || b < 0 || a >= NX || b >= NZ || !this.open[j]) continue;
          if (dx && dz && (!this.open[z * NX + a] || !this.open[b * NX + x])) continue; // no cutting corners
          const c = f[i] + (dx && dz ? 1.414 : 1) * (this.open[j] === 1 ? 1.6 : 1);
          if (c < f[j] - 1e-4) { f[j] = c; next.add(j); }
        }
      }
      ring = [...next];
    }
    this.fields.set(goal, f);
    return f;
  }
  straight(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.1);
    for (let i = 1; i < n; i++) if (!this.free(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
    return true;
  }
  /** Way points from `from` to `to`, last one exactly `to`; null when there is no way. */
  path(from, to) {
    const f = this.field(to);
    let i = this.cell(from);
    if (i < 0 || f[i] === Infinity) return null;
    const pts = [];
    while (f[i] > 0) {
      let best = i;
      const x = i % NX, z = (i - x) / NX;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const a = x + dx, b = z + dz, j = b * NX + a;
        if (a < 0 || b < 0 || a >= NX || b >= NZ || (dx && dz && (!this.open[z * NX + a] || !this.open[b * NX + x]))) continue;
        if (f[j] < f[best]) best = j;
      }
      pts.push({ x: X0 + (i % NX) * CELL, z: Z0 + Math.floor(i / NX) * CELL });
      if (best === i) break;
      i = best;
    }
    pts.push({ x: to.x, z: to.z });
    const out = [];
    let at = { x: from.x, z: from.z }, k = 0;
    while (k < pts.length) {
      let far = k;
      for (let q = pts.length - 1; q > k; q--) if (this.straight(at, pts[q])) { far = q; break; }
      out.push(at = pts[far]);
      k = far + 1;
    }
    return out;
  }
  length(from, to) { const f = this.field(to), i = this.cell(from); return i < 0 ? Infinity : f[i] * CELL; }
}

const made = new Map();
/** @returns {DinerMap} the same object for the same arguments */
export function makeMap(layout, tables = 3, has = []) {
  const key = [layout, tables, ...[...has].sort()].join();
  if (!made.has(key)) made.set(key, new DinerMap(layout, tables, has));
  return made.get(key);
}
