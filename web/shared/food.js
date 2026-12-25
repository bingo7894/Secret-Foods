// Everything that can be carried, cooked and ordered. A dish is a plate with a set of parts on it, in any order.
export const [BOAR, DEER, OCTO, COP, CHICK] = [0, 1, 2, 3, 4];

/** Item kinds. Which meat belongs to whom is in MEAT below. */
export const K = {
  RAW_BOAR: 0, RAW_DEER: 1, RAW_OCTO: 2, RAW_COP: 3,
  CUT_BOAR: 4, CUT_DEER: 5, CUT_OCTO: 6, CUT_COP: 7,
  GRL_BOAR: 8, GRL_DEER: 9, GRL_OCTO: 10, GRL_COP: 11,
  LETTUCE: 12, TOMATO: 13, CARROT: 14, BUN: 15,
  CUT_LETTUCE: 16, CUT_TOMATO: 17, CUT_CARROT: 18,
  BURNT: 19, SODA: 20, CAP: 21, ANTLER: 22, RADIO: 23,
  CAKE: 24, TOY: 25, DONUT: 26, SMOKE: 27, SPARKLE: 28, DISGUISE: 29, // out of a chef's pocket, see gadgets.js
  // What guests are stuffed with, one per species: as it comes out in the cellar, and grilled.
  LINK_BOAR: 30, LINK_DEER: 31, INK_OCTO: 32, GRL_LINK_BOAR: 34, GRL_LINK_DEER: 35, GRL_INK_OCTO: 36,
  // What the rides at the night fair make out of anybody, see rides.js: done to a turn, or still raw and then grilled.
  THIGH: 37, FACE: 38, GRL_FACE: 39, BRAIN: 40, GRL_BRAIN: 41,
  RAW_CHICK: 42, CUT_CHICK: 43, GRL_CHICK: 44, CASE: 45, // the businessman and his briefcase, see rooster.js
};
/** What can lie on a plate, one bit each. A plate is the item kind PLATE + those bits. */
export const P = { LETTUCE: 1, TOMATO: 2, CARROT: 4, BUN: 8, BOAR: 16, DEER: 32, OCTO: 64, COP: 128, LINK_BOAR: 256, LINK_DEER: 512, INK: 1024, THIGH: 2048, FACE: 4096, BRAIN: 8192, CHICK: 16384 };
export const PLATE = 65536;
/** The rides and their food: as it comes off, as it goes on a plate, and the part it is there. */
const RIDE = { chair: [K.THIGH, K.THIGH, P.THIGH], facial: [K.FACE, K.GRL_FACE, P.FACE], mind: [K.BRAIN, K.GRL_BRAIN, P.BRAIN] };
const rideWhere = (ok) => Object.keys(RIDE).find((id) => ok(RIDE[id])) || '';
/** The ride that a piece of food comes from, or ''. */
export const rideOf = (k) => rideWhere(([raw, ready]) => k === raw || k === ready);
const isRawCatch = (k) => k === K.FACE || k === K.BRAIN;
/** `meat` of a dish that does not ask for a species. */
export const ANYBODY = 9;

/** The meat of every species: raw, chopped, grilled, and the part of a dish that it becomes. */
const MEAT = [
  [K.RAW_BOAR, K.CUT_BOAR, K.GRL_BOAR, P.BOAR], [K.RAW_DEER, K.CUT_DEER, K.GRL_DEER, P.DEER], [K.RAW_OCTO, K.CUT_OCTO, K.GRL_OCTO, P.OCTO],
  [K.RAW_COP, K.CUT_COP, K.GRL_COP, P.COP], [K.RAW_CHICK, K.CUT_CHICK, K.GRL_CHICK, P.CHICK],
];
const whose = (k, step) => MEAT.findIndex((m) => m[step] === k);
/** The meat of a species, or -1 for nobody. */
export const rawOf = (sp) => MEAT[sp]?.[0] ?? -1;
export const cutOf = (sp) => MEAT[sp]?.[1] ?? -1;
export const grilledOf = (sp) => MEAT[sp]?.[2] ?? -1;

export const isRawMeat = (k) => whose(k, 0) >= 0;
/** What a guest is stuffed with, before or after the grill. */
export const isFill = (k) => k >= K.LINK_BOAR && k <= K.GRL_INK_OCTO;
const isRawFill = (k) => k >= K.LINK_BOAR && k <= K.INK_OCTO;
/** Ready for the grill: chopped meat, fillings as they are, and what comes raw off a ride. */
export const isCutMeat = (k) => whose(k, 1) >= 0 || isRawFill(k) || isRawCatch(k);
export const isGrilled = (k) => whose(k, 2) >= 0 || (k >= K.GRL_LINK_BOAR && k <= K.GRL_INK_OCTO) || k === K.GRL_FACE || k === K.GRL_BRAIN;
/** The species a piece of meat or a filling comes from, or -1. */
export const speciesOf = (k) => (isFill(k) ? (k - K.LINK_BOAR) % 4 : Math.max(whose(k, 0), whose(k, 1), whose(k, 2)));
export const isRawVeg = (k) => k >= K.LETTUCE && k <= K.CARROT;
export const isPlate = (k) => k >= PLATE;
export const isGadget = (k) => k >= K.CAKE && k <= K.DISGUISE;
export const isEvidence = (k) => k === K.CAP || k === K.ANTLER || k === K.RADIO || k === K.CASE;
/** Goes on the chop board. */
export const isChoppable = (k) => isRawMeat(k) || isRawVeg(k) || k === K.CASE;
/** What the knife makes of it. */
export const chopped = (k) => (isRawMeat(k) ? cutOf(speciesOf(k)) : k + 4);
/** What the grill makes of it. */
export const grilled = (k) => (isFill(k) ? k + 4 : isRawCatch(k) ? k + 1 : grilledOf(speciesOf(k)));
const READY = { [K.BUN]: P.BUN, [K.THIGH]: P.THIGH, [K.GRL_FACE]: P.FACE, [K.GRL_BRAIN]: P.BRAIN };
/** The part this item becomes on a plate, or 0 when it is not ready for one. */
export const partOf = (k) => READY[k] ?? MEAT[whose(k, 2)]?.[3] ?? (isGrilled(k) ? P.LINK_BOAR << (k - K.GRL_LINK_BOAR) : k >= K.CUT_LETTUCE && k <= K.CUT_CARROT ? P.LETTUCE << (k - K.CUT_LETTUCE) : 0);

export const PART_NAMES = { [P.LETTUCE]: 'Lettuce', [P.TOMATO]: 'Tomato', [P.CARROT]: 'Carrot', [P.BUN]: 'Bun', [P.BOAR]: 'Boar', [P.DEER]: 'Venison', [P.OCTO]: 'Octo', [P.COP]: 'Officer', [P.LINK_BOAR]: 'Boar sausages', [P.LINK_DEER]: 'Deer sausages', [P.INK]: 'Ink noodles', [P.THIGH]: 'Crispy thigh', [P.FACE]: 'Crispy face', [P.BRAIN]: 'Fried brain', [P.CHICK]: 'Chicken' };
/** For a part that comes from a guest: the species and whether it is the filling, or the ride that makes it and what comes off there (`raw`). Otherwise null. */
export function sourceOf(part) {
  const ride = rideWhere((r) => r[2] === part), sp = whose(part, 3);
  return ride ? { sp: -1, fill: false, ride, raw: RIDE[ride][0] } : sp >= 0 ? { sp, fill: false } : part >= P.LINK_BOAR ? { sp: Math.log2(part / P.LINK_BOAR), fill: true } : null;
}
const ITEM = [
  'raw boar', 'raw venison', 'raw octo', 'raw officer', 'chopped boar', 'chopped venison', 'chopped octo', 'chopped officer',
  'grilled boar', 'grilled venison', 'takoyaki balls', 'grilled officer', 'lettuce', 'tomato', 'carrot', 'bun',
  'chopped lettuce', 'sliced tomato', 'sliced carrot', 'burnt meat', 'chili soda', 'cap', 'antler', 'police radio',
  'cake', 'squeaky toy', 'police donut', 'smoke bomb', 'sparkle bomb', 'party disguise',
  'boar sausages', 'deer sausages', 'ink noodles', '', 'grilled sausages', 'grilled deer sausages', 'fried ink noodles', 'crispy thigh', 'face', 'crispy face', 'brain', 'fried brain',
  'raw chicken', 'chopped chicken', 'grilled chicken', 'briefcase',
];

/** `meat` is the species somebody has to give up for it, or -1. `fill`: it takes what they are stuffed with, see the hooks in the cellar. `ride`: it takes ANYBODY who sits down on that ride, see rides.js. */
export const RECIPES = {
  garden: { name: 'Garden Salad', parts: P.LETTUCE | P.TOMATO, price: 35, meat: -1 },
  crunch: { name: 'Crunch Salad', parts: P.LETTUCE | P.CARROT, price: 40, meat: -1 },
  rainbow: { name: 'Rainbow Salad', parts: P.LETTUCE | P.TOMATO | P.CARROT, price: 55, meat: -1 },
  boar: { name: 'Boar Burger', parts: P.BUN | P.BOAR | P.LETTUCE, price: 80, meat: BOAR },
  deer: { name: 'Venison Burger', parts: P.BUN | P.DEER | P.TOMATO, price: 90, meat: DEER },
  octo: { name: 'Takoyaki Plate', parts: P.OCTO | P.LETTUCE | P.CARROT, price: 105, meat: OCTO },
  ceo: { name: 'CEO Burger', parts: P.BUN | P.CHICK | P.CARROT, price: 100, meat: CHICK },
  hotdog: { name: 'Boar Hot Dog', parts: P.BUN | P.LINK_BOAR | P.TOMATO, price: 125, meat: BOAR, fill: true },
  platter: { name: 'Hunter Platter', parts: P.LINK_DEER | P.LETTUCE | P.CARROT, price: 135, meat: DEER, fill: true },
  noodles: { name: 'Ink Noodles', parts: P.INK | P.TOMATO | P.CARROT, price: 150, meat: OCTO, fill: true },
  thighs: { name: 'Thunder Thighs', parts: P.THIGH | P.LETTUCE | P.CARROT, price: 115, meat: ANYBODY, ride: 'chair' },
  crispy: { name: 'Crispy Face', parts: P.FACE | P.LETTUCE | P.TOMATO, price: 120, meat: ANYBODY, ride: 'facial' },
  thought: { name: 'Food for Thought', parts: P.BRAIN | P.TOMATO | P.CARROT, price: 130, meat: ANYBODY, ride: 'mind' },
  special: { name: 'Officer Special', parts: P.COP, price: 90, meat: COP }, // nobody orders it, everybody accepts it
};
export const partsOf = (mask) => Object.values(P).filter((b) => mask & b);
/** The finished dish on a plate, or null while something is missing. */
export const dishOf = (k) => (isPlate(k) ? Object.keys(RECIPES).find((id) => RECIPES[id].parts === k - PLATE) || null : null);
/** May this part join a plate that already holds `mask`? Only if some dish on tonight's menu can still come of it. */
export function fits(mask, part, menu) {
  if (mask & part) return false;
  const all = mask | part;
  return [...menu, 'special'].some((id) => (RECIPES[id].parts & all) === all);
}
export const itemName = (k) => (isPlate(k) ? (dishOf(k) ? RECIPES[dishOf(k)].name : 'plate') : ITEM[k]);

/** Everything that differs between species. `drag` is the solo drag speed, `yield` how many pieces the processor makes, `he` stands at the urinal, `fill` is what they are stuffed with. `pace`, `patience` and `pays`: as a share of what is usual. */
export const SPECIES = [
  { name: 'Boar', he: true, dish: 'boar', fill: K.LINK_BOAR, drag: 0.55, yield: 2, vision: 3.6, evidence: K.CAP, goo: [[0, 0]] },
  { name: 'Deer', dish: 'deer', fill: K.LINK_DEER, drag: 0.65, yield: 1, vision: 4.2, evidence: K.ANTLER, goo: [[0, 0]] },
  // Octo-folk drop no item: their evidence is a second puddle.
  { name: 'Octo', he: true, dish: 'octo', fill: K.INK_OCTO, drag: 0.65, yield: 1, vision: 3.6, evidence: null, goo: [[-0.35, 0.1], [0.65, 0.4]] },
  { name: 'Officer', dish: 'special', fill: K.DONUT, drag: 0.55, yield: 1, vision: 4.2, evidence: K.RADIO, goo: [[0, 0]] },
  { name: 'Chicken', he: true, dish: 'ceo', fill: null, drag: 0.7, yield: 1, vision: 3.8, evidence: K.CASE, goo: [[0, 0]], pace: 1.15, patience: 0.8, pays: 1.25 },
];
