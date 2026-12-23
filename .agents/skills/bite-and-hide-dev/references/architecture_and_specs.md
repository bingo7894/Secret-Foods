# Bite & Hide — Architecture & Technical Specs Reference

## 1. Scene Tree (`res://scenes/main_diner.tscn`)
- `WorldEnvironment`: Procedural Sky, ACES tonemap (`mode = 3`, `exposure = 0.94`, `white = 1.2`, `ambient_light_energy = 0.36`).
- `KeyLight`: warm `DirectionalLight3D` (`#FFEBC9`, energy `0.96`, soft shadow `blur = 2.2`, `opacity = 0.68`).
- `RimLight`: soft `DirectionalLight3D` (`#F2E0C7`, energy `0.34`).
- `Camera3D`: pos `(0.0, 12.2, 12.6)`, `FOV = 35.0°` (3/4 cutaway diorama view).
- Core children: `DinerSound`, `DinerWorld`, `DinerGameManager`, `Chef1` (`(-0.4, 0, -2.1)`), `DinerHUD` (spawns `Chef2` at `(0.4, 0, 2.8)` on pressing `2`).

## 2. Script Inventory (`scripts/`)

| Script | Class Name | Key Responsibility |
| :--- | :--- | :--- |
| `scripts/diner_world.gd` | `DinerWorld` | 4-room cutaway diner, booths, stations (`crate`, `processor`, `chop`, `grill`, `incinerator`), hiding spots (`restroom_hide`, `dumpster_hide`), progress bars & lid jiggle. |
| `scripts/diner_game_manager.gd` | `DinerGameManager` | Shift timer (`150 s`), Night `1–5`, spawns, `knocked_bodies` / `loose_items` / `goo_puddles`, suspicion math, `perform_bonk()`, `destroy_evidence_item()`, `serve_dish_to_customer()`, signals (`state_changed`, `stats_changed`, `orders_updated`, `shift_finished`). |
| `scripts/alien_customer.gd` | `AlienCustomer` | Boar/Deer AI (`ENTERING`, `SEATED`, `GOING_RESTROOM`, `IN_RESTROOM`, `GOING_SMOKING`, `IN_SMOKING`, `LEAVING`, `PANIC_WITNESS`), doorway waypoints, wall-occluded Vision Cone (`3.6 m`, `±52°`, `0.25 s` scan). |
| `scripts/knocked_out_body.gd` | `KnockedOutBody` | Flat horizontal alien with 3 orbiting golden stars (`#FFD23F`), `is_dragged` / `is_hidden` API, status `Label3D`. |
| `scripts/chef_controller.gd` | `ChefController` | 1P/2P movement (`5.2 m/s`, `0.65×` drag = `3.38 m/s`), `_hold_anchor (0, 0.72, 0.55)`, `_drag_anchor (0, 0, -0.78)`, `try_interact()`, `try_bonk_or_mop()`, `try_toss()`, P1/P2 accent tinting. |
| `scripts/item_entity.gd` | `ItemEntity` | `ItemKind`: `RAW_BOAR`, `RAW_DEER`, `PREPPED_BOAR`, `PREPPED_DEER`, `DISH_BOAR_STEAK`, `DISH_DEER_BURGER`, `BURNT_DISH`, `EVIDENCE_BOAR_CAP`, `EVIDENCE_DEER_CASE`. Parabolic `toss_to()`. |
| `scripts/goo_puddle.gd` | `GooPuddle` | Glowing purple (`#B54CFF`) / teal (`#36E0A8`) puddle; clears after 2× `scrub(0.55)`. |
| `scripts/diner_sound.gd` | `DinerSound` | Procedural PCM `AudioStreamWAV`: `bonk`, `chop`, `sizzle`, `serve`, `mop`, `incinerate`, `alert`, `busted`, `pass`, `grind`, `hide` + looping BGM (`M` mute). |
| `scripts/diner_hud.gd` | *(extends `CanvasLayer`)* | Order cards, Suspicion bar + evidence badge, Night/Clock/Cash, P2 toggle (`2`), controls strip, Win/Busted overlay. |

## 3. Exact World Coordinates (`DinerWorld`)

| Landmark / ID | Position `(x, y, z)` | Notes |
| :--- | :--- | :--- |
| `ENTRANCE_POS` | `(-1.8, 0.0, 3.85)` | Spawn & witness escape door |
| `RESTROOM_DOOR` / `RESTROOM_SPOT` | `(-4.2, 0.0, -0.80)` / `(-4.85, 0.0, -2.75)` | Occluded from Dining Room |
| `ALLEY_SIDE_DOOR` / `ALLEY_BACK_DOOR` | `(2.60, 0.0, 0.85)` / `(2.60, 0.0, -2.75)` | Back secret door connects Kitchen ↔ Alley |
| `SMOKING_SPOT` | `(4.85, 0.0, -1.05)` | Behind exterior brick wall |
| `TABLE_CENTERS` (0 / 1 / 2) | `(-4.5, 0, 1.55)` / `(-1.8, 0, 1.55)` / `(0.85, 0, 1.55)` | 3 red-vinyl booths |
| `TABLE_SEATS` (0 / 1 / 2) | `(-3.82, 0, 1.55)` / `(-1.12, 0, 1.55)` / `(1.52, 0, 1.55)` | Add 2nd seat per booth in Phase C |
| `crate_starter` | `(-1.60, 0.0, -1.55)` | Starter `RAW_BOAR` each night |
| `processor` | `(0.15, 0.0, -1.55)` | `2.2 s` grinder (`KnockedOutBody` → `RAW_*`) |
| `chop_board` | `(-1.55, 0.0, -3.65)` | `RAW_*` → `PREPPED_*` |
| `grill_1` / `grill_2` | `(-0.25, 0, -3.65)` / `(0.85, 0, -3.65)` | `3.5 s` cook, `11.0 s` burn |
| `incinerator` | `(1.90, 0.0, -3.65)` | Burns `EVIDENCE_*` (`-10%` susp) or `BURNT_DISH` |
| `restroom_hide` (`STALL`) | `(-5.85, 0.0, -3.45)` | Hiding spot in Restroom |
| `dumpster_hide` (`DUMPSTER`) | `(5.60, 0.0, -3.65)` | Hiding spot in Smoking Alley |

## 4. `ChefController.try_interact()` Priority Order
1. **`dragged_body != null`:** Load `processor` (`1.60 m`) → Stash in empty `hide_spot` (`1.80 m`) → Drop gently behind Chef.
2. **`held_item != null` & cooked dish:** Serve matching seated customer (`1.85 m`).
3. **Nearest kitchen station (`1.48 m`):** Incinerator burn → Chop place/chop → Grill place → Empty-handed pickup.
4. **`held_item == null`:** Retrieve hidden body (`1.80 m`) → Grab floor `KnockedOutBody` (`1.55 m`) → Pick up loose `ItemEntity` (`1.45 m`).
5. **`held_item != null`:** Drop item on floor (`forward_vec * 0.55`).

## 5. Technical Implementation Checklist (Approved Section 8)
- **Step 0:** Move `test_bite_and_hide_e2e.gd` into `res://tests/`, update master brief Section 7 command.
- **8.1 Balance:** Clean drift `-0.5/s`; permanent suspicion floor (`+15` per escaped witness, capped at `60`, dark-red HUD segment); wrong dish (`50%` base, `$0` tip, `+8` susp).
- **Phase A:** `LURE_SODA` (`3` uses/shift), `prop_wet_sign` at `RESTROOM_DOOR` (`8–10 s` block), `prop_radio` sends seated Boars to `SMOKING_SPOT`.
- **Phase B:** Radial Wake-Up Timer (`25–30 s`, frantic jiggle last `5 s`), `Space` Snooze Bonk (`+15 s`, once), `Q` toss stun (`2.0 s`) on fleeing `PANIC_WITNESS`.
- **Phase C (`C1→C2→C3→C4`):**
  - `C1`: Police raid (`5 s` siren, `18 s` patrol Dining → Restroom → Alley + Kitchen Door peek, `3.0 s` radio call cancelable by blind-side BONK).
  - `C2`: 1 cookable officer/shift (later raids helmeted/unbonkable), `12 s` beeping `EVIDENCE_POLICE_RADIO` (burning gives NO `-10`), Wildcard Dish (`$90`), `+20` perm floor.
  - `C3`: Space Rhino (`*CLANG!*` stuns Chef `1.0 s`, `EVIDENCE_RHINO_HELMET`, no goo), Soap Trap (Restroom sink, 1 active, armed ignored by AI, triggered `#A8F04C` foam = 2 scrubs), Processor `output_remaining` stack (`3× RAW_BOAR`).
  - `C4`: Rude Spitter (separate node from `GooPuddle`, `0.8×` slow, 1 scrub, max 2) & Shover (front-only `1.0 s` knockdown, drops held item, keeps dragged body).
- **Phase D–F:** Morning Newspaper, Disguised Cart, Turbo Mop, Floor Hatch, Overclocked Processor (`1.1 s`), Gamepad, Team Drag (`1.0×`), Door Toss Pass, Distraction Play, Soft PBR (`#19ข` after A/B screenshots).
