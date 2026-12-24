// The kitchen, the knife, bodies and the flow of a shift.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, S, K, P, PLATE, RECIPES, ACT, BOAR, DEER, OCTO, COOK_TIME, BURN_TIME, CHOP_VEG, CHOP_MEAT, RAISE_TIME, handTarget, reachFor } from '../shared/sim.js';
import { fits, dishOf } from '../shared/food.js';
import { Nav } from '../shared/world.js';
import { at, knockOut, lay, popups, press, run, seat, inRestroom, setup, stand, station, swing, use, wait } from './kit.js';

test('a salad: chop two vegetables, build the plate in any order, serve it', () => {
  const { sim, p } = setup({ level: 1 }), board = station(sim, 'chop'), counter = station(sim, 'plate');
  for (const [bin, cut] of [['tomato', K.CUT_TOMATO], ['lettuce', K.CUT_LETTUCE]]) {
    use(sim, p, bin);
    assert.equal(p.held.k, K[bin.toUpperCase()]);
    use(sim, p, 'chop');
    assert.equal(p.held, null);
    wait(sim, p, CHOP_VEG / 2);
    sim.command('a', 1, 0); // walking off keeps what is done
    assert.equal(p.work, -1);
    assert.ok(board.prog > 0);
    use(sim, p, 'chop');
    wait(sim, p, CHOP_VEG / 2 + 0.1);
    assert.equal(board.item.k, cut);
    press(sim, p);
    use(sim, p, 'plate');
    assert.equal(p.held, null);
  }
  assert.equal(dishOf(counter.item.k), 'garden');
  press(sim, p);
  const c = seat(sim);
  sim.order(c, 'garden');
  Object.assign(p, sim.approach(c));
  press(sim, p);
  assert.equal(sim.cash, RECIPES.garden.price + 20);
  assert.equal(sim.served, 1);
  assert.equal(sim.suspicion, 0);
});

test('a burger from start to finish: knock out, clean up, process, chop, grill, stack, serve', () => {
  const { sim, p } = setup();
  knockOut(sim, p);
  assert.equal(sim.customers.length, 0);
  assert.equal(sim.evidenceCount(), 3); // body, goo, cap
  press(sim, p, ACT.BONK);
  press(sim, p, ACT.BONK);
  assert.equal(sim.goos.length, 0);
  press(sim, p);
  assert.ok(p.drag);
  use(sim, p, 'processor');
  assert.equal(sim.bodies.length, 0);
  const proc = station(sim, 'processor'), grill = station(sim, 'grill'), counter = station(sim, 'plate');
  run(sim, 2.3);
  assert.deepEqual([proc.item.k, proc.more], [K.RAW_BOAR, 1]); // a boar is worth two pieces
  press(sim, p);
  assert.equal(p.held.k, K.RAW_BOAR);
  assert.deepEqual([proc.item.k, proc.more], [K.RAW_BOAR, 0]);
  use(sim, p, 'grill');
  assert.equal(grill.item, null); // not raw
  use(sim, p, 'chop');
  wait(sim, p, CHOP_MEAT + 0.1);
  press(sim, p);
  assert.equal(p.held.k, K.CUT_BOAR);
  use(sim, p, 'grill');
  press(sim, p);
  assert.equal(p.held, null); // still cooking
  run(sim, COOK_TIME + 0.1);

  use(sim, p, 'bun');
  use(sim, p, 'plate');
  p.held = sim.makeItem(K.CUT_LETTUCE);
  press(sim, p);
  assert.equal(dishOf(counter.item.k), null);
  press(sim, p); // take the unfinished plate to the grill: it collects the meat there
  use(sim, p, 'grill');
  assert.equal(dishOf(p.held.k), 'boar');
  assert.equal(grill.item, null);
  const c = seat(sim);
  sim.order(c, 'boar');
  Object.assign(p, sim.approach(c));
  press(sim, p);
  assert.equal(sim.cash, RECIPES.boar.price + 20);

  p.held = sim.items.find((i) => i.k === K.CAP);
  sim.items = [];
  sim.suspicion = 50;
  use(sim, p, 'incinerator');
  assert.equal(sim.suspicion, 40);
  assert.equal(sim.evidenceCount(), 0);
});

test('plates only take parts that can still become a dish of tonight', () => {
  const { menu } = setup({ level: 1 }).sim.cfg; // garden salad and boar burger
  assert.ok(fits(0, P.TOMATO, menu) && fits(P.LETTUCE, P.BUN, menu) && fits(P.BUN | P.LETTUCE, P.BOAR, menu));
  assert.ok(!fits(P.TOMATO, P.BUN, menu) && !fits(P.LETTUCE, P.LETTUCE, menu) && !fits(0, P.CARROT, menu));
  const { sim, p } = setup({ level: 1 }), counter = station(sim, 'plate');
  counter.item = sim.makeItem(PLATE + P.TOMATO);
  p.held = sim.makeItem(K.BUN);
  use(sim, p, 'plate');
  assert.equal(p.held.k, K.BUN);
  p.held = sim.makeItem(K.LETTUCE);
  press(sim, p);
  assert.equal(counter.item.k, PLATE + P.TOMATO);
  assert.match(popups(sim).join(), /CHOP IT FIRST/);
});

test('only the dish that was ordered can be served', () => {
  const { sim, p } = setup(), c = seat(sim);
  sim.order(c, 'garden');
  Object.assign(p, sim.approach(c));
  p.held = sim.makeItem(PLATE + P.LETTUCE);
  press(sim, p);
  assert.ok(p.held && !c.served);
  p.held = sim.makeItem(PLATE + RECIPES.crunch.parts);
  const { left } = c;
  press(sim, p);
  assert.ok(p.held && !c.served);
  assert.deepEqual([sim.cash, sim.suspicion, sim.tally.wrong, left - c.left], [0, 0, 1, 3]);
  assert.match(popups(sim).join(), /NO! I ORDERED A GARDEN SALAD!/);
  press(sim, p); // trying the same plate again costs nothing more
  assert.deepEqual([sim.tally.wrong, left - c.left], [1, 3]);
  p.held = sim.makeItem(PLATE + RECIPES.garden.parts);
  press(sim, p);
  assert.deepEqual([p.held, c.served, sim.cash > RECIPES.garden.price], [null, 1, true]);
  // Whatever nobody wants goes into the incinerator, only cans do not.
  p.held = sim.makeItem(PLATE + P.LETTUCE);
  use(sim, p, 'incinerator');
  assert.equal(p.held, null);
  p.held = sim.makeItem(K.SODA);
  press(sim, p);
  assert.equal(p.held.k, K.SODA);
});

test('the processor stacks meat of one kind and never mixes two', () => {
  const { sim, p } = setup(), proc = station(sim, 'processor');
  const feed = (sp) => { p.drag = lay(sim, sp, 0, 0, { by: 'a' }); use(sim, p, 'processor'); };
  feed(BOAR);
  run(sim, 2.3);
  feed(DEER);
  assert.ok(p.drag, 'deer went in on top of boar');
  p.drag = null;
  sim.bodies = [];
  feed(BOAR);
  assert.equal(p.drag, null);
  run(sim, 2.3);
  assert.deepEqual([proc.item.k, proc.more], [K.RAW_BOAR, 3]);
});

test('meat left on the grill burns', () => {
  const { sim } = setup(), grill = station(sim, 'grill');
  grill.item = sim.makeItem(K.CUT_DEER);
  run(sim, COOK_TIME + 0.1);
  assert.equal(grill.item.k, K.GRL_DEER);
  run(sim, BURN_TIME);
  assert.equal(grill.item.k, K.BURNT);
});

test('the knife must be held up before it can fall', () => {
  const { sim, p } = setup(), c = inRestroom(sim);
  at(p, c.x, c.z - 0.6);
  press(sim, p, ACT.BONK); // a tap
  sim.command('a', 0, 0, 0);
  assert.deepEqual([p.charge, sim.bodies.length], [0, 0]);
  swing(sim, p, RAISE_TIME * 0.7); // let go too early
  assert.deepEqual([p.charge, sim.bodies.length], [0, 0]);
  p.cd = 0;
  sim.command('a', 0, 0, ACT.BONK | ACT.HOLD);
  for (let i = 0; i < 90; i++) sim.command('a', 0, 0, ACT.HOLD);
  assert.deepEqual([p.charge, sim.bodies.length], [1, 0]); // stays up for as long as the key is held
  sim.command('a', 0, 0, 0);
  assert.deepEqual([p.charge, sim.bodies.length], [0, 1]);

  const slow = setup(), walk = (act) => { at(slow.p, -3, 3.2); for (let i = 0; i < 12; i++) slow.sim.command('a', 1, 0, act); return slow.p.x + 3; };
  const free = walk(0);
  slow.p.charge = 0.001;
  assert.ok(walk(ACT.HOLD) < free * 0.8);
  slow.p.charge = 0;
  slow.p.held = slow.sim.makeItem(K.BUN);
  swing(slow.sim, slow.p);
  assert.match(popups(slow.sim).join(), /HANDS FULL/);
});

test('seated guests are safe from the knife', () => {
  const { sim, p } = setup(), c = seat(sim);
  Object.assign(p, sim.approach(c));
  swing(sim, p);
  assert.equal(sim.bodies.length, 0);
  assert.match(popups(sim).join(), /TOO PUBLIC/);
});

test('octo-folk leave two puddles and no item', () => {
  const { sim, p } = setup();
  knockOut(sim, p, OCTO);
  assert.deepEqual([sim.goos.length, sim.items.length], [2, 0]);
  for (let i = 0; i < 4; i++) press(sim, p, ACT.BONK);
  assert.equal(sim.goos.length, 0);
});

test('hidden bodies wake up; the clock starts at the first hiding place and never stops again (9.4)', () => {
  for (const hide of [0, 1]) {
    const { sim, p } = setup();
    knockOut(sim, p);
    sim.goos = []; sim.items = [];
    press(sim, p);
    run(sim, 5);
    const b = p.drag, spot = sim.hides[hide];
    assert.equal(b.wake, Infinity); // no clock before it was hidden
    stand(sim, p, spot, 1.5);
    press(sim, p);
    assert.deepEqual([spot.body, b.wake], [b, 27.5]);
    run(sim, 10);
    press(sim, p); // out again
    assert.equal(p.drag, b);
    run(sim, 3);
    sim.dropBody(p);
    run(sim, 2);
    assert.ok(Math.abs(b.wake - 12.5) < 0.1, `clock stood still: ${b.wake}`);
    sim.grabBody(p, b);
    press(sim, p); // back in: no reset
    assert.equal(spot.body, b);
    assert.ok(b.wake < 12.6);

    press(sim, p, ACT.BONK); // too early for a snooze
    assert.equal(b.snoozed, false);
    p.charge = 0;
    run(sim, 8);
    press(sim, p, ACT.BONK);
    assert.ok(b.snoozed && b.wake > 18);
    run(sim, 15);
    press(sim, p, ACT.BONK); // once per body
    assert.ok(b.wake < 5);
    run(sim, 5);
    assert.deepEqual([spot.body, sim.bodies.length, sim.customers[0].st], [null, 0, S.PANIC]);
    run(sim, 7);
    assert.equal(sim.customers.length, 0, `stuck after waking in the ${spot.name}`);
    assert.equal(sim.floor, 15);
  }
});

test('a body can wake up in the hands of the chef who drags it, and says so in time (9.4)', () => {
  const { sim, p } = setup({ level: 6 }), b = lay(sim, BOAR, 0, 2.4, { wake: 6, wakeMax: 27 });
  at(p, 0, 3);
  sim.grabBody(p, b);
  const seen = () => sim.snapshot().bodies[0].wake;
  assert.equal(seen(), 6);
  run(sim, 2);
  assert.ok(seen() < 5); // the view blinks red below WAKE_WARNING
  run(sim, 4.1);
  assert.deepEqual([p.drag, sim.bodies.length, sim.customers[0].st], [null, 0, S.PANIC]);
  assert.ok(p.down > 0);
  const fresh = setup({ level: 6 });
  lay(fresh.sim, BOAR, 0, 2.4);
  assert.equal(fresh.sim.snapshot().bodies[0].wake, null); // never hidden: no clock
});

test('a witness is shocked for a moment, a tossed item stuns them for 2 seconds', () => {
  const { sim, p } = setup(), c = sim.spawnCustomer(BOAR, 1);
  Object.assign(c, { x: -3.15, z: 3.2, st: S.ENTERING });
  sim.panic(c, 'TEST');
  run(sim, 0.8);
  assert.equal(c.x, -3.15);
  p.held = sim.makeItem(K.TOMATO);
  at(p, -4.6, 3.2, 1, 0);
  press(sim, p, ACT.TOSS);
  run(sim, 0.4);
  assert.ok(c.stun > 0);
  const { x } = c;
  run(sim, 1.2);
  assert.equal(c.x, x);
  run(sim, 5);
  assert.equal(sim.customers.length, 0);
});

test('walls block vision; a witnessed blow costs 18 and causes panic', () => {
  const { sim, p } = setup(), w = seat(sim, DEER);
  Object.assign(w, { x: -3, z: 0, fx: -0.5, fz: -0.86 });
  assert.equal(sim.canSee(w, { x: -3.2, z: -2 }), false);
  Object.assign(w, { x: -4.85, z: -1.3, fx: 0, fz: -1 });
  const c = inRestroom(sim);
  at(p, c.x, c.z - 0.55);
  swing(sim, p);
  assert.deepEqual([sim.suspicion, w.st], [18, S.PANIC]);
});

test('evidence must stay in sight for a while before a guest panics', () => {
  const { sim } = setup(), c = seat(sim), goo = { id: 900, sp: BOAR, x: c.x - 1.5, z: c.z, scrub: 0 };
  sim.goos.push(goo);
  run(sim, sim.cfg.notice - 0.3);
  assert.equal(c.st, S.SEATED);
  assert.ok(sim.snapshot().customers[0].huh > 0.4);
  sim.goos = [];
  run(sim, 2);
  assert.equal(c.notice, 0);
  sim.goos.push(goo);
  run(sim, sim.cfg.notice + 0.3);
  assert.equal(c.st, S.PANIC);
});

test('nothing can be reached through a wall', () => {
  const { sim, p, map } = setup({ level: 6 });
  // The chute (restroom) and the processor (prep) stand back to back with a wall between them.
  const body = lay(sim, BOAR, -3.75, -2.4);
  at(p, -2.85, -2.4);
  assert.ok(map.wallBetween(p.x, p.z, body.x, body.z));
  assert.equal(handTarget(p, map, sim), null);
  press(sim, p);
  assert.equal(p.drag, null);
  at(p, -3.75, -1.8);
  press(sim, p);
  assert.equal(p.drag, body);
});

test('the use key: what is close wins, and stations that can use what is held come first', () => {
  const { sim, p, map } = setup({ level: 6 }), counter = station(sim, 'plate'), body = lay(sim, BOAR, -5.0, -2.2);
  counter.item = sim.makeItem(PLATE + P.LETTUCE);
  at(p, -5.3, -2.6, 0, -1); // over the body, next to the counter with a plate
  assert.equal(reachFor(p, map, sim).hand?.o, body);
  at(p, counter.x, counter.z + 0.7, 0, -1);
  assert.equal(map.stations[reachFor(p, map, sim).station].kind, 'plate');
  // A raw lettuce in the corner between its crate and a free board: chop it, do not put it back.
  p.held = sim.makeItem(K.LETTUCE);
  const crate = station(sim, 'lettuce'), board = station(sim, 'chop');
  at(p, -6.65, -3.07, -0.7, -0.1);
  assert.ok(Math.hypot(crate.x - p.x, crate.z - p.z) < Math.hypot(board.x - p.x, board.z - p.z));
  assert.equal(map.stations[reachFor(p, map, sim).station].kind, 'chop');
});

test('whatever is dropped against a wall can be picked up again', () => {
  for (const level of [3, 5, 8, 10]) {
    const { sim, p, map } = setup({ level }), nav = new Nav(map.solid, 0.301);
    let n = 0;
    for (let x = -7.6; x < 6.4; x += 0.13) for (let z = -4.4; z < 5.2; z += 0.13) {
      if (!nav.free(x, z) || nav.free(x, z, 0.4) || map.onBelt({ x, z })) continue; // only spots right against something
      for (const [fx, fz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        n++;
        at(p, x, z, fx, fz);
        sim.bodies = [];
        const b = p.drag = lay(sim, BOAR, x, z, { by: 'a' });
        sim.dropBody(p);
        assert.equal(handTarget(p, map, { ...sim, wet: 1, hides: [] })?.o, b, `level ${level}: body lost at ${x},${z}`);
        sim.bodies = [];
        const near = (o) => !map.wallBetween(p.x, p.z, o.x, o.z) && Math.hypot(o.x - p.x, o.z - p.z) < 1.45;
        const cap = p.held = sim.makeItem(K.CAP);
        sim.dropHeld(p);
        assert.ok(near(cap), `level ${level}: cap lost at ${x},${z}`);
        p.held = cap;
        sim.toss(p);
        const { x1, z1 } = cap.fly, end = { x: x1, z: z1 };
        map.collide(end, 0.29);
        assert.ok(Math.hypot(end.x - x1, end.z - z1) < 0.02, `level ${level}: tossed into a gap at ${x1},${z1}`);
        sim.items = [];
      }
    }
    assert.ok(n > 500);
  }
});

test('tools: soda lures to the restroom, wet sign turns guests back, radio lures boars', () => {
  const { sim, p } = setup({ level: 10 }), c = seat(sim), d = seat(sim, DEER, 2);
  p.held = sim.makeItem(K.SODA);
  Object.assign(p, sim.approach(c));
  press(sim, p);
  assert.equal(c.st, S.GOING_RESTROOM);
  stand(sim, p, sim.map.sign.dock);
  press(sim, p);
  assert.ok(sim.wet > 8);
  run(sim, 5);
  assert.notEqual(c.st, S.IN_RESTROOM);
  run(sim, 5);
  assert.equal(c.st, S.SEATED);
  stand(sim, p, sim.map.radio);
  press(sim, p);
  assert.deepEqual([c.st, d.st], [S.GOING_SMOKING, S.SEATED]);
});

test('chute: the body lands beside the processor; one at a time', () => {
  const { sim, p, map } = setup({ level: 6 }), first = p.drag = lay(sim, BOAR, 0, 0, { by: 'a' });
  stand(sim, p, map.chute);
  press(sim, p);
  assert.equal(p.drag, null);
  assert.ok(sim.snapshot().chute > 1);
  assert.equal(sim.evidenceCount(), 0);
  const more = p.drag = lay(sim, DEER, p.x, p.z, { by: 'a' });
  press(sim, p);
  assert.equal(p.drag, more);
  run(sim, 1.4);
  assert.deepEqual([first.x, first.z, first.hidden], [map.chute.out.x, map.chute.out.z, false]);
});

test('belt: carries bodies into the kitchen and pushes chefs along', () => {
  const { sim, p, map } = setup({ level: 9 }), z = (map.belt.z0 + map.belt.z1) / 2, body = lay(sim, BOAR, map.belt.x0 + 0.5, z);
  run(sim, 3);
  assert.ok(body.x > map.rooms.kitchen.x0);
  run(sim, 9);
  assert.ok(body.x <= map.belt.x1 + 0.1);
  at(p, -1, z);
  wait(sim, p, 0.5);
  assert.ok(p.x > -0.3);
});

test('co-op: two chefs, toss pass, one owner per body, leaving drops what they carry', () => {
  const { sim, p } = setup(), q = sim.addPlayer('b');
  assert.equal(sim.addPlayer('c'), null);
  p.held = sim.makeItem(K.RAW_DEER);
  at(p, -1.5, 3.4, 1, 0);
  press(sim, p, ACT.TOSS);
  run(sim, 0.5);
  at(q, sim.items[0].x + 0.3, 3.4);
  press(sim, q);
  assert.equal(q.held.k, K.RAW_DEER);
  q.held = null;

  const b = lay(sim, BOAR, 0, 3);
  at(p, 0, 3.4);
  at(q, 0, 3.4);
  press(sim, p);
  assert.equal(p.drag, b);
  press(sim, q);
  assert.deepEqual([q.drag, q.lift], [null, b]); // the other end, see twists.test.js
  sim.removePlayer('a');
  assert.equal(b.by, 0);
  run(sim, 0.1);
  assert.equal(q.lift, null);
  press(sim, q);
  assert.equal(q.drag, b);
});

test('prep: chefs work while nobody comes, the sign opens the doors and spare seconds are kept', () => {
  const { sim, p } = setup({ level: 3, open: false, guests: true }), { cfg, map } = sim;
  sim.spawnTimer = 0;
  use(sim, p, 'lettuce');
  use(sim, p, 'chop');
  wait(sim, p, CHOP_VEG + 0.1);
  assert.equal(station(sim, 'chop').item.k, K.CUT_LETTUCE);
  run(sim, 10);
  assert.deepEqual([sim.state, sim.customers.length, sim.time], ['prep', 0, cfg.time]);
  stand(sim, p, map.openSign);
  press(sim, p);
  assert.equal(sim.state, 'active');
  assert.equal(sim.time, cfg.time + Math.floor(cfg.prep - 10));
  run(sim, 1);
  assert.equal(sim.customers.length, 1);

  const late = setup({ level: 3, open: false }).sim; // the doors open by themselves in the end
  run(late, cfg.prep + 0.1);
  assert.equal(late.state, 'active');
});

test('level flow: waits for the card, stars, next, retry, busted', () => {
  const sim = new Sim({ rng: () => 0.5, lessons: false, level: 1 }), start = () => { sim.begin(); sim.openShop(); };
  sim.addPlayer('a');
  run(sim, 5);
  assert.deepEqual([sim.state, sim.time, sim.customers.length], ['ready', sim.cfg.time, 0]);
  sim.openShop();
  sim.advance();
  assert.equal(sim.state, 'ready'); // not before the card is closed
  start();
  sim.cash = sim.cfg.stars[1];
  sim.time = 0.01;
  sim.step();
  assert.deepEqual([sim.state, sim.stars, sim.won], ['win', 2, true]);
  sim.advance(true);
  assert.deepEqual([sim.level, sim.state, sim.cash], [1, 'ready', 0]);
  start();
  sim.cash = sim.cfg.stars[0];
  sim.time = 0.01;
  sim.step();
  sim.advance();
  assert.equal(sim.level, 2);
  start();
  sim.suspicion = 100;
  lay(sim, BOAR, 2, 3);
  sim.step();
  assert.deepEqual([sim.state, sim.why], ['busted', 'suspicion']);
  sim.advance();
  assert.equal(sim.level, 2);
});
