// The chicken businessman: in a hurry, generous, and on the phone half of the night. His numbers are in SPECIES, see food.js.
//   deals    he takes a call at the table now and then, and always when he leaves it. Meanwhile he hardly looks around him
//   hotline  where there is police, he calls them on the spot when he has seen too much, and only then runs. A throw cuts him off.
//            Once they are on the way his escape raises no more suspicion: one witness, one punishment
//   case     his briefcase is evidence and burns like a hat. On a chop board it is cut open instead, for the cash that is in it
import { callPolice } from './police.js';
import { S } from './util.js';

const [GOLD, RED, WHITE] = ['#FFD23F', '#FF3B30', '#FFFFFF'];
export const CALL_SIGHT = 0.4; // share of his usual range while he talks
export const DIAL_TIME = 1.8; // seconds until the police answers
export const HEAD_START = 3; // seconds more until they are here: about as long as others need to the door before anybody is called
export const CASE_PAY = 40;
export const EGG_PAY = 60; // he is stuffed with golden eggs, see the hooks in the cellar
export const FIRST_CALL = [4, 7]; // seconds at the table
const PAUSE = [11, 16], TALK = [6, 7.5], BREAK_TALK = 14; // seconds between two calls, and how long one is, at the table and away from it
const LINE_EVERY = 2.4, BEEP_EVERY = 0.3;
const BUSY = 'BUSY?! HOW CAN IT BE BUSY?!', LINES = ['BUY! BUY!', 'SELL! SELL!', 'I\'M IN A MEETING!', 'TIME IS MONEY!', 'MAKE IT DOUBLE!'];
/** What he says out loud: the screen puts it into a speech bubble. The last one comes without a call. */
export const SAYS = [...LINES, BUSY];
const AWAY = [S.GOING_RESTROOM, S.IN_RESTROOM, S.GOING_SMOKING, S.IN_SMOKING];

function shout(sim, c) {
  sim.sfx('cluck');
  sim.popup(c, 2, LINES[(c.id + Math.ceil(c.phone / LINE_EVERY)) % LINES.length], WHITE, { who: c.id });
}
/** Every tick: when he picks up, how long he talks, and what he shouts. */
export function deals(sim, c, dt) {
  const away = AWAY.includes(c.st), free = away || (c.st === S.SEATED ? !c.served && !c.urge : c.st === S.LEAVING && c.served > 0);
  if (!free || c.wolf || c.blank || c.love > 0 || c.chat > 0) { c.phone = 0; return; }
  if (c.phone > 0) {
    const was = Math.ceil(c.phone / LINE_EVERY);
    c.phone = Math.max(0, c.phone - dt);
    if (c.phone > 0 && Math.ceil(c.phone / LINE_EVERY) < was) shout(sim, c);
  } else if ((c.ring -= dt) <= 0) {
    c.phone = away ? BREAK_TALK : sim.rand(...TALK);
    c.ring = sim.rand(...PAUSE);
    sim.sfx('ring');
    shout(sim, c);
  }
}

/** Saw too much, and the phone is already in his hand. Returns true for as long as he stands there and waits for an answer. */
export function hotline(sim, c, dt) {
  if (c.dial === DIAL_TIME) sim.say(c, 'Calling the police!', RED);
  const was = Math.ceil(c.dial / BEEP_EVERY);
  c.dial = Math.max(0, c.dial - dt);
  if (c.dial > 0) { if (Math.ceil(c.dial / BEEP_EVERY) < was) sim.sfx('dial'); return true; }
  if (callPolice(sim, 'THE CHICKEN CALLED THE POLICE!')) { c.called = true; sim.raid.siren += HEAD_START; sim.tally.hotline++; }
  else sim.popup(c, 2, BUSY, WHITE, { who: c.id });
  sim.say(c, '! RUN!', RED);
  return false;
}

/** The knife went through his briefcase. */
export function takeover(sim, st) {
  Object.assign(st, { item: null, prog: 0 });
  sim.cash += CASE_PAY;
  sim.tally.cases++;
  sim.sfx('buy');
  sim.popup(st, 1.6, `HOSTILE TAKEOVER! +$${CASE_PAY}`, GOLD);
}
