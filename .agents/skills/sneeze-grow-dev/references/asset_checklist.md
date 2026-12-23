# Sneeze & Grow — Modular 3D Asset Checklist

## Shared Standards (Apply to Every Asset)
- **Format:** `.glb` exported from Blender with applied Scale & Rotation.
- **Scale Lock:** `1 Grid Tile = 1.0 × 1.0 m`, Table height = `0.8 m`, Player height = `1.2 m`.
- **Origin / Pivot:** Bottom-center (base) of the mesh so Godot placement and `Tween` squash-stretch anchor cleanly.
- **Textures:**
  - `palette_main_256.png` — single shared `256×256` color palette (flat UV mapping).
  - `face_atlas.png` — single UV-swap face decal sheet with `4–6` emotions: `normal`, `hold/anticipation`, `shocked`, `happy`, `exhausted` (optional 6th: `sleepy/angry`).
- **Plant Rigging Rule:** **No Armature / No Rig** on any plant. Animate via Godot `Tween` from base pivot.
- **Produce Tags:** Handled in Godot via shaders/scale/particles (`Roasted`, `Burnt`, `Juicy`, `Fizzy`, `Hand-Tossed`) — do not export separate tag variants.

---

## Phase 0: Visual Target Mockup (2–3 Days)
Goal: Lock proportions, color palette, lighting (soft shadows + rim light), and Blender ↔ Godot scale before Phase 1 greyboxing.

- [x] `palette_main_256.png` — `256×256` shared toy-like color palette.
- [x] `face_atlas.png` — UV-swap face sheet (`4–6` expressions; at least `normal` ready for mockup).
- [x] `table_tile_test.glb` — 1 modular table tile (`1.0 × 1.0 m`, top surface at `0.8 m` height).
- [x] `pot_standard.glb` — standard reusable plant pot (shared by all plants).
- [x] `plant_sneeze_chili.glb` — no-rig chili plant, pivot at base, face decal plane.

---

## Phase 2: Core 3D Asset Kit (~11 Pieces)
Goal: Replace Phase 1 greybox primitives once Gate 1 (Fun Check) passes.

### Environment & Props (5 pieces)
- [x] `pot_standard.glb` — finalize if refined after Phase 0.
- [x] `table_tile.glb` — modular floor tile (`1.0 × 1.0 m`, height `0.8 m`).
- [ ] `table_edge.glb` — modular wooden rim/edge trim.
- [x] `delivery_basket.glb` — goal basket (`1.0 × 1.0 m` footprint).
- [x] `wave_bell.glb` — bell prop to trigger Active Wave phase.

### Plants — Prototype Set (4 pieces, No Rig)
- [x] `plant_sneeze_chili.glb` — pivot at base, face decal plane.
- [x] `plant_popcorn.glb` — corn cob plant, pivot at base, face decal plane.
- [x] `plant_shy_cloud.glb` — floating cloud plant (elevated mesh offset or mounted visually above tile center so produce passes underneath).
- [x] `plant_bouncy_shroom.glb` — tilted cap clearly indicating launch direction.

### Produce — Prototype Set (1 piece)
- [x] `produce_popcorn.glb` — small rounded popcorn mesh (tags via shader/particles).

### Character Base & Prototype Tools (1 base rig + 2 tool attachments)
- [x] `player_base.glb` — chunky toy character (`1.2 m` tall) with **1 Armature** and **4 animations**:
  - `Idle`
  - `Run`
  - `Carry`
  - `Swing_Use`
  - Include hand attachment bone/socket and hat/head attachment point.
- [x] `tool_leaf_paddle.glb` — attaches to hand bone.
- [x] `tool_leaf_blower.glb` — attaches to hand bone.

---

## Phase 3: Alpha Asset Kit (~10 Pieces)
Goal: Fill out the 10-day Run roster, Solo helper, and saboteurs.

### Plants — Alpha Set (4 pieces, No Rig)
- [ ] `plant_plump_berry.glb` — strawberry plant, directional indicator clear.
- [ ] `plant_bongo_melon.glb` — melon drum plant, pivot at base.
- [ ] `plant_chomp_trap.glb` — flytrap plant (use simple mesh swap or shader/tween snap without full armature if feasible).
- [ ] `plant_pollen_puff.glb` — dandelion plant, directional lean or face alignment.

### Produce — Alpha Set (1 piece)
- [ ] `produce_berry.glb` — plump berry mesh (reuse shaders/particles for `Juicy`, `Roasted`, `Burnt`, `Fizzy`, `Hand-Tossed`).

### Remaining Role Tools (2 pieces)
- [ ] `tool_spark_can.glb` — watering can + match hybrid, attaches to hand bone.
- [ ] `tool_tape_gun.glb` — tape gun, attaches to hand bone.

### Solo Helper & Saboteurs (3 pieces)
- [ ] `helper_scarecrow.glb` — automated Solo paddle helper (`1.0 × 1.0 m` tile footprint).
- [ ] `saboteur_sleepy_cat.glb` — curled cat occupying 1 tile (sleeping/startled).
- [ ] `saboteur_thief_beetle.glb` — small beetle patrolling table edges.

### Optional Phase 3 Stage Polish (as needed)
- [ ] `tile_sunbeam_overlay.glb` — visual marker for Heat special tile.
- [ ] `relic_vote_pad.glb` — floor pressure pad for Shop/Relic voting.
- [ ] `faucet_refill.glb` — corner refill station for Spark Can charges.
