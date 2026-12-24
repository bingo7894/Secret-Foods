import { ACT } from '../shared/sim.js';

const down = new Set();
const pending = [0, 0]; // action bits waiting for the next tick, per local seat
const KNIFE = ['Space', 'ShiftRight']; // held down to raise the knife
let padHeld = false;
const stick = { x: 0, y: 0 };
let twoSeats = false;

// Gamepads, in the standard layout: left stick or cross to move, A use, X or a right shoulder button knife, B or Y toss.
const pads = [{ x: 0, z: 0, hold: false, on: false, id: '' }, { x: 0, z: 0, hold: false, on: false, id: '' }]; // per seat; `on` means it was used last
const pressed = new Map(); // by index of the gamepad: what was down at the last look
const [A, B, X, Y, RB, RT, SELECT, START] = [0, 1, 2, 3, 5, 7, 8, 9];
let onDevice = () => {}, connected = [];

const MOVE = [
  { l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS' },
  { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown' },
];
const ACTS = {
  KeyE: [0, ACT.INTERACT], Space: [0, ACT.BONK], KeyQ: [0, ACT.TOSS],
  Enter: [1, ACT.INTERACT], NumpadEnter: [1, ACT.INTERACT], ShiftRight: [1, ACT.BONK], Slash: [1, ACT.TOSS],
};

export function setTwoSeats(v) {
  if (v !== twoSeats && connected.length === 1) { // the only gamepad changes hands, see pollPads
    const [from, to] = v ? pads : [pads[1], pads[0]];
    Object.assign(to, { on: from.on, id: from.id });
    from.on = false;
  }
  twoSeats = v;
  clearInput();
}
export function clearInput() {
  down.clear();
  pending.fill(0);
  padHeld = false;
  stick.x = stick.y = 0;
  for (const p of pads) { p.x = p.z = 0; p.hold = false; }
}
/** Which device a seat used last decides which buttons the prompts show. */
function used(seat, pad, id = '') {
  if (pads[seat].on === pad && pads[seat].id === id) return;
  Object.assign(pads[seat], { on: pad, id });
  onDevice();
}
/** What the buttons for use, knife and toss are called on the gamepad of this seat, or null when it plays with keys. */
export function padNames(seat) {
  const { on, id } = pads[seat];
  if (!on) return null;
  if (/054c|dualsense|dualshock|playstation/i.test(id)) return ['Cross', 'Square', 'Circle'];
  return /057e|nintendo|pro controller|joy-con/i.test(id) ? ['B', 'Y', 'A'] : ['A', 'X', 'B'];
}
/** A short shake, if the gamepad can. */
export function rumble(power, ms) {
  if (!pads[0].on && !pads[1].on) return;
  for (const p of connected) p.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: power, weakMagnitude: power * 0.6 })?.catch?.(() => {});
}

const menu = { dir: '', at: 0 };
/** Look at the gamepads, once per frame. `onMenu` gets 'up', 'down', 'left', 'right', 'ok' and 'back' while no shift is on, and 'start' or 'help' at any time. */
export function pollPads(playing, onMenu) {
  let found = [];
  try { found = [...(navigator.getGamepads?.() || [])].filter((p) => p?.connected && (p.mapping === 'standard' || p.buttons.length >= 10)); } catch { /* not allowed on this page */ }
  if (!found.length && !connected.length) return;
  if (found.length < connected.length) for (const p of pads) { p.x = p.z = 0; p.hold = false; }
  connected = found;
  for (const [n, g] of found.entries()) {
    const seat = twoSeats && (found.length === 1 || n === 1) ? 1 : 0, p = pads[seat]; // one gamepad and one keyboard: the gamepad is player 2
    if (twoSeats && n > 1) continue;
    const is = (i) => !!g.buttons[i]?.pressed, cross = [(is(15) ? 1 : 0) - (is(14) ? 1 : 0), (is(13) ? 1 : 0) - (is(12) ? 1 : 0)];
    let [x, z] = cross;
    if (!x && !z) { [x, z] = g.axes; if (Math.hypot(x, z) < 0.3) x = z = 0; }
    const was = pressed.get(g.index) || new Set(), now = new Set(g.buttons.flatMap((b, i) => (b.pressed ? [i] : []))), hit = (...l) => l.some((i) => now.has(i) && !was.has(i));
    pressed.set(g.index, now);
    if (x || z || now.size) used(seat, true, g.id);
    else if (!p.on) continue;
    if (hit(START)) onMenu('start');
    else if (hit(SELECT)) onMenu('help');
    if (playing()) {
      p.x = x;
      p.z = z;
      if (hit(A)) pending[seat] |= ACT.INTERACT;
      if (hit(B, Y)) pending[seat] |= ACT.TOSS;
      if (hit(X, RB, RT)) { pending[seat] |= ACT.BONK; p.hold = true; }
      if (![X, RB, RT].some((i) => now.has(i))) p.hold = false;
      continue;
    }
    p.x = p.z = 0;
    if (hit(A)) onMenu('ok');
    else if (hit(B)) onMenu('back');
    const dir = !x && !z ? '' : Math.abs(x) > Math.abs(z) ? (x > 0 ? 'right' : 'left') : z > 0 ? 'down' : 'up', t = performance.now();
    if (menu.pad === g.index || dir) { // the first step at once, then a steady walk while it is held
      if (dir && (dir !== menu.dir || t > menu.at)) { onMenu(dir); menu.at = t + (dir === menu.dir ? 130 : 380); }
      menu.dir = dir;
      menu.pad = dir ? g.index : -1;
    }
  }
}

const axis = (m) => [(down.has(m.r) ? 1 : 0) - (down.has(m.l) ? 1 : 0), (down.has(m.d) ? 1 : 0) - (down.has(m.u) ? 1 : 0)];

/** [mx, mz, actionBits] for one tick; consumes pending actions. */
export function readSeat(i) {
  let [x, z] = axis(MOVE[i]);
  if (!twoSeats && !x && !z) [x, z] = axis(MOVE[1]); // alone on this keyboard: arrows work too
  if (i === 0 && !x && !z) { x = stick.x; z = stick.y; }
  if (!x && !z) ({ x, z } = pads[i]);
  let act = pending[i];
  pending[i] = 0;
  if (pads[i].hold) act |= ACT.HOLD;
  if (twoSeats ? down.has(KNIFE[i]) : padHeld || KNIFE.some((k) => down.has(k))) act |= ACT.HOLD;
  return [x, z, act];
}

/** `playing()` says whether game keys should be captured. `onKey` sees every other key, `changed` when somebody takes another device. */
export function initInput(playing, onKey, changed) {
  onDevice = changed;
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') return;
    if (!playing()) { if (!e.repeat) onKey(e); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const a = ACTS[e.code];
    if (a || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code);
    const own = twoSeats && (a ? a[0] === 1 : e.code.startsWith('Arrow')) ? 1 : 0;
    if (a || e.code.startsWith('Arrow') || Object.values(MOVE[0]).includes(e.code)) used(own, false);
    if (a) pending[twoSeats ? a[0] : 0] |= a[1];
    else onKey(e);
  });
  addEventListener('keyup', (e) => down.delete(e.code));
  addEventListener('blur', clearInput);

  const el = document.getElementById('stick'), nub = el.firstElementChild;
  let pid = null;
  const move = (e) => {
    const r = el.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / 48, y = (e.clientY - r.top - r.height / 2) / 48;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    const dead = l < 0.22;
    stick.x = dead ? 0 : x;
    stick.y = dead ? 0 : y;
    nub.style.transform = `translate(${x * 40}px,${y * 40}px)`;
  };
  const end = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    stick.x = stick.y = 0;
    nub.style.transform = '';
  };
  el.addEventListener('pointerdown', (e) => { used(0, false); pid = e.pointerId; el.setPointerCapture(pid); move(e); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e); });
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  for (const b of document.querySelectorAll('#pads button')) {
    const act = Number(b.dataset.act), up = () => { if (act === ACT.BONK) padHeld = false; };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!playing()) return;
      pending[0] |= act;
      if (act === ACT.BONK) { padHeld = true; b.setPointerCapture(e.pointerId); }
    });
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}
