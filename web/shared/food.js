// Everything that can be carried, cooked and ordered. A dish is a plate with a set of parts on it, in any order.
export const [BOAR, DEER, OCTO, COP] = [0, 1, 2, 3];

/** Item kinds. Meat comes in blocks of four, one per species: raw, then chopped, then grilled. */
export const K = {
  RAW_BOAR: 0, RAW_DEER: 1, RAW_OCTO: 2, RAW_COP: 3,
  CUT_BOAR: 4, CUT_DEER: 5, CUT_OCTO: 6, CUT_COP: 7,
  GRL_BOAR: 8, GRL_DEER: 9, GRL_OCTO: 10, GRL_COP: 11,
  LETTUCE: 12, TOMATO: 13, CARROT: 14, BUN: 15,
  CUT_LETTUCE: 16, CUT_TOMATO: 17, CUT_CARROT: 18,
  BURNT: 19, SODA: 20, CAP: 21, ANTLER: 22, RADIO: 23,
  CAKE: 24, TOY: 25, DONUT: 26, SMOKE: 27, SPARKLE: 28, DISGUISE: 29, // out of a chef's pocket, see gadgets.js
};
/** What can lie on a plate, one bit each. A plate is the item kind PLATE + those bits. */
export const P = { LETTUCE: 1, TOMATO: 2, CARROT: 4, BUN: 8, BOAR: 16, DEER: 32, OCTO: 64, COP: 128 };
export const PLATE = 256;

export const isRawMeat = (k) => k >= 0 && k <= 3;
export const isCutMeat = (k) => k >= 4 && k <= 7;
export const isGrilled = (k) => k >= 8 && k <= 11;
export const isRawVeg = (k) => k >= K.LETTUCE && k <= K.CARROT;
export const isPlate = (k) => k >= PLATE;
export const isGadget = (k) => k >= K.CAKE && k <= K.DISGUISE;
export const isEvidence = (k) => k === K.CAP || k === K.ANTLER || k === K.RADIO;
/** Goes on the chop board. */
export const isChoppable = (k) => isRawMeat(k) || isRawVeg(k);
export const chopped = (k) => k + 4;
/** The part this item becomes on a plate, or 0 when it is not ready for one. */
export const partOf = (k) => (isGrilled(k) ? P.BOAR << (k - K.GRL_BOAR) : k === K.BUN ? P.BUN : k >= K.CUT_LETTUCE && k <= K.CUT_CARROT ? P.LETTUCE << (k - K.CUT_LETTUCE) : 0);

export const PART_NAMES = { [P.LETTUCE]: 'Lettuce', [P.TOMATO]: 'Tomato', [P.CARROT]: 'Carrot', [P.BUN]: 'Bun', [P.BOAR]: 'Boar', [P.DEER]: 'Venison', [P.OCTO]: 'Octo', [P.COP]: 'Officer' };
const ITEM = [
  'raw boar', 'raw venison', 'raw octo', 'raw officer', 'chopped boar', 'chopped venison', 'chopped octo', 'chopped officer',
  'grilled boar', 'grilled venison', 'takoyaki balls', 'grilled officer', 'lettuce', 'tomato', 'carrot', 'bun',
  'chopped lettuce', 'sliced tomato', 'sliced carrot', 'burnt meat', 'chili soda', 'cap', 'antler', 'police radio',
  'cake', 'squeaky toy', 'police donut', 'smoke bomb', 'sparkle bomb', 'party disguise',
];

/** `meat` is the species somebody has to give up for it, or -1. */
export const RECIPES = {
  garden: { name: 'Garden Salad', parts: P.LETTUCE | P.TOMATO, price: 35, meat: -1 },
  crunch: { name: 'Crunch Salad', parts: P.LETTUCE | P.CARROT, price: 40, meat: -1 },
  rainbow: { name: 'Rainbow Salad', parts: P.LETTUCE | P.TOMATO | P.CARROT, price: 55, meat: -1 },
  boar: { name: 'Boar Burger', parts: P.BUN | P.BOAR | P.LETTUCE, price: 80, meat: BOAR },
  deer: { name: 'Venison Burger', parts: P.BUN | P.DEER | P.TOMATO, price: 90, meat: DEER },
  octo: { name: 'Takoyaki Plate', parts: P.OCTO | P.LETTUCE | P.CARROT, price: 105, meat: OCTO },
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

/** Everything that differs between species. `drag` is the solo drag speed, `yield` how many pieces the processor makes, `he` stands at the urinal. */
export const SPECIES = [
  { name: 'Boar', he: true, dish: 'boar', drag: 0.55, yield: 2, vision: 3.6, evidence: K.CAP, goo: [[0, 0]] },
  { name: 'Deer', dish: 'deer', drag: 0.65, yield: 1, vision: 4.2, evidence: K.ANTLER, goo: [[0, 0]] },
  // Octo-folk drop no item: their evidence is a second puddle.
  { name: 'Octo', he: true, dish: 'octo', drag: 0.65, yield: 1, vision: 3.6, evidence: null, goo: [[-0.35, 0.1], [0.65, 0.4]] },
  { name: 'Officer', dish: 'special', drag: 0.55, yield: 1, vision: 4.2, evidence: K.RADIO, goo: [[0, 0]] },
];
