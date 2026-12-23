---
name: sneeze-grow-dev
description: >-
  Provides the locked-in architecture, Godot 4 coding conventions, Blender-to-Godot
  3D modeling standards, and phase workflow for developing the Sneeze & Grow game.
  Use this skill whenever implementing features, GDScript/scenes, plants, roles,
  produce tags, or 3D assets in the PlantGame workspace.
---

# Sneeze & Grow Development Skill

## Source of Truth & Phase Discipline
- Always treat [sneeze_grow_game_design_idea.md](../../../sneeze_grow_game_design_idea.md) as the design source of truth for gameplay rules, plants, produce tags, roles, saboteurs, and stage progression.
- Load the [sneeze-grow-design](../sneeze-grow-design/SKILL.md) skill whenever designing or tuning levels, quotas, boss modifiers, new plants, relics, or 1–4P balance.
- **Greybox First:** Complete and validate Phase 1 (Greybox Core Prototype with primitive meshes and the first 4 plants) before building final 3D assets in bulk.
- Keep scope tied to the current phase: do not prematurely implement Phase 3/4 systems when working on Phase 0/1 unless requested.

## Godot 4 Architecture Rules

### Recommended Folder Layout
```text
assets/         # Exported .glb models, 256x256 palette, face atlas, audio
data/plants/    # PlantData (.tres) resources
scenes/         # Grid, plants, projectiles, player, UI, stages
scripts/        # GDScript core systems (GridManager, BasePlant, ProjectileArc, etc.)
```

### Core Systems
- **Data-Driven Plants:** Store plant properties in `PlantData` (`Resource` `.tres`) rather than hardcoding stats across scripts.
- **Grid Management (`GridManager.gd`):**
  - Store placed plants in `Dictionary[Vector2i, BasePlant]`.
  - Provide `grid_to_world()` and compute **Preview Arc** from the exact same trajectory math used during the Active Wave.
- **Stimulus & Stamina (`BasePlant.gd`):**
  - Handle all 4 stimuli (`Heat`, `Water`, `Sound`, `Impact`) via `receive_stimulus(type: StimulusType, source_dir: Vector2i, payload)`.
  - Enforce an **anticipation delay of `0.15–0.25s`** (paired with Squash-Stretch/shake) before emitting output.
  - Enforce **`max_charges = 3` per day** (visualized as 3 buds/dots above the pot). When exhausted, enter the `Exhausted` state until reset or awakened by a player tool.
- **Deterministic Projectiles (`ProjectileArc.gd`):**
  - **Never use `RigidBody3D`** for bounced produce or chain-reaction projectiles.
  - Move projectiles using a **Parabola Tween** from `start_pos` to `end_pos` over `duration`.
  - Set a **Forgiving Hitbox (~1.5× visual mesh size)** for mid-air player paddle/blower interactions.
- **Netcode-Ready Action Boundary:**
  - Route player actions through explicit `request_*` functions (e.g., `request_place_plant()`, `request_rotate_plant()`, `request_hit_projectile()`, `request_use_tool()`) even in Local Prototype mode.
  - In Phase 4, wrap these entry points with Host-Authoritative `@rpc` using `ENetMultiplayerPeer` (plus `GodotSteam` later) and sync only player transforms via `MultiplayerSynchronizer`.

## Procedure: Adding a New Plant
1. Create a new `PlantData` resource in `data/plants/<plant_name>.tres` defining stimuli Input/Output, target range/direction, `max_charges = 3`, cost, and mesh/scene reference.
2. Create or extend a scene inheriting `BasePlant` and implement its `receive_stimulus()` output behavior using `0.15–0.25s` anticipation delay and `ProjectileArc` (never `RigidBody3D`).
3. Wire interactions with Produce Tags (`Roasted`, `Burnt`, `Juicy`, `Fizzy`, `Hand-Tossed`) via shader/particle signals instead of separate produce meshes.
4. Configure the Preview Arc calculation and verify the 3-charge indicator and `Exhausted` state visuals.
5. Verify the plant works inside a combo chain without causing an uncapped infinite loop.

## Procedure: Blender-to-Godot 3D Modeling Standards
Load the [sneeze-grow-3d-art](../sneeze-grow-3d-art/SKILL.md) skill whenever creating, editing, lighting, rigging, reviewing, or exporting 3D models in Blender.
Refer to [references/asset_checklist.md](./references/asset_checklist.md) for the full phase-by-phase asset queue and target filenames.

- **Scale Lock:** `1 Grid Tile = 1.0 × 1.0 m`, table height `0.8 m`, player height `1.2 m`. Apply transforms in Blender before exporting `.glb`.
- **Single Palette Texture:** Use one shared `256×256` color palette PNG across the whole game with flat UV mapping (no complex per-model unwrapping).
- **Shared Pot Mesh:** Model 1 standard pot and reuse it for all potted plants.
- **No-Rig Plants:** Do **not** add Armatures/Rigs to plants. Place each plant's **Origin/Pivot at the base** where it meets the pot/tile so Godot `Tween` animations drive Squash-Stretch, tilt, and shake.
- **Single Face Decal Atlas:** Use one UV-swap texture atlas containing `4–6` expressions (`normal`, `anticipation/hold`, `shocked`, `happy`, `exhausted`) mapped onto a face plane decal.
- **Single Player Base Rig:** Build 1 chunky character rig with 4 animations (`Idle`, `Run`, `Carry`, `Swing/Use`). Differentiate players via outfit color, hats, and hand-bone tool attachments.
- **Produce Tag Visuals:** Represent tags (`Roasted`, `Burnt`, `Juicy`, `Fizzy`, `Hand-Tossed`) using shaders, scale, and particles in Godot — do not model duplicate meshes per tag.

## Verification Checklist
Before finishing a feature or asset, confirm:
- [ ] Scale matches `1 tile = 1.0 × 1.0 m` (table `0.8 m`, player `1.2 m`).
- [ ] Preview Arc lands on the exact same grid cell as the runtime `ProjectileArc`.
- [ ] No `RigidBody3D` is used for chain-reaction produce projectiles.
- [ ] `BasePlant` stops after `3` charges and enters `Exhausted` (preventing infinite loops).
- [ ] Player actions pass through `request_*` functions for clean Phase 4 `@rpc` wrapping.
- [ ] Exported `.glb` plants have no Armature and have their Origin/Pivot at the base.
