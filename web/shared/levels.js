// The campaign. Every level brings one new thing; `news` is what its opening card explains, `lessons` what the
// player then tries once with the clock stopped. Star goals were set with the bot in tests/bot.js.
//
//   has     things present on the map (see `if:` in world.js)      mix    species, in turn: at least two, nobody eats their own kind
//   menu    dishes on offer, see RECIPES in food.js                meats  meat orders open at the same time
//   prep    seconds to get ready before the doors open             pair   every nth arrival is a couple
//   max     guests inside at once, those who eat included          rude   chance that a guest is rude (never with police)
//   crowd   how many of them should be waiting for food: for a chef who struggles, and for one who keeps up (see wish in sim.js)
//   hungry  every second order is meat, a filling or something off a ride, elsewhere every third
//   spawn   seconds between two arrivals, about                    police 1 = stunned by a blow, 2 = can be cooked once
//   brains  1 to 3, how clever the guests are, see minds.js
//   notice  seconds a guest must keep evidence in sight before it sinks in
//   lull    seconds after a knock-out in which nobody else leaves the table
//   escape  suspicion when a witness gets away (the brief says 40; the first levels are kinder)
//   checkin share of the clock that is left when an officer drops by without any reason
//   twists  the surprises of the level, see twists.js
//   dares   small goals on the side, each pays once. `key` is a count of the shift (tally in sim.js) that has to reach
//           `need`, or must not go above `most`. Every level also hides a golden duck.
import { makeMap, shopMap } from './world.js';

const [BOAR, DEER, OCTO, CHICK] = [0, 1, 2, 4];
export const WORLDS = ['Roadside diner', 'Seaside grill', 'Moon base', 'Old castle', 'Midnight fair'];
const ALL = ['garden', 'crunch', 'rainbow', 'boar', 'deer', 'octo'], CITY = [...ALL, 'ceo'];
const PRO = ['carrot', 'chop2', 'plate2', 'grill2'];

export const LEVELS = [
  { name: 'Opening Night', world: 0, map: 'small', tables: 2, has: [], mix: [BOAR, DEER], menu: ['garden', 'boar'], meats: 1, prep: 25, max: 3, crowd: [1.3, 2.3], brains: 1, spawn: 8, patience: 70, escape: 20, notice: 1.5, lull: 14, time: 120, stars: [170, 390, 680],
    news: ['job', 'knife', 'kinds', 'streak'], lessons: ['chop', 'salad', 'open', 'serve', 'knife', 'grind', 'clean', 'burger'],
    twists: [], dares: [{ text: 'Serve 3 happy guests in a row', key: 'best', need: 3 }, { text: 'Never go above 30% suspicion', key: 'peak', most: 30 }] },
  { name: 'Quiet, Please', world: 0, map: 'small', tables: 3, has: ['stall', 'carrot', 'plate2'], mix: [BOAR, DEER], menu: ['garden', 'crunch', 'boar', 'deer'], meats: 1, prep: 25, max: 3, crowd: [1, 2.2], brains: 1, spawn: 8, patience: 65, escape: 20, notice: 1.5, lull: 14, time: 150, stars: [190, 430, 720],
    news: ['stall', 'deer', 'inspector', 'blackout'], lessons: ['toss', 'hide', 'fetch'],
    twists: ['blackout'], dares: [{ text: 'Nobody runs away screaming', key: 'panics', most: 0 }, { text: 'Knock out a guest at the table, in the dark', key: 'dark', need: 1 }] },
  { name: 'Fizz Rush', world: 0, map: 'small', tables: 3, has: ['stall', 'soda', ...PRO], mix: [DEER, BOAR], menu: ['garden', 'crunch', 'rainbow', 'boar', 'deer'], meats: 1, prep: 25, max: 4, crowd: [1.4, 3], brains: 1, spawn: 7.5, patience: 62, escape: 25, notice: 1.5, lull: 13, time: 160, stars: [260, 600, 1080],
    news: ['soda', 'rainbow', 'happy'], lessons: ['soda'],
    twists: ['happy'], dares: [{ text: 'Serve 3 dishes during Happy Hour', key: 'happy', need: 3 }, { text: 'Send 3 guests off with a soda', key: 'sodas', need: 3 }] },
  { name: 'Back Alley', world: 0, map: 'alley', tables: 4, has: ['stall', 'soda', 'dumpster', ...PRO], mix: [BOAR, DEER, CHICK], menu: ['garden', 'crunch', 'rainbow', 'boar', 'deer', 'ceo'], meats: 2, prep: 25, max: 4, crowd: [1.5, 3.2], brains: 2, spawn: 7, patience: 60, escape: 30, notice: 1.25, lull: 11, time: 165, stars: [290, 680, 1110],
    news: ['chick', 'alley', 'nosy', 'raccoon'], lessons: ['alley'],
    twists: ['raccoon'], dares: [{ text: 'Let the raccoon carry off evidence', key: 'loot', need: 1 }, { text: 'Serve 6 happy guests in a row', key: 'best', need: 6 }] },
  { name: 'Boar Disco', world: 0, map: 'alley', tables: 4, has: ['stall', 'soda', 'dumpster', 'radio', ...PRO], mix: [BOAR, DEER, BOAR, CHICK], menu: ['garden', 'crunch', 'rainbow', 'boar', 'deer', 'ceo'], meats: 2, police: 1, prep: 25, max: 5, crowd: [1.8, 3.5], brains: 2, spawn: 7, patience: 60, escape: 30, notice: 1.25, lull: 11, time: 170, stars: [260, 650, 1160],
    news: ['radio', 'police', 'hotline', 'disco'], lessons: ['radio'],
    twists: ['disco'], dares: [{ text: 'Start the disco with 4 happy guests in a row', key: 'party', need: 1 }, { text: 'Send 3 boars outside with the radio', key: 'radio', need: 3 }] },

  { name: 'Low Tide', world: 1, map: 'beach', tables: 4, has: ['soda', 'dumpster', 'chute', ...PRO], mix: [OCTO, BOAR, DEER], menu: ALL, meats: 1, police: 1, prep: 30, max: 4, crowd: [1.5, 3], brains: 2, spawn: 8, patience: 70, escape: 30, notice: 1.25, lull: 11, time: 170, stars: [240, 520, 860],
    news: ['chute', 'octo', 'tide'], lessons: ['chute'],
    twists: ['tide'], dares: [{ text: 'Let the tide wash away evidence', key: 'washed', need: 1 }, { text: 'Send 2 bodies down the chute', key: 'chute', need: 2 }] },
  { name: 'Date Night', world: 1, map: 'beach', tables: 4, has: ['soda', 'dumpster', 'chute', 'sign', ...PRO], mix: [BOAR, OCTO, DEER, CHICK], menu: CITY, meats: 2, police: 1, prep: 30, pair: 5, max: 5, crowd: [1.8, 3.4], brains: 2, spawn: 8, patience: 68, escape: 30, notice: 1.25, lull: 13, time: 175, stars: [200, 470, 720],
    news: ['pair', 'sign', 'cupid'], lessons: ['sign'],
    twists: ['cupid'], dares: [{ text: 'Serve 2 guests who are in love with you', key: 'loved', need: 2 }, { text: 'Make both halves of a couple happy', key: 'couples', need: 1 }] },
  { name: 'Rude Awakening', world: 1, map: 'beach', tables: 4, has: ['soda', 'dumpster', 'chute', 'sign', 'radio', ...PRO], mix: [BOAR, DEER, OCTO], menu: ALL, meats: 2, prep: 30, rude: 0.3, max: 5, crowd: [1.8, 3.6], brains: 2, spawn: 7.5, patience: 66, escape: 30, notice: 1.25, lull: 10, time: 180, stars: [220, 480, 820],
    news: ['spitter', 'shover', 'critic'], lessons: ['spit'],
    twists: ['critic'], dares: [{ text: 'Get five stars from the food critic', key: 'critic', need: 1 }, { text: 'Knock out a rude guest', key: 'rude', need: 1 }] },

  { name: 'Belt Up', world: 2, map: 'moon', tables: 4, has: ['stall', 'soda', 'dumpster', 'belt', ...PRO], mix: [DEER, BOAR, OCTO, CHICK], menu: CITY, meats: 2, police: 2, checkin: 0.5, prep: 30, max: 5, crowd: [2, 3.6], brains: 3, spawn: 7, patience: 64, escape: 40, notice: 1.0, lull: 8, time: 180, stars: [290, 630, 1030],
    news: ['belt', 'special', 'zero'], lessons: ['belt'],
    twists: ['zero'], dares: [{ text: 'Drag a body while gravity is off', key: 'floated', need: 1 }, { text: 'Serve an Officer Special', key: 'special', need: 1 }] },
  { name: 'Full Moon', world: 2, map: 'moon', tables: 4, has: ['stall', 'soda', 'dumpster', 'belt', 'sign', 'radio', ...PRO], mix: [OCTO, BOAR, DEER, CHICK], menu: CITY, meats: 2, police: 2, checkin: 0.55, prep: 30, pair: 4, max: 6, crowd: [2.2, 4.2], brains: 3, spawn: 6.5, patience: 62, escape: 40, notice: 1.0, lull: 7, time: 200, stars: [310, 650, 1200],
    news: ['howler', 'warn', 'finale'], lessons: [],
    twists: ['howler', 'blackout'], dares: [{ text: 'Feed the Howler until it is full', key: 'wolf', need: 1 }, { text: 'No witness escapes', key: 'escaped', most: 0 }] },

  { name: 'Down Below', world: 3, map: 'castle', tables: 4, has: ['soda', 'chute', 'well', 'hook', ...PRO], mix: [BOAR, DEER], menu: ['garden', 'crunch', 'rainbow', 'boar', 'deer', 'hotdog'], meats: 2, hungry: true, police: 1, prep: 30, max: 5, crowd: [1.7, 3.3], brains: 2, spawn: 7.5, patience: 74, escape: 30, notice: 1.25, lull: 11, time: 190, stars: [240, 540, 940],
    news: ['cellar', 'hotdog', 'thunder'], lessons: ['hang', 'unzip'],
    twists: ['thunder'], dares: [{ text: 'Hang 2 guests on the hook', key: 'hung', need: 2 }, { text: 'Knock out a guest during a clap of thunder', key: 'storm', need: 1 }] },
  { name: 'Royal Appetite', world: 3, map: 'castle', tables: 4, has: ['soda', 'chute', 'well', 'hook', 'hook2', 'sign', ...PRO], mix: [DEER, BOAR, OCTO, DEER, BOAR], menu: ['garden', 'crunch', 'rainbow', 'boar', 'deer', 'hotdog', 'platter'], meats: 2, hungry: true, police: 1, prep: 30, pair: 5, max: 5, crowd: [1.9, 3.6], brains: 2, spawn: 7.5, patience: 72, escape: 35, notice: 1.25, lull: 10, time: 195, stars: [310, 680, 1220],
    news: ['hook2', 'platter', 'feast'], lessons: [],
    twists: ['feast'], dares: [{ text: 'Serve 3 salads while the king is paying', key: 'feast', need: 3 }, { text: 'Get 3 fillings out of your guests', key: 'links', need: 3 }] },
  { name: 'Midnight Feast', world: 3, map: 'castle', tables: 5, has: ['soda', 'chute', 'well', 'hook', 'hook2', 'sign', 'radio', ...PRO], mix: [OCTO, DEER, BOAR], menu: ['garden', 'crunch', 'rainbow', 'boar', 'deer', 'octo', 'hotdog', 'platter', 'noodles'], meats: 2, hungry: true, police: 2, checkin: 0.55, prep: 30, pair: 5, max: 6, crowd: [2.1, 4.1], brains: 3, spawn: 6.5, patience: 70, escape: 40, notice: 1.0, lull: 8, time: 210, stars: [330, 760, 1400],
    news: ['noodles', 'donuts', 'ghost'], lessons: [],
    twists: ['ghost', 'thunder', 'feast'], dares: [{ text: 'Find out what an officer is stuffed with', key: 'donuts', need: 1 }, { text: 'Serve 8 happy guests in a row', key: 'best', need: 8 }] },

  { name: 'Shock Therapy', world: 4, map: 'fair', tables: 4, has: ['stall', 'dumpster', 'soda', 'sign', 'chair', ...PRO], mix: [BOAR, DEER, OCTO], menu: [...ALL, 'thighs'], meats: 2, hungry: true, police: 1, prep: 30, max: 5, crowd: [1.8, 3.6], brains: 2, spawn: 7.5, patience: 74, escape: 35, notice: 1.25, lull: 10, time: 200, stars: [280, 620, 1100],
    news: ['chair', 'thighs', 'fireworks'], lessons: ['zap', 'legs'],
    twists: ['fireworks'], dares: [{ text: 'Give 3 guests the special massage', key: 'fried', need: 3 }, { text: 'Get rid of a guest during the fireworks', key: 'rocket', need: 1 }] },
  { name: 'Face Value', world: 4, map: 'fair', tables: 5, has: ['stall', 'dumpster', 'soda', 'sign', 'chair', 'facial', ...PRO], mix: [DEER, BOAR, OCTO], menu: [...ALL, 'thighs', 'crispy'], meats: 2, hungry: true, police: 1, prep: 30, max: 6, crowd: [2.0, 3.9], brains: 3, spawn: 7, patience: 80, escape: 46, notice: 1.4, lull: 9, time: 205, stars: [280, 600, 1000],
    news: ['facial', 'crispy', 'parade'], lessons: ['peel', 'skin'],
    twists: ['parade'], dares: [{ text: 'Take the faces of 3 guests', key: 'peeled', need: 3 }, { text: 'Snatch a guest from a table during the parade', key: 'parade', need: 1 }] },
  { name: 'Open Minded', world: 4, map: 'fair', tables: 5, has: ['stall', 'dumpster', 'soda', 'sign', 'chair', 'facial', 'mind', ...PRO], mix: [DEER, OCTO, BOAR], menu: ['garden', 'rainbow', 'boar', 'deer', 'octo', 'thighs', 'crispy', 'thought'], meats: 2, hungry: true, police: 2, checkin: 0.55, prep: 30, max: 5, crowd: [1.9, 3.8], brains: 3, spawn: 7, patience: 73, escape: 40, notice: 1.1, lull: 9, time: 205, stars: [300, 600, 1100],
    news: ['mind', 'blank', 'thought', 'trance'], lessons: ['saw', 'scoop'],
    twists: ['trance'], dares: [{ text: 'Feed a brain to a guest who has none', key: 'brainy', need: 1 }, { text: 'Pull a lever on a guest in a trance', key: 'trance', need: 1 }] },
];

export const clampLevel = (n) => Math.min(Math.max(Math.trunc(n) || 1, 1), LEVELS.length);
export const levelConfig = (n) => LEVELS[clampLevel(n) - 1];
/** Star goals for one to four chefs. As many bots earn about 1.9, 2.5 and 2.8 times as much as one, people get in each other's way a little more. */
const CREW = [1, 1.5, 1.9, 2.2];
export const goalsFor = (n, crew = 1) => levelConfig(n).stars.map((v) => Math.round((v * CREW[Math.min(Math.max(crew, 1), CREW.length) - 1]) / 10) * 10);
/** The map of a level. The cart from the shop needs a place to park, and many chefs need more than one board (`big`). */
export const mapOf = (n, gear = [], big = false) => { const l = levelConfig(n); return makeMap(l.map, l.tables, [...new Set([...l.has, ...(big ? ['chop2', 'plate2', 'grill2'] : []), ...(gear.includes('cart') ? ['cart'] : [])])]); };
/** Where the chefs of a snapshot are: at work or in the night shop. */
export const mapFor = (s) => (s.state === 'shop' || s.state === 'left' ? shopMap() : mapOf(s.level, s.gear, s.big));
