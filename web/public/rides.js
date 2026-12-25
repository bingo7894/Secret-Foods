// The rides of the night fair as everybody sees them: who sits there, what the lever does to them, and the close look at it.
// The rules are in shared/rides.js. Whatever is special about one ride is an act, in a file of its own.
//
// An act gets `o`, the state of its ride in this frame:
//   on       somebody is strapped in, `sp` is what they are
//   t        seconds since the lever, `time` how long it takes, `k` the same from 0 to 1. Goes on counting after it is done
//   done     it is done, `since` how many seconds ago. `left`: how many pieces can still be taken off
//   over     seconds since the last piece was taken, 0 before that. They are drawn for `after` more seconds
//   rider    0 to 1: a guest sits there and still enjoys it
//   hit(s)   true in the one frame in which `t` passes s: for bursts and shakes
//   T, dt, calm (somebody asked for less motion: no shaking, no flicker)
//
// and consists of
//   model()               what never moves, as one geometry. The front is +z, the origin on the floor in the middle
//   parts()               what moves: { name: [geometry around its hinge, [x, y, z] of the hinge] }
//   move(parts, o, look)  turn those meshes. Also called while nobody is there
//   lever                 { x, z, r }: where the chef is drawn while they work the lever, seen from the middle
//   prepare(kind, sp)     measure and build what all victims of one species share, once (called ahead, while the opening card is up)
//   dress(pup, sp, view)  what a happy guest gets to wear, hung on their bones. Returns it, so that it can be taken off again. May be missing
//   enjoy(pup, o, sp)     the pose of a happy guest (blank: one without a brain). Returns how quickly to get there, like all poses in puppet.js
//   pose(pup, o, look)    the pose of whoever is strapped in
//   Look                  class (pup, sp, view): everything that a victim gets on top of that. set(o) after every pose, dispose()
//   shot(o), light(o)     camera and lights of the close look, see Lens in butcher.js. A shot can be `alone`: without the chef
//   room()                what is behind the ride in it, without the ride
//   splat(o)              0 to 1: how much has landed on the glass. goo(sp): its colour, if it is another one than usual
//   fx(o, w)              particles: w = { x, z, emit, shake, chance }, positions are up to the act
//   drain(o), glow        how much power it takes from the whole fair, and the colour of its light
//   say                   { idle, pull, strap, busy }: what to do there
//   items, plate          geometries of its food: { [K.x]: () => geometry }, and plate(parts, thing) for a plate with it
import * as THREE from 'three';
import { PLATE, isPlate, partsOf, rideOf, sourceOf } from '../shared/food.js';
import { RIDES } from '../shared/rides.js';
import { seatOf } from '../shared/world.js';
import { chair } from './zap.js';
import { facial } from './facial.js';
import { mind } from './mind.js';
import { murk } from './butcher.js';
import { Puppet } from './puppet.js';
import { merge } from './surfaces.js';

export const ACTS = { chair, facial, mind };

const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** The geometry of food from a ride, or of a plate with it. Null for everything else. */
export function rideFood(k, thing) {
  if (!isPlate(k)) { const id = rideOf(k); return id ? ACTS[id].items[k](thing) : null; }
  const part = partsOf(k - PLATE).map(sourceOf).find((from) => from?.ride);
  return part ? ACTS[part.ride].plate(k - PLATE, thing) : null;
}

export class Rides {
  constructor(view) {
    this.view = view;
    this.seats = []; // for every station that is a ride: { id, sp, cut, done, over, rider, o }
    this.dressed = new Map(); // guests in clothes that belong to a ride: puppet -> { all, T }
    this.ready = {}; // one victim for each ride that was prepared: as long as it is there, so are its shaders
  }
  /** Small steps that build everything for the rides of a map ahead of time, once. */
  jobs(map) {
    const { view, ready } = this, { kinds, renderer, scene, camera } = view;
    return map.rides.filter((id) => !(id in ready)).flatMap((id) => {
      ready[id] = null;
      return [
        ...kinds.body.map((kind, sp) => () => ACTS[id].prepare(kind, sp)), () => this.room(id),
        () => {
          const g = ready[id] = this.victim(ACTS[id], 0, []);
          g.traverse((o) => { o.visible = true; });
          renderer.setRenderTarget(view.quality ? view.post.rt : null);
          renderer.compile(g, camera, scene);
          renderer.setRenderTarget(null);
        },
      ];
    });
  }
  /** What is behind a ride in the close look, with a copy of the ride itself. */
  room(id) { return this.view.lens.room(id, () => merge([ACTS[id].room(), ACTS[id].model()])); }
  clear() { this.seats = []; this.dressed.clear(); }

  /** Somebody who is strapped in. `cut`: what other rides did to them before. */
  victim(act, sp, cut) {
    const { view } = this, g = new THREE.Group(), pup = new Puppet(view.kinds.body[sp], { rim: '#b9a6ff' }), look = new act.Look(pup, sp, view), old = this.scars(pup, sp, cut);
    g.add(pup.mesh);
    if (look.group) g.add(look.group);
    g.userData = { pup, look, old, own: [pup, look, ...old] };
    return g;
  }
  /** A ride with somebody on it who has no idea, for the cards. */
  portrait(id, sp) {
    const { view } = this, act = ACTS[id], g = new THREE.Group(), put = (geo) => { const m = new THREE.Mesh(geo, view.itemMat); g.add(m); return m; };
    const moving = Object.fromEntries(Object.entries(act.parts()).map(([k, [geo, at]]) => { const m = put(geo); m.position.set(...at); return [k, m]; }));
    put(view.diner.model(`ride_${id}`));
    act.move(moving, { T: 1.2, dt: 0, calm: true, on: false, sp, t: 0, k: 0, time: 1, done: false, since: 0, left: 0, over: 0, rider: 1, hit: () => false }, null);
    const pup = new Puppet(view.kinds.guest[sp]);
    act.dress?.(pup, sp, view);
    act.enjoy(pup, { T: 1.2, calm: true }, sp);
    pup.settle(1);
    pup.mesh.position.set(...seatOf(id));
    g.add(pup.mesh);
    return g;
  }
  /** What is still to be seen of earlier rides on somebody, wherever they are now. Call wear() with it after every pose. more: for the living, what an act wants to know of how they get along. */
  scars(pup, sp, cut) { return cut.map((id) => new ACTS[id].Look(pup, sp, this.view)); }
  wear(scars, T, dt, more = {}) { for (const l of scars) l.set({ ...more, T, dt, calm: calm.matches, on: true, t: 99, k: 1, time: 1, done: true, since: 99, left: 0, over: 0, rider: 0, hit: () => false, lying: true }); }

  /** Draw all rides between the snapshots a and b. */
  sync(a, b, t, dt, chance) {
    const { view } = this, { map, diner, fx, time: T } = view;
    if (!map.rides.length) return;
    for (const [pup, w] of this.dressed) if (w.T !== T) { w.all.removeFromParent(); this.dressed.delete(pup); } // got off
    let drain = 0, lit = null;
    map.stations.forEach((def, n) => {
      const act = ACTS[def.kind];
      if (!act) return;
      const st = b.stations[n], was = a.stations[n], R = RIDES[def.kind], { body } = st, q = this.seats[n] ??= { id: 0, rider: 0 };
      if (body && body.id !== q.id) Object.assign(q, { id: body.id, sp: body.sp, cut: body.cut || [], done: body.flat ? T - 9 : null, over: null, was: body.flat ? 99 : -1 });
      if (body?.flat) q.done ??= T;
      if (q.id && !body) q.over ??= T;
      if (q.id && q.over !== null && T - q.over > act.after) q.id = 0;
      q.rider += ((st.rider ? 1 : 0) - q.rider) * Math.min(1, dt * 6);
      const on = !!q.id, done = on && q.done !== null, run = !body ? R.time : was?.body?.id === body.id && was.prog <= st.prog ? lerp(was.prog, st.prog, t) : st.prog, last = q.was ?? -1;
      const o = q.o = {
        T, dt, calm: calm.matches, on, sp: q.sp, time: R.time, t: !on ? 0 : done ? R.time + T - q.done : run, done, since: done ? T - q.done : 0,
        left: !on || !body ? 0 : body.flat ? (st.item ? st.more + 1 : 0) : R.pieces, over: on && q.over !== null ? T - q.over + 1e-4 : 0, rider: q.rider, seat: def.seat,
      };
      o.k = clamp(o.t / R.time);
      o.hit = (s) => on && last < s && o.t >= s;
      q.was = on ? o.t : -1;
      let look = null;
      if (on) {
        const g = view.ent(`u${q.id}`, () => this.victim(act, q.sp, q.cut)), u = g.userData;
        g.position.set(def.x, 0, def.z);
        u.pup.mesh.position.set(...def.seat);
        u.pup.settle(u.age ? dt : 1, act.pose(u.pup, o, u.look));
        u.look.set(o);
        this.wear(u.old, T, dt);
        look = u.look;
      }
      act.move(diner.rides[def.kind], o, look);
      if (!view.quiet && !view.falling) act.fx(o, { x: def.x, z: def.z, emit: (e) => fx.emit({ ...e, x: def.x + (e.x || 0), z: def.z + (e.z || 0) }), shake: (k) => { view.shake = Math.max(view.shake, o.calm ? 0 : k); }, chance });
      const k = act.drain(o);
      if (k > drain) { drain = k; lit = { def, act }; }
    });
    // The whole fair goes dim while one of them runs, and the light comes from there.
    view.drain = drain;
    for (const m of [diner.mat, diner.liveMat]) m.userData.u.uGlow.value = 1 - drain * 0.8;
    diner.lamp.intensity = lit ? drain * 16 : 0;
    if (lit) { diner.lamp.color.set(lit.act.glow); diner.lamp.position.set(lit.def.x, 2.1, lit.def.z + 0.5); }
  }

  /** The pose of a guest on the ride `id`, in the clothes they get there. */
  enjoy(pup, id, c, T) {
    const act = ACTS[id], { dressed } = this;
    if (act.dress && !dressed.has(pup)) dressed.set(pup, { all: act.dress(pup, c.sp, this.view) });
    if (act.dress) dressed.get(pup).T = T;
    return act.enjoy(pup, { T, calm: calm.matches, blank: c.blank }, c.sp);
  }
  /** Where a chef is drawn who works at station n, or null. */
  hands(n) {
    const def = this.view.map.stations[n], act = ACTS[def?.kind], o = this.seats[n]?.o;
    return act && o?.on ? { x: def.x + act.lever.x, z: def.z + act.lever.z, r: act.lever.r, t: o.t, done: o.done } : null;
  }
  /** What to do at station n. free: somebody with empty hands stands there. drags: somebody with a body. */
  says(n, st, { close, free, drags, name }) {
    const def = this.view.map.stations[n], { say } = ACTS[def.kind];
    if (!close) return [def.title, false];
    if (st.item) return [free ? `[E] Take ${name}${st.more ? `, ${st.more} more` : ''}` : def.title, free];
    if (st.body) return [say.busy, false];
    if (st.rider) return [free ? `[E] ${say.pull}` : def.title, free];
    return drags ? [`[E] ${say.strap}`, true] : [say.idle, false];
  }
  /** What the close look shows of station n, see Lens. `chef` is left out once they stand in front of it. */
  close(n, chef) {
    const { view } = this, def = view.map.stations[n], act = ACTS[def.kind], { o, id } = this.seats[n] || {}, g = id && view.ents.get(`u${id}`)?.obj;
    if (!g || !o?.on) return null;
    this.room(def.kind);
    const shot = act.shot(o);
    return {
      key: def.kind, at: { x: def.x, y: 0, z: def.z }, list: [g, !shot.alone && chef, ...Object.values(view.diner.rides[def.kind]), view.fx.points],
      shot, light: act.light(o, view.diner.lamp.visible), share: o.k, splat: act.splat(o), goo: act.goo?.(o.sp) ?? murk(o.sp, 0.46),
    };
  }
}
