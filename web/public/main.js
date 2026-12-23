import { Sim, DT, S, DISH_NAMES, SHIFT_DURATION, nightConfig } from '/shared/sim.js';
import { View } from './view.js';
import { LocalGame, OnlineGame } from './game.js';
import { initInput, setTwoSeats, clearInput } from './input.js';
import { initAudio, sfx, toggleMusic, audioMood } from './audio.js';
import { wordmark } from './neon.js';
import { dishIcon } from './icons.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', touch);

let game = null;
let view;
let overAt = 0;
let keysOn = false;

const k = (t) => `<kbd>${t}</kbd>`;
const useKey = touch ? '<b>Use</b>' : k('E'), bonkKey = touch ? '<b>Bonk</b>' : k('Space');
const LESSONS = [
  '',
  `Cook and serve one meal. Press ${useKey} at the arrow: take meat, chop it, grill it, serve it.`,
  `Follow your guest to the restroom and press ${bonkKey} when nobody else can see.`,
  `Drag the body with ${useKey} and hide it in the restroom stall.`,
  `Mop the goo with ${bonkKey} twice, then burn the evidence in the incinerator with ${useKey}.`,
  `Take the body back out and feed it to the meat processor with ${useKey}.`,
];
for (const el of document.querySelectorAll('.mark')) el.innerHTML = wordmark(['#c22d22', '#17382c', '#17382c']);

const say = (text) => { $('msg').textContent = text; };
const playing = () => !!game && $('menu').hidden && $('over').hidden;
function onEvent(e) {
  if (e.t === 's') sfx(e.n);
  else view.event(e);
}

// ------------------------------------------------------------------ screens
function enterGame(twoSeats) {
  setTwoSeats(twoSeats);
  $('menu').hidden = true;
  $('hud').hidden = false;
  $('touch').hidden = !touch;
  document.activeElement?.blur();
  const row = (list) => `<div>${list.map(([key, what]) => `<span>${k(key)} ${what}</span>`).join('')}</div>`;
  $('keys').innerHTML = twoSeats
    ? row([['WASD', 'Player 1'], ['E', 'use'], ['Space', 'bonk or mop'], ['Q', 'toss']]) + row([['Arrows', 'Player 2'], ['Enter', 'use'], ['Right Shift', 'bonk or mop'], ['/', 'toss']])
    : row([['WASD', 'move'], ['E', 'use'], ['Space', 'bonk or mop'], ['Q', 'toss'], ['M', 'music'], ['H', 'show keys']]);
  view.keyNames = touch ? [['Use', 'Bonk'], ['Use', 'Bonk']] : [['E', 'Space'], twoSeats ? ['Enter', 'Right Shift'] : ['E', 'Space']];
  keysOn = false;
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
  $('lobby').hidden = $('hud').hidden = $('over').hidden = $('touch').hidden = true;
  busy(false);
  say(msg);
}

function busy(v) { for (const b of $('main').querySelectorAll('button')) b.disabled = v; }

function startLocal(seats) {
  initAudio();
  say('');
  view.clear();
  game = new LocalGame({ seats, tutorial: !$('skip').checked, onEvent });
  enterGame(seats === 2);
}

function goOnline(hello) {
  initAudio();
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

$('solo').onclick = () => startLocal(1);
$('local').onclick = () => startLocal(2);
$('local').hidden = touch;
$('create').onclick = () => goOnline({ t: 'create', tutorial: !$('skip').checked });
$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 4) return say('Enter the 4-character room code.');
  goOnline({ t: 'join', code });
};
$('start').onclick = () => game.start();
$('back').onclick = $('leave').onclick = () => toMenu();
$('copy').onclick = async () => {
  const link = `${location.origin}${location.pathname}?room=${game.code}`;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  try {
    await navigator.clipboard.writeText(link);
    say(local ? 'Copied, but a localhost link only opens on this computer.' : 'Link copied!');
  } catch { say(link); }
};
const next = () => { if (performance.now() - overAt > 600) game?.next(); };
$('next').onclick = next;

initInput(playing, (e) => {
  if (e.code === 'KeyM') toggleMusic();
  if (e.code === 'KeyH') keysOn = !keysOn;
  if (!$('over').hidden && (e.code === 'Enter' || e.code === 'NumpadEnter') && e.target !== $('next')) next();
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
  const patience = nightConfig(s.night).patience, open = s.customers.filter((c) => !c.served && c.st !== S.LEAVING && c.st !== S.PANIC);
  for (const [id, el] of tickets) if (!open.some((c) => c.id === id)) { el.remove(); tickets.delete(id); }
  for (const c of open) {
    let el = tickets.get(c.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'order';
      el.innerHTML = `<div class="row"><span>Table</span><b>${c.table + 1}</b></div>${dishIcon(c.dish)}<p>${DISH_NAMES[c.dish]}</p><div class="time"><i></i></div>`;
      $('orders').append(el);
      tickets.set(c.id, el);
    }
    if (el.left === c.left) continue;
    el.left = c.left;
    el.querySelector('i').style.width = `${Math.max(0, (c.left / patience) * 100)}%`;
    el.classList.toggle('low', c.left < patience * 0.25);
  }
}

function hud(s) {
  const sec = Math.ceil(s.time), stars = nightConfig(s.night).stars;
  put('night', `Night ${s.night}`);
  put('clock', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
  $('clock').classList.toggle('late', sec <= 20);
  put('cash', `$${s.cash}`);
  if (s.cash > lastCash) pulse($('cash'), 'up');
  lastCash = s.cash;
  $('goalFill').style.width = `${Math.min(100, (s.cash / stars[2]) * 100)}%`;
  [...$('goal').querySelectorAll('span')].forEach((el, i) => {
    el.style.left = `${(stars[i] / stars[2]) * 100}%`;
    el.classList.toggle('got', s.cash >= stars[i]);
  });
  const next = stars.find((v) => s.cash < v);
  put('goalText', next ? `$${next - s.cash} to the next star` : 'All three stars!');
  put('coop', game.status());
  put('ev', s.ev ? `${s.ev} evidence left out` : 'All clean');
  $('ev').style.color = s.ev ? '#ff8d80' : '#8ee6a4';
  $('fill').style.width = `${s.susp}%`;
  $('fill').style.background = s.susp >= 65 ? '#ff4236' : s.susp >= 30 ? '#f0a72c' : '#3fae5a';
  $('floor').style.width = `${s.floor}%`;
  $('police').className = s.susp >= 65 ? 'hot' : s.susp >= 30 ? 'warm' : '';
  audioMood(s.state === 'active' ? s.susp : 0, s.stations.some((q, i) => (i === 3 || i === 4) && q.item));
  if (cache.tut !== s.tut) {
    cache.tut = s.tut;
    $('tut').hidden = !s.tut;
    $('tutStep').textContent = `Lesson ${s.tut} of 5`;
    $('tutText').innerHTML = LESSONS[s.tut];
  }
  $('keys').classList.toggle('off', !keysOn && s.time < SHIFT_DURATION - 22);
  orders(s);

  const over = s.state !== 'active';
  if (over && $('over').hidden) {
    overAt = performance.now();
    const busted = s.state === 'busted';
    $('overTitle').textContent = busted ? 'Busted by the Space Police' : s.won ? `Night ${s.night} complete` : 'Not enough cash';
    $('overStars').replaceChildren(...[0, 1, 2].map((i) => {
      const el = document.createElement('i');
      if (i < s.stars) { el.className = 'got'; el.style.animationDelay = `${0.25 + i * 0.28}s`; }
      return el;
    }));
    $('overStats').replaceChildren(stat('Meals served', s.served), stat('Aliens bonked', s.bonks), stat('Evidence burned', s.burned), stat('Total', `$${s.cash}`));
    $('overNote').textContent = busted ? TIP.busted : !s.won ? `You needed $${stars[0]}. ${TIP.broke}` : next ? `$${next} earns the next star.` : 'A perfect shift. Nobody suspects a thing.';
    $('next').textContent = !s.won ? 'Retry night' : s.night < 5 ? 'Start next night' : 'Play night 5 again';
    clearInput();
  }
  $('over').hidden = !over;
}

// ------------------------------------------------------------------ boot
/** An unattended shift that plays behind the menus. */
let demo = null, demoAcc = 0;
function attract(dt) {
  if (!demo || demo.state !== 'active') {
    demo = new Sim({ tutorial: false });
    demo.addPlayer('demo');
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
    await view.load((f) => say(`Loading ${Math.round(f * 100)}%`));
  } catch (err) {
    console.error(err);
    say('Could not start the 3D view. This game needs WebGL 2.');
    return;
  }
  busy(false);
  say('');
  const code = (params.get('room') || '').slice(0, 4).toUpperCase();
  if (code) { $('code').value = code; say(`Press Join to enter room ${code}.`); }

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
  if (params.has('debug')) window.bh = { get game() { return game; }, view };
}
boot();
