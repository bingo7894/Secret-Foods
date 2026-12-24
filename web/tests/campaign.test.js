// Two bots together. The levels themselves are in campaign-odd.test.js and campaign-even.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { playLevel } from './bot.js';

test('two chefs earn more than one', () => {
  let one = 0, two = 0;
  for (const n of [3, 6, 9]) for (const seed of [1, 2, 3]) {
    one += playLevel(n, { seed, think: 0.8 }).sim.cash;
    two += playLevel(n, { seed, think: 0.8, chefs: 2 }).sim.cash;
  }
  assert.ok(two > one * 1.1, `${two} against ${one}`);
});
