# Bite & Hide: web version

Browser port of the Godot game in this repo, with 2-player co-op. Rooms and furniture come from `../assets/models`, the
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

1. **Card.** Shows what is new, the menu with the ingredients of every dish, and the star goals.
2. **Prep, 25 to 30 s.** No guests yet: chop vegetables and build plates. Press Use at the sign beside the door to open.
   Seconds that are left over are added to the shift (not on levels that still have lessons to teach). The doors open by
   themselves when the time is up.
3. **Shift.** About two orders out of three are salads and need no meat. The rest need a guest of the right kind.

| Key (one chef, or P1) | P2 on the same keyboard | What |
| :--- | :--- | :--- |
| WASD | arrows | walk |
| E | Enter | use: grab, put down, serve, drag, hide |
| Space, **hold** then let go | Right Shift | raise the knife (0.55 s), strike |
| Space, tap | Right Shift | mop up goo and spit, snooze a body that is about to wake |
| Q | `/` | toss what you hold |

Letting go before the knife is up does nothing. Chefs walk slower with the knife raised. Esc or P pauses (online the shift goes
on behind the panel).

**Gamepad** (standard layout; prompts change to the names on an Xbox, PlayStation or Nintendo pad as soon as it is used): left stick or
cross walks, A uses, X or a right shoulder button is the knife, B or Y tosses, Start pauses. All menus work with it too, except typing a room code.

| Dish | Parts, in any order | Price |
| :--- | :--- | :--- |
| Garden Salad | lettuce, tomato | $35 |
| Crunch Salad | lettuce, carrot | $40 |
| Rainbow Salad | lettuce, tomato, carrot | $55 |
| Boar Burger | bun, grilled boar, lettuce | $80 |
| Venison Burger | bun, grilled venison, tomato | $90 |
| Takoyaki Plate | grilled octo, lettuce, carrot | $105 |
| Officer Special | grilled officer; nobody orders it, everybody takes it | $90 |

Vegetables: crate, chop board (stay there), plate. Meat: processor, chop board, grill, plate. A plate can be carried to the
grill to collect the meat. Wrong plates go into the incinerator.

## Surprises and dares

Every level has a surprise of its own. A banner announces it three seconds ahead, then a bar shows how long it lasts.

| Level | Surprise | What it does |
| :--- | :--- | :--- |
| all | Happy streak | from the third happy guest in a row +$5 per guest, up to +$25. A slow order, a wrong dish or a scream ends it |
| 2, 10 | Blackout, 10 s, twice | guests see 35% as far; somebody at a table can be knocked out |
| 3 | Happy hour, 18 s, twice | dishes pay x1.5, guests come faster, the soda machine is full again |
| 4 | Trash raccoon | carries off the closest thing on the floor, evidence or dinner. Begs at the tables when there is nothing. The knife key shoos it |
| 5 | Disco fever, 8 s | everybody dances, nobody looks, officers included. Once per shift and after every fourth happy guest in a row |
| 6 | High tide, 10 s, three times | washes goo and evidence away, carries food out of the door, wakes bodies in the water twice as fast |
| 7 | Cupid, 12 s, three times | a guest pays double but stares at the closest chef |
| 8 | Food critic | sees 25% further, waits 25% less, wants a Rainbow Salad. Five stars: +$100, bad review: -$60 |
| 9 | Zero gravity, 10 s, three times | bodies weigh nothing, throws fly far, the belt stands still |
| 10 | The Howler | a guest becomes a monster that eats any three plates (+$150) and makes the others impatient until then |

**Dares:** two small goals per level plus a hidden golden duck. Each pays $100 into the savings the first time, if the shift is not
raided. They are on the opening card, as three marks under the takings, on the pause panel, and on the level board.

Rules are in `shared/twists.js` and `shared/raccoon.js`; which level has what is in `shared/levels.js`. In the browser console,
`?debug` lets you start one at once: `bh.startTwist(bh.game.sim, 'tide')`.

## Between two shifts

**The Daily Crumb** tells the story of the shift that just ended: a cooked officer, a rude guest who is gone, a witness who got
away, too few meals. Headlines, small ads and what they react to are a table in `public/paper.js`; the first group with a
match wins, so the wildest thing that happened makes the front page.

**The shop** opens from the level board and from the paper. The takings of every shift that was not raided go into the savings,
also when it was too little for a star. Players from before the shop start with the sum of their best takings.

| Gear | Price | What it does |
| :--- | :--- | :--- |
| Overclocked Processor | $500 | 1.1 s instead of 2.2 s. The roar makes seated guests within 6.5 m look at it for 1.6 s |
| Turbo Mop | $900 | goo is gone after one wipe |
| Room Service Cart | $1600 | parked in the restroom; a body under its cloth is invisible and does not slow the chef down |

- Gear is kept for good, can be put away, and counts from the next shift on. Online, both chefs use what either of them owns.
- **The cart:** Use puts the body in tow under the cloth. The cart can be left standing and picked up again. The wake clock runs,
  and pushing it into a table for 0.16 s takes the cloth off; the cart is then back after 9 s, otherwise after 3 s.
- Names, prices and texts are in `shared/gear.js`. The bot earns within about 8% of the same money with or without gear, so the
  star goals are the same for everybody.
- With `?levels=all` everything in the shop is free and none of it is saved.

## Levels

Ten levels in three places replace the five nights. One star opens the next level. Progress and finished lessons are
kept in the browser (`localStorage`); `?levels=all` opens every level for testing. `RULES` in `public/progress.js` goes up
when old results can no longer be compared: best cash and lessons then start over, stars stay.

| # | Name | Map | New | Stars |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Opening Night | Roadside diner, closed off | prep, salads, the knife, burgers, cleaning up | 170 / 380 / 590 |
| 2 | Quiet, Please | same | restroom stall, deer, carrots | 190 / 430 / 620 |
| 3 | Fizz Rush | same, third table, second grill and board | chili soda, Rainbow Salad | 260 / 600 / 980 |
| 4 | Back Alley | the alley opens | alley and dumpster, throwing | 280 / 620 / 1020 |
| 5 | Boar Disco | same | radio, police | 260 / 580 / 960 |
| 6 | Low Tide | Seaside grill, split kitchen | laundry chute, Octo-folk | 230 / 500 / 780 |
| 7 | Date Night | same | couples, wet floor sign | 200 / 440 / 720 |
| 8 | Rude Awakening | same | spitters and shovers, no police | 220 / 500 / 900 |
| 9 | Belt Up | Moon base | one-way belt, officers can be cooked | 280 / 600 / 980 |
| 10 | Full Moon | same | everything at once, five guests | 290 / 620 / 1000 |

New things are taught in short lessons with the clock stopped (for 90 s at most) and suspicion held below 60, once per
player ("Show lessons again" on the level board brings them back).

**To add or change a level** edit the table in `shared/levels.js`; every number is explained at the top of that file.
Maps are plain data in `shared/world.js`, dishes and their parts are in `shared/food.js`. A new item needs a text in `NEWS`
(`public/cards.js`) and, for a lesson, an entry in `LESSONS` in both `shared/sim.js` (when it is done) and
`public/main.js` (what it says). Then run the bot: star goals were set with it, not with people, so expect to adjust them
after real playtests.

## Putting it online

`npm run build` writes `dist/`, about 1.1 MB in total. Every link in it is relative.

- **Solo and shared keyboard:** upload `dist/` to any static host (itch.io, GitHub Pages, Netlify). The online room
  buttons hide themselves when there is no co-op server.
- **With online rooms, one host:** any Node service that supports WebSockets. Deploy the **whole repo**, build with
  `npm --prefix web install && npm --prefix web run build`, start with `node web/server.js`. Rooms live in memory, so run one instance.
- **With online rooms, static host plus server:** run `server.js` somewhere, then build with
  `COOP_SERVER=https://that-host npm run build` and upload `dist/`.

## Playing together

- **One screen:** "Two chefs here". P1: WASD, E, Space, Q. P2: arrows, Enter, Right Shift, `/`. With one gamepad, that is player 2
  beside the keyboard; with two, each player has one.
- **Team drag:** the second chef takes the other end of a dragged body with Use. Together they walk at full speed.
- **Small talk:** Use beside a guest at a table, with empty hands. They look at that chef for 5 s, once per guest. Works alone, too.
- **Online:** "Create online room", then send the 4-letter code or the invite link. Phones get touch controls.
  On the same Wi-Fi, open the `same network` address that `npm start` prints (allow Node through the firewall).

## Code

| File | What |
| :--- | :--- |
| `shared/sim.js` | The game rules. Run in the browser, on the server and in tests |
| `shared/food.js` | Items, plates, recipes and what differs between species |
| `shared/police.js` | Sirens, officers, radio calls |
| `shared/gear.js` | What the shop sells |
| `shared/twists.js`, `raccoon.js` | The surprises, streak, small talk and dares |
| `shared/levels.js` | The ten levels: map, guests, menu, timing, star goals, lessons |
| `shared/world.js` | The four maps as data, collision, line of sight, walking routes |
| `server.js` | Serves `dist/` and runs the authoritative co-op rooms (WebSocket) |
| `build.mjs`, `public/models.js` | Bundling, and packing all `.glb` files into one small download |
| `public/main.js`, `game.js`, `input.js`, `audio.js` | Menus, lessons and HUD, online client with movement prediction, controls, synthesised sound |
| `public/cards.js`, `progress.js` | Pictures and texts of the opening cards; saved stars, dares, savings and gear |
| `public/paper.js` | The morning paper |
| `public/view.js` | Characters, items, labels, camera and effects for one snapshot. No game rules |
| `public/twists.js` | How the surprises look: darkness, disco floor, the sea, floating, raccoon and cupid |
| `public/puppet.js`, `larder.js` | Character poses, written in code and blended; what food and plates look like |
| `public/diner.js`, `surfaces.js`, `neon.js`, `fx.js` | The set, painted textures and materials, the logo lettering, particles and post effects |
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
- **Shop and paper (8.6):** see "Between two shifts". The laundry chute is part of the beach map instead of a shop item.
- A tossed item stuns a fleeing witness for 2 s.

Not built, because the brief still waits for an answer: the Soap Trap and the Rhino (9.2), the Regular Customer (9.3).

How guests are directed (`direct`, `arrive`, `nextOrder` and `sendOnBreak` in `sim.js`):

- Somebody new comes within 2 s when nobody is waiting for food; otherwise the level sets the pace.
- Only one guest at a time leaves the table on their own. When meat is needed, it is one who can supply it, and they stay
  away for 10 to 14 s instead of 4.5 to 7 s. Soda and radio can still send a second one.
- Only one or two meat orders are open at a time (`meats` in the level table).
- For 7 to 14 s after a knock-out nobody else leaves the table.

Changed for balance, all per level in `shared/levels.js` unless noted:

- A guest must keep evidence in sight for 0.75 to 1.5 s before it sinks in, then freezes for 1 s (`sim.js`) before running.
- A witness who escapes costs 20 to 40 suspicion instead of always 40.
- Tables stand 0.8 m further south than in the brief, so a body can be dragged past seated guests.
- Nothing can be picked up or dropped through a wall.

## Other differences from the Godot build

- Soft look without the brown outline, new characters, food you can tell apart, a neon sign. The Godot art is unchanged.
- Panicking witnesses walk around booths. In Godot they can get pinned against one and never escape.
- A lesson always has the guest it needs: if they leave or get away, another one comes.
- Vision cones are drawn cut off at walls, matching what aliens can really see.
- Invisible edges stop chefs from walking off the map.
