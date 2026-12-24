// The two ways to play. Both expose the same interface to main.js:
//   frame(dt) -> { a, b, t, own } for the view, `last` snapshot for the HUD, begin(), skip(), next(retry, shop), stop().
import { ACT, Sim, DT, feetOf, moveChef, paceOf, towed } from '../shared/sim.js';
import { aimStep } from '../shared/toss.js';
import { groundOf } from '../shared/twists.js';
import { mapFor } from '../shared/levels.js';
import { jostle } from '../shared/crowd.js';
import { enterShop } from '../shared/market.js';
import { BOT } from '../shared/robot.js';
import { readSeat } from './input.js';

/* global __COOP_SERVER__ -- set by build.mjs; empty means the host this page came from */
const SERVER = __COOP_SERVER__ || location.origin;
/**
 * Static hosts have no co-op server, so the menu asks before offering online rooms: { rooms, lan }. `lan` is the address of
 * this computer for phones on the same network. Only a page that was opened on localhost gets to know it.
 */
export async function onlineAvailable() {
  try { return await (await fetch(`${SERVER}/online`, { signal: AbortSignal.timeout(5000) })).json(); } catch { return { rooms: false }; }
}

/** Chefs can walk while preparing, during the shift and in the night shop. */
const moving = (s) => s.state === 'active' || s.state === 'prep' || s.state === 'shop';
const clampDt = (v) => Math.min(v, 0.25);

/** One to four chefs at one screen. Everything runs in this tab. */
export class LocalGame {
  /** `shop`: a walk through the night shop that leads back to the level board. */
  constructor({ seats, level, learned, gear, kit, orders, onEvent, shop = false }) {
    this.seats = seats;
    this.onEvent = onEvent;
    this.sim = new Sim({ level, learned, gear, kit });
    this.sim.tellRobot(orders);
    for (let i = 0; i < seats; i++) this.sim.addPlayer(`p${i + 1}`);
    if (shop) enterShop(this.sim, 0);
    this.prev = this.last = this.sim.snapshot();
    this.acc = 0;
  }
  frame(dt) {
    this.acc += clampDt(dt);
    while (this.acc >= DT) {
      this.acc -= DT;
      for (let i = 0; i < this.seats; i++) this.sim.command(`p${i + 1}`, ...readSeat(i));
      this.sim.step();
      this.prev = this.last;
      this.last = this.sim.snapshot();
      for (const e of this.sim.takeEvents()) this.onEvent(e);
    }
    return { a: this.prev, b: this.last, t: this.acc / DT };
  }
  begin() { this.sim.begin(); }
  skip() { this.sim.skipLessons(); }
  next(retry, shop) { this.sim.advance(retry, shop); }
  /** Something was bought or put away. */
  setGear(gear, kit) { this.sim.setGear(gear, kit); }
  /** What the robot is to take care of, see ORDERS in shared/robot.js. */
  tell(what) { this.sim.tellRobot(what); }
  /** Does this player use the bag of this page? */
  mine(who) { return who !== BOT; }
  status() { return this.seats > 1 ? `${this.seats} chefs` : 'Solo'; }
  stop() {}
}

const DELAY = 0.1; // seconds other characters are shown in the past, to hide network jitter

/** Online co-op for up to four screens. The server owns the rules; we only predict our own chef's movement. */
export class OnlineGame {
  constructor({ onEvent, onLobby, onStart, onError, onClose }) {
    Object.assign(this, { onEvent, onLobby, onStart, onError, onClose });
    this.snaps = [];
    this.last = null;
    this.cmds = [];
    this.out = [];
    this.seq = 0;
    this.acc = 0;
    this.err = { x: 0, z: 0 };
    this.rtt = 0;
    this.code = '';
    this.started = false;
    this.closed = false;
  }

  connect(hello) {
    const ws = (this.ws = new WebSocket(`${SERVER.replace(/^http/, 'ws')}/ws`));
    ws.onopen = () => {
      this.send(hello);
      this.pinger = setInterval(() => this.send({ t: 'ping', at: performance.now() }), 2000);
    };
    ws.onmessage = (e) => this.message(JSON.parse(e.data));
    ws.onclose = () => {
      clearInterval(this.pinger);
      if (!this.closed) { this.closed = true; this.onClose(); }
    };
  }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }

  message(m) {
    if (m.t === 'joined') { this.code = m.code; this.id = m.id; this.slot = m.slot; }
    else if (m.t === 'lobby') {
      this.slots = m.slots;
      this.level = m.level;
      if (m.started && !this.started) { this.started = true; this.onStart(); }
      this.onLobby();
    } else if (m.t === 'error') this.onError(m.msg);
    else if (m.t === 'pong') this.rtt = performance.now() - m.at;
    else if (m.t === 'snap') this.snap(m);
  }

  snap({ s, e, ack }) {
    this.last = s;
    this.snaps.push(s);
    if (this.snaps.length > 40) this.snaps.shift();
    const time = s.tick * DT;
    // Follow the server clock gently; jump only when far off (first snapshot, long stall).
    const want = time - DELAY;
    if (this.clock === undefined || Math.abs(want - this.clock) > 0.5) this.clock = want;
    else this.clock += (want - this.clock) * 0.08;

    const me = s.players.find((p) => p.id === this.id);
    if (me) {
      this.cmds = this.cmds.filter((c) => c[0] > ack);
      const old = this.me;
      this.me = { id: me.id, x: me.x, z: me.z, r: me.r, fx: me.fx, fz: me.fz, mv: me.mv, down: me.down, daze: me.daze, charge: me.charge, aim: me.aim, press: me.press, slip: me.slip };
      this.crowd = { players: s.players.map((p) => ({ ...p })), customers: s.customers.map((c) => ({ ...c })), cop: s.cop && { ...s.cop }, clerk: s.inspect?.who && { ...s.inspect.who } }; // to bump into, see predict()
      this.full = !!me.held && !me.drag; // something to throw
      const body = me.drag && s.bodies.find((b) => b.id === me.drag);
      this.dragged = towed(body);
      if (moving(s)) for (const c of this.cmds) this.predict(c);
      if (old) {
        this.err.x += old.x - this.me.x;
        this.err.z += old.z - this.me.z;
        if (Math.hypot(this.err.x, this.err.z) > 1.5) this.err = { x: 0, z: 0 };
      }
    }
    for (const ev of e) this.onEvent(ev);
  }

  /** Move our own chef exactly as the server will. */
  predict([, mx, mz, act]) {
    const { me, last } = this, map = mapFor(last), ground = groundOf(map, last.twist, me), from = { x: me.x, z: me.z };
    moveChef(map, me, mx, mz, paceOf(me, this.dragged, last.splats, ground, feetOf(last.gear, last.extras)), DT, ground.belt);
    jostle(map, me, from, this.crowd, DT);
    if (me.down > 0 || me.daze > 0) { me.down = Math.max(0, me.down - DT); me.daze = Math.max(0, me.daze - DT); return; }
    if (act & ACT.INTERACT) me.aim = 0;
    if (aimStep(me, act & ACT.TOSS, act & ACT.AIM, this.full, DT) >= 0) this.full = false;
  }

  frame(dt) {
    if (!this.last || !this.me) return null;
    this.acc += clampDt(dt);
    while (this.acc >= DT) {
      this.acc -= DT;
      const [mx, mz, act] = readSeat(0);
      const c = [++this.seq, Math.round(mx * 100) / 100, Math.round(mz * 100) / 100, act];
      this.cmds.push(c);
      if (this.cmds.length > 120) this.cmds.shift();
      this.out.push(c);
      if (moving(this.last)) this.predict(c);
    }
    if (this.out.length >= 2) {
      this.send({ t: 'in', c: this.out.slice(-30) });
      this.out = [];
    }
    const k = Math.exp(-12 * dt);
    this.err.x *= k;
    this.err.z *= k;

    this.clock += dt;
    let i = this.snaps.length - 1;
    while (i > 0 && this.snaps[i - 1].tick * DT > this.clock) i--;
    const b = this.snaps[i], a = this.snaps[i - 1] || b;
    const span = (b.tick - a.tick) * DT;
    const t = span > 0 ? Math.min(Math.max((this.clock - a.tick * DT) / span, 0), 1) : 1;
    return { a, b, t, own: { ...this.me, x: this.me.x + this.err.x, z: this.me.z + this.err.z } };
  }
  start() { this.send({ t: 'start' }); }
  begin() { this.send({ t: 'go' }); }
  skip() { this.send({ t: 'skip' }); }
  next(retry, shop) { this.send({ t: 'next', retry: !!retry, shop: !!shop }); }
  setGear(gear, kit) { this.send({ t: 'gear', gear, kit }); }
  tell(what) { this.send({ t: 'bot', what }); }
  mine(who) { return who === this.id; }
  status(short) {
    const n = this.slots?.length || 1, ms = `${Math.round(this.rtt)} ms`;
    return short ? `${this.code}, ${ms}` : `Room ${this.code}, ${n > 1 ? `${n} chefs, ${ms}` : 'just you'}`;
  }
  stop() { this.closed = true; clearInterval(this.pinger); this.ws?.close(); }
}
