// The campaign. Every level brings one new thing; `news` is what its opening card explains, `lessons` what the
// player then tries once with the clock stopped. Star goals were set with the bot in tests/bot.js.
//
//   has     things present on the map (see `if:` in world.js)      mix    species, in turn
//   menu    dishes on offer, see RECIPES in food.js                meats  meat orders open at the same time
//   prep    seconds to get ready before the doors open             pair   every nth arrival is a couple
//   max     guests inside at once                                  rude   chance that a guest is rude (never with police)
//   spawn   seconds between two arrivals, about                    police 1 = stunned by a blow, 2 = can be cooked once
//   notice  seconds a guest must keep evidence in sight before it sinks in
//   lull    seconds after a knock-out in which nobody else leaves the table
//   escape  suspicion when a witness gets away (the brief says 40; the first levels are kinder)
//   checkin share of the clock that is left when an officer drops by without any reason
import { makeMap } from './world.js';

const [BOAR, DEER, OCTO] = [0, 1, 2];
export const WORLDS = ['Roadside diner', 'Seaside grill', 'Moon base'];
const ALL = ['garden', 'crunch', 'rainbow', 'boar', 'deer', 'octo'];
const PRO = ['carrot', 'chop2', 'plate2', 'grill2'];

export const LEVELS = [
  { name: 'Opening Night', world: 0, map: 'small', tables: 2, has: [], mix: [BOAR], menu: ['garden', 'boar'], meats: 1, prep: 25, max: 2, spawn: 9, patience: 70, escape: 20, notice: 1.5, lull: 14, time: 120, stars: [160, 340, 500],
    news: ['job', 'knife'], lessons: ['chop', 'salad', 'open', 'serve', 'knife', 'grind', 'clean', 'burger'] },
  { name: 'Quiet, Please', world: 0, map: 'small', tables: 2, has: ['stall', 'carrot', 'plate2'], mix: [BOAR, DEER], menu: ['garden', 'crunch', 'boar', 'deer'], meats: 1, prep: 25, max: 2, spawn: 9, patience: 65, escape: 20, notice: 1.5, lull: 14, time: 150, stars: [180, 380, 520],
    news: ['stall', 'deer'], lessons: ['hide', 'fetch'] },
  { name: 'Fizz Rush', world: 0, map: 'small', tables: 3, has: ['stall', 'soda', ...PRO], mix: [DEER, BOAR], menu: ['garden', 'crunch', 'rainbow', 'boar', 'deer'], meats: 1, prep: 25, max: 3, spawn: 9, patience: 62, escape: 25, notice: 1.5, lull: 13, time: 160, stars: [240, 500, 780],
    news: ['soda', 'rainbow'], lessons: ['soda'] },
  { name: 'Back Alley', world: 0, map: 'alley', tables: 3, has: ['stall', 'soda', 'dumpster', ...PRO], mix: [BOAR, DEER], menu: ['garden', 'crunch', 'rainbow', 'boar', 'deer'], meats: 2, prep: 25, max: 3, spawn: 8, patience: 60, escape: 30, notice: 1.0, lull: 11, time: 165, stars: [260, 540, 840],
    news: ['alley', 'throw'], lessons: ['alley'] },
  { name: 'Boar Disco', world: 0, map: 'alley', tables: 3, has: ['stall', 'soda', 'dumpster', 'radio', ...PRO], mix: [BOAR, DEER, BOAR], menu: ['garden', 'crunch', 'rainbow', 'boar', 'deer'], meats: 2, police: 1, prep: 25, max: 4, spawn: 8, patience: 60, escape: 30, notice: 1.0, lull: 11, time: 170, stars: [240, 500, 800],
    news: ['radio', 'police'], lessons: ['radio'] },

  { name: 'Low Tide', world: 1, map: 'beach', tables: 3, has: ['soda', 'dumpster', 'chute', ...PRO], mix: [OCTO, BOAR, DEER], menu: ALL, meats: 1, police: 1, prep: 30, max: 3, spawn: 9, patience: 70, escape: 30, notice: 1.0, lull: 11, time: 170, stars: [220, 450, 700],
    news: ['chute', 'octo'], lessons: ['chute'] },
  { name: 'Date Night', world: 1, map: 'beach', tables: 3, has: ['soda', 'dumpster', 'chute', 'sign', ...PRO], mix: [BOAR, OCTO, DEER], menu: ALL, meats: 2, police: 1, prep: 30, pair: 5, max: 4, spawn: 9, patience: 68, escape: 30, notice: 1.25, lull: 13, time: 175, stars: [200, 430, 660],
    news: ['pair', 'sign'], lessons: ['sign'] },
  { name: 'Rude Awakening', world: 1, map: 'beach', tables: 3, has: ['soda', 'dumpster', 'chute', 'sign', 'radio', ...PRO], mix: [BOAR, DEER, OCTO], menu: ALL, meats: 2, prep: 30, rude: 0.3, max: 4, spawn: 8.5, patience: 66, escape: 30, notice: 1.0, lull: 10, time: 180, stars: [200, 420, 700],
    news: ['spitter', 'shover'], lessons: ['spit'] },

  { name: 'Belt Up', world: 2, map: 'moon', tables: 3, has: ['stall', 'soda', 'dumpster', 'belt', ...PRO], mix: [DEER, BOAR, OCTO], menu: ALL, meats: 2, police: 2, checkin: 0.5, prep: 30, max: 4, spawn: 8, patience: 64, escape: 40, notice: 0.75, lull: 8, time: 180, stars: [260, 540, 820],
    news: ['belt', 'special'], lessons: ['belt'] },
  { name: 'Full Moon', world: 2, map: 'moon', tables: 3, has: ['stall', 'soda', 'dumpster', 'belt', 'sign', 'radio', ...PRO], mix: [OCTO, BOAR, DEER], menu: ALL, meats: 2, police: 2, checkin: 0.55, prep: 30, pair: 4, max: 5, spawn: 7, patience: 62, escape: 40, notice: 0.75, lull: 7, time: 200, stars: [280, 580, 900],
    news: ['finale'], lessons: [] },
];

export const clampLevel = (n) => Math.min(Math.max(Math.trunc(n) || 1, 1), LEVELS.length);
export const levelConfig = (n) => LEVELS[clampLevel(n) - 1];
/** The map of a level. The cart from the shop needs a place to park. */
export const mapOf = (n, gear = []) => { const l = levelConfig(n); return makeMap(l.map, l.tables, gear.includes('cart') ? [...l.has, 'cart'] : l.has); };
