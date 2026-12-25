"""The cast: the chef, four kinds of guests, the officer and small visitors. Heads are nearly half of each body, as toys are."""
import math
import numpy as np
from kit import *

INK = '#241519'


def eyes(m, blob, C, az, el, s=1.0, dark='#2a1712', glow='#a5642f', lash=False, brow='#4a2a1c', brow_up=0.125, brow_len=0.075, brow_r=0.017):
    """Big glossy eyes, dizzy spirals for a knocked-out guest, and two brows that move on their own."""
    z = float((blob.spot(C, az, el)).translation[2])
    y = float((blob.spot(C, az, el)).translation[1])
    m.bone('Eyes', (0, y, z), 'Head').bone('KO', (0, y, z), 'Head')
    for side, name in ((1, 'BrowL'), (-1, 'BrowR')):
        M = blob.spot(C, az * side, el, -0.010)
        put = lambda p: p.by(M)
        m.add('Eyes', put(ball((0, 0, 0), (0.074 * s, 0.026, 0.096 * s), '#fffdf8', 'Eye', 6)))
        i = ball((-0.004 * side, -0.011, 0), (0.061 * s, 0.026, 0.083 * s), dark, 'Eye', 7)
        i.paint((0, -0.03, -0.068 * s), (0.07 * s, 0.2, 0.075 * s), glow, 0.8)
        m.add('Eyes', put(i))
        m.add('Eyes', put(ball((0.020 * s, -0.034, 0.034 * s), (0.021 * s, 0.007, 0.025 * s), '#ffffff', 'Glint', 4)))
        m.add('Eyes', put(ball((-0.020 * s, -0.033, -0.034 * s), (0.011 * s, 0.006, 0.013 * s), '#ffffff', 'Glint', 3)))
        lid = [(math.cos(rad(a)) * 0.079 * s * side, -0.014, math.sin(rad(a)) * 0.099 * s) for a in (12, 45, 90, 135, 165)]
        m.add('Eyes', put(tube(lid, [0.012 if lash else 0.006, 0.012, 0.011, 0.009, 0.005], INK, 'Skin', 6, 3)))
        if lash:
            for a in (8, 32):
                q = [(math.cos(rad(a)) * r * s * side, -0.016, math.sin(rad(a)) * (r + 0.018) * s) for r in (0.076, 0.112)]
                m.add('Eyes', put(tube(q, [0.010, 0.003], INK, 'Skin', 5, 2)))
        turns = [(math.cos(t * 1.05) * r, -0.028, math.sin(t * 1.05) * r * 1.1) for t, r in ((k, (0.006 + 0.0054 * k) * s) for k in range(13))]
        m.add('KO', put(ball((0, 0, 0), (0.080 * s, 0.026, 0.094 * s), '#fffdf8', 'Eye', 6)))
        m.add('KO', put(tube(turns, 0.0085 * s, INK, 'Skin', 6, 2)))
        B = blob.spot(C, az * side, el, 0.012)
        at = B @ Vector((0, 0, brow_up * s))
        m.bone(name, tuple(at), 'Head')
        pts = [(-brow_len * side, 0.008, brow_up * s + 0.004), (0, -0.004, brow_up * s + 0.012), (brow_len * side, 0.016, brow_up * s - 0.022)]
        m.add(name, tube(pts, [brow_r, brow_r * 1.25, brow_r * 0.6], brow, 'Hair', 7, 3).by(B))
    return m


def mouth(m, at, w=0.07, h=0.06, tilt=0):
    """An open mouth, hidden until somebody shouts or eats."""
    m.bone('Open', at, 'Head')
    m.add('Open', ball(at, (w, 0.03, h), '#5a1620', 'Skin', 5, (tilt, 0, 0)), ball((at[0], at[1] - 0.012, at[2] - h * 0.42), (w * 0.62, 0.022, h * 0.4), '#ff7d86', 'Skin', 4, (tilt, 0, 0)))


def smile(at, w, col=INK, r=0.009, drop=0.024, curl=0.02):
    x, y, z = at
    return tube([(x - w, y + curl, z + drop), (x - w * 0.5, y + curl * 0.2, z + 0.002), (x, y, z - 0.004), (x + w * 0.5, y + curl * 0.2, z + 0.002), (x + w, y + curl, z + drop)], [r * 0.8, r, r, r, r * 0.8], col, 'Skin', 6, 2)


def legs(m, x, top, r, cloth, shoe, sole='#fff1dc', size=1.0, front=-0.035):
    m.bone('LegL', (x, 0, top), 'Body').bone('LegR', (-x, 0, top), 'Body')
    s = Blob([((x, front, 0.058), (0.088 * size, 0.128 * size, 0.062)), ((x, 0.03, 0.09), (0.075 * size, 0.072 * size, 0.075))], 0.05)
    boot = s.mesh((x, front * 0.4, 0.065), 6, 'Leather')
    boot.c[:] = lin(shoe)
    boot.fade(0.03, 0.022, sole)
    boot.v[:, 2] = np.maximum(boot.v[:, 2], 0.0)
    m.both('LegL', 'LegR', tube([(x, 0, top + 0.02), (x, 0, 0.11)], [r, r * 0.92], cloth, 'Cloth', 10, 2), boot)


def arms(m, pts, radii, cloth, hand, cuff=None, cuff_r=0.0, cuff_mat='Cloth', size=0.068, shoulder=None):
    """Mitten hands on short sleeves, hanging down. Built on the left and mirrored."""
    m.bone('ArmL', pts[0], 'Body').bone('ArmR', (-pts[0][0], *pts[0][1:]), 'Body')
    a, b = Vector(pts[-2]), Vector(pts[-1])
    d = (b - a).normalized()
    h = b + d * size * 0.95
    m.both('ArmL', 'ArmR', tube(pts, radii, shoulder or cloth, 'Cloth', 12, 5, tip=cloth),
           Blob([(tuple(h), (size, size * 1.02, size * 1.02)), (tuple(h + Vector((-size * 0.55, -size * 0.62, size * 0.25))), (size * 0.42, size * 0.5, size * 0.42))], 0.03).mesh(tuple(h), 6, 'Skin'))
    for bone in ('ArmL', 'ArmR'):
        m.bones[bone]['pieces'][-1].c = np.tile(lin(hand), (len(m.bones[bone]['pieces'][-1].v), 1))
    if cuff:
        q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        q.translation = b - d * 0.004
        m.both('ArmL', 'ArmR', ring((0, 0, 0), radii[-1] * 0.92 + cuff_r, 0.024, cuff, cuff_mat, 14, 7).by(q))
    return h


def flat_button(blob, C, az, el, r, col, mat='Cloth'):
    return ball((0, 0, 0), (r, r * 0.5, r), col, mat, 4).by(blob.spot(C, az, el, 0.002))


# ------------------------------------------------------------------ chef
def cleaver(accent='Accent'):
    """Points along -Y with the edge down; the grip sits at the origin."""
    side = lambda p: p.turn(z=90)  # outlines are drawn in (x, z): x is the length
    blade = [(0.115, 0.082), (0.44, 0.100), (0.485, 0.070), (0.490, -0.105), (0.455, -0.140), (0.135, -0.118), (0.108, -0.07)]
    edge = [(0.150, -0.108), (0.462, -0.128), (0.484, -0.100), (0.480, -0.152), (0.445, -0.164), (0.150, -0.140)]
    out = [
        side(cut(blade, 0.034, '#dbe7f1', 'Blade', 0.010)).by(Matrix.Scale(-1, 3)),
        side(cut(edge, 0.020, '#ffffff', 'Blade', 0.007)).by(Matrix.Scale(-1, 3)),
    ]
    for p in out:  # a point reflection turns the outline to -Y and flips the winding
        p.v[:, 2] *= -1
        p.v[:, 0] *= -1
    hole = ball((0, -0.425, 0.045), (0.022, 0.024, 0.024), '#6f8194', 'Blade', 4)
    grip = tube([(0, 0.075, -0.004), (0, 0.0, 0.0), (0, -0.085, 0.006)], [0.030, 0.026, 0.030], '#8a5230', 'Wood', 9, 3)
    return out + [hole, grip, ring((0, 0.045, -0.003), 0.024, 0.011, '#ffffff', accent, 12, 6, (90, 0, 0)), rbox((0, -0.103, 0.004), (0.044, 0.030, 0.075), 0.010, '#b9c7d4', 'Blade')]


def chef():
    m = Model('Chef').bone('Body', (0, 0, 0.24)).bone('Head', (0, 0, 0.68), 'Body').bone('Top', (0, 0.02, 1.14), 'Head')
    m.bone('Head_A', (0, 0, 0.68), 'Head').bone('Head_B', (0, 0, 0.68), 'Head')
    m.bone('Head_C', (0, 0, 0.68), 'Head').bone('Head_D', (0, 0, 0.68), 'Head')
    # Body: a white double-breasted coat, apron and neckerchief in the player's colour
    B, Cb = Blob([((0, 0, 0.41), (0.262, 0.228, 0.205)), ((0, 0.005, 0.57), (0.205, 0.175, 0.165))], 0.12), (0, 0, 0.45)
    coat = B.mesh(Cb, 11, 'Cloth')
    coat.c[:] = lin('#fff7ea')
    m.add('Body', coat, lathe([(0.225, 0.275), (0.272, 0.258), (0.283, 0.272), (0.276, 0.30), (0.262, 0.32)], '#f1e4d2', 'Cloth', 24, wobble=lambda a, i: 1 if i else 0.98).scale(1, 0.875, 1))
    m.add('Body', wrap(B, Cb, (-48, 48), (-46, -5), '#ffffff', 'Accent', 0.016, 12, 6, shape=lambda u, v: (0.5 + (u - 0.5) * (1 - 0.10 * (1 - v)), v)))
    m.add('Body', wrap(B, Cb, (-21, 21), (-32, -15), '#fff7ea', 'Cloth', 0.030, 6, 3))
    belt = [B.cast(np.array(Cb), np.array([[math.sin(a) * math.cos(rad(-4)), -math.cos(a) * math.cos(rad(-4)), math.sin(rad(-4))]]))[0] * np.array([1.02, 1.02, 1]) for a in np.linspace(0, 2 * math.pi, 25)]
    m.add('Body', tube([tuple(p) for p in belt], 0.019, '#ffffff', 'Accent', 7, 1))
    for s in (-1, 1):
        for e in (13, 27):
            m.add('Body', flat_button(B, Cb, 15 * s, e, 0.021, '#ffffff', 'Accent'))
    m.add('Body', ring((0, 0.0, 0.688), 0.165, 0.050, '#ffffff', 'Accent', 24, 9, (6, 0, 0), sz=0.85))
    m.add('Body', ball((0, -0.205, 0.662), (0.042, 0.032, 0.036), '#ffffff', 'Accent', 4))
    for s in (-1, 1):
        m.add('Body', cut([(0.0, 0.0), (0.018 * s, -0.115), (0.050 * s, -0.095), (0.088 * s, -0.105), (0.035 * s, 0.006)], 0.022, '#ffffff', 'Accent', 0.007, (0, -0.214, 0.655), (-10, 0, 0)))
    # Head
    H, C = Blob([((0, 0, 0.945), (0.325, 0.295, 0.285)), ((0.13, -0.09, 0.845), (0.18, 0.175, 0.15)), ((-0.13, -0.09, 0.845), (0.18, 0.175, 0.15))], 0.10), (0, 0, 0.92)
    skin = H.mesh(C, 13, 'Skin')
    skin.c[:] = lin('#ffcaa0')
    for s in (-1, 1):
        skin.paint((0.205 * s, -0.235, 0.835), (0.085, 0.12, 0.066), '#ff8573', 0.9, 0.85)
    m.add('Head', skin)
    for s in (-1, 1):
        m.add('Head', ball((0.325 * s, 0.015, 0.915), (0.045, 0.055, 0.070), '#ffc296', 'Skin', 5), ball((0.348 * s, -0.012, 0.915), (0.022, 0.032, 0.042), '#f59a7c', 'Skin', 4))
    m.add('Head', ball((0, -0.318, 0.885), (0.055, 0.050, 0.047), '#ff9f80', 'Skin', 6))
    eyes(m, H, C, 25, 6, 0.92, '#2a1712', '#9a5a2a', brow='#5b3320', brow_up=0.128)
    mouth(m, (0, -0.292, 0.775), 0.058, 0.045, -18)
    # A: moustache and brown hair. B: ginger bunches and freckles.
    m.add('Head_A', ball((0, 0.062, 0.925), (0.333, 0.262, 0.262), '#5b3320', 'Hair', 9))
    for s in (-1, 1):
        m.add('Head_A', tube([(0.004 * s, -0.322, 0.842), (0.065 * s, -0.338, 0.824), (0.135 * s, -0.305, 0.838), (0.178 * s, -0.258, 0.882)], [0.030, 0.044, 0.033, 0.006], '#6b3d25', 'Hair', 9, 4))
    hair = ball((0, 0.066, 0.930), (0.347, 0.272, 0.278), '#e8702a', 'Hair', 11)
    m.add('Head_B', tube([(-0.02, -0.262, 1.128), (0.13, -0.262, 1.090), (0.245, -0.190, 1.045), (0.312, -0.075, 0.975)], [0.034, 0.052, 0.050, 0.020], '#f07c32', 'Hair', 9, 4),
          tube([(0.01, -0.258, 1.132), (-0.10, -0.268, 1.098), (-0.225, -0.205, 1.058), (-0.305, -0.085, 0.985)], [0.030, 0.044, 0.046, 0.018], '#e8702a', 'Hair', 9, 4))
    m.add('Head_B', hair, smile((0, -0.318, 0.822), 0.055, '#8a3324'))
    for s in (-1, 1):
        q = Blob([((0.40 * s, 0.05, 0.86), (0.095, 0.095, 0.105)), ((0.43 * s, 0.04, 0.755), (0.065, 0.065, 0.07))], 0.04).mesh((0.41 * s, 0.045, 0.83), 7, 'Hair')
        q.c[:] = lin('#e8702a')
        m.add('Head_B', q.fade(0.80, 0.70, '#ff9a48'), ring((0.352 * s, 0.05, 0.905), 0.034, 0.020, '#ffffff', 'Accent', 12, 6, (0, 90, 0)))
        for (a, e) in ((13, -8), (19, -11), (17, -4)):
            m.add('Head_B', ball((0, 0, 0), (0.0095, 0.004, 0.0095), '#e0703f', 'Skin', 3).by(H.spot(C, a * s, e, 0.0)))
    # C: an old hand with a big white beard. D: a black bob and round red glasses.
    m.add('Head_C', ball((0, 0.066, 0.915), (0.335, 0.262, 0.250), '#f4f1ea', 'Hair', 9))
    beard = Blob([((0, -0.175, 0.745), (0.195, 0.130, 0.105)), ((0.165, -0.140, 0.800), (0.120, 0.120, 0.100)), ((-0.165, -0.140, 0.800), (0.120, 0.120, 0.100)), ((0, -0.205, 0.665), (0.105, 0.080, 0.070))], 0.055).mesh((0, -0.17, 0.75), 11, 'Hair')
    beard.c[:] = lin('#f7f4ee')
    m.add('Head_C', beard.fade(0.74, 0.60, '#d9d6d8', 0.7))
    for s in (-1, 1):
        m.add('Head_C', tube([(0.004 * s, -0.330, 0.846), (0.070 * s, -0.346, 0.830), (0.140 * s, -0.312, 0.812), (0.190 * s, -0.255, 0.800)], [0.032, 0.046, 0.036, 0.008], '#ffffff', 'Hair', 9, 4))
        q = Blob([((0.330 * s, 0.045, 0.985), (0.085, 0.120, 0.075)), ((0.345 * s, 0.070, 0.880), (0.070, 0.105, 0.075))], 0.04).mesh((0.335 * s, 0.055, 0.935), 7, 'Hair')
        q.c[:] = lin('#f4f1ea')
        m.add('Head_C', q)
    bob = Blob([((0, 0.075, 0.955), (0.360, 0.280, 0.270)), ((0.290, 0.045, 0.820), (0.115, 0.165, 0.130)), ((-0.290, 0.045, 0.820), (0.115, 0.165, 0.130)), ((0, 0.200, 0.800), (0.260, 0.120, 0.130))], 0.07).mesh((0, 0.10, 0.90), 13, 'Hair')
    bob.c[:] = lin('#332b47')
    m.add('Head_D', bob.fade(0.95, 0.72, '#54467a', 0.6), smile((0, -0.318, 0.822), 0.050, '#8a3324'))
    for i, x in enumerate((-0.235, -0.120, 0.0, 0.120, 0.235)):
        y = -0.292 + abs(x) * 0.30
        m.add('Head_D', tube([(x * 0.90, y + 0.075, 1.125), (x, y - 0.012, 1.085), (x * 1.06, y - 0.008, 1.022)], [0.060, 0.064, 0.020], '#3b3252' if i % 2 else '#332b47', 'Hair', 9, 3))
    for s in (-1, 1):
        m.add('Head_D', ring((0, 0, 0), 0.098, 0.0125, '#ff4f5e', 'Glossy', 26, 8, (90, 0, 0)).by(H.spot(C, 25 * s, 6, 0.030)))
        m.add('Head_D', tube([(0.225 * s, -0.215, 0.955), (0.300 * s, -0.110, 0.955), (0.335 * s, 0.0, 0.945)], 0.0105, '#ff4f5e', 'Glossy', 7, 3))
    m.add('Head_D', tube([(-0.040, -0.322, 0.955), (0, -0.338, 0.965), (0.040, -0.322, 0.955)], 0.0115, '#ff4f5e', 'Glossy', 7, 3))
    # Hat
    m.add('Top', lathe([(0.0, 1.10), (0.245, 1.11), (0.262, 1.125), (0.262, 1.215), (0.255, 1.225)], '#ffffff', 'Accent', 26).turn(x=-7, about=(0, 0, 1.15)))
    lobes = [((0, 0.03, 1.36), (0.20, 0.20, 0.135))] + [((math.sin(a) * 0.175, 0.03 - math.cos(a) * 0.170, 1.335), (0.142, 0.142, 0.122)) for a in (i * math.pi / 3 + 0.26 for i in range(6))]
    puff = Blob(lobes, 0.030).mesh((0, 0.03, 1.32), 15, 'Cloth')
    puff.c[:] = lin('#fffaf0')
    m.add('Top', puff.fade(1.30, 1.19, '#eadccb', 0.7))
    # Limbs
    legs(m, 0.112, 0.27, 0.088, '#43506e', '#2f2b3a')
    h = arms(m, [(0.185, 0, 0.60), (0.275, -0.012, 0.52), (0.325, -0.035, 0.435)], [0.078, 0.074, 0.068], '#fff7ea', '#ffcaa0', '#ffffff', 0.004, 'Accent', 0.066)
    g = Vector((-h.x, h.y - 0.01, h.z - 0.004))
    m.bone('Knife', tuple(g), 'ArmR')
    m.add('Knife', [p.move(*g) for p in cleaver()])
    m.bone('Mop', tuple(g), 'ArmR')
    m.add('Mop', tube([(g.x, g.y + 0.16, g.z + 0.30), (g.x, g.y - 0.20, g.z - 0.36)], 0.017, '#c98a4e', 'Wood', 7, 1), ball((g.x, g.y - 0.205, g.z - 0.365), (0.060, 0.050, 0.030), '#3fae9f', 'Cloth', 5))
    for i in range(9):
        a = i * 2 * math.pi / 9
        m.add('Mop', tube([(g.x + math.cos(a) * 0.022, g.y - 0.21 + math.sin(a) * 0.02, g.z - 0.370), (g.x + math.cos(a) * 0.085, g.y - 0.23 + math.sin(a) * 0.075, g.z - 0.430)], [0.020, 0.026], '#fff6e6', 'Cloth', 6, 1))
    m.bone('Sheath', (0, 0.25, 0.50), 'Body')
    m.add('Sheath', [p.move(0, 0.18, 0).turn(y=90).turn(x=0, z=0).by(Matrix.Rotation(rad(-90), 4, 'X') @ Matrix.Rotation(rad(90), 4, 'Y')).turn(y=28).move(0, 0.268, 0.50) for p in cleaver()])
    return m.shade(('ArmL', 'ArmR', 'Knife', 'Mop', 'Sheath', 'Open', 'KO', 'Head_A', 'Head_B', 'Head_C', 'Head_D'))


# ------------------------------------------------------------------ guests
def leaf_ear(pts, radii, col, inner, flat=0.42, shift=(0, -0.018, 0)):
    """A pointed ear with a lighter hollow."""
    a = tube(pts, radii, col, 'Fur', 10, 4, flat)
    b = tube(pts, [r * 0.62 for r in radii], inner, 'Skin', 8, 4, flat).move(*shift)
    return [a, b]


def boar():
    m = Model('Boar').bone('Body', (0, 0, 0.24)).bone('Head', (0, 0, 0.66), 'Body').bone('Top', (0, 0.01, 1.10), 'Head')
    SKIN, DEEP, TEAL, ORANGE = '#f7a58f', '#ee7f74', '#21a39c', '#f58a24'
    # A big round belly in a teal space suit
    B, Cb = Blob([((0, -0.015, 0.41), (0.325, 0.300, 0.235)), ((0, 0.01, 0.57), (0.245, 0.205, 0.17))], 0.12), (0, 0, 0.45)
    suit = B.mesh(Cb, 12, 'Cloth')
    suit.c[:] = lin(TEAL)
    m.add('Body', suit.fade(0.36, 0.20, '#15807f', 0.8))
    m.add('Body', wrap(B, Cb, (-17, 17), (-10, 40), '#bdf1e4', 'Cloth', 0.012, 6, 6))  # shirt front
    for e in (31, 17, 3):
        m.add('Body', flat_button(B, Cb, 0, e, 0.020, '#ffb52e', 'Gold').move(0, -0.012, 0))
    belt = B.cast(np.array(Cb), np.array([[math.sin(a) * math.cos(rad(-15)), -math.cos(a) * math.cos(rad(-15)), math.sin(rad(-15))] for a in np.linspace(0, 2 * math.pi, 29)]))
    m.add('Body', tube([tuple(p) for p in belt], 0.032, '#7a4326', 'Leather', 8, 1))
    m.add('Body', rbox((0, -0.322, 0.352), (0.112, 0.036, 0.088), 0.014, '#ffc23a', 'Gold'), rbox((0, -0.340, 0.352), (0.062, 0.016, 0.042), 0.006, '#7a4326', 'Leather'))
    m.add('Body', ring((0, 0, 0.672), 0.195, 0.056, ORANGE, 'Cloth', 26, 9, (6, 0, 0), bump=0.10, sz=0.9))
    m.add('Body', tube([(0, 0.29, 0.42), (0.05, 0.345, 0.45), (0.01, 0.375, 0.50), (-0.05, 0.37, 0.46), (0.0, 0.40, 0.42), (0.05, 0.42, 0.46)], [0.024, 0.022, 0.020, 0.018, 0.015, 0.009], SKIN, 'Skin', 7, 3))
    # Head: jowls, a huge snout and tusks
    H, C = Blob([((0, 0.01, 0.94), (0.325, 0.290, 0.270)), ((0.17, -0.07, 0.825), (0.190, 0.190, 0.155)), ((-0.17, -0.07, 0.825), (0.190, 0.190, 0.155)), ((0, -0.20, 0.835), (0.165, 0.17, 0.125))], 0.08), (0, 0, 0.90)
    skin = H.mesh(C, 13, 'Skin')
    skin.c[:] = lin(SKIN)
    for s in (-1, 1):
        skin.paint((0.265 * s, -0.215, 0.835), (0.085, 0.11, 0.065), '#ff6f6f', 0.9, 0.75)
    m.add('Head', skin)
    snout = lathe([(0, -0.012), (0.09, -0.012), (0.128, -0.002), (0.138, 0.020), (0.132, 0.050), (0.118, 0.085)], DEEP, 'Skin', 24).scale(1.08, 0.86, 1).turn(x=-90)
    m.add('Head', snout.turn(x=-6).move(0, -0.385, 0.852))
    for s in (-1, 1):
        m.add('Head', ball((0.046 * s, -0.398, 0.857), (0.021, 0.012, 0.036), '#7a2b30', 'Skin', 5))
        m.add('Head', tube([(0.115 * s, -0.300, 0.775), (0.178 * s, -0.345, 0.775), (0.205 * s, -0.362, 0.840), (0.192 * s, -0.350, 0.905)], [0.036, 0.034, 0.024, 0.006], '#fff3d8', 'Tusk', 9, 4))
        ear = leaf_ear([(0.235 * s, 0.02, 1.02), (0.345 * s, -0.01, 1.075), (0.415 * s, -0.055, 1.02), (0.425 * s, -0.085, 0.945)], [0.040, 0.078, 0.060, 0.010], SKIN, '#ff8d86', 0.36, (0.006 * s, -0.022, -0.012))
        m.add('Head', *ear)
    m.add('Head', smile((0, -0.336, 0.748), 0.07, '#8a3036', 0.010, 0.020, 0.03))
    eyes(m, H, C, 28, 16, 0.86, '#2a1712', '#b0652c', brow='#7a3b2a', brow_up=0.118, brow_r=0.021)
    mouth(m, (0, -0.318, 0.738), 0.070, 0.040, -20)
    # Orange trapper cap with alien feelers. The same cap is left behind as evidence.
    m.add('Top', cap(1.080), feelers(1.255))
    legs(m, 0.135, 0.27, 0.105, '#1b8f8b', '#6b3b26', '#ffe2b8', 1.1)
    arms(m, [(0.215, 0, 0.60), (0.325, -0.012, 0.52), (0.385, -0.035, 0.435)], [0.090, 0.086, 0.074], TEAL, SKIN, ORANGE, 0.006, 'Cloth', 0.070)
    return m.shade(('ArmL', 'ArmR', 'Open', 'KO'))


def cap(z=0.0, col='#f58a24'):
    dome = lathe([(0.298, -0.012), (0.306, 0.010), (0.300, 0.055), (0.268, 0.125), (0.205, 0.180), (0.110, 0.212), (0, 0.222)], col, 'Cloth', 26).scale(1, 0.92, 1)
    brim = Blob([((0, -0.300, 0.006), (0.200, 0.140, 0.024)), ((0, -0.17, 0.026), (0.245, 0.15, 0.03))], 0.03).mesh((0, -0.23, 0.018), 9, 'Cloth')
    brim.c[:] = lin('#d9661a')
    fur = ring((0, 0.0, 0.012), 0.292, 0.032, '#ffe9c9', 'Fur', 26, 7, sy=0.92, bump=0.18)
    badge = cut(star(0.052, 0.026), 0.020, '#ffe08a', 'Gold', 0.006, (0, -0.262, 0.105), (-28, 0, 0))
    return [p.turn(x=-7).move(0, 0.01, z) for p in (dome, brim, fur, badge, ball((0, 0, 0.222), (0.030, 0.030, 0.020), '#ffe9c9', 'Cloth', 4))]


def feelers(z, col='#c98cff', spread=0.115):
    out = []
    for s in (-1, 1):
        out.append(tube([(spread * 0.62 * s, 0.02, z - 0.02), (spread * s, 0.015, z + 0.055), (spread * 1.55 * s, -0.005, z + 0.125)], [0.014, 0.012, 0.011], '#5c3a63', 'Skin', 7, 3))
        out.append(ball((spread * 1.62 * s, -0.008, z + 0.145), 0.042, col, 'AlienGlow', 5))
    return out


def antler(s, k=1.0):
    """One golden antler, rooted at the origin and leaning out to side `s`."""
    G, T = '#f3b63f', '#fff0b8'
    p = [tube([(0, 0, -0.02), (0.055 * s, 0.008, 0.085), (0.120 * s, 0.010, 0.170), (0.135 * s, -0.004, 0.275)], [0.036, 0.032, 0.028, 0.014], G, 'Antler', 9, 4, tip=T),
         tube([(0.075 * s, 0.008, 0.110), (0.030 * s, -0.030, 0.185), (0.018 * s, -0.042, 0.235)], [0.026, 0.022, 0.011], G, 'Antler', 8, 3, tip=T),
         tube([(0.120 * s, 0.010, 0.170), (0.190 * s, 0.002, 0.205), (0.222 * s, -0.012, 0.262)], [0.025, 0.021, 0.011], G, 'Antler', 8, 3, tip=T)]
    return [q.scale(k) for q in p]


def deer():
    m = Model('Deer').bone('Body', (0, 0, 0.24)).bone('Head', (0, 0, 0.67), 'Body').bone('Top', (0, 0.02, 1.02), 'Head')
    FUR, CREAM, RED = '#dc9550', '#fff0d9', '#e2384a'
    B, Cb = Blob([((0, 0, 0.39), (0.262, 0.232, 0.190)), ((0, 0.005, 0.56), (0.188, 0.162, 0.17))], 0.12), (0, 0, 0.45)
    coat = B.mesh(Cb, 11, 'Cloth')
    coat.c[:] = lin(RED)
    m.add('Body', coat.fade(0.38, 0.24, '#b3243c', 0.7))
    m.add('Body', ring((0, 0, 0.275), 0.236, 0.040, CREAM, 'Fur', 28, 8, sy=0.89, bump=0.16, sz=0.9))
    m.add('Body', wrap(B, Cb, (-7, 7), (-32, 42), CREAM, 'Fur', 0.016, 3, 8))
    for e in (24, 5):
        m.add('Body', flat_button(B, Cb, 17, e, 0.026, '#ffc23a', 'Gold'))
    m.add('Body', ring((0, 0, 0.668), 0.158, 0.064, CREAM, 'Fur', 24, 9, (6, 0, 0), bump=0.15, sz=0.85))
    bell = lathe([(0, 0.030), (0.020, 0.026), (0.034, 0.004), (0.042, -0.022), (0.040, -0.030), (0, -0.030)], '#ffc23a', 'Gold', 14, (0, -0.222, 0.600))
    m.add('Body', bell, ball((0, -0.222, 0.566), 0.013, '#a56a16', 'Gold', 3))
    m.add('Body', ball((0, 0.245, 0.375), (0.055, 0.060, 0.080), CREAM, 'Fur', 5, (30, 0, 0)))
    # Head: narrow muzzle, wide leaf ears
    H, C = Blob([((0, 0.01, 0.945), (0.295, 0.275, 0.268)), ((0, -0.155, 0.845), (0.175, 0.185, 0.135)), ((0, -0.255, 0.835), (0.105, 0.115, 0.082))], 0.08), (0, 0, 0.91)
    fur = H.mesh(C, 13, 'Fur')
    fur.c[:] = lin(FUR)
    fur.paint((0, -0.31, 0.80), (0.175, 0.19, 0.125), CREAM, 0.35)
    fur.paint((0, 0.0, 0.67), (0.22, 0.3, 0.12), CREAM, 0.6)
    for s in (-1, 1):
        fur.paint((0.215 * s, -0.205, 0.845), (0.075, 0.10, 0.058), '#ff8a78', 0.9, 0.8)
        for (a, e, r) in ((33, 47, 0.017), (17, 52, 0.021), (50, 38, 0.013)):
            m.add('Head', ball((0, 0, 0), (r, 0.004, r), CREAM, 'Fur', 4).by(H.spot(C, a * s, e, 0.0)))
        ear = leaf_ear([(0.205 * s, 0.035, 1.03), (0.330 * s, 0.03, 1.075), (0.440 * s, 0.015, 1.060), (0.515 * s, 0.0, 1.000)], [0.034, 0.080, 0.066, 0.008], FUR, '#ffb3a0', 0.40, (0.004 * s, -0.024, -0.004))
        m.add('Head', *ear)
    m.add('Head', fur)
    nose = Blob([((0.022, -0.366, 0.872), (0.036, 0.026, 0.026)), ((-0.022, -0.366, 0.872), (0.036, 0.026, 0.026)), ((0, -0.366, 0.850), (0.024, 0.022, 0.024))], 0.02).mesh((0, -0.362, 0.864), 6, 'Eye')
    nose.c[:] = lin('#2b1a20')
    m.add('Head', nose, ball((0.018, -0.391, 0.884), (0.012, 0.005, 0.007), '#ffffff', 'Glint', 3), smile((0, -0.356, 0.800), 0.045, '#8a4a34', 0.008, 0.016, 0.03))
    m.add('Head', ball((0, 0, 0), (0.030, 0.018, 0.042), '#3df0d0', 'AlienGlow', 5).by(H.spot(C, 0, 47, 0.004)))
    eyes(m, H, C, 31, 11, 0.95, '#2b1510', '#c9762e', lash=True, brow='#8f5426', brow_up=0.126, brow_len=0.055, brow_r=0.014)
    mouth(m, (0, -0.338, 0.782), 0.045, 0.034, -20)
    for s in (-1, 1):
        m.add('Top', [p.move(0.110 * s, 0.030, 1.175) for p in antler(s, 1.12)])
    legs(m, 0.105, 0.26, 0.078, FUR, '#5c3524', '#7a4a30', 0.94)
    arms(m, [(0.170, 0, 0.595), (0.260, -0.012, 0.515), (0.310, -0.035, 0.430)], [0.076, 0.072, 0.066], RED, '#5c3524', CREAM, 0.008, 'Fur', 0.060)
    return m.shade(('ArmL', 'ArmR', 'Open', 'KO'))


def octo():
    m = Model('Octo').bone('Body', (0, 0, 0.30)).bone('Head', (0, 0, 0.60), 'Body').bone('Top', (0, 0.03, 1.30), 'Head')
    SKIN, DARK, PALE, BLUE = '#ff7a45', '#e2502c', '#ffd3b0', '#2f74e0'
    B, Cb = Blob([((0, 0, 0.42), (0.215, 0.20, 0.17)), ((0, 0, 0.56), (0.185, 0.175, 0.14))], 0.1), (0, 0, 0.47)
    body = B.mesh(Cb, 9, 'Slick')
    body.c[:] = lin(SKIN)
    m.add('Body', body)
    m.add('Body', ring((0, 0, 0.628), 0.185, 0.052, BLUE, 'Cloth', 24, 9, (6, 0, 0), sz=0.85), ring((0, -0.004, 0.655), 0.196, 0.014, '#ffffff', 'Cloth', 24, 6, (6, 0, 0)))
    m.add('Body', ball((0, -0.232, 0.603), (0.042, 0.032, 0.036), BLUE, 'Cloth', 4))
    for s in (-1, 1):
        m.add('Body', cut([(0, 0), (0.020 * s, -0.140), (0.060 * s, -0.115), (0.110 * s, -0.120), (0.040 * s, 0.008)], 0.024, BLUE, 'Cloth', 0.007, (0, -0.238, 0.597), (-8, 0, 0)))
    # A tall bulging dome of a head
    H, C = Blob([((0, -0.01, 0.92), (0.345, 0.310, 0.265)), ((0, 0.055, 1.115), (0.320, 0.305, 0.235)), ((0.15, -0.06, 0.82), (0.175, 0.18, 0.13)), ((-0.15, -0.06, 0.82), (0.175, 0.18, 0.13))], 0.10), (0, 0, 0.97)
    skin = H.mesh(C, 14, 'Slick')
    skin.c[:] = lin(SKIN)
    skin.fade(1.10, 1.36, DARK, 0.55)
    skin.fade(0.86, 0.66, '#ffab74', 0.8)
    for s in (-1, 1):
        skin.paint((0.245 * s, -0.235, 0.845), (0.090, 0.12, 0.062), '#ff4f63', 0.9, 0.8)
    m.add('Head', skin)
    for (a, e, r) in ((-58, 32, 0.050), (62, 36, 0.042), (48, 58, 0.030), (-100, 40, 0.060), (105, 30, 0.055), (170, 35, 0.065), (-150, 20, 0.05), (140, 8, 0.045)):
        m.add('Head', ball((0, 0, 0), (r, 0.014, r * 1.1), DARK, 'Slick', 5).by(H.spot(C, a, e, -0.002)))
    P = H.spot(C, 0, -25, -0.004)
    m.add('Head', ring((0, 0, 0), 0.038, 0.020, '#ff9866', 'Slick', 16, 8, (90, 0, 0)).by(P), ball((0, 0, 0), (0.030, 0.012, 0.030), '#5a1620', 'Skin', 4).by(P))
    eyes(m, H, C, 27, 1, 1.04, '#2a1420', '#e0567a', brow='#a8331c', brow_up=0.128, brow_r=0.018)
    mouth(m, tuple(P.translation + Vector((0, -0.012, -0.004))), 0.052, 0.050, -20)
    # Sailor hat
    hat = [lathe([(0.0, 0.0), (0.205, 0.0), (0.218, 0.014), (0.232, 0.085), (0.222, 0.098), (0.196, 0.094), (0.190, 0.080)], '#ffffff', 'Cloth', 26), lathe([(0.192, 0.075), (0.186, 0.120), (0.130, 0.158), (0.05, 0.172), (0, 0.174)], '#f3f0ea', 'Cloth', 24),
           ring((0, 0, 0.030), 0.219, 0.012, BLUE, 'Cloth', 26, 6), ball((0, 0, 0.182), (0.040, 0.040, 0.030), BLUE, 'Cloth', 5)]
    m.add('Top', [p.turn(x=-9, y=7).move(0.015, 0.035, 1.315) for p in hat])
    # Eight tentacles: two arms, six feet that curl out along the floor
    for n, x in (('LegL', 0.10), ('LegR', -0.10), ('LegL2', 0.12), ('LegR2', -0.12)):
        m.bone(n, (x, -0.06 if len(n) == 4 else 0.06, 0.36), 'Body')
    for i, (deg, bone) in enumerate(((32, 'LegL'), (90, 'LegL2'), (148, 'LegL2'), (212, 'LegR2'), (270, 'LegR2'), (328, 'LegR'))):
        a = rad(deg)
        X, Y, tx, ty = math.sin(a), -math.cos(a), math.cos(a) * (1 if i < 3 else -1), math.sin(a) * (1 if i < 3 else -1)
        q = [(X * 0.09, Y * 0.09, 0.41), (X * 0.20, Y * 0.19, 0.25), (X * 0.30, Y * 0.29, 0.095), (X * 0.41, Y * 0.40, 0.055), (X * 0.485 + tx * 0.03, Y * 0.47 + ty * 0.03, 0.095), (X * 0.465 + tx * 0.05, Y * 0.45 + ty * 0.05, 0.150)]
        m.add(bone, tube(q, [0.112, 0.100, 0.082, 0.066, 0.048, 0.026], SKIN, 'Slick', 11, 5, tip='#ff9a5e'))
        for (r, z) in ((0.335, 0.040), (0.405, 0.012), (0.470, 0.044)):
            m.add(bone, ball((X * r + X * 0.045 + tx * 0.016, Y * r + Y * 0.045 + ty * 0.016, z + 0.012), (0.026, 0.026, 0.020), PALE, 'Slick', 3))
    m.bone('ArmL', (0.165, 0, 0.53), 'Body').bone('ArmR', (-0.165, 0, 0.53), 'Body')
    m.both('ArmL', 'ArmR', tube([(0.165, 0, 0.53), (0.275, -0.012, 0.455), (0.345, -0.035, 0.365), (0.360, -0.090, 0.290), (0.330, -0.145, 0.295), (0.318, -0.140, 0.345)], [0.078, 0.074, 0.066, 0.056, 0.042, 0.022], SKIN, 'Slick', 10, 4, tip='#ff9a5e'))
    for (x, y, z) in ((0.305, -0.085, 0.395), (0.312, -0.120, 0.330)):
        m.both('ArmL', 'ArmR', ball((x, y, z), (0.022, 0.020, 0.022), PALE, 'Slick', 3))
    return m.shade(('ArmL', 'ArmR', 'Open', 'KO'))


def officer():
    m = Model('Officer').bone('Body', (0, 0, 0.24)).bone('Head', (0, 0, 0.68), 'Body').bone('Top', (0, 0.02, 1.12), 'Head')
    m.bone('Top_A', (0, 0.02, 1.12), 'Top').bone('Top_B', (0, 0.02, 1.12), 'Top')
    SKIN, NAVY, GOLD = '#6fb4ef', '#27407f', '#ffc23a'
    B, Cb = Blob([((0, -0.01, 0.41), (0.315, 0.280, 0.225)), ((0, 0.005, 0.57), (0.250, 0.205, 0.18))], 0.12), (0, 0, 0.45)
    coat = B.mesh(Cb, 12, 'Cloth')
    coat.c[:] = lin(NAVY)
    m.add('Body', coat.fade(0.36, 0.22, '#1b2c5e', 0.8))
    m.add('Body', wrap(B, Cb, (-15, 15), (12, 46), '#f4f8ff', 'Cloth', 0.010, 5, 5, shape=lambda u, v: (0.5 + (u - 0.5) * (0.35 + 0.65 * v), v)))
    m.add('Body', wrap(B, Cb, (-4, 4), (14, 44), '#e23b3b', 'Cloth', 0.022, 2, 5))
    belt = B.cast(np.array(Cb), np.array([[math.sin(a) * math.cos(rad(-14)), -math.cos(a) * math.cos(rad(-14)), math.sin(rad(-14))] for a in np.linspace(0, 2 * math.pi, 29)]))
    m.add('Body', tube([tuple(p) for p in belt], 0.030, '#20242f', 'Leather', 8, 1), rbox((0, -0.302, 0.358), (0.105, 0.034, 0.080), 0.014, GOLD, 'Gold'))
    badge = B.spot(Cb, 33, 24, 0.010)
    m.add('Body', cut(star(0.062, 0.031), 0.026, GOLD, 'Gold', 0.007).by(badge))
    r = B.spot(Cb, -36, 24, 0.022)
    m.add('Body', rbox((0, 0, 0), (0.075, 0.045, 0.100), 0.014, '#20242f', 'Leather').by(r), ball((0.016, -0.026, 0.026), 0.012, '#ff3b30', 'AlienGlow', 3).by(r), tube([(-0.022, 0, 0.045), (-0.022, 0, 0.115)], [0.007, 0.005], '#20242f', 'Leather', 5, 1).by(r))
    m.add('Body', ring((0, 0, 0.678), 0.175, 0.046, '#1b2c5e', 'Cloth', 24, 9, (6, 0, 0), sz=0.85))
    for s in (-1, 1):
        m.add('Body', rbox((0.225 * s, 0, 0.672), (0.125, 0.105, 0.030), 0.013, GOLD, 'Gold', (0, 24 * s, 0)))
    # A big blue hippo: tiny ears, huge muzzle, two square teeth
    H, C = Blob([((0, 0.02, 0.965), (0.300, 0.275, 0.240)), ((0, -0.155, 0.825), (0.300, 0.225, 0.150)), ((0.165, -0.225, 0.858), (0.145, 0.135, 0.108)), ((-0.165, -0.225, 0.858), (0.145, 0.135, 0.108))], 0.065), (0, -0.04, 0.90)
    skin = H.mesh(C, 14, 'Skin')
    skin.c[:] = lin(SKIN)
    skin.paint((0, -0.32, 0.80), (0.34, 0.20, 0.13), '#a9d8fb', 0.6)
    for s in (-1, 1):
        skin.paint((0.265 * s, -0.150, 0.875), (0.07, 0.10, 0.055), '#ff93b0', 0.9, 0.6)
        m.add('Head', ball((0.110 * s, -0.348, 0.925), (0.036, 0.016, 0.026), '#28456f', 'Skin', 5, (-32, 0, 0)))
        m.add('Head', rbox((0.075 * s, -0.338, 0.752), (0.060, 0.036, 0.070), 0.015, '#fffaf0', 'Tusk', (-6, 0, 0)))
        m.add('Head', ball((0.305 * s, 0.045, 1.060), (0.066, 0.044, 0.070), SKIN, 'Skin', 6), ball((0.310 * s, 0.014, 1.060), (0.038, 0.024, 0.042), '#ff9fba', 'Skin', 4))
    m.add('Head', skin, smile((0, -0.366, 0.790), 0.15, '#28456f', 0.011, 0.040, 0.06))
    eyes(m, H, (0, 0.02, 0.97), 25, 13, 0.80, '#1c2036', '#4d6fd0', brow='#23407f', brow_up=0.112, brow_r=0.021)
    mouth(m, (0, -0.338, 0.752), 0.095, 0.040, -16)
    # A: peaked cap (can be knocked out). B: riot helmet with a siren (cannot).
    band = lathe([(0.284, 1.070), (0.292, 1.085), (0.286, 1.150), (0.270, 1.165)], '#16203f', 'Leather', 28)
    crown = lathe([(0.262, 1.150), (0.300, 1.190), (0.352, 1.232), (0.350, 1.258), (0.250, 1.282), (0.10, 1.292), (0, 1.294)], NAVY, 'Cloth', 30)
    crown.v[:, 2] += np.where(crown.v[:, 1] < 0, -crown.v[:, 1] * 0.16, 0)
    peak = Blob([((0, -0.265, 1.092), (0.215, 0.130, 0.022)), ((0, -0.20, 1.100), (0.235, 0.12, 0.022))], 0.03).mesh((0, -0.235, 1.097), 7, 'Leather')
    peak.c[:] = lin('#16203f')
    m.add('Top_A', [p.scale(0.98).turn(x=-9, about=(0, 0, 1.1)).move(0, 0.040, 0.058) for p in (band, crown, peak, cut(star(0.070, 0.036), 0.026, GOLD, 'Gold', 0.007, (0, -0.300, 1.205), (-12, 0, 0)), tube([(-0.20, -0.180, 1.118), (0, -0.276, 1.124), (0.20, -0.180, 1.118)], 0.011, GOLD, 'Gold', 6, 5))])
    shell = lathe([(0.338, 1.02), (0.352, 1.035), (0.350, 1.10), (0.315, 1.20), (0.235, 1.285), (0.12, 1.325), (0, 1.335)], '#eef4fb', 'Glossy', 28).scale(1, 0.94, 1)
    ridge = tube([(0, 0.345, 1.06), (0, 0.300, 1.20), (0, 0.13, 1.325), (0, -0.05, 1.338), (0, -0.20, 1.285), (0, -0.265, 1.225)], 0.034, '#2f66d8', 'Glossy', 8, 4)
    visor = wrap(Blob([((0, 0, 1.06), (0.365, 0.350, 0.29))]), (0, 0, 1.06), (-62, 62), (10, 40), '#5fd3f5', 'Glossy', 0.020, 14, 5, 0.014)
    m.add('Top_B', [p.turn(x=-9, about=(0, 0, 1.1)).move(0, 0.04, 0.045) for p in (shell, ridge, visor, ring((0, 0, 1.032), 0.340, 0.024, '#2f66d8', 'Glossy', 28, 7, sy=0.94), rbox((0, 0, 1.345), (0.150, 0.080, 0.030), 0.012, '#20242f', 'Leather'), ball((0.042, 0, 1.375), (0.040, 0.036, 0.036), '#ff3b30', 'AlienGlow', 5), ball((-0.042, 0, 1.375), (0.040, 0.036, 0.036), '#3b8bff', 'AlienGlow', 5))])
    legs(m, 0.130, 0.27, 0.102, '#1f3470', '#1a1d29', '#3a4260', 1.08)
    arms(m, [(0.225, 0, 0.605), (0.335, -0.012, 0.525), (0.392, -0.035, 0.440)], [0.092, 0.086, 0.074], NAVY, '#ffffff', GOLD, 0.003, 'Gold', 0.070)
    return m.shade(('ArmL', 'ArmR', 'Open', 'KO', 'Top_A', 'Top_B'))


def briefcase():
    """Stands on the floor with its handle up, the locks look to -Y. The same one is left behind as evidence."""
    HIDE, TRIM = '#9a5230', '#5f2f1e'
    box = lambda at, size, r, col, mat, *rot: rbox(at, size, r, col, mat, *rot, steps=1)
    return [rbox((0, 0, 0.102), (0.300, 0.100, 0.200), 0.024, HIDE, 'Leather').fade(0.10, 0.0, '#7a3f26', 0.7), box((0, 0, 0.134), (0.306, 0.106, 0.014), 0.006, TRIM, 'Leather'), box((0.090, 0.004, 0.205), (0.080, 0.012, 0.050), 0.004, '#7fdc8f', 'Cloth', (0, 14, 0)),
            *[box((0.080 * s, -0.052, 0.134), (0.040, 0.018, 0.048), 0.007, '#ffc62e', 'Gold') for s in (-1, 1)],
            tube([(-0.052, 0, 0.196), (-0.046, 0, 0.246), (0.046, 0, 0.246), (0.052, 0, 0.196)], 0.0125, TRIM, 'Leather', 7, 2)]


def chick():
    """A rooster who has no time: pinstripes, a gold tie, a phone for his right ear and a briefcase at his left hand. The phone
    fits once that arm is raised as in CALL. The briefcase hangs on the body, so that a pose can also put it down, see puppet.js."""
    m = Model('Chick').bone('Body', (0, 0, 0.24)).bone('Head', (0, 0, 0.68), 'Body').bone('Top', (0, 0.01, 1.17), 'Head')
    WHITE, SUIT, DEEP, GOLD, RED, BEAK = '#fff7e8', '#524e66', '#322e43', '#ffc62e', '#ee3a32', '#ffad27'
    # A proud chest in a dark suit
    B, Cb = Blob([((0, 0, 0.40), (0.268, 0.238, 0.200)), ((0, -0.022, 0.56), (0.222, 0.200, 0.175))], 0.12), (0, 0, 0.45)
    coat = B.mesh(Cb, 12, 'Cloth')
    coat.c[:] = lin(SUIT)
    m.add('Body', coat.fade(0.36, 0.22, DEEP, 0.8), ring((0, 0, 0.262), 0.222, 0.024, DEEP, 'Cloth', 26, 7, sy=0.89))
    for a in (40, 56, 74, 96, 120, 146):
        for s in (-1, 1):
            m.add('Body', wrap(B, Cb, (a * s - 0.9, a * s + 0.9), (-46, 40), '#9793bb', 'Cloth', 0.003, 1, 6, 0.010))
    m.add('Body', wrap(B, Cb, (-21, 21), (-10, 52), '#ffffff', 'Cloth', 0.010, 6, 6, shape=lambda u, v: (0.5 + (u - 0.5) * (0.10 + 0.90 * v), v)))
    m.add('Body', wrap(B, Cb, (-6, 6), (-13, 48), GOLD, 'Slick', 0.026, 3, 8, shape=lambda u, v: (0.5 + (u - 0.5) * (0.15 + v * 8 if v < 0.12 else 1.45 - 0.85 * v), v)))
    for s in (-1, 1):  # lapels
        m.add('Body', wrap(B, Cb, (3 * s, 35 * s) if s > 0 else (-35, -3), (-12, 50), '#6d6893', 'Cloth', 0.021, 4, 5, shape=(lambda u, v: (0.62 * v + u * (0.10 + 0.38 * math.sin(v * 2.6)), v)) if s > 0 else (lambda u, v: (1 - 0.62 * v - (1 - u) * (0.10 + 0.38 * math.sin(v * 2.6)), v))))
    for el in (-19, -33):
        m.add('Body', flat_button(B, Cb, 0, el, 0.021, GOLD, 'Gold'))
    m.add('Body', cut([(-0.036, -0.004), (-0.026, 0.040), (-0.006, 0.018), (0.012, 0.048), (0.034, -0.004)], 0.016, RED, 'Cloth', 0.004).by(B.spot(Cb, 47, 14, 0.010)))
    m.add('Body', ring((0, -0.006, 0.668), 0.166, 0.040, '#ffffff', 'Cloth', 24, 8, (8, 0, 0), sz=0.9), ball((0, -0.216, 0.640), (0.036, 0.030, 0.032), GOLD, 'Slick', 4))
    for x, y, z, col, tip in ((0, 0.400, 0.760, '#177a70', '#46d8ae'), (0.105, 0.405, 0.690, '#c4502a', '#ffb347'), (-0.105, 0.405, 0.690, '#c4502a', '#ffb347'), (0.175, 0.385, 0.560, '#177a70', '#46d8ae'), (-0.175, 0.385, 0.560, '#177a70', '#46d8ae')):
        m.add('Body', tube([(x * 0.2, 0.180, 0.370), (x * 0.62, 0.290, 0.37 + (z - 0.37) * 0.66), (x, y, z), (x * 1.22, y + 0.095, z - 0.030)], [0.036, 0.062, 0.062, 0.014], col, 'Fur', 9, 4, 0.42, tip=tip))
    # Head: an egg with a beak, a ruff over the collar
    H, C = Blob([((0, 0.005, 0.965), (0.288, 0.268, 0.258)), ((0, -0.005, 0.800), (0.240, 0.222, 0.150))], 0.10), (0, 0, 0.92)
    face = H.mesh(C, 13, 'Fur')
    face.c[:] = lin(WHITE)
    face.fade(0.80, 0.68, '#ffd98f', 0.8)
    for s in (-1, 1):
        face.paint((0.235 * s, -0.175, 0.850), (0.085, 0.12, 0.066), '#ff7f70', 0.9, 0.85)
    m.add('Head', face)
    for i in range(15):
        a, low = rad(37 + i * 286 / 14), 0.018 * (i % 2)
        X, Y = math.sin(a), -math.cos(a)
        m.add('Head', tube([(X * 0.190, Y * 0.176, 0.815), (X * (0.250 + low), Y * (0.231 + low), 0.750), (X * (0.262 + low), Y * (0.243 + low), 0.690 - low)], [0.052, 0.058, 0.040], '#fff1cf', 'Fur', 8, 2, 0.5, tip='#ffb232'))
    upper = tube([(0, -0.215, 0.878), (0, -0.315, 0.872), (0, -0.402, 0.818)], [0.086, 0.066, 0.014], BEAK, 'Tusk', 12, 4)
    upper.paint((0, -0.405, 0.815), (0.08, 0.09, 0.08), '#ea7a22', 0.7)
    m.add('Head', upper, tube([(0, -0.215, 0.815), (0, -0.330, 0.800)], [0.052, 0.020], '#f0942a', 'Tusk', 10, 3))
    for s in (-1, 1):
        m.add('Head', ball((0.032 * s, -0.318, 0.918), (0.008, 0.015, 0.007), '#a8551a', 'Skin', 3))
        m.add('Head', ball((0.042 * s, -0.246, 0.735), (0.037, 0.032, 0.068), RED, 'Slick', 6, (8, 7 * s, 0)))
    eyes(m, H, C, 29, 12, 0.88, '#2a1712', '#e09a1f', brow='#4d3846', brow_up=0.118, brow_r=0.021)
    m.bone('Open', (0, -0.300, 0.800), 'Head')
    m.add('Open', ball((0, -0.262, 0.806), (0.066, 0.078, 0.050), '#5a1620', 'Skin', 5), ball((0, -0.300, 0.782), (0.034, 0.055, 0.018), '#ff7d86', 'Skin', 4), tube([(0, -0.205, 0.775), (0, -0.300, 0.742), (0, -0.362, 0.722)], [0.056, 0.042, 0.012], '#f0942a', 'Tusk', 10, 3))
    # The comb
    lobe = lambda a, r: (0, 0.012 + math.sin(rad(a)) * r, 1.02 + math.cos(rad(a)) * r)
    m.add('Top', tube([lobe(a, 0.232) for a in (-58, -30, 0, 30, 58)], [0.034, 0.052, 0.058, 0.052, 0.034], RED, 'Slick', 9, 3))
    for a, r in ((-54, 0.262), (-28, 0.322), (0, 0.352), (28, 0.322), (55, 0.258)):
        m.add('Top', tube([lobe(a, 0.19), lobe(a * 1.02, (0.20 + r) / 2), lobe(a * 1.05, r)], [0.052, 0.066, 0.056], RED, 'Slick', 10, 3, tip='#ff6a52').scale(0.86, 1, 1))
    # Limbs
    legs(m, 0.112, 0.27, 0.090, DEEP, '#231d2e', '#6a6078', 1.0)
    S = Vector((0.192, 0, 0.605))
    h = arms(m, [tuple(S), (0.292, -0.012, 0.522), (0.345, -0.035, 0.435)], [0.088, 0.080, 0.068], SUIT, WHITE, '#ffffff', 0.003, 'Cloth', 0.068)
    m.bone('Phone', (-h.x, h.y, h.z), 'ArmR').bone('Case', (h.x, h.y, h.z), 'Body')
    CALL = Matrix.Rotation(rad(-150), 3, 'X') @ Matrix.Rotation(rad(-11), 3, 'Y')  # the arm while he is on the phone
    pivot = Vector((-S.x, S.y, S.z))
    at = pivot + CALL @ (Vector((-h.x, h.y, h.z)) - pivot)
    phone = [rbox((0, 0, 0), (0.066, 0.108, 0.215), 0.022, '#2a2638', 'Glossy'), rbox((-0.026, 0, 0.004), (0.024, 0.084, 0.170), 0.009, GOLD, 'Gold', steps=1), rbox((0.030, 0, 0.030), (0.010, 0.080, 0.110), 0.004, '#8ff0ff', 'AlienGlow', steps=1),
             tube([(0, 0.032, 0.095), (0, 0.032, 0.185)], [0.016, 0.012], '#2a2638', 'Glossy', 7, 1), ball((0, 0.032, 0.196), 0.020, '#ff4a3d', 'AlienGlow', 4)]
    m.add('Phone', [q.turn(z=-24).turn(x=16, y=7).move(at.x + 0.012, at.y - 0.034, at.z + 0.082).move(*-pivot).by(CALL.transposed()).move(*pivot) for q in phone])
    m.add('Case', [q.turn(z=90).move(h.x + 0.004, h.y - 0.004, h.z - 0.262) for q in briefcase()])
    return m.shade(('ArmL', 'ArmR', 'Open', 'KO', 'Phone', 'Case'))


# ------------------------------------------------------------------ small visitors
def raccoon():
    """A little thief on two legs. About half as tall as a guest."""
    m = Model('Raccoon').bone('Body', (0, 0, 0.13)).bone('Head', (0, 0, 0.40), 'Body').bone('Tail', (0, 0.12, 0.17), 'Body')
    GREY, DARK, CREAM = '#8d90a8', '#332c40', '#f4ecea'
    B, Cb = Blob([((0, 0.01, 0.215), (0.172, 0.158, 0.140)), ((0, 0, 0.335), (0.118, 0.106, 0.095))], 0.08), (0, 0, 0.25)
    fur = B.mesh(Cb, 10, 'Fur')
    fur.c[:] = lin(GREY)
    m.add('Body', fur.paint((0, -0.155, 0.215), (0.125, 0.10, 0.135), CREAM, 0.35))
    m.add('Body', ring((0, 0, 0.408), 0.112, 0.036, '#ee4f42', 'Cloth', 22, 8, (6, 0, 0), sz=0.85), ball((0.02, -0.150, 0.392), (0.030, 0.024, 0.026), '#ee4f42', 'Cloth', 4))
    for s in (-1, 1):
        m.add('Body', cut([(0.0, 0.0), (0.012 * s, -0.095), (0.040 * s, -0.075), (0.074 * s, -0.082), (0.026 * s, 0.006)], 0.018, '#ee4f42', 'Cloth', 0.005, (0.02, -0.158, 0.388), (-10, 0, 0)))
    H, C = Blob([((0, 0, 0.545), (0.215, 0.185, 0.160)), ((0.110, -0.055, 0.495), (0.115, 0.105, 0.085)), ((-0.110, -0.055, 0.495), (0.115, 0.105, 0.085)), ((0, -0.165, 0.490), (0.072, 0.082, 0.052))], 0.06), (0, 0, 0.53)
    face = H.mesh(C, 20, 'Fur')
    face.c[:] = lin(GREY)
    for s in (-1, 1):
        face.paint((0.120 * s, -0.150, 0.625), (0.135, 0.13, 0.060), CREAM, 0.25)
        face.paint((0.190 * s, -0.120, 0.470), (0.100, 0.14, 0.060), CREAM, 0.25)
        face.paint((0.120 * s, -0.160, 0.548), (0.150, 0.16, 0.068), DARK, 0.18)
    face.paint((0, -0.225, 0.480), (0.075, 0.10, 0.062), CREAM, 0.2)
    face.paint((0, -0.150, 0.640), (0.034, 0.12, 0.085), DARK, 0.3)
    m.add('Head', face, ball((0, -0.246, 0.512), (0.028, 0.022, 0.021), '#241519', 'Eye', 5), ball((0.008, -0.264, 0.520), (0.008, 0.004, 0.005), '#ffffff', 'Glint', 3), smile((0, -0.238, 0.468), 0.036, DARK, 0.006, 0.012, 0.02))
    for s in (-1, 1):
        m.add('Head', ball((0.155 * s, 0.020, 0.685), (0.066, 0.034, 0.078), CREAM, 'Fur', 6, (0, 24 * s, 0)), ball((0.152 * s, -0.004, 0.680), (0.046, 0.024, 0.056), DARK, 'Skin', 5, (0, 24 * s, 0)))
        m.add('Head', *[tube([(0.075 * s, -0.215, z), (0.205 * s, -0.235, z + d)], [0.004, 0.002], '#ffffff', 'Glint', 5, 1) for z, d in ((0.492, 0.022), (0.476, -0.006))])
    eyes(m, H, C, 27, 5, 0.60, '#1d1420', '#8a5cf0', brow=DARK, brow_up=0.125, brow_len=0.055, brow_r=0.012)
    mouth(m, (0, -0.232, 0.460), 0.034, 0.028, -20)
    q = [(0, 0.12, 0.170), (0, 0.265, 0.140), (0, 0.390, 0.215), (0, 0.425, 0.365), (0, 0.350, 0.485)]
    tail = tube(q, [0.044, 0.074, 0.092, 0.082, 0.018], GREY, 'Fur', 13, 8)
    n = lod(13, 5)  # one colour per ring of the tube: stripes
    rows = (len(tail.v) - 2) // n
    for i in range(rows):
        if int(i / rows * 7.5) % 2:
            tail.c[i * n:(i + 1) * n] = lin(DARK)
    tail.c[-1] = lin(DARK)
    m.add('Tail', tail)
    m.bone('LegL', (0.080, 0, 0.13), 'Body').bone('LegR', (-0.080, 0, 0.13), 'Body')
    m.both('LegL', 'LegR', tube([(0.080, 0, 0.145), (0.084, 0, 0.055)], [0.056, 0.046], GREY, 'Fur', 9, 2), ball((0.086, -0.032, 0.030), (0.052, 0.080, 0.030), DARK, 'Fur', 5))
    arms(m, [(0.105, 0, 0.355), (0.165, -0.020, 0.295), (0.180, -0.065, 0.235)], [0.046, 0.042, 0.036], GREY, DARK, None, 0, 'Fur', 0.040)
    return m.shade(('ArmL', 'ArmR', 'Open', 'KO', 'Tail'), 0.2)


HEART = [(math.sin(t) ** 3 * 0.050, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16 * 0.050) for t in (i * 2 * math.pi / 22 for i in range(22))]


def cupid():
    """A round little drone with feathered wings and a bow. It flies, so its origin is the middle of its body."""
    m = Model('Cupid').bone('Body', (0, 0, 0)).bone('Top', (0, 0, 0.27), 'Body').bone('ArmL', (0.150, 0.07, 0.045), 'Body').bone('ArmR', (-0.150, 0.07, 0.045), 'Body')
    PINK, WHITE, GOLD = '#ff8fbd', '#fff6fb', '#ffc93a'
    shell = ball((0, 0, 0), (0.200, 0.190, 0.185), WHITE, 'Glossy', 12)
    m.add('Body', shell.fade(0.02, -0.16, PINK, 1.0), ring((0, 0, -0.030), 0.200, 0.018, GOLD, 'Gold', 26, 7, sy=0.95))
    B = Blob([((0, 0, 0), (0.200, 0.190, 0.185))])
    m.add('Body', wrap(B, (0, 0, 0), (-50, 50), (-4, 46), '#3a2352', 'Glossy', 0.012, 12, 7, 0.014, shape=lambda u, v: (0.5 + (u - 0.5) * math.sqrt(max(0.05, 1 - (2 * v - 1) ** 4 * 0.75)), v)))
    for s in (-1, 1):
        m.add('Body', cut(HEART, 0.014, '#ff4f93', 'AlienGlow', 0.004).by(B.spot((0, 0, 0), 23 * s, 20, 0.018)))
        m.add('Body', ball((0, 0, 0), (0.026, 0.008, 0.017), '#ff6fa8', 'Skin', 4).by(B.spot((0, 0, 0), 46 * s, -18, 0.002)))
    m.add('Body', smile((0, -0.196, 0.0), 0.030, '#ff4f93', 0.006, 0.012, 0.004))
    m.add('Top', ring((0, 0, 0.275), 0.115, 0.016, '#ffe27a', 'AlienGlow', 26, 7, (-10, 0, 0)))
    for i, (x, z, r) in enumerate(((0.400, 0.190, 0.056), (0.430, 0.090, 0.052), (0.390, 0.000, 0.046), (0.320, -0.070, 0.038))):  # feathers
        m.both('ArmL', 'ArmR', tube([(0.150, 0.07, 0.045), ((0.150 + x) / 2 + 0.01, 0.085, (0.045 + z) / 2 + 0.035), (x, 0.095, z)], [r * 0.7, r, r * 0.35], WHITE, 'Fur', 9, 4, 0.36, tip='#ffd3e6'))
    bow = [(0.0, -0.265, -0.115), (0.110, -0.235, -0.100), (0.215, -0.150, -0.110), (0.255, -0.085, -0.080)]
    m.both('Body', 'Body', tube(bow, [0.017, 0.016, 0.013, 0.010], GOLD, 'Gold', 8, 4))
    m.add('Body', tube([(-0.255, -0.085, -0.080), (0, -0.060, -0.110), (0.255, -0.085, -0.080)], 0.004, '#ffffff', 'Glint', 5, 1), tube([(0, -0.040, -0.110), (0, -0.375, -0.112)], 0.010, '#c98347', 'Wood', 6, 1))
    m.add('Body', cut([(x * 1.25, z * 1.25) for x, z in HEART], 0.026, '#ff3f7f', 'Glossy', 0.006, (0, -0.395, -0.112), (-60, 0, 0)))
    return m.shade(('ArmL', 'ArmR', 'Top'), 0.2, floor=False)


CAST = dict(chef=chef, boar=boar, deer=deer, octo=octo, officer=officer, chick=chick)
def inspector():
    """The health inspector: a thin heron in a lab coat. The clipboard belongs to the left arm and lies flat in front once
    that arm is raised by 69 degrees, the pencil to the right one."""
    m = Model('Inspector').bone('Body', (0, 0, 0.24)).bone('Head', (0, 0.01, 0.72), 'Body').bone('Top', (0, 0.03, 1.26), 'Head')
    SKIN, COAT, MINT, BEAK = '#b9a2f2', '#fbfdff', '#35c9a5', '#ffb52e'
    B, Cb = Blob([((0, 0, 0.40), (0.245, 0.215, 0.215)), ((0, 0.005, 0.585), (0.190, 0.158, 0.165))], 0.12), (0, 0, 0.45)
    coat = B.mesh(Cb, 12, 'Cloth')
    coat.c[:] = lin(COAT)
    m.add('Body', coat.fade(0.34, 0.20, '#cfdcec', 0.8), ring((0, 0, 0.232), 0.178, 0.026, '#e6eef8', 'Cloth', 24, 7, sy=0.88))
    m.add('Body', wrap(B, Cb, (-17, 17), (12, 50), MINT, 'Cloth', 0.010, 5, 5, shape=lambda u, v: (0.5 + (u - 0.5) * (0.25 + 0.75 * v), v)))
    m.add('Body', wrap(B, Cb, (-5, 5), (4, 46), '#24405c', 'Cloth', 0.024, 3, 6, shape=lambda u, v: (0.5 + (u - 0.5) * (1.35 - 0.8 * v if v > 0.12 else 1.2), v)))
    for s in (-1, 1):  # lapels, pocket, buttons
        m.add('Body', wrap(B, Cb, (12 * s, 34 * s) if s > 0 else (-34, -12), (16, 48), '#eaf1fb', 'Cloth', 0.020, 4, 4, shape=(lambda u, v: (u * (0.25 + 0.75 * v), v)) if s > 0 else (lambda u, v: (1 - (1 - u) * (0.25 + 0.75 * v), v))))
    for el in (2, -16, -34):
        m.add('Body', flat_button(B, Cb, 0, el, 0.020, '#7f93ab'))
    p = B.spot(Cb, 44, 14, 0.006)
    m.add('Body', rbox((0, 0, 0), (0.090, 0.018, 0.075), 0.007, '#dfe8f4').by(p), rbox((0, -0.013, 0.012), (0.052, 0.010, 0.030), 0.004, '#ff5c5c', 'Glossy').by(p))
    # A long neck, a small head with an enormous beak
    H, C = Blob([((0, 0.02, 1.07), (0.232, 0.212, 0.200)), ((0, -0.05, 1.02), (0.190, 0.180, 0.150))], 0.06), (0, 0, 1.06)
    skin = H.mesh(C, 12, 'Skin')
    skin.c[:] = lin(SKIN)
    skin.paint((0, -0.20, 0.96), (0.20, 0.14, 0.10), '#e9e0ff', 0.7)
    for s in (-1, 1):
        skin.paint((0.190 * s, -0.120, 0.985), (0.06, 0.08, 0.05), '#ff8fc0', 0.85, 0.6)
    m.add('Head', skin, tube([(0, 0.010, 0.690), (0, 0.045, 0.790), (0, 0.030, 0.930)], [0.088, 0.076, 0.100], SKIN, 'Skin', 14, 4), ring((0, 0.008, 0.712), 0.105, 0.034, COAT, 'Cloth', 20, 8, (8, 0, 0)))
    upper = tube([(0, -0.150, 1.015), (0, -0.270, 1.000), (0, -0.400, 0.955), (0, -0.500, 0.895)], [0.074, 0.062, 0.040, 0.014], BEAK, 'Tusk', 12, 4)
    upper.paint((0, -0.500, 0.895), (0.09, 0.10, 0.09), '#e8762c', 0.6)
    m.add('Head', upper, tube([(0, -0.150, 0.955), (0, -0.270, 0.938), (0, -0.385, 0.905)], [0.052, 0.040, 0.014], '#f29a22', 'Tusk', 10, 4))
    for s in (-1, 1):
        m.add('Head', ball((0.030 * s, -0.275, 1.047), (0.007, 0.017, 0.006), '#a8551a', 'Skin', 3))
    eyes(m, H, (0, 0.0, 1.075), 27, 9, 0.80, '#241a3a', '#7a57d6', brow='#5b45a0', brow_up=0.128, brow_r=0.020)
    for s in (-1, 1):  # round glasses, on a string behind the head
        G = H.spot((0, 0.0, 1.075), 27 * s, 9, 0.026)
        m.add('Head', ring((0, 0, 0), 0.102, 0.013, '#26324a', 'Glossy', 26, 7, (90, 0, 0)).by(G))
        m.add('Head', tube([tuple(G @ Vector((0.100 * s, 0, 0.015))), (0.236 * s, 0.03, 1.105)], 0.010, '#26324a', 'Glossy', 6, 1))
    a, b = (H.spot((0, 0.0, 1.075), 27 * s, 9, 0.026) @ Vector((-0.100 * s, 0, 0.02)) for s in (-1, 1))
    m.add('Head', tube([tuple(a), (0, min(a[1], b[1]) - 0.020, (a[2] + b[2]) / 2 + 0.012), tuple(b)], 0.012, '#26324a', 'Glossy', 6, 4))
    # A clean cap, so that no feather falls into the soup
    puff = lathe([(0.226, 1.150), (0.262, 1.190), (0.272, 1.245), (0.235, 1.315), (0.140, 1.360), (0, 1.374)], '#8ff0d6', 'Cloth', 26, wobble=lambda a, i: 1 + 0.045 * math.cos(a * 9) * min(1, i / 2))
    m.add('Top', [q.turn(x=-7, about=(0, 0, 1.15)).move(0, 0.032, 0.0) for q in (puff, ring((0, 0, 1.158), 0.226, 0.026, MINT, 'Cloth', 30, 8, bump=0.004, sy=0.95))])
    for i, (x, z) in enumerate(((-0.05, 1.27), (0.02, 1.30), (0.075, 1.25))):  # a crest that will not stay under it
        m.add('Head', tube([(x * 0.6, 0.205, 1.12 + 0.03 * i), (x, 0.290, 1.13 + 0.03 * i), (x * 1.5, 0.350, 1.09 + 0.035 * i)], [0.030, 0.026, 0.006], '#8d73d8', 'Hair', 8, 3))
    legs(m, 0.092, 0.25, 0.046, '#ffa53b', MINT, '#e9fff8', 0.92)
    h = arms(m, [(0.172, 0, 0.630), (0.262, -0.012, 0.555), (0.318, -0.030, 0.465)], [0.074, 0.068, 0.060], COAT, SKIN, '#dfe8f4', 0.002, 'Cloth', 0.060)
    lift, pivot = 69, Vector((0.172, 0, 0.630))
    hand = pivot + Matrix.Rotation(rad(-lift), 3, 'X') @ (Vector(h) - pivot)
    at = lambda x, y, z: (hand[0] - 0.075 + x, hand[1] - 0.075 + y, hand[2] + 0.055 + z)
    board = [rbox(at(0, 0, 0), (0.300, 0.390, 0.022), 0.010, '#b8723a', 'Wood'), rbox(at(0, -0.012, 0.015), (0.250, 0.320, 0.010), 0.003, '#ffffff', 'Cloth'), rbox(at(0, -0.178, 0.024), (0.120, 0.046, 0.026), 0.009, '#c9d5e3', 'Blade')]
    for i, w in enumerate((0.17, 0.13, 0.17, 0.09)):
        y = -0.115 + i * 0.062
        board += [rbox(at(-0.018 + (w - 0.17) / 2, y, 0.021), (w, 0.016, 0.005), 0.002, '#8aa0ba', 'Cloth'), rbox(at(0.095, y, 0.021), (0.026, 0.026, 0.005), 0.002, ('#35c96b', '#ff5148', '#35c96b', '#ff5148')[i], 'Cloth')]
    tilt = [q.turn(x=-24, about=tuple(hand)) for q in board]  # leans towards the reader, and to whoever looks from above
    m.add('ArmL', [q.turn(x=lift, about=tuple(pivot)) for q in tilt])
    x, y, z = -h[0], h[1], h[2]
    m.add('ArmR', tube([(x + 0.012, y - 0.020, z + 0.085), (x + 0.012, y - 0.055, z - 0.085)], 0.017, '#ffcf3a', 'Wood', 7, 1), tube([(x + 0.012, y - 0.055, z - 0.085), (x + 0.012, y - 0.063, z - 0.125)], [0.017, 0.003], '#2b2f3f', 'Wood', 7, 1), ball((x + 0.012, y - 0.017, z + 0.096), 0.019, '#ff7fa0', 'Skin', 3))
    return m.shade(('ArmL', 'ArmR', 'Open', 'KO', 'Top'))


CREW = dict(raccoon=raccoon, cupid=cupid, inspector=inspector)
