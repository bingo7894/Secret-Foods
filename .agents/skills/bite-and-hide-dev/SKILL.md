---
name: bite-and-hide-dev
description: >-
  Implements and verifies Godot 4.8 GDScript systems, scenes, customer/police/rhino
  AI, stealth takedown mechanics, stations, HUD, audio, and headless E2E tests for
  Bite & Hide in the PlantGame workspace. Use this skill whenever editing code,
  scenes, physics layers, or running QA checks for Bite & Hide.
---

# Bite & Hide — Godot 4.8 Development Skill

## Source of Truth & Spec-Lock Discipline
- **Master Spec:** [secretfoods_md_bite_hide_master_brief (1).md](../../../secretfoods_md_bite_hide_master_brief%20%281%29.md) (owner-approved Checklist `#1–#24`, `#19ข` Soft PBR, `#22B` reactive police Night 2+, C3 Rhino, C4 Rude Customers).
- **Deep Technical Reference:** [references/architecture_and_specs.md](./references/architecture_and_specs.md) — script table, exact coordinates, interaction priority, state machines, and Phase A–F dev checklist.
- **Sibling Skills:** [bite-and-hide-design](../bite-and-hide-design/SKILL.md) (locked balance & progression) | [bite-and-hide-3d-art](../bite-and-hide-3d-art/SKILL.md) (Blender 5.3.1 & materials).
- **Baseline vs. Approved vs. Unapproved:**
  - Sections **2–6** = **verified baseline** (do not rewrite spec facts until code/assets actually change).
  - Section **8** = **approved expansions** — follow locked order: **Step 0** (repo hygiene) → **Step 1** (playtest & 8.1/8.2) → **Phase A** (Lure Soda first) → **B** → **C** (`C1 → C2 → C3 → C4`) → **D** → **E** → **F**.
  - Section **9** = unapproved; **Section 8.9** = deferred/parked/cut — do **not** implement without owner approval.
- **Ignore Legacy Archive:** Never touch or reference `_archive_sneeze_grow/`.

## Godot 4.8 Architecture & Critical Rules

### Physics Layers (`project.godot`)
- **Layer 1 (`1`):** `World` — walls, booths, physical collision.
- **Layer 2 (`2`):** `VisionWall` — **cutaway walls ONLY** (walls use `collision_layer = 3`). `AlienCustomer.can_see_point()` raycasts with `collision_mask = 2`.
- **Layer 3 (`4`):** `Characters` — `ChefController` & `AlienCustomer` sit on layer `4`, colliding with mask `1`.

### GDScript 4.3–4.8 Compatibility & Gotchas
- **No `Dictionary[K, V]` typed syntax** — use plain `Dictionary`.
- **Explicit loop types:** Annotate array loop vars (e.g., `for p: String in [...]`) for Godot 4.8 strict type inference.
- **Keep `call_deferred("start_night", 1)`** in `DinerGameManager._ready()` (prevents `Parent node is busy setting up children`).
- **Keep `assets/blender/.gdignore`** intact so headless `--import` never tries to invoke Blender on `.blend` files.
- **Single-Writer Lock Files:** Avoid concurrent edits across agents to `project.godot`, `scenes/main_diner.tscn`, `scripts/diner_game_manager.gd`, and `assets/blender/bite_and_hide_kit.blend`.

### Core Gameplay Code Contracts (Do Not Break)
- **Processor Hand-off Order:** Always call `diner_world.start_processing_body(st, dragged_body)` **before** `game_manager.consume_knocked_body(dragged_body)` so `body.species` is read before `queue_free()`.
- **Processor Multi-Output Stack (`Boar 2×`, `Rhino 3×`):** Track `output_remaining` on the station; picking up one piece reveals the next; block new bodies (`BUSY`) while `output_remaining > 0`; reset on `start_night()`.
- **Evidence Isolation:**
  - `get_active_evidence_count()` counts uncleaned `GooPuddle`s + loose `EVIDENCE_*` items + **unhidden** `KnockedOutBody` instances (floor or dragged).
  - **Rude Spitter splats (C4)** MUST be separate from `GooPuddle` so vision cones, Space Police, and `get_active_evidence_count()` ignore them (`Space` priority: `BONK > crime goo > spit`).
  - **Soap Trap armed state (C3)** is not evidence and ignored by vision cones/police; triggered **lime-green foam (`#A8F04C`)** IS active evidence.
  - Ensure seated diners cannot be accidentally bonked while mopping near a booth.

## Procedure: Adding a Station, Hiding Spot, Species, or Evidence Item
1. Verify it belongs to the **active phase** in Section 8 of the master brief (not deferred/cut).
2. Add constants/coordinates in `scripts/diner_world.gd` (or `ItemKind` / `Species` enums in `item_entity.gd` / `alien_customer.gd`) and update `reset_starter_crate()` so night restarts wipe state cleanly.
3. Wire `ChefController.try_interact()` keeping the locked priority order in [references/architecture_and_specs.md](./references/architecture_and_specs.md).
4. Add matching SFX in `scripts/diner_sound.gd` if needed (procedural PCM `AudioStreamWAV`).
5. Run the **Headless Verification Gate** below and extend the E2E script with assertions for the new mechanic.

## Verification Gate (Mandatory Before Reporting Done)
```powershell
# 1. Required after adding any new class_name script or .glb asset
godot_console --headless --path "C:\workspace\PlantGame" --import

# 2. Run E2E regression test
godot_console --headless --path "C:\workspace\PlantGame" --script "res://tests/test_bite_and_hide_e2e.gd"
```
- **Pass criteria:** Output prints `PASS: true` and exits with code `0`.
- Harmless Windows sandbox logs (`user://logs/godot.log`, `EditorPaths` AppData) are expected and do not indicate failure.
