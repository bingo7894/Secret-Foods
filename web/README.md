# Bite & Hide: web version

Browser port of the Godot game in this repo, with 2-player co-op. Uses the same `.glb` files from `../assets/models`.

```
cd web
npm install
npm start        # http://localhost:8080 (set PORT to change)
npm test
```

## Playing together

- **One keyboard:** "Share this keyboard". P1: WASD, E, Space, Q. P2: arrows, Enter, Right Shift, `/`.
- **Online:** "Create online room", then send the 4-letter code or the invite link. Phones get touch controls.
  - Same Wi-Fi: open the `same network` address that `npm start` prints (allow Node through the firewall).
  - Over the internet: host it on any Node service that supports WebSockets. Deploy the **whole repo**, build with
    `npm --prefix web install`, start with `node web/server.js`. Rooms live in memory, so run one instance.

## Code

| File | What |
| :--- | :--- |
| `shared/sim.js` | All game rules, ported from `scripts/*.gd`. Runs in the browser, on the server and in tests |
| `shared/world.js` | Map coordinates, walls, collision, line of sight |
| `server.js` | Static files and authoritative co-op rooms (WebSocket) |
| `public/main.js`, `game.js`, `input.js`, `audio.js` | Menus and HUD, online client with movement prediction, controls, synthesised sound |
| `public/view.js` | Characters, items, labels, camera and effects for one snapshot. No game rules |
| `public/diner.js`, `surfaces.js`, `neon.js`, `fx.js` | The set, generated textures and materials, the neon lettering, particles and post effects |

Rules are a copy, not shared code: a balance change in the GDScript must also be made in `shared/sim.js`.

## Picture quality

There are no texture files: surfaces are painted in code at load. Quality starts high and steps down by itself when
the frame rate stays under 42 fps. Force a level with `?q=2` (best), `?q=1` or `?q=0` (no post effects).
`?debug` exposes the running game as `window.bh`. The system's reduced-motion setting turns off camera shake, sway and hit-stop.

## Differences from the Godot build

- Soft PBR look without the brown outline, a dusk street set and a neon sign. The Godot art is unchanged.

- Panicking witnesses walk around booths. In Godot they can get pinned against one and never escape.
- The Night 1 tutorial sends a new diner if everyone leaves before you bonk one (it could stall before).
- Vision cones are drawn cut off at walls, matching what aliens can really see.
- Invisible edges stop chefs from walking off the map.
