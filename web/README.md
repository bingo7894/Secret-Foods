# Bite & Hide: web version

Browser port of the Godot game in this repo, with 2-player co-op. Uses the same `.glb` files from `../assets/models`.

```
cd web
npm install
npm start        # builds, then serves http://localhost:8080 (set PORT to change)
npm run dev      # same, but rebuilds whenever the page is loaded
npm test
node tests/bot.js 16 7   # balance: a bot plays level 7 sixteen times at three speeds (no numbers: every level)
```

## Levels

Ten levels in three places replace the five nights. One star opens the next level. Progress and finished lessons are
kept in the browser (`localStorage`); `?levels=all` opens every level for testing.

| # | Name | Map | New | Stars |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Opening Night | Roadside diner, closed off | cooking, bonking, processor, cleaning up | 80 / 200 / 320 |
| 2 | Quiet, Please | same | restroom stall, deer | 150 / 320 / 500 |
| 3 | Fizz Rush | same, third table and second grill | chili soda | 160 / 360 / 560 |
| 4 | Back Alley | the alley opens | alley and dumpster, throwing | 200 / 420 / 660 |
| 5 | Boar Disco | same | radio | 200 / 420 / 640 |
| 6 | Low Tide | Seaside grill, split kitchen | laundry chute, Octo-folk | 180 / 360 / 480 |
| 7 | Date Night | same | couples, wet floor sign | 180 / 380 / 540 |
| 8 | Rude Awakening | same | spitters and shovers | 180 / 360 / 580 |
| 9 | Belt Up | Moon base | one-way belt | 220 / 440 / 680 |
| 10 | Full Moon | same | everything at once, four guests | 260 / 520 / 850 |

A level starts with a card that shows what is new. Then comes a short lesson with the clock
stopped (for 90 s at most) and suspicion held below 60, once per player ("Show lessons again" on the level board brings them back).

**To add or change a level** edit the table in `shared/levels.js`; every number is explained at the top of that file.
Maps are plain data in `shared/world.js`. A new item needs a text in `NEWS` (`public/cards.js`) and, for a lesson, an
entry in `LESSONS` in both `shared/sim.js` (when it is done) and `public/main.js` (what it says). Then run the bot:
star goals were set with it, not with people, so expect to adjust them after real playtests.

## Putting it online

`npm run build` writes `dist/`, about 560 KB in total. Every link in it is relative.

- **Solo and shared keyboard:** upload `dist/` to any static host (itch.io, GitHub Pages, Netlify). The online room
  buttons hide themselves when there is no co-op server.
- **With online rooms, one host:** any Node service that supports WebSockets. Deploy the **whole repo**, build with
  `npm --prefix web install && npm --prefix web run build`, start with `node web/server.js`. Rooms live in memory, so run one instance.
- **With online rooms, static host plus server:** run `server.js` somewhere, then build with
  `COOP_SERVER=https://that-host npm run build` and upload `dist/`.

## Playing together

- **One keyboard:** "Share this keyboard". P1: WASD, E, Space, Q. P2: arrows, Enter, Right Shift, `/`.
- **Online:** "Create online room", then send the 4-letter code or the invite link. Phones get touch controls.
  On the same Wi-Fi, open the `same network` address that `npm start` prints (allow Node through the firewall).

## Code

| File | What |
| :--- | :--- |
| `shared/sim.js` | All game rules, ported from `scripts/*.gd`. Runs in the browser, on the server and in tests |
| `shared/levels.js` | The ten levels: map, guests, timing, star goals, lessons |
| `shared/world.js` | The four maps as data, collision, line of sight, walking routes |
| `server.js` | Serves `dist/` and runs the authoritative co-op rooms (WebSocket) |
| `build.mjs`, `public/models.js` | Bundling, and packing all `.glb` files into one small download |
| `public/main.js`, `game.js`, `input.js`, `audio.js` | Menus, lessons and HUD, online client with movement prediction, controls, synthesised sound |
| `public/cards.js`, `progress.js` | Pictures and texts of the opening cards, saved stars |
| `public/view.js` | Characters, items, labels, camera and effects for one snapshot. No game rules |
| `public/diner.js`, `surfaces.js`, `octo.js`, `neon.js`, `fx.js` | The set, painted textures and materials, the Octo-folk model, the logo lettering, particles and post effects |

Rules are a copy, not shared code: a balance change in the GDScript must also be made in `shared/sim.js`.

## Picture quality

Textures are painted in code at load. While loading, the game times a few frames and picks a resolution and quality
that fit; if play still drops below 48 fps it first draws fewer pixels, then steps quality down. Force a level with
`?q=2` (best), `?q=1` or `?q=0` (no post effects). `?debug` exposes the running game as `window.bh`.
The system's reduced-motion setting turns off camera shake, sway and hit-stop.

House style: clean flat colour, big shapes, soft bevels, no grain. Characters are drawn 1.2x their collision size.

## Rules the Godot build does not have yet

From the approved list in Section 8 of the master brief:

- **Phase B:** hidden bodies wake after 25 to 30 s, a snooze bonk adds 15 s once, a tossed item stuns a fleeing witness for 2 s.
- **Phase C, species:** boars drag at 0.55x and give two pieces of meat, deer see 4.2 m and glance around in the restroom,
  Octo-folk leave two puddles and order Takoyaki for $85.
- **Couples and rude guests:** a guest whose date is gone for about 20 s goes looking, once. Spitters leave puddles that
  slow chefs, shovers knock them over. The brief puts rude guests after the police (C1 to C3), but the police wait for an
  answer to 9.1, so they came first. There are no police, Regular Customer or Rhino yet.
- **Laundry chute:** part of the beach map instead of a shop item.

Where the brief is silent: the wake-up clock belongs to the body and pauses while it is out of a hiding spot (Section 9.4
is still open), it does not run during lessons, and Octo-folk drop no evidence item. Nothing else from Section 9 is built.

Changed for balance, all per level in `shared/levels.js` unless noted:

- A guest must keep evidence in sight for 0.75 to 1.5 s before it sinks in, then freezes for 0.9 s (`sim.js`) before running.
- A witness who escapes costs 20 to 40 suspicion instead of always 40.
- For 6 to 14 s after a bonk no other guest leaves the table for a break or a date.
- Only one guest at a time uses the restroom or the smoking spot by themselves; soda and radio can still send a second one.
- Tables stand 0.8 m further south than in the brief, so a body can be dragged past seated guests.
- Nothing can be picked up or dropped through a wall.
## Other differences from the Godot build

- Soft look without the brown outline, an early-evening street set and a neon sign. The Godot art is unchanged.
- Panicking witnesses walk around booths. In Godot they can get pinned against one and never escape.
- A lesson always has the guest it needs: if they leave or get away, another one comes.
- Vision cones are drawn cut off at walls, matching what aliens can really see.
- Invisible edges stop chefs from walking off the map.
