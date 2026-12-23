---
name: sneeze-grow-3d-art
description: >-
  Defines the visual art direction, color palette, stylized toy-diorama modeling standards,
  Blender MCP workflow (execute_blender_code, look, optional generate_3d/rig_model), and
  Godot 4 .glb export pipeline for Sneeze & Grow. Use this skill whenever creating,
  sculpting, lighting, texturing, rigging, reviewing, or exporting 3D models and art assets
  in Blender for the PlantGame workspace.
---

# Sneeze & Grow — 3D Art & Blender Skill

## References & Scope
- **Art Bible & `bpy` Recipes:** [references/art_bible_and_recipes.md](./references/art_bible_and_recipes.md) — shared hex color palette, exact meter envelopes, `face_atlas.png` UV layout, and localized-Blender-safe Python helpers.
- **Asset Queue & Filenames:** [asset_checklist.md](../sneeze-grow-dev/references/asset_checklist.md) — Phase 0, Phase 2, and Phase 3 deliverables.
- **Game Design Source of Truth:** [sneeze_grow_game_design_idea.md](../../../sneeze_grow_game_design_idea.md) — plant personalities, stimuli, roles, and saboteurs.

## Art Direction ("Toy-like Diorama" — *Overcooked!* / *PlateUp!* vibe)
- **Chunky, Soft-Beveled Low-Poly:** Target **`300–1,500` triangles** for plants, props, and produce; **`1,500–3,500` triangles** for the player base character. Use smooth shading with `1–2` bevel or subdiv segments — never raw sharp boxes or noisy high-poly sculpts.
- **Top-Down Readability (`~55°` camera angle):** Every directional plant **must** telegraph its forward direction unmistakably through silhouette (tip, cap tilt, lean, spout, or face).
- **Toy-Vinyl Material Baseline:** Use `Principled BSDF` with `Roughness 0.55–0.70`, `Specular IOR Level 0.35–0.45`, `Metallic 0.0`. Reserve metal values (`Metallic 0.85`, `Roughness 0.25`) only for brass/metal props such as `wave_bell.glb`.

## Blender ↔ Godot Coordinate, Scale & Rig Rules
- **Scale Lock:** `1 Grid Tile = 1.0 × 1.0 m`, table top `0.80 m`, player height `1.20 m`, plants fit within `0.75 × 0.75 m` footprint (`0.45–0.85 m` tall), produce `0.24–0.32 m` diameter.
- **Facing Lock (`-Y` in Blender):** Build every asset facing **`-Y`** in Blender (matches Blender Front view, `look(views=["front"])`, and `rig_model`). Exporting `.glb` with `export_yup=True` maps Blender `-Y` → Godot `+Z` consistently across all assets.
- **Origin / Pivot Lock:** Place object origin at bottom-center `(0, 0, 0)` on the ground/pot-seat plane (`Z = 0`) so Godot grid placement and Squash-Stretch `Tween` anchor cleanly.
- **No-Rig Plants:** Never add Armatures/Rigs to plants. Godot drives anticipation, shake, tilt, and Squash-Stretch via `Tween`.
- **Shared Kit Rules:**
  - Reuse `pot_standard.glb` for all potted plants.
  - Use the shared color palette (`palette_main_256.png` / Art Bible hex table).
  - Map faces onto a slightly offset decal patch using material **`Mat_FaceAtlas`** (`4×2` UV grid) so Godot switches expressions via `uv1_offset`.
- **Single Player Base Rig:** Build 1 chunky chibi character (`1.20 m`, A-pose facing `-Y`) with 4 animations (`Idle`, `Run`, `Carry`, `Swing_Use`) plus hand and head attachment bones.
- **No Duplicate Tag Meshes:** Do **not** model separate `Roasted`, `Burnt`, `Juicy`, `Fizzy`, or `Hand-Tossed` meshes — Godot applies those via shaders, scale, and particles.

## Blender MCP Modeling Workflow
1. **Inspect first:** Call `get_addon_status` and `get_scene_info` before running edits.
2. **Choose creation method:**
   - **Default:** Procedural Python modeling via `execute_blender_code` (free, exact dimensions, clean low-poly topology, fast iteration).
   - **Optional Paid Tools:** Use `generate_3d` or `rig_model` **only** when explicitly requested by the user (1–3 min, may consume credits). Normalize any imported/generated model via its `world_bounding_box` to match meter scale, ground at `Z = 0`, and face **`-Y`**.
   - Never call `render_cloud`, `generate_image`, or `generate_video` unless the user explicitly asks.
3. **Localized Blender Python Safety:**
   - Look up shader nodes by `type`, never by localized name:
     `bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")`
   - Never hardcode enum identifiers; inspect `bl_rna.properties[...].enum_items` or catch `TypeError` when setting `scene.render.engine`.
   - Always write colors to `Principled BSDF` `Base Color` (not only `material.diffuse_color`).
4. **Visual Review with `look`:**
   - Fast iteration pass:
     `look(mode="angles", views=["front", "right", "top", "three_quarter"], shading="material", max_size=512, target=[...])`
   - Final silhouette & gameplay-camera check (includes `~55°` top-down angle `[0.7, -0.7, 1.1]`):
     `look(mode="angles", views=["front", "top", "three_quarter", [0.7, -0.7, 1.1]], shading="rendered", max_size=768, target=[...])`
5. **Export `.glb` for Godot 4:**
   - Apply Rotation & Scale (`transform_apply(location=False, rotation=True, scale=True)`), confirm pivot is `(0, 0, 0)` and facing is `-Y`.
   - Export selected asset only to `C:\workspace\PlantGame\assets\models\<asset_name>.glb` using `export_format='GLB'`, `use_selection=True`, `export_yup=True`, `export_apply=True`.

## Asset Verification Checklist
Before finishing any 3D asset, confirm:
- [ ] Triangle count within budget (`300–1,500` plants/props/produce; `1,500–3,500` player base).
- [ ] World bounding box fits exact envelope in [references/art_bible_and_recipes.md](./references/art_bible_and_recipes.md).
- [ ] Asset faces **`-Y`** in Blender with Origin/Pivot at bottom-center `(0, 0, 0)`.
- [ ] Plants have **no Armature**; face decal uses `Mat_FaceAtlas` on `4×2` UV grid (where applicable).
- [ ] `look` review checked from front, right, top, three-quarter, and gameplay angle `[0.7, -0.7, 1.1]`.
- [ ] Exported `.glb` saved to `C:\workspace\PlantGame\assets\models\<asset_name>.glb`.
