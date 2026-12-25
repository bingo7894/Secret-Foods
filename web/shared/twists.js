// The surprises. Every level has one of its own, `twists` in levels.js says which. All rules, no drawing (public/twists.js).
//
//   blackout  lights out: guests only see as far as they can reach, and even one at a table can be knocked out
//   happy     happy hour: dishes pay half as much again, guests come faster, the soda machine is filled up
//   raccoon   see raccoon.js
//   disco     everybody dances and nobody looks: once per shift, and after every fourth happy guest in a row
//   tide      the sea comes in: goo is washed away, loose things drift out of the door, bodies float and wake up sooner
//   cupid     a guest falls in love: they stare at the closest chef and pay double
//   critic    one important guest who sees further, waits less and writes a review
//   zero      no gravity: bodies weigh nothing, things fly far, the belt stands still
//   thunder   a storm over the castle: with every clap of thunder all guests cover their eyes for a moment
//   feast     the king treats the whole hall: every salad order becomes the same salad, and it pays half as much again
//   fireworks everybody at the fair looks up and nobody sees what goes on down here
//   parade    a tiny car full of clowns drives past: all guests stop and stare at it, so they all look the same way. What happens
//             behind their backs stays unseen, and even somebody at a table can be knocked out
//   trance    a hypnotist's spiral turns on the floor: nobody sees anything else, and one or two walk to a ride by themselves
//   ghost     the castle ghost floats from guest to guest. Whoever it says BOO to is too scared to move or see for a while
//   howler    a guest turns into a hungry monster that wants three plates of anything
//
// A running event is `sim.twist` = { id, soon, left, max, who }: first `soon` counts down (the warning), then `left`.
import { BOAR, DEER, OCTO, RECIPES, SPECIES, K, isEvidence } from './food.js';
import { inside } from './world.js';
import { S, dist, lerpAngle, shuffle } from './util.js';
import { raccoonDraws, updateRaccoon } from './raccoon.js';
import { CANDLE_SIGHT, JAR_TIP } from './gear.js';
import { curious } from './minds.js';
import { CALL_SIGHT } from './rooster.js';
import { rideFree } from './rides.js';

const [GOLD, RED, GREEN, SKY, PINK, ORANGE] = ['#FFD23F', '#FF3B30', '#5CE66E', '#7AE0FF', '#FF74B8', '#FF9B3D'];

/** `at`: when it starts, as a share of the clock that is left. `soon`: seconds of warning. `last`: how long it goes on. */
export const TWISTS = {
  blackout: { at: [0.7, 0.3], soon: 3, last: 10, warn: 'THE LIGHTS ARE FLICKERING!', go: 'LIGHTS OUT!', sound: 'fuse' },
  happy: { at: [0.75, 0.35], soon: 3, last: 18, warn: 'HAPPY HOUR IS COMING!', go: 'HAPPY HOUR! DISHES PAY x1.5', sound: 'bell' },
  disco: { at: [0.55], soon: 2, last: 8, warn: 'WHO TOUCHED THE JUKEBOX?', go: 'DISCO FEVER! NOBODY IS LOOKING!', sound: 'disco' },
  tide: { at: [0.76, 0.46, 0.16], soon: 4, last: 10, warn: 'THE SEA IS COMING IN!', go: 'HIGH TIDE!', sound: 'wave' },
  cupid: { at: [0.8, 0.52, 0.24], soon: 3, last: 12, warn: 'CUPID TAKES AIM...', go: 'IN LOVE WITH THE CHEF! x2', sound: 'love' },
  zero: { at: [0.72, 0.42, 0.14], soon: 3, last: 10, warn: 'GRAVITY IS FAILING!', go: 'ZERO GRAVITY!', sound: 'float' },
  howler: { at: [0.52], soon: 3, last: 0, warn: 'SOMEBODY FEELS STRANGE...', go: 'THE HOWLER!', sound: 'howl' },
  thunder: { at: [0.74, 0.44, 0.16], soon: 3, last: 15, warn: 'DARK CLOUDS OVER THE CASTLE...', go: 'THUNDERSTORM!', sound: 'thunder' },
  feast: { at: [0.66, 0.3], soon: 4, last: 20, warn: 'THE KING RAISES HIS CUP...', go: 'RAINBOW SALAD FOR EVERYBODY! x1.5', sound: 'fanfare' },
  ghost: { at: [0.78, 0.5, 0.12], soon: 3, last: 16, warn: 'IT IS GETTING COLD IN HERE...', go: 'THE CASTLE GHOST!', sound: 'float' },
  fireworks: { at: [0.76, 0.44, 0.14], soon: 3, last: 9, warn: 'THE FIREWORKS ARE ABOUT TO START...', go: 'FIREWORKS! EVERYBODY LOOKS UP!', sound: 'rocket' },
  parade: { at: [0.78, 0.48, 0.18], soon: 3, last: 12, warn: 'DO YOU HEAR THAT HONKING?', go: 'CLOWNS! ALL EYES ON THE STREET!', sound: 'honk' },
  trance: { at: [0.76, 0.46, 0.16], soon: 3, last: 10, warn: 'A SOFT VOICE: LOOK AT THE SPIRAL...', go: 'YOU ARE GETTING VERY SLEEPY...', sound: 'trance' },
  critic: { at: [0.62], free: true }, // comes in by the door, whatever else is going on
};
export const DARK_SIGHT = 0.35; // share of the usual range in a blackout
export const LOVE_PAY = 2;
export const HAPPY_PAY = 1.5;
export const FEAST = 'rainbow'; // the king has simple tastes
export const BOOM = 2.4; // seconds with the hands over the eyes
const CLAP_EVERY = 4.6;
export const ROCKET_EVERY = 0.85;
export const HONK_EVERY = 1.5;
export const FRIGHT = 5; // seconds a guest is petrified after a BOO
const GHOST_SPEED = 2.5;
export const CHAT_TIME = 5;
export const WOLF_PLATES = 3;
const HAPPY_PACE = 1.8;
const CRITIC_SIGHT = 1.25;
const CRITIC_PATIENCE = 0.75;
const CRITIC_PAY = 100;
const CRITIC_FINE = 60;
const WOLF_PAY = 150;
const HOWL_EVERY = 14;
const HOWL_COST = 8; // seconds of patience everybody else loses
const PARTY = 4; // happy guests in a row that start the disco
const DRIFT = 0.8;

/** What is going on right now, or ''. Takes the twist of a Sim or of a snapshot. */
export const running = (tw) => (tw && tw.soon <= 0 ? tw.id : '');
/** Where the car with the clowns is right now, or null: along the street in front of the entrance, from west to east. */
export const paradeAt = (map, tw) => (running(tw) === 'parade' ? { x: map.rim.x0 - 2.4 + (map.rim.x1 - map.rim.x0 + 4.8) * (1 - tw.left / tw.max), z: map.rim.z1 + 0.46 } : null);
/** The same for a guest: nobody can take their eyes off it, except those who run for their lives. */
export const clowns = (sim, c) => (c.wolf || c.blank || c.on || c.st === S.PANIC || c.st === S.LEAVING || c.z > sim.map.rim.z1 ? null : paradeAt(sim.map, sim.twist));
const inWater = (map, q) => inside(map.rooms.dining, q) || (!!map.rooms.alley && inside(map.rooms.alley, q));

/** What the floor under `q` does. Shared with the online client, which predicts its own chef. */
export function groundOf(map, tw, q) {
  const id = running(tw), wet = id === 'tide' && inWater(map, q);
  return { belt: id !== 'zero', light: id === 'zero' || wet, walk: wet ? 0.85 : 1 };
}
/** How far a guest sees right now, as a share of what their species can. */
export function sightOf(sim, c) {
  const id = running(sim.twist);
  return id === 'disco' || id === 'fireworks' || id === 'trance' || sim.twist?.boom > 0 || c.fright > 0 || c.on || c.blank || c.spell ? 0 : (id === 'blackout' ? DARK_SIGHT : 1) * (c.vip ? CRITIC_SIGHT : 1) * (c.phone > 0 ? CALL_SIGHT : 1) * (sim.extras.includes('candles') ? CANDLE_SIGHT : 1);
}
export const guestPace = (sim) => ({ zero: 0.7, tide: 0.85, happy: 1.15 })[running(sim.twist)] || 1;
export const arrivalPace = (sim) => (running(sim.twist) === 'happy' ? HAPPY_PACE : 1);
/** Bodies lying in the water wake up twice as fast. */
export const wakePace = (sim, b) => (running(sim.twist) === 'tide' && !b.by && !b.hidden && inWater(sim.map, b) ? 2 : 1);

export function planTwists(cfg) {
  return (cfg.twists || []).flatMap((id) => (TWISTS[id]?.at || []).map((share) => ({ id, t: share * cfg.time, free: !!TWISTS[id].free }))).sort((a, b) => b.t - a.t);
}

// ------------------------------------------------------------------ the clock of the surprises
const seated = (sim, ok = () => true) => sim.customers.filter((c) => c.st === S.SEATED && !c.served && !c.wolf && !c.vip && !c.blank && ok(c));
const middle = ({ map }) => ({ x: map.rooms.dining.at[0], z: map.rooms.dining.at[1] });

/** Announce an event. Returns false when it has to wait, because nobody is there for it to happen to. */
export function startTwist(sim, id, soon = TWISTS[id].soon) {
  const T = TWISTS[id];
  if (id === 'critic') return critic(sim);
  let who = 0;
  if (id === 'cupid' || id === 'howler') {
    const list = seated(sim, (c) => c.sat > 1 && !(id === 'howler' && c.pair));
    if (!list.length) return false;
    who = list[Math.floor(sim.rng() * list.length)].id;
  }
  if (id === 'trance' && !seated(sim, (c) => c.sat > 1).length) return false;
  sim.twist = { id, soon, left: T.last, max: T.last, who };
  if (soon > 0) {
    sim.sfx('warn');
    sim.popup(target(sim) || middle(sim), 2.1, T.warn, ORANGE);
  } else go(sim);
  return true;
}
const target = (sim) => (sim.twist?.who ? sim.customers.find((c) => c.id === sim.twist.who) : null);

function go(sim) {
  const tw = sim.twist, T = TWISTS[tw.id];
  let c = target(sim);
  if (tw.who && !(c?.st === S.SEATED && !c.served)) { // they left in the meantime: take somebody else
    [c] = seated(sim, (x) => !(tw.id === 'howler' && x.pair));
    if (!c) { sim.twist = null; if (tw.id === 'howler') sim.due.unshift({ id: tw.id, t: sim.time - 2 }); return; }
    tw.who = c.id;
  }
  tw.soon = 0;
  sim.sfx(T.sound);
  sim.popup(c || middle(sim), 2.1, T.go, tw.id === 'cupid' ? PINK : GOLD);
  if (tw.id === 'happy') sim.soda = sim.gear.includes('tank') ? 5 : 3;
  if (tw.id === 'thunder') tw.clap = 0.6;
  if (tw.id === 'fireworks') tw.clap = ROCKET_EVERY;
  if (tw.id === 'parade') tw.clap = HONK_EVERY;
  if (tw.id === 'ghost') Object.assign(tw, { ...middle(sim), r: 0, goal: 0 });
  if (tw.id === 'feast') for (const g of sim.customers) if (g.meat < 0 && g.table >= 0 && !g.served && !g.wolf && !g.vip && g.st !== S.PANIC && g.st !== S.LEAVING) { sim.order(g, FEAST); g.refused = ''; }
  if (tw.id === 'cupid') { c.love = T.last; sim.say(c, 'In love!', PINK); }
  if (tw.id === 'howler') { transform(sim, c); sim.twist = null; }
  if (tw.id === 'trance') spellbind(sim);
}

function stop(sim) {
  const { id } = sim.twist;
  sim.twist = null;
  if (id === 'blackout') { sim.sfx('fuse'); sim.popup(middle(sim), 2.1, 'LIGHTS ARE BACK!', GOLD); }
  if (id === 'zero') sim.sfx('thud');
}

export function updateTwists(sim, dt) {
  const next = sim.due.findIndex((d) => sim.time <= d.t && (d.free || !sim.twist));
  if (next >= 0 && startTwist(sim, sim.due[next].id)) sim.due.splice(next, 1);
  const tw = sim.twist;
  if (tw) {
    if (tw.soon > 0) { if ((tw.soon -= dt) <= 0) go(sim); }
    else {
      if (tw.id === 'tide') wash(sim, tw, dt);
      if (tw.id === 'thunder') storm(sim, tw, dt);
      if (tw.id === 'ghost') haunt(sim, tw, dt);
      if (tw.id === 'fireworks' && (tw.clap -= dt) <= 0) { tw.clap = ROCKET_EVERY; sim.sfx('rocket'); }
      if (tw.id === 'parade' && (tw.clap -= dt) <= 0) { tw.clap = HONK_EVERY; sim.sfx('honk'); }
      if (tw.id === 'zero' && [...sim.players.values()].some((p) => p.drag && p.mv)) sim.tally.floated = 1;
      if ((tw.left -= dt) <= 0) stop(sim);
    }
  }
  if (sim.cfg.twists?.includes('raccoon')) updateRaccoon(sim, dt);
  for (const c of sim.customers) if (c.wolf && !c.served && (c.howl -= dt) <= 0) howl(sim, c);
}

// ------------------------------------------------------------------ thunderstorm
function storm(sim, tw, dt) {
  tw.boom = Math.max(0, (tw.boom || 0) - dt);
  if ((tw.clap -= dt) > 0) return;
  tw.clap = CLAP_EVERY;
  tw.boom = BOOM;
  sim.sfx('thunder');
  sim.popup(middle(sim), 2.2, 'KABOOM! NOBODY DARES TO LOOK!', SKY);
}

// ------------------------------------------------------------------ the hypnotist
/** One guest for every free ride, two at the most: they get up and go there as if somebody had asked them to. */
function spellbind(sim) {
  const list = shuffle(seated(sim, (c) => !(c.love > 0) && !c.urge), () => sim.rng());
  for (const ride of shuffle(sim.map.rides.filter((k) => rideFree(sim, k)), () => sim.rng()).slice(0, 2)) {
    const c = list.find((q) => sim.fancies(q, ride));
    if (!c) continue;
    list.splice(list.indexOf(c), 1);
    sim.goBreak(c, ride, 'Yes, master...', PINK);
    c.spell = true;
  }
}

// ------------------------------------------------------------------ the ghost
/** It floats through walls, straight to whoever has not been scared yet. */
function haunt(sim, tw, dt) {
  const open = (c) => !(c.fright > 0) && !c.booed && !c.wolf && c.st !== S.PANIC && c.st !== S.LEAVING && c.st !== S.ENTERING;
  let c = sim.customers.find((q) => q.id === tw.goal && open(q));
  if (!c) c = sim.customers.filter(open).sort((a, b) => dist(a, tw) - dist(b, tw))[0];
  tw.goal = c ? c.id : 0;
  const to = c || middle(sim), d = dist(to, tw), k = Math.min(1, (GHOST_SPEED * dt) / (d || 1));
  if (d > 0.1) { tw.r = lerpAngle(tw.r, Math.atan2(to.x - tw.x, to.z - tw.z), Math.min(1, dt * 6)); tw.x += (to.x - tw.x) * k; tw.z += (to.z - tw.z) * k; }
  if (!c || d > 0.95) return;
  Object.assign(c, { fright: FRIGHT, booed: true, notice: 0 }); // the same guest only falls for it once
  sim.tally.boo++;
  sim.sfx('boo');
  sim.popup(c, 2.1, 'BOO!', SKY);
}

// ------------------------------------------------------------------ high tide
function wash(sim, tw, dt) {
  if (tw.max - tw.left < 1.5) return; // it takes a moment to rise
  const { map } = sim, gone = sim.goos.filter((g) => inWater(map, g));
  if (gone.length) {
    sim.goos = sim.goos.filter((g) => !gone.includes(g));
    sim.tally.washed += gone.length;
    sim.sfx('mop');
    sim.popup(gone[0], 0.9, 'WASHED AWAY!', SKY);
  }
  sim.splats = sim.splats.filter((g) => !inWater(map, g));
  for (const it of [...sim.items]) {
    if (it.fly || !inWater(map, it)) continue;
    const out = inside(map.rooms.dining, it) ? map.entrance : { x: map.smoke.door.x - 0.4, z: map.smoke.door.z }, d = dist(it, out);
    if (out === map.entrance && d < 0.6) {
      sim.items = sim.items.filter((x) => x !== it);
      const good = isEvidence(it.k);
      if (good) sim.tally.washed++;
      if (it.k === K.RADIO) sim.beeper = null;
      sim.popup(out, 1.1, good ? 'WASHED AWAY!' : 'THERE GOES THE FOOD!', good ? SKY : ORANGE);
      continue;
    }
    it.x += ((out.x - it.x) / (d || 1)) * DRIFT * dt;
    it.z += ((out.z - it.z) / (d || 1)) * DRIFT * dt;
    map.collide(it, 0.12);
  }
}

// ------------------------------------------------------------------ guests who turn their heads
/** The point a seated guest stares at instead of their plate, or null. */
function attention(sim, c) {
  if (c.blank) return null;
  const car = clowns(sim, c);
  if (car) return car;
  if (running(sim.twist) === 'trance') return sim.map.ring || middle(sim);
  const chefs = [...sim.players.values()];
  if (c.love > 0) return chefs.reduce((a, p) => (!a || dist(p, c) < dist(a, c) ? p : a), null);
  if (c.chat > 0) return sim.players.get(c.chatBy) || null;
  return curious(sim, c) || sim.loud(c) || raccoonDraws(sim, c);
}
/** Turn towards whatever draws attention, and back to the table afterwards. The vision cone turns with the head. */
export function attend(sim, c, dt) {
  c.chat = Math.max(0, c.chat - dt);
  if (c.love > 0 && (c.love -= dt) <= 0) sim.badge(c);
  const o = attention(sim, c), home = sim.chairOf(c).fx;
  if (!o && c.fz === 0) return;
  const want = o ? Math.atan2(o.x - c.x, o.z - c.z) : Math.atan2(home, 0);
  c.r = lerpAngle(c.r, want, Math.min(1, dt * 7));
  Object.assign(c, { fx: Math.sin(c.r), fz: Math.cos(c.r) });
  if (!o && Math.abs(c.fz) < 0.01) Object.assign(c, { r: want, fx: home, fz: 0 });
}
const SMALL_TALK = ['NICE WEATHER, ISN\'T IT?', 'LOVE YOUR HAT!', 'LOOK AT ME, NOT BEHIND YOU!', 'HAVE YOU TRIED THE SALAD?', 'SO, WHAT DO YOU DO?', 'FUNNY SMELL? WHAT SMELL?'];
/** Somebody at a table who has not been talked to yet: guests only fall for it once. `s` is a Sim or a snapshot. */
export function chatTarget(p, map, s) {
  let best = null, bd = 1.75;
  for (const c of s.lesson ? [] : s.customers) {
    const d = dist(p, c);
    if (d < bd && c.st === S.SEATED && !c.talked && !c.wolf && !(c.love > 0) && !map.wallBetween(p.x, p.z, c.x, c.z)) { bd = d; best = c; }
  }
  return best;
}
export function chat(sim, p, c) {
  Object.assign(c, { chat: CHAT_TIME, chatBy: p.id, talked: true });
  sim.tally.chats++;
  sim.sfx('chat');
  sim.popup(c, 1.9, SMALL_TALK[c.id % SMALL_TALK.length], '#FFFFFF');
}

// ------------------------------------------------------------------ paying
/** A happy guest: what they really pay, with everything that is going on. Also counts the streak. */
export function payFor(sim, c, base) {
  const { tally } = sim, id = running(sim.twist), more = Math.round(base * ((SPECIES[c.sp].pays || 1) - 1));
  let pay = base + more;
  if (more) sim.popup(c, 2.3, `KEEP THE CHANGE! +$${more}`, GOLD);
  if (id === 'happy') { pay = Math.round(pay * HAPPY_PAY); tally.happy++; }
  if (id === 'feast' && c.dish === FEAST) { pay = Math.round(pay * HAPPY_PAY); tally.feast++; }
  if (c.love > 0) {
    pay *= LOVE_PAY;
    tally.loved++;
    c.love = 0;
    if (sim.twist?.who === c.id) sim.twist = null;
  }
  if (c.vip) {
    pay += CRITIC_PAY;
    tally.critic = 1;
    sim.sfx('pass');
    sim.popup(c, 2.3, `FIVE STARS! +$${CRITIC_PAY}`, GOLD);
  }
  return pay + streak(sim, c) + (sim.gear.includes('tips') ? JAR_TIP : 0);
}
function streak(sim, c) {
  sim.streak++;
  sim.tally.best = Math.max(sim.tally.best, sim.streak);
  const more = sim.streak < 3 ? 0 : Math.min(25, (sim.streak - 2) * 5);
  if (more) sim.popup(c, 2, `${sim.streak} IN A ROW! +$${more}`, GOLD);
  if (sim.cfg.twists?.includes('disco') && sim.streak % PARTY === 0) {
    sim.tally.party++;
    if (running(sim.twist) === 'disco') sim.twist.left = sim.twist.max;
    else if (!sim.twist) startTwist(sim, 'disco', 0);
  }
  return more;
}
/** Somebody went home hungry or ran away screaming. */
export function breakStreak(sim, c) {
  if (sim.streak >= 3) sim.popup(c, 2.15, 'STREAK LOST!', RED);
  sim.streak = 0;
  if (!c.vip || sim.tally.critic) return;
  sim.tally.critic = -1;
  sim.cash = Math.max(0, sim.cash - CRITIC_FINE);
  sim.fine = Math.min(sim.fine, sim.cash);
  sim.popup(c, 2.3, `BAD REVIEW! -$${CRITIC_FINE}`, RED);
}

// ------------------------------------------------------------------ the food critic
function critic(sim) {
  const { cfg } = sim, seat = sim.inside().length < sim.room && sim.freeSeat();
  if (!seat) return false;
  const c = sim.spawnCustomer([DEER, OCTO, BOAR].find((sp) => cfg.mix.includes(sp)), seat[0], { seat: seat[1], dish: 'rainbow' });
  c.vip = true;
  c.left = c.max = cfg.patience * CRITIC_PATIENCE;
  sim.spawnTimer = Math.max(sim.spawnTimer, 4);
  sim.sfx('bell');
  sim.popup(sim.map.entrance, 2, 'THE FOOD CRITIC IS HERE!', GOLD);
  return true;
}

// ------------------------------------------------------------------ the howler
function transform(sim, c) {
  Object.assign(c, { wolf: true, fed: 0, howl: HOWL_EVERY, dish: 'garden', meat: -1, left: 40, max: 40, chat: 0, love: 0, rude: '' });
  sim.say(c, `Any ${WOLF_PLATES} plates!`, GOLD);
}
function howl(sim, c) {
  c.howl = HOWL_EVERY;
  sim.sfx('howl');
  sim.popup(c, 2.4, 'AWOOOO!', ORANGE);
  for (const o of sim.customers) if (o !== c && !o.served && o.st === S.SEATED) o.left = Math.max(1, o.left - HOWL_COST);
}
/** Any finished plate will do. After the last one it is the best guest of the night. */
export function feed(sim, c, dish) {
  let pay = RECIPES[dish].price;
  c.fed++;
  c.howl = HOWL_EVERY;
  sim.served++;
  sim.tried.add(dish);
  sim.sfx('serve');
  const full = c.fed >= WOLF_PLATES;
  if (full) {
    pay += WOLF_PAY;
    Object.assign(c, { served: 1, sat: 0, eat: 4 });
    sim.tally.wolf = 1;
    sim.sfx('pass');
  }
  pay += streak(sim, c);
  sim.cash += pay;
  sim.say(c, full ? 'Good chef!' : `${WOLF_PLATES - c.fed} more!`, full ? GREEN : GOLD);
  sim.popup(c, 1.7, full ? `+$${pay} SERVED! THE HOWLER IS FULL!` : `+$${pay} SERVED! ${WOLF_PLATES - c.fed} MORE!`, GREEN);
}

// ------------------------------------------------------------------ dares: small goals on the side, see levels.js
export const DARE_PAY = 100;
/** Hidden once in every level. */
export const DUCK = { text: 'Find the golden duck', key: 'duck', need: 1 };
export const daresOf = (cfg) => [...cfg.dares, DUCK];
/** 1 done, -1 failed, 0 still open. A dare with `most` is only done once the shift is over, and only if it was worth a star. */
export const dareState = (d, value, over, won = true) => (d.need ? (value >= d.need ? 1 : over ? -1 : 0) : value > d.most || (over && !won) ? -1 : over ? 1 : 0);

export const TWIST_IDS = [...Object.keys(TWISTS), 'raccoon'];
