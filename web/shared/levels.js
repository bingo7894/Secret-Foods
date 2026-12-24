// The campaign. Every level brings one new thing; `news` is what its opening card explains, `lessons` what the
// player then tries once with the clock stopped. Star goals were set with the bot in tests/bot.js.
//
//   has     things present on the map (see `if:` in world.js)      mix    species, in turn
//   crate   pieces of meat to start with                           pair   every nth arrival is a couple
//   max     guests inside at once                                  rude   chance that a guest is rude
//   notice  seconds a guest must keep evidence in sight before it sinks in
//   lull    seconds after a bonk in which nobody else at the tables needs a break
//   escape  suspicion when a witness gets away (the brief says 40; the first levels are kinder)
import { makeMap } from './world.js';

const [BOAR, DEER, OCTO] = [0, 1, 2];
export const WORLDS = ['Roadside diner', 'Seaside grill', 'Moon base'];

export const LEVELS = [
  { name: 'Opening Night', world: 0, map: 'small', tables: 2, has: [], mix: [BOAR], crate: 2, max: 1, spawn: 3, patience: 90, escape: 20, notice: 1.5, lull: 14, time: 100, stars: [80, 200, 320],
    news: ['job'], lessons: ['cook', 'bonk', 'grind', 'clean'] },
  { name: 'Quiet, Please', world: 0, map: 'small', tables: 2, has: ['stall'], mix: [BOAR, DEER], crate: 1, max: 2, spawn: 8, patience: 85, escape: 25, notice: 1.5, lull: 14, time: 130, stars: [150, 320, 500],
    news: ['stall', 'deer'], lessons: ['hide', 'fetch'] },
  { name: 'Fizz Rush', world: 0, map: 'small', tables: 3, has: ['stall', 'soda', 'grill2'], mix: [DEER, BOAR], crate: 1, max: 2, spawn: 6, patience: 80, escape: 25, notice: 1.5, lull: 14, time: 150, stars: [160, 360, 560],
    news: ['soda'], lessons: ['soda'] },
  { name: 'Back Alley', world: 0, map: 'alley', tables: 3, has: ['stall', 'soda', 'grill2', 'dumpster'], mix: [BOAR, DEER], crate: 1, max: 3, spawn: 6, patience: 80, escape: 30, notice: 1.0, lull: 11, time: 150, stars: [200, 420, 660],
    news: ['alley', 'throw'], lessons: ['alley'] },
  { name: 'Boar Disco', world: 0, map: 'alley', tables: 3, has: ['stall', 'soda', 'grill2', 'dumpster', 'radio'], mix: [BOAR, DEER, BOAR], crate: 1, max: 3, spawn: 5.5, patience: 75, escape: 30, notice: 1.0, lull: 11, time: 150, stars: [200, 420, 640],
    news: ['radio'], lessons: ['radio'] },

  { name: 'Low Tide', world: 1, map: 'beach', tables: 3, has: ['soda', 'grill2', 'dumpster', 'chute'], mix: [OCTO, BOAR, DEER], crate: 1, max: 3, spawn: 7, patience: 85, escape: 30, notice: 1.0, lull: 11, time: 150, stars: [180, 360, 480],
    news: ['chute', 'octo'], lessons: ['chute'] },
  { name: 'Date Night', world: 1, map: 'beach', tables: 3, has: ['soda', 'grill2', 'dumpster', 'chute', 'sign'], mix: [BOAR, OCTO, DEER], crate: 1, pair: 5, max: 3, spawn: 6, patience: 80, escape: 30, notice: 1.25, lull: 13, time: 150, stars: [180, 380, 540],
    news: ['pair', 'sign'], lessons: ['sign'] },
  { name: 'Rude Awakening', world: 1, map: 'beach', tables: 3, has: ['soda', 'grill2', 'dumpster', 'chute', 'sign', 'radio'], mix: [BOAR, DEER, OCTO], crate: 1, rude: 0.25, max: 3, spawn: 5.5, patience: 75, escape: 30, notice: 1.0, lull: 10, time: 150, stars: [180, 360, 580],
    news: ['spitter', 'shover'], lessons: ['spit'] },

  { name: 'Belt Up', world: 2, map: 'moon', tables: 3, has: ['stall', 'soda', 'grill2', 'dumpster', 'belt'], mix: [DEER, BOAR, OCTO], crate: 1, max: 3, spawn: 4.8, patience: 75, escape: 40, notice: 0.75, lull: 6, time: 150, stars: [220, 440, 680],
    news: ['belt'], lessons: ['belt'] },
  { name: 'Full Moon', world: 2, map: 'moon', tables: 3, has: ['stall', 'soda', 'grill2', 'dumpster', 'belt', 'sign', 'radio'], mix: [OCTO, BOAR, DEER], crate: 1, pair: 4, rude: 0.25, max: 4, spawn: 4.5, patience: 70, escape: 40, notice: 0.75, lull: 6, time: 170, stars: [260, 520, 850],
    news: ['finale'], lessons: [] },
];

export const clampLevel = (n) => Math.min(Math.max(Math.trunc(n) || 1, 1), LEVELS.length);
export const levelConfig = (n) => LEVELS[clampLevel(n) - 1];
export const mapOf = (n) => { const l = levelConfig(n); return makeMap(l.map, l.tables, l.has); };
