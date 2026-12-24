"""What the surprises of the levels need: a mirror ball, the golden duck, the critic's hat and the fur of the howler."""
import math
from kit import *

GRID = (6, 1.0, 1)
SHADE = dict(reach=0.25, k=0.5)
GOLD, RED, INK = '#ffd23f', '#ee4f42', '#2b2036'


def one(name, *pieces):
    return Model(name).bone(name, (0, 0, 0)).add(name, *pieces)


def disco_ball():
    """Hangs from the ceiling: its origin is the middle of the ball."""
    R, out = 0.36, [ball((0, 0, 0), 0.345, '#6d7394', 'Leather', 10)]
    tints = ('#ffffff', '#dfe9ff', '#ffd9f3', '#ffffff', '#cfeeff', '#fff0c4')
    rows, n = 9, 0
    for i in range(rows):
        e = -72 + 144 * i / (rows - 1)
        k = max(6, round(20 * math.cos(rad(e))))
        w = 2 * math.pi * R * math.cos(rad(e)) / k * 0.44
        for j in range(k):
            a = 360 * j / k + (i % 2) * 180 / k
            M = Matrix.Rotation(rad(a), 4, 'Z') @ Matrix.Rotation(rad(-e), 4, 'X') @ Matrix.Translation((0, -R, 0))
            h = 0.050
            out.append(Piece([(-w, 0.02, -h), (w, 0.02, -h), (w, 0.02, h), (-w, 0.02, h), (-w * 0.9, -0.012, -h * 0.9), (w * 0.9, -0.012, -h * 0.9), (w * 0.9, -0.012, h * 0.9), (-w * 0.9, -0.012, h * 0.9)],
                             [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], tints[n % len(tints)], 'Blade').by(M))
            n += 1
    out += [lathe([(0, 0.44), (0.050, 0.43), (0.075, 0.37), (0.110, 0.335), (0, 0.33)], GOLD, 'Gold', 16), tube([(0, 0, 0.42), (0, 0, 2.6)], 0.012, INK, 'Leather', 6, 1)]
    return one('disco_ball', out)


def duck():
    """A rubber duck, but golden."""
    Y, Yd = '#ffcb2e', '#f59b1c'
    B = Blob([((0, 0.02, 0.105), (0.125, 0.150, 0.095)), ((0, 0.145, 0.165), (0.050, 0.060, 0.050)), ((0, -0.055, 0.170), (0.075, 0.075, 0.080))], 0.05)
    body = B.mesh((0, 0.02, 0.115), 11, 'Glossy')
    body.c[:] = lin(Y)
    body.v[:, 2] = np.maximum(body.v[:, 2], 0.012)
    body.fade(0.10, 0.01, Yd, 0.7)
    H = Blob([((0, -0.070, 0.285), (0.092, 0.090, 0.088)), ((0, -0.100, 0.262), (0.075, 0.070, 0.055))], 0.04)
    head = H.mesh((0, -0.075, 0.280), 9, 'Glossy')
    head.c[:] = lin(Y)
    out = [body, head, ball((0, -0.178, 0.262), (0.050, 0.046, 0.015), '#ff7a2e', 'Glossy', 6, (-8, 0, 0)), ball((0, -0.170, 0.246), (0.040, 0.034, 0.012), '#e85f1c', 'Glossy', 5, (6, 0, 0))]
    for s in (-1, 1):
        out += [ball((0, 0, 0), (0.019, 0.010, 0.025), INK, 'Eye', 5).by(H.spot((0, -0.075, 0.280), 34 * s, 16, 0.002)), ball((0.006, -0.010, 0.009), (0.006, 0.004, 0.007), '#ffffff', 'Glint', 3).by(H.spot((0, -0.075, 0.280), 34 * s, 16, 0.002))]
        out.append(ball((0.118 * s, 0.040, 0.130), (0.026, 0.080, 0.050), Yd, 'Glossy', 6, (18, 0, 0)))
    crown = lathe([(0.044, 0), (0.050, 0.004), (0.054, 0.034), (0.048, 0.034), (0.040, 0.006)], GOLD, 'Gold', 16, (0, -0.062, 0.362), (-8, 0, 0))
    out += [crown] + [ball((0.051 * math.sin(rad(a)), -0.066 - 0.051 * math.cos(rad(a)), 0.405), 0.012, RED if i % 2 else '#4fd6c8', 'Glossy', 3) for i, a in enumerate(range(0, 360, 60))]
    return one('duck', out)


def critic_hat():
    """A tall hat with a feather. Its origin is the crown of the head it sits on."""
    hat = [lathe([(0, 0.0), (0.235, 0.0), (0.345, -0.012), (0.352, 0.006), (0.340, 0.022), (0.235, 0.030), (0.222, 0.050), (0.214, 0.200), (0.238, 0.360), (0.230, 0.378), (0, 0.384)], INK, 'Slick', 30),
           lathe([(0.226, 0.036), (0.234, 0.044), (0.226, 0.112), (0.217, 0.118)], '#d8344a', 'Cloth', 30), rbox((0.0, -0.232, 0.077), (0.074, 0.022, 0.066), 0.010, GOLD, 'Gold')]
    q = [(0.205, -0.075, 0.075), (0.285, -0.060, 0.215), (0.300, 0.010, 0.360), (0.235, 0.075, 0.470), (0.150, 0.100, 0.500)]
    hat += [tube(q, [0.020, 0.052, 0.066, 0.052, 0.014], '#fff3dc', 'Fur', 9, 5, 0.32, tip='#ffb7cf'), tube(q[:4], [0.010, 0.010, 0.008, 0.005], '#e9c9a0', 'Fur', 6, 4)]
    return one('critic_hat', [p.turn(x=-8, y=5) for p in hat])


def spike(at, to, r, col, tip):
    a, b = Vector(at), Vector(to)
    m = a.lerp(b, 0.5) + Vector((0, 0, 0.02))
    return tube([tuple(a), tuple(m), tuple(b)], [r, r * 0.72, r * 0.10], col, 'Fur', 7, 3, tip=tip)


FUR, DEEP, PALE = '#7d6cb8', '#54458c', '#c9bdf2'


def wolf_head():
    """Ears and wild hair. The origin is the crown of the head."""
    out = []
    for s in (-1, 1):
        pts = [(0.150 * s, 0.03, -0.075), (0.225 * s, 0.03, 0.070), (0.265 * s, 0.015, 0.200), (0.262 * s, 0.0, 0.310)]
        out += [tube(pts, [0.088, 0.094, 0.062, 0.008], FUR, 'Fur', 11, 5, 0.46, tip=DEEP), tube(pts, [0.050, 0.058, 0.036, 0.004], '#ff9ec4', 'Skin', 9, 5, 0.42).move(-0.008 * s, -0.030, -0.006)]
        out += [spike((0.225 * s, -0.070, -0.250), (0.395 * s, -0.080, -0.330), 0.055, FUR, PALE), spike((0.245 * s, -0.030, -0.170), (0.425 * s, -0.010, -0.190), 0.058, FUR, PALE), spike((0.215 * s, -0.110, -0.340), (0.330 * s, -0.140, -0.450), 0.048, FUR, PALE)]
    for (x, y, z, X, Y, Z, r) in ((0, -0.06, -0.02, 0.02, -0.17, 0.145, 0.070), (0.07, -0.03, -0.03, 0.135, -0.12, 0.120, 0.062), (-0.07, -0.03, -0.03, -0.120, -0.13, 0.130, 0.062), (0, 0.07, -0.02, -0.02, 0.10, 0.185, 0.075), (0.06, 0.13, -0.05, 0.09, 0.25, 0.110, 0.066), (-0.06, 0.13, -0.05, -0.09, 0.25, 0.115, 0.066), (0, 0.20, -0.14, 0, 0.38, -0.060, 0.075)):
        out.append(spike((x, y, z), (X, Y, Z), r, DEEP if y > 0.1 else FUR, PALE))
    return one('wolf_head', out)


def wolf_fur():
    """A shaggy collar and a bushy tail. The origin is the neck."""
    out = []
    for row, (R, z, out_r, dz, r, n) in enumerate(((0.170, 0.015, 0.345, -0.085, 0.062, 13), (0.190, -0.055, 0.375, -0.200, 0.066, 12))):
        for i in range(n):
            a = 2 * math.pi * (i + row * 0.5) / n
            X, Y = math.sin(a), -math.cos(a)
            k = 1 + 0.10 * math.sin(i * 2.4)
            out.append(spike((X * R, Y * R * 0.92, z), (X * out_r * k, Y * out_r * 0.95 * k, z + dz), r, DEEP if row else FUR, PALE))
    q = [(0, 0.24, -0.330), (0.02, 0.38, -0.300), (0.05, 0.50, -0.160), (0.04, 0.53, 0.010), (-0.01, 0.48, 0.130)]
    out += [tube(q, [0.050, 0.092, 0.118, 0.088, 0.010], FUR, 'Fur', 11, 5, tip=PALE), spike((0.05, 0.50, -0.14), (0.13, 0.64, -0.06), 0.055, DEEP, PALE), spike((0.03, 0.44, -0.24), (-0.06, 0.60, -0.24), 0.055, DEEP, PALE)]
    return one('wolf_fur', out)


def build():
    return {'disco_ball': disco_ball(), 'duck': duck(), 'critic_hat': critic_hat(), 'wolf_head': wolf_head(), 'wolf_fur': wolf_fur()}
