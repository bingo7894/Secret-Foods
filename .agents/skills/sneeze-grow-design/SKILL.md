---
name: sneeze-grow-design
description: >-
  Defines game systems design, economy and combo balancing, plant/relic/role/saboteur
  design rules, 1-4P scaling, and 10-day stage and boss level design procedures for
  Sneeze & Grow. Use this skill whenever designing levels, grid layouts, boss mechanics,
  new plants, relics, roles, produce tag synergies, quotas, or difficulty curves in
  the PlantGame workspace.
---

# Sneeze & Grow — Game Systems & Level Design Skill

## Source of Truth & Cross-Links
- **Locked Core GDD:** [sneeze_grow_game_design_idea.md](../../../sneeze_grow_game_design_idea.md) — core loop, stimuli, tags, plants, roles, saboteurs, and stage progression.
- **Templates & Balance Tables:** [references/balance_and_level_templates.md](./references/balance_and_level_templates.md) — 10-day quota/scaling table, ASCII/JSON level blueprints, plant/relic balance templates, and playtest tuning matrix.
- **Technical Implementation:** Load [sneeze-grow-dev](../sneeze-grow-dev/SKILL.md) when translating designs into Godot `PlantData` resources, `GridManager` stage data, or `ProjectileArc` rules.

## Core Systems Design Pillars

### 1. Automation vs. Active Rescue Balance
- A well-built table layout should reliably deliver **~70–85%** of the daily Quota (rewarding clever setup planning).
- Active player actions during the **Active Wave** (`Leaf Paddle`, `Leaf Blower`, `Spark Can`, `Tape Gun`, Chomp Trap timing taps, and clearing saboteurs) should push payouts to **100%–250%+**, fueling the shop snowball.
- Never design a stage or plant combo where players sit idle after ringing the bell, nor one where setup choices feel meaningless.

### 2. Stimulus Graph & Termination Rules
- Every mechanic must communicate through the 4 core stimuli: **`Heat`**, **`Water`**, **`Sound`**, **`Impact`**.
- Produce modifications use the 5 **Produce Tags**: `Roasted` (`+50%`), `Burnt` (`0` value, acts as a free `Heat` spark on landing), `Juicy` (`+30%` size, `+50%` value, extinguishes fire), `Fizzy` (`+1` bounce tile, `+1` combo counter), and `Hand-Tossed` (`×1.5` value).
- Enforce **`max_charges = 3` per day** (`Exhausted` state) on every plant so infinite loops always terminate unless players actively re-awaken or manually continue the chain.

### 3. Scoring & Shop Economy
- **Payout Formula:** `Payout = BaseValue × TagMultiplier × ChainMultiplier` where `ChainMultiplier = 1.0 + (chain_step × 0.15)`.
- Passing daily Quota should afford **`1–2` new plants** (or `1` plant + `1` upgrade/table expansion) in the Shop Phase so power visibly escalates.
- Relic voting always presents **3 distinct archetypes**:
  1. **Co-op Interaction** (rewards passing, positioning near teammates, or competing on vote pads)
  2. **Element / Tag Synergy** (amplifies a stimulus or Produce Tag combo)
  3. **Risk-Reward / Economy** (trades safety or table space for bigger multipliers)

### 4. 1–4P Scaling Rule
- Scale **Quota**, **table space**, and **saboteur pressure** by player count (`1P: 1.0×`, `2P: 1.75×`, `3P: 2.4×`, `4P: 3.0×`).
- **Never** scale projectile speed or plant anticipation delay (`0.15–0.25s`) with player count — player muscle memory must stay identical from Solo to 4P.
- Solo (`1P`) always keeps `+20s` Setup time, role swapping during Setup, and the **Auto Scarecrow** covering 1 tile.

## Procedure: Designing a New Plant, Relic, or Saboteur
1. **Identify the Graph Gap:** Assign a clear archetype (*Trigger / Processor / Weather / Producer / Relay / Multiplier / Delay-Risk / Loop-Bridge*) that enriches the 4-stimulus graph without duplicating an existing plant.
2. **Define Exact Rules:** Specify Input stimulus, Output stimulus, tile range/direction, `max_charges` (default `3`), shop cost, base value, and Produce Tag interaction (e.g., what happens if hit by `Heat` twice or soaked by `Water`).
3. **Check Combos & Risk:** Verify **at least 2 synergistic combos** with existing plants AND **1 readable risk/failure mode** (e.g., burning, wetting dry corn, swallowing if untapped, friendly-fire displacement).
4. **Add an Active Wave Hook:** Specify what a player can do mid-wave to boost, rescue, or trigger it manually (paddle deflection, blower push, Spark Can wake-up, Tape Gun brake).
5. **Confirm Solo & Tech Compatibility:** Ensure Solo can still use it cleanly, trajectories stay deterministic (no `RigidBody3D` physics), and visuals rely on `Mat_FaceAtlas` / shaders / particles rather than duplicate per-tag 3D meshes.

## Procedure: Designing a Stage / Day Layout (10-Day Run)
1. **Match the 10-Day Pacing Curve:**
   - **Days 1–2 (Introduce):** Clean `5×5` grid to teach core chains and paddle rescues.
   - **Days 3–4 (Add Friction):** Introduce saboteurs (`Sleepy Cat` Day 3+, `Thief Beetle` Day 4+) and special tiles (`Sunbeam` / `Hole`).
   - **Day 5 (Mini-Boss Twist):** `Wind Gust` pushes all projectile arcs `+1` tile right.
   - **Days 6–9 (Spatial Expansion):** Expand to `6×6` or **Split Table** requiring cross-gap routing.
   - **Day 10 (Final Boss):** `Giant Cat` (`2×2` threat) + `Moving Basket` rail.
2. **Author as ASCII Blueprint + Metadata:** Use the tile codes (`.`, `#`, `S`, `W`, `B`, `G`, `F`, `X`) and JSON schema in [references/balance_and_level_templates.md](./references/balance_and_level_templates.md).
3. **Enforce Spatial Constraints:**
   - Guarantee **at least 2 viable routing paths** from table center to the delivery basket (`B`) — avoid single-solution puzzles.
   - Keep **Split Table chasms exactly `1` tile wide** (crossable by `Bouncy Shroom` 2-tile jump, `Fizzy` `+1`, `Pollen Puff` 3-tile bridge, or player throw/paddle).
   - Reserve **`1.5–2.0 m` clear walkway** around the entire outer perimeter so 4 players never body-block.
   - Limit **Boss Days to 1–2 clean, readable global modifiers** counterable by player Roles — never pile on random un-telegraphed chaos.

## Design & Playtest Verification Checklist
Before finalizing a level, plant, relic, or balance tweak, confirm:
- [ ] Good setup alone hits ~70–85% Quota; active rescue clearly pushes past 100%–250%+.
- [ ] Every stage has at least 2 distinct viable combo paths to `B`.
- [ ] Any Split Table chasm is strictly `1` tile wide and crossable by multiple tools/plants.
- [ ] `1.5–2.0 m` perimeter walkway exists for 4P movement around the grid.
- [ ] Plant `max_charges = 3` (`Exhausted`) terminates infinite loops cleanly.
- [ ] Projectile speed and `0.15–0.25s` anticipation delay are unchanged across 1–4P.
- [ ] Solo (`1P`) remains fair and winnable with Auto Scarecrow + `+20s` Setup time.
