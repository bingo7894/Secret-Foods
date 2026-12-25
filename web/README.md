# Bite & Hide: web version

Browser port of the Godot game in this repo, for one to four chefs, on computers and phones. Rooms and furniture come from `../assets/models`, the
cast, the food and the kitchen tools from `models/` (see "Models" below).

```
cd web
npm install
npm start        # builds, then serves http://localhost:8080 (set PORT to change)
npm run dev      # same, but rebuilds whenever the page is loaded
npm test
node tests/bot.js 16 7   # balance: a bot plays level 7 sixteen times at three speeds (no numbers: every level)
```

## A shift

The set falls out of the sky piece by piece and puts itself together: floor, walls, kitchen, tables, then the chefs. About 4 s the
first time, 2 s when the level was seen before; any key, tap or gamepad button lets it stand at once. With reduced motion it is
simply there.

1. **Card.** Shows what is new, the menu with the ingredients of every dish, and the star goals.
2. **Prep, 25 to 30 s.** No guests yet: chop vegetables and build plates. Press Use at the sign beside the door to open.
   Seconds that are left over are added to the shift (not on levels that still have lessons to teach). The doors open by
   themselves when the time is up.
3. **Shift.** About two orders out of three are salads and need no meat. The rest need a guest of the right kind.

| Key (one chef, or P1) | P2 on the same keyboard | Gamepad (Xbox names) | What |
| :--- | :--- | :--- | :--- |
| WASD | arrows | left stick, cross | walk |
| E | Enter | A | use: grab, put down, serve, drag, hide |
| Space, **hold** then let go | Right Shift | X, RT | raise the knife (0.55 s), strike |
| Space, tap | Right Shift | X, RT | mop up goo and spit, snooze a body that is about to wake |
| Q, tap or **hold** | `/` | B | toss what you hold: a tap throws it close by, holding aims further, full reach after 1 s |
| F | `.` | Y | use the item on top of the pocket, also with full hands |
| R | `,` | RB, LB | switch to the next (or the previous) item |

**Only the dish on the ticket can be served.** With any other plate the guest shakes their head, loses 3 s of
patience, and the plate stays in the chef's hands. The order of a guest who wants what the chef carries lights up. Only the Howler eats any finished plate.

Letting go before the knife is up does nothing. Chefs walk slower with the knife raised. Esc or P pauses (online the shift goes
on behind the panel).

**Throwing** (`shared/toss.js`). A curve and a ring on the floor show where a thing will come down; chefs walk at 60% while they aim. The
ring is drawn a little towards friends, fleeing witnesses, helmets, and free boards, grills and counters, and the throw always lands where
the ring was. A friend with empty hands catches it. A friend with a plate that has a use for it gets it on the plate: *NICE CATCH!*
Anybody else, also somebody who drags a body, is dazed for 1 s and keeps what they hold; nothing can hit them again for 2 s.

**Gamepad** (standard layout): prompts change to the names on an Xbox, PlayStation or Nintendo pad as soon as it is used. Start pauses,
Select shows the keys. All menus work with it too, except typing a room code. When a pad loses its connection the shift pauses, and the
next pad that presses a button takes over.

| Dish | Parts, in any order | Price |
| :--- | :--- | :--- |
| Garden Salad | lettuce, tomato | $35 |
| Crunch Salad | lettuce, carrot | $40 |
| Rainbow Salad | lettuce, tomato, carrot | $55 |
| Boar Burger | bun, grilled boar, lettuce | $80 |
| Venison Burger | bun, grilled venison, tomato | $90 |
| Takoyaki Plate | grilled octo, lettuce, carrot | $105 |
| Boar Hot Dog | bun, grilled links of a boar, tomato | $125 |
| Hunter Platter | grilled links of a deer, lettuce, carrot | $135 |
| Ink Noodles | what is inside an octo, tomato, carrot | $150 |
| Thunder Thighs | crispy thigh of anybody, lettuce, carrot | $115 |
| CEO Burger | bun, grilled chicken, carrot | $100 |
| Crispy Face | grilled face of anybody, lettuce, tomato | $120 |
| Food for Thought | fried brain of anybody, tomato, carrot | $130 |
| Officer Special | grilled officer; nobody orders it, everybody takes it | $90 |

Vegetables: crate, chop board (stay there), plate. Meat: processor, chop board, grill, plate. A plate can be carried to the
grill to collect the meat. Wrong plates go into the incinerator.

Nobody orders their own kind: a boar never asks for a Boar Burger, and every order for meat needs another guest who can become it.

**The chicken businessman** (levels 4 to 10, `shared/rooster.js`) pays 25% more, waits 20% less and walks faster than the others. While he
is on the phone he hardly looks around, and he always is when he leaves the table. Where there is police he calls them on the spot
when he has seen too much; throw something at him before they answer. His briefcase is evidence: burn it, or cut it open on a chop
board for $40.

## Hooks and rides

Some levels have another way to end a guest. Each leads to a dish of its own and is shown in a close look for whoever does it. There is no
blood: what comes out has the colour of the species.

- **The hook** (levels 11 to 13, `public/butcher.js`). The cellar has one or two posts. Drag a body there and press Use to hang it up: it
  never wakes and never gets away. Use with empty hands opens the belly and pulls out what they are stuffed with. Only the skin is
  left on the hook; take it down with Use and the processor still makes the usual meat of it.
- **The massage chair** (level 14, `shared/rides.js`, `public/zap.js`). A ride: guests leave the table for a free massage, or a body is
  strapped in. One pull at the lever and it runs by itself for a few seconds. Then both thighs come off, done and crispy, and the
  rest falls to ash. The meat may be from anybody, so any guest will do.
- **The free facial** (level 15, `public/facial.js`, `public/skin.js`). The mask comes down on whoever sits in the booth and takes the
  whole face along. The face goes on the grill. The rest never wakes up, but every guest who sees it screams: hide it, grind it, or give
  it a ride in the massage chair.
- **The mind reader** (level 16, `public/mind.js`). Clamps, a saw around the skull, a plunger, and the brain comes out. It goes on the
  grill. The guest gets the lid back on with a few staples and returns to the table: sees nothing, misses nobody, and eats and pays for
  any dish. Somebody whose face is gone can lose the brain as well.

Dishes from rides take turns, the newest one first. Whoever waits for such a dish never sits down on the ride that makes it, so there is
always somebody else to take it from.

**To add a ride:** an entry in `RIDES` in `shared/rides.js` (time, item, pieces, what is left, words, sounds), the station in `KINDS` in
`shared/world.js`, the dish in `shared/food.js`, and an act in `public/rides.js`: its moving parts, and what it does to the body at every
moment. Orders, guests who walk there, the bot, the robot and the close look then work by themselves.

## Surprises and dares

Every level has a surprise of its own. A banner announces it three seconds ahead, then a bar shows how long it lasts.

| Level | Surprise | What it does |
| :--- | :--- | :--- |
| all | Happy streak | from the third happy guest in a row +$5 per guest, up to +$25. A slow order or a scream ends it |
| 2, 10 | Blackout, 10 s, twice | guests see 35% as far; somebody at a table can be knocked out |
| 3 | Happy hour, 18 s, twice | dishes pay x1.5, guests come faster, the soda machine is full again |
| 4 | Trash raccoon | carries off the closest thing on the floor, evidence or dinner. Begs at the tables when there is nothing. The knife key shoos it |
| 5 | Disco fever, 8 s | everybody dances, nobody looks, officers included. Once per shift and after every fourth happy guest in a row |
| 6 | High tide, 10 s, three times | washes goo and evidence away, carries food out of the door, wakes bodies in the water twice as fast |
| 7 | Cupid, 12 s, three times | a guest pays double but stares at the closest chef |
| 8 | Food critic | sees 25% further, waits 25% less, wants a Rainbow Salad. Five stars: +$100, bad review: -$60 |
| 9 | Zero gravity, 10 s, three times | bodies weigh nothing, throws fly far, the belt stands still |
| 10 | The Howler | a guest becomes a monster that eats any three plates (+$150) and makes the others impatient until then |
| 11, 13 | Thunderstorm, 15 s, three times | with every clap of thunder all guests cover their eyes for 2.4 s |
| 12, 13 | The king's feast, 20 s, twice | every salad order becomes a Rainbow Salad and pays x1.5 |
| 13 | Castle ghost, 16 s, three times | floats from guest to guest; whoever it says BOO to is petrified for 5 s |
| 14 | Fireworks, 9 s, three times | all guests look up and see nothing down here. Police and inspector are on duty |
| 15 | Clown parade, 12 s, three times | all guests stop and stare at the car in the street; somebody at a table can be knocked out behind their backs |
| 16 | Hypnosis, 10 s, three times | nobody sees anything or loses patience, and one or two walk to a ride by themselves |

**Dares:** two small goals per level plus a hidden golden duck. Each pays $100 into the savings the first time, if the shift is not
raided. They are on the opening card, as three marks under the takings, on the pause panel, and on the level board.

Rules are in `shared/twists.js` and `shared/raccoon.js`; which level has what is in `shared/levels.js`. In the browser console,
`?debug` lets you start one at once: `bh.startTwist(bh.game.sim, 'tide')`.

## Between two shifts

**The Daily Crumb** tells the story of the shift that just ended: a cooked officer, a rude guest who is gone, a witness who got
away, too few meals. Headlines, small ads and what they react to are a table in `public/paper.js`; the first group with a
match wins, so the wildest thing that happened makes the front page.

**The night shop** is a place, not a menu. After a shift that was not raided "To the night shop" leads there: the chefs walk in,
stand in front of something to read what it does and buy it with Use. The arrow on the right leads on to the next level. It can be
skipped, and it also opens from the level board. The takings of every shift that was not raided go into the savings, also when it
was too little for a star.

| Yours for good | Price | From level | What it does |
| :--- | :--- | :--- | :--- |
| Sharper Knife | $350 |  | Chop meat and vegetables twice as fast. |
| Bigger Soda Tank | $450 | 3 | Five cans of chili soda per shift instead of three. |
| Overclocked Processor | $500 |  | Meat in half the time. It roars, so guests nearby turn their heads to the kitchen. |
| Running Shoes | $600 |  | Walk 12% faster. Spit on the floor no longer slows you down. |
| Tip Jar | $650 |  | Every happy guest drops in $5 more. |
| Strong Gloves | $800 | 2 | Bodies feel lighter: drag them almost at walking speed. |
| Goose Pillow | $950 | 2 | Whoever you hide sleeps 15 seconds longer. |
| Police Scanner | $1000 | 5 | You hear them coming: the police need twice as long to arrive. |

| Big machines, yours for good | Price | From level | What it does |
| :--- | :--- | :--- | :--- |
| Smart Grill | $700 |  | Cooks in half the time and never burns the meat. |
| Turbo Mop | $900 |  | One wipe and the goo is gone. |
| Room Service Cart | $1600 | 2 | Parked in the restroom. Under the cloth nobody sees the body, and you walk at full speed. Do not bump into a table! |
| Chef Bot | $2400 | 2 | A chef of steel who works on its own: chops, grills, serves, hunts, hides and mops. It stays out of your way. |

| For the next shift, one of each | Price | From level | What it does |
| :--- | :--- | :--- | :--- |
| Strong Coffee | $60 |  | Everybody in the kitchen walks 10% faster for one shift. |
| Soft Music | $80 |  | Guests wait 25% longer for their food. |
| Slow Clock | $80 |  | The shift lasts 25 seconds longer. |
| Flyers | $90 | 2 | Spread the word: one more guest at a time. For quick chefs! |
| Candlelight | $110 | 2 | So romantic, so dark: guests see 20% less far. |
| Space Lawyer | $180 | 3 | The first time suspicion hits 100%, they talk it down to 50%. |

| To carry and use once, three of each at most | Price | From level | What it does |
| :--- | :--- | :--- | :--- |
| Cake on the House | $30 |  | Hand it to a guest beside you: all their patience is back, and they forget what they saw. |
| Squeaky Toy | $35 | 2 | Goes flying. Everybody nearby stares at it for 6 seconds. |
| Police Donut | $45 | 5 | Goes flying. An officer cannot resist and munches for 8 seconds. |
| Smoke Bomb | $50 | 2 | Goes flying. For 6 seconds nobody sees through the cloud. |
| Sparkle Bomb | $55 | 2 | Goes flying. Goo, spit and lost hats around it are gone at once. |
| Party Disguise | $70 | 3 | For a body beside you or in your hands: for 25 seconds it is just a guest who had too much fun. |

- **Tools** can be put away and taken out again at their stand.
- **Treats** work by themselves during the next shift.
- **Gadgets** are in the chef's **pocket**. One key switches between them, one uses the one on top, hands full or not. The bar at the lower
  right shows the pocket; on a phone the item button does. Chefs at one screen share one bag, each with their own choice on top.
- Online, each player pays for their own things. Tools work for everybody, gadgets stay with the chef who bought them. The way out
  opens when everybody is ready.
- **The cart:** Use puts the body in tow under the cloth. The cart can be left standing and picked up again. The wake clock runs,
  and pushing it into a table for 0.16 s takes the cloth off; the cart is then back after 9 s, otherwise after 3 s.
- **Chef Bot** plays by the same rules as a person (`shared/robot.js`, its brain is `shared/cook.js`, the same one that plays the
  tests). It leaves alone what a chef is about to use, stops witnesses, helps with heavy bodies and picks up food before the inspector
  sees it. The pause panel sets its orders: everything, only the food, or only what nobody may see. It does not make stars dearer.
- Names, prices and texts are in `shared/gear.js`, the shop itself is in `shared/market.js`, what gadgets do in
  `shared/gadgets.js`. Star goals were set without anything from the shop.
- With `?levels=all` everything in the shop is free and none of it is saved.

## Levels

Sixteen levels in five places replace the five nights. One star opens the next level, less means playing it again. Progress and finished lessons are
kept in the browser (`localStorage`); `?levels=all` opens every level for testing. `RULES` in `public/progress.js` goes up
when old results can no longer be compared: best cash and lessons then start over, stars stay.

| # | Name | Map | New | Stars |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Opening Night | Roadside diner, closed off | prep, salads, the knife, burgers, cleaning up | 170 / 390 / 680 |
| 2 | Quiet, Please | same | restroom stall, deer, carrots | 190 / 430 / 720 |
| 3 | Fizz Rush | same, third table, second grill and board | chili soda, Rainbow Salad | 260 / 600 / 1080 |
| 4 | Back Alley | the alley opens | alley and dumpster, throwing | 290 / 680 / 1110 |
| 5 | Boar Disco | same | radio, police | 260 / 650 / 1160 |
| 6 | Low Tide | Seaside grill, split kitchen | laundry chute, Octo-folk | 240 / 520 / 860 |
| 7 | Date Night | same | couples, wet floor sign | 200 / 470 / 720 |
| 8 | Rude Awakening | same | spitters and shovers, no police | 220 / 480 / 820 |
| 9 | Belt Up | Moon base | one-way belt, officers can be cooked | 290 / 630 / 1030 |
| 10 | Full Moon | same | everything at once, five guests | 310 / 650 / 1200 |
| 11 | Down Below | Old castle with a sunken cellar | the hook, Boar Hot Dog | 240 / 540 / 940 |
| 12 | Royal Appetite | same | a second hook, Hunter Platter | 310 / 680 / 1220 |
| 13 | Midnight Feast | same, fifth table | Ink Noodles, stuffed officers | 330 / 760 / 1400 |
| 14 | Shock Therapy | Midnight fair | the massage chair, Thunder Thighs | 280 / 620 / 1100 |
| 15 | Face Value | same, fifth table | the free facial, Crispy Face | 280 / 600 / 1000 |
| 16 | Open Minded | same | the mind reader, Food for Thought, guests without a brain | 300 / 600 / 1100 |

New things are taught in short lessons with the clock stopped (for 90 s at most) and suspicion held below 60, once per
player ("Show lessons again" on the level board brings them back).

**To add or change a level** edit the table in `shared/levels.js`; every number is explained at the top of that file.
Maps are plain data in `shared/world.js`, dishes and their parts are in `shared/food.js`. A new item needs a text in `NEWS`
(`public/cards.js`) and, for a lesson, an entry in `LESSONS` in both `shared/sim.js` (when it is done) and
`public/main.js` (what it says). Then run the bot: star goals were set with it, not with people, so expect to adjust them
after real playtests.

## Putting it online

`npm run build` writes `dist/`, about 1.3 MB in total. Every link in it is relative.

- **Solo and one screen:** upload `dist/` to any static host (itch.io, GitHub Pages, Netlify). The online room
  buttons hide themselves when there is no co-op server.
- **With online rooms, one host:** any Node service that supports WebSockets. Deploy the **whole repo**, build with
  `npm --prefix web install && npm --prefix web run build`, start with `node web/server.js`. Rooms live in memory, so run one instance.
- **With online rooms, static host plus server:** run `server.js` somewhere, then build with
  `COOP_SERVER=https://that-host npm run build` and upload `dist/`.

## Playing together

One to four chefs, each with a colour, a face and a ring of their own.

- **One screen:** "Play together here" opens "Who is cooking?". Everybody presses their Use key to join: two fit on one keyboard, the
  others need gamepads. The same key once more starts, the toss key leaves.
- **Online:** "Create online room", then let the others scan the QR code, send the invite link or tell them the 4-letter code. Somebody can
  still walk in during a shift. A page that loses its connection tries three times to walk back in.
- **On the same Wi-Fi:** the QR code of a room made on `localhost` already holds the address of this computer. Allow Node through the firewall.
- **Star goals** grow with the crew: x1.5 for two, x1.9 for three, x2.2 for four. More guests wait for food at the same time, too.
  Whoever joins late does not make the stars dearer.
- **The first kitchens** get a second chop board, plating counter and grill for two or more chefs.
- **Characters are solid** (`shared/crowd.js`). Chefs push each other, guests on their feet give way a little, an officer never does.
  Whoever is stuck for about half a second squeezes past, so nobody can block a door for good.
- **Team drag:** another chef takes the other end of a dragged body with Use. Together they walk at full speed.
- **Small talk:** Use beside a guest at a table, with empty hands. They look at that chef for 5 s, once per guest. Works alone, too.

## On a phone

- The left thumb steers: the stick appears where it touches down. On the right are Use, Knife, Toss, the item on top of the pocket and the
  arrows that switch it.
- Sideways the kitchen is biggest, upright works too. Tickets are one line each, and names of stations only show close to the chef.
- The first tap on Play asks for the full screen and keeps the screen awake. iPhones do not let web pages go full screen: one swipe folds
  the address bar away, and "Add to Home Screen" removes it for good (`public/app.webmanifest`). A link opened inside LINE moves on to
  the real browser by itself.
- With one phone each, use an online room. Several chefs on one phone need gamepads.

## Code

| File | What |
| :--- | :--- |
| `shared/sim.js` | The game rules. Run in the browser, on the server and in tests |
| `shared/food.js` | Items, plates, recipes and what differs between species |
| `shared/toss.js` | Throwing: aim, the ring, who catches and who is hit |
| `shared/rides.js` | Machines that guests sit down in |
| `shared/police.js`, `inspector.js` | Sirens, officers, radio calls; the health inspector |
| `shared/minds.js` | What guests make of what they see |
| `shared/gear.js`, `market.js`, `gadgets.js` | What the night shop sells, the shop itself, and the things that are used by hand |
| `shared/twists.js`, `raccoon.js` | The surprises, streak, small talk and dares |
| `shared/crowd.js` | Solid characters: who pushes whom, and squeezing past |
| `shared/cook.js`, `robot.js` | The brain that plays the game by itself; Chef Bot, who uses it |
| `shared/levels.js` | The levels: map, guests, menu, timing, star goals, lessons |
| `shared/world.js` | The maps and the shop as data, collision, line of sight, walking routes |
| `server.js` | Serves `dist/` and runs the authoritative co-op rooms (WebSocket) |
| `build.mjs`, `public/models.js` | Bundling, and packing all `.glb` files into one small download |
| `public/main.js`, `game.js`, `input.js`, `audio.js` | Menus, lessons and HUD, online client with movement prediction, controls, synthesised sound |
| `public/cards.js`, `progress.js` | Pictures and texts of the opening cards; saved stars, dares, savings and gear |
| `public/phone.js`, `qr.js` | Full screen, screen lock and hints for phones; the QR code of the invite |
| `public/paper.js` | The morning paper |
| `public/view.js` | Characters, items, labels, camera and effects for one snapshot. No game rules |
| `public/twists.js` | How the surprises look: darkness, disco floor, the sea, floating, raccoon and cupid |
| `public/puppet.js`, `larder.js`, `wares.js` | Character poses, written in code and blended; what food, plates and the things from the shop look like |
| `public/butcher.js`, `rides.js`, `zap.js`, `facial.js`, `skin.js`, `mind.js` | What the hook and the rides do to a guest, and the close look at it |
| `public/diner.js`, `castle.js`, `fair.js`, `machines.js`, `shapes.js` | The set of each place, the big machines, and the simple shapes they are made of |
| `public/surfaces.js`, `neon.js`, `fx.js` | Painted textures and materials, the logo lettering, particles and post effects |
| `tests/` | `*.test.js` run side by side; `bot.js` plays whole shifts, `kit.js` holds helpers |

The rules started as a copy of `scripts/*.gd` and have moved on since: the Godot build still has the old recipes.

## Models

Chefs, guests, the officer, food and kitchen tools are built by Python scripts, so every change can be repeated:

```
blender -b --factory-startup -P assets/blender/cast/build_cast.py -- [--only people,crew,things] [--sheet dir]
```

Run it from the repo root with Blender 5.3. It writes `web/models/*.glb` and `assets/blender/web_cast.blend` (for a look at the
result; changes made there by hand are lost at the next run). `.mcp.json` in the repo root connects Claude Code to a Blender
window that has the MCP add-on running; the scripts do not need it.

## Picture quality

Textures are painted in code at load. While loading, the game times a few frames and picks a resolution and quality
that fit; if play still drops below 48 fps it first draws fewer pixels, then steps quality down. Force a level with
`?q=2` (best), `?q=1` or `?q=0` (no post effects). `?debug` exposes the running game as `window.bh`.
The system's reduced-motion setting turns off camera shake, sway and hit-stop.

House style: clean flat colour, big shapes, soft bevels, no grain. Characters are drawn 1.2x their collision size.

## Rules the Godot build does not have yet

From the master brief, Section 8, and Sections 9.1 and 9.4 as approved by the owner on 2026-12-24:

- **Wake clock (9.4):** a body wakes 25 to 30 s after it was hidden for the first time. The clock never pauses or starts
  over: not while it is dragged, on the floor or hidden again. Its stars blink red for the last 5 s. A tap with the knife key then adds
  15 s, once per body. A body that wakes in somebody's hands knocks them down and runs.
- **Police, levels 5 to 7 (C1):** a siren, then one officer who walks a beat. Three seconds of evidence in view end the
  shift. A blow from outside their view makes them dizzy for 4 s and ends the call, once per visit. They are no body and
  leave no goo, but a guest who sees it costs 18.
- **Police, levels 9 and 10 (C2):** the first officer can be knocked out and cooked. Their radio must burn within 12 s. Later
  officers wear a helmet: the knife goes *CLANG!* and stops nothing, a tossed item stuns them for 2 s. If the evidence is
  still there afterwards, the three seconds start again. One officer always drops by halfway through.
- **Species:** boars drag at 0.55x and give two pieces of meat, deer see 4.2 m and glance around in the restroom,
  Octo-folk leave two puddles and no evidence item.
- **Couples and rude guests:** a guest whose date is gone for about 20 s goes looking, once. Spitters leave puddles that
  slow chefs, shovers knock them over. Rude guests are never on the same level as the police.
- **Health inspector** (`shared/inspector.js`, every level but the first). A guest who sees food on the floor may call one. After a
  warning of 10 s they walk through every room with a clipboard, except the cellar. Food in their cone drains the star bar, up to half a
  star per piece within 3 s and one star per visit; picking it up stops it, serving fills the bar again. Money for the shop is never
  touched. If they see a body, goo or a lost hat they run and call the police. They come twice per shift at most.
- **Shop and paper (8.6):** see "Between two shifts". The laundry chute is part of the beach map instead of a shop item.
- A tossed item stuns a fleeing witness for 2 s.

Not built, because the brief still waits for an answer: the Soap Trap and the Rhino (9.2), the Regular Customer (9.3).

How guests are directed (`wish`, `direct`, `arrive`, `nextOrder` and `sendOnBreak` in `sim.js`):

- Every level names how many guests should be **waiting for food** (`crowd`): one number for a chef who struggles, one for a chef
  who keeps up. Every served guest moves the shift towards one or the other, by how much patience they had left.
- The start is gentle, the last 40% is a rush, and it calms down while there is a mess to hide or the police are around.
- Somebody new comes within 2 s when nobody is waiting for food.
- **The restroom is for one.** Boars and Octo-folk stand at the urinal with their back to the room, then wash at the sink for two or three
  seconds (rude guests and every seventh skip that). Deer go straight to the sink. Whoever has to go while it is taken waits
  at the table, and the door says "Occupied!".
- Only one guest at a time leaves the table on their own. When meat is needed, it is one who can supply it, and they stay
  away for 10 to 14 s instead of 4.5 to 7 s. Soda and radio can still send a second one.
- **Nobody orders their own kind:** deer never want venison. So every order for meat needs another guest, and one who can supply it
  is let in even when enough others are waiting. In level 1 deer only come to eat, boars are the meat.
- Only one or two meat orders are open at a time (`meats` in the level table).
- For 7 to 14 s after a knock-out nobody else leaves the table.

How clever guests are (`shared/minds.js`, `brains` in the level table). Everything they do is announced, so there is time to
react. Each step includes the ones before it:

| Brains | Levels | What guests do |
| :--- | :--- | :--- |
| 1 | 1 to 3 | keep looking at the spot where something odd was, watch the chef and complain when the food takes long |
| 2 | 4 to 8 | get up to check what they saw ("What was that?"), go back to the table when a knife is raised beside them (+4%), miss a neighbour who has not come back after 22 s (+3%) |
| 3 | 9, 10 | go and look for that neighbour; a witness shouts to the others where to look |

On every level they pick the nicest free table: away from spit and from rude guests.

Changed for balance, all per level in `shared/levels.js` unless noted:

- A guest must keep evidence in sight for 0.75 to 1.5 s before it sinks in, then freezes for 1 s (`sim.js`) before running.
- A witness who escapes costs 20 to 40 suspicion instead of always 40.
- The maps have 21 to 26% more floor than they used to have. Tables stand far enough from the kitchen wall that a body can be dragged
  past seated guests.
- Nothing can be picked up or dropped through a wall.

## Other differences from the Godot build

- Soft look without the brown outline, new characters, food you can tell apart, a neon sign. The Godot art is unchanged.
- Panicking witnesses walk around booths. In Godot they can get pinned against one and never escape.
- A lesson always has the guest it needs: if they leave or get away, another one comes.
- Vision cones are drawn cut off at walls, matching what aliens can really see.
- Invisible edges stop chefs from walking off the map.
