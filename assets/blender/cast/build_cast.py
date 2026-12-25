"""Builds every model of the web version. Run it with Blender 5.3, no window needed:

    blender -b --factory-startup -P assets/blender/cast/build_cast.py -- [--only people,crew,things,poultry] [--sheet dir]

Writes web/models/*.glb and assets/blender/web_cast.blend. The Godot build keeps its own files in assets/models.
"""
import bpy, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import kit
from kit import Model

kit.MATERIALS.update({
    'Skin': (0.55, 0), 'Fur': (0.75, 0), 'Hair': (0.6, 0), 'Cloth': (0.72, 0), 'Leather': (0.45, 0), 'Slick': (0.28, 0), 'Glossy': (0.18, 0),
    'Eye': (0.10, 0), 'Glint': (0.3, 0), 'Tusk': (0.3, 0), 'Antler': (0.35, 0), 'Wood': (0.6, 0), 'Blade': (0.24, 0.35), 'Gold': (0.24, 1),
    'AlienGlow': (0.3, 0), 'Accent': (0.66, 0, '#3B7DD8'), 'Food': (0.45, 0), 'Wet': (0.22, 0), 'Plate': (0.12, 0), 'Steel': (0.38, 0.6),
})
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = {a[2:]: b for a, b in zip(args, args[1:]) if a.startswith('--')}
only = opt.get('only', '').split(',') if opt.get('only') else None
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
OUT = os.path.join(ROOT, 'web', 'models')
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def export(name, objects):
    with bpy.context.temp_override(active_object=objects[0], selected_objects=objects, object=objects[0]):
        for o in bpy.data.objects:
            o.select_set(o in objects)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                                  export_animations=False, export_skins=False, export_texcoords=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_extras=False)


def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


t0 = time.time()
for part, at, step in (('people', -2.5, 1.25), ('crew', 5.0, 1.0)):
    if only and part not in only:
        continue
    import people
    for i, (name, make) in enumerate((people.CAST if part == 'people' else people.CREW).items()):
        m = make().build(collection(name), (at + i * step, 0, 0.4 if name == 'cupid' else 0))
        obs = list(m.objects.values())
        root = m.objects['Body']
        keep, root.location = root.location.copy(), m.bones['Body']['pivot']
        bpy.context.view_layer.update()
        export(name, obs)
        root.location = keep
        print(f'{name}: {m.tris} triangles, {time.time() - t0:.1f}s')
if not only or 'things' in only:
    everything, places = [], []
    for row, part in enumerate(('food', 'props', 'party')):
        mod, c = __import__(part), collection(part)
        for i, (name, m) in enumerate(mod.build().items()):
            m.shade(**mod.SHADE).build(c)
            everything += m.objects.values()
            w = mod.GRID
            places.append((next(iter(m.objects.values())), (i % w[0]) * w[1], -4 * (row + 1) - (i // w[0]) * w[1], m.tris, name))
    bpy.context.view_layer.update()
    export('things', everything)
    for o, x, y, _, _ in places:
        o.location.x += x
        o.location.y += y
    print('things: ' + ', '.join(f'{n} {t}' for *_, t, n in places) + f'; {time.time() - t0:.1f}s')
if not only or 'poultry' in only:
    import poultry
    made, c = [], collection('poultry')
    for i, m in enumerate(poultry.build().values()):
        made.append((m.shade(**poultry.SHADE).build(c), i))
    bpy.context.view_layer.update()
    export('poultry', [o for m, _ in made for o in m.objects.values()])
    for m, i in made:
        for o in m.objects.values():
            if not o.parent:
                o.location.x += i * poultry.GRID[1]
                o.location.y -= 16
    print('poultry: ' + ', '.join(f'{m.name} {m.tris}' for m, _ in made))
bpy.context.view_layer.update()
if 'sheet' in opt:
    import look
    d = opt['sheet']
    if not only or 'people' in only:
        import math
        for tag, head, hide, turn, tilt in (('a', 'A', ('KO', 'Open', 'Top_B', 'Sheath', 'Mop'), 0, 24), ('b', 'B', ('Eyes', 'Top_A', 'Knife', 'Sheath'), 28, 42), ('c', 'A', ('KO', 'Open', 'Top_B', 'Mop'), 140, 42), ('d', 'C', ('KO', 'Open', 'Top_B', 'Sheath', 'Mop'), 0, 24), ('e', 'D', ('KO', 'Open', 'Top_B', 'Sheath', 'Mop'), 15, 24)):
            for o in bpy.data.objects:
                part = o.name.split('.')[-1]
                o.hide_render = part in hide or (part.startswith('Head_') and part != f'Head_{head}')
                if o.name.endswith('.Body'):
                    o.rotation_euler.z = math.radians(turn)
            look.sheet(os.path.join(d, f'people_{tag}.png'), 6.4, 1.9, (1900, 620), tilt, (0, 0, 0.72))
        for o in bpy.data.objects:
            o.hide_render = False
    if not only or 'crew' in only:
        import math
        for tag, turn, tilt in (('a', 0, 20), ('b', 150, 35)):
            for o in bpy.data.objects:
                o.hide_render = o.name.split('.')[-1] in ('KO', 'Open')
                if o.name in ('Raccoon.Body', 'Cupid.Body', 'Inspector.Body'):
                    o.rotation_euler.z = math.radians(turn)
            look.sheet(os.path.join(d, f'crew_{tag}.png'), 3.4, 1.7, (1400, 700), tilt, (6.0, 0, 0.62))
        for o in bpy.data.objects:
            o.hide_render = False
    for i, part in enumerate(p for p in ('food', 'props', 'party', 'poultry') if p in bpy.data.collections):
        w = __import__(part).GRID
        rows = w[2]
        look.sheet(os.path.join(d, f'{part}.png'), w[0] * w[1] + 0.1, rows * w[1] * 0.8, (1700, int(1700 * (rows * w[1] * 0.80 + 0.2) / (w[0] * w[1] + 0.1))), 48, ((w[0] - 1) * w[1] / 2, -4 * (4 if part == 'poultry' else i + 1) - (rows - 1) * w[1] / 2, 0.12), 0)
if not only:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets', 'blender', 'web_cast.blend'), compress=True)
print(f'done in {time.time() - t0:.1f}s')
