import { ANYBODY, Sim, DT, S, K, P, PART_NAMES, RECIPES, SPECIES, isFill, isPlate, partOf, partsOf, PLATE, rideOf, sourceOf, speciesOf } from '../shared/sim.js';
import { LEVELS, WORLDS, levelConfig, mapFor } from '../shared/levels.js';
import { View } from './view.js';
import { LocalGame, OnlineGame, onlineAvailable } from './game.js';
import { initInput, setSeats, clearInput, describe, namesOf, padsHere, pollPads, recentDevice, rumble } from './input.js';
import { initAudio, sfx, toggleMusic, audioMood, wakeAudio } from './audio.js';
import { bestOf, botOrders, buy, dared, earn, freeShop, furthest, gearInUse, hurdle, isOpen, kitInBag, learn, learned, meetDare, orderBot, owns, record, savings, starsOf, toggleGear, useUp } from './progress.js';
import { GEAR } from '../shared/gear.js';
import { shopTarget } from '../shared/market.js';
import { ORDERS } from '../shared/robot.js';
import { DARE_PAY, dareState, daresOf, running, startTwist } from '../shared/twists.js';
import { morningPaper } from './paper.js';
import { NEWS } from './cards.js';
import { askSwipe, goFull, lieDown, phoneTip, stayAwake, swiping, toggleFull } from './phone.js';
import { qrSvg } from './qr.js';
import { wordmark } from './neon.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let touch = matchMedia('(pointer: coarse)').matches;
/** Buttons on the glass: on phones and tablets from the start, on a laptop with a touch screen once somebody taps it. */
function touchUi() {
  document.body.classList.toggle('touch', touch);
  $('fallSkip').textContent = touch ? 'Tap to skip' : 'Any key to skip';
}
touchUi();

let game = null;
let view;
let overAt = 0, cardAt = 0;
let keysOn = false;

const k = (t) => `<kbd>${t}</kbd>`;
/** What the buttons for use, knife, toss, item and switch are called for a seat at this screen. */
const keysOf = (seat) => namesOf(seat).names;
const BUTTONS = ['use', 'knife', 'toss', 'item', 'swap'];
/** Texts below name the buttons as {use}, {knife}, {toss}, {item} and {swap}. */
const keyed = (text) => text.replace(/\{(use|knife|toss|item|swap)\}/g, (_, n) => k(keysOf(0)[BUTTONS.indexOf(n)]));
const LESSONS = {
  chop: `Get ready before you open. Take a vegetable with {use}, put it on the board and stay there while you chop.`,
  salad: `Put lettuce and tomato on the plating counter. Together they are a Garden Salad.`,
  open: `Well prepared! Go to the sign at the front door and press {use} to open.`,
  serve: `Your first guest wants a Garden Salad. Take the plate and serve it with {use}.`,
  knife: `Some dishes need meat. Follow your guest into the restroom, <b>hold</b> {knife} until the knife is up, then let go.`,
  grind: `Drag the body with {use} and feed it to the processor. Out comes fresh meat.`,
  clean: `Mop the goo with {knife} twice, then burn the hat in the incinerator with {use}.`,
  burger: `Deer love a Boar Burger: chop the meat, grill it, then stack bun, meat and lettuce on one plate. Serve it!`,
  toss: `Things can fly. Take a vegetable, <b>hold</b> {toss} until the ring lies on a free chop board, and let go.`,
  hide: `Knock your guest out, then drag the body into the restroom stall with {use}. Somebody is coming!`,
  fetch: `Nobody noticed. Take the body out with {use} and feed it to the processor before it wakes up.`,
  soda: `Take a can from the soda machine and serve it to your guest with {use}. They will need the restroom at once.`,
  alley: `Your guest went out for a break. Knock them out there and hide the body in the dumpster.`,
  radio: `Turn on the radio with {use}. The boar at the table will head outside.`,
  chute: `Knock your guest out and drop the body into the chute with {use}. It lands beside the processor.`,
  sign: `Press {use} at the wet floor sign while your guest is on the way to the restroom. They turn back.`,
  spit: `A spitter! Spit slows you down. Wipe it up with {knife}.`,
  hang: `Knock your guest out and drop them into the chute. It leads to a <b>secret cellar</b>: go down the stairs, drag them to the hook and press {use}.`,
  unzip: `Nobody ever gets off a hook. Press {use} with empty hands and stay there: cut them open, then pull out everything. It makes a fine <b>Boar Hot Dog</b>!`,
  zap: `Your guest cannot resist a free massage. Follow them, and when they sit in the chair pull the lever with {use}.`,
  legs: `Extra crispy! Take off both thighs with {use}, they need no grill. The rest falls to ash: sweep it up with {knife}.`,
  peel: `Cucumbers on the eyes, and they hum. When your guest sits in the beauty booth, pull the lever with {use}.`,
  skin: `What a fresh face! Take it off the mask with {use} and grill it. The rest never wakes up, but it is still a body: hide it or grind it.`,
  saw: `Your guest wants to know the future. Follow them, and when they sit on the throne pull the lever with {use}.`,
  scoop: `Take the brain with {use} and fry it on the grill. Look who gets up again! From now on they see nothing and eat <b>anything</b>.`,
  belt: `Knock your guest out, drag the body onto the belt and let go with {use}. It rides to the kitchen.`,
};
const event = (id) => (s) => s.twist?.id === id;
const people = (s) => s.players.filter((p) => !p.bot);
/** Shown once each, the first time the situation comes up. */
const HINTS = [
  ['Chef Bot', (s) => s.players.some((p) => p.bot), 'It works on its own and stays out of your way. Throw it something and it knows what to do. The pause menu sets its jobs.'],
  ['Lights out', event('blackout'), 'Guests only see what is right in front of them. Even somebody at a table can be knocked out now.'],
  ['Happy hour', event('happy'), 'Every dish pays half as much again, and more guests come in. Serve as fast as you can!'],
  ['Disco!', event('disco'), 'Everybody dances and nobody looks, not even the police. Drag bodies wherever you like!'],
  ['High tide', event('tide'), 'Goo and lost hats wash away by themselves. Do not leave food or bodies on the floor.'],
  ['Cupid', event('cupid'), 'The guest in love pays double while the heart is up, but watches the closest chef. Keep the knife down.'],
  ['Zero gravity', event('zero'), 'Bodies weigh nothing and throws go further. The best time to drag somebody across the room!'],
  ['Thunderstorm', event('thunder'), 'With every clap of thunder all guests cover their eyes for two seconds. Raise the knife before, and let go when it roars.'],
  ['Fireworks', event('fireworks'), 'All guests look up and nobody sees what you do down here. The police and the inspector do, they are on duty.'],
  ['Clowns!', event('parade'), 'All guests stare at the car. Strike the furthest one, even at a table!'],
  ['Faceless', (s) => s.bodies.some((q) => q.cut?.includes('facial')), 'Nobody wakes up from that, but every guest who sees it will scream. Hide it, grind it, or give it a ride in the massage chair.'],
  ['Hypnosis', event('trance'), 'Nobody looks at anything but the spiral, and somebody is walking to a ride already. The police and the inspector are wide awake.'],
  ['Nobody at home', (s) => s.customers.some((c) => c.blank && !c.served && c.st === S.SEATED), 'This guest has left their brain at the mind reader. They see nothing, and they eat and pay for any finished dish you bring.'],
  ['The king\'s feast', event('feast'), 'All salad orders are now Rainbow Salads: lettuce, tomato and carrot. They pay half as much again.'],
  ['The ghost', event('ghost'), 'Whoever it says BOO to freezes for five seconds and sees nothing. Follow it, and strike when nobody else is looking.'],
  ['Food critic', (s) => s.customers.some((c) => c.vip && !c.served), 'The guest with the tall hat wants a Rainbow Salad, fast and correct. Keep everything clean around that table.'],
  ['The Howler', (s) => s.customers.some((c) => c.wolf && !c.served), 'Give it any three finished plates. Every howl makes the other guests less patient.'],
  ['Raccoon', (s) => !!s.raccoon, 'It takes whatever lies on the floor, hats and dinner alike. Press {knife} beside it and it drops its loot.'],
  ['Teamwork', (s) => people(s).length > 1 && people(s).some((p) => p.drag) && people(s).some((p) => !p.drag && !p.held && !p.lift) && s.bodies.some((b) => b.by && !b.help && !b.cart), 'Another chef can take the other end with {use}. Together you drag as fast as you walk.'],
  ['Mind the others', (s) => people(s).length > 1 && people(s).some((p) => p.press > 0.25), 'Nobody walks through anybody here. If you are stuck in a doorway, keep pushing and you squeeze past.'],
  ['One at a time', (s) => s.customers.some((c) => c.urge), 'Only one guest fits into the restroom. The next one waits at the table and goes as soon as it is free.'],
  ['Witness!', (s) => s.customers.some((c) => c.st === S.PANIC), `Stop them before the door. Hold {toss} to aim anything at them, let go to throw, then use the knife.`],
  ['Catch!', (s) => people(s).length > 1 && people(s).some((p) => p.aim > 0.3), `Empty hands catch what you throw, and a plate takes what fits on it. A chef with full hands gets a bump on the head.`],
  ['Burn that radio', (s) => s.beep > 0, 'It calls the whole station when the time runs out. Take it to the incinerator!'],
  ['Helmet', (s) => s.cop?.helmet, `The knife only goes clang. Hold {toss} to aim something at them: a hit makes them dizzy for two seconds.`],
  ['Health inspector', (s) => s.inspect && !s.inspect.who, 'Somebody saw food on the floor and made a call. Pick everything up before the inspector comes. Bodies, goo and hats must go, too!'],
  ['Star meter', (s) => s.inspect?.who?.sees, 'As long as they look at food on the floor the star meter runs down. Pick it up and it stops. Every dish you serve fills it again.'],
  ['Police check', (s) => s.cop && !s.cop.helmet, `Get bodies, goo and evidence out of sight. A blow from behind makes the officer dizzy, once.`],
  ['Waking up', (s) => s.hides.some((h) => h && h.max && h.left < 6) || s.bodies.some((b) => b.wake !== null && b.wake < 6), `Red stars: this body wakes up, even in your hands. {knife} beside it adds 15 seconds, once.`],
  ['Meat wanted', (s) => s.customers.some((c) => c.meat >= 0 && c.meat !== ANYBODY && !c.served && c.st === S.SEATED && !stocked(s, c.meat)), 'Somebody ordered meat and the kitchen has none. The ticket shows which guest to follow when they leave the table alone. Let that guest wait: whoever has eaten goes home.'],
  ['Any guest will do', (s) => s.customers.some((c) => RECIPES[c.dish]?.ride && !c.served && c.st === S.SEATED && !fromRide(s, RECIPES[c.dish].ride)), 'This dish does not care who it is made of. Wait until somebody takes a seat over there, or drag a body to the ride and press {use}.'],
  ['Not what they ordered', (s) => s.customers.some((c) => c.no), 'Guests only take exactly what is on their ticket. Carry a finished plate and the order of the right guest lights up.'],
  ['In your pocket', (s) => s.players.some((p) => game.mine(p.id) && p.pick), 'You carry what you bought in the night shop. {item} uses the item that is on top, even with full hands. {swap} switches to the next one.'],
  ['Curious guest', (s) => s.customers.some((c) => c.st === S.CHECKING), 'Somebody saw something odd and gets up to look. Take it out of sight before they are sure!'],
  ['Wrong plate?', (s) => people(s).some((p) => p.held && isPlate(p.held[1]) && !s.customers.some((c) => !c.served && c.dish && (RECIPES[c.dish].parts & (p.held[1] - PLATE)) === p.held[1] - PLATE)) && s.stations.filter((q) => q.item && isPlate(q.item[1])).length > 0, 'You can throw a plate that nobody wants into the incinerator.'],
  ['Room service', (s) => s.cart === 0 && people(s).some((p) => p.drag), `Bring the body to the cart in the restroom and press {use}. Under the cloth you can walk past everybody. Keep away from the tables!`],
  ['Small talk', (s) => s.level > 1 && s.customers.some((c) => c.st === S.SEATED && !c.served && !c.talked) && s.bodies.length > 0, 'Press {use} beside a guest at a table. They look at you for five seconds, and away from everything else. Works once per guest.'],
  ['Filling wanted', (s) => s.customers.some((c) => !c.served && c.st === S.SEATED && RECIPES[c.dish]?.fill && s.bodies.some((b) => b.sp === c.meat && !b.flat)), 'Somebody ordered a dish made of filling. Hang that guest up and cut them open first. What is left can still be ground into meat.'],
  ['Only the skin is left', (s) => s.stations.some((q) => q.body?.flat && !q.item), 'Take it off the hook with {use}. It weighs nothing, it never wakes up, and the processor still makes meat of it.'],
  ['On the phone', (s) => s.customers.some((c) => c.phone === 1 && [S.GOING_RESTROOM, S.GOING_SMOKING].includes(c.st)), 'The chicken never leaves the table without a call. While he talks he sees less than half as far: follow him with the knife.'],
  ['Direct line', (s) => s.customers.some((c) => c.phone === 2), 'He is calling the police! Knock him out before they answer. A good throw makes him dial all over again.'],
  ['Briefcase', (s) => people(s).some((p) => p.held?.[1] === K.CASE), 'It is evidence. Burn it in the incinerator, or cut it open on a chop board: there is $40 in it.'],
  ['Missing date', (s) => s.customers.some((c) => c.st === S.SEARCHING), 'Somebody is looking for their date. Get bodies and goo out of their way.'],
];
/** Is meat of this species anywhere in the kitchen, or lying around? */
const stocked = (s, sp) => s.bodies.some((b) => b.sp === sp) || s.hides.some(Boolean) || s.stations.some((q) => q.proc === sp || (q.item && ofSpecies(q.item[1], sp))) || s.items.some((q) => ofSpecies(q.k, sp)) || s.players.some((p) => p.held && ofSpecies(p.held[1], sp));
/** Is food from this ride about, or somebody on it? */
const fromRide = (s, id) => s.stations.some((q, i) => (view.map.stations[i]?.kind === id && (q.body || q.item || q.rider)) || (q.item && rideOf(q.item[1]) === id)) || s.items.some((q) => rideOf(q.k) === id) || s.players.some((p) => p.held && rideOf(p.held[1]) === id);
const ofSpecies = (q, sp) => (isPlate(q) ? partsOf(q - PLATE).some((p) => sourceOf(p)?.sp === sp && !sourceOf(p).fill) : speciesOf(q) === sp && !isFill(q));

/** Small pictures of what goes on a plate. Meat gets a flame: chop it, then grill it. So do fillings, they need no chopping. What comes off a ride ready to eat gets a bolt. */
const FLAME = '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2.500-6.500C10 9 11 6 12 2z"/></svg>', BOLT = '<svg viewBox="0 0 24 24"><path d="M14 1L4 14h6l-2 9L20 9h-7z"/></svg>';
const sort = (p) => (p < P.BOAR ? '' : sourceOf(p).ride && partOf(sourceOf(p).raw) ? 'volt' : 'hot');
const partsHtml = (dish) => `<span class="parts">${partsOf(RECIPES[dish].parts).sort((a, b) => (b === P.BUN) - (a === P.BUN) || b - a).map((p) => `<span class="${sort(p)}">${view.pictures.img(`part:${p}`, PART_NAMES[p])}${{ hot: FLAME, volt: BOLT }[sort(p)] || ''}</span>`).join('')}</span>`;
const recipeHtml = (dish) => `${view.pictures.img(`dish:${dish}`)}<p>${RECIPES[dish].name}</p>${partsHtml(dish)}`;
const seen = new Set();
let hint = null, hintUntil = 0;
for (const el of document.querySelectorAll('.mark')) el.innerHTML = wordmark(['#ff5a48', '#ffc933', '#1fc7b8']);

const say = (text) => { $('msg').textContent = text; };
const SCREENS = ['pause', 'card', 'over', 'pick', 'crew', 'menu']; // the first one that is open lies on top
const onTop = () => SCREENS.find((id) => !$(id).hidden);
const playing = () => !!game && !onTop() && !view.falling;
const RUMBLE = { bump: [0.35, 60], bonk: [0.9, 140], clang: [0.6, 90], shove: [0.7, 160], ouch: [0.9, 180], lever: [0.5, 80], zap: [0.6, 260], clamp: [0.5, 60], saw: [0.3, 1200], pop: [0.8, 90], snap: [0.4, 50], plop: [0.5, 80], lid: [0.3, 60], suck: [0.25, 180], stretch: [0.4, 220], peel: [0.9, 160], catch: [0.4, 60], thud: [0.3, 70], busted: [0.8, 400] };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
function onEvent(e) {
  if (e.t === 's') { sfx(e.n); if (RUMBLE[e.n] && !calm.matches) rumble(...RUMBLE[e.n]); }
  else if (e.t === 'l') { learn(e.id); pulse($('tut'), 'done'); }
  else if (e.t === 'b') { if (game.mine(e.who)) atStand(e.id, e.who); }
  else if (e.t === 'u') { if (game.mine(e.who)) useUp(e.id); }
  else if (e.t === 'x') setTimeout(() => (game?.back || toLevels)()); // not in the middle of a frame
  else view.event(e);
}

// ------------------------------------------------------------------ dares
const MARKS = { 1: 'M5 13l5 5 9-11', '-1': 'M7 7l10 10M17 7L7 17', 0: '' };
const badge = (state, key) => `<i class="${{ 1: 'did', '-1': 'missed', 0: '' }[state]}${key === 'duck' ? ' duck' : ''}"><svg viewBox="0 0 24 24"><path d="${MARKS[state]}"/></svg></i>`;
/** The dares of a level as a list. `state` says how each one stands, `note` what is written behind it. */
const daresHtml = (n, state, note) => daresOf(levelConfig(n)).map((d, i) => { const st = state(d, i); return `<li class="${st < 0 ? 'missed' : ''}">${badge(st, d.key)}<span>${d.text}</span><b>${note(d, i, st)}</b></li>`; }).join('');
let standing = [];
/** Mark the dares on the panel, and cheer once when one is met. */
function daresNow(s) {
  const list = daresOf(levelConfig(s.level)), now = s.dares.map((v, i) => dareState(list[i], v, false)), key = `${s.level} ${now}`;
  if (cache.dares === key) return;
  cache.dares = key;
  $('dares').innerHTML = now.map((st, i) => badge(st, list[i].key)).join('');
  if (s.state === 'active') now.forEach((st, i) => {
    if (st !== 1 || standing[i] || dared(s.level, list[i].key)) return;
    sfx('dare');
    hint = ['Dare done!', null, `${list[i].text}. It pays $${DARE_PAY} if you finish the shift.`];
    hintUntil = s.time - 5;
  });
  standing = now.map((st) => st === 1);
}

// ------------------------------------------------------------------ choosing a level
const stars = (n) => `<span class="stars">${[0, 1, 2].map((i) => `<i${i < n ? ' class="got"' : ''}></i>`).join('')}</span>`;
let onPick = null, pickSeats = ['all'];
/** Show the level board; `then(level)` runs with the chosen one. `seats`: the devices of the chefs at this screen, see input.js. */
function pickLevel(then, seats = ['all']) {
  onPick = then;
  pickSeats = seats;
  $('menu').hidden = $('crew').hidden = true;
  $('pick').hidden = false;
  const last = furthest();
  $('worlds').replaceChildren(...WORLDS.map((name, w) => {
    const box = document.createElement('section');
    box.className = `world w${w}`;
    box.style.setProperty('--n', LEVELS.filter((l) => l.world === w).length);
    box.innerHTML = `<h3>${name}</h3><div></div>`;
    LEVELS.forEach((l, i) => {
      if (l.world !== w) return;
      const n = i + 1, open = isOpen(n), b = document.createElement('button');
      b.className = `tile${n === last && !starsOf(n) ? ' new' : ''}`;
      b.disabled = !open;
      b.innerHTML = `<b>${open ? n : '<svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="4.500" y="11" width="15" height="10" rx="3"/></svg>'}</b><em>${l.name}</em>${stars(starsOf(n))}<span class="badges">${daresOf(l).map((d) => badge(dared(n, d.key) ? 1 : 0, d.key)).join('')}</span>`;
      b.setAttribute('aria-label', `Level ${n}, ${l.name}. ${open ? `${starsOf(n)} of 3 stars, ${daresOf(l).filter((d) => dared(n, d.key)).length} of 3 dares` : 'Locked'}`);
      if (bestOf(n)) b.title = `Best: $${bestOf(n)}`;
      b.onclick = () => { $('pick').hidden = true; onPick(n); };
      box.lastElementChild.append(b);
      if (n === last) requestAnimationFrame(() => b.focus({ focusVisible: false }));
    });
    return box;
  }));
  $('pickShop').querySelector('small').textContent = money();
}

// ------------------------------------------------------------------ the night shop. The chefs walk through it, see shared/market.js
const money = () => (freeShop ? 'Free' : `$${savings()}`);
const KIND = { tool: 'Yours for good', treat: 'For the whole next shift', gadget: 'For your pocket, one use each' };
/** Is this not on sale yet? */
const locked = (id) => !freeShop && GEAR[id].from > Math.max(furthest(), game?.last?.goTo || 0);
/** The use key at a stand: pay, or put a tool on and off. */
function atStand(id, who) {
  const p = game.last.players.find((q) => q.id === who), why = hurdle(id);
  const tell = (text, c) => p && view.event({ t: 'p', x: p.x, y: 1.9, z: p.z, text, c });
  if (owns(id)) {
    toggleGear(id);
    sfx('pick');
    if (!gearInUse().includes(id)) tell('PUT AWAY!', '#B0A8A0');
  } else if (locked(id) || why) {
    sfx('nope');
    return tell(locked(id) ? `NOT BEFORE LEVEL ${GEAR[id].from}!` : why === 'full' ? 'NO MORE FIT IN THE BAG!' : `$${GEAR[id].price - savings()} SHORT!`, '#FF9B3D');
  } else if (buy(id)) sfx('buy');
  game.setGear(gearInUse(), kitInBag());
}
/** The tag on a stand: text and style. */
function priceTag(id) {
  const { price, max } = GEAR[id], n = kitInBag()[id] || 0;
  if (owns(id)) return gearInUse().includes(id) ? ['In use', 'tag got'] : ['Off', 'tag off'];
  if (locked(id)) return [`Lv. ${GEAR[id].from}`, 'tag off'];
  if (n >= max) return [max > 1 ? `x${n}` : 'Got it', 'tag got'];
  return [`${freeShop ? 'Free' : `$${price}`}${n ? `  x${n}` : ''}`, `tag${freeShop || savings() >= price ? '' : ' poor'}`];
}
/** What a chef is looking at, in words. */
function offerHtml(p, seat, many) {
  const t = shopTarget(p, mapFor(game.last)), use = k(keysOf(seat)[0]), who = many ? `<em class="p${p.slot}">P${p.slot + 1}</em>` : '';
  if (t?.kind === 'exit') return `${who}<div><h3>${p.ready ? 'Ready!' : 'The way out'}</h3><p>${p.ready ? 'Waiting for everybody else.' : game.last.goTo ? `On to level ${game.last.goTo}: ${levelConfig(game.last.goTo).name}.` : 'Back to the level board.'}</p></div><b>${use} ${p.ready ? 'Not yet' : 'Leave'}</b>`;
  if (t?.kind !== 'stand') return `${who}<div><h3>Night shop</h3><p>Walk up to something to see what it does. The way out is on the right.</p></div>`;
  const { id } = t.o, g = GEAR[id], why = hurdle(id), n = kitInBag()[id] || 0;
  const act = owns(id) ? `${use} ${gearInUse().includes(id) ? 'Put it away' : 'Use it'}` : locked(id) ? `From level ${g.from}` : why === 'full' ? 'In the bag' : why === 'poor' ? `$${g.price - savings()} short` : `${use} ${freeShop ? 'Take it' : `Buy, $${g.price}`}`;
  return `${who}${view.pictures.img(`ware:${id}`)}<div><h3>${g.name}</h3><small>${KIND[g.kind]}${g.max > 1 ? `, ${n} of ${g.max} in the bag` : ''}</small><p>${g.text}</p></div><b class="${!owns(id) && (locked(id) || why) ? 'no' : ''}">${act}</b>`;
}
/** The purse, the bag and one offer for each chef at this screen. */
function market(s) {
  const mine = s.players.filter((p) => game.mine(p.id)), many = mine.length > 1, bag = Object.entries(kitInBag()), now = bag.map(([id, n]) => `${id}${n}`).join();
  put('savings', money());
  if (cache.bag !== now) {
    cache.bag = now;
    $('bag').innerHTML = bag.map(([id, n]) => `<span title="${GEAR[id].name}">${view.pictures.img(`ware:${id}`, GEAR[id].name)}${GEAR[id].max > 1 ? `<b>${n}</b>` : ''}</span>`).join('');
    $('bag').hidden = !bag.length;
  }
  const html = mine.map((p, i) => offerHtml(p, i, many));
  if (cache.offers === html.join()) return;
  cache.offers = html.join();
  $('offers').className = mine.length > 2 ? 'many' : '';
  $('offers').innerHTML = html.map((h) => `<div class="panel">${h}</div>`).join('');
}
/** Into the shop from the level board, and back to it. */
function visitShop() {
  const then = onPick, seats = pickSeats;
  initAudio();
  view.clear();
  game = new LocalGame({ seats: seats.length, level: furthest(), learned: learned(), gear: gearInUse(), kit: kitInBag(), orders: botOrders(), onEvent, shop: true });
  game.back = () => { toMenu(); pickLevel(then, seats); };
  enterGame(seats);
}
const lessonsFor = () => ($('replay').checked ? [] : learned());

/** Many chefs have to earn more, see goalsFor in shared/levels.js. Somebody may still walk in while the card is open. */
function cardGoals(s) {
  const now = `${s.level} ${s.goals}`;
  if (cache.goals === now) return;
  cache.goals = now;
  $('cardWorld').textContent = `${WORLDS[levelConfig(s.level).world]}${people(s).length > 1 ? `, a shift for ${people(s).length} chefs` : ''}`;
  $('cardGoals').innerHTML = s.goals.map((v, i) => `<span>${stars(i + 1)}<b>$${v}</b></span>`).join('');
}
/** The opening card: what is new tonight and how much each star costs. The shift waits until it is closed. */
function openCard(s) {
  const cfg = levelConfig(s.level);
  cardAt = performance.now();
  cache.goals = null;
  cardGoals(s);
  $('cardTitle').textContent = `Level ${s.level}: ${cfg.name}`;
  $('cardNews').replaceChildren(...cfg.news.map((id) => {
    const el = document.createElement('figure'), [title, text] = NEWS[id];
    el.innerHTML = `<img alt="" width="112" height="112"><figcaption><b></b><span></span></figcaption>`;
    el.querySelector('img').src = view.pictures.get(id);
    el.querySelector('b').textContent = title;
    el.querySelector('span').textContent = text;
    return el;
  }));
  $('cardMenu').innerHTML = cfg.menu.map((id) => `<div>${recipeHtml(id)}</div>`).join('');
  $('cardDares').innerHTML = daresHtml(s.level, (d) => (dared(s.level, d.key) ? 1 : 0), (d) => (dared(s.level, d.key) ? 'Done' : `$${DARE_PAY}`));
  standing = [];
  $('card').hidden = false;
  clearInput();
  $('open').focus({ focusVisible: false });
}
const begin = () => { if (performance.now() - cardAt > 350) game?.begin(); };

// ------------------------------------------------------------------ screens
function enterGame(devices = ['all']) {
  setSeats(devices);
  $('menu').hidden = $('crew').hidden = $('pick').hidden = true;
  document.activeElement?.blur();
  if (touch) { lieDown(); askSwipe(true); }
  stayAwake(true);
  showKeys();
  keysOn = false;
  hint = null;
  lastCash = 0;
  openedAt = null;
}

let glassSeat = -1; // whoever plays on the glass
/** The key line and the prompts in the world follow the device that each seat used last. */
function showKeys() {
  if (!view) return;
  const n = game?.seats || 1, seats = Array.from({ length: n }, (_, i) => namesOf(i)), rows = new Map();
  for (const [i, d] of seats.entries()) { const key = [d.move, ...d.names].join(); rows.set(key, { d, who: [...(rows.get(key)?.who || []), i] }); } // chefs with the same buttons share a line
  if (n > 1) {
    const line = ({ d, who }) => `<tr><td>${who.map((i) => `<em class="p${i}">P${i + 1}</em>`).join(' ')}</td>${[d.move, ...d.names].map((key) => `<td>${k(key)}</td>`).join('')}</tr>`;
    $('keys').innerHTML = `<table><tr><th></th><th>move</th><th>use</th><th>knife, mop</th><th>toss</th><th>item</th><th>switch</th></tr>${[...rows.values()].map(line).join('')}</table>`;
  } else {
    const [d] = seats, [use, knife, toss, item, swap] = d.names, more = d.kind === 'pad' ? [['Start', 'pause']] : [['Esc', 'pause'], ['H', 'help']];
    $('keys').innerHTML = `<div>${[[d.move, 'move'], [use, 'use'], [knife, 'hold: knife, tap: mop'], [toss, 'hold: aim a throw'], [item, 'item'], [swap, 'switch item'], ...more].map(([key, what]) => `<span>${k(key)} ${what}</span>`).join('')}</div>`;
  }
  view.keyNames = seats.map((d) => d.names);
  glassSeat = seats.findIndex((d) => d.kind === 'touch');
  $('touch').hidden = !touch || !game || !!view.falling;
  $('touch').classList.toggle('idle', glassSeat < 0); // a gamepad or a keyboard is in use
  cache.tut = cache.pockets = cache.offers = null;
}

/** What everybody has in the pocket, and the keys for it. On a phone that is the item button itself. */
function pockets(s) {
  const mine = s.players.filter((p) => game.mine(p.id)), now = mine.map((p) => `${p.pick}${Object.entries(p.pocket)}`).join('|');
  if (cache.pockets === now) return;
  const was = cache.pockets;
  cache.pockets = now;
  const many = mine.length > 1, pic = (id, n, cls = '') => `<span class="${cls}" title="${GEAR[id].name}">${view.pictures.img(`ware:${id}`, GEAR[id].name)}${n > 1 ? `<b>${n}</b>` : ''}</span>`;
  $('pockets').innerHTML = mine.map((p, i) => {
    const kinds = Object.keys(p.pocket);
    if (!p.pick || i === glassSeat) return '';
    const [, , , item, swap] = keysOf(i), list = many ? [p.pick] : kinds;
    return `<div>${many ? `<em class="p${p.slot}">P${p.slot + 1}</em>` : ''}${list.map((id) => pic(id, p.pocket[id], id === p.pick ? 'top' : '')).join('')}<p>${many ? '' : `<strong>${GEAR[p.pick].name}</strong>`}<span>${k(item)} use</span>${kinds.length > 1 ? `<span>${k(swap)} ${many ? 'next' : 'switch'}</span>` : ''}</p></div>`;
  }).join('');
  const p = mine[glassSeat];
  $('item').hidden = !p?.pick;
  $('swap').hidden = !p || Object.keys(p.pocket).length < 2;
  if (p?.pick) {
    const img = $('item').querySelector('img'), src = view.pictures.get(`ware:${p.pick}`);
    if (img.src !== src) { img.src = src; if (was) pulse($('item'), 'up'); }
    $('item').querySelector('b').textContent = p.pocket[p.pick];
    $('item').setAttribute('aria-label', `Use: ${GEAR[p.pick].name}, ${p.pocket[p.pick]} left`);
  }
}

// ---- pause. An online shift goes on behind the panel, the others are still cooking.
function openPause(note = '') {
  if (!playing()) return;
  const s = game.last, online = game instanceof OnlineGame;
  if (!s) return;
  $('pauseTitle').textContent = online ? `Room ${game.code}` : 'Paused';
  const shop = s.state === 'shop';
  $('pauseNote').textContent = typeof note === 'string' && note ? note : shop ? 'In the night shop' : online ? 'The shift goes on while this is open!' : `Level ${s.level}: ${levelConfig(s.level).name}`;
  $('pauseDares').hidden = shop;
  $('pauseDares').innerHTML = daresHtml(s.level, (d, i) => dareState(d, s.dares[i], false), (d) => (dared(s.level, d.key) ? 'Paid' : `$${DARE_PAY}`));
  const bot = s.players.find((p) => p.bot);
  $('botJob').hidden = !bot;
  if (bot) botJob(bot.orders);
  $('again').hidden = online || shop;
  $('leave').textContent = online ? 'Leave room' : 'Levels';
  $('pause').hidden = false;
  clearInput();
  if (!online) audioMood(0, false);
  $('resume').focus({ focusVisible: false });
}
const JOBS = { all: 'Does everything', cook: 'Only cooks and serves', dirty: 'Only the dirty work' };
let job = '';
function botJob(what) { job = what; $('botJob').lastElementChild.textContent = JOBS[what]; }
$('botJob').onclick = () => {
  botJob(ORDERS[(ORDERS.indexOf(job) + 1) % ORDERS.length]);
  orderBot(job);
  game.tell(job);
};
function closePause() { $('pause').hidden = true; document.activeElement?.blur(); clearInput(); }

function toMenu(msg = '') {
  game?.stop();
  game = null;
  view.clear();
  audioMood(0, false);
  for (const el of tickets.values()) el.remove();
  tickets.clear();
  clearInput();
  stayAwake(false);
  $('menu').hidden = $('main').hidden = false;
  for (const id of ['crew', 'pick', 'card', 'lobby', 'hud', 'over', 'market', 'fall', 'pause', 'touch']) $(id).hidden = true;
  document.body.classList.remove('shopping');
  busy(false);
  say(msg);
}

function busy(v) { for (const b of $('main').querySelectorAll('button')) b.disabled = v; }

// ------------------------------------------------------------------ who plays at this screen
let crew = [], joinedAt = 0; // one device per chef, in the order they joined
const JOIN = { keys: 'E', arrows: 'Enter' }, LEAVE = { keys: 'Q', arrows: '/' };
const here = (d) => typeof d !== 'number' || padsHere().includes(d);
function openCrew(first = recentDevice()) {
  $('menu').hidden = $('pick').hidden = true;
  $('crew').hidden = false;
  crew = crew.filter(here);
  if (!crew.length) crew = [first === 'touch' && !touch ? 'keys' : first];
  joinedAt = performance.now();
  drawCrew();
}
function drawCrew() {
  const pads = padsHere(), free = [...(touch && !crew.includes('touch') ? [['touch', 'Tap here']] : []), ...['keys', 'arrows'].filter((d) => !crew.includes(d) && (!touch || crew.some((c) => JOIN[c]) || JOIN[recentDevice()])).map((d) => [d, k(JOIN[d])]), [0, k(pads.some((i) => describe(i).names[0] === 'Cross') ? 'Cross' : 'A')]];
  const how = free.map(([, text]) => text).join(' ');
  $('crewSeats').innerHTML = [0, 1, 2, 3].map((i) => {
    const d = crew[i], pic = view.pictures.img(`chef${i}`);
    if (d === undefined) return `<button type="button" class="p${i}" data-seat="${i}">${pic}<b>P${i + 1}</b><em>${i === crew.length ? 'Join in!' : 'Free'}</em><small>${i === crew.length ? how : ''}</small></button>`;
    const { name } = describe(d);
    return `<button type="button" class="p${i} on" data-seat="${i}" aria-label="P${i + 1}, ${name}. Press to leave">${pic}<b>P${i + 1}</b><em>${name}</em><small>${k(d === 'touch' ? 'Tap' : LEAVE[d] || describe(d).names[2])} leave</small></button>`;
  }).join('');
  const n = crew.length;
  $('crewHint').textContent = touch ? 'Everybody else needs a gamepad or a keyboard. With one phone each, create an online room instead.' : 'Two chefs fit on one keyboard, up to four with gamepads. Press your button to join.';
  $('crewGo').textContent = n > 1 ? `${n} chefs, let's go!` : 'Cook alone';
}
/** Somebody presses their use button: they are in. Once more, and everybody goes on. */
function join(d) {
  if (crew.includes(d)) { if (crew.length > 1 && performance.now() - joinedAt > 500) crewDone(); return; }
  if (crew.length >= 4) return;
  crew.push(d);
  joinedAt = performance.now();
  initAudio();
  sfx('buy');
  drawCrew();
}
function quit(d) {
  if (!crew.includes(d)) return goBack();
  crew = crew.filter((c) => c !== d);
  sfx('sign');
  if (crew.length) drawCrew(); else toMenu();
}
function crewDone() {
  const devices = crew.length > 1 ? [...crew] : ['all'];
  pickLevel((n) => startLocal(devices, n), devices);
}
$('crewSeats').onclick = (e) => {
  const b = e.target.closest('[data-seat]');
  if (!b) return;
  const d = crew[Number(b.dataset.seat)];
  if (d !== undefined) return quit(d);
  const next = [...(touch ? ['touch'] : []), 'keys', 'arrows'].find((q) => !crew.includes(q) && (!touch || q === 'touch' || JOIN[recentDevice()])) ?? padsHere().find((q) => !crew.includes(q));
  if (next !== undefined) join(next);
};
$('crewGo').onclick = crewDone;
$('crewBack').onclick = () => toMenu();

function startLocal(devices, level) {
  initAudio();
  say('');
  view.clear();
  game = new LocalGame({ seats: devices.length, level, learned: lessonsFor(), gear: gearInUse(), kit: kitInBag(), orders: botOrders(), onEvent });
  game.devices = devices;
  enterGame(devices);
}

let retries = 0, lan = ''; // lan: how other devices reach this computer when the page was opened on localhost
const onThisComputer = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const inviteLink = () => `${onThisComputer && lan ? lan : location.origin}${location.pathname}?room=${game.code}`;
const chatLink = () => `${inviteLink()}&openExternalBrowser=1`; // LINE opens it in the real browser, which can go full screen
const joinRoom = (code) => goOnline({ t: 'join', code, gear: gearInUse(), kit: kitInBag() });
function goOnline(hello) {
  initAudio();
  $('pick').hidden = true;
  $('menu').hidden = false;
  say('Connecting...');
  busy(true);
  const g = new OnlineGame({
    onEvent,
    onLobby() {
      say('');
      busy(false);
      if (g.started) return;
      $('main').hidden = true;
      $('lobby').hidden = false;
      $('roomCode').textContent = g.code;
      $('roomLevel').textContent = `Level ${g.level}: ${levelConfig(g.level).name}`;
      $('roomSeats').innerHTML = [0, 1, 2, 3].map((i) => `<div class="p${i}${g.slots.includes(i) ? ' on' : ''}">${view.pictures.img(`chef${i}`)}<b>${i === g.slot ? 'You' : `P${i + 1}`}</b></div>`).join('');
      $('who').textContent = g.slots.length === 4 ? 'The kitchen is full!' : g.slots.length > 1 ? `${g.slots.length} chefs are here. There is room for ${4 - g.slots.length} more.` : 'Waiting for the others. You can also start now, they can walk in later.';
      const link = inviteLink();
      if (cache.qr !== link) { cache.qr = link; $('qr').firstElementChild.innerHTML = qrSvg(link); $('qr').hidden = link.includes('//localhost') || link.includes('//127.'); }
    },
    onStart() { view.clear(); retries = 0; enterGame(); },
    onError(m) { toMenu(m); },
    onClose() {
      const { code } = g;
      if (code) $('code').value = code;
      toMenu(code ? 'Connection lost. Press Join to try again.' : 'Could not reach the game server.');
      if (code && retries++ < 3) { // a phone that was locked, or bad reception: walk back in
        say('Connection lost. Walking back in...');
        const again = () => { if (document.hidden) return document.addEventListener('visibilitychange', again, { once: true }); if (!game && $('code').value === code) joinRoom(code); };
        setTimeout(again, 700 * retries);
      }
    },
  });
  game = g;
  g.connect(hello);
}

$('solo').onclick = () => pickLevel((n) => startLocal(['all'], n));
$('local').onclick = () => openCrew();
$('create').onclick = () => pickLevel((n) => goOnline({ t: 'create', level: n, learned: lessonsFor(), gear: gearInUse(), kit: kitInBag(), bot: botOrders() }));
$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 4) return say('Enter the 4-character room code.');
  document.activeElement?.blur(); // puts the keyboard of a phone away
  retries = 0;
  joinRoom(code);
};
$('start').onclick = () => game.start();
$('back').onclick = () => toMenu();
$('pickBack').onclick = () => (pickSeats.length > 1 ? openCrew() : toMenu());
$('stop').onclick = () => openPause();
$('resume').onclick = closePause;
$('again').onclick = () => { const { devices, last } = game; $('pause').hidden = true; startLocal(devices, last.level); };
$('leave').onclick = () => (game instanceof OnlineGame ? toMenu() : (game.back || toLevels)());
document.addEventListener('visibilitychange', () => { if (document.hidden && game instanceof LocalGame) openPause(); });
if (touch && navigator.share) $('copy').textContent = 'Send invite';
$('copy').onclick = async () => {
  const url = inviteLink();
  if (touch && navigator.share) { try { await navigator.share({ title: 'Bite & Hide', text: `Come and cook with me! Room ${game.code}`, url: chatLink() }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try {
    await navigator.clipboard.writeText(url);
    say(!onThisComputer ? 'Link copied!' : lan ? 'Copied. It opens on every device in this network.' : 'Copied, but a localhost link only opens on this computer.');
  } catch { say(url); }
};
$('music').onclick = () => { $('music').classList.toggle('off', toggleMusic()); $('music').blur(); };
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = () => { toggleFull(); $('full').blur(); };
$('open').onclick = begin;
$('skip').onclick = () => { game?.skip(); $('skip').blur(); };
const next = (retry, shop = false) => { if (performance.now() - overAt > 600) game?.next(retry, shop); };
const toLevels = () => {
  const devices = game?.devices;
  toMenu();
  if (devices) pickLevel((n) => startLocal(devices, n), devices);
};
let mainAction = () => next(false), otherAction = mainAction;
$('next').onclick = () => mainAction();
$('overShop').onclick = () => otherAction();
$('retry').onclick = () => next(true);
$('levels').onclick = toLevels;
$('pickShop').onclick = visitShop;

/** Step to the closest button in a direction, on whatever screen is open. */
function moveFocus(dx, dy) {
  const box = $(onTop() || 'hud'), list = [...box.querySelectorAll('button:not(:disabled),input[type=checkbox]')].filter((b) => b.offsetParent), from = document.activeElement;
  document.body.classList.add('nav');
  if (!list.length) return;
  if (!list.includes(from)) return (list.find((b) => b.classList.contains('go')) || list[0]).focus();
  const box4 = (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width / 2, h: r.height / 2 }; }, a = box4(from);
  let best = null, bd = Infinity;
  for (const el of list) {
    const b = box4(el), along = (b.x - a.x) * dx + (b.y - a.y) * dy, off = Math.abs(dx ? b.y - a.y : b.x - a.x), gap = Math.max(0, off - (dx ? a.h + b.h : a.w + b.w)); // gap: how far it lies beside the way
    const d = along + 2.5 * gap + 0.3 * off;
    if (along > 4 && gap <= (dx ? 0 : along * 1.2) && d < bd) { bd = d; best = el; }
  }
  best?.focus();
  best?.scrollIntoView({ block: 'nearest' });
}
addEventListener('pointerdown', (e) => {
  document.body.classList.remove('nav');
  view?.land();
  if (e.pointerType === 'touch' && !touch) { touch = true; touchUi(); showKeys(); }
});
for (const n of ['pointerup', 'keydown']) addEventListener(n, wakeAudio);
for (const n of ['pointerup', 'click']) addEventListener(n, (e) => { if (touch && (e.pointerType || 'touch') === 'touch' && !e.target.closest?.('#full')) goFull(); }, true); // no address bar, from the first tap on
const goBack = () => ({ pause: closePause, pick: () => $('pickBack').onclick(), crew: () => toMenu() })[onTop()]?.();
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

initInput(playing, (e) => {
  if (e.code === 'KeyM') $('music').onclick();
  if (e.code === 'KeyH') keysOn = !keysOn;
  if (view?.falling) { if (!['KeyM', 'KeyH'].includes(e.code)) { e.preventDefault(); view.land(); } return; } // any key: let it stand at once
  if (playing()) { if (e.code === 'Escape' || e.code === 'KeyP') openPause(); return; }
  const enter = e.code === 'Enter' || e.code === 'NumpadEnter', button = e.target.tagName === 'BUTTON', top = onTop();
  if (e.code === 'Escape') goBack();
  else if (top === 'crew') {
    const d = enter ? 'arrows' : e.code === 'KeyE' ? 'keys' : '', out = { KeyQ: 'keys', Slash: 'arrows' }[e.code];
    if (d || out || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (d) join(d);
    else if (out && crew.includes(out)) quit(out);
    else if (e.code === 'Space') crewDone();
  }
  else if (e.code.startsWith('Arrow')) { e.preventDefault(); moveFocus(...STEP[e.code.slice(5).toLowerCase()]); }
  else if (top === 'card' && (enter || e.code === 'KeyE' || e.code === 'Space')) { e.preventDefault(); begin(); }
  else if (top === 'over' && enter && !button) mainAction();
}, showKeys, (seat) => openPause(`P${seat + 1}, where is your gamepad? Press any button on it, or on another one.`));

/** Gamepad buttons outside of a shift, see input.js. `who`: index of the gamepad. */
function onPad(what, who) {
  if (what === 'help') keysOn = !keysOn;
  else if (onTop() === 'crew') { if (what === 'ok') join(who); else if (what === 'back') quit(who); else if (what === 'start') crewDone(); }
  else if (view?.falling) { if (['ok', 'back', 'start'].includes(what)) view.land(); }
  else if (what === 'start' && playing()) openPause();
  else if (what === 'back') goBack();
  else if (STEP[what]) moveFocus(...STEP[what]);
  else if (what === 'ok' || what === 'start') {
    const top = onTop(), el = document.activeElement;
    initAudio();
    if (what === 'start' && top === 'pause') closePause();
    else if (top === 'card') begin();
    else if (top && $(top).contains(el) && el !== document.body) el.click();
    else if (top === 'over') { if (performance.now() - overAt > 600) mainAction(); } else moveFocus(0, 0);
  }
}

// ------------------------------------------------------------------ HUD
const cache = {};
const put = (id, text) => { if (cache[id] !== text) $(id).textContent = cache[id] = text; };
const stat = (name, value) => {
  const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
  dt.textContent = name;
  dd.textContent = value;
  row.append(dt, dd);
  return row;
};
const pulse = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
const BUST = {
  suspicion: ['Busted by the Space Police!', 'Mop goo, burn evidence and hide bodies before anyone walks by.'],
  police: ['The officer called it in!', 'Once an officer sees evidence you have three seconds. Clean up during the siren, or strike from behind.'],
  radio: ['The police radio gave you away!', 'Carry it to the incinerator first, everything else can wait.'],
};
let lastCash = 0, openedAt = null; // clock when the doors opened

/** Order tickets are kept between frames so each one drops in only once. Before opening, tonight's menu hangs there. */
const tickets = new Map();
const wolfHtml = (c) => `${view.pictures.img('howler')}<p>Any plate</p><b title="Table">${c.table + 1}</b><strong></strong>`;
/** Nobody at home: they eat whatever is put in front of them. */
const blankHtml = (c) => `<div class="time"><i></i></div>${view.pictures.img('blank')}<p>Any plate</p><b title="Table">${c.table + 1}</b>`;
function orders(s) {
  const list = s.state === 'prep' ? view.cfg.menu.map((dish) => ({ id: `m${s.level}:${dish}`, dish }))
    : s.customers.filter((c) => !c.served && c.table >= 0 && c.st !== S.LEAVING && c.st !== S.PANIC).map((c) => (c.wolf ? { ...c, id: `${c.id}w` } : c.blank ? { ...c, id: `${c.id}b` } : c));
  for (const c of list) if (tickets.get(c.id)?.dish !== c.dish && tickets.has(c.id)) { tickets.get(c.id).remove(); tickets.delete(c.id); } // the king changed their mind
  for (const [id, el] of tickets) if (!list.some((c) => c.id === id)) { el.remove(); tickets.delete(id); }
  for (const c of list) {
    let el = tickets.get(c.id);
    if (!el) {
      el = document.createElement('div');
      const more = c.max && !c.wolf ? Math.round(((SPECIES[c.sp].pays || 1) - 1) * 100) : 0;
      el.className = `order panel${c.max ? '' : ' recipe'}${c.wolf ? ' wolf' : c.blank ? ' any' : ''}${c.vip ? ' vip' : ''}${more ? ' boss' : ''}`;
      el.innerHTML = c.wolf ? wolfHtml(c) : c.blank ? blankHtml(c) : `${c.max ? '<div class="time"><i></i></div>' : ''}${recipeHtml(c.dish)}${c.max ? `<b title="Table">${c.table + 1}</b>` : ''}${more ? `<em title="Pays more">+${more}%</em>` : ''}`;
      el.dish = c.dish;
      if (c.max && c.meat >= 0) el.title = c.meat === ANYBODY ? `Needs any guest and the ${view.map.stations.find((q) => q.kind === RECIPES[c.dish].ride)?.title.toLowerCase()}` : `Needs ${RECIPES[c.dish].fill ? 'filling' : 'meat'}: ${SPECIES[c.meat].name}`;
      $('orders').append(el);
      tickets.set(c.id, el);
    }
    if (c.wolf) { if (el.more !== c.more) el.querySelector('strong').textContent = `x${el.more = c.more}`; continue; }
    if (el.love !== c.love > 0) el.classList.toggle('love', el.love = c.love > 0);
    if (!c.max || el.left === c.left) continue;
    el.left = c.left;
    const share = c.left / c.max;
    el.querySelector('i').style.width = `${Math.max(0, share * 100)}%`;
    el.classList.toggle('mid', share < 0.5);
    el.classList.toggle('low', share < 0.25);
  }
}

function results(s) {
  const busted = s.state === 'busted', cfg = levelConfig(s.level), goal = s.goals.find((v) => s.score < v), last = s.level === LEVELS.length, dirty = !busted && !s.won && s.cash >= s.goals[0], online = game instanceof OnlineGame, bust = BUST[s.why] || BUST.suspicion;
  const news = s.won && !last && !isOpen(s.level + 1), best = record(s.level, s.stars, s.cash);
  const paid = daresOf(cfg).map((d, i) => (!busted && dareState(d, s.dares[i], true, s.won) === 1 ? meetDare(s.level, d.key) : 0));
  if (!busted) earn(s.cash);
  overAt = performance.now();
  hint = null;
  const paper = morningPaper(s);
  $('paperDay').textContent = `Morning after level ${s.level}`;
  $('paperHead').textContent = paper.head;
  $('paperPicture').src = view.pictures.get(paper.picture);
  $('paperStory').textContent = paper.story;
  $('paperAd').textContent = paper.ad;
  document.querySelector('.bill').classList.toggle('bust', !s.won);
  $('overTitle').textContent = busted ? bust[0] : dirty ? 'Closed by the health office' : !s.won ? 'Not enough cash' : last ? 'The whole galaxy is fed!' : `Level ${s.level} complete!`;
  $('overStars').replaceChildren(...[0, 1, 2].map((i) => {
    const el = document.createElement('i');
    if (i < s.stars) { el.className = 'got'; el.style.animationDelay = `${0.25 + i * 0.28}s`; }
    return el;
  }));
  $('overStats').replaceChildren(stat('Meals served', s.served), stat('Guests knocked out', s.bonks), stat('Best streak', s.tally.best), stat(best ? 'Total, new best!' : 'Total', `$${s.cash}`));
  $('overNote').textContent = busted ? bust[1] : dirty ? 'You earned enough, but food on the floor cost you the star. Keep the floor clean, and pick things up while the inspector is on the way.' : !s.won ? `You needed $${s.goals[0]}. Serve faster for a bigger tip, and never let an order run out.` : news ? `Level ${s.level + 1} is open: ${levelConfig(s.level + 1).name}.` : goal ? `$${goal - s.score} more earns the next star.${s.score < s.cash ? ' The health inspector took some of it.' : ''}` : 'A perfect shift. Nobody suspects a thing.';
  $('overDares').innerHTML = daresHtml(s.level, (d, i) => (busted ? -1 : dareState(d, s.dares[i], true, s.won)), (d, i) => (paid[i] ? `+$${paid[i]}` : dared(s.level, d.key) ? 'Paid' : ''));
  // After a good shift the way leads through the night shop, but nobody has to go in.
  mainAction = !s.won ? () => next(true) : !last ? () => next(false, true) : online ? () => next(false) : toLevels;
  otherAction = s.won ? () => next(false) : () => next(true, true);
  $('next').textContent = !s.won ? 'Try again' : last ? (online ? 'Play again' : 'Back to the levels') : 'To the night shop';
  $('overShop').hidden = s.won && last;
  $('overShop').firstElementChild.textContent = s.won ? 'Skip the shop' : 'Night shop';
  $('overShop').lastElementChild.textContent = s.won ? `Level ${s.level + 1}` : money();
  $('retry').hidden = !s.won;
  $('levels').hidden = online || (s.won && last);
  clearInput();
}

/** What the banner says while a surprise is announced, while it goes on, and what to make of it. */
const EVENTS = {
  blackout: ['Lights flickering', 'Blackout!', 'Nobody sees far'], happy: ['Happy hour soon', 'Happy hour!', 'Dishes pay x1.5'], disco: ['Jukebox warming up', 'Disco fever!', 'Nobody is looking'],
  tide: ['The sea is rising', 'High tide!', 'Pick up your food'], cupid: ['Cupid takes aim', 'In love!', 'Serve them for double pay'], zero: ['Gravity is failing', 'Zero gravity!', 'Bodies weigh nothing'],
  howler: ['Somebody feels odd', '', ''],
  thunder: ['Dark clouds', 'Thunderstorm!', 'Claps make them cover their eyes'], feast: ['The king raises his cup', 'Royal feast!', 'Rainbow Salad pays x1.5'], ghost: ['It is getting cold', 'The castle ghost!', 'BOO makes them freeze'],
  fireworks: ['Rockets are ready', 'Fireworks!', 'Everybody looks up'],
  parade: ['Somebody is honking', 'Clown parade!', 'All eyes on the street'],
  trance: ['A soft voice speaks', 'Hypnosis!', 'Somebody walks to a ride'],
};
function banner(s) {
  const tw = s.state === 'active' && s.twist, [warn, name, text] = EVENTS[tw?.id] || [], on = !!tw && tw.soon <= 0;
  $('event').hidden = !tw;
  if (!tw) return;
  put('eventName', on ? name : warn);
  put('eventText', on ? text : 'Get ready...');
  if (cache.banner !== name + on) { cache.banner = name + on; $('event').className = tw.id; pulse($('event'), on ? 'on' : 'soon'); }
  $('eventLeft').style.width = `${(on ? tw.left / (tw.max || 1) : 1 - tw.soon / 4) * 100}%`;
}

function hud(s) {
  const cfg = levelConfig(s.level), prep = s.state === 'prep', sec = Math.ceil(prep ? s.prep : s.time), { goals } = s, ready = s.state === 'ready';
  if (ready || prep) openedAt = null;
  else openedAt ??= s.time;
  const since = openedAt === null ? 0 : openedAt - s.time;
  // Online the picture is a moment behind the news, so cards and prices wait until the view has arrived there too.
  const falling = !!view.falling, shop = s.state === 'shop', card = ready && !falling && view.stage === `level ${s.level}`;
  if (card === $('card').hidden) { if (card) openCard(s); else $('card').hidden = true; }
  if (card) cardGoals(s);
  if (falling === $('fall').hidden) {
    $('fall').hidden = !falling;
    $('touch').hidden = !touch || falling;
    put('fallSmall', shop ? 'After work' : `Level ${s.level}`);
    put('fallName', shop ? 'The Night Shop' : cfg.name);
  }
  $('hud').hidden = ready || falling || s.state === 'left';
  $('market').hidden = !shop || falling || view.stage !== 'shop';
  document.body.classList.toggle('shopping', shop);
  if (shop || s.state === 'left') {
    $('over').hidden = true;
    hint = null;
    lastCash = 0;
    audioMood(0, false);
    if (shop) market(s);
    return;
  }
  pockets(s);
  if (cache.extras !== s.extras.join()) {
    cache.extras = s.extras.join();
    $('extras').innerHTML = s.extras.map((id) => view.pictures.img(`ware:${id}`, `${GEAR[id].name}: ${GEAR[id].text}`)).join('');
  }
  put('night', prep ? 'Opens in' : `Level ${s.level}`);
  put('clock', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
  $('clock').classList.toggle('late', !prep && sec <= 20);
  banner(s);
  daresNow(s);
  if (cache.streak !== s.streak) {
    $('streak').hidden = s.streak < 2;
    $('streak').textContent = `x${s.streak}`;
    $('streak').classList.toggle('hot', s.streak >= 3);
    if (s.streak > (cache.streak || 0)) pulse($('streak'), 'up');
    cache.streak = s.streak;
  }
  const alarm = s.state !== 'active' ? '' : s.beep > 0 ? `Burn the police radio! ${Math.ceil(s.beep)}` : s.siren > 0 ? `Police arrive in ${Math.ceil(s.siren)}` : s.cop?.call > 0 && !s.cop.stun ? 'They are calling it in!' : s.inspect?.who?.sees ? 'Food on the floor! Pick it up!' : s.inspect && !s.inspect.who ? `Health inspector in ${Math.ceil(s.inspect.soon)}` : '';
  put('alarm', alarm);
  $('alarm').hidden = !alarm;
  put('cash', `${s.cash}`);
  if (s.cash > lastCash) pulse($('cash'), 'up');
  lastCash = s.cash;
  $('goalFill').style.width = `${Math.min(100, (s.score / goals[2]) * 100)}%`;
  $('goal').classList.toggle('drain', !!s.inspect?.who?.sees);
  [...$('goal').querySelectorAll('span')].forEach((el, i) => {
    el.style.left = `${(goals[i] / goals[2]) * 100}%`;
    el.classList.toggle('got', s.score >= goals[i]);
  });
  const goal = goals.find((v) => s.score < v);
  put('goalText', goal ? `$${goal - s.score} to the next star` : 'All three stars!');
  put('coop', game.status(view.tiny || innerWidth <= 1120));
  put('ev', !s.ev ? 'All clean' : innerWidth > 480 ? `${s.ev} evidence left` : s.ev > 1 ? `${s.ev} clues` : '1 clue');
  $('ev').className = s.ev ? 'dirty' : '';
  $('fill').style.width = `${s.susp}%`;
  $('fill').style.background = s.susp >= 65 ? '#ff4a3d' : s.susp >= 30 ? '#ffb31f' : '#3dc25e';
  $('floor').style.width = `${s.floor}%`;
  $('police').className = s.susp >= 65 || s.siren > 0 || s.beep > 0 || s.cop ? 'hot' : s.susp >= 30 ? 'warm' : '';
  audioMood(s.state === 'active' ? s.susp : 0, s.stations.some((q, i) => q.item && view.map.stations[i]?.kind === 'grill'), s.state === 'active' ? running(s.twist) : '');
  if (hint && s.time < hintUntil) hint = null;
  if (!s.lesson && !hint && s.state === 'active' && since > 3) {
    hint = HINTS.find((h) => !seen.has(h) && h[1](s)) || null;
    if (hint) { seen.add(hint); hintUntil = s.time - 7; }
  }
  const tip = s.state !== 'active' && !prep ? '' : s.lesson || (prep ? 'Prep time' : hint ? hint[0] : '');
  if (cache.tut !== tip) {
    cache.tut = tip;
    $('tut').hidden = !tip;
    $('tutStep').textContent = !s.lesson ? tip : s.steps > 1 ? `Lesson ${s.step} of ${s.steps}` : 'Try it';
    $('tutText').innerHTML = s.lesson ? keyed(LESSONS[s.lesson]) : prep ? 'Chop vegetables and build plates now. Open the sign at the door when you are ready, spare seconds are added to the shift.' : hint ? keyed(hint[2]) : '';
    $('skip').hidden = !s.lesson;
  }
  $('keys').classList.toggle('off', !keysOn && !s.lesson && since > 12);
  orders(s);

  const over = s.state === 'win' || s.state === 'busted';
  if (over && $('over').hidden) results(s);
  if (over) $('pause').hidden = true;
  $('over').hidden = !over;
}

// ------------------------------------------------------------------ boot
/** An unattended shift that plays behind the menus, in the furthest world the player has reached. */
let demo = null, demoAcc = 0;
const demoLevel = () => [4, 8, 10, 12, 14][levelConfig(furthest()).world];
function attract(dt) {
  if (!demo || demo.state !== 'active' || demo.level !== demoLevel()) {
    demo = new Sim({ lessons: false, level: demoLevel() });
    demo.addPlayer('demo');
    demo.begin();
    demo.openShop();
    for (let i = 0; i < 60 * 5; i++) demo.step();
  }
  demoAcc = Math.min(demoAcc + dt, 0.1);
  while (demoAcc >= DT) { demoAcc -= DT; demo.step(); }
  demo.suspicion = 0;
  demo.takeEvents();
  return demo.snapshot();
}

async function boot() {
  busy(true);
  try {
    const q = Number(params.get('q') ?? NaN);
    view = new View($('view'), $('labels'), [0, 1, 2].includes(q) ? q : touch ? 1 : 2);
    view.lockQuality = [0, 1, 2].includes(q);
    view.sound = sfx;
    view.tag = priceTag;
    await view.load((f) => say(`Loading ${Math.round(f * 100)}%`), demoLevel());
  } catch (err) {
    console.error(err);
    say('Could not start the 3D view. This game needs WebGL 2.');
    return;
  }
  busy(false);
  say('');
  const code = (params.get('room') || '').slice(0, 4).toUpperCase();
  onlineAvailable().then(({ rooms, lan: address }) => {
    $('create').hidden = $('joinForm').hidden = !rooms;
    lan = address || '';
    if (!code) return;
    $('code').value = code;
    if (!rooms) return say('Online rooms are not available right now.');
    $('invited').hidden = false;
    $('invited').firstElementChild.textContent = `Join room ${code}`;
    $('invited').onclick = () => { retries = 0; joinRoom(code); };
    $('solo').classList.remove('go');
  });
  phoneTip($('tip'), touch);

  let last = performance.now();
  view.renderer.setAnimationLoop((now) => {
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.25);
    last = now;
    // Hit-stop: hold a local game for a few frames on a bonk. Online the server keeps time.
    pollPads(playing, onPad);
    const alone = touch && !padsHere().length && !JOIN[recentDevice()]; // several chefs on one phone need gamepads
    if ($('local').hidden !== alone) $('local').hidden = alone;
    const held = game instanceof LocalGame && (view.freeze > 0 || swiping() || !$('pause').hidden);
    const f = game && $('menu').hidden ? game.frame(held ? 0 : dt) : null;
    if (!f) { const s = attract(dt); return view.render(s, s, 1, dt, null, true); }
    view.render(f.a, f.b, f.t, dt, f.own);
    hud(game.last);
  });
  if (params.has('debug')) window.bh = { get game() { return game; }, view, startTwist, get pictures() { return view.pictures; } };
}
boot();
