// The morning paper: one headline about the shift that just ended. No rules here, it only reads the tally of the sim.

/**
 * [when, headline, story, picture (see scenes in cards.js)]. `t` is the tally, `s` the last snapshot.
 * The first group with a match wins; inside a group the choice depends on the takings, so both chefs read the same paper.
 */
const STORIES = [
  [
    [(t, s) => s.why === 'radio', 'Police radio phones home', 'The missing radio kept calling from inside the diner. Officers simply followed the beeping.', 'police'],
    [(t, s) => s.why === 'police', 'Diner raided in the middle of dinner', 'An officer looked behind the counter and lost all appetite. The chef calls it a misunderstanding.', 'police'],
    [(t, s) => s.why === 'suspicion', 'Town asks: what is in the burgers?', 'After one scream too many the neighbours called somebody. The queue outside is as long as ever.', 'knife'],
  ],
  [
    [(t) => t.gone[3] > 0, 'Officer enters diner, never leaves', 'Colleagues miss them, but praise the new special. "Tastes strangely familiar," says the sergeant.', 'special'],
    [(t) => t.rude > 0, 'Rude guest finally learns manners', 'Nobody has heard a bad word since. Nobody has heard anything at all, in fact.', 'spitter'],
    [(t) => t.date > 0, 'Date vanishes before dessert', 'The partner was offered a free burger on the house and says it helped a lot.', 'pair'],
    [(t) => t.bumped > 0, 'Haunted trolley scares diners', 'A cloth fell, somebody shrieked. The chef blames the wind. The windows were closed.', 'cart'],
  ],
  [
    [(t) => t.cart > 0, 'Room service, but there are no rooms', 'A covered cart crosses the diner every evening. Guests find it charming and ask no questions.', 'cart'],
    [(t) => t.woke > 0, 'Guest wakes up in odd place', '"I only went to wash my hands," they told us. The headache is expected to pass.', 'stall'],
    [(t) => t.clang > 0, 'Helmet saves officer from falling cutlery', 'It fell sideways, and rather fast. The kitchen promises to tidy its shelves.', 'police'],
    [(t) => t.dizzy > 0, 'Officer dizzy after visit, praises food', 'They remember stars, birds and a lovely smell. The inspection was a full success.', 'police'],
    [(t) => t.escaped > 0, 'Witness: "The chef had a knife!"', '"It is a kitchen," replied the chef. The police consider the matter closed. For now.', 'throw'],
  ],
  [
    [(t, s) => !s.served, 'New diner forgets to serve food', 'Guests report nice chairs and nothing else. One of them ate the menu.', 'job'],
    [(t) => t.slow > 1, 'Guests grow old waiting for dinner', 'Several left hungry. One claims to have seen the seasons change through the window.', 'job'],
    [(t) => t.wrong > 1, 'Chef serves whatever the chef likes', 'Half the price and twice the surprise. Critics call it modern.', 'rainbow'],
    [(t, s) => !s.won, 'Diner opens, wallets stay closed', 'The food is fine, there was just not much of it. Better luck tonight.', 'job'],
  ],
  [
    [(t) => !t.gone.some(Boolean), 'Local diner suspiciously normal', 'Nothing but salads all evening. Two reporters who hid in the bushes went home disappointed.', 'rainbow'],
    [(t) => t.gone[0] > 1, 'Boars keep missing the last bus', 'The driver waited, the seats stayed empty. The diner next door had a wonderful night.', 'boar'],
    [(t) => t.gone[1] > 1, 'Deer crossing quieter than usual', 'Drivers are delighted. The burger of the week, meanwhile, is sold out.', 'deer'],
    [(t) => t.gone[2] > 1, 'Octo choir sixteen arms short', 'Rehearsals are cancelled. The conductor was last seen ordering takoyaki.', 'octo'],
    [(t, s) => s.stars === 3, 'Best burger in the galaxy', 'So say all the guests who came back. "The secret is fresh meat," smiles the chef.', 'finale'],
  ],
  [
    [() => true, 'Nobody knows what makes it so good', 'The recipe stays a secret. The chef only says that the ingredients walk in by themselves.', 'knife'],
    [() => true, 'Guest leaves table, burger arrives', 'The kitchen is praised for its speed. Friends are still saving the empty seat.', 'boar'],
  ],
];

/** Small ads at the bottom of the page. */
const ADS = [
  [(t) => t.gone[1] > 0, 'For sale: antlers, one owner, hardly used.'],
  [(t) => t.gone[0] > 0, 'Lost: one red cap. Please ask at the diner. Or better, do not.'],
  [(t) => t.gone[2] > 0, 'Found: orange puddle. Owner may collect it with a bucket.'],
  [(t, s) => s.ev > 0, 'Wanted: a cleaner who does not ask questions.'],
  [(t) => t.escaped > 0, 'Weather: sunny, with a chance of sirens.'],
  [() => true, 'Weather: warm, with a light smell of barbecue.'],
  [() => true, 'Help wanted: waiter with a short memory.'],
];

/** The paper for a finished shift: { head, story, picture, ad }. */
export function morningPaper(s) {
  const t = s.tally, n = s.cash + s.served * 7 + s.level, hits = (list) => list.filter(([when]) => when(t, s)), pick = (list) => list[n % list.length];
  const [, head, story, picture] = pick(STORIES.map(hits).find((l) => l.length)), [, ad] = pick(hits(ADS));
  return { head, story, picture, ad };
}
