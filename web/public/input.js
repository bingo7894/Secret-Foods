import { ACT } from '../shared/sim.js';

const down = new Set();
const pending = [0, 0]; // action bits waiting for the next tick, per local seat
const stick = { x: 0, y: 0 };
let twoSeats = false;

const MOVE = [
  { l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS' },
  { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown' },
];
const ACTS = {
  KeyE: [0, ACT.INTERACT], Space: [0, ACT.BONK], KeyQ: [0, ACT.TOSS],
  Enter: [1, ACT.INTERACT], NumpadEnter: [1, ACT.INTERACT], ShiftRight: [1, ACT.BONK], Slash: [1, ACT.TOSS],
};

export function setTwoSeats(v) { twoSeats = v; clearInput(); }
export function clearInput() { down.clear(); pending.fill(0); stick.x = stick.y = 0; }

const axis = (m) => [(down.has(m.r) ? 1 : 0) - (down.has(m.l) ? 1 : 0), (down.has(m.d) ? 1 : 0) - (down.has(m.u) ? 1 : 0)];

/** [mx, mz, actionBits] for one tick; consumes pending actions. */
export function readSeat(i) {
  let [x, z] = axis(MOVE[i]);
  if (!twoSeats && !x && !z) [x, z] = axis(MOVE[1]); // alone on this keyboard: arrows work too
  if (i === 0 && !x && !z) { x = stick.x; z = stick.y; }
  const act = pending[i];
  pending[i] = 0;
  return [x, z, act];
}

/** `playing()` says whether game keys should be captured. `onKey` sees every other key. */
export function initInput(playing, onKey) {
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (!playing()) { if (!e.repeat) onKey(e); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const a = ACTS[e.code];
    if (a || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code);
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
  el.addEventListener('pointerdown', (e) => { pid = e.pointerId; el.setPointerCapture(pid); move(e); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e); });
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  for (const b of document.querySelectorAll('#pads button')) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (playing()) pending[0] |= Number(b.dataset.act); });
  }
}
