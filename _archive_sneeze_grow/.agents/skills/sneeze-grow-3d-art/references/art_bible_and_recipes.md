# Sneeze & Grow — Art Bible & Blender `bpy` Recipes

## 1. Color Palette (`palette_main_256.png` — 8×8 Grid, `32×32 px` per slot)
Use sRGB hex values below when generating the palette texture or assigning Principled BSDF colors. Convert sRGB → Linear inside Blender scripts (recipe in Section 4).

| Group | Name | sRGB Hex | Slot `(col, row)` | Roughness / Metallic |
| :--- | :--- | :--- | :--- | :--- |
| **Neutrals** | Terracotta Pot | `#C96A42` | `(0, 0)` | `0.65 / 0.0` |
| **Neutrals** | Soil | `#4E342E` | `(1, 0)` | `0.85 / 0.0` |
| **Neutrals** | Cream Table Wood | `#E8CFA6` | `(2, 0)` | `0.62 / 0.0` |
| **Neutrals** | Table Trim | `#8C5A3C` | `(3, 0)` | `0.65 / 0.0` |
| **Neutrals** | Basket Weave | `#D4A359` | `(4, 0)` | `0.68 / 0.0` |
| **Neutrals** | Brass Bell | `#F2C14E` | `(5, 0)` | `0.25 / 0.85` |
| **Foliage** | Fresh Leaf | `#5CC24E` | `(0, 1)` | `0.58 / 0.0` |
| **Foliage** | Deep Foliage | `#2F8F3E` | `(1, 1)` | `0.62 / 0.0` |
| **Foliage** | Lime Accent | `#A8E05F` | `(2, 1)` | `0.56 / 0.0` |
| **Plants/FX** | Chili Red | `#E83F38` | `(0, 2)` | `0.52 / 0.0` |
| **Plants/FX** | Ember Orange | `#FF8C2E` | `(1, 2)` | `0.55 / 0.0` |
| **Plants/FX** | Corn Gold | `#FFD23F` | `(2, 2)` | `0.58 / 0.0` |
| **Plants/FX** | Cloud White | `#F4FAFF` | `(3, 2)` | `0.70 / 0.0` |
| **Plants/FX** | Rain Blue | `#8AD4FF` | `(4, 2)` | `0.52 / 0.0` |
| **Plants/FX** | Shroom Coral | `#FF5D8F` | `(5, 2)` | `0.56 / 0.0` |
| **Plants/FX** | Berry Crimson | `#E63963` | `(6, 2)` | `0.52 / 0.0` |
| **Plants/FX** | Melon Teal | `#2FA876` | `(7, 2)` | `0.58 / 0.0` |
| **Plants/FX** | Chomp Purple | `#8E4EC6` | `(0, 3)` | `0.58 / 0.0` |
| **Plants/FX** | Pollen Cream | `#FFF3B0` | `(1, 3)` | `0.66 / 0.0` |
| **Character** | Ink Eye / Outline | `#231F20` | `(0, 4)` | `0.45 / 0.0` |
| **Character** | Cheek Blush | `#FF99A8` | `(1, 4)` | `0.65 / 0.0` |
| **Character** | Warm Skin | `#FFD5B8` | `(2, 4)` | `0.60 / 0.0` |
| **Character** | P1 Apron Teal | `#26B0B0` | `(3, 4)` | `0.65 / 0.0` |
| **Character** | P2 Apron Coral | `#F26D5B` | `(4, 4)` | `0.65 / 0.0` |
| **Character** | P3 Apron Amber | `#F2B138` | `(5, 4)` | `0.65 / 0.0` |
| **Character** | P4 Apron Violet | `#9B72CF` | `(6, 4)` | `0.65 / 0.0` |

> **Baseline `Principled BSDF` Specular:** Set `Specular IOR Level` to `0.35–0.45` (if socket exists on the active Blender version) for a soft toy-vinyl sheen without greasy plastic highlights.

---

## 2. Exact Dimension Envelopes (Meters)
All assets face **`-Y`** in Blender with Origin/Pivot at bottom-center `(0, 0, 0)`.

| Asset Category | Footprint (`X × Y`) | Height (`Z`) | Tri Budget | Special Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Table Tile** (`table_tile*.glb`) | `1.00 × 1.00 m` | `0.80 m` top surface | `100–400` | Bevel top rim slightly so tiles read as a crisp grid. |
| **Standard Pot** (`pot_standard.glb`) | `Ø 0.52 m` rim, `Ø 0.38 m` base | `0.36 m` | `300–600` | Soil cap recessed `0.04 m` inside rim. |
| **Plants (Standard)** | `≤ 0.75 × 0.75 m` | `0.45–0.85 m` | `300–1,500` | Origin at soil-seat base `Z = 0`; no Armature. |
| **Shy Cloud** (`plant_shy_cloud.glb`) | `≤ 0.80 × 0.65 m` | Mesh at `Z = 0.70–1.05 m` | `300–900` | Pivot stays at `Z = 0` so produce rolls freely underneath. |
| **Produce** (`produce_*.glb`) | `Ø 0.24–0.32 m` | `0.24–0.32 m` | `150–450` | Chunky silhouette legible from `~55°` camera. |
| **Player Base** (`player_base.glb`) | `~0.65 × 0.55 m` | `1.20 m` | `1,500–3,500` | Chibi head ~`38%` height; A-pose facing `-Y`. |
| **Hand Tools** (`tool_*.glb`) | `0.25–0.55 m` span | `0.30–0.65 m` | `200–700` | Pivot at grip point for hand-bone parenting. |
| **Sleepy Cat** (`saboteur_sleepy_cat.glb`) | `≤ 0.65 × 0.65 m` | `0.35–0.45 m` | `500–1,200` | Curled silhouette fitting inside 1 tile. |
| **Thief Beetle** (`saboteur_thief_beetle.glb`) | `~0.28 × 0.35 m` | `0.22 m` | `400–900` | High-contrast shell so it pops against table trim. |

---

## 3. Face Decal Atlas Spec (`face_atlas.png`)
- **Canvas Size:** `1024×512 px` (or `512×256 px`), transparent background (`RGBA`), **`4×2` UV Grid** (`cell_w = 0.25`, `cell_h = 0.50`).
- **Material Name:** `Mat_FaceAtlas` (Alpha clip/blend, `Roughness 0.55`, `Metallic 0.0`).
- **Placement:** Slightly curved decal plane placed `0.005 m` in front of the asset's `-Y` face so it never z-fights.

| Expression | Grid `(col, row)` (top-left origin) | UV Origin `(u, v)` (bottom-left) | Godot `uv1_offset` `(x, y, z)` |
| :--- | :--- | :--- | :--- |
| `normal` | `(0, 0)` | `(0.00, 0.50)` | `(0.00, 0.00, 0.0)` |
| `hold / anticipation` | `(1, 0)` | `(0.25, 0.50)` | `(0.25, 0.00, 0.0)` |
| `shocked` | `(2, 0)` | `(0.50, 0.50)` | `(0.50, 0.00, 0.0)` |
| `happy` | `(3, 0)` | `(0.75, 0.50)` | `(0.75, 0.00, 0.0)` |
| `exhausted` | `(0, 1)` | `(0.00, 0.00)` | `(0.00, 0.50, 0.0)` |
| `sleepy / grumpy` | `(1, 1)` | `(0.25, 0.00)` | `(0.25, 0.50, 0.0)` |
| *(spare slot 7)* | `(2, 1)` | `(0.50, 0.00)` | `(0.50, 0.50, 0.0)` |
| *(spare slot 8)* | `(3, 1)` | `(0.75, 0.00)` | `(0.75, 0.50, 0.0)` |

---

## 4. Safe Blender `bpy` Helper Recipes

### Helper 1: Localized-Safe Toy Material (`sRGB hex → Linear`)
```python
import bpy

def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hex_to_linear_rgba(hex_str: str, alpha: float = 1.0):
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)

def make_toy_material(name: str, hex_color: str, roughness: float = 0.62, metallic: float = 0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgba = hex_to_linear_rgba(hex_color)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.40
    mat.diffuse_color = rgba
    return mat
```

### Helper 2: Normalize Scale, Ground `Z = 0`, Center `XY`, and Print Stats
```python
import bpy
from mathutils import Vector

def world_bbox(objs):
    bpy.context.view_layer.update()
    corners = [obj.matrix_world @ Vector(c) for obj in objs if obj.type == "MESH" for c in obj.bound_box]
    xs = [p.x for p in corners]
    ys = [p.y for p in corners]
    zs = [p.z for p in corners]
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))

def normalize_asset(objs, target_height=None, place_on_ground=True):
    bmin, bmax = world_bbox(objs)
    size = bmax - bmin
    if target_height is not None and size.z > 1e-6:
        scale = target_height / size.z
        for obj in objs:
            obj.scale *= scale
        bpy.context.view_layer.update()
        bmin, bmax = world_bbox(objs)

    center_x = (bmin.x + bmax.x) * 0.5
    center_y = (bmin.y + bmax.y) * 0.5
    offset_z = -bmin.z if place_on_ground else 0.0
    offset = Vector((-center_x, -center_y, offset_z))
    for obj in objs:
        obj.location += offset

    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    bmin, bmax = world_bbox(objs)
    size = bmax - bmin
    depsgraph = bpy.context.evaluated_depsgraph_get()
    tris = 0
    for obj in objs:
        if obj.type == "MESH":
            eval_obj = obj.evaluated_get(depsgraph)
            mesh = eval_obj.to_mesh()
            mesh.calc_loop_triangles()
            tris += len(mesh.loop_triangles)
            eval_obj.to_mesh_clear()
    print(f"BBox (m): {size.x:.3f} x {size.y:.3f} x {size.z:.3f} | MinZ: {bmin.z:.4f} | Tris: {tris}")
```

### Helper 3: Export Selected Objects as Godot-Ready `.glb`
```python
import os
import bpy

def export_godot_glb(objs, filepath: str):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
    )
    print(f"Exported: {filepath}")
```
