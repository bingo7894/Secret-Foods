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
    [(t) => t.horror > 0, 'Health inspector runs out screaming', '"I looked behind the counter," is all we could learn. The clipboard was found two streets further on.', 'inspector'],
    [(t) => t.donuts > 0, 'Missing officer was full of donuts', 'The station lost two boxes last week. "We suspected the raccoon," says the sergeant, and takes another one.', 'donuts'],
    [(t) => t.critic > 0, 'Five stars from the feared critic', '"I came to complain and stayed for a second helping." The tall hat has been seen dancing on the way home.', 'critic'],
    [(t) => t.critic < 0, 'Critic: "I have eaten better shoes"', 'One star, and that one is for the wallpaper. The chef would like a word with the critic. In private.', 'critic'],
    [(t) => t.wolf > 0, 'Monster at table two leaves big tip', 'It howled, it ate three dinners, it said thank you. Other guests ask for a table further away.', 'howler'],
    [(t) => t.duck > 0, 'Golden duck found in local diner', 'It says nothing about its past. Experts are baffled, and children want one too.', 'duck'],
    [(t) => t.gone[3] > 0, 'Officer enters diner, never leaves', 'Colleagues miss them, but praise the new special. "Tastes strangely familiar," says the sergeant.', 'special'],
    [(t) => t.rude > 0, 'Rude guest finally learns manners', 'Nobody has heard a bad word since. Nobody has heard anything at all, in fact.', 'spitter'],
    [(t) => t.date > 0, 'Date vanishes before dessert', 'The partner was offered a free burger on the house and says it helped a lot.', 'pair'],
    [(t) => t.bumps >= 20, 'Chefs collide, dinner delayed', 'Witnesses counted twenty crashes in one evening. "We call it teamwork," say the cooks, rubbing their heads.', 'crash'],
    [(t) => t.bumped > 0, 'Haunted trolley scares diners', 'A cloth fell, somebody shrieked. The chef blames the wind. The windows were closed.', 'cart'],
  ],
  [
    [(t) => t.lawyer > 0, 'Space lawyer talks for three hours', 'In the end the police apologised to the chef and paid for lunch. Nobody can say how it happened.', 'ware:lawyer'],
    [(t) => t.dressed > 0, 'Guest with moustache sleeps through dinner', 'Everybody agrees it was a lovely party. Nobody remembers who invited the gentleman with the big nose.', 'ware:disguise'],
    [(t) => t.boo > 3, 'Ghost hired for the evening', 'It says BOO, guests freeze, dinner stays warm. The castle calls the arrangement "very old-fashioned".', 'ghost'],
    [(t) => t.storm > 0, 'Lightning strikes, guest disappears', 'Everybody had their eyes covered. "One moment there was a boar, then there was thunder," says table two.', 'thunder'],
    [(t) => t.feast > 3, 'King pays for the whole hall', 'Every guest had the same salad and nobody complained. The royal purse is said to be a little flat today.', 'feast'],
    [(t) => t.links > 2, 'Where do these sausages come from?', '"From deep inside," says the chef, and winks. The hall is booked out for weeks.', 'hotdog'],
    [(t) => t.fried > 2, 'Massage chair gets shocking reviews', '"It takes your breath away," says the operator. Three guests were so relaxed that nobody has seen them since.', 'chair'],
    [(t) => t.fried > 0, 'Fair goes dark, smells of dinner', 'All lamps went out for three seconds. "A small problem with the massage chair," says the chef, and asks who is hungry.', 'thighs'],
    [(t) => t.rocket > 0, 'Best fireworks in years, one guest missing', '"They stood right next to me," says a friend. "Then it went boom, and everybody looked up."', 'fireworks'],
    [(t) => t.parade > 0, 'Eleven clowns in one car, one guest fewer', 'Everybody saw the clowns. Nobody saw who left the table. The chef says that these two things have nothing to do with each other.', 'parade'],
    [(t) => t.peeled > 2, 'Beauty booth takes years off your face', '"And then the face," adds a customer who does not want to be drawn. Three guests went home without saying who they were.', 'facial'],
    [(t) => t.peeled > 0, 'New dish looks back at our critic', '"Crisp around the eyes. It reminded me of somebody," the review says, "but I cannot put a name to the face."', 'crispy'],
    [(t) => t.brainy > 0, 'Guest eats brain, feels smarter', '"I had an empty feeling up here all evening," says the guest. "Now it is gone." The hat still sits a little crooked.', 'thought'],
    [(t) => t.trance > 0, 'Hypnotist loses volunteer', '"Walk to the big chair," said the voice. Nobody remembers what happened after that, and one guest remembers nothing at all.', 'trance'],
    [(t) => t.scooped > 1, 'Mind reader finds nothing in there', '"Completely empty," says the famous mind reader. More and more visitors leave the booth with a smile and a plaster on their head.', 'mind'],
    [(t) => t.scooped > 0, 'Smiling guest praises everything', 'They ate, they paid, they said "duh". Critics call it the best review of the year.', 'blank'],
    [(t) => t.hung > 1, 'Chains rattle under the old castle', 'Neighbours hear it every night, and something that drips. The chef says it is the plumbing.', 'cellar'],
    [(t) => t.hotline > 0, 'Rooster has police on speed dial', '"They let me wait in line. Me!" he crows. The officers found a tidy kitchen and a very upset bird.', 'hotline'],
    [(t) => t.cases > 0, 'Hostile takeover in local kitchen', 'A briefcase changed hands and nobody signed anything. "Strictly business," says the chef, and counts again.', 'takeover'],
    [(t) => t.loot > 0, 'Raccoon spotted in fancy hat', 'It refused to say where it got it. Neighbours call it the best dressed animal in the street.', 'raccoon'],
    [(t) => t.washed > 0, 'Sea returns lost hats, wants no questions', 'Three caps and an antler came ashore this morning. The tide left the diner spotless.', 'tide'],
    [(t) => t.loved > 0, 'Guest proposes to chef over dinner', 'The chef said: "Next, please." The heart is broken, but the bill was paid twice.', 'cupid'],
    [(t) => t.dark > 0, 'Lights out, one guest fewer', 'When the lamps came back, a chair was empty. The electrician finds this normal.', 'blackout'],
    [(t) => t.floated > 0, 'Gravity takes a short break', 'Plates, chairs and at least one sleeping guest were seen floating by. Nobody asked where to.', 'zero'],
    [(t) => t.party > 0, 'Whole town out of breath after disco night', 'Everybody danced, nobody remembers a thing. "Exactly how we like it," says the chef.', 'disco'],
    [(t) => t.cart > 0, 'Room service, but there are no rooms', 'A covered cart crosses the diner every evening. Guests find it charming and ask no questions.', 'cart'],
    [(t) => t.fined > 1.5, 'Inspector finds dinner on the floor', '"It fell down a moment ago," said the chef. The inspector wrote that down as well.', 'inspector'],
    [(t) => t.spotless > 0, 'Health office: cleanest kitchen in town', 'Not a crumb out of place. The inspector took a photo of the floor and wants to show it to everybody.', 'inspector'],
    [(t) => t.woke > 0, 'Guest wakes up in odd place', '"I only went to wash my hands," they told us. The headache is expected to pass.', 'stall'],
    [(t) => t.clang > 0, 'Helmet saves officer from falling cutlery', 'It fell sideways, and rather fast. The kitchen promises to tidy its shelves.', 'police'],
    [(t) => t.dizzy > 0, 'Officer dizzy after visit, praises food', 'They remember stars, birds and a lovely smell. The inspection was a full success.', 'police'],
    [(t) => t.escaped > 0, 'Witness: "The chef had a knife!"', '"It is a kitchen," replied the chef. The police consider the matter closed. For now.', 'throw'],
  ],
  [
    [(t, s) => !s.served, 'New diner forgets to serve food', 'Guests report nice chairs and nothing else. One of them ate the menu.', 'job'],
    [(t) => t.slow > 1, 'Guests grow old waiting for dinner', 'Several left hungry. One claims to have seen the seasons change through the window.', 'job'],
    [(t) => t.wrong > 2, 'Chef offers everything except the order', '"No, the other one," said the guests, again and again. The chef now writes things down.', 'rainbow'],
    [(t, s) => !s.won, 'Diner opens, wallets stay closed', 'The food is fine, there was just not much of it. Better luck tonight.', 'job'],
  ],
  [
    [(t) => t.best >= 8, 'Record: nobody complained all evening', 'Guest after guest went home smiling. Reporters are still looking for the catch.', 'streak'],
    [(t) => t.happy >= 4, 'Happy hour lasts eighteen seconds', 'Guests ate faster than they could read the menu. The soda machine needs a holiday.', 'happy'],
    [(t) => t.cakes > 1, 'Free cake makes town forget everything', '"There was something I wanted to report," says a guest with cream on the nose, "but it was very good cake."', 'ware:cake'],
    [(t) => t.chats >= 4, 'Chef praised for charming small talk', '"We talked about hats. I never saw what happened behind me," says a delighted guest.', 'boar'],
    [(t) => !t.gone.some(Boolean), 'Local diner suspiciously normal', 'Nothing but salads all evening. Two reporters who hid in the bushes went home disappointed.', 'rainbow'],
    [(t) => t.gone[0] > 1, 'Boars keep missing the last bus', 'The driver waited, the seats stayed empty. The diner next door had a wonderful night.', 'boar'],
    [(t) => t.gone[1] > 1, 'Deer crossing quieter than usual', 'Drivers are delighted. The burger of the week, meanwhile, is sold out.', 'deer'],
    [(t) => t.gone[2] > 1, 'Octo choir sixteen arms short', 'Rehearsals are cancelled. The conductor was last seen ordering takoyaki.', 'octo'],
    [(t) => t.gone[4] > 1, 'Stock market sleeps in', 'Nobody crowed, so nobody got up, so nobody lost any money. Experts call it the best day in years.', 'chick'],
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
  [(t) => t.gone[4] > 0, 'To let: corner office. The owner went out for lunch and stayed.'],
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
