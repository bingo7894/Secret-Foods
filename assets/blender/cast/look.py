"""Contact sheets, to judge the models without opening Blender's window."""
import bpy, math
from mathutils import Vector


def sheet(path, width, height, size=(1600, 900), tilt=38, at=(0, 0, 0.6), turn=0, bg=(0.62, 0.72, 0.70)):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 24
    sc.view_settings.view_transform = 'Standard'
    w = sc.world or bpy.data.worlds.new('W')
    sc.world = w
    w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (*bg, 1)
    next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = 0.75
    for o in [o for o in bpy.data.objects if o.name.startswith('_look')]:
        bpy.data.objects.remove(o)
    sun = bpy.data.objects.new('_look_sun', bpy.data.lights.new('_look_sun', 'SUN'))
    sun.data.energy, sun.data.angle = 2.6, 0.15
    sun.rotation_euler = (math.radians(42), math.radians(18), math.radians(28))
    cam = bpy.data.objects.new('_look_cam', bpy.data.cameras.new('_look_cam'))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', max(width, height * size[0] / size[1])
    a, b = math.radians(tilt), math.radians(turn)
    d = Vector((math.sin(b) * math.cos(a), -math.cos(b) * math.cos(a), math.sin(a)))
    cam.location = Vector(at) + d * 12
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    for o in (sun, cam):
        sc.collection.objects.link(o)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
