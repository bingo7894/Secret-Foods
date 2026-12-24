import { Sim, DT, S, DISH_NAMES, K, isDish, isPrepped, isRaw } from '../shared/sim.js';
import { LEVELS, WORLDS, levelConfig } from '../shared/levels.js';
import { View } from './view.js';
import { LocalGame, OnlineGame, onlineAvailable } from './game.js';
import { initInput, setTwoSeats, clearInput } from './input.js';
import { initAudio, sfx, toggleMusic, audioMood } from './audio.js';
import { bestOf, furthest, isOpen, learn, learned, record, starsOf } from './progress.js';
import { NEWS, Pictures } from './cards.js';
import { wordmark } from './neon.js';
import { dishIcon } from './icons.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', touch);

let game = null;
let view, pictures;
let overAt = 0, cardAt = 0;
let keysOn = false;

const k = (t) => `<kbd>${t}</kbd>`;
const useKey = touch ? '<b>Use</b>' : k('E'), bonkKey = touch ? '<b>Bonk</b>' : k('Space'), tossKey = touch ? '<b>Toss</b>' : k('Q');
const LESSONS = {
  cook: `Cook one meal. Press ${useKey} at the arrow: take meat, chop it, grill it, serve it.`,
  bonk: `Your guest needs the restroom. Follow them in and press ${bonkKey} when nobody else can see.`,
  grind: `Drag the body with ${useKey} and feed it to the processor. Out comes fresh meat.`,
  clean: `Mop the goo with ${bonkKey} twice, then burn the hat in the incinerator with ${useKey}.`,
  hide: `Bonk your guest, then drag the body into the restroom stall with ${useKey}. Somebody is coming!`,
  fetch: `Nobody noticed. Take the body out with ${useKey} and feed it to the processor before it wakes up.`,
  soda: `Take a can from the soda machine and serve it to your guest with ${useKey}. They will need the restroom at once.`,
  alley: `Your guest went out for a smoke. Bonk them there and hide the body in the dumpster.`,
  radio: `Turn on the radio with ${useKey}. The boar at the table will head outside.`,
  chute: `Bonk your guest and drop the body into the chute with ${useKey}. It lands beside the processor.`,
  sign: `Press ${useKey} at the wet floor sign while your guest is on the way to the restroom. They turn back.`,
  spit: `A spitter! Spit slows you down. Wipe it up with ${bonkKey}.`,
  belt: `Bonk your guest, drag the body onto the belt and let go with ${useKey}. It rides to the kitchen.`,
};
/** Shown once each, the first time the situation comes up. */
const HINTS = [
  ['Witness!', (s) => s.customers.some((c) => c.st === S.PANIC), `Stop them before the door. Throw anything with ${tossKey}, then bonk them.`],
  ['Rattle rattle', (s) => s.hides.some((h) => h && h.left < 6), `A body is waking up. Press ${bonkKey} beside it for 15 more seconds. It works once.`],
  ['Out of meat', (s) => !hasFood(s) && !s.bodies.length && !s.hides.some(Boolean), 'Follow a guest who leaves the table alone. The processor turns them into dinner.'],
  ['Missing date', (s) => s.customers.some((c) => c.st === S.SEARCHING), 'Somebody is looking for their date. Get bodies and goo out of their way.'],
];
const food = (q) => isRaw(q) || isPrepped(q) || isDish(q) || q === K.BURNT;
const hasFood = (s) => s.stations.some((q) => (q.item && food(q.item[1])) || q.proc >= 0) || s.items.some((q) => food(q.k)) || s.players.some((p) => p.held && food(p.held[1]));
const seen = new Set();
let hint = null, hintUntil = 0;
for (const el of document.querySelectorAll('.mark')) el.innerHTML = wordmark(['#ff5a48', '#ffc933', '#1fc7b8']);

const say = (text) => { $('msg').textContent = text; };
const playing = () => !!game && $('menu').hidden && $('pick').hidden && $('over').hidden && $('card').hidden;
function onEvent(e) {
  if (e.t === 's') sfx(e.n);
  else if (e.t === 'l') { learn(e.id); pulse($('tut'), 'done'); }
  else view.event(e);
}

// ------------------------------------------------------------------ choosing a level
const stars = (n) => `<span class="stars">${[0, 1, 2].map((i) => `<i${i < n ? ' class="got"' : ''}></i>`).join('')}</span>`;
let onPick = null;
/** Show the level board; `then(level)` runs with the chosen one. */
function pickLevel(then) {
  onPick = then;
  $('menu').hidden = true;
  $('pick').hidden = false;
  const last = furthest();
  $('worlds').replaceChildren(...WORLDS.map((name, w) => {
    const box = document.createElement('section');
    box.className = `world w${w}`;
    box.innerHTML = `<h3>${name}</h3><div></div>`;
    LEVELS.forEach((l, i) => {
      if (l.world !== w) return;
      const n = i + 1, open = isOpen(n), b = document.createElement('button');
      b.className = `tile${n === last && !starsOf(n) ? ' new' : ''}`;
      b.disabled = !open;
      b.innerHTML = `<b>${open ? n : '<svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="4.500" y="11" width="15" height="10" rx="3"/></svg>'}</b><em>${l.name}</em>${stars(starsOf(n))}`;
      b.setAttribute('aria-label', `Level ${n}, ${l.name}. ${open ? `${starsOf(n)} of 3 stars` : 'Locked'}`);
      if (bestOf(n)) b.title = `Best: $${bestOf(n)}`;
      b.onclick = () => { $('pick').hidden = true; onPick(n); };
      box.lastElementChild.append(b);
      if (n === last) requestAnimationFrame(() => b.focus({ focusVisible: false }));
    });
    return box;
  }));
}
const lessonsFor = () => ($('replay').checked ? [] : learned());

/** The opening card: what is new tonight and how much each star costs. The shift waits until it is closed. */
function openCard(s) {
  const cfg = levelConfig(s.level);
  cardAt = performance.now();
  $('cardWorld').textContent = WORLDS[cfg.world];
  $('cardTitle').textContent = `Level ${s.level}: ${cfg.name}`;
  $('cardNews').replaceChildren(...cfg.news.map((id) => {
    const el = document.createElement('figure'), [title, text] = NEWS[id];
    el.innerHTML = `<img alt="" width="112" height="112"><figcaption><b></b><span></span></figcaption>`;
    el.querySelector('img').src = pictures.get(id);
    el.querySelector('b').textContent = title;
    el.querySelector('span').textContent = text;
    return el;
  }));
  $('cardGoals').innerHTML = cfg.stars.map((v, i) => `<span>${stars(i + 1)}<b>$${v}</b></span>`).join('');
  $('card').hidden = false;
  clearInput();
  $('open').focus({ focusVisible: false });
}
const begin = () => { if (performance.now() - cardAt > 350) game?.begin(); };

// ------------------------------------------------------------------ screens
function enterGame(twoSeats) {
  setTwoSeats(twoSeats);
  $('menu').hidden = $('pick').hidden = true;
  $('touch').hidden = !touch;
  document.activeElement?.blur();
  const row = (list) => `<div>${list.map(([key, what]) => `<span>${k(key)} ${what}</span>`).join('')}</div>`;
  $('keys').innerHTML = twoSeats
    ? row([['WASD', 'Player 1'], ['E', 'use'], ['Space', 'bonk or mop'], ['Q', 'toss']]) + row([['Arrows', 'Player 2'], ['Enter', 'use'], ['Right Shift', 'bonk or mop'], ['/', 'toss']])
    : row([['WASD', 'move'], ['E', 'use'], ['Space', 'bonk or mop'], ['Q', 'toss'], ['M', 'music'], ['H', 'show keys']]);
  view.keyNames = touch ? [['Use', 'Bonk', 'Toss'], ['Use', 'Bonk', 'Toss']] : [['E', 'Space', 'Q'], twoSeats ? ['Enter', 'Right Shift', '/'] : ['E', 'Space', 'Q']];
  keysOn = false;
  hint = null;
  lastCash = 0;
}

function toMenu(msg = '') {
  game?.stop();
  game = null;
  view.clear();
  audioMood(0, false);
  for (const el of tickets.values()) el.remove();
  tickets.clear();
  clearInput();
  $('menu').hidden = $('main').hidden = false;
  for (const id of ['pick', 'card', 'lobby', 'hud', 'over', 'touch']) $(id).hidden = true;
  busy(false);
  say(msg);
}

function busy(v) { for (const b of $('main').querySelectorAll('button')) b.disabled = v; }

function startLocal(seats, level) {
  initAudio();
  say('');
  view.clear();
  game = new LocalGame({ seats, level, learned: lessonsFor(), onEvent });
  enterGame(seats === 2);
}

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
      $('who').textContent = g.slots.length === 2 ? 'Both chefs are here!' : 'Waiting for your partner. You can also start now, they can join mid-shift.';
    },
    onStart() { view.clear(); enterGame(false); },
    onError(m) { toMenu(m); },
    onClose() {
      if (g.code) $('code').value = g.code;
      toMenu(g.code ? 'Connection lost. Press Join to try again.' : 'Could not reach the game server.');
    },
  });
  game = g;
  g.connect(hello);
}

$('solo').onclick = () => pickLevel((n) => startLocal(1, n));
$('local').onclick = () => pickLevel((n) => startLocal(2, n));
$('local').hidden = touch;
$('create').onclick = () => pickLevel((n) => goOnline({ t: 'create', level: n, learned: lessonsFor() }));
$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 4) return say('Enter the 4-character room code.');
  goOnline({ t: 'join', code });
};
$('start').onclick = () => game.start();
$('back').onclick = $('leave').onclick = $('pickBack').onclick = () => toMenu();
$('copy').onclick = async () => {
  const link = `${location.origin}${location.pathname}?room=${game.code}`;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  try {
    await navigator.clipboard.writeText(link);
    say(local ? 'Copied, but a localhost link only opens on this computer.' : 'Link copied!');
  } catch { say(link); }
};
$('music').onclick = () => { $('music').classList.toggle('off', toggleMusic()); $('music').blur(); };
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
  $('full').blur();
};
$('open').onclick = begin;
$('skip').onclick = () => { game?.skip(); $('skip').blur(); };
const next = (retry) => { if (performance.now() - overAt > 600) game?.next(retry); };
const toLevels = () => {
  const seats = game?.seats;
  toMenu();
  if (seats) pickLevel((n) => startLocal(seats, n));
};
let mainAction = () => next(false);
$('next').onclick = () => mainAction();
$('retry').onclick = () => next(true);
$('levels').onclick = toLevels;

initInput(playing, (e) => {
  if (e.code === 'KeyM') $('music').onclick();
  if (e.code === 'KeyH') keysOn = !keysOn;
  const enter = e.code === 'Enter' || e.code === 'NumpadEnter', button = e.target.tagName === 'BUTTON';
  if (!$('card').hidden && (enter || e.code === 'KeyE' || e.code === 'Space')) { e.preventDefault(); begin(); }
  if (!$('over').hidden && enter && !button) mainAction();
  if (!$('pick').hidden) {
    if (e.code === 'Escape') toMenu();
    const tiles = [...$('worlds').querySelectorAll('.tile:not(:disabled)')], i = tiles.indexOf(document.activeElement);
    const go = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[e.code];
    if (go && tiles.length) { e.preventDefault(); tiles[Math.min(Math.max(i + go, 0), tiles.length - 1)].focus(); }
  }
});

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
const TIP = {
  busted: 'Mop goo, burn evidence and hide bodies before anyone walks by.',
  broke: 'Serve faster for a bigger tip, and never let an order run out.',
};
let lastCash = 0;

/** Order tickets are kept between frames so each one drops in only once. */
const tickets = new Map();
function orders(s) {
  const { patience } = levelConfig(s.level), open = s.customers.filter((c) => !c.served && c.table >= 0 && c.st !== S.LEAVING && c.st !== S.PANIC);
  for (const [id, el] of tickets) if (!open.some((c) => c.id === id)) { el.remove(); tickets.delete(id); }
  for (const c of open) {
    let el = tickets.get(c.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'order panel';
      el.innerHTML = `<div class="time"><i></i></div>${dishIcon(c.dish)}<p>${DISH_NAMES[c.dish]}</p><b title="Table">${c.table + 1}</b>`;
      $('orders').append(el);
      tickets.set(c.id, el);
    }
    if (el.left === c.left) continue;
    el.left = c.left;
    el.querySelector('i').style.width = `${Math.max(0, (c.left / patience) * 100)}%`;
    el.classList.toggle('mid', c.left < patience * 0.5);
    el.classList.toggle('low', c.left < patience * 0.25);
  }
}

function results(s) {
  const busted = s.state === 'busted', cfg = levelConfig(s.level), goal = cfg.stars.find((v) => s.cash < v), last = s.level === LEVELS.length, online = game instanceof OnlineGame;
  const news = s.won && !last && !isOpen(s.level + 1), best = record(s.level, s.stars, s.cash);
  overAt = performance.now();
  hint = null;
  document.querySelector('.bill').classList.toggle('bust', !s.won);
  $('overTitle').textContent = busted ? 'Busted by the Space Police!' : !s.won ? 'Not enough cash' : last ? 'The whole galaxy is fed!' : `Level ${s.level} complete!`;
  $('overStars').replaceChildren(...[0, 1, 2].map((i) => {
    const el = document.createElement('i');
    if (i < s.stars) { el.className = 'got'; el.style.animationDelay = `${0.25 + i * 0.28}s`; }
    return el;
  }));
  $('overStats').replaceChildren(stat('Meals served', s.served), stat('Aliens bonked', s.bonks), stat('Evidence burned', s.burned), stat(best ? 'Total, new best!' : 'Total', `$${s.cash}`));
  $('overNote').textContent = busted ? TIP.busted : !s.won ? `You needed $${cfg.stars[0]}. ${TIP.broke}` : news ? `Level ${s.level + 1} is open: ${levelConfig(s.level + 1).name}.` : goal ? `$${goal - s.cash} more earns the next star.` : 'A perfect shift. Nobody suspects a thing.';
  mainAction = !s.won ? () => next(true) : last && !online ? toLevels : () => next(false);
  $('next').textContent = !s.won ? 'Try again' : last ? (online ? 'Play again' : 'Back to the levels') : 'Next level';
  $('retry').hidden = !s.won;
  $('levels').hidden = online || (s.won && last);
  clearInput();
}

function hud(s) {
  const cfg = levelConfig(s.level), sec = Math.ceil(s.time), goals = cfg.stars, ready = s.state === 'ready';
  if (ready === $('card').hidden) { if (ready) openCard(s); else $('card').hidden = true; }
  $('hud').hidden = ready;
  put('night', `Level ${s.level}`);
  put('clock', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
  $('clock').classList.toggle('late', sec <= 20);
  put('cash', `${s.cash}`);
  if (s.cash > lastCash) pulse($('cash'), 'up');
  lastCash = s.cash;
  $('goalFill').style.width = `${Math.min(100, (s.cash / goals[2]) * 100)}%`;
  [...$('goal').querySelectorAll('span')].forEach((el, i) => {
    el.style.left = `${(goals[i] / goals[2]) * 100}%`;
    el.classList.toggle('got', s.cash >= goals[i]);
  });
  const goal = goals.find((v) => s.cash < v);
  put('goalText', goal ? `$${goal - s.cash} to the next star` : 'All three stars!');
  put('coop', game.status());
  put('ev', s.ev ? `${s.ev} evidence left` : 'All clean');
  $('ev').className = s.ev ? 'dirty' : '';
  $('fill').style.width = `${s.susp}%`;
  $('fill').style.background = s.susp >= 65 ? '#ff4a3d' : s.susp >= 30 ? '#ffb31f' : '#3dc25e';
  $('floor').style.width = `${s.floor}%`;
  $('police').className = s.susp >= 65 ? 'hot' : s.susp >= 30 ? 'warm' : '';
  audioMood(s.state === 'active' ? s.susp : 0, s.stations.some((q, i) => q.item && view.map.stations[i]?.kind === 'grill'));
  if (hint && s.time < hintUntil) hint = null;
  if (!s.lesson && !hint && s.state === 'active' && cfg.time - s.time > 3) {
    hint = HINTS.find((h) => !seen.has(h) && h[1](s)) || null;
    if (hint) { seen.add(hint); hintUntil = s.time - 7; }
  }
  const tip = s.state !== 'active' ? '' : s.lesson || (hint ? hint[0] : '');
  if (cache.tut !== tip) {
    cache.tut = tip;
    $('tut').hidden = !tip;
    $('tutStep').textContent = !s.lesson ? tip : s.steps > 1 ? `Lesson ${s.step} of ${s.steps}` : 'Try it';
    $('tutText').innerHTML = s.lesson ? LESSONS[s.lesson] : hint ? hint[2] : '';
    $('skip').hidden = !s.lesson;
  }
  $('keys').classList.toggle('off', !keysOn && !s.lesson && cfg.time - s.time > 15);
  orders(s);

  const over = s.state === 'win' || s.state === 'busted';
  if (over && $('over').hidden) results(s);
  $('over').hidden = !over;
}

// ------------------------------------------------------------------ boot
/** An unattended shift that plays behind the menus, in the furthest world the player has reached. */
let demo = null, demoAcc = 0;
const demoLevel = () => [5, 8, 10][levelConfig(furthest()).world];
function attract(dt) {
  if (!demo || demo.state !== 'active' || demo.level !== demoLevel()) {
    demo = new Sim({ lessons: false, level: demoLevel() });
    demo.addPlayer('demo');
    demo.begin();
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
    await view.load((f) => say(`Loading ${Math.round(f * 100)}%`), demoLevel());
    pictures = new Pictures(view);
  } catch (err) {
    console.error(err);
    say('Could not start the 3D view. This game needs WebGL 2.');
    return;
  }
  busy(false);
  say('');
  const code = (params.get('room') || '').slice(0, 4).toUpperCase();
  onlineAvailable().then((ok) => {
    $('create').hidden = $('joinForm').hidden = !ok;
    if (code) { $('code').value = code; say(ok ? `Press Join to enter room ${code}.` : 'Online rooms are not available right now.'); }
  });

  let last = performance.now();
  view.renderer.setAnimationLoop((now) => {
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.25);
    last = now;
    // Hit-stop: hold a local game for a few frames on a bonk. Online the server keeps time.
    const held = view.freeze > 0 && game instanceof LocalGame;
    const f = game && $('menu').hidden ? game.frame(held ? 0 : dt) : null;
    if (!f) { const s = attract(dt); return view.render(s, s, 1, dt, null, true); }
    view.render(f.a, f.b, f.t, dt, f.own);
    hud(game.last);
  });
  if (params.has('debug')) window.bh = { get game() { return game; }, view, pictures };
}
boot();
