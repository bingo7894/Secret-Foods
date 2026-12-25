// The diners. Each layout is plain data; makeMap() turns one into collision, sight lines and walking routes.
// Shared by server, browser and tests. `if: 'x'` marks things that only exist once a level has feature x.
//
// 'alley' grew out of the map in the master brief (scripts/diner_world.gd). Guests look along their table, so whoever hugs
// the kitchen wall can slip a body past them. West is -x, north (the back wall) is -z.

import { GEAR, kindOfGear } from './gear.js';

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
  // The body hangs on one side, the bucket for the filling stands in front on the other one (`side`), all measured from the middle.
  hook: { title: 'Hook', itemY: 0.5, model: 'hook_post', w: 1.15, d: 1.1, side: 1, bodyX: -0.24, itemX: 0.27, itemZ: 0.42, if: 'hook' },
  soda: { title: 'Chili soda', itemY: 0.88, model: 'prop_soda_machine', if: 'soda' },
  // Rides are places for a break as well: guests walk up to `step` and sit down on `seat` (x, height, z), both seen from the middle.
  chair: { title: 'Massage chair', itemY: 0.62, itemZ: 0.3, model: 'ride_chair', w: 1.3, d: 1.15, ride: true, step: [0, 1.05], seat: [0, 0.36, 0.06], if: 'chair' },
  mind: { title: 'Mind reader', itemY: 0.62, itemZ: 0.3, model: 'ride_mind', w: 1.3, d: 1.15, ride: true, step: [0, 1.05], seat: [0, 0.36, 0.06], if: 'mind' },
  facial: { title: 'Beauty booth', itemY: 0.62, itemZ: 0.3, model: 'ride_facial', w: 1.3, d: 1.15, ride: true, step: [0, 1.05], seat: [0, 0.36, 0.06], if: 'facial' },
};
/** Where somebody sits on a ride, seen from its middle: [x, y, z]. */
export const seatOf = (ride) => KINDS[ride].seat;
const HIDES = {
  stall: { name: 'Stall', model: 'prop_restroom_stall', lid: 'Stall_Door', w: 0.96, d: 1.06, if: 'stall' },
  dumpster: { name: 'Dumpster', model: 'prop_dumpster', lid: 'Dumpster_Lid', w: 1.22, d: 0.84, if: 'dumpster' },
};
const st = (kind, x, z, extra) => ({ kind, x, z, ...extra });
const [N, SOUTH, E, W] = [[0, -1], [0, 1], [1, 0], [-1, 0]];
/** Where a police officer stops, and which way they look first. */
const post = (x, z, [fx, fz]) => ({ x, z, fx, fz });

const ROAD_WALLS = [
  ...alongX(-4.55, -7.89, 2.7, 1.3), ...alongZ(-7.75, -4.65, 5.37, 0.92),
  ...alongX(5.25, -7.8, 2.72, 0.44, [[-3.2, -1.6]], 'wall', 0.24),
  ...alongZ(-3.9, -4.55, -0.85, 1.12), ...alongX(-0.8, -7.7, -3.77, 0.72, [[-5.44, -4.06]], 'wall', 0.26),
  ...alongX(-0.8, -3.77, 1.08, 0.56, [], 'trim'),
];
const ROAD = {
  theme: 'road', rim: { x0: -7.75, x1: 2.6, z1: 5.25 },
  entrance: { x: -2.4, z: 4.85 }, mat: { x: -2.4, z: 4.96 }, openSign: { x: -4.0, z: 4.72 },
  tables: [table(-3.8, 2.2), table(-1.0, 3.5), table(1.45, 2.2), table(-6.35, 3.5)],
  // One guest at a time: 'spots' are in front of the urinal and of the sink, whoever only looks around stops at 'mid'.
  restroom: { door: { x: -4.75, z: -0.8 }, spots: [post(-5.8, -3.7, N), post(-4.7, -3.48, N)], mid: { x: -4.9, z: -2.3 } },
  sink: { x: -4.7, z: -4.05 }, urinal: { x: -5.8, z: -4.22 },
  cart: { if: 'cart', x: -7.05, z: -1.42, w: 0.92, d: 0.76 },
  sign: { if: 'sign', dock: { x: -3.7, z: -0.38 }, deploy: { x: -4.75, z: -0.76 } },
  patrol: [post(-2.4, 0.8, N), post(-4.75, -1.7, N), post(1.75, -0.25, N)],
  inspect: [post(-2.4, 1.1, SOUTH), post(-4.85, -2.1, N), post(1.55, -2.5, W)], // one place in every room
  radio: { if: 'radio', x: 2.1, z: 4.75 },
  spawns: [{ x: -0.5, z: -2.6 }, { x: 0.4, z: -2.6 }, { x: -1.4, z: -2.6 }, { x: 1.3, z: -2.6 }],
  stations: [
    st('lettuce', -2.8, -1.5), st('tomato', -2.14, -1.5), st('carrot', -1.48, -1.5), st('bun', -0.82, -1.5), st('plate', -0.04, -1.55), st('plate', 0.82, -1.55, { if: 'plate2' }),
    st('chop', -3.3, -3.65), st('chop', -2.38, -3.65, { if: 'chop2' }), st('grill', -1.42, -3.65), st('grill', -0.5, -3.65, { if: 'grill2' }),
    st('processor', 0.72, -3.65), st('incinerator', 1.95, -3.65), st('soda', -6.6, -0.32),
  ],
  rooms: {
    restroom: { name: 'Restroom', x0: -7.7, x1: -3.9, z0: -4.6, z1: -0.8, at: [-5.3, -2.5] },
    kitchen: { name: 'Kitchen', x0: -3.9, x1: 2.6, z0: -4.6, z1: -0.8, at: [1.7, -2.2] },
    dining: { name: 'Dining room', x0: -7.7, x1: 2.6, z0: -0.8, z1: 5.3, at: [-2.4, 3.9] },
  },
  staff: [{ x: -0.65, z: -2.7, w: 6.5, d: 3.8 }], // guests never walk here
  onWall: { board: -2.0, clock: 1.95, pans: 0.9, poster: -5.29 },
};

const LAYOUTS = {
  /** Levels 1 to 3: the diner before the alley is opened. */
  small: {
    ...ROAD,
    walls: [...ROAD_WALLS, ...alongZ(2.6, -4.6, 5.37, 1.05, [], 'brick', 0.3)],
    ducks: [{ x: 2.12, z: 4.75 }, { x: -4.25, z: -2.6 }, { x: -7.3, z: 4.75 }],
    hides: [st('stall', -7.0, -3.45, { out: { x: -6.15, z: -2.6 } })],
    edges: [{ x: -2.4, z: 5.6, w: 2.4, d: 0.3 }],
    bounds: [-7.0, 2.1, -3.9, 4.6], span: [-7.9, 2.75], boarded: [[2.6, -2.75], [2.6, 0.85]],
  },
  /** Levels 4 and 5: the full map of the brief. */
  alley: {
    ...ROAD, rim: { x0: -7.75, x1: 6.45, z1: 5.25 },
    walls: [...ROAD_WALLS, ...alongZ(2.6, -4.55, 5.32, 1.05, [[-3.4, -2.1], [0.14, 1.57]], 'brick', 0.3), ...alongZ(6.45, -4.65, 5.37, 0.62, [], 'brick')],
    ducks: [{ x: 6.0, z: 4.85 }, { x: 3.1, z: -4.05 }], den: [3.8, 3.4],
    rooms: { ...ROAD.rooms, alley: { name: 'Smoking alley', x0: 2.6, x1: 6.5, z0: -4.7, z1: 5.5, at: [4.3, 0.9] } },
    smoke: { door: { x: 2.6, z: 0.85 }, spots: [{ x: 4.85, z: -1.05 }, { x: 4.6, z: 0.3 }], fx: -1, fz: 0 },
    patrol: [post(-2.4, 0.8, N), post(-4.75, -1.7, N), post(1.75, -0.25, N), post(4.0, 0.4, N)],
    inspect: [post(-2.4, 1.1, SOUTH), post(-4.85, -2.1, N), post(1.55, -2.5, W), post(4.2, 0.7, SOUTH)],
    hides: [st('stall', -7.0, -3.45, { out: { x: -6.15, z: -2.6 } }), st('dumpster', 5.6, -3.65, { out: { x: 5.1, z: -2.8 } })],
    lamp: { x: 5.85, z: -1.05 }, ashtray: { x: 5.45, z: -0.35 }, lights: [[6.5, -4.3], [6.5, 5.1]], junk: { bags: [6.05, -4.3], hole: [3.8, 3.4] },
    edges: [{ x: 4.5, z: -4.75, w: 4.2, d: 0.3 }, { x: 4.5, z: 5.5, w: 4.2, d: 0.3 }, { x: -2.4, z: 5.6, w: 2.4, d: 0.3 }],
    bounds: [-7.0, 5.8, -3.9, 4.6], span: [-7.9, 6.7],
  },
  /** Levels 6 to 8: prep and grill sit at opposite ends, with the restroom between them. */
  beach: {
    theme: 'beach', rim: { x0: -7.75, x1: 6.45, z1: 5.25 },
    ducks: [{ x: -7.3, z: 4.8 }, { x: 0.15, z: -2.4 }, { x: 3.55, z: 4.85 }],
    entrance: { x: 2.0, z: 4.85 }, mat: { x: 2.0, z: 4.96 }, openSign: { x: -0.6, z: 4.72 },
    patrol: [post(-2.8, 0.7, N), post(-5.55, -0.25, N), post(-0.85, -1.7, N), post(1.95, -0.25, N), post(4.4, 1.9, E)],
    inspect: [post(-2.7, 1.0, SOUTH), post(-4.7, -2.4, W), post(-0.85, -2.1, N), post(2.0, -2.4, E), post(4.5, 1.7, SOUTH)],
    walls: [
      ...alongX(-4.55, -7.89, 6.58, 1.3), ...alongZ(-7.75, -4.65, 5.37, 0.92), ...alongZ(6.45, -4.65, -0.8, 0.92), ...alongZ(6.45, -0.8, 5.37, 0.44),
      ...alongX(5.25, -7.8, 6.5, 0.44, [[1.2, 2.8]]),
      ...alongX(-0.8, -7.7, 6.4, 0.6, [[-6.2, -4.9], [-1.5, -0.2], [1.3, 2.6], [3.6, 4.9]], 'trim'),
      ...alongZ(-3.3, -4.5, -0.8, 1.12), ...alongZ(0.55, -4.5, -0.8, 1.12), ...alongZ(3.1, -0.8, 5.25, 0.6, [[1.8, 3.2]]),
    ],
    tables: [table(-1.5, 2.2), table(-3.9, 3.5), table(0.9, 3.5), table(-6.3, 2.2)],
    restroom: { door: { x: -0.85, z: -0.8 }, spots: [post(-1.35, -3.7, N), post(-0.05, -3.48, N)], mid: { x: -0.8, z: -2.2 } },
    sink: { x: -0.05, z: -4.05 }, urinal: { x: -1.35, z: -4.22 },
    cart: { if: 'cart', x: -2.66, z: -1.42, w: 0.92, d: 0.76 },
    smoke: { door: { x: 3.1, z: 2.5 }, spots: [{ x: 5.1, z: 2.7 }, { x: 4.6, z: 4.0 }], fx: -1, fz: 0 },
    sign: { if: 'sign', dock: { x: 0.35, z: -0.4 }, deploy: { x: -0.85, z: -0.76 } },
    radio: { if: 'radio', x: -7.25, z: 0.2 },
    chute: { if: 'chute', x: -2.7, z: -3.6, w: 0.8, d: 0.72, out: { x: -4.1, z: -2.2 } }, // replaces the stall
    spawns: [{ x: -5.5, z: -2.4 }, { x: 2.3, z: -2.4 }, { x: -6.4, z: -2.4 }, { x: 3.2, z: -2.4 }],
    stations: [
      st('lettuce', -7.28, -2.72), st('tomato', -7.28, -2.06), st('carrot', -7.28, -1.4), st('chop', -7.15, -3.65), st('chop', -6.2, -3.65, { if: 'chop2' }), st('plate', -5.15, -3.65), st('processor', -3.9, -3.65),
      st('bun', 1.05, -3.65), st('plate', 1.83, -3.65, { if: 'plate2' }), st('grill', 2.72, -3.65), st('grill', 3.58, -3.65, { if: 'grill2' }), st('incinerator', 4.6, -3.65), st('soda', 5.75, -3.65),
    ],
    hides: [st('dumpster', 5.65, 0.05, { out: { x: 5.2, z: 1.1 } })],
    lamp: { x: 6.0, z: 4.6 }, ashtray: { x: 5.75, z: 3.4 }, lights: [[6.45, -0.5], [6.45, 5.2]],
    rooms: {
      prep: { name: 'Prep', floor: 'kitchen', x0: -7.7, x1: -3.3, z0: -4.6, z1: -0.8, at: [-5.6, -1.7] },
      restroom: { name: 'Restroom', x0: -3.3, x1: 0.55, z0: -4.6, z1: -0.8, at: [-1.2, -2.2] },
      kitchen: { name: 'Grill', x0: 0.55, x1: 6.5, z0: -4.6, z1: -0.8, at: [3.6, -1.9] },
      dining: { name: 'Dining room', x0: -7.7, x1: 3.1, z0: -0.8, z1: 5.3, at: [-2.6, 1.0] },
      alley: { name: 'Sun deck', x0: 3.1, x1: 6.5, z0: -0.8, z1: 5.3, at: [4.5, 1.7] },
    },
    staff: [{ x: -5.5, z: -2.7, w: 4.4, d: 3.9 }, { x: 3.5, z: -2.7, w: 5.8, d: 3.9 }],
    edges: [{ x: 2.0, z: 5.6, w: 2.4, d: 0.3 }],
    bounds: [-7.0, 5.8, -3.9, 4.6], span: [-7.9, 6.7],
    onWall: { board: -6.4, clock: 4.6, pans: 1.4, poster: -0.74 },
  },
  /** Levels 9 and 10: guests in the north, staff rooms in the south, joined by a one-way belt. */
  moon: {
    theme: 'moon', rim: { x0: -7.75, x1: 6.45, z1: 5.25 },
    ducks: [{ x: -3.65, z: 4.85 }, { x: 3.95, z: 4.85 }],
    entrance: { x: -7.25, z: -2.4 }, mat: { x: -7.4, z: -2.4, side: 'w' }, openSign: { x: -6.7, z: -3.9 },
    patrol: [post(-3.0, -1.0, E), post(0, -0.45, SOUTH), post(4.25, 1.6, SOUTH), post(-5.55, 1.6, SOUTH)],
    inspect: [post(0, -1.0, N), post(4.5, 1.9, SOUTH), post(0.4, 1.55, SOUTH), post(-1.6, 3.6, E), post(-5.4, 2.3, SOUTH)],
    walls: [
      ...alongX(-4.55, -7.89, 6.58, 1.3), ...alongZ(-7.75, -4.65, 5.37, 0.8, [[-3.2, -1.6]]), ...alongZ(6.45, -4.65, 5.37, 0.8),
      ...alongX(5.25, -7.8, 6.5, 0.44),
      ...alongX(0.1, -7.7, 6.4, 0.6, [[-6.2, -4.9], [-0.7, 0.7], [3.6, 4.9]], 'trim'),
      ...alongZ(-3.2, 0.1, 5.25, 0.6, [[3.4, 4.7]]), ...alongZ(3.5, 0.1, 5.25, 0.6, [[3.4, 4.7]]),
    ],
    tables: [table(-1.6, -2.5), table(1.2, -3.45), table(4.0, -2.5), table(-4.4, -3.45)],
    restroom: { door: { x: -5.55, z: 0.1 }, spots: [post(-4.02, 2.85, E), post(-7.1, 1.15, N)], mid: { x: -5.5, z: 2.5 } },
    sink: { x: -7.1, z: 0.58 }, urinal: { x: -3.5, z: 2.85, w: 0.4, d: 0.56, r: -Math.PI / 2 },
    cart: { if: 'cart', x: -7.05, z: 2.15, w: 0.92, d: 0.76 },
    smoke: { door: { x: 4.25, z: 0.1 }, spots: [{ x: 5.0, z: 2.6 }, { x: 4.2, z: 2.0 }], fx: -1, fz: 0 },
    sign: { if: 'sign', dock: { x: -4.3, z: -0.28 }, deploy: { x: -5.55, z: 0.04 } },
    radio: { if: 'radio', x: 6.0, z: -0.6 },
    belt: { if: 'belt', x0: -6.4, x1: 5.2, z0: 3.6, z1: 4.5, vx: 1.7 },
    spawns: [{ x: -0.5, z: 1.5 }, { x: 0.5, z: 1.5 }, { x: -1.5, z: 1.5 }, { x: 1.5, z: 1.5 }],
    stations: [
      st('chop', -2.62, 0.6), st('chop', -1.62, 0.6, { if: 'chop2' }), st('grill', 1.18, 0.6), st('grill', 2.04, 0.6, { if: 'grill2' }), st('incinerator', 2.95, 0.6),
      st('lettuce', -1.3, 2.45), st('tomato', -0.64, 2.45), st('carrot', 0.02, 2.45), st('bun', 0.68, 2.45), st('plate', 1.46, 2.45), st('plate', 2.32, 2.45, { if: 'plate2' }),
      st('processor', 1.6, 4.82, { d: 0.6 }), st('soda', 5.85, -3.7),
    ],
    hides: [st('stall', -3.87, 0.85, { out: { x: -4.3, z: 2.0 } }), st('dumpster', 5.65, 0.7, { out: { x: 5.2, z: 1.7 } })],
    lamp: { x: 6.0, z: 3.0 }, ashtray: { x: 5.95, z: 2.2 }, lights: [[6.45, 0.4], [6.45, 5.1]],
    rooms: {
      dining: { name: 'Dining room', x0: -7.7, x1: 6.5, z0: -4.6, z1: 0.1, at: [-0.2, -1.2] },
      restroom: { name: 'Restroom', x0: -7.7, x1: -3.2, z0: 0.1, z1: 5.3, at: [-5.4, 3.0] },
      kitchen: { name: 'Kitchen', x0: -3.2, x1: 3.5, z0: 0.1, z1: 5.3, at: [0.1, 3.3] },
      alley: { name: 'Crater', x0: 3.5, x1: 6.5, z0: 0.1, z1: 5.3, at: [4.2, 3.2] },
    },
    staff: [{ x: 0.15, z: 2.7, w: 6.7, d: 5.0 }],
    edges: [{ x: -8.1, z: -2.4, w: 0.3, d: 2.4 }],
    bounds: [-7.0, 5.8, -3.9, 4.8], span: [-7.9, 6.7], toss: 3.6, // things fly further up here
    onWall: { board: 2.6, clock: -0.2, pans: 0, poster: -2.9 },
  },
  /** Levels 11 to 13: a castle. The processor stands in the cellar below the kitchen, next to the hooks. Nobody but the chefs knows that room. */
  castle: {
    theme: 'castle', rim: { x0: -7.75, x1: 6.45, z1: 5.25 },
    ducks: [{ x: 6.0, z: 4.75 }, { x: 6.0, z: -1.4 }, { x: -5.5, z: 2.6 }],
    signX: -5.0, entrance: { x: -1.1, z: 4.85 }, mat: { x: -1.1, z: 4.96 }, openSign: { x: -2.65, z: 4.72 },
    patrol: [post(-1.2, 0.3, N), post(-4.75, -1.7, N), post(1.35, -0.2, N), post(-5.9, 3.7, W)],
    inspect: [post(-1.1, 2.4, N), post(-4.85, -2.1, N), post(0.9, -2.4, W), post(-5.9, 3.7, SOUTH)], // the cellar is not on their map
    walls: [
      ...alongX(-4.55, -7.89, 6.58, 1.3), ...alongZ(-7.75, -4.65, 5.37, 0.92), ...alongZ(6.45, -4.65, 5.37, 0.62),
      ...alongX(5.25, -7.8, 2.1, 0.44, [[-1.9, -0.3]], 'wall', 0.24), ...alongX(5.25, 2.1, 6.5, 0.1, [], 'wall', 0.24),
      ...alongZ(-3.9, -4.55, -0.85, 1.12, [[-2.65, -1.4]]), ...alongX(-0.8, -7.7, -3.77, 0.72, [[-5.44, -4.06]], 'wall', 0.26),
      ...alongX(-0.8, -3.77, 6.4, 0.56, [[0.78, 1.97], [2.3, 3.5]], 'trim'),
      ...alongZ(2.12, -0.7, 5.25, 0.72), ...alongZ(3.6, -0.7, 0.9, 0.5, [], 'rail', 0.12),
      ...alongX(2.2, -7.7, -5.0, 0.6, [[-6.3, -5.26]]), ...alongZ(-5.1, 2.2, 5.25, 0.6),
    ],
    tables: [table(-2.9, 1.2), table(0.5, 1.4), table(-3.05, 3.5), table(0.75, 3.7), table(-6.45, 0.62)],
    restroom: { door: { x: -4.75, z: -0.8 }, spots: [post(-5.8, -3.7, N), post(-4.7, -3.48, N)], mid: { x: -4.9, z: -2.3 } },
    sink: { x: -4.7, z: -4.05 }, urinal: { x: -5.8, z: -4.22 },
    cart: { if: 'cart', x: -7.05, z: -1.42, w: 0.92, d: 0.76 },
    chute: { if: 'chute', x: -7.1, z: -3.6, w: 0.8, d: 0.72, out: { x: 5.0, z: 4.35 } },
    smoke: { door: { x: -5.78, z: 2.2 }, spots: [{ x: -6.55, z: 4.15 }, { x: -5.75, z: 4.55 }], fx: 0, fz: 1 },
    sign: { if: 'sign', dock: { x: -3.7, z: -0.38 }, deploy: { x: -4.75, z: -0.76 } },
    radio: { if: 'radio', x: 1.7, z: 4.8 },
    spawns: [{ x: -0.6, z: -2.6 }, { x: 0.3, z: -2.6 }, { x: -1.5, z: -2.6 }, { x: 1.2, z: -2.6 }],
    stations: [
      st('lettuce', -2.9, -1.5), st('tomato', -2.24, -1.5), st('carrot', -1.58, -1.5), st('bun', -0.92, -1.5), st('plate', -0.12, -1.55),
      st('incinerator', -3.15, -3.65), st('chop', -1.9, -3.65), st('chop', -0.98, -3.65, { if: 'chop2' }), st('plate', 0.0, -3.65, { if: 'plate2' }), st('grill', 1.0, -3.65), st('grill', 1.92, -3.65, { if: 'grill2' }), st('soda', 5.75, -3.65),
      st('processor', 4.75, -0.1), st('hook', 3.3, 2.75), st('hook', 5.7, 2.75, { if: 'hook2', model: 'hook_post2', side: -1, bodyX: 0.24, itemX: -0.27 }),
    ],
    hides: [], // there is no need to hide anybody: both ways down lead to the hooks
    well: { if: 'well', x: -6.9, z: 2.9, w: 1.02, d: 0.92, out: { x: 3.4, z: 4.35 } },
    blocks: [{ x: 3.35, z: -4.05, w: 1.5, d: 0.5 }, { x: 4.55, z: -1.35, w: 1.7, d: 0.62 }], // a shelf with jars and three barrels
    lights: [[-7.75, 2.2], [-7.75, 5.1]],
    rooms: {
      restroom: { name: 'Restroom', x0: -7.7, x1: -3.9, z0: -4.6, z1: -0.8, at: [-5.3, -2.5] },
      kitchen: { name: 'Kitchen', x0: -3.9, x1: 6.5, z0: -4.6, z1: -0.8, at: [1.7, -2.3] },
      dining: { name: 'Great hall', x0: -7.7, x1: 2.12, z0: -0.8, z1: 5.3, at: [-1.3, 2.4], floors: [[-7.7, 2.12, -0.8, 2.2], [-5.1, 2.12, 2.2, 5.3]] },
      alley: { name: 'Courtyard', x0: -7.7, x1: -5.1, z0: 2.2, z1: 5.3, at: [-6.4, 3.9] },
      cellar: { name: 'Secret cellar', x0: 2.12, x1: 6.5, z0: -0.8, z1: 5.3, at: [4.4, 1.5], secret: true },
    },
    pit: { deep: 0.55, stairs: { x0: 2.25, x1: 3.55, z0: -0.7, z1: 0.9 } }, // only for the eyes: the rules know no height
    staff: [{ x: 1.3, z: -2.7, w: 10.4, d: 3.9 }, { x: 4.3, z: 2.2, w: 4.4, d: 6.3 }],
    edges: [{ x: -1.1, z: 5.6, w: 2.4, d: 0.3 }],
    bounds: [-7.0, 5.8, -3.9, 4.8], span: [-7.9, 6.7],
    onWall: { board: -0.4, clock: -2.9, pans: 0, poster: -5.29 },
  },
  /**
   * Levels 14 and up: a fair at night. The kitchen is in a wagon in the west, the guests eat in the big top, and the rides stand
   * along the midway in the east. A passage behind the scenes joins kitchen and rides, and no guest ever looks in there.
   */
  fair: {
    theme: 'fair', rim: { x0: -7.75, x1: 6.45, z1: 5.25 },
    ducks: [{ x: 3.35, z: 4.8 }, { x: -7.3, z: 4.8 }, { x: 2.45, z: 4.8 }],
    entrance: { x: -0.2, z: 4.85 }, mat: { x: -0.2, z: 4.96 }, openSign: { x: -1.4, z: 4.72 },
    gate: { x: 2.9, z: 1.7 }, // to the rides
    ring: { x: 0.15, z: 1.4, r: 2.2 }, // the middle of the big top
    patrol: [post(0.1, 0.4, N), post(-5.3, 3.0, W), post(4.2, 1.7, N)],
    inspect: [post(0.1, 1.9, SOUTH), post(4.2, 1.7, N), post(-0.6, -3.2, W), post(-4.8, -2.5, W), post(-5.6, 2.8, SOUTH)],
    walls: [
      ...alongX(-4.55, -7.89, 6.58, 1.3), ...alongZ(-7.75, -4.65, 5.37, 0.92), ...alongZ(6.45, -4.65, 5.37, 0.62),
      ...alongX(5.25, -7.8, 6.5, 0.44, [[-1.0, 0.6]], 'wall', 0.24),
      ...alongX(0.6, -7.7, -2.47, 0.72, [[-6.6, -5.55]], 'wall', 0.26), ...alongZ(-4.4, 0.73, 5.25, 0.72, [[2.3, 3.6]]),
      ...alongZ(-2.6, -2.55, 0.73, 0.66, [[-1.55, -0.25]]), ...alongX(-2.55, -2.73, 3.03, 0.6, [], 'trim'), ...alongZ(2.9, -2.41, 5.25, 0.66, [[1.0, 2.4]]),
    ],
    tables: [table(0.9, -1.3), table(-0.95, 1.45), table(1.55, 3.45), table(-3.35, 3.95), table(-3.2, 1.35)],
    restroom: { door: { x: -4.4, z: 2.95 }, spots: [post(-6.93, 3.3, W), post(-7.1, 1.62, N)], mid: { x: -5.6, z: 3.0 } },
    sink: { x: -7.1, z: 1.05 }, urinal: { x: -7.45, z: 3.3, w: 0.4, d: 0.56, r: Math.PI / 2 },
    cart: { if: 'cart', x: -5.02, z: 4.68, w: 0.92, d: 0.76 },
    sign: { if: 'sign', dock: { x: -4.0, z: 2.0 }, deploy: { x: -4.36, z: 2.95 } },
    radio: { if: 'radio', x: 2.4, z: -2.1 },
    spawns: [{ x: -5.6, z: -2.5 }, { x: -4.6, z: -2.5 }, { x: -6.45, z: -2.5 }, { x: -3.6, z: -2.5 }],
    stations: [
      st('chop', -7.1, -3.65), st('chop', -6.15, -3.65, { if: 'chop2' }), st('grill', -5.15, -3.65), st('grill', -4.3, -3.65, { if: 'grill2' }),
      st('lettuce', -7.28, -2.35), st('tomato', -7.28, -1.69), st('carrot', -7.28, -1.03), st('bun', -7.28, -0.37), st('plate', -5.2, -1.4), st('plate', -4.34, -1.4, { if: 'plate2' }),
      st('incinerator', -3.4, 0.05), st('processor', 1.3, -3.95), st('soda', -2.05, -2.05), st('chair', 5.35, -1.55), st('mind', 5.35, 0.85), st('facial', 5.35, 3.2),
    ],
    hides: [st('stall', -5.02, 1.28, { out: { x: -5.5, z: 2.4 } }), st('dumpster', 5.72, -3.72, { out: { x: 5.0, z: -2.8 } })],
    blocks: [{ kind: 'tarp', x: 5.05, z: 3.65, w: 2.0, d: 1.8, not: 'facial' }, { kind: 'popcorn', x: 6.0, z: 1.2, w: 0.56, d: 0.7, not: 'mind' }], // something big under a tarpaulin, and a popcorn cart
    lights: [[6.45, -4.4], [6.45, 5.1]],
    rooms: {
      restroom: { name: 'Restroom', x0: -7.7, x1: -4.4, z0: 0.6, z1: 5.3, at: [-5.9, 4.2] },
      kitchen: { name: 'Kitchen', x0: -7.7, x1: -2.6, z0: -4.6, z1: 0.6, at: [-4.7, -2.5] },
      backstage: { name: 'Backstage', floor: 'kitchen', x0: -2.6, x1: 2.9, z0: -4.6, z1: -2.55, at: [-0.7, -3.4] },
      dining: { name: 'Big top', x0: -4.4, x1: 2.9, z0: -2.55, z1: 5.3, at: [0.2, 0.2], floors: [[-2.6, 2.9, -2.55, 5.3], [-4.4, -2.6, 0.6, 5.3]] },
      alley: { name: 'Midway', x0: 2.9, x1: 6.5, z0: -4.7, z1: 5.5, at: [4.2, 0.9] },
    },
    staff: [{ x: -5.15, z: -2.05, w: 5.1, d: 5.3 }, { x: 0.15, z: -3.65, w: 5.6, d: 2.2 }],
    edges: [{ x: -0.2, z: 5.6, w: 2.4, d: 0.3 }],
    bounds: [-7.0, 5.8, -3.9, 4.8], span: [-7.9, 6.7],
    onWall: { board: -5.6, clock: -3.3, pans: 0, poster: 4.1 },
  },
  /** Between two shifts: the night shop, see market.js. Tools along the back wall, things for one shift in the middle, the big machines and the way out in the east. */
  shop: {
    theme: 'market', rim: { x0: -6.5, x1: 6.5, z1: 3.7 },
    walls: [...alongX(-4.1, -6.64, 6.64, 1.3), ...alongZ(-6.5, -4.2, 3.8, 0.62), ...alongZ(6.5, -4.2, 3.8, 0.62, [[0.1, 1.7]]), ...alongX(3.7, -6.6, 6.6, 0.36)],
    tables: [], stations: [], hides: [], ducks: [], staff: [],
    stands: [
      ...kindOfGear('tool').filter((id) => !GEAR[id].big).map((id, i) => ({ id, x: -5.7 + i * 1.14, z: -3.4, w: 0.88, d: 0.66 })),
      ...kindOfGear('treat').map((id, i) => ({ id, x: -4.95 + i * 1.12, z: -0.75, w: 0.8, d: 0.7 })),
      ...kindOfGear('gadget').map((id, i) => ({ id, x: -4.95 + i * 1.12, z: 1.75, w: 0.8, d: 0.7 })),
      ...kindOfGear('tool').filter((id) => GEAR[id].big).map((id, i) => ({ id, x: 2.95 + (i % 2) * 1.87, z: i < 2 ? -0.7 : 1.85, w: 1.16, d: 0.96 })),
    ],
    till: { x: 5.45, z: -2.35, w: 1.3, d: 0.6 }, keeper: { x: 5.45, z: -3.15 }, exit: { x: 6.1, z: 0.9 },
    entrance: { x: 6.1, z: 0.9 }, spawns: [{ x: -5.6, z: 0.1 }, { x: -5.6, z: 0.9 }, { x: -4.7, z: 0.1 }, { x: -4.7, z: 0.9 }],
    rooms: { hall: { name: 'Night shop', floor: 'market', x0: -6.5, x1: 6.5, z0: -4.1, z1: 3.7, at: [0, 0.5] } },
    edges: [{ x: 6.85, z: 0.9, w: 0.3, d: 2.4 }],
    bounds: [-5.8, 5.8, -3.4, 3.1], span: [-6.7, 6.7],
  },
};

const box = (b) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 });
export const inside = (r, p) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;

class DinerMap {
  constructor(layout, tables, has) {
    const def = LAYOUTS[layout], on = (o) => !!o && (!o.if || has.includes(o.if)) && !has.includes(o.not);
    Object.assign(this, def, { layout, tables: def.tables.slice(0, tables) });
    this.stations = def.stations.map((s) => ({ w: 0.78, d: 0.68, ...KINDS[s.kind], ...s })).filter(on);
    this.hides = def.hides.map((h) => ({ ...HIDES[h.kind], ...h })).filter(on);
    this.blocks = (def.blocks || []).filter(on);
    for (const k of ['sign', 'radio', 'chute', 'well', 'belt', 'cart']) this[k] = on(def[k]) ? def[k] : null;
    for (const k of ['restroom', 'smoke']) if (def[k]) { // where guests stand on a break, and which way they look
      const { fx, fz, spots, mid = spots[spots.length - 1] } = def[k];
      this[k] = { ...def[k], mid, spots: spots.map((s) => ({ fx, fz, ...s })) };
    }
    this.rides = this.stations.filter((s) => s.ride).map((s) => s.kind);
    for (const s of this.stations) if (s.ride) {
      const at = { x: s.x + s.step[0], z: s.z + s.step[1] }, [x, y, z] = s.seat;
      this[s.kind] = { door: def.gate, mid: at, spots: [{ ...at, fx: 0, fz: 1 }], seat: { x: s.x + x, y, z: s.z + z } };
    }
    /** Is there a place for a break besides the restroom? */
    this.outing = !!this.smoke || this.rides.length > 0;
    this.toss ??= 2.5;
    this.stands ??= null; // only in the shop
    const size = (o, w, d) => o && { x: o.x, z: o.z, w, d };
    this.props = [ // block movement, not sight
      ...this.tables.map((t) => size(t, 1.34, 0.82)), ...this.stations.map((s) => size(s, s.w, s.d)), ...this.hides, size(this.openSign, 0.84, 0.26), size(this.sink, 0.74, 0.48), size(this.urinal, this.urinal?.w ?? 0.56, this.urinal?.d ?? 0.4),
      size(this.lamp, 0.22, 0.22), size(this.ashtray, 0.34, 0.34), size(this.radio, 0.5, 0.36), this.chute, this.well, this.cart, ...this.blocks, ...(this.stands || []), this.till,
    ].filter(Boolean);
    this.sight = this.walls.map(box);
    this.barrier = [...this.sight, ...this.edges.map(box)];
    this.solid = [...this.walls, ...this.props, ...this.edges].map(box);
    this.guests = new Nav([...this.solid, ...this.staff.map(box)], ALIEN_R + 0.02);
  }
  /** Height of the floor at a point. The cellar lies deeper, with stairs that lead down to it. */
  level(x, z) {
    const { pit, rooms: { cellar: r } } = this;
    if (!pit || x < r.x0 || z < r.z0) return 0;
    const { x0, x1, z0, z1 } = pit.stairs;
    return -pit.deep * (x > x0 && x < x1 ? Math.min(1, Math.max(0, (z - z0) / (z1 - z0))) : 1);
  }
  station(kind) { return this.stations.findIndex((s) => s.kind === kind); }
  /** Ways for somebody who may go everywhere, staff rooms included. */
  get roam() { return (this.anywhere ??= new Nav(this.solid, ALIEN_R + 0.02)); }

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
const CELL = 0.2, X0 = -7.8, Z0 = -4.8, NX = 74, NZ = 53; // covers the largest map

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
  /** The closest place to `p` where somebody can stand, or null. */
  near(p) { const i = this.cell(p); return i < 0 ? null : { x: X0 + (i % NX) * CELL, z: Z0 + Math.floor(i / NX) * CELL }; }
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
    return this.straighten(from, [...pts, { x: to.x, z: to.z }]);
  }
  /** The same way for a goal that is asked for only once, such as somebody who walks about: looks for this one way instead of mapping the whole floor. */
  route(from, to) {
    const goal = this.cell(to), start = this.cell(from);
    if (goal < 0 || start < 0) return null;
    const gx = goal % NX, gz = (goal - gx) / NX, cost = new Float32Array(NX * NZ).fill(Infinity), back = new Int16Array(NX * NZ).fill(-1), heap = [], rank = [];
    const put = (i, f) => { let n = heap.length; for (; n > 0; n = (n - 1) >> 1) { const up = (n - 1) >> 1; if (rank[up] <= f) break; heap[n] = heap[up]; rank[n] = rank[up]; } heap[n] = i; rank[n] = f; };
    const take = () => {
      const top = heap[0], i = heap.pop(), f = rank.pop(), len = heap.length;
      if (!len) return top;
      let n = 0;
      for (let k = 1; k < len; k = 2 * n + 1) { if (k + 1 < len && rank[k + 1] < rank[k]) k++; if (rank[k] >= f) break; heap[n] = heap[k]; rank[n] = rank[k]; n = k; }
      heap[n] = i;
      rank[n] = f;
      return top;
    };
    cost[start] = 0;
    put(start, 0);
    const seen = new Uint8Array(NX * NZ);
    while (heap.length) {
      const i = take();
      if (i === goal) break;
      if (seen[i]) continue;
      seen[i] = 1;
      const x = i % NX, z = (i - x) / NX;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const a = x + dx, b = z + dz, j = b * NX + a;
        if ((!dx && !dz) || a < 0 || b < 0 || a >= NX || b >= NZ || !this.open[j] || seen[j]) continue;
        if (dx && dz && (!this.open[z * NX + a] || !this.open[b * NX + x])) continue; // no cutting corners
        const c = cost[i] + (dx && dz ? 1.414 : 1) * (this.open[j] === 1 ? 1.6 : 1);
        if (c >= cost[j] - 1e-4) continue;
        cost[j] = c;
        back[j] = i;
        const ax = Math.abs(a - gx), az = Math.abs(b - gz);
        put(j, c + Math.max(ax, az) + 0.414 * Math.min(ax, az));
      }
    }
    if (cost[goal] === Infinity) return null;
    const pts = [{ x: to.x, z: to.z }];
    for (let i = goal; i >= 0; i = back[i]) pts.push({ x: X0 + (i % NX) * CELL, z: Z0 + Math.floor(i / NX) * CELL });
    return this.straighten(from, pts.reverse());
  }
  /** Leave out every point of a way that can be skipped. */
  straighten(from, pts) {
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
export const shopMap = () => makeMap('shop', 0);
/** @returns {DinerMap} the same object for the same arguments */
export function makeMap(layout, tables = 3, has = []) {
  const key = [layout, tables, ...[...has].sort()].join();
  if (!made.has(key)) made.set(key, new DinerMap(layout, tables, has));
  return made.get(key);
}
