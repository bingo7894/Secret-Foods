// The chicken businessman: in a hurry, generous, on the phone, and with a briefcase that is worth something. See rooster.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOAR, CHICK, CHOP_MEAT, COOK_TIME, COP, CUT, DEER, DT, GUT_TIME, K, OCTO, P, PLATE, RECIPES, S, SPECIES, chopped, cutOf, dishOf, grilled, grilledOf, isChoppable, isCutMeat, isEvidence, isGrilled, isRawMeat, itemName, partOf, rawOf, sourceOf, speciesOf } from '../shared/sim.js';
import { CALL_SIGHT, CASE_PAY, DIAL_TIME, EGG_PAY, FIRST_CALL, HEAD_START } from '../shared/rooster.js';
import { Cook } from '../shared/cook.js';
import { LEVELS } from '../shared/levels.js';
import { SIREN_TIME, callPolice } from '../shared/police.js';
import { startTwist } from '../shared/twists.js';
import { at, knockOut, lay, popups, press, run, seat, setup, stand, station, swing, use, wait } from './kit.js';

const LINES = /BUY|SELL|MEETING|MONEY|DOUBLE/;
/** He saw something, and the first shock is over. */
function witness(level = 5) {
  const game = setup({ level }), c = Object.assign(seat(game.sim, CHICK), { x: 0, z: 3 });
  game.sim.panic(c, 'TEST');
  for (let i = 0; i < 3 / DT && c.shock > 0; i++) game.sim.step();
  return { ...game, c };
}

test('items: every kind of meat goes over board and grill onto the plate, and every part has its own place there', () => {
  for (const sp of [BOAR, DEER, OCTO, COP, CHICK]) {
    const all = [rawOf(sp), cutOf(sp), grilledOf(sp)], [raw, cut, done] = all;
    assert.ok(isRawMeat(raw) && isChoppable(raw) && isCutMeat(cut) && isGrilled(done), `${sp}`);
    assert.deepEqual([chopped(raw), grilled(cut), ...all.map(speciesOf)], [cut, done, sp, sp, sp]);
    assert.deepEqual(sourceOf(partOf(done)), { sp, fill: false });
    assert.ok(RECIPES[SPECIES[sp].dish].parts & partOf(done));
    for (const k of all) assert.ok(itemName(k).length > 4, `${k}`);
  }
  for (const k of [K.LINK_BOAR, K.LINK_DEER, K.INK_OCTO]) assert.deepEqual([speciesOf(grilled(k)), sourceOf(partOf(grilled(k)))], [speciesOf(k), { sp: speciesOf(k), fill: true }]);
  assert.deepEqual([rawOf(-1), speciesOf(K.BUN), speciesOf(K.CASE), partOf(K.CASE), partOf(K.BURNT), sourceOf(P.CARROT)], [-1, -1, -1, 0, 0, null]);
  assert.ok(isEvidence(K.CASE) && isChoppable(K.CASE) && itemName(K.CASE) === 'briefcase');
  const bits = Object.values(P), kinds = Object.values(K);
  assert.ok(new Set(bits).size === bits.length && bits.every((b) => b < PLATE && Number.isInteger(Math.log2(b))));
  assert.ok(new Set(kinds).size === kinds.length && kinds.every((k) => k < PLATE));
  assert.equal(dishOf(PLATE + (P.BUN | P.CHICK | P.CARROT)), 'ceo');
});

test('he comes to the diner from level 4 on, with a card that says so, and stays away from the castle', () => {
  const his = LEVELS.map((l, i) => (l.mix.includes(CHICK) ? i + 1 : 0)).filter(Boolean);
  assert.ok(his[0] === 4 && LEVELS[3].news.includes('chick') && his.every((n) => LEVELS[n - 1].world !== 3));
  const police = his.find((n) => LEVELS[n - 1].police);
  assert.ok(LEVELS[police - 1].news.includes('hotline'));
});

test('from the table to the plate: a CEO Burger, for anybody but him', () => {
  const { sim, p } = setup({ level: 4 });
  knockOut(sim, p, CHICK);
  assert.deepEqual([sim.bodies[0].sp, sim.evidenceCount(), sim.tally.gone[CHICK]], [CHICK, 3, 1]); // body, goo, briefcase
  sim.items = sim.goos = [];
  press(sim, p);
  use(sim, p, 'processor');
  run(sim, 2.3);
  press(sim, p);
  assert.equal(p.held.k, K.RAW_CHICK);
  use(sim, p, 'chop');
  wait(sim, p, CHOP_MEAT + 0.1);
  press(sim, p);
  assert.equal(p.held.k, K.CUT_CHICK);
  use(sim, p, 'grill');
  run(sim, COOK_TIME + 0.1);
  const counter = station(sim, 'plate');
  counter.item = sim.makeItem(PLATE + (P.BUN | P.CARROT));
  press(sim, p);
  assert.equal(p.held.k, K.GRL_CHICK);
  use(sim, p, 'plate');
  assert.equal(dishOf(counter.item.k), 'ceo');
  press(sim, p);
  const boss = seat(sim, CHICK, 0), boar = seat(sim, BOAR, 1);
  sim.order(boar, 'ceo');
  assert.equal(sim.wanted(), -1); // it is on its way
  for (let i = 0; i < 200; i++) assert.notEqual(sim.nextOrder(CHICK), 'ceo');
  sim.serve(p, boss, 'ceo');
  assert.ok(p.held && !boss.served);
  sim.serve(p, boar, 'ceo');
  assert.equal(sim.cash, RECIPES.ceo.price + 20);
  sim.order(seat(sim, DEER, 2), 'ceo');
  assert.equal(sim.wanted(), CHICK);
});

test('he walks faster, waits less and pays more', () => {
  const { sim, p } = setup({ level: 5 }), boss = seat(sim, CHICK, 0), deer = seat(sim, DEER, 1), { pace, patience, pays } = SPECIES[CHICK];
  for (const c of [boss, deer]) sim.order(c, 'garden');
  assert.ok(Math.abs(boss.pace / deer.pace - pace) < 1e-9 && pace > 1);
  assert.ok(Math.abs(boss.max / deer.max - patience) < 1e-9 && patience < 1);
  sim.serve(p, deer, 'garden');
  const usual = sim.cash, more = Math.round(usual * (pays - 1));
  popups(sim);
  sim.serve(p, boss, 'garden');
  assert.equal(sim.cash, usual * 2 + more);
  assert.ok(more > 0 && popups(sim).includes(`KEEP THE CHANGE! +$${more}`));
});

test('on the phone: everybody hears it, and he hardly sees a thing', () => {
  const { sim } = setup({ level: 5 }), c = seat(sim, CHICK, 1), front = (share) => ({ x: c.x + c.fx * share * SPECIES[CHICK].vision, z: c.z });
  c.left = 1e9;
  run(sim, FIRST_CALL[0] - 0.2);
  assert.ok(!c.phone && sim.canSee(c, front(0.5)));
  assert.ok(!('phone' in sim.snapshot().customers[0]));
  popups(sim);
  run(sim, FIRST_CALL[1] - FIRST_CALL[0] + 0.4);
  const line = sim.takeEvents().find((e) => e.t === 'p' && LINES.test(e.text));
  assert.ok(c.phone > 0 && line?.who === c.id); // the bubble goes where he goes
  assert.ok(!sim.canSee(c, front(0.5)) && sim.canSee(c, front(CALL_SIGHT * 0.9)));
  const seen = sim.snapshot().customers[0];
  assert.deepEqual([seen.phone, seen.see], [1, CALL_SIGHT]);
  c.chat = 3; // somebody talks to him: he hangs up
  sim.step();
  assert.equal(c.phone, 0);
  c.chat = 0;
  let calls = 0, talking = 0;
  for (let i = 0, was = 0; i < 90 / DT; i++) { sim.step(); calls += c.phone > 0 && !was; talking += c.phone > 0 ? DT : 0; was = c.phone > 0; }
  assert.ok(calls >= 3 && calls <= 6 && talking > 20 && talking < 45, `${calls} calls, ${talking.toFixed(0)} s of 90`);
  sim.serve([...sim.players.values()][0], c, c.dish);
  sim.step();
  assert.equal(c.phone, 0, 'his mouth is full');
});

test('nobody else has a phone, and the dice fall as they did before', () => {
  let rolls = 0;
  const { sim } = setup({ level: 5, rng: () => { rolls++; return 0.5; } }), used = (sp) => { const was = rolls; seat(sim, sp, 1, { dish: 'garden' }); return rolls - was; };
  assert.equal(used(CHICK), used(BOAR) + 1);
  const boar = sim.customers[1];
  run(sim, 30);
  assert.deepEqual([boar.phone, boar.dial, boar.ring], [0, 0, 0]);
});

test('he never leaves the table without a call: that is the moment to get him', () => {
  const { sim, p } = setup({ level: 5 }), c = seat(sim, CHICK, 1);
  sim.goBreak(c, false, '', '');
  for (let i = 0; i < 15 / DT && c.st !== S.IN_RESTROOM; i++) { sim.step(); assert.ok(c.phone > 0); }
  assert.equal(c.st, S.IN_RESTROOM);
  run(sim, 1);
  assert.ok(c.phone > 0);
  at(p, c.x - Math.sin(c.r) * 0.6, c.z - Math.cos(c.r) * 0.6, Math.sin(c.r), Math.cos(c.r));
  swing(sim, p);
  assert.deepEqual([sim.customers.length, sim.bodies[0]?.sp, sim.tally.panics], [0, CHICK, 0]);
});

test('a witness with a phone calls the police on the spot, and only then he runs', () => {
  const { sim, c } = witness(), { x, z } = c;
  popups(sim);
  run(sim, DIAL_TIME - 0.1);
  assert.deepEqual([sim.raid, c.x, c.z, sim.snapshot().customers[0].phone], [null, x, z, 2]);
  run(sim, 0.4);
  assert.ok(sim.raid && sim.tally.hotline === 1 && popups(sim).includes('THE CHICKEN CALLED THE POLICE!'));
  assert.ok(sim.raid.siren > SIREN_TIME + HEAD_START - 0.5); // time to clean up
  assert.ok(c.mv && Math.hypot(c.x - x, c.z - z) > 0.1);
  const before = sim.suspicion;
  run(sim, 6);
  assert.deepEqual([sim.customers.length, sim.tally.escaped, sim.raids], [0, 1, 1]); // one call is enough
  assert.ok(sim.floor === 0 && sim.suspicion < before + 5 && popups(sim).includes('THE CHICKEN GOT AWAY!')); // and no second punishment
});

test('a throw cuts him off, the knife ends the call, and without police he runs like everybody else', () => {
  const cut = witness();
  run(cut.sim, DIAL_TIME - 0.2);
  cut.c.stun = 2;
  run(cut.sim, 2 + DIAL_TIME - 0.2);
  assert.equal(cut.sim.raid, null); // he has to start all over again
  run(cut.sim, 0.5);
  assert.ok(cut.sim.raid);

  const { sim, p, c } = witness();
  at(p, c.x - 0.7, c.z, 1, 0);
  swing(sim, p);
  run(sim, 3);
  assert.deepEqual([sim.customers.length, sim.bodies.length, sim.raid], [0, 1, null]);

  const quiet = witness(4);
  assert.equal(quiet.c.dial, 0);
  run(quiet.sim, 0.3);
  assert.ok(quiet.c.mv);

  const busy = setup({ level: 5 }), late = Object.assign(seat(busy.sim, CHICK), { x: 0, z: 3 });
  callPolice(busy.sim, 'TEST');
  busy.sim.panic(late, 'TEST');
  assert.equal(late.dial, 0); // they are on their way already
});

test('his briefcase is evidence: it burns like a hat, or it is cut open for the cash', () => {
  const { sim, p } = setup({ level: 4 }), board = station(sim, 'chop');
  p.held = sim.makeItem(K.CASE);
  popups(sim);
  use(sim, p, 'plate');
  assert.ok(p.held && popups(sim).includes('ONLY FOOD GOES HERE!'));
  use(sim, p, 'chop');
  wait(sim, p, CHOP_MEAT * 0.6);
  assert.deepEqual([board.item.k, sim.cash], [K.CASE, 0]);
  wait(sim, p, CHOP_MEAT * 0.4 + 0.1);
  assert.deepEqual([board.item, board.prog, p.work, sim.cash, sim.tally.cases], [null, 0, -1, CASE_PAY, 1]);
  assert.ok(popups(sim).includes(`HOSTILE TAKEOVER! +$${CASE_PAY}`));
  p.held = sim.makeItem(K.CASE);
  sim.suspicion = 30;
  use(sim, p, 'incinerator');
  assert.deepEqual([p.held, sim.suspicion, sim.cash], [null, 20, CASE_PAY]);
  sim.items.push(Object.assign(sim.makeItem(K.CASE), { x: 0, z: 3 })); // on the floor it is as bad as any hat
  assert.equal(sim.evidenceCount(), 1);
});

test('a cook opens it when there is time for it, burns it when there is none, and never leaves one on a board', () => {
  const job = (prepare) => {
    const { sim, p } = setup({ level: 5 }), cook = new Cook(sim, p, { think: 0.2 });
    sim.time = 500;
    prepare(sim, p);
    for (let i = 0; i < 14 / DT && (p.held || sim.items.length || sim.stations.some((s) => s.item?.k === K.CASE)); i++) { cook.tick(); sim.step(); }
    assert.ok(![...sim.allItems()].some((i) => i.k === K.CASE));
    return sim.cash;
  };
  assert.equal(job((sim, p) => { p.held = sim.makeItem(K.CASE); }), CASE_PAY);
  assert.equal(job((sim) => sim.items.push(Object.assign(sim.makeItem(K.CASE), { x: 0, z: 3 }))), CASE_PAY);
  assert.equal(job((sim) => { station(sim, 'chop', 1).item = sim.makeItem(K.CASE); }), CASE_PAY); // somebody walked off
  assert.equal(job((sim, p) => { p.held = sim.makeItem(K.CASE); sim.suspicion = 60; }), 0);
  assert.equal(job((sim, p) => { p.held = sim.makeItem(K.CASE); callPolice(sim, 'TEST'); }), 0);
});

test('raw chicken in a full kitchen: the cook waits for a board', () => {
  const { sim, p } = setup({ level: 4 }), cook = new Cook(sim, p, { think: 0.2 });
  for (const s of sim.stations) if (s.kind === 'chop') s.item = sim.makeItem(K.CUT_TOMATO);
  p.held = sim.makeItem(K.RAW_CHICK);
  for (let i = 0; i < 2 / DT; i++) { cook.tick(); sim.step(); }
  assert.equal(p.held?.k, K.RAW_CHICK);
});

test('he is stuffed with golden eggs: cash instead of a filling', () => {
  const { sim, p } = setup({ level: 13 }), hook = station(sim, 'hook');
  stand(sim, p, hook);
  const b = lay(sim, CHICK, p.x, p.z);
  sim.grabBody(p, b);
  press(sim, p);
  assert.equal(hook.body, b);
  press(sim, p);
  wait(sim, p, GUT_TIME * (CUT + 0.2));
  assert.ok(!b.flat && sim.cash === 0);
  wait(sim, p, GUT_TIME);
  assert.deepEqual([b.flat, hook.item, sim.cash], [true, null, EGG_PAY]);
  assert.ok(popups(sim).some((t) => t.includes('GOLDEN EGGS')));
  press(sim, p); // the rest is still good for a burger
  assert.equal(p.drag, b);
});

test('the Howler and guests in love have no time for the phone', () => {
  const { sim } = setup({ level: 10 }), c = seat(sim, CHICK, 1);
  c.left = 1e9;
  run(sim, 6);
  assert.ok(c.phone > 0 && startTwist(sim, 'howler'));
  run(sim, 3.2);
  assert.ok(c.wolf && !c.phone);
  const loved = setup({ level: 7 }), q = seat(loved.sim, CHICK, 1);
  Object.assign(q, { love: 9, phone: 5 });
  loved.sim.step();
  assert.equal(q.phone, 0);
});

test('he wakes up like everybody else, and the first thing he looks for is his phone', () => {
  const { sim } = setup({ level: 5 });
  lay(sim, CHICK, 0, 3, { wake: 0.05, wakeMax: 25 });
  run(sim, 0.2);
  assert.deepEqual([sim.customers.length, sim.customers[0].st, sim.customers[0].dial], [1, S.PANIC, DIAL_TIME]);
  run(sim, 1 + DIAL_TIME);
  assert.ok(sim.raid);
});
