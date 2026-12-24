"""New kitchen furniture: vegetable bins, the plating counter, the sign that opens the diner and what the shop sells."""
import math
from kit import *

GRID = (6, 1.0, 2)
SHADE = dict(reach=0.3, k=0.62)
CREAM, TEAL, RED, WOOD, PALE, GOLD = '#fff1d6', '#3fae9f', '#ee4f42', '#c98347', '#e3a566', '#ffd23f'


def one(name, *pieces):
    return Model(name).bone(name, (0, 0, 0)).add(name, *pieces)


def cabinet(w, d=0.60, h=0.60, col=CREAM, band=TEAL):
    out = [rbox((0, 0.0, 0.040), (w - 0.06, d - 0.06, 0.080), 0.012, '#5b4a52', 'Leather'), rbox((0, 0, 0.08 + (h - 0.08) / 2), (w, d, h - 0.08), 0.030, col, 'Glossy'), rbox((0, -d / 2 - 0.004, h - 0.075), (w - 0.05, 0.016, 0.050), 0.006, band, 'Glossy')]
    out += [rbox((0, -d / 2 - 0.006, 0.290), (w - 0.14, 0.018, 0.290), 0.008, '#ffe3b8', 'Glossy'), rbox((0, -d / 2 - 0.028, 0.385), (0.150, 0.022, 0.024), 0.009, '#c9d3dc', 'Blade')]
    return out


def crate(w, z, d=0.56):
    """A slatted wooden tray, tipped towards the chef."""
    q = [rbox((0, 0, 0.015), (w, d, 0.030), 0.008, WOOD, 'Wood', steps=1)]
    for s in (-1, 1):
        for i, zz in enumerate((0.065, 0.135)):
            q.append(rbox((0, s * d / 2, zz), (w + 0.02, 0.030, 0.058), 0.009, PALE if i else '#d8954f', 'Wood', steps=1))
            q.append(rbox((s * w / 2, 0, zz), (0.030, d, 0.058), 0.009, PALE if i else '#d8954f', 'Wood', steps=1))
        for t in (-1, 1):
            q.append(rbox((s * (w / 2 - 0.012), t * (d / 2 - 0.012), 0.090), (0.042, 0.042, 0.180), 0.010, WOOD, 'Wood', steps=1))
    return [p.turn(x=13).move(0, 0, z) for p in q]


def bin_base():
    return one('bin_base', cabinet(0.60), crate(0.54, 0.66))


def bin_of(name, thing, spots):
    m = one(name).link(name, 'bin_base', place())
    tip = Matrix.Translation((0, 0, 0.66)) @ Matrix.Rotation(rad(13), 4, 'X')
    return m.link(name, thing, *(tip @ place(x, y, z, k, rx, 0, rz) for x, y, z, k, rx, rz in spots))


def plating():
    out = cabinet(0.78, 0.66, 0.78) + [rbox((0, 0, 0.815), (0.84, 0.72, 0.075), 0.026, '#f4f7fa', 'Plate')]
    out += [rbox((0.0, -0.075, 0.857), (0.50, 0.46, 0.014), 0.006, RED, 'Cloth', steps=1), rbox((0.0, -0.075, 0.862), (0.43, 0.39, 0.012), 0.005, '#fff6e6', 'Cloth', steps=1)]
    out += [tube([(0.255, 0.235, 0.85), (0.255, 0.235, 0.985)], [0.044, 0.038], '#ffcf3d', 'Food', 10, 1), tube([(0.255, 0.235, 0.985), (0.255, 0.235, 1.045)], [0.020, 0.008], '#fff6e6', 'Food', 8, 1), tube([(0.345, 0.225, 0.85), (0.345, 0.225, 0.970)], [0.040, 0.034], RED, 'Food', 10, 1), tube([(0.345, 0.225, 0.970), (0.345, 0.225, 1.025)], [0.018, 0.008], '#fff6e6', 'Food', 8, 1)]
    return one('plating', out).link('plating', 'plate', *(place(-0.250, 0.215, 0.850 + i * 0.026, 0.62) for i in range(5)))  # clean plates at the back


def open_sign():
    """The board hangs from a post and turns round its long axis: CLOSED in front, OPEN behind."""
    m = Model('open_sign').bone('open_sign', (0, 0, 0)).bone('Board', (0, 0, 0.93), 'open_sign')
    m.add('open_sign', lathe([(0, 0), (0.200, 0), (0.215, 0.018), (0.190, 0.042), (0.060, 0.070), (0, 0.075)], '#5b4a52', 'Leather', 22))
    for s in (-1, 1):
        m.add('open_sign', tube([(0.0, 0, 0.06), (0.10 * s, 0, 0.34), (0.415 * s, 0, 0.56), (0.425 * s, 0, 0.93), (0.425 * s, 0, 1.02)], 0.024, '#ffd23f', 'Gold', 9, 4), ball((0.425 * s, 0, 1.045), 0.040, '#ffd23f', 'Gold', 5))
    m.add('Board', rbox((0, 0, 0.93), (0.76, 0.060, 0.36), 0.028, '#fff6e6', 'Glossy'), rbox((0, -0.030, 0.93), (0.690, 0.020, 0.290), 0.009, RED, 'Glossy', steps=1), rbox((0, 0.030, 0.93), (0.690, 0.020, 0.290), 0.009, '#2fb457', 'Glossy', steps=1))
    m.add('Board', text('CLOSED', 0.205, 0.016, '#ffffff', 'Cloth', (0, -0.044, 0.925)))
    t = text('OPEN', 0.245, 0.016, '#ffffff', 'Cloth', (0, -0.044, 0.0)).turn(x=180)  # reads the right way up after half a turn about X
    m.add('Board', t.move(0, 0, 0.935))
    return m


def wheel(x, y, r=0.062):
    return [lathe([(0, -0.024), (r, -0.024), (r + 0.006, 0), (r, 0.024), (0, 0.024)], '#4a3f4c', 'Leather', 14, (x, y, r), (0, 90, 0)), ball((x + (0.026 if x > 0 else -0.026), y, r), 0.022, GOLD, 'Gold', 4)]


def serving_cart():
    """Room service. The long cloth hides whatever lies below; the handle is behind, where the chef pushes."""
    w, d, top = 0.80, 0.62, 0.78
    out = [p for x in (-0.30, 0.30) for y in (-0.21, 0.21) for p in wheel(x, y)]
    out += [rbox((0, 0, 0.125), (0.70, 0.52, 0.036), 0.014, GOLD, 'Gold')]
    for i, (z0, z1, grow, col) in enumerate(((0.115, 0.175, 0.085, RED), (0.175, 0.235, 0.070, CREAM), (0.235, 0.300, 0.058, RED), (0.300, top, 0.030, CREAM))):
        out.append(rbox((0, 0, (z0 + z1) / 2), (w + grow, d + grow, z1 - z0 + 0.012), 0.022, col, 'Cloth'))
    for x in (-1, 1):  # folds at the corners
        for y in (-1, 1):
            out.append(tube([(x * (w / 2 + 0.024), y * (d / 2 + 0.024), 0.130), (x * (w / 2 + 0.002), y * (d / 2 + 0.002), 0.46), (x * (w / 2 - 0.020), y * (d / 2 - 0.020), top - 0.03)], [0.038, 0.026, 0.014], '#fff1d6', 'Cloth', 9, 4))
    out += [rbox((0, 0, top + 0.004), (w - 0.10, d - 0.10, 0.018), 0.008, '#ffffff', 'Cloth', steps=1)]
    # a silver dome, a rose and the bell
    out += [lathe([(0, 0), (0.215, 0), (0.225, 0.012), (0.205, 0.022), (0, 0.022)], '#e8eef4', 'Blade', 26, (-0.09, -0.02, top + 0.012)),
            lathe([(0.180, 0), (0.182, 0.030), (0.160, 0.095), (0.110, 0.148), (0.050, 0.172), (0, 0.176)], '#dfe8f0', 'Blade', 26, (-0.09, -0.02, top + 0.034)),
            ball((-0.09, -0.02, top + 0.226), 0.027, GOLD, 'Gold', 5)]
    out += [lathe([(0, 0), (0.036, 0), (0.042, 0.050), (0.024, 0.095), (0.030, 0.120), (0, 0.120)], '#7fd3e8', 'Glossy', 14, (0.265, -0.12, top + 0.010)),
            tube([(0.265, -0.12, top + 0.10), (0.270, -0.125, top + 0.21)], 0.009, '#3f9b45', 'Food', 6, 2), ball((0.271, -0.127, top + 0.235), 0.040, RED, 'Food', 5)]
    out += [lathe([(0.052, 0), (0.050, 0.020), (0.030, 0.046), (0, 0.052)], GOLD, 'Gold', 16, (0.250, 0.150, top + 0.010)), ball((0.250, 0.150, top + 0.070), 0.013, '#4a3f4c', 'Leather', 4)]
    for x in (-0.33, 0.33):  # handle
        out.append(tube([(x, 0.27, 0.52), (x, 0.385, 0.70), (x * 0.96, 0.435, 0.86)], 0.021, GOLD, 'Gold', 8, 4))
    out.append(tube([(-0.36, 0.437, 0.865), (0.36, 0.437, 0.865)], 0.030, '#7a4a35', 'Wood', 10, 1))
    return one('serving_cart', out)


def cart_dock():
    """Where the cart parks: a mat with a rail behind it. It stays when the cart is out."""
    out = [rbox((0, 0, 0.012), (1.00, 0.84, 0.024), 0.012, RED, 'Cloth'), rbox((0, 0, 0.020), (0.86, 0.70, 0.022), 0.010, '#ffd9a0', 'Cloth'), rbox((0, 0, 0.026), (0.76, 0.60, 0.020), 0.009, RED, 'Cloth')]
    out.append(tube([(-0.46, -0.30, 0.02), (-0.46, -0.30, 0.20), (-0.46, 0.26, 0.24), (-0.36, 0.40, 0.24), (0.36, 0.40, 0.24), (0.46, 0.26, 0.24), (0.46, -0.30, 0.20), (0.46, -0.30, 0.02)], 0.024, GOLD, 'Gold', 8, 5))
    out += [ball((s * 0.46, -0.30, 0.215), 0.038, GOLD, 'Gold', 5) for s in (-1, 1)]
    return one('cart_dock', out)


def turbo_mop():
    """A mop with a jet engine tied to it."""
    out = [tube([(0, 0, 0.20), (0, 0, 1.18)], 0.024, WOOD, 'Wood', 10, 1), ball((0, 0, 1.19), 0.036, RED, 'Glossy', 5), rbox((0, 0, 0.215), (0.31, 0.105, 0.075), 0.026, TEAL, 'Glossy')]
    for i in range(9):  # thick yarn
        x = (i - 4) * 0.036
        for y in (-0.030, 0.030):
            out.append(tube([(x, y, 0.205), (x * 1.35, y * 2.2, 0.10), (x * 1.75 + 0.012 * (i % 2), y * 3.6, 0.022)], [0.026, 0.031, 0.024], '#ffffff' if (i + (y > 0)) % 2 else '#cfeef2', 'Cloth', 7, 3))
    for s in (-1, 1):
        at = (0.105 * s, 0, 0.50)
        out += [lathe([(0, 0.255), (0.030, 0.235), (0.062, 0.165), (0.072, 0.080), (0.070, 0), (0.052, -0.020), (0, -0.020)], RED, 'Glossy', 18, at), lathe([(0.044, 0.010), (0.062, -0.060), (0.054, -0.066), (0, -0.030)], '#5b4a52', 'Leather', 18, at), ring((at[0], 0, at[2] + 0.080), 0.070, 0.013, GOLD, 'Gold', 18, 6)]
        out.append(lathe([(0, -0.190), (0.022, -0.130), (0.040, -0.062), (0, -0.040)], '#ffb02e', 'AlienGlow', 12, at))
        out.append(cut([(0, 0), (0.070, -0.045), (0.070, 0.020), (0, 0.105)] if s > 0 else [(0, 0), (0, 0.105), (-0.070, 0.020), (-0.070, -0.045)], 0.018, GOLD, 'Glossy', 0.004, (at[0] + 0.068 * s, 0, at[2] + 0.02)))
    out += [ring((0, 0, z), 0.032, 0.013, GOLD, 'Gold', 14, 6, sx=1.0) for z in (0.52, 0.66)]
    return one('turbo_mop', out)


def booster():
    """Bolted to the side of the processor once it is overclocked: a red turbine with exhaust pipes and a bolt of lightning."""
    out = [lathe([(0, -0.120), (0.120, -0.120), (0.150, -0.095), (0.150, 0.075), (0.120, 0.105), (0.060, 0.115), (0, 0.115)], RED, 'Glossy', 24, (0, 0, 0.20), (90, 0, 0)), ring((0, -0.112, 0.20), 0.115, 0.022, GOLD, 'Gold', 24, 8, (90, 0, 0)), ball((0, -0.122, 0.20), 0.034, GOLD, 'Gold', 5)]
    for i in range(6):
        a = math.radians(i * 60)
        out.append(rbox((0.062 * math.cos(a), -0.118, 0.20 + 0.062 * math.sin(a)), (0.090, 0.012, 0.030), 0.005, '#5b4a52', 'Blade', (0, -i * 60 + 20, 0), 1))
    for x in (-0.075, 0.075):
        out += [tube([(x, 0.03, 0.29), (x * 1.3, 0.06, 0.42), (x * 1.3, 0.12, 0.52)], [0.030, 0.030, 0.038], '#c9d3dc', 'Blade', 10, 4)]
    bolt = [(-0.020, 0.090), (0.060, 0.090), (0.020, 0.020), (0.062, 0.020), (-0.040, -0.100), (-0.010, -0.018), (-0.055, -0.018)]
    out.append(cut(bolt, 0.030, GOLD, 'Glossy', 0.005, (0.0, -0.050, 0.475)))
    return one('booster', out)


def build():
    return {
        'bin_base': bin_base(),
        'bin_lettuce': bin_of('bin_lettuce', 'lettuce', ((-0.135, -0.135, 0.02, 0.80, -8, 0), (0.135, -0.130, 0.02, 0.80, -8, 60), (-0.130, 0.130, 0.03, 0.82, 0, 120), (0.140, 0.135, 0.03, 0.80, 0, 200), (0.0, 0.0, 0.11, 0.80, 0, 30))),
        'bin_tomato': bin_of('bin_tomato', 'tomato', ((-0.165, -0.165, 0.03, 0.62, -12, 0), (0.0, -0.170, 0.03, 0.62, -10, 60), (0.165, -0.160, 0.03, 0.62, -12, 120), (-0.165, 0.0, 0.03, 0.62, 0, 200), (0.165, 0.005, 0.03, 0.62, 0, 30), (-0.160, 0.165, 0.03, 0.62, 0, 90), (0.0, 0.165, 0.03, 0.62, 0, 10), (0.160, 0.165, 0.03, 0.62, 0, 40), (-0.075, -0.050, 0.125, 0.62, -8, 10), (0.080, -0.045, 0.125, 0.62, 6, 70), (0.0, 0.075, 0.125, 0.62, 0, 130))),
        'bin_carrot': bin_of('bin_carrot', 'carrot', ((-0.180, -0.02, 0.03, 0.95, 0, 90), (-0.065, -0.02, 0.03, 0.95, 0, 92), (0.060, -0.02, 0.03, 0.95, 0, 88), (0.180, -0.02, 0.03, 0.95, 0, 90), (-0.120, 0.0, 0.115, 0.92, 0, 86), (0.0, -0.01, 0.120, 0.95, 0, 93), (0.120, 0.0, 0.115, 0.92, 0, 95))),
        'bin_bun': bin_of('bin_bun', 'bun', ((-0.130, -0.140, 0.03, 0.74, -10, 0), (0.135, -0.140, 0.03, 0.74, -10, 90), (-0.130, 0.125, 0.03, 0.74, 0, 30), (0.135, 0.125, 0.03, 0.74, 0, 200), (0.0, -0.005, 0.125, 0.76, -4, 60))),
        'plating': plating(), 'open_sign': open_sign(), 'serving_cart': serving_cart(), 'cart_dock': cart_dock(), 'turbo_mop': turbo_mop(), 'booster': booster(),
    }
