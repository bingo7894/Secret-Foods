// What the night shop sells, see market.js. Three kinds of things:
//   tool    kept for good, can be put away again. The `big` ones stand on a stage of their own, with their `short` name on it
//   treat   counts for the whole next shift and is used up when it starts
//   gadget  sits in the chef's pocket. One key picks which one is on top, another one uses it up, even with full hands.
// `from` is the first level it is on sale for. `max`: how many of it fit into the bag.
export const GEAR = {
  robot: { kind: 'tool', big: true, short: 'Chef Bot', name: 'Chef Bot', price: 2400, from: 2, text: 'A chef of steel who works on its own: chops, grills, serves, hunts, hides and mops. It stays out of your way.' },
  knife: { kind: 'tool', name: 'Sharper Knife', price: 350, from: 1, text: 'Chop meat and vegetables twice as fast.' },
  tank: { kind: 'tool', name: 'Bigger Soda Tank', price: 450, from: 3, text: 'Five cans of chili soda per shift instead of three.' },
  turbo: { kind: 'tool', name: 'Overclocked Processor', price: 500, from: 1, text: 'Meat in half the time. It roars, so guests nearby turn their heads to the kitchen.' },
  shoes: { kind: 'tool', name: 'Running Shoes', price: 600, from: 1, text: 'Walk 12% faster. Spit on the floor no longer slows you down.' },
  tips: { kind: 'tool', name: 'Tip Jar', price: 650, from: 1, text: 'Every happy guest drops in $5 more.' },
  grill: { kind: 'tool', big: true, short: 'Smart Grill', name: 'Smart Grill', price: 700, from: 1, text: 'Cooks in half the time and never burns the meat.' },
  gloves: { kind: 'tool', name: 'Strong Gloves', price: 800, from: 2, text: 'Bodies feel lighter: drag them almost at walking speed.' },
  mop: { kind: 'tool', big: true, short: 'Turbo Mop', name: 'Turbo Mop', price: 900, from: 1, text: 'One wipe and the goo is gone.' },
  pillow: { kind: 'tool', name: 'Goose Pillow', price: 950, from: 2, text: 'Whoever you hide sleeps 15 seconds longer.' },
  scanner: { kind: 'tool', name: 'Police Scanner', price: 1000, from: 5, text: 'You hear them coming: the police need twice as long to arrive.' },
  cart: { kind: 'tool', big: true, short: 'Cart', name: 'Room Service Cart', price: 1600, from: 2, text: 'Parked in the restroom. Under the cloth nobody sees the body, and you walk at full speed. Do not bump into a table!' },

  coffee: { kind: 'treat', name: 'Strong Coffee', price: 60, from: 1, max: 1, text: 'Everybody in the kitchen walks 10% faster for one shift.' },
  music: { kind: 'treat', name: 'Soft Music', price: 80, from: 1, max: 1, text: 'Guests wait 25% longer for their food.' },
  clock: { kind: 'treat', name: 'Slow Clock', price: 80, from: 1, max: 1, text: 'The shift lasts 25 seconds longer.' },
  flyers: { kind: 'treat', name: 'Flyers', price: 90, from: 2, max: 1, text: 'Spread the word: one more guest at a time. For quick chefs!' },
  candles: { kind: 'treat', name: 'Candlelight', price: 110, from: 2, max: 1, text: 'So romantic, so dark: guests see 20% less far.' },
  lawyer: { kind: 'treat', name: 'Space Lawyer', price: 180, from: 3, max: 1, text: 'The first time suspicion hits 100%, they talk it down to 50%.' },

  cake: { kind: 'gadget', name: 'Cake on the House', price: 30, from: 1, max: 3, text: 'Hand it to a guest beside you: all their patience is back, and they forget what they saw.' },
  toy: { kind: 'gadget', name: 'Squeaky Toy', price: 35, from: 2, max: 3, text: 'Goes flying. Everybody nearby stares at it for 6 seconds.' },
  donut: { kind: 'gadget', name: 'Police Donut', price: 45, from: 5, max: 3, text: 'Goes flying. An officer cannot resist and munches for 8 seconds.' },
  smoke: { kind: 'gadget', name: 'Smoke Bomb', price: 50, from: 2, max: 3, text: 'Goes flying. For 6 seconds nobody sees through the cloud.' },
  sparkle: { kind: 'gadget', name: 'Sparkle Bomb', price: 55, from: 2, max: 3, text: 'Goes flying. Goo, spit and lost hats around it are gone at once.' },
  disguise: { kind: 'gadget', name: 'Party Disguise', price: 70, from: 3, max: 3, text: 'For a body beside you or in your hands: for 25 seconds it is just a guest who had too much fun.' },
};
export const kindOfGear = (kind) => Object.keys(GEAR).filter((id) => GEAR[id].kind === kind);
/** The tools in `list` that exist, in shop order. */
export const validGear = (list) => (Array.isArray(list) ? kindOfGear('tool').filter((id) => list.includes(id)) : []);
/** A bag of treats and gadgets: { smoke: 2 }, without anything that does not exist or does not fit. */
export function validKit(kit) {
  const out = {};
  for (const id of [...kindOfGear('treat'), ...kindOfGear('gadget')]) {
    const n = Math.min(Math.trunc(Number(kit && typeof kit === 'object' && Object.hasOwn(kit, id) ? kit[id] : 0)) || 0, GEAR[id].max);
    if (n > 0) out[id] = n;
  }
  return out;
}

// The numbers behind them
export const COFFEE_PACE = 1.1;
export const SHOE_PACE = 1.12;
export const GLOVE_PULL = 0.88; // the slowest a body can make a chef with strong gloves
export const LONGER_NAP = 15;
export const JAR_TIP = 5;
export const CLOCK_TIME = 25;
export const CANDLE_SIGHT = 0.8;
export const MUSIC_PATIENCE = 1.25;
