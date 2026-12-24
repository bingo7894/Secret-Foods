"""Everything a chef can carry. Each meat keeps one unmistakable sign of its owner from raw to plate:
boar a pink snout, deer golden antlers, octo a curled tentacle, officer a gold star."""
import math
import numpy as np
from kit import *
from people import antler, cap, feelers

GRID = (8, 0.62, 5)  # columns, spacing and rows on the contact sheet
SHADE = dict(reach=0.16, k=0.7)
PINK, WINE, CORAL, BLUE, GOLD = '#ff8fa3', '#b3263a', '#ff7a45', '#4f9df0', '#ffc23a'


def one(name, *pieces):
    m = Model(name).bone(name, (0, 0, 0))
    m.bones[name]['name'] = name
    return m.add(name, *pieces)


# ------------------------------------------------------------------ signs of the owner
def snout(k=1.0):
    """A pig nose with two ears, facing up and a little forward."""
    out = [lathe([(0, 0.050), (0.052, 0.050), (0.070, 0.044), (0.076, 0.028), (0.070, 0.0)][::-1], '#ff7f92', 'Wet', 18).scale(1.12, 0.9, 1)]
    for s in (-1, 1):
        out.append(ball((0.027 * s, -0.002, 0.050), (0.012, 0.020, 0.006), '#8a2b3c', 'Food', 4))
        out.append(tube([(0.045 * s, 0.050, 0.012), (0.078 * s, 0.086, 0.030), (0.100 * s, 0.088, 0.010)], [0.026, 0.032, 0.006], '#ff9fae', 'Wet', 8, 3, 0.45))
    return [p.scale(k) for p in out]


def horns(k=1.0):
    return [p.move(0.018 * s, 0, 0).scale(k) for s in (-1, 1) for p in antler(s, 0.55)]


def curl(k=1.0):
    """The tip of a tentacle, rolled up, with suckers."""
    pts = [(0.0, 0, -0.02), (0.012, 0, 0.055), (0.045, 0, 0.115), (0.100, 0, 0.125), (0.118, 0, 0.075), (0.082, 0, 0.055)]
    out = [tube(pts, [0.050, 0.044, 0.036, 0.028, 0.020, 0.012], CORAL, 'Wet', 10, 4, tip='#ff9a5e')]
    for (x, z) in ((0.052, 0.040), (0.070, 0.088)):
        for y in (-0.026, 0.026):
            out.append(ball((x - 0.008, y, z), (0.012, 0.012, 0.012), '#ffe0c4', 'Wet', 3))
    return [p.move(-0.03, 0, 0).scale(k) for p in out]


def badge(k=1.0):
    return [cut(star(0.078, 0.040), 0.030, GOLD, 'Gold', 0.008, (0, 0, 0.070)).scale(k), tube([(0, 0, -0.02), (0, 0, 0.03)], 0.012, '#d9e2ee', 'Food', 6, 1).scale(k)]


def slab(r, h, col, side=None, at=(0, 0, 0), rot=(0, 0, 0), segs=20, wobble=None, mat='Food'):
    """A round slice with soft edges, sitting on z = 0."""
    q = min(h * 0.4, 0.014)
    return lathe([(0, 0, side), (r - q, 0, side), (r, q, side), (r, h - q, side), (r - q, h, col), (r * 0.5, h, col), (0, h, col)] if side else [(0, 0), (r - q, 0), (r, q), (r, h - q), (r - q, h), (0, h)], col, mat, segs, at, rot, wobble)


def grill_marks(r, z, col='#2f120c', n=3):
    out = []
    for i in range(n):
        x = (i - (n - 1) / 2) * r * 0.55
        w = math.sqrt(max(r * r - x * x, 0)) * 0.80
        out.append(rbox((0, 0, 0), (0.017, w * 2, 0.008), 0.0035, col, 'Food', steps=1).move(x, 0, z).turn(z=38))
    return out


# ------------------------------------------------------------------ meat
def raw_boar():
    H = Blob([((-0.045, 0, 0.140), (0.165, 0.138, 0.138)), ((0.090, 0, 0.125), (0.110, 0.092, 0.092))], 0.06)
    ham = H.mesh((-0.02, 0, 0.13), 11, 'Wet')
    ham.c[:] = lin(PINK)
    ham.paint((-0.06, 0.02, 0.29), (0.16, 0.15, 0.10), '#ffe3da', 0.5)
    bone = [tube([(0.17, 0, 0.122), (0.285, 0, 0.135)], [0.030, 0.026], '#fff3dc', 'Tusk', 9, 1), ball((0.300, 0.018, 0.152), 0.032, '#fff3dc', 'Tusk', 5), ball((0.302, -0.018, 0.126), 0.032, '#fff3dc', 'Tusk', 5)]
    return one('raw_boar', ham, *bone, [p.turn(x=62).move(-0.055, -0.118, 0.150) for p in snout(1.05)], tube([(-0.195, 0.02, 0.150), (-0.235, 0.0, 0.175), (-0.225, -0.03, 0.205), (-0.200, 0.0, 0.215), (-0.225, 0.03, 0.235)], [0.017, 0.016, 0.014, 0.012, 0.007], '#ff9fae', 'Wet', 7, 3))


def raw_deer():
    H = Blob([((-0.05, 0, 0.130), (0.170, 0.135, 0.125)), ((0.075, 0, 0.115), (0.110, 0.088, 0.080))], 0.06)
    leg = H.mesh((-0.02, 0, 0.12), 11, 'Wet')
    leg.c[:] = lin(WINE)
    streaks = [tube([(x - 0.045, -0.075 - y * 0.3, z), (x, -0.120 - y * 0.3, z + 0.012), (x + 0.045, -0.080 - y * 0.3, z - 0.004)], [0.004, 0.009, 0.004], '#ffd9d2', 'Wet', 5, 2) for x, y, z in ((-0.055, 0.03, 0.165), (0.0, 0, 0.115), (-0.09, 0.02, 0.095))]
    leg.paint((-0.06, 0.03, 0.27), (0.13, 0.13, 0.09), '#d9495a', 0.7)
    return one('raw_deer', leg, streaks, tube([(0.155, 0, 0.115), (0.255, 0, 0.125)], [0.026, 0.021], '#fff3dc', 'Tusk', 8, 1), ball((0.268, 0, 0.130), (0.030, 0.036, 0.034), '#5c3524', 'Leather', 5),
               [p.move(-0.055, 0.015, 0.225) for p in horns(1.15)])


def raw_octo():
    pts = [(-0.19, 0.03, 0.090), (-0.08, -0.055, 0.082), (0.075, -0.055, 0.085), (0.165, 0.035, 0.105), (0.115, 0.115, 0.150), (0.010, 0.090, 0.205), (0.005, 0.010, 0.245), (0.070, -0.005, 0.245)]
    arm = tube(pts, [0.092, 0.088, 0.080, 0.070, 0.058, 0.046, 0.034, 0.016], CORAL, 'Wet', 12, 4, tip='#ff9a5e')
    face = ball((-0.215, 0.050, 0.092), (0.040, 0.076, 0.076), '#fff0e2', 'Wet', 6, (0, 0, -38))
    sucks = [ring((x, y, z), 0.017, 0.010, '#ffe0c4', 'Wet', 10, 5, (90, 0, a)) for x, y, z, a in ((-0.105, -0.120, 0.090, -20), (-0.035, -0.142, 0.084, 0), (0.042, -0.140, 0.088, 6), (0.115, -0.108, 0.096, 32), (0.188, -0.040, 0.106, 60))]
    return one('raw_octo', arm, face, sucks)


def raw_cop():
    w = lambda a, i: 1 + 0.10 * math.sin(a + 0.6) + 0.07 * math.sin(a * 2 + 2) + 0.03 * math.sin(a * 3)
    steak = slab(0.185, 0.085, BLUE, '#eaf5ff', segs=34, wobble=w, mat='Wet')
    return one('raw_cop', steak, [p.scale(1.35).move(-0.03, -0.01, 0.085) for p in badge()], tube([(0.075, 0.035, 0.088), (0.135, 0.050, 0.086)], [0.020, 0.015], '#ffffff', 'Tusk', 7, 1),
               tube([(0.03, -0.100, 0.087), (0.09, -0.075, 0.088), (0.14, -0.030, 0.086)], [0.005, 0.009, 0.004], '#d7ecff', 'Wet', 6, 2))


def ham():
    s = [slab(0.112, 0.034, PINK, '#fff1ea', segs=24, mat='Wet'), ring((0, 0, 0.034), 0.101, 0.010, '#fff1ea', 'Wet', 24, 6, sz=0.5)]
    return one('ham', s, [ball((0.032 * k, 0, 0.036), (0.014, 0.027, 0.005), '#8a2b3c', 'Food', 4) for k in (-1, 1)])


def cut_boar():
    return one('cut_boar').link('cut_boar', 'ham', place(-0.095, 0.035, 0.004, ry=-6, rz=12), place(0.100, 0.045, 0.026, ry=-15, rz=-10), place(0.0, -0.060, 0.058, rx=10, ry=-3))


def cubes(col, light, spots):
    out = []
    for i, (x, y, z, r, a) in enumerate(spots):
        b = rbox((0, 0, 0), (r, r * 0.92, r * 0.86), 0.014, col, 'Wet', steps=2)
        b.c = np.where(np.abs(b.v[:, [2]] - r * 0.10) < r * 0.13, lin(light), b.c)
        out.append(b.turn(z=a, x=(i % 3 - 1) * 5).move(x, y, z + r * 0.43))
    return out


PILE = ((-0.095, -0.045, 0, 0.115, 12), (0.030, -0.085, 0, 0.110, -18), (0.115, 0.030, 0, 0.112, 40), (-0.015, 0.070, 0, 0.118, 5), (0.010, -0.005, 0.098, 0.108, 28))


def cut_deer():
    return one('cut_deer', cubes(WINE, '#ffb7b0', PILE), [p.move(0.01, 0, 0.195) for p in horns(0.95)])


def cut_cop():
    return one('cut_cop', cubes(BLUE, '#e8f4ff', PILE), [p.move(0.01, -0.01, 0.200) for p in badge(1.05)])


def cut_octo():
    out = []
    for i, (x, y, z, r, tx, a) in enumerate(((-0.115, -0.045, 0, 0.078, 0, 0), (0.030, -0.095, 0, 0.074, 0, 40), (0.120, 0.020, 0, 0.070, 0, 80), (-0.030, 0.050, 0.020, 0.078, 14, 20))):
        s = [slab(r, 0.052, '#fff0e2', CORAL, segs=18, mat='Wet'), ring((0, 0, 0.050), r * 0.93, 0.012, CORAL, 'Wet', 18, 6, sz=0.6), ball((0, 0, 0.052), (r * 0.20, r * 0.20, 0.006), '#ffb58c', 'Wet', 4)]
        out += [p.turn(x=tx, z=a).move(x, y, z) for p in s]
    return one('cut_octo', out, [p.scale(1.25).move(0.035, 0.040, 0.050) for p in curl()])


def grl_boar():
    return one('grl_boar', slab(0.158, 0.070, '#a5502c', '#6d2c18', segs=24, wobble=lambda a, i: 1 + 0.03 * math.sin(a * 3)), grill_marks(0.150, 0.071), ring((0, 0, 0.034), 0.152, 0.018, '#f0a78c', 'Food', 24, 6, sz=0.6))


def grl_deer():
    return one('grl_deer', slab(0.162, 0.066, '#74301f', '#4a1b12', segs=24, wobble=lambda a, i: 1 + 0.035 * math.sin(a * 5 + 1)), grill_marks(0.150, 0.067, '#210a08'))


def grl_cop():
    return one('grl_cop', slab(0.160, 0.066, '#4a6f9f', '#2f4a78', segs=24, wobble=lambda a, i: 1 + 0.03 * math.sin(a * 4 + 2)), grill_marks(0.150, 0.067, '#142036'))


def grl_octo():
    out = []
    for i, (x, y) in enumerate(((-0.092, -0.045), (0.092, -0.045), (0.0, 0.085))):
        out.append(ball((x, y, 0.080), 0.084, '#e79a42', 'Food', 7).fade(0.05, 0.0, '#b5652a'))
        sauce = lathe([(0.0, 0.172), (0.045, 0.164), (0.072, 0.138), (0.082, 0.108), (0.080, 0.104), (0.0, 0.104)][::-1], '#5a2413', 'Wet', 14, wobble=lambda a, k, i=i: (1.0, 0.018 * math.sin(a * 3 + i) if k in (1, 2) else 0))
        out.append(sauce.scale(1.02, 1.02, 1).move(x, y, -0.004))
        out.append(tube([(x - 0.045, y - 0.030, 0.158), (x - 0.010, y + 0.020, 0.171), (x + 0.010, y - 0.030, 0.169), (x + 0.045, y + 0.020, 0.156)], 0.0085, '#fff6dc', 'Food', 6, 2))
        for k in range(3):
            out.append(ball((x + math.cos(k * 2.1 + i) * 0.040, y + math.sin(k * 2.1 + i) * 0.040, 0.166), (0.011, 0.007, 0.006), '#4fb648', 'Food', 3))
    return one('grl_octo', out)


def burnt():
    lump = Blob([((0, 0, 0.055), (0.155, 0.140, 0.055)), ((0.05, 0.04, 0.085), (0.08, 0.08, 0.05)), ((-0.07, -0.03, 0.080), (0.07, 0.07, 0.045))], 0.03).mesh((0, 0, 0.06), 9, 'Food')
    lump.c[:] = lin('#2a2523')
    return one('burnt', lump, [tube([(-0.08, -0.06, 0.112), (-0.02, -0.03, 0.125), (0.03, -0.055, 0.118)], [0.004, 0.009, 0.004], '#ff6a1e', 'AlienGlow', 5, 2), tube([(0.02, 0.05, 0.136), (0.07, 0.04, 0.135), (0.10, 0.0, 0.110)], [0.004, 0.008, 0.004], '#ff6a1e', 'AlienGlow', 5, 2)])


# ------------------------------------------------------------------ vegetables and bread
def leafy(r, h, seed, col='#7ccf3c', rim='#b6ec5a', heart='#e6f7a8', segs=26):
    """One frilly bowl-shaped leaf, thin but two-sided."""
    def w(a, i):
        k = (0, 0.2, 0.7, 1, 0.7, 0.2, 0)[i]
        return 1 + 0.10 * k * math.sin(a * 5 + seed), 0.030 * k * math.sin(a * 9 + seed * 2) + 0.018 * k * math.sin(a * 4 + seed)
    return lathe([(0, 0, heart), (r * 0.45, h * 0.10, heart), (r * 0.82, h * 0.55, col), (r, h, rim), (r * 0.80, h * 0.62 + 0.008, col), (r * 0.43, h * 0.16 + 0.010, heart), (0, 0.010, heart)], col, 'Food', int(segs / DETAIL), wobble=w)


def lettuce():
    out = [ball((0, 0, 0.135), (0.105, 0.105, 0.100), '#c8ee74', 'Food', 7).fade(0.17, 0.25, '#a5e04e')]
    for i, (r, h, z, col, rim) in enumerate(((0.195, 0.115, 0.0, '#4fae35', '#7fd045'), (0.170, 0.155, 0.015, '#63bd3a', '#95dc4e'), (0.140, 0.185, 0.030, '#86d047', '#bdee66'))):
        out.append(leafy(r, h, i * 1.7, col, rim, '#dff3a0').turn(z=i * 37).move(0, 0, z))
    return one('lettuce', out)


def cut_lettuce():
    out = [leafy(0.135, 0.070, 0.3).turn(x=-8, y=14).move(-0.085, -0.030, 0.022), leafy(0.130, 0.070, 1.9, '#66c03a', '#a2e252').turn(x=10, y=-16).move(0.090, -0.020, 0.024), leafy(0.125, 0.065, 3.1, '#8ad24a', '#c4f070').turn(x=16).move(0.0, 0.080, 0.028), leafy(0.110, 0.070, 4.4).turn(x=-10).move(0.0, -0.02, 0.075)]
    return one('cut_lettuce', out)


def tomato():
    b = lathe([(0, 0.012), (0.06, 0.002), (0.125, 0.030), (0.160, 0.090), (0.150, 0.155), (0.095, 0.200), (0.035, 0.200), (0, 0.186)], '#f0352b', 'Wet', 24, wobble=lambda a, i: 1 + 0.035 * math.cos(a * 5))
    leaf = [tube([(0, 0, 0.196), (math.cos(a) * 0.045, math.sin(a) * 0.045, 0.212), (math.cos(a) * 0.092, math.sin(a) * 0.092, 0.196)], [0.012, 0.019, 0.004], '#3f9e35', 'Food', 7, 2, 0.4) for a in (i * 2 * math.pi / 5 + 0.3 for i in range(5))]
    return one('tomato', b.fade(0.14, 0.02, '#cf2420', 0.7), leaf, tube([(0, 0, 0.195), (0.010, 0, 0.245)], [0.014, 0.012], '#3f9e35', 'Food', 7, 1))


def tomato_slice():
    r, h = 0.100, 0.028
    pips = [ball((math.cos(a) * r * 0.52, math.sin(a) * r * 0.52, h), (r * 0.23, r * 0.17, 0.005), '#ffc15a', 'Wet', 2, (0, 0, math.degrees(a))) for a in (i * 2 * math.pi / 5 for i in range(5))]
    return one('tomato_slice', slab(r, h, '#ff6a52', '#e32a22', segs=22, mat='Wet'), ring((0, 0, h), r * 0.92, 0.010, '#e32a22', 'Wet', 22, 6, sz=0.5), pips)


def cut_tomato():
    return one('cut_tomato').link('cut_tomato', 'tomato_slice', place(-0.095, -0.02, 0.0, rz=10), place(0.0, -0.045, 0.026, ry=-14, rz=8), place(0.100, -0.015, 0.030, ry=-20, rz=14), place(0.015, 0.085, 0.0))


def carrot():
    body = tube([(-0.215, 0, 0.040), (-0.10, 0, 0.058), (0.06, 0, 0.074), (0.150, 0, 0.078)], [0.014, 0.046, 0.070, 0.064], '#ff8a1e', 'Food', 12, 5)
    rings = [ring((x, 0, z), r, 0.006, '#d9650e', 'Food', 16, 5, (0, 90, 0)) for x, z, r in ((0.09, 0.076, 0.071), (0.01, 0.070, 0.064), (-0.07, 0.062, 0.053), (-0.14, 0.052, 0.037))]
    tuft = [tube([(0.170, 0, 0.080), (0.225, y * 0.5, 0.100 + z * 0.5), (0.300, y, 0.090 + z)], [0.017, 0.024, 0.006], c, 'Food', 7, 3, 0.6) for y, z, c in ((0, 0.075, '#59b83e'), (0.065, 0.030, '#3f9e35'), (-0.065, 0.030, '#3f9e35'), (0.0, 0.0, '#6cc94a'))]
    return one('carrot', body, rings, tuft)


def carrot_slice():
    r, h = 0.066, 0.028
    return one('carrot_slice', slab(r, h, '#ffa23c', '#f07a14', segs=18), slab(r * 0.45, h + 0.003, '#ffc36a', segs=12))


def cut_carrot():
    spots = ((-0.120, -0.035, 0, 0), (-0.045, -0.075, 0.020, -22), (0.055, -0.070, 0, 0), (0.125, -0.010, 0.018, 24), (-0.070, 0.060, 0, 0), (0.030, 0.050, 0.022, 18), (0.110, 0.080, 0, 0), (-0.010, -0.010, 0.045, 12))
    return one('cut_carrot').link('cut_carrot', 'carrot_slice', *(place(x, y, z, ry=t) for x, y, z, t in spots))


def bun_top():
    dome = lathe([(0, 0.0, '#ffe2a6'), (0.158, 0.0, '#ffe2a6'), (0.176, 0.016, '#e8a14c'), (0.172, 0.050), (0.140, 0.090), (0.080, 0.114), (0, 0.120)], '#e2933c', 'Food', 26)
    seeds = [ball((math.cos(a) * r, math.sin(a) * r, 0.119 - r * r * 2.2), (0.013, 0.008, 0.006), '#fff3cf', 'Food', 3, (0, 0, math.degrees(a) + 40)) for a, r in ((i * 2.4, 0.034 * math.sqrt(i)) for i in range(11))]
    return [dome.fade(0.05, 0.12, '#cf7a2a', 0.5)] + seeds


def bun_bottom():
    return [lathe([(0, 0), (0.140, 0.0), (0.168, 0.018), (0.172, 0.040), (0.160, 0.050, '#ffe2a6'), (0, 0.052, '#ffe2a6')], '#dd8f3a', 'Food', 26)]


def bun():
    return one('bun', bun_bottom(), [p.move(0, 0, 0.056) for p in bun_top()])


# ------------------------------------------------------------------ plate and layers. view.js stacks these.
def plate():
    return one('plate', lathe([(0, 0.008), (0.120, 0.004), (0.150, 0.0), (0.165, 0.008), (0.235, 0.032), (0.252, 0.042), (0.246, 0.050), (0.225, 0.044, '#3fc1b0'), (0.205, 0.036, '#ffffff'), (0.160, 0.022), (0, 0.020)], '#ffffff', 'Plate', 34))


def layers():
    """Flat ones go in a bun, loose ones on a salad."""
    out = {}
    L = lambda n, *p: out.__setitem__(n, one(n, *p))
    L('bun_bottom', bun_bottom())
    L('bun_top', bun_top())
    L('in_lettuce', leafy(0.215, 0.022, 0.8, '#6cc43c', '#9be04e', '#c9ee78', 30).move(0, 0, 0.008))
    out['in_tomato'] = one('in_tomato').link('in_tomato', 'tomato_slice', *(place(x, y, 0, 0.92) for x, y in ((-0.078, -0.040), (0.080, -0.035), (0.0, 0.080))))
    out['in_carrot'] = one('in_carrot').link('in_carrot', 'carrot_slice', *(place(x, y, 0, 0.82) for x, y in ((-0.10, -0.06), (0.02, -0.115), (0.115, -0.03), (0.06, 0.09), (-0.07, 0.08))))
    L('on_lettuce', leafy(0.200, 0.085, 0.4, '#5fba38', '#8fd94a'), leafy(0.150, 0.080, 2.0, '#7ccb42', '#b2ea5c').turn(z=30, x=6).move(-0.02, 0.02, 0.035), leafy(0.105, 0.075, 3.3, '#93d74e', '#cdf47c').turn(z=70, x=-8).move(0.025, 0.0, 0.065))
    out['on_tomato'] = one('on_tomato').link('on_tomato', 'tomato_slice', *(place(x, y, z, 0.80, tx, 0, a) for x, y, z, tx, a in ((-0.120, -0.060, 0.030, 38, -62), (-0.045, -0.118, 0.028, 40, -20), (-0.130, 0.030, 0.034, 38, -100))))
    out['on_carrot'] = one('on_carrot').link('on_carrot', 'carrot_slice', *(place(x, y, z, 0.84, tx, 0, a) for x, y, z, tx, a in ((0.130, 0.010, 0.035, 36, 95), (0.105, -0.075, 0.032, 38, 50), (0.090, 0.085, 0.045, 34, 135), (0.040, -0.030, 0.085, 15, 20), (0.050, 0.045, 0.090, 12, 120))))
    L('top_boar', [p.scale(1.0) for p in snout(1.25)])
    L('top_deer', horns(1.0))
    L('top_octo', curl(1.15))
    L('top_cop', badge(1.05))
    return out


# ------------------------------------------------------------------ evidence
def evidence():
    c = [p.scale(0.66) for p in cap(0.02) + feelers(0.175)]
    a = [p.turn(y=0).scale(1.25) for p in antler(1, 1.0)]
    r = [rbox((0, 0, 0.135), (0.150, 0.090, 0.230), 0.026, '#2a3350', 'Leather'), rbox((0, -0.046, 0.180), (0.106, 0.012, 0.060), 0.006, '#7fe6ff', 'AlienGlow'), tube([(-0.045, 0, 0.24), (-0.045, 0, 0.375)], [0.013, 0.010], '#20242f', 'Leather', 7, 1), ball((-0.045, 0, 0.385), 0.020, '#ff3b30', 'AlienGlow', 4), ball((0.045, 0, 0.262), (0.020, 0.020, 0.016), GOLD, 'Gold', 4)]
    r += [rbox((0, -0.047, z), (0.090, 0.010, 0.012), 0.004, '#8b96b5', 'Food', steps=1) for z in (0.055, 0.080, 0.105)]
    return {'cap': one('cap', c), 'antler': one('antler', [p.move(-0.09, 0, 0.02) for p in a], ball((-0.09, 0, 0.018), (0.052, 0.048, 0.024), '#d9962c', 'Antler', 5)), 'radio': one('radio', r)}


def build():
    out = {f.__name__: f() for f in (ham, tomato_slice, carrot_slice, raw_boar, raw_deer, raw_octo, raw_cop, cut_boar, cut_deer, cut_octo, cut_cop, grl_boar, grl_deer, grl_octo, grl_cop, burnt, lettuce, cut_lettuce, tomato, cut_tomato, carrot, cut_carrot, bun, plate)}
    out.update(layers())
    out.update(evidence())
    return out
