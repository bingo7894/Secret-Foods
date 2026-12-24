// Checks one half of the campaign, so that campaign-odd and campaign-even can run at the same time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, DT } from '../shared/sim.js';
import { LEVELS } from '../shared/levels.js';
import { playLevel } from './bot.js';

export function campaign(levels) {
  for (const n of levels) {
    const { lessons, time, name } = LEVELS[n - 1];

    if (lessons.length) test(`${n} ${name}: every lesson can be finished, stops the clock, and is taught only once`, () => {
      let shift = 0;
      const { sim, taught } = playLevel(n, { seed: n, lessons: true, think: 1.2, watch: (s) => { if (!s.lesson && s.state !== 'prep') shift += DT; } });
      assert.equal(sim.lesson, '', `stuck in "${sim.lesson}"`);
      for (const l of lessons) assert.ok(sim.learned.has(l), l);
      assert.ok(taught > 1 && taught < 90, `${taught} s of lessons`);
      if (sim.state === 'win') assert.ok(Math.abs(shift - time) < 1, 'the clock ran during lessons');
      sim.startLevel(n);
      assert.equal(sim.lessons, 0);
    });

    test(`${n} ${name}: a plain bot can win, and stars are neither free nor out of reach`, () => {
      const seeds = [1, 2, 3, 4, 5], runs = seeds.map((seed) => playLevel(n, { seed, think: 0.8 }).sim), quick = seeds.map((seed) => playLevel(n, { seed, think: 0.25 }).sim);
      assert.ok(runs.filter((s) => s.won).length >= 4, `${runs.map((s) => `${s.state} $${s.cash}`)}`);
      assert.ok(quick.some((s) => s.stars === 3), `nobody gets three stars, ${quick.map((s) => `$${s.cash}`)}`);
      const idle = new Sim({ rng: () => 0.5, lessons: false, level: n });
      idle.addPlayer('a');
      idle.begin();
      while (idle.active) idle.step();
      assert.equal(idle.won, false);
    });
  }
}
