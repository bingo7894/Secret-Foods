# Bite & Hide — Art Bible, Asset Queue & Blender 5.3.1 Recipes

## 1. Color Palette (Team17 Toy-Diorama)

| Category | Element | Hex |
| :--- | :--- | :--- |
| **Rooms** | Dining Room Mint / Cream | `#B8E0D2` / `#FFF5E6` |
| **Rooms** | Restroom Sky Tile / Stall | `#A8D8F0` / `#5CAED6` |
| **Rooms** | Kitchen Terracotta / Tile | `#D48A62` / `#F2DEC4` |
| **Rooms** | Smoking Alley Stone / Brick | `#54525B` / `#A65341` |
| **Shading** | Baseline Toon Outline | `#4A2E1B` |
| **Players** | P1 Blue Accent / P2 Coral Accent | `#3B7DD8` / `#F26D5B` |
| **FX / Status** | Dizzy Stars Gold | `#FFD23F` |
| **Crime Goo** | Boar-folk Purple Goo | `#B54CFF` |
| **Crime Goo** | Deer-folk Teal Goo | `#36E0A8` |
| **Crime Goo** | Octo-folk Neon-Orange Goo *(Phase C)* | *(vivid orange, distinct from `#FFD23F`)* |
| **Crime Goo** | Space Police Blue Goo *(Phase C2)* | *(bright electric blue)* |
| **Trap Foam** | Soap Trap Lime-Green Foam *(Phase C3)* | `#A8F04C` *(verify contrast vs. `#36E0A8`)* |
| **Non-Crime** | Rude Spitter Food Splat *(Phase C4)* | *(matte brownish — clearly NOT glowing crime goo!)* |

## 2. Current Lighting & Camera (`scenes/main_diner.tscn`)
- **Tonemap:** ACES (`tonemap_mode = 3`), `exposure = 0.94`, `white = 1.2`, `ambient_light_energy = 0.36`.
- **KeyLight:** `#FFEBC9`, energy `0.96`, soft shadow (`blur = 2.2`, `opacity = 0.68`).
- **RimLight:** `#F2E0C7`, energy `0.34`.
- **Camera3D:** `(0.0, 12.2, 12.6)`, `FOV = 35.0°`.

## 3. Asset Inventory & Approved Asset Queue

### Implemented (7 `.glb` Models in `assets/models/`)
- `chef_player.glb`
- `alien_boar.glb`
- `alien_deer.glb`
- `item_meat_boar.glb`
- `item_meat_deer.glb`
- `item_plate_dish.glb`
- `prop_diner_booth.glb`
- Shared face atlas: `assets/textures/face_atlas.png` (and `*_face_atlas.png` per character).
- Master Blender file: `assets/blender/bite_and_hide_kit.blend` (protected by `assets/blender/.gdignore`).

### Approved Upcoming Assets (Phases A–F)
- **Phase A Props:** `prop_wet_sign.glb` (yellow Wet Floor Sign), `prop_radio.glb` (squeaky retro Diner Radio), Fizzy Chili Soda glass.
- **Phase C Characters & Props:**
  - `alien_octo.glb` + Takoyaki dish (`$85`).
  - Space Police Officer (cookable variant) + **Helmeted Officer** (unbonkable variant) + beeping `EVIDENCE_POLICE_RADIO`.
  - Space Rhino + `EVIDENCE_RHINO_HELMET` (yellow hard hat) + Soap Trap bar/bubble prop.
  - Rude Customer visual telegraph (grumpy brows/icon).
- **Phase D Props:** Disguised Serving Cart (with removable tablecloth), Turbo Mop.
- **Phase F Hero Props (`.glb` replacing current greybox stations):**
  - Meat Processor (chunky stainless/red funnel grinder)
  - Alley Dumpster (separate animated lid pivot)
  - Restroom Stall (separate animated door pivot)
  - Frying Pan (handheld)
  - Mop (handheld)
  - Incinerator (glowing cartoon furnace)

## 4. Localized-Safe Blender 5.3.1 glTF Export Helper
```python
import bpy

def get_bsdf(mat: bpy.types.Material):
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")

def export_selected_glb(filepath: str, active_obj):
    win = bpy.context.window
    screen = win.screen
    area = next(a for a in screen.areas if a.type == "VIEW_3D")
    region = next(r for r in area.regions if r.type == "WINDOW")
    selected = list(bpy.context.selected_objects)
    with bpy.context.temp_override(
        window=win,
        screen=screen,
        area=area,
        region=region,
        active_object=active_obj,
        selected_objects=selected,
    ):
        bpy.ops.export_scene.gltf(
            filepath=filepath,
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_apply=True,
        )
```
