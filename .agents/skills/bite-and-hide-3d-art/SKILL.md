---
name: bite-and-hide-3d-art
description: >-
  Defines the Team17 toy-diorama visual style, zero-gore color palette, shader rules,
  approved Soft PBR migration gate, Blender 5.3.1 modeling workflow, and Godot 4.8 .glb
  export pipeline for Bite & Hide in the PlantGame workspace. Use this skill whenever
  creating, sculpting, texturing, lighting, shading, reviewing, or exporting 3D models
  or art assets for Bite & Hide.
---

# Bite & Hide — 3D Art & Blender 5.3.1 Pipeline Skill

## References & Cross-Links
- **Palette, Asset Queue & `bpy` Recipes:** [references/art_bible_and_blender_recipes.md](./references/art_bible_and_blender_recipes.md)
- **Master Spec:** [secretfoods_md_bite_hide_master_brief (1).md](../../../secretfoods_md_bite_hide_master_brief%20%281%29.md) (Sections 6 & 8.8)
- **Dev Integration Skill:** [bite-and-hide-dev](../bite-and-hide-dev/SKILL.md)

## Art Direction & Hard Tone Law
- **Style:** Bright, chunky, adorable **Team17 Toy-Diorama** (*Overcooked!* warmth & soft-beveled low-poly charm).
- **STRICTLY ZERO GORE:** Never depict blood, wounds, meat gore, or horror lighting. Takedowns use slapstick cartoon cues: metallic pan **`BONK!`**, puff clouds, **orbiting golden dizzy stars (`#FFD23F`)**, and glowing alien goo.
- **Triangle Budget:** `300–1,500` tris for food, props, and station appliances; `1,500–3,500` tris for characters.
- **Readability From 3/4 Cutaway Camera (`FOV 35°`, `(0, 12.2, 12.6)`):** Every character silhouette (tusks/cap, antlers, tentacles, rhino horn, cop badge/helmet, grumpy rude brows) and crime-scene puddle must read immediately from top-down 3/4 view.

## Shading Baseline vs. Approved Soft PBR Migration (`#19ข`)
- **Current Verified Baseline (in engine):**
  - Front-cull Toon Outline `next_pass`: `cull_mode = CULL_FRONT`, `grow = true`, `grow_amount = 0.018`, `shading_mode = UNSHADED`, color `#4A2E1B`.
  - Face Atlas material: `TRANSPARENCY_ALPHA`, `shading_mode = UNSHADED`, `render_priority = 2`, `next_pass = null`.
  - Chef accent material tint: P1 Blue `#3B7DD8`, P2 Coral `#F26D5B`.
- **Phase F Migration Gate (`#19ข` — Mandatory):**
  - Owner approved moving to **Soft PBR toy shading** (remove `#4A2E1B` outline, soft beveled geometry, SSAO, warm key / cool shadows).
  - **Do NOT replace baseline shaders blindly:** produce **in-engine A/B screenshots** first, get owner approval, and only then update Section 6 of the master brief.

## Blender 5.3.1 ↔ Godot 4.8 Export Rules
1. **Facing & Pivot Lock:** Build every asset facing **`-Y`** in Blender (`export_yup=True` maps `-Y` → Godot **`+Z`**). Place Object Origin at **bottom-center `(0, 0, 0)`** on the ground plane (`Z = 0`).
2. **Apply Transforms:** `transform_apply(location=False, rotation=True, scale=True)` before exporting.
3. **Keep `assets/blender/.gdignore`:** Source file is `assets/blender/bite_and_hide_kit.blend`. Never remove `.gdignore` or headless Godot `--import` will fail.
4. **Localized Blender Safety:** Always locate shader nodes by type (`next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")`), never by localized display name.
5. **glTF Export Context Fix:** After `read_homefile(use_empty=True)`, wrap `bpy.ops.export_scene.gltf(...)` inside `bpy.context.temp_override(...)` so `active_object` exists.
6. **Optional Paid Tools:** Do not call paid `generate_3d`, `rig_model`, `render_cloud`, `generate_image`, or `generate_video` unless explicitly requested by the user.

## Visual Review & Color Readability Checklist
Before marking any 3D asset done:
- [ ] Reviewed via Blender `look` from `front`, `right`, `top`, `three_quarter`, and gameplay-like 3/4 high angle.
- [ ] Origin at `(0, 0, 0)`, facing **`-Y`**, transforms applied, clean `.glb` exported to `C:\workspace\PlantGame\assets\models\<name>.glb`.
- [ ] **Distinct Fluid Readability:** Check new puddles against existing colors — especially **Soap Trap lime-green (`#A8F04C`)** vs. **Deer teal (`#36E0A8`)**, and **Rude Spitter brownish food splat** vs. glowing crime goo.
- [ ] Ran `godot_console --headless --path "C:\workspace\PlantGame" --import` cleanly.
