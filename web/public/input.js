// Keys, gamepads and the glass of a phone, for one to four chefs at one screen.
// Every chef has a seat, and every seat has one device:
//   'all'     whatever there is, for one chef alone at this screen (solo and online)
//   'keys'    the left side of the keyboard       'arrows'  the right side
//   'touch'   stick and buttons on the glass      0, 1, ... the gamepad with this index
import { ACT } from '../shared/sim.js';

/** Every list of names goes: use, knife, toss, item from the pocket, switch the item. */
const SIDES = {
  keys: { move: 'WASD', names: ['E', 'Space', 'Q', 'F', 'R'], l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', acts: { KeyE: ACT.INTERACT, Space: ACT.BONK, KeyQ: ACT.TOSS, KeyF: ACT.ITEM, KeyR: ACT.NEXT } },
  arrows: { move: 'Arrows', names: ['Enter', 'Right Shift', '/', '. >', ', <'], l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown', acts: { Enter: ACT.INTERACT, NumpadEnter: ACT.INTERACT, ShiftRight: ACT.BONK, Slash: ACT.TOSS, Period: ACT.ITEM, Comma: ACT.NEXT } },
};
const TOUCH = ['Use', 'Knife', 'Toss', 'Item', 'Switch'];
const sideOf = (code) => Object.keys(SIDES).find((s) => SIDES[s].acts[code] || [SIDES[s].l, SIDES[s].r, SIDES[s].u, SIDES[s].d].includes(code)) || '';

// Buttons of the standard layout
const [A, B, X, Y, LB, RB, , RT, SELECT, START] = Array(10).keys();
const KNIFE = [X, RT];
const HELD = { [ACT.BONK]: ACT.HOLD, [ACT.TOSS]: ACT.AIM }; // two buttons also count for as long as they are down

let seats = ['all'];
let last = []; // per seat: the device used last. It decides which buttons the prompts name.
let pending = [0]; // per seat: action bits waiting for the next tick
const down = new Set(); // key codes
const stick = { x: 0, z: 0, hold: 0 }; // hold: what is held down, as action bits
const pads = new Map(); // by gamepad index: { id, x, z, hold, was }
const missing = new Set(); // gamepads of a seat that went away
let recent = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; // device that did anything last, whoever holds it
let changed = () => {}, lost = () => {};

const coarse = recent;
const seatOf = (device) => { const i = seats.indexOf(device); return i < 0 ? seats.indexOf('all') : i; };
/** Alone at the keyboard both sides work, and the prompts stick to the left one. */
const shown = (seat, device) => (seats[seat] === 'all' && device === 'arrows' ? 'keys' : device);
function used(seat, device) {
  recent = device;
  if (seat < 0 || last[seat] === shown(seat, device)) return;
  last[seat] = shown(seat, device);
  changed();
}

/** Who sits here: one device for each chef. */
export function setSeats(list) {
  seats = [...list];
  last = seats.map((d, i) => (d === 'all' ? shown(i, recent) : d));
  missing.clear();
  clearInput();
}
export const recentDevice = () => recent;
export function clearInput() {
  down.clear();
  pending = seats.map(() => 0);
  Object.assign(stick, { x: 0, z: 0, hold: 0 });
  for (const p of pads.values()) Object.assign(p, { x: 0, z: 0, hold: 0 });
}

/** How a device is called, and its buttons. */
export function describe(device) {
  if (SIDES[device]) return { kind: 'keys', name: device === 'keys' ? 'WASD keys' : 'Arrow keys', ...SIDES[device] };
  if (device === 'touch') return { kind: 'touch', name: 'Touch screen', move: 'Stick', names: TOUCH };
  const id = pads.get(device)?.id || '', sony = /054c|dualsense|dualshock|playstation/i.test(id), nintendo = /057e|nintendo|pro controller|joy-con/i.test(id);
  return { kind: 'pad', name: 'Gamepad', move: 'Stick', names: sony ? ['Cross', 'Square', 'Circle', 'Triangle', 'R1'] : nintendo ? ['B', 'Y', 'A', 'X', 'R'] : ['A', 'X', 'B', 'Y', 'RB'] };
}
/** The same for a seat, by what it used last. */
export const namesOf = (seat) => describe(last[seat] ?? coarse);

/** A short shake, if the gamepad or the phone can. */
export function rumble(power, ms) {
  let phone = false;
  for (const d of last) {
    if (d === 'touch') phone = true;
    else if (typeof d === 'number') padAt(d)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: power, weakMagnitude: power * 0.6 })?.catch?.(() => {});
  }
  if (phone) navigator.vibrate?.(Math.round(ms * 0.5));
}

let found = [];
const padAt = (i) => found.find((g) => g.index === i);
/** Gamepads that are plugged in and awake. */
export const padsHere = () => found.map((g) => g.index);

const menu = { dir: '', at: 0, pad: -1 };
/** Look at the gamepads, once per frame. `onMenu` gets 'up', 'down', 'left', 'right', 'ok' and 'back' while no shift is on, 'start' or 'help' at any time, and who pressed. */
export function pollPads(playing, onMenu) {
  try { found = [...(navigator.getGamepads?.() || [])].filter((p) => p?.connected && (p.mapping === 'standard' || p.buttons.length >= 10)); } catch { found = []; /* not allowed on this page */ }
  for (const [i, p] of pads) if (!padAt(i)) { Object.assign(p, { x: 0, z: 0, hold: 0, was: new Set() }); if (seats.includes(i) && !missing.has(i)) { missing.add(i); lost(seats.indexOf(i)); } }
  for (const g of found) {
    const p = pads.get(g.index) || { x: 0, z: 0, hold: 0, was: new Set() };
    pads.set(g.index, p);
    p.id = g.id;
    missing.delete(g.index);
    const is = (i) => !!g.buttons[i]?.pressed;
    let [x, z] = [(is(15) ? 1 : 0) - (is(14) ? 1 : 0), (is(13) ? 1 : 0) - (is(12) ? 1 : 0)];
    if (!x && !z) { [x, z] = g.axes; if (Math.hypot(x, z) < 0.3) x = z = 0; }
    const now = new Set(g.buttons.flatMap((b, i) => (b.pressed ? [i] : []))), { was } = p, hit = (...l) => l.some((i) => now.has(i) && !was.has(i));
    p.was = now;
    let seat = seatOf(g.index);
    if (seat < 0 && now.size && missing.size) { // it takes over from one that went away
      const gone = [...missing][0];
      seat = seats.indexOf(gone);
      seats[seat] = g.index;
      missing.delete(gone);
    }
    if (x || z || now.size) used(seat, g.index);
    if (hit(START)) onMenu('start', g.index);
    else if (hit(SELECT)) onMenu('help', g.index);
    if (playing()) {
      if (seat < 0) continue;
      p.x = x;
      p.z = z;
      if (hit(A)) pending[seat] |= ACT.INTERACT;
      if (hit(Y)) pending[seat] |= ACT.ITEM;
      if (hit(RB)) pending[seat] |= ACT.NEXT;
      if (hit(LB)) pending[seat] |= ACT.PREV;
      if (hit(...KNIFE)) { pending[seat] |= ACT.BONK; p.hold |= ACT.HOLD; }
      if (!KNIFE.some((i) => now.has(i))) p.hold &= ~ACT.HOLD;
      if (hit(B)) { pending[seat] |= ACT.TOSS; p.hold |= ACT.AIM; }
      if (!now.has(B)) p.hold &= ~ACT.AIM;
      continue;
    }
    p.x = p.z = 0;
    if (hit(A)) onMenu('ok', g.index);
    else if (hit(B)) onMenu('back', g.index);
    const dir = !x && !z ? '' : Math.abs(x) > Math.abs(z) ? (x > 0 ? 'right' : 'left') : z > 0 ? 'down' : 'up', t = performance.now();
    if (menu.pad === g.index || dir) { // the first step at once, then a steady walk while it is held
      if (dir && (dir !== menu.dir || t > menu.at)) { onMenu(dir, g.index); menu.at = t + (dir === menu.dir ? 130 : 380); }
      menu.dir = dir;
      menu.pad = dir ? g.index : -1;
    }
  }
}

const walk = (s) => [(down.has(s.r) ? 1 : 0) - (down.has(s.l) ? 1 : 0), (down.has(s.d) ? 1 : 0) - (down.has(s.u) ? 1 : 0)];
const held = (side) => Object.entries(SIDES[side].acts).reduce((bits, [code, act]) => (down.has(code) ? bits | (HELD[act] || 0) : bits), 0);

/** [mx, mz, action bits] of one seat for one tick. Takes the waiting actions along. */
export function readSeat(i) {
  const d = seats[i], all = d === 'all';
  let x = 0, z = 0, act = pending[i] || 0;
  pending[i] = 0;
  const from = (a, b, hold) => { if (!x && !z) [x, z] = [a, b]; act |= hold; };
  for (const s of ['keys', 'arrows']) if (all || d === s) from(...walk(SIDES[s]), held(s));
  if (all || d === 'touch') from(stick.x, stick.z, stick.hold);
  for (const [n, p] of pads) if (all || d === n) from(p.x, p.z, p.hold);
  return [x, z, act];
}

/**
 * `playing()` says whether game keys should be captured. `onKey` sees every other key, `onChange` hears when somebody takes
 * another device, `onLost(seat)` when a gamepad goes away.
 */
export function initInput(playing, onKey, onChange, onLost) {
  changed = onChange;
  lost = onLost;
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
    const side = sideOf(e.code);
    if (!playing()) { if (side) recent = side; if (!e.repeat) onKey(e); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!side) { if (!e.repeat) onKey(e); return; }
    e.preventDefault();
    if (e.repeat) return;
    down.add(e.code);
    const i = seatOf(side);
    used(i, side);
    if (i >= 0) pending[i] |= SIDES[side].acts[e.code] || 0;
  });
  addEventListener('keyup', (e) => down.delete(e.code));
  addEventListener('blur', clearInput);
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') recent = 'touch'; else if (recent === 'touch') recent = 'keys'; }, true);
  glass(playing);
}

const REACH = 44; // px from the middle of the stick to full speed
/** The stick comes up wherever a thumb lands in the lower left, and follows it when it slides too far. */
function glass(playing) {
  const zone = document.getElementById('zone'), el = document.getElementById('stick'), nub = el.firstElementChild;
  let pid = null, ox = 0, oy = 0, home = null;
  const show = (x, y) => { el.style.transform = `translate(${ox - home.x}px,${oy - home.y}px)`; nub.style.transform = `translate(${x}px,${y}px)`; };
  const move = (e) => {
    let x = e.clientX - ox, y = e.clientY - oy;
    const l = Math.hypot(x, y), far = l - REACH * 1.5;
    if (far > 0) { ox += (x / l) * far; oy += (y / l) * far; x -= (x / l) * far; y -= (y / l) * far; }
    const k = Math.min(1, Math.hypot(x, y) / REACH), d = Math.hypot(x, y) || 1, on = k > 0.2;
    stick.x = on ? (x / d) * k : 0;
    stick.z = on ? (y / d) * k : 0;
    show((x / d) * k * 38, (y / d) * k * 38);
  };
  const end = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    stick.x = stick.z = 0;
    el.classList.remove('on');
    el.style.transform = nub.style.transform = '';
  };
  zone.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && coarse !== 'touch') return;
    e.preventDefault();
    if (pid !== null || !playing()) return;
    pid = e.pointerId;
    zone.setPointerCapture(pid);
    el.style.transform = '';
    const r = el.getBoundingClientRect(), half = r.width / 2;
    home = { x: r.left + half, y: r.top + half };
    // On the resting stick it works like a fixed one: a tap on its right edge walks right.
    [ox, oy] = Math.hypot(e.clientX - home.x, e.clientY - home.y) < half ? [home.x, home.y] : [Math.max(half, e.clientX), Math.min(innerHeight - half, e.clientY)];
    el.classList.add('on');
    used(seatOf('touch'), 'touch');
    move(e);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, end);

  for (const b of document.querySelectorAll('#pads [data-act]')) {
    const act = Number(b.dataset.act), up = () => { stick.hold &= ~(HELD[act] || 0); b.classList.remove('down'); };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const i = seatOf('touch');
      if (!playing() || i < 0) return;
      used(i, 'touch');
      pending[i] |= act;
      b.classList.add('down');
      b.setPointerCapture(e.pointerId);
      stick.hold |= HELD[act] || 0;
      navigator.vibrate?.(8);
    });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, up);
  }
  // Two thumbs are busy: no zoom, no magnifier, no menu for a long press.
  document.addEventListener('contextmenu', (e) => { if (coarse === 'touch' && !e.target.closest('input,#roomCode,a')) e.preventDefault(); });
  for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
}
