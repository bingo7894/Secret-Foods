"""What becomes of the rooster. The sign of its owner is a red comb. These things have a file of their own, poultry.glb."""
import math
from food import PILE, cubes, grill_marks, one, slab
from kit import *
from people import briefcase

GRID = (5, 0.62, 1)
SHADE = dict(reach=0.16, k=0.7)
SKIN, PALE, RED, BEAK = '#ffd79a', '#fff2d2', '#ee3a32', '#ffad27'


def comb(k=1.0):
    """Three lobes on the way from the forehead to the neck, drawn from left to right."""
    out = [tube([(x * 0.55, 0, -0.02), (x * 0.9, 0, h * 0.55), (x * 1.15, 0, h)], [0.030, 0.037, 0.031], RED, 'Wet', 9, 3, tip='#ff6a52').scale(1, 0.80, 1) for x, h in ((-0.058, 0.070), (0, 0.098), (0.058, 0.070))]
    return [p.scale(k) for p in out]


def raw_chick():
    """A whole one, plucked, on its back."""
    B = Blob([((0.010, 0, 0.115), (0.165, 0.128, 0.108)), ((-0.070, 0, 0.140), (0.120, 0.120, 0.105))], 0.06)
    body = B.mesh((0, 0, 0.12), 11, 'Wet')
    body.c[:] = lin(SKIN)
    body.paint((-0.07, 0, 0.26), (0.15, 0.13, 0.09), PALE, 0.7)
    out = [body]
    for s in (-1, 1):
        D = Blob([((0.080, 0.100 * s, 0.135), (0.082, 0.056, 0.062)), ((0.165, 0.082 * s, 0.185), (0.050, 0.034, 0.036))], 0.05)
        leg = D.mesh((0.105, 0.095 * s, 0.150), 8, 'Wet')
        leg.c[:] = lin(SKIN)
        out += [leg.fade(0.16, 0.22, '#ffc27a', 0.6), tube([(0.190, 0.076 * s, 0.200), (0.232, 0.066 * s, 0.228)], [0.018, 0.017], '#fffaf0', 'Tusk', 7, 1), ball((0.240, 0.066 * s, 0.234), (0.022, 0.028, 0.024), '#fffaf0', 'Tusk', 4)]
        out.append(tube([(-0.090, 0.110 * s, 0.140), (-0.030, 0.150 * s, 0.115), (0.030, 0.138 * s, 0.085)], [0.034, 0.032, 0.018], SKIN, 'Wet', 8, 3))
    return one('raw_chick', out, [p.turn(y=-14).move(-0.075, 0, 0.232) for p in comb(1.05)])


def cut_chick():
    return one('cut_chick', cubes(SKIN, PALE, PILE), [p.move(0.01, -0.01, 0.196) for p in comb(1.0)])


def grl_chick():
    """A crisp golden patty."""
    w = lambda a, i: 1 + 0.035 * math.sin(a * 7) + 0.02 * math.sin(a * 3 + 1)
    crumbs = [ball((math.cos(i * 2.4) * 0.030 * math.sqrt(i + 1), math.sin(i * 2.4) * 0.030 * math.sqrt(i + 1), 0.070), (0.016, 0.013, 0.008), '#ffcf6b', 'Food', 2) for i in range(14)]
    return one('grl_chick', slab(0.162, 0.070, '#e39a34', '#b5691f', segs=26, wobble=w), grill_marks(0.150, 0.072, '#7a3c14'), crumbs)


def top_chick():
    """Sits on the lid of the bun and turns it into a face."""
    beak = tube([(0, -0.052, 0.020), (0, -0.112, 0.022), (0, -0.152, -0.006)], [0.040, 0.030, 0.007], BEAK, 'Food', 9, 3)
    eyes = [ball((0.055 * s, -0.082, 0.026), (0.015, 0.013, 0.019), '#241519', 'Eye', 3) for s in (-1, 1)]
    return one('top_chick', beak.paint((0, -0.155, -0.01), (0.05, 0.05, 0.05), '#ea7a22', 0.7), eyes, [p.turn(z=90).move(0, 0.014, 0.004) for p in comb(1.05)])


def case():
    return one('case', [p.scale(1.12) for p in briefcase()])


def build():
    return {f.__name__: f() for f in (raw_chick, cut_chick, grl_chick, top_chick, case)}
