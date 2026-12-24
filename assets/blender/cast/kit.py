"""Modelling helpers for build_cast.py: chunky toy shapes with painted vertex colours, one object per moving part.

Everything faces -Y with its origin on the floor. A piece is (vertices, faces, colours, material name). Pieces are
collected per bone in a Model, which bakes soft shadows into the colours and creates the Blender objects.
"""
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

rad = math.radians
DETAIL = 0.72  # scales how finely round shapes are cut; the web build downloads every triangle


def lod(n, least=3):
    return max(least, round(n * DETAIL))


def lin(c):
    """'#rrggbb' to linear light."""
    if not isinstance(c, str):
        return np.array(c, float)
    v = np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def place(x=0, y=0, z=0, k=1, rx=0, ry=0, rz=0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(rad(rz), 4, 'Z') @ Matrix.Rotation(rad(ry), 4, 'Y') @ Matrix.Rotation(rad(rx), 4, 'X') @ Matrix.Scale(k, 4)


class Piece:
    def __init__(self, v, f, col, mat):
        self.v = np.asarray(v, float)
        self.f = [tuple(int(i) for i in q) for q in f]
        col = lin('#ffffff' if col is None else col)
        self.c = np.tile(col, (len(self.v), 1)) if col.ndim == 1 else col
        self.mat = mat

    def copy(self):
        return Piece(self.v.copy(), self.f, self.c.copy(), self.mat)

    def turn(self, x=0, y=0, z=0, about=(0, 0, 0)):
        """Rotate by degrees around a point."""
        m = np.array((Matrix.Rotation(rad(z), 3, 'Z') @ Matrix.Rotation(rad(y), 3, 'Y') @ Matrix.Rotation(rad(x), 3, 'X')))
        self.v = (self.v - about) @ m.T + about
        return self

    def by(self, m):
        m = np.array(m)
        self.v = self.v @ m[:3, :3].T + (m[:3, 3] if m.shape[0] == 4 else 0)
        return self

    def move(self, x=0, y=0, z=0):
        self.v = self.v + np.array([x, y, z], float)
        return self

    def scale(self, x, y=None, z=None, about=(0, 0, 0)):
        self.v = (self.v - about) * np.array([x, x if y is None else y, x if z is None else z]) + about
        return self

    def mirror(self):
        p = self.copy()
        p.v[:, 0] *= -1
        p.f = [q[::-1] for q in p.f]
        return p

    def paint(self, at, r, col, soft=0.5, k=1.0):
        """Blend a soft-edged blotch of colour onto the surface. `r` may differ per axis."""
        d = np.linalg.norm((self.v - np.array(at, float)) / np.array(r, float), axis=1)
        t = np.clip((1 - d) / soft, 0, 1)
        w = (t * t * (3 - 2 * t) * k)[:, None]
        self.c = self.c * (1 - w) + lin(col) * w
        return self

    def fade(self, z0, z1, col, k=1.0):
        """Blend towards a colour between two heights."""
        t = np.clip((self.v[:, 2] - z0) / (z1 - z0), 0, 1)
        w = (t * t * (3 - 2 * t) * k)[:, None]
        self.c = self.c * (1 - w) + lin(col) * w
        return self


# ------------------------------------------------------------------ shapes
_spheres = {}


def _cube(ticks):
    """A cube surface with grid lines at `ticks` (per axis, from -1 to 1), corners shared."""
    ids, v, f = {}, [], []

    def vid(p):
        k = tuple(round(a, 6) for a in p)
        if k not in ids:
            ids[k] = len(v)
            v.append(p)
        return ids[k]
    for ax in range(3):
        a, b = (ax + 1) % 3, (ax + 2) % 3
        for s in (-1, 1):
            A, B = ticks[a], ticks[b]
            for i in range(len(A) - 1):
                for j in range(len(B) - 1):
                    q = []
                    for (x, y) in ((A[i], B[j]), (A[i + 1], B[j]), (A[i + 1], B[j + 1]), (A[i], B[j + 1])):
                        p = [0, 0, 0]
                        p[ax], p[a], p[b] = s, x, y
                        q.append(vid(p))
                    f.append(q if s > 0 else q[::-1])
    return np.array(v, float), f


def sphere_grid(n):
    if n not in _spheres:
        t = [math.tan((2 * i / n - 1) * math.pi / 4) for i in range(n + 1)]
        v, f = _cube([t, t, t])
        _spheres[n] = (v / np.linalg.norm(v, axis=1)[:, None], f)
    return _spheres[n]


def ball(at, r, col, mat='Skin', n=6, rot=(0, 0, 0)):
    d, f = sphere_grid(lod(n, 2))
    p = Piece(d * np.array(r if np.ndim(r) else (r, r, r), float), f, col, mat)
    return p.turn(*rot).move(*at)


class Blob:
    """Ellipsoids melted together. `parts`: (centre, radii[, colour]); `k` is how softly they join."""

    def __init__(self, parts, k=0.08):
        self.parts, self.k = parts, k

    def field(self, p):
        d = c = None
        for q in self.parts:
            o, r = np.array(q[0], float), np.array(q[1], float)
            e = (p - o) / r
            k0 = np.linalg.norm(e, axis=1) + 1e-9
            k1 = np.linalg.norm(e / r, axis=1) + 1e-9
            s = k0 * (k0 - 1) / k1
            col = np.tile(lin(q[2]), (len(p), 1)) if len(q) > 2 else None
            if d is None:
                d, c = s, col
                continue
            h = np.clip(0.5 + 0.5 * (s - d) / self.k, 0, 1)
            d = s * (1 - h) + d * h - self.k * h * (1 - h)
            if col is not None:
                c = col * (1 - h[:, None]) + c * h[:, None]
        return d, c

    def cast(self, centre, dirs, far=1.2):
        t = np.full(len(dirs), far)
        for _ in range(90):
            t = np.maximum(t - self.field(centre + dirs * t[:, None])[0] * 0.85, 0)
        return centre + dirs * t[:, None]

    def mesh(self, centre, n, mat='Skin'):
        d, f = sphere_grid(lod(n))
        v = self.cast(np.array(centre, float), d)
        return Piece(v, f, self.field(v)[1], mat)

    def spot(self, centre, az, el, lift=0.0):
        """A frame on the surface, seen from `centre` at `az` degrees to the side and `el` up: local -Y points out."""
        a, e = rad(az), rad(el)
        d = np.array([[math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)]])
        p = self.cast(np.array(centre, float), d)[0]
        g = np.array([self.field((p + h)[None])[0][0] - self.field((p - h)[None])[0][0] for h in np.eye(3) * 1e-3])
        n = Vector(g).normalized()
        y = -n
        x = y.cross(Vector((0, 0, 1))).normalized()
        m = Matrix((x, y, x.cross(y))).transposed().to_4x4()
        m.translation = Vector(p) + n * lift
        return m


def _spline(pts, radii, per):
    P, out = [Vector(p) for p in pts], []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for j in range(per):
            t = j / per
            q = 0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
            out.append((q, radii[i] * (1 - t) + radii[i + 1] * t))
    out.append((P[-1], radii[-1]))
    return out


def tube(pts, radii, col, mat='Skin', sides=9, per=4, flat=1.0, tip=None):
    """A tube with round ends along a smooth curve. `flat` squashes it, `tip` fades its colour towards the end."""
    if not np.ndim(radii):
        radii = [radii] * len(pts)
    sides, per = lod(sides, 5), lod(per, 1)
    c = _spline(pts, radii, per)
    T = [((c[min(i + 1, len(c) - 1)][0]) - (c[max(i - 1, 0)][0])).normalized() for i in range(len(c))]
    up = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((0, 1, 0))
    N = (up - T[0] * up.dot(T[0])).normalized()
    rings, prog = [], []
    for i, (p, r) in enumerate(c):
        N = (N - T[i] * N.dot(T[i])).normalized()
        B, s = T[i].cross(N), i / (len(c) - 1)
        ends = [(p - T[i] * r * math.sin(a), r * math.cos(a)) for a in (rad(62), rad(32))] if i == 0 else []
        ends.append((p, r))
        if i == len(c) - 1:
            ends += [(p + T[i] * r * math.sin(a), r * math.cos(a)) for a in (rad(32), rad(62))]
        for q, w in ends:
            rings.append([q + N * (math.cos(a) * w * flat) + B * (math.sin(a) * w) for a in (2 * math.pi * k / sides for k in range(sides))])
            prog.append(s)
    v = [p for r in rings for p in r]
    cols = [lin(col) * (1 - s) + lin(tip) * s if tip else lin(col) for s in prog for _ in range(sides)]
    f = [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(len(rings) - 1) for k in range(sides)]
    a, b = len(v), len(v) + 1
    v += [c[0][0] - T[0] * c[0][1], c[-1][0] + T[-1] * c[-1][1]]
    cols += [cols[0], cols[-1]]
    f += [(a, (k + 1) % sides, k) for k in range(sides)]
    n = (len(rings) - 1) * sides
    f += [(b, n + k, n + (k + 1) % sides) for k in range(sides)]
    return Piece([tuple(p) for p in v], f, np.array(cols), mat)


def lathe(profile, col, mat='Cloth', segs=20, at=(0, 0, 0), rot=(0, 0, 0), wobble=None):
    """Spin (radius, height[, colour]) points around Z. `wobble(angle, ring)` scales the radius."""
    v, f, cols, rows, segs = [], [], [], [], lod(segs, 8)
    for i, q in enumerate(profile):
        c = lin(q[2]) if len(q) > 2 else lin(col)
        if q[0] < 1e-5:
            rows.append([len(v)] * segs)
            v.append((0, 0, q[1]))
            cols.append(c)
            continue
        rows.append(list(range(len(v), len(v) + segs)))
        for k in range(segs):
            a = 2 * math.pi * k / segs
            w = wobble(a, i) if wobble else 1
            dz = 0
            if isinstance(w, tuple):
                w, dz = w
            v.append((math.cos(a) * q[0] * w, math.sin(a) * q[0] * w, q[1] + dz))
            cols.append(c)
    for a, b in zip(rows, rows[1:]):
        for k in range(segs):
            q = [a[k], a[(k + 1) % segs], b[(k + 1) % segs], b[k]]
            q = [x for i, x in enumerate(q) if x not in q[:i]]
            if len(q) > 2:
                f.append(q)
    return Piece(v, f, np.array(cols), mat).turn(*rot).move(*at)


def ring(at, R, r, col, mat='Cloth', segs=22, sides=8, rot=(0, 0, 0), sx=1, sy=1, bump=0, sz=1):
    v, f = [], []
    segs, sides = segs if bump else lod(segs, 10), lod(sides, 5)
    for i in range(segs):
        a = 2 * math.pi * i / segs
        q = r * (1 + bump * (i % 2))
        for k in range(sides):
            b = 2 * math.pi * k / sides
            v.append((math.cos(a) * (R + q * math.cos(b)) * sx, math.sin(a) * (R + q * math.cos(b)) * sy, q * math.sin(b) * sz))
    for i in range(segs):
        for k in range(sides):
            j, m = (i + 1) % segs, (k + 1) % sides
            f.append((i * sides + k, j * sides + k, j * sides + m, i * sides + m))
    return Piece(v, f, col, mat).turn(*rot).move(*at)


def rbox(at, size, r, col, mat='Cloth', rot=(0, 0, 0), steps=2):
    """A box with round edges."""
    h = np.array(size, float) / 2
    r = min(r, h.min() * 0.999)
    ticks = []
    for a in h:
        e = [1 - (r / a) * (1 - math.tan(math.pi / 4 * i / steps)) for i in range(steps + 1)][::-1]  # 1 .. 1 - r / a
        e = [1.0] + [x for x in e[1:]] if e[0] >= 1 else e
        ticks.append(sorted({round(-x, 6) for x in e} | {round(x, 6) for x in e}))
    v, f = _cube(ticks)
    v = v * h
    inner = np.clip(v, -(h - r), h - r)
    d = v - inner
    return Piece(inner + d / np.linalg.norm(d, axis=1)[:, None] * r, f, col, mat).turn(*rot).move(*at)


def cut(poly, depth, col, mat='Cloth', bevel=0.01, at=(0, 0, 0), rot=(0, 0, 0), segs=1):
    """A flat outline in (x, z), given thickness along Y and a soft edge."""
    bm = bmesh.new()
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1]))
    if area < 0:
        poly = poly[::-1]
    fc = bm.faces.new([bm.verts.new((x, -depth / 2, z)) for x, z in poly])
    top = bmesh.ops.extrude_face_region(bm, geom=[fc])
    bmesh.ops.translate(bm, vec=(0, depth, 0), verts=[e for e in top['geom'] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        rim = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-6]
        bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=segs, profile=0.5, affect='EDGES')
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.verts.index_update()
    p = Piece([tuple(v.co) for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], col, mat)
    bm.free()
    return p.turn(*rot).move(*at)


def star(R, r, n=5, spin=90):
    return [(math.cos(rad(spin + i * 180 / n)) * (r if i % 2 else R), math.sin(rad(spin + i * 180 / n)) * (r if i % 2 else R)) for i in range(2 * n)]


def disc(R, n=16, sx=1, sz=1):
    return [(math.cos(2 * math.pi * i / n) * R * sx, math.sin(2 * math.pi * i / n) * R * sz) for i in range(n)]


# ------------------------------------------------------------------ models
MATERIALS = {}  # name -> (roughness, metalness); looks in the game come from the name, see look() in surfaces.js


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    rough, metal, base = (*MATERIALS.get(name, (0.6, 0)), None)[:3]
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    a = m.node_tree.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'Col'
    mix = m.node_tree.nodes.new('ShaderNodeMix')
    mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1
    cols = [i for i in mix.inputs if i.type == 'RGBA']
    cols[1].default_value = (*(lin(base) if base else (1, 1, 1)), 1)
    m.node_tree.links.new(a.outputs['Color'], cols[0])
    m.node_tree.links.new(next(o for o in mix.outputs if o.type == 'RGBA'), b.inputs['Base Color'])
    if base:
        m['tint'] = base
    return m


class Model:
    """Named bones, each with a pivot, a parent and a list of pieces."""

    def __init__(self, name):
        self.name, self.bones = name, {}

    def bone(self, name, pivot, parent=None):
        self.bones[name] = dict(pivot=Vector(pivot), parent=parent, pieces=[])
        return self

    def add(self, bone, *pieces):
        for p in pieces:
            self.bones[bone]['pieces'] += p if isinstance(p, list) else [p]
        return self

    def link(self, bone, source, *places):
        """Copies of another model's mesh (see `place`). They share its data, so they cost nothing to download."""
        self.bones[bone].setdefault('links', []).extend((source, m) for m in places)
        return self

    def both(self, bone_l, bone_r, *pieces):
        """The same pieces on both sides; build them at x > 0 (the character's left)."""
        for p in pieces:
            for q in (p if isinstance(p, list) else [p]):
                self.add(bone_l, q)
                self.add(bone_r, q.mirror())
        return self

    def shade(self, loose=(), reach=0.3, rays=28, k=0.62, floor=True):
        """Bake soft contact shadows into the colours. `loose` bones move a lot, so they shade only themselves."""
        def tree(names):
            v, f = [], []
            for n in names:
                for p in self.bones[n]['pieces']:
                    f += [[i + len(v) for i in q] for q in p.f]
                    v += [tuple(x) for x in p.v]
            if floor:
                f.append([len(v) + i for i in range(4)])
                v += [(-2, -2, 0), (2, -2, 0), (2, 2, 0), (-2, 2, 0)]
            return BVHTree.FromPolygons(v, f)
        fixed = [n for n in self.bones if n not in loose and self.bones[n]['pieces']]
        trees = {None: tree(fixed)}
        g = np.random.default_rng(3)
        u, w = g.random(rays), g.random(rays) * 2 * math.pi
        hemi = [Vector((math.sqrt(a) * math.cos(b), math.sqrt(a) * math.sin(b), math.sqrt(1 - a))) for a, b in zip(u, w)]
        for n, b in self.bones.items():
            t = trees[None] if n in fixed else tree([n]) if b['pieces'] else None
            for p in b['pieces']:
                nor = np.zeros_like(p.v)
                for q in p.f:
                    a = np.cross(p.v[q[1]] - p.v[q[0]], p.v[q[-1]] - p.v[q[0]])
                    for i in q:
                        nor[i] += a
                for i, x in enumerate(p.v):
                    N = Vector(nor[i])
                    if N.length < 1e-12:
                        continue
                    N.normalize()
                    q = N.to_track_quat('Z', 'Y')
                    o = Vector(x) + N * 0.006
                    s = 0
                    for h in hemi:
                        hit = t.ray_cast(o, q @ h, reach)
                        if hit[0] is not None:
                            s += 1 - hit[3] / reach
                    s = min(1, s / rays * 1.5) * k
                    p.c[i] = p.c[i] * (1 - s * np.array([0.92, 1.0, 0.86]))  # shadows lean warm purple
        return self

    def build(self, collection, offset=(0, 0, 0)):
        made = {}
        for n, b in self.bones.items():
            me = bpy.data.meshes.new(f'{self.name}.{n}')
            if b['pieces']:
                mats = []
                v, f, c, m = [], [], [], []
                for p in b['pieces']:
                    if p.mat not in mats:
                        mats.append(p.mat)
                    f += [[i + len(v) for i in q] for q in p.f]
                    m += [mats.index(p.mat)] * len(p.f)
                    v += [tuple(Vector(x) - b['pivot']) for x in p.v]
                    c += [(*np.clip(x, 0, 1), 1) for x in p.c]
                me.from_pydata(v, [], f)
                for x in mats:
                    me.materials.append(material(x))
                me.polygons.foreach_set('material_index', m)
                me.polygons.foreach_set('use_smooth', [True] * len(f))
                a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
                a.data.foreach_set('color', [y for x in c for y in x])
                me.color_attributes.active_color = a
                me.set_sharp_from_angle(angle=rad(62))
                me.validate()
            o = bpy.data.objects.new(f'{self.name}.{n}', me if b['pieces'] else None)
            collection.objects.link(o)
            made[n] = o
            q = b['parent']
            if q:
                o.parent = made[q]
                o.location = b['pivot'] - self.bones[q]['pivot']
            else:
                o.location = b['pivot'] + Vector(offset)
            for i, (source, m) in enumerate(b.get('links', ())):
                q = bpy.data.objects.new(f'{self.name}.{n}_{i}', bpy.data.meshes[f'{source}.{source}'])
                collection.objects.link(q)
                q.parent, q.matrix_local = o, Matrix.Translation(-b['pivot']) @ m
                made[q.name] = q
        self.objects = made
        self.tris = sum(sum(len(q) - 2 for q in p.f) for b in self.bones.values() for p in b['pieces'])
        return self


def wrap(blob, centre, az, el, col, mat='Cloth', lift=0.012, nu=10, nv=6, thick=0.016, shape=None):
    """A patch of cloth lying on a Blob: `az` and `el` are ranges in degrees. `shape(u, v)` may move the grid."""
    C, dirs = np.array(centre, float), []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u, w = i / nu, j / nv
            if shape:
                u, w = shape(u, w)
            a, e = rad(az[0] + (az[1] - az[0]) * u), rad(el[0] + (el[1] - el[0]) * w)
            dirs.append((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    dirs = np.array(dirs)
    p = blob.cast(C, dirs)
    W = nu + 1
    rim = list(range(W)) + [j * W + nu for j in range(1, nv + 1)] + [nv * W + i for i in range(nu - 1, -1, -1)] + [j * W for j in range(nv - 1, 0, -1)]
    out = p + dirs * lift
    v = np.concatenate([out, (p - dirs * (thick - lift))[rim]])
    f = [(j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i) for j in range(nv) for i in range(nu)]
    n = len(out)
    f += [(rim[k], n + k, n + (k + 1) % len(rim), rim[(k + 1) % len(rim)]) for k in range(len(rim))]
    return Piece(v, f, col, mat)


def text(s, size, depth, col, mat='Cloth', at=(0, 0, 0), rot=(0, 0, 0)):
    """Lettering in the game's title font, facing -Y and centred."""
    import os
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../web/node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff')
    cu = bpy.data.curves.new('t', 'FONT')
    if os.path.exists(path):
        cu.font = bpy.data.fonts.load(os.path.abspath(path), check_existing=True)
    cu.body, cu.size, cu.extrude, cu.resolution_u, cu.align_x, cu.align_y = s, size, depth / 2, 2, 'CENTER', 'CENTER'
    o = bpy.data.objects.new('t', cu)
    me = o.to_mesh()
    p = Piece([tuple(v.co) for v in me.vertices], [tuple(q.vertices) for q in me.polygons], col, mat)
    o.to_mesh_clear()
    bpy.data.objects.remove(o)
    bpy.data.curves.remove(cu)
    return p.turn(x=90).turn(*rot).move(*at)
