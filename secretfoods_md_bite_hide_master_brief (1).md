# SecretFoods.md — Shared Multi-AI Master Brief for `Bite & Hide`

> **Purpose:** Single self-contained reference document so multiple AI tools and agents (Antigravity, Claude Code, Codex, Cursor, Windsurf, Gemini CLI, GitHub Copilot, and Web Chat AIs) share one exact, verified understanding of the game, architecture, coordinates, art pipeline, rules, and roadmap.
>
> **Active Workspace:** `C:\workspace\PlantGame`
> **Game Title:** **`Bite & Hide`** (Team17-style 3D Dark-Comedy Stealth Alien Diner)
> **Engine & 3D Stack:** **Godot 4.8** (`Forward Plus`, `1280×720`) + **Blender 5.3.1** (`.glb` pipeline)
> **Main Scene:** `res://scenes/main_diner.tscn`
> **Last Verified Baseline:** E2E test `PASS: true` (`exit code 0`) on Godot 4.8 headless.
> **Spec Lock Status:** Owner approved Checklist `#1–#24` (`#19ข` Soft PBR, `#22B` reactive police from Night 2+), plus the C3 Rhino details and C4 Rude Customers.

---

## 1. Critical AI Guardrails (Read First)

1. **Ignore Legacy Archived Game (`Sneeze & Grow`):**
   - `_archive_sneeze_grow/` and the 3 old folders inside `.agents/skills/sneeze-grow-*` belong to an **archived earlier plant-domino prototype** (`Sneeze & Grow`).
   - **Do NOT** base designs, code, or art on `Sneeze & Grow`, and **do NOT** modify or delete `_archive_sneeze_grow/`.
2. **Tone & Art Safety (Strictly Zero Gore):**
   - Keep everything bright, chunky, cute **Team17 Toy-Diorama** dark-comedy (*Overcooked!* warmth & slapstick charm).
   - No blood, gore, or graphic violence. Takedowns use cartoon frying-pan **`BONK!`**, puff clouds, **orbiting golden dizzy stars**, and glowing purple/teal/orange/blue **alien goo** (and lime-green soap foam).
3. **GDScript 4.3–4.8 Compatibility:**
   - Never use typed `Dictionary[K, V]` syntax (use plain `Dictionary`).
   - Explicitly annotate loop variables over arrays (e.g., `for p: String in [...]`) for Godot 4.8 strict type inference.
   - Keep `assets/blender/.gdignore` intact so headless Godot `--import` never aborts trying to invoke Blender on `.blend` files.
4. **Baseline vs. Planned Separation:**
   - Sections **2–6** describe the **verified implemented baseline** (do not overwrite until code/assets actually change).
   - Section **8** describes **owner-approved gameplay & art expansions**, implemented incrementally without breaking the E2E regression gate.
   - Section **9** holds unapproved proposals and open questions. Do **not** implement them without owner approval.

---

## 2. High Concept, Alien Customers & Economy (Verified Baseline)

- **Elevator Pitch:** Run a cheerful retro alien diner serving **Boar-folk (มนุษย์หมูป่า)** and **Deer-folk (มนุษย์กวาง)**. Customers periodically walk **alone** into the **Restroom** or **Smoking Alley**. Sneak behind them when nobody is watching, **`BONK!`** them unconscious with a frying pan, **hide** the dizzy body or **drag** it slowly (`0.65×` speed) into the Kitchen **Meat Processor**, **clean up every trace of evidence**, then chop, grill, and serve the "fresh special" to the next customer before **Space Police Suspicion** hits `100%`!
- **Players:** `1P Solo` & `2P Local Co-op` (press `2` to toggle `Chef2`).
- **Shift Config (`DinerGameManager`):**
  - `SHIFT_DURATION`: `150.0 s`
  - `night`: `1..5` (escalating nights)
  - `MAX_CUSTOMERS`: `3` active customers at once (spawn interval `5.5 s`, initial `1.0 s`)
  - `STAR_THRESHOLDS`: `[120, 240, 380]` cash for `1★ / 2★ / 3★`

### Customer Species & Menu Table (Implemented)

| Species Enum | Thai Name | Ordered Dish (`ItemKind`) | Base Price | Tip Rule | Evidence Item | Goo Puddle Color |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `AlienCustomer.Species.BOAR` | มนุษย์หมูป่า | `DISH_BOAR_STEAK` (**Boar Steak**) | `$60` | `+$20` if `time_left/max > 0.4`, else `+$5` | `EVIDENCE_BOAR_CAP` (Orange visor cap) | Purple `#B54CFF` |
| `AlienCustomer.Species.DEER` | มนุษย์กวาง | `DISH_DEER_BURGER` (**Venison Burger**) | `$70` | `+$20` if `time_left/max > 0.4`, else `+$5` | `EVIDENCE_DEER_CASE` (Golden antlers) | Teal `#36E0A8` |

---

## 3. Core Gameplay Loop & Systems (Verified Baseline)

```mermaid
flowchart LR
    A["Customer Seated\n(Orders Steak/Burger)"] --> B["Walks ALONE to\nRestroom or Smoking Alley"]
    B --> C{"Check Raycast\nVision Cones"}
    C -->|Clear| D["Space: Pan BONK!\n(Zero Gore)"]
    D --> E["Spawns 3 Things:\n1. KnockedOutBody\n2. EVIDENCE_*\n3. GooPuddle"]
    E --> F["Mop Goo (Space ×2)\n& Burn EVIDENCE_* (E)"]
    E --> G["E: Drag Body\n(0.65× Slow Speed)"]
    G -->|Someone coming!| H["E: Hide in\nRestroom Stall or\nAlley Dumpster"]
    H -->|Coast clear: E| G
    G --> I["E: Kitchen Meat\nProcessor (2.2s)"]
    I --> J["RAW_BOAR / RAW_DEER\n→ Chop Board (E)"]
    J --> K["Grill 1/2\n(3.5s cook, 11s burn)"]
    K --> L["E: Serve Customer\n(+$60–$90)"]
    C -->|Witnessed!| M["PANIC_WITNESS (!)\nSprints to Exit\n(+18% now, +40% escape)"]
```

### 3.1 Customer AI & Secluded Routines (`scripts/alien_customer.gd`)
- **States:** `ENTERING`, `SEATED`, `GOING_RESTROOM`, `IN_RESTROOM`, `GOING_SMOKING`, `IN_SMOKING`, `LEAVING`, `PANIC_WITNESS`.
- **Speeds:** `2.25 m/s` normal walking, `4.4 m/s` when `PANIC_WITNESS`.
- **Timers:**
  - `order_max_time`: `75.0 s`
  - `routine_timer`: `6.5–11.0 s` initially (`9.0–14.0 s` after returning from a break)
  - `secluded_timer`: `10.0–14.0 s` (shows overhead prompt `[Space] BONK! (Xs)`)
  - Alternates `wants_smoke_next` each break so diners rotate between **Restroom** and **Smoking Alley**.

### 3.2 Wall-Occluded Vision Cones
- `VISION_RANGE = 3.6 m`, `VISION_HALF_ANGLE_DEG = 52.0°`.
- `_scan_timer` scans every `0.25 s` using `PhysicsRayQueryParameters3D` with `collision_mask = 2` (`VisionWall` layer — **only walls** are on Layer 2!).
- Dining Room customers **cannot** see through the Restroom divider or exterior brick wall into the Smoking Alley.
- **Scan Priority (`AlienCustomer._scan_for_evidence()`):**
  1. Unhidden **`KnockedOutBody`** (on the floor **OR actively being dragged** by a Chef!) → `PANIC_WITNESS` (`"SAW A BODY!!"`), `+15.0%` instant suspicion, alert SFX, red popup.
  2. Uncleaned **`GooPuddle`** → `PANIC_WITNESS` (`"SPOTTED GOO!"`).
  3. Loose **`EVIDENCE_*`** item → `PANIC_WITNESS` (`"EVIDENCE!"`).

### 3.3 Upgraded Stealth Takedown Loop (No Instant Meat)
Pressing **`Space` / `Right Shift`** near an alien **never** deletes them into meat directly. Instead:
1. **`perform_bonk(target)`** spawns at `world_pos`:
   - **`KnockedOutBody`** (`scripts/knocked_out_body.gd`): reuses `alien_boar.glb` / `alien_deer.glb` tilted flat (`rotation_degrees = (90, 0, 0)`, `y = 0.24`), with **3 orbiting golden dizzy stars** (`#FFD23F`). Label: `"KO BOAR/DEER! [E] DRAG"`.
   - **`EVIDENCE_BOAR_CAP` / `EVIDENCE_DEER_CASE`** at `world_pos + (0.42, 0.05, 0.15)`.
   - **`GooPuddle`** at `world_pos` — cleared by 2× `Space` mop scrubs (`0.55` progress per scrub).
2. **Slow Body Dragging (`E`):**
   - Grabbing a `KnockedOutBody` attaches it to `_drag_anchor` at `(0, 0, -0.78)` behind the Chef.
   - Movement speed drops to **`0.65×`** (`5.20 → 3.38 m/s`, `DRAG_SPEED_MULT = 0.65`).
   - Walk bob slows/softens; **`Q` Toss is blocked** (`"TOO HEAVY TO TOSS!"`).
3. **Temporary Body Hiding Spots (`E`):**
   - **Restroom Stall (`restroom_hide`)** at `(-5.85, 0.0, -3.45)` — sky-blue stall door jiggles slightly when occupied.
   - **Alley Dumpster (`dumpster_hide`)** at `(5.60, 0.0, -3.65)` — green lid jiggles slightly when occupied.
   - Hiding sets `body.is_hidden = true` (`visible = false`), **subtracts 1 from active evidence**, and hides the body **100%** from Vision Cones. Press `E` empty-handed at an occupied spot to retrieve it and resume dragging.
4. **Kitchen Meat Processor (`E`, `2.2 s`):**
   - Drag the body to `Station_processor` at `(0.15, 0.0, -1.55)` and press `E`.
   - Station reads `body.species`, consumes the body (`queue_free()`), wobbles playfully with a progress bar for `2.2 s`, then outputs **`RAW_BOAR`** or **`RAW_DEER`** on top.
5. **Cook, Serve & Destroy Evidence:**
   - **Chop Board (`E`):** Place `RAW_*` → press `E` again empty-handed to chop into `PREPPED_*` (`CHOPPED!`).
   - **Grill 1 / 2:** Auto-cooks `PREPPED_*` in **`3.5 s`** into `DISH_BOAR_STEAK` / `DISH_DEER_BURGER`; burns into `BURNT_DISH` after **`11.0 s`**.
   - **Incinerator (`E`):** Destroys `EVIDENCE_*` (`-10%` suspicion!) or `BURNT_DISH`.
   - **Serve (`E`):** Deliver matching cooked dish within `1.85 m` of seated customer.

### 3.4 Space Police Suspicion Formula (`0.0 .. 100.0`)
| Event | Suspicion Change |
| :--- | :--- |
| Live `BONK!` witnessed by another customer | `+18.0` (each witness enters `PANIC_WITNESS`) |
| Customer spots unhidden `KnockedOutBody` (floor or dragged) | `+15.0` (enters `PANIC_WITNESS`) |
| Panicking witness escapes out the Front Door | `+40.0` |
| Seated customer order expires (`75 s`) | `+8.0` |
| Evidence item burnt in Incinerator | `-10.0` |
| Passive drift when `active_evidence_count == 0` | `-1.8 / s` |
| Passive drift when `active_evidence_count > 0` | `+0.4 / s × active_evidence_count` |
| Reaching `100.0` | **`GameState.BUSTED`** (`Space Police!`) |

> **`get_active_evidence_count()`** = uncleaned `GooPuddle`s + loose `EVIDENCE_*` items + **unhidden** `KnockedOutBody` instances (floor or dragged).

### 3.5 Controls & `ChefController.try_interact()` Priority Order

| Action | P1 | P2 |
| :--- | :--- | :--- |
| Move | `W A S D` | `Arrow Keys` |
| Interact / Grab / Drag / Hide / Process / Chop / Grill / Burn / Serve | `E` | `Enter` / `KP Enter` |
| **BONK** Customer / **MOP** Goo Puddle | `Space` | `Right Shift` |
| Toss Held Item (blocked while dragging a body) | `Q` | `/` |
| Toggle P2 (`Chef2`) | `2` | — |
| Toggle BGM Mute | `M` | — |

Exact `try_interact()` branch priority:
1. If **`dragged_body != null`**: (a) Load `processor` (`max_dist = 1.60`) → (b) Stash in empty `hide_spot` (`max_dist = 1.80`) → (c) Drop gently on floor behind Chef.
2. If **`held_item != null` and cooked dish**: Serve matching seated customer (`max_dist = 1.85`).
3. Nearest **kitchen station** (`max_dist = 1.48`): incinerator burn → chop board place/chop → grill place → empty-handed station pickup.
4. If **`held_item == null`**: (a) Retrieve body from occupied `hide_spot` (`max_dist = 1.80`) → (b) Grab floor `KnockedOutBody` (`max_dist = 1.55`) → (c) Pick up loose floor `ItemEntity` (`max_dist = 1.45`).
5. If **`held_item != null`**: Drop item neatly onto floor (`forward_vec * 0.55`).

---

## 4. Multi-Room Cutaway Map & Exact Coordinates (`DinerWorld`)

```text
  x=-6.5          x=-2.45                    x=+2.60              x=+6.45
z=-4.55 +---------------+------------------------+-------------------+
        | [STALL]  Sink | [CHOP] [GR1] [GR2][INC]|       [DUMPSTER]  |
        |  HIDE         |                        |<- Back Secret Door|
        |   RESTROOM    |        KITCHEN         |                   |
        |  (Sky Tiles)  |  [CRATE]  [PROCESSOR]  |   SMOKING ALLEY   |
        |               |                        |   (Cobblestone)   |
z=-0.80 +---[Door]------+===========[Door]=======+                   |
        |                                        |<- Side Door       |
        |  [Booth 0]    [Booth 1]    [Booth 2]   |                   |
        |              DINING ROOM               |   Streetlamp      |
        |           (Mint/Cream Tiles)           |                   |
z=+4.25 +-------------[ENTRANCE / EXIT]----------+-------------------+
```

| Landmark / ID | World Position `(x, y, z)` | Notes |
| :--- | :--- | :--- |
| `ENTRANCE_POS` | `(-1.8, 0.0, 3.85)` | Customer spawn & escape door |
| `RESTROOM_DOOR` / `RESTROOM_SPOT` | `(-4.2, 0.0, -0.80)` / `(-4.85, 0.0, -2.75)` | Hidden from Dining Room vision cones |
| `ALLEY_SIDE_DOOR` / `ALLEY_BACK_DOOR` | `(2.60, 0.0, 0.85)` / `(2.60, 0.0, -2.75)` | Secret back door links Kitchen ↔ Alley |
| `SMOKING_SPOT` | `(4.85, 0.0, -1.05)` | Hidden behind exterior brick wall |
| `TABLE_CENTERS` (0 / 1 / 2) | `(-4.5, 0, 1.55)` / `(-1.8, 0, 1.55)` / `(0.85, 0, 1.55)` | Red-vinyl booths (`prop_diner_booth.glb`) |
| `TABLE_SEATS` (0 / 1 / 2) | `(-3.82, 0, 1.55)` / `(-1.12, 0, 1.55)` / `(1.52, 0, 1.55)` | Customer seated positions |
| `crate_starter` (`crate`) | `(-1.60, 0.0, -1.55)` | Spawns 1 starter `RAW_BOAR` each night |
| `processor` (`processor`) | `(0.15, 0.0, -1.55)` | **`2.2 s`** grinder: `KnockedOutBody` → `RAW_*` |
| `chop_board` (`chop`) | `(-1.55, 0.0, -3.65)` | `RAW_*` → `PREPPED_*` |
| `grill_1` / `grill_2` (`grill`) | `(-0.25, 0, -3.65)` / `(0.85, 0, -3.65)` | `3.5 s` cook, `11.0 s` burn |
| `incinerator` (`incinerator`) | `(1.90, 0.0, -3.65)` | Burns `EVIDENCE_*` (`-10%` susp) or `BURNT_DISH` |
| `restroom_hide` (`STALL`) | `(-5.85, 0.0, -3.45)` | Temporary body hiding spot (Restroom) |
| `dumpster_hide` (`DUMPSTER`) | `(5.60, 0.0, -3.65)` | Temporary body hiding spot (Alley) |

---

## 5. Codebase Architecture & Scene Tree

### Physics Layers (`project.godot`)
- **Layer 1 (`1`):** `World` — walls, booths, player & customer physical collision.
- **Layer 2 (`2`):** `VisionWall` — cutaway walls **only** (walls use `collision_layer = 3`). Raycast vision cones query `collision_mask = 2`.
- **Layer 3 (`4`):** `Characters` — `ChefController` & `AlienCustomer` sit on layer `4`, colliding with mask `1`.

### Main Scene (`scenes/main_diner.tscn`)
- `WorldEnvironment`: Procedural Sky, ACES tonemap (`mode = 3`, `exposure = 0.94`, `white = 1.2`, `ambient_light_energy = 0.36`).
- `KeyLight`: warm `DirectionalLight3D` (`#FFEBC9`, energy `0.96`, soft shadow `blur = 2.2`).
- `RimLight`: soft `DirectionalLight3D` (`#F2E0C7`, energy `0.34`).
- `Camera3D`: position `(0.0, 12.2, 12.6)`, `FOV = 35.0°` (3/4 cutaway diorama view).
- Child systems: `DinerSound`, `DinerWorld`, `DinerGameManager`, `Chef1` (`(-0.4, 0, -2.1)`), `DinerHUD` (+ dynamic `Chef2` at `(0.4, 0, 2.8)` on pressing `2`).

### Script Inventory (`scripts/`)

| Script | Class Name | Responsibility |
| :--- | :--- | :--- |
| `scripts/diner_world.gd` | `DinerWorld` | Builds 4-room cutaway diner, booths, stations (`crate`, `processor`, `chop`, `grill`, `incinerator`), hiding spots (`restroom_hide`, `dumpster_hide`), cooking/grinder progress & lid jiggle animations. |
| `scripts/diner_game_manager.gd` | `DinerGameManager` | Shift timer (`150 s`), Night `1–5`, customer spawning, `knocked_bodies` / `loose_items` / `goo_puddles`, suspicion math, `perform_bonk()`, `destroy_evidence_item()`, `serve_dish_to_customer()`, signals (`state_changed`, `stats_changed`, `orders_updated`, `shift_finished`). |
| `scripts/alien_customer.gd` | `AlienCustomer` | Boar/Deer AI state machine, waypoint routing through doorways, raycast Vision Cone mesh & scanning, `bonk()`, `trigger_panic()`, toon outline + `UNSHADED` face pass. |
| `scripts/knocked_out_body.gd` | `KnockedOutBody` | Horizontal dizzy alien model with 3 orbiting golden stars (`#FFD23F`), dragged/hidden state API, floating status label. |
| `scripts/chef_controller.gd` | `ChefController` | 1P/2P movement, `0.65×` body-drag slowdown, `_hold_anchor` & `_drag_anchor`, `try_interact()` priority dispatch, `try_bonk_or_mop()`, `try_toss()`, P1/P2 accent tinting. |
| `scripts/item_entity.gd` | `ItemEntity` | All 9 `ItemKind` variants (`RAW_*`, `PREPPED_*`, `DISH_*`, `BURNT_DISH`, `EVIDENCE_*`), `.glb`/procedural evidence visuals, parabolic `toss_to()` arc. |
| `scripts/goo_puddle.gd` | `GooPuddle` | Glowing purple/teal alien goo puddle, shrinks & clears via `scrub()`. |
| `scripts/diner_sound.gd` | `DinerSound` | Procedural PCM `AudioStreamWAV` SFX (`bonk`, `chop`, `sizzle`, `serve`, `mop`, `incinerate`, `alert`, `busted`, `pass`, `grind`, `hide`) + looping cozy BGM (`M` mute). |
| `scripts/diner_hud.gd` | *(extends `CanvasLayer`)* | Order cards, Space Police Suspicion bar + evidence badge, Night/Clock/Cash, P2 toggle (`2`), bottom controls strip, Win/Busted overlay. |

---

## 6. 3D Assets, Art Pipeline & Known Pitfalls

### Current 3D Asset Inventory
- **Blender Source:** `assets/blender/bite_and_hide_kit.blend` (ignored by Godot via `assets/blender/.gdignore`).
- **Face Atlas:** `assets/textures/face_atlas.png` (plus embedded/exported `*_face_atlas.png` in `assets/models/`).
- **7 Exported `.glb` Models (`assets/models/`):**
  - `chef_player.glb`
  - `alien_boar.glb`
  - `alien_deer.glb`
  - `item_meat_boar.glb`
  - `item_meat_deer.glb`
  - `item_plate_dish.glb`
  - `prop_diner_booth.glb`

### Art & Shader Standards
- **Palette Highlights:** Mint `#B8E0D2`, Cream `#FFF5E6`, Restroom Sky `#A8D8F0`, Kitchen Terracotta `#D48A62`, Alley Stone `#54525B`, Toon Outline `#4A2E1B`, P1 Accent `#3B7DD8`, P2 Accent `#F26D5B`, Dizzy Gold `#FFD23F`, Boar Goo `#B54CFF`, Deer Goo `#36E0A8`.
- **Toon Outline Pass:** Front-culled `StandardMaterial3D` (`cull_mode = CULL_FRONT`, `grow = true`, `grow_amount = 0.018`, `shading_mode = UNSHADED`, color `#4A2E1B`). *Approved to migrate to Soft PBR without outlines (Section 8.8) after an A/B screenshot test. Update this section once code/assets change.*
- **Faces:** `TRANSPARENCY_ALPHA`, `shading_mode = UNSHADED`, `render_priority = 2`, `next_pass = null` (so outlines never cover facial features).

### Blender 5.3.1 → Godot 4.8 Export Rules & Pitfalls
- **Facing & Pivot:** Build facing **`-Y`** in Blender (`export_yup=True` maps `-Y` → Godot **`+Z`**) with Origin at bottom-center `(0, 0, 0)`.
- **Blender `temp_override`:** After `read_homefile(use_empty=True)`, wrap `bpy.ops.export_scene.gltf(...)` in `bpy.context.temp_override(...)` to avoid missing `active_object` errors.
- **Localized Blender Safety:** Find `Principled BSDF` nodes by `n.type == "BSDF_PRINCIPLED"`, never by localized node name.
- **Godot Setup Gotchas:**
  - Keep `call_deferred("start_night", 1)` in `DinerGameManager._ready()` (avoids `Parent node is busy setting up children`).
  - Always call `diner_world.start_processing_body(st, dragged_body)` **before** `game_manager.consume_knocked_body(dragged_body)` so `body.species` is read before `queue_free()`.
  - Run `--import` after adding any new `class_name` script or `.glb` asset so Godot updates its global class cache.

---

## 7. Verification & Multi-AI Collaboration

### Headless Godot 4.8 Verification Gate
```powershell
# 1. Refresh class cache & imports (required after adding class_name or .glb)
godot_console --headless --path "C:\workspace\PlantGame" --import

# 2. Run E2E regression test
godot_console --headless --path "C:\workspace\PlantGame" --script "res://tests/test_bite_and_hide_e2e.gd"
```
- **Pass Criteria:** Prints `PASS: true` and exits with code `0`.

### Multi-AI Collaboration Rules
- **Single-Writer Lock Files** (avoid having two AI agents edit simultaneously): `project.godot`, `scenes/main_diner.tscn`, `scripts/diner_game_manager.gd`, `assets/blender/bite_and_hide_kit.blend`.
- **Clean Ownership Split:** Gameplay/AI (`alien_customer.gd`, `chef_controller.gd`, `knocked_out_body.gd`, `item_entity.gd`, `goo_puddle.gd`) | World/Level (`diner_world.gd`) | UI/Audio (`diner_hud.gd`, `diner_sound.gd`) | 3D Art (`assets/`).

---

## 8. Approved Gameplay Expansions & Roadmap (Locked Spec)

> **Status:** Owner-approved, not yet implemented. Follow the execution order and keep the Section 7 E2E test passing.

### Execution Order
- **Step 0 (repo hygiene):** move `test_bite_and_hide_e2e.gd` into `tests/`, update the Section 7 command, archive `.agents/skills/sneeze-grow-*`.
- **Step 1 (playtest & balance):** playtest the baseline with 3–5 external testers, then apply 8.1 and 8.2.
- **Step 2:** Phase A (Lure Soda first) → B → C (C1 → C2 → C3 → C4) → D → E → F.

> **Step 1 dependencies:** apply only what the current build supports. New elements in the 8.2 table arrive with their own phase. Max 4 customers needs Date Pair and the second seat (Phase C); until then keep `3`. Team Drag arrives in Phase E.

### 8.1 Core Balance & Input Tuning
- **Suspicion drift:** clean drift `-1.8 / s` → `-0.5 / s`.
- **Permanent floor:** each escaped `PANIC_WITNESS` adds `+15` to a floor suspicion cannot drop below for the rest of the shift. Total floor capped at `60`. HUD shows it as a dark-red locked segment.
- **Wrong dish:** may be served for 50% base price, `$0` tip, `+8` suspicion. Re-evaluate after Boars yield 2× meat.
- **`Space` priority:** BONK if a valid target is in range, otherwise MOP. Keep current target rules (witnessed-BONK risk stays). Verify in code that seated diners cannot be bonked by accident while mopping near a booth.
- **2P Team Drag:** `1.0×` speed.
- **Runner speed:** keep `4.4 m/s`; raise to `5.4 m/s` only if playtests show chasing makes `Q` toss-to-stun redundant.

### 8.2 Night 1–5 Progression

| Night | Max Customers (heads) | Spawn Interval | Patience | Stars (1★/2★/3★) | New Element |
| :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | 2 | `7.0 s` | `90 s` | `80 / 160 / 240` | Scripted tutorial |
| 2 | 3 | `6.0 s` | `80 s` | `120 / 240 / 340` | Octo-folk, reactive police raids |
| 3 | 3 | `5.5 s` | `75 s` | `140 / 270 / 390` | Date Pair |
| 4 | 4 (with Pair) | `5.0 s` | `70 s` | `170 / 320 / 450` | Scheduled police check-in |
| 5 | 4 (with Pair) | `4.5 s` | `65 s` | `200 / 360 / 500` | Space Rhino + Soap Trap |

- **4th diner:** add a second `TABLE_SEAT` per booth; no 4th booth.
- **Night 1 tutorial** (suspicion stays below `100`; customer timings are scripted):
  1. Serve one dish from starter meat.
  2. A scripted customer visits the Restroom; BONK them.
  3. Start dragging; a second scripted diner approaches; hide the body in the Restroom Stall.
  4. Mop the goo and burn the evidence.
  5. Retrieve the body and load the Meat Processor.

### 8.3 Phase A — Luring & Stalling
- **Fizzy Chili Soda (`LURE_SODA`):** `3` uses per shift, no extra cooldown. Served free to a seated customer → forces `GOING_RESTROOM`.
- **Wet Floor Sign (`prop_wet_sign`):** placed at `RESTROOM_DOOR`, blocks other customers for `8–10 s`.
- **Squeaky Diner Radio (`prop_radio`):** toggle in Dining Room; sends seated Boar-folk to `SMOKING_SPOT`.

### 8.4 Phase B — Stealth & Evidence Escalation
- **Wake-Up Timer (`25–30 s`):** radial countdown ring over occupied hiding spots (green → yellow → flashing red with frantic jiggle in the last `5 s`). At `0` the alien bursts out as `PANIC_WITNESS`.
- **Snooze Bonk:** `Space` on a shaking hide spot adds `+15 s`, once per hidden body.
- **Witness Domino:** `Q`-tossing an item at a fleeing `PANIC_WITNESS` stuns them for `2.0 s`.

### 8.5 Phase C — Species, Social, Police & Rhino

**Species & social**
- **Boar-folk (tuning):** solo drag `0.55×`; processor yields `2× RAW_BOAR`.
- **Deer-folk (tuning):** `VISION_RANGE` `4.2 m`; glances left/right at the restroom sink.
- **Octo-folk (`OCTO`, Night 2+):** BONK splashes 2 neon-orange `GooPuddle`s (4 scrubs). Cooks into Takoyaki (`$85`).
- **Regular Customer:** fast service tips `+$40` (replaces `+$20`); their disappearance adds `+25` suspicion.
- **Date Pair (Night 3+):** share one booth. If one is gone in the Restroom/Alley for `> 20 s`, the partner investigates. If nothing is found: scan `2.5 s` (`?`), `+5` suspicion, return to booth.

**C1 — Space Police patrol & raids** (replaces the Space Health Inspector)
- **Reactive raid (Night 2+):** a witness escapes, or suspicion crosses `70%` (the `70%` trigger fires once per shift). Max 1 raid at a time.
- **Scheduled check-in (Night 4–5):** 1 per shift.
- **Patrol:** `5 s` siren warning, then 1 officer patrols Dining → Restroom → Alley for `18 s`, including a look through the Kitchen Door.
- **Detection:** an unhidden body, goo or evidence starts a `3.0 s` radio call (`BUSTED!` if completed). The officer's facing locks onto the evidence. Cancel with a BONK from **outside** their vision cone.
- Finding nothing changes suspicion by `0`.

**C2 — Cookable officer** (build only after C1 passes playtest)
- **1 cookable officer per shift.** Later raids send a helmeted officer who cannot be bonked.
- **Evidence:** `KnockedOutBody (COP)`, blue goo, and a beeping `EVIDENCE_POLICE_RADIO`. Burn it within `12 s` or `BUSTED!`. It counts as active evidence; burning it gives **no** `-10`.
- **Reward:** Wildcard Special Dish (`$90`, no tip) satisfies any seated order.
- **Cost:** `+20` permanent floor (total still capped at `60`); dedicated newspaper headline (needs 8.6).

**C3 — Space Rhino & Soap Trap** (Night 5, after police)
- **Space Rhino:** 1 per shift. Pan BONK gives `*CLANG!*`, stuns the Chef `1.0 s`, adds `0` suspicion, and the Rhino does not flee. It can witness and be stunned by `Q`, but not knocked out by the pan.
- **Drag:** `0.5×` solo, `1.0×` team.
- **Order:** random from `Boar Steak` / `Venison Burger` / `Takoyaki`. No new food.
- **Evidence:** drops `EVIDENCE_RHINO_HELMET` (yellow hard hat, explains the `*CLANG!*`). Burning it gives the normal `-10`. No alien goo.
- **Soap Trap:** picked up at the Restroom sink, 1 active at a time, Restroom only, affects only the Rhino. It slips and knocks itself out.
  - *Armed:* not evidence; ignored by vision cones and Space Police; removed at shift end.
  - *Triggered:* lime-green foam puddle (`#A8F04C`), counts as active evidence, 2 scrubs (1 with Turbo Mop). Check readability against Deer teal `#36E0A8` in-game.
- **Reward:** processor outputs `3× RAW_BOAR`.

**Processor output stack** (used by Boar `2×` and Rhino `3×`)
- Hold `output_remaining` on the station; picking up one piece shows the next.
- No new body is accepted until `output_remaining == 0`.
- Pressing `E` with a body on a busy processor shows `BUSY` and keeps hold of the body.
- Reset the count at the start of each night.

**C4 — Rude Customers** (after C3; Night 3+)
- **Spawn:** `25%` chance, max 1 at a time. Never combined with Regular, Date Pair, Rhino or Police. Clear telegraph (grumpy brows/icon).
- **Spitter:** while seated, spits in the Dining Room every `12–15 s`, max 2 splats. Chef moves `0.8×` on a splat; 1 scrub clears it.
  - Brownish food splat, visually distinct from crime goo. Implement separately from `GooPuddle` so vision cones, police and `get_active_evidence_count()` ignore it.
  - `Space` priority: BONK > crime goo > spit.
- **Shover:** shoves only a Chef **in front** of them (sneaking up from behind stays safe), once per trip, never in `PANIC_WITNESS`.
  - `1.0 s` knockdown. A held item drops and keeps its state (evidence can be seen; a police radio keeps counting).
  - A dragged body is **not** dropped; the Chef stumbles and stops.
- **Newspaper:** headline when a rude customer disappears (needs 8.6).

### 8.6 Phase D — Between-Night Shop & Meta
- **Morning Newspaper:** short dark-comedy headline screen after each shift.
- **Disguised Serving Cart:** push a body through the Dining Room at `1.0×`, hidden from vision cones (bumping a booth knocks the cloth off).
- **Turbo Mop:** clears a `GooPuddle` in 1 scrub.
- **Kitchen Floor Hatch:** one-way Restroom chute to the front of `Station_processor`.
- **Overclocked Processor:** `2.2 s` → `1.1 s`, louder noise radius.

### 8.7 Phase E — 2P Co-op & Gamepad
- **Gamepad:** full controller mapping for 1P/2P.
- **Team Drag:** second Chef presses `E` to grab the other end → `1.0×`.
- **Evidence Toss Pass (`Q`):** toss `EVIDENCE_*` through the existing Kitchen Door / Alley Back Door.
- **Distraction Play:** chatting turns a seated diner's vision cone toward that Chef for `5 s`, once per diner visit.

### 8.8 Phase F — Soft PBR & Hero Props
- **Art style (`#19ข`):** remove the `#4A2E1B` toon outline and move to Soft PBR toy shading (beveled geometry, SSAO, warm key / cool shadows). **Gate:** in-engine A/B screenshots first, then update Section 6.
- **Hero props (`.glb`):** Meat Processor, Alley Dumpster, Restroom Stall, Frying Pan, Mop, Incinerator.

### 8.9 Deferred / Cut
- **Deferred until after playtest:** Goo Footprints, Accidental Evidence Cooking, AC Unit trap.
- **Parked:** Snooper trait.
- **Cut:** Complainer and Dine & Dasher traits, Kitchen Pass-Through Counter, Regular special dish, Chefs slipping on soap, Sleepy Spice Drink.

---

## 9. Proposals & Open Questions (Unapproved)

> **Status:** Proposals from a spec review on 2026-12-23. **Unapproved.** Do not implement any item until the owner approves it. When approved, move the item into Section 8 and update the baseline sections only after the code changes.

### 9.1 Police: what a BONK does to an officer (C1 / C2 gap)
- **Problem:** C1 says a BONK from outside the officer's vision cone cancels the radio call, but never says what happens to the officer. From C2 on, later raids send a helmeted officer who cannot be bonked, so the player has no way to stop a radio call at all.
- **Proposed fix (C1, before C2 exists):** BONK stuns the officer for `4.0 s` (dizzy stars, no `KnockedOutBody`, no goo, no evidence, cannot be dragged). The radio call is cancelled and the patrol resumes from the current waypoint. Each officer can be stunned once per raid; a second detection runs the full `3.0 s` call. A customer who sees the BONK still triggers the normal `+18` witness rule.
- **Proposed fix (C2, helmeted officer):** pan BONK gives `*CLANG!*` (same feedback as the Rhino) and does not cancel the call. A `Q` toss stuns the officer for `2.0 s` (reuse Witness Domino) and pauses the radio; if the evidence is still visible when the stun ends, the call restarts from `0`.

### 9.2 Soap Trap vs. the Rhino's break route
- **Problem:** the Soap Trap works only in the Restroom, but customers alternate Restroom / Smoking Alley (`wants_smoke_next`). With 1 Rhino per shift, the trap may never fire.
- **Proposed fix:** the Rhino's first break is always the Restroom (`wants_smoke_next = false` on spawn), and `LURE_SODA` works on the Rhino so the player can force a second Restroom visit.

### 9.3 Regular Customer `+25`: when it counts
- **Problem:** "their disappearance adds `+25` suspicion" does not say when it applies or whether it stacks with other events.
- **Proposed fix:** apply `+25` once, when the processor consumes the Regular's body, or at shift end if the body is still hidden or unprocessed. Never twice for the same Regular. It stacks with `+18` (witnessed BONK) and `+15` (body spotted), because those are separate events.

### 9.4 Wake-Up Timer reset exploit
- **Problem:** Phase B does not say whether the timer restarts when a body is taken out of a hide spot and hidden again. If it restarts, players can stretch it forever.
- **Proposed fix:** the timer belongs to the body (`KnockedOutBody.wake_timer`), not the hide spot. It starts on the first hide (`25–30 s`) and keeps counting while dragged and while hidden again; it never resets. Snooze Bonk stays once per body. If it reaches `0` while being dragged, the alien wakes in the Chef's grip and becomes `PANIC_WITNESS`.

### 9.5 Serve payout range in the Section 3 flowchart
- **Problem:** the flowchart says `(+$60–$90)`, but the menu table gives Boar Steak `$60 + $5..$20` and Venison Burger `$70 + $5..$20`.
- **Proposed fix:** change the flowchart label to `(+$65–$90)`.

### 9.6 Active evidence count: avoid a double decrement
- **Problem:** Section 3.3 says hiding a body "subtracts 1 from active evidence", while `get_active_evidence_count()` already skips hidden bodies. If code also decrements by hand, one hide counts twice.
- **Proposed fix:** remove the "subtracts 1" wording; always derive the count from `get_active_evidence_count()`. Add an E2E assertion: hiding one body lowers the count by exactly `1`, and retrieving it raises it by exactly `1`.
