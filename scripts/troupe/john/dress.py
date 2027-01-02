"""John Christ's vestments after his combat images: damask robe and open mantle, hooded cowl, crimson stole, mitre and scepter."""
import math
import sys

import numpy as np

import body as B
import boots
import figure as F
import hair as groom
import look as K
import mane as M
import portrait as V
import rig as R
import weave as X
from kit import Caster, Cloth, Patch, chain, fold, frame, lerp, limb, pi, ramp, sag, spline, tau, torus, unit, vec
from look import SPIRIT
from rig import ELBOW, HEAD, HEM, HS, SHOULDER, WRIST, skirt_at, skirt_weights

NAME = "John"
GOLD, OLDGOLD, PALEGOLD = (.93, .66, .28), (.60, .40, .17), (1.0, .80, .44)
RUBY = (.72, .02, .07)
CY, TILE = .016, .62
DARK = np.array((.50, .46, .42)) if not SPIRIT else np.array((.52, .50, .54))
LINING = (.80, .74, .64) if not SPIRIT else (1, 1, 1)
PARTS = ("skin", "flesh", "eye", "hair", "robe", "cloth", "lining", "ribbon", "velvet", "leather", "metal", "gem")
GAIN = {"flesh": 1.25, "leather": 1.9}
SHADE = {"skin": .46, "flesh": .58, "eye": 0, "hair": .50, "metal": .55, "gem": .1, "velvet": .70, "ribbon": .62}
SHADOW = (.84, .92, 1.0) if not SPIRIT else (.94, 1, 1)  # Shade on white wool is warm.


def materials(face, kit):
    skin, pores = face.art
    M.TONE = (.86, .84, .81) if not SPIRIT else (.90, .89, .88)
    mats = {
        "skin": kit.A.material(f"{NAME} skin", skin, kit.A.halve(pores), rough=.54),
        "flesh": kit.textured("hands", X.flesh(np.clip(V.SKIN * GAIN["flesh"], 0, 1)), 1.6, .55, small=False),
        "eye": kit.A.material(f"{NAME} eyes", rough=.14),
        "hair": kit.hair_material(M.strands(), .58),
        "robe": kit.textured("robe", X.robe(), 1.4, .74, two_sided=True),
        "cloth": kit.textured("cloth", X.cloth(), 1.4, .74, two_sided=True),
        "lining": kit.textured("velvet lining" if SPIRIT else "silk lining", X.velvet() if SPIRIT else X.linen(512, 512, np.array((.80, .70, .52)), 41), 1.0, .6, two_sided=True),
        "ribbon": kit.textured("gold brocade", X.ribbon(), 2.0, .46, .35, two_sided=True, small=False),
        "velvet": kit.textured("velvet", X.velvet(), 1.2, .70, two_sided=True),
        "leather": kit.textured("leather", X.leather(), 1.6, .56, two_sided=True, small=False),
        "metal": kit.A.material(f"{NAME} gold", rough=.27, metal=.92, two_sided=True),
        "gem": kit.glow(kit.A.material(f"{NAME} rubies", rough=.06), (.75, .02, .05), .30),
    }
    if SPIRIT:
        kit.glow(mats["eye"], (1.0, .62, .36), .9)
    return mats


def trim(cloth, P, u, v, width, W, braid=False, **options):
    P.ribbon(cloth["ribbon"], u, v, width, W, **options)
    uv = cloth["ribbon"].uv[-1]
    uv[:, 1] = uv[:, 1] * .47 + (.515 if braid else .010)


def rolls(q, a, t):
    f = .62 * np.sin(q + .9 * np.sin(1.7 * a + .8 * t)) + .38 * np.sin(1.63 * q + 2.1 * np.sin(a - .6 * t) + 1.3)
    f = f * (.72 + .28 * np.sin(2.3 * a + 1.1 * t + .5))
    return np.sign(f) * np.abs(f) ** .85


# ---------------------------------------------------------------- robe and mantle
def panel(cloth, a0, a1, low, out, seed, count, deep, rows=34, cols=190, edges=(), hem=True, lining="lining", dip=0.0):
    """Cloth hung from the belt between two bearings, in deep folds that open towards the hem."""
    tt, s = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing="ij")
    a = a0 + s * (a1 - a0)
    closed = abs(a1 - a0 - tau) < 1e-6
    bottom = low + dip * np.sin(a * 2 + seed)
    z = 1.400 - (1.400 - bottom) * tt
    t = np.clip((1.42 - z) / 1.18, 0, 1)
    ridge = fold(a, seed, count)
    if closed:
        k = ramp(s, .94, 1)
        ridge = ridge * (1 - k) + np.broadcast_to(ridge[:, :1], ridge.shape) * k
    gather = np.minimum(1, t * 6) * (.14 + .86 * t ** .9)
    w = out + deep * ridge * gather + .020 * t ** 1.5 * np.sin(a * 4 + seed + t * 2)
    for e, side in ((0, 1), (1, -1)):
        if not closed:  # Front edges turn out a little, as if he had just moved.
            w = w + .030 * ramp(np.abs(s - e), .05, 0) * t
    P = Patch(skirt_at(z, a, w), np.stack([0 * z, R.skirt_profile(z)[2], z], -1))
    crease = np.clip(.45 - ridge * .5, 0, 1) * np.minimum(1, t * 4)
    turns = round((a1 - a0) / tau * 2, 3)
    uv = np.stack([s * turns * .5 if not closed else s, (1 - tt) * (1.400 - low) / max(1.16, 1.400 - low)], -1)
    P.grid(cloth["robe"], skirt_weights, uv=uv, tint=1 - .40 * crease[..., None] * (1 - DARK))
    P.grid(cloth[lining], skirt_weights, nv=14, nu=max(24, cols // 2), off=-.008, tile=TILE, tint=LINING, inside=True)
    k = np.linspace(0, 1, 46)
    for e, d, width in edges:
        trim(cloth, P, e, k, width, skirt_weights, inward=(d, 0), off=.0045, repeat=.34, n=4)
        P.cord(cloth["metal"], np.full(46, e), k, .0030, skirt_weights, off=.002, tint=GOLD)
    P.cord(cloth["ribbon"], np.linspace(0, 1, cols), 1, .0050, skirt_weights, off=-.003, tint=(.9, .9, .9))
    return P


def robe(cloth):
    P = panel(cloth, 0, tau, HEM, .002, 1.9, 13, .040)
    k = np.linspace(.02, .985, 44)
    for u, d in ((.0, 1), (1.0, -1)):  # A double band down the front.
        trim(cloth, P, u, k, .046, skirt_weights, inward=(d, 0), off=.0070, repeat=.30)
    return panel(cloth, .62, tau - .62, HEM + .085, .046, 1.9, 13, .050, 32, 176, edges=((0, 1, .056), (1, -1, .056)), dip=.022)


def bodice(cloth):
    cast = Caster(*B.torso_field(arms=False).mesh())
    n, m = 97, 26
    a, v = np.linspace(0, tau, n), np.linspace(0, 1, m)[:, None]
    front = np.maximum(np.cos(a), 0)
    top, low = 1.880 - .020 * front ** 4, 1.385
    z = top * (1 - v) + low * v
    r = cast.radial(np.broadcast_to(a, z.shape), np.minimum(z, 1.90), CY)
    r = np.minimum(np.where(np.isfinite(r), r, .15), .240)
    for _ in range(4):
        r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
        r[:, :-1] = (np.roll(r[:, :-1], 1, 1) + 2 * r[:, :-1] + np.roll(r[:, :-1], -1, 1)) / 4
        r[:, -1] = r[:, 0]
    rx, ry, _ = R.skirt_profile(1.40)
    waist = 1 / np.sqrt((np.sin(a) / (rx + .006)) ** 2 + (np.cos(a) / (ry + .006)) ** 2)
    belly = .014 * np.exp(-((z - 1.50) / .10) ** 2) * front
    r = np.maximum(r, lerp(np.minimum(r[int(m * .45)], .220), waist, ramp(z, 1.66, 1.44)) * (z < 1.66)) + belly
    folds = rolls(a * 7 + .8 * np.sin(z * 9), z * 11, a)
    blouse = np.exp(-((z - 1.492) / .032) ** 2)
    tuck = ramp(z, 1.440, 1.475)
    r = r + .016 * (.3 + .7 * tuck) + .0052 * folds * ramp(v, .08, .5) * tuck + .018 * blouse
    P = Patch(np.stack([r * np.sin(a), CY - r * np.cos(a), z], -1), np.stack([0 * z, 0 * z + CY, z], -1))
    dark = np.clip(.5 - .55 * folds, 0, 1)
    P.grid(cloth["cloth"], R.torso_weights, tile=TILE, tint=1 - .34 * dark[..., None] * (1 - DARK))
    # A linen collar stands at his throat.
    neck = np.stack([.0705 * np.sin(a), .020 - .0680 * np.cos(a)], -1)
    rows = [np.concatenate([neck * k, (np.full(n, h) - .030 * front ** 3 * (h > 1.90))[:, None]], 1) for k, h in ((1.32, 1.862), (1.10, 1.895), (1.00, 1.930), (1.02, 1.956), (1.06, 1.960), (1.00, 1.950), (.95, 1.920))]
    cloth["cloth"].grid(rows, lambda p: F.blend(len(p), Chest=ramp(p[:, 2], 1.91, 1.87), Neck=ramp(p[:, 2], 1.87, 1.91)), tint=(.94, .93, .92))
    return P


def belt(cloth):
    W = lambda p: F.blend(len(p), Hips=np.full(len(p), .62), Spine=np.full(len(p), .38))
    a, v = np.linspace(0, tau, 97), np.linspace(0, 1, 9)[:, None]
    z = (1.366 + .088 * (1 - v)) * np.ones_like(a)
    rx, ry, cy = R.skirt_profile(z)
    w = .034 + .008 * np.sin(pi * np.clip(v, .05, .95)) ** .4
    P = Patch(np.stack([(rx + w) * np.sin(a), cy - (ry + w) * np.cos(a), z], -1), np.stack([0 * z, 0 * z + cy, z], -1))
    P.grid(cloth["leather"], W, tile=.34, tint=(.92, .86, .82))
    u = np.linspace(0, 1, 97)
    for q in (.03, .97):
        P.cord(cloth["leather"], u, q, .0050, W, off=.001, tint=(.60, .54, .50))
    for q in (.16, .84):
        P.cord(cloth["leather"], u, q, .0016, W, off=.0006, tint=(1.5, 1.3, 1.1))
    for i in range(24):
        if min(i, 24 - i) > 1:
            cloth["metal"].ball(P.at(i / 24, .5, .002), (.0055, .0055, .0055), W, 8, 4, OLDGOLD)
    lozenge(cloth, P.at(0, .5, .010), frame(vec(0, -1, .05)), .058, W)


def lozenge(cloth, c, fr, R_, W, gem=False):
    """His square set on its point: a stepped pyramid with fluted facets."""
    square = [(1, 0), (.5, .5), (0, 1), (-.5, .5), (-1, 0), (-.5, -.5), (0, -1), (.5, -.5)]
    for k0, k1, h0, h1, tint in ((1, .98, -.006, .004, OLDGOLD), (.98, .80, .004, .005, GOLD), (.76, .72, .005, .010, GOLD), (.70, .05, .010, .024 if not gem else .012, PALEGOLD)):
        for i in range(8):  # Every facet has corners of its own, so that the edges stay crisp.
            (x0, y0), (x1, y1) = square[i], square[(i + 1) % 8]
            q = [c + (x * k * fr[0] + y * k * fr[1]) * R_ + fr[2] * h * R_ / .058 for x, y, k, h in ((x0, y0, k0, h0), (x1, y1, k0, h0), (x1, y1, k1, h1), (x0, y0, k1, h1))]
            cloth["metal"].add(q, [(0, 1, 2, 3)], W, tint=np.array(tint) * (.86 + .14 * (i % 2)))
    for x, y in square[::2]:
        cloth["metal"].ball(c + (x * fr[0] + y * fr[1]) * R_, R_ * .10, W, 8, 5, GOLD)
    if gem:
        facet(cloth["gem"], c + fr[2] * .010 * R_ / .058, fr, R_ * .34, W)


def facet(out, c, fr, r, W, tall=1.0):
    """A cut stone: table, crown and girdle with hard edges."""
    a = np.arange(8) * tau / 8 + tau / 16
    ring = lambda k, h: [c + k * r * (math.cos(q) * fr[0] + tall * math.sin(q) * fr[1]) + fr[2] * h * r for q in a]
    levels = [ring(1, -.1), ring(1, .15), ring(.62, .62), ring(.02, .64)]
    for i in range(3):
        for j in range(8):
            k = (j + 1) % 8
            out.add([levels[i][j], levels[i][k], levels[i + 1][k], levels[i + 1][j]], [(0, 1, 2, 3)], W, tint=np.array(RUBY) * (1.35 if (i + j) % 3 == 0 else .9 if j % 2 else .7))


# ---------------------------------------------------------------- cowl and stole
def shelter(p):
    """His sleeves come out from under the cape when he lifts his arms: no dark patch may be painted there."""
    return .85 * ramp(np.abs(p[:, 0]), .235, .285) * ramp(p[:, 2], 1.40, 1.48)


OVER = []  # Collar and hood at rest: the ribbons of the mitre lie on them, see ribbons.py.


def cowl(cloth):
    """A short cape that climbs the neck, opens into a wide collar lined with gold, and falls behind as a hood."""
    cast = Caster(*B.torso_field(puff=.026, k=.12).mesh())
    n, m = 121, 30
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    a = .10 + u * (tau - .20)  # It meets at the breastbone.
    front, side, back = np.maximum(np.cos(a), 0), np.abs(np.sin(a)), np.maximum(-np.cos(a), 0)
    o = vec(0, .020, 1.640)
    end, top = np.radians(4 - 9 * side ** 1.4 + 16 * front ** 2 - 6 * back + getattr(R, "cowl_lift", lambda _: 0)(side)), np.radians(66 - 15 * front - 2 * back)
    rows, dark = [], []
    k_ = np.linspace(0, 1, 18)[:, None]
    e = end * (1 - k_) + top * k_
    aa = np.broadcast_to(a, e.shape)
    d = np.stack([np.cos(e) * np.sin(aa), -np.cos(e) * np.cos(aa), np.sin(e)], -1)
    r = cast.ray(o, d)
    r = np.where(np.isfinite(r), r, np.nanmean(r))
    for _ in range(4):
        r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
        r[:, 1:-1] = (r[:, :-2] + 2 * r[:, 1:-1] + r[:, 2:]) / 4
    f = rolls(k_ * 11 + 1.5 * np.sin(aa * 2 + .5), aa * 1.5, k_ * 3)
    r = r + .024 + .0060 * f * ramp(k_, 0, .2) + .012 * ramp(k_, .25, 0)
    cape = o + d * r[..., None]
    rim = cape[-1]
    # The collar: out and up from the base of the neck, highest beside his ears, open in front.
    lean = np.stack([np.sin(a), -np.cos(a), 0 * a], -1)
    high = .050 + .060 * side ** .8 + .082 * back - .026 * front ** 3
    wide = .030 + .034 * side + .040 * back + .012 * front
    stand = [rim + lean * (wide * (q ** 1.2))[:, None] + vec(0, 0, 1) * (high * math.sin(q * pi / 2) ** .9)[:, None] for q in np.linspace(.12, 1, 11)]
    P = Patch(np.concatenate([cape, stand]), o)
    dark = np.concatenate([np.clip(.45 - .5 * f, 0, 1), np.zeros((11, n))])

    def W(p):
        w = R.torso_weights(p)
        for name, s in (("Left", 1), ("Right", -1)):
            k = ramp(p[:, 0] * s, .130, .290)[:, None] * .55
            w = w * (1 - k)
            w[:, R.index(f"{name}Arm")] += k[:, 0] * .70
            w[:, R.index(f"{name}Shoulder")] += k[:, 0] * .30
        high_ = ramp(p[:, 2], 1.88, 1.98)[:, None] * .35
        w = w * (1 - high_)
        w[:, R.index("Neck")] += high_[:, 0] * .5
        w[:, R.index("Chest")] += high_[:, 0] * .5
        return w
    OVER.append(P.P)
    P.grid(cloth["cloth"], W, tile=TILE, tint=1 - .36 * dark[..., None] * (1 - DARK))
    inner = Patch(P.P[12:], o)
    inner.grid(cloth["ribbon"], W, off=-.006 * inner.sign * P.sign, uv=np.stack(np.meshgrid(u * 3, np.linspace(.03, .47, len(P.P) - 12)), -1), tint=(.82, .78, .72), inside=True)
    trim(cloth, P, u, 0, .040, W, inward=(0, 1), off=.0055, repeat=.30)
    trim(cloth, P, u, 1, .030, W, inward=(0, -1), off=.0050, repeat=.24)
    for q, rr in ((0, .0045), (1, .0050)):
        P.cord(cloth["metal"], u, q, rr, W, tint=GOLD)
    for e_, d_ in ((0, 1), (1, -1)):
        trim(cloth, P, e_, np.linspace(0, .98, 30), .034, W, inward=(d_, 0), off=.0060, repeat=.30)
    hood(cloth, W, cape)
    lozenge(cloth, P.at(0, .28, .0) * (0, 1, 1) + vec(0, -.018, 0), frame(vec(0, -1, .35)), .034, "Chest", gem=True)
    return P


def hood(cloth, W, cape):
    """The hood lies folded on his back."""
    n, m = 41, 17
    q, v = np.linspace(-1, 1, n), np.linspace(0, 1, m)[:, None]
    wide = .150 - .060 * v ** 1.6
    x = wide * np.sin(q * 1.45) / math.sin(1.45)
    z = 1.905 - .335 * v * (1 - .50 * np.abs(q) ** 2.2)
    back = cape[:, np.abs(cape[0, :, 0]) < .2].reshape(-1, 3)
    back = back[back[:, 1] > .03]
    base = np.array([[max(back[np.argsort((back[:, 0] - a) ** 2 + (back[:, 2] - b) ** 2)[:5], 1].max(), .09) for a, b in zip(ra, rb)] for ra, rb in zip(x, np.broadcast_to(z, x.shape))])
    for _ in range(3):
        base[1:-1] = (base[:-2] + 2 * base[1:-1] + base[2:]) / 4
        base[:, 1:-1] = (base[:, :-2] + 2 * base[:, 1:-1] + base[:, 2:]) / 4
    bulge = .075 * np.sin(pi * np.clip(v * .92 + .08, 0, 1)) ** .8 * np.sqrt(np.maximum(1 - q * q, 0))
    f = rolls(v * 13 + 2.4 * q * q, q * 3, v * 2)
    y = base + .022 + bulge + .008 * f * np.sqrt(np.maximum(1 - q * q, 0))
    P = Patch(np.stack([x, y, z * np.ones_like(x)], -1), vec(0, 0, 1.75))
    OVER.append(P.P)
    P.grid(cloth["cloth"], W, tile=TILE, tint=1 - .38 * np.clip(.5 - .55 * f, 0, 1)[..., None] * (1 - DARK))
    u = np.linspace(0, 1, 60)
    trim(cloth, P, u, 1, .034, W, inward=(0, -1), off=.0045, repeat=.28)
    P.cord(cloth["metal"], u, 1, .0040, W, tint=GOLD)


def stole(cloth, sheet, chest, skirt):
    """Crimson velvet round his neck: it lies on the mantle, runs under the belt and ends in a cross on each side."""
    n, across = 64, 9
    flat = np.concatenate([q.P.reshape(-1, 3) for q in (sheet, chest)])
    shoulder, heart = Patch(sheet.P[:19], vec(0, .02, 1.64)), vec(0, .020, 1.640)  # The cape without its collar.
    cloak = Cloth()
    shoulder.grid(cloak, "Chest")
    cast = Caster(cloak.p[0], cloak.f)
    over = np.array([(.118, .170, 1.800), (.140, .130, 1.860), (.154, .075, 1.900), (.160, .010, 1.905), (.160, -.050, 1.880), (.155, -.110, 1.830), (.150, -.150, 1.760)])
    for side, s in (("L", 1), ("R", -1)):
        t = np.linspace(0, 1, n)
        # Centre line: from the nape over the shoulder, down the chest, over the belt, down the robe.
        z = np.interp(t, (0, .10, .18, .30, .52, .58, 1), (1.895, 1.895, 1.850, 1.740, 1.462, 1.372, getattr(R, "STOLE_LOW", .600)))
        x0 = np.interp(t, (0, .10, .18, .30, .52, .58, 1), (.045, .120, .150, .150, .112, .104, .150))
        half = np.interp(t, (0, .10, .2, .55, .9, 1), (.040, .046, .052, .050, .058, .060))
        rows = []
        for i in range(n):
            row = []
            for q in np.linspace(-1, 1, across):
                x, zz = x0[i] + q * half[i], z[i]
                if t[i] > .55:
                    rx, ry, cy = R.skirt_profile(zz)
                    ang = math.asin(np.clip(x / (rx + .045), -1, 1))
                    lift = lerp(.056, .070 + .018 * float(ramp(t[i], .6, 1)), float(ramp(t[i], .55, .64)))
                    y = cy - (ry + lift) * math.cos(ang)
                else:
                    near = np.hypot(flat[:, 0] - x, flat[:, 2] - zz)
                    ahead = flat[(near < .030) & (flat[:, 1] < .06 if t[i] > .16 else flat[:, 1] > -.2)]
                    y = ahead[:, 1].min() - .015 if len(ahead) else -.10
                    if t[i] > .47:
                        y = min(y, R.skirt_profile(1.41)[2] - (R.skirt_profile(1.41)[1] + .056) * math.cos(x / .25))
                point = .055 * (1 - abs(q)) * float(ramp(t[i], .93, 1))
                row.append((s * x, y, zz - point))
            rows.append(row)
        P0 = np.array(rows)
        for _ in range(6):
            P0[1:-1, :, 1] = (P0[:-2, :, 1] + 2 * P0[1:-1, :, 1] + P0[2:, :, 1]) / 4
            P0[:, 1:-1, 1] = (P0[:, :-2, 1] + 2 * P0[:, 1:-1, 1] + P0[:, 2:, 1]) / 4
        a = int(n * .27)
        guide = spline(over, 24)
        along = unit(np.gradient(guide, axis=0))
        rows = []
        for g, t_ in zip(guide, along):
            d = unit(g - heart)
            x = unit(np.cross(t_, d))
            x *= np.sign(x[0]) or 1
            line = []
            for q in np.linspace(-1, 1, across):
                d = unit(g + x * q * .050 - heart)
                hit = cast.ray(heart, d[None])[0]
                line.append((heart + d * ((hit if np.isfinite(hit) else np.linalg.norm(g - heart)) + .010)) * (s, 1, 1))
            rows.append(line)
        P0 = np.concatenate([rows, P0[a:]])
        for _ in range(10):
            P0[18:34] = (P0[17:33] + 2 * P0[18:34] + P0[19:35]) / 4
        P = Patch(P0, vec(0, .05, 1.3))
        c = [np.array(F.JOINTS[f"Charm{side}{k}"][0]) for k in (1, 2)]

        def W(p):
            low = ramp(p[:, 2], 1.400, 1.330)[:, None]
            w = R.torso_weights(p) * (1 - low)
            belt_ = ramp(p[:, 2], 1.52, 1.42)[:, None] * (1 - low)
            w = w * (1 - belt_)
            w[:, R.index("Hips")] += belt_[:, 0] * (1 - 0) * .62 * (1 - low[:, 0]) + 0
            w[:, R.index("Spine")] += belt_[:, 0] * .38 * (1 - low[:, 0])
            k = ramp(p[:, 2], c[1][2] + .10, c[1][2] - .10)
            top = ramp(p[:, 2], 1.300, 1.390) * low[:, 0]
            w[:, R.index("Hips")] += top
            w[:, R.index(f"Charm{side}1")] += (low[:, 0] - top) * (1 - k)
            w[:, R.index(f"Charm{side}2")] += (low[:, 0] - top) * k
            return w / w.sum(1, keepdims=True)
        P.grid(cloth["velvet"], W, tile=.55)
        P.grid(cloth["lining"] if not SPIRIT else cloth["velvet"], W, nu=5, off=-.006, tile=TILE, tint=(.72, .62, .46), inside=True)
        k = np.linspace(0, 1, 90)
        for e, d in ((0, 1), (1, -1)):
            trim(cloth, P, e, k, .016, W, braid=True, inward=(d, 0), off=.0040, repeat=.22, n=3)
            P.cord(cloth["ribbon"], np.full(90, e), k, .0036, W, tint=(.95, .90, .80))
        trim(cloth, P, np.linspace(0, 1, 15), 1, .018, W, braid=True, inward=(0, -1), off=.0046, repeat=.22, n=3)
        P.cord(cloth["ribbon"], np.linspace(0, 1, 25), 1, .0042, W, tint=(.95, .90, .80))
        cross(cloth, P, .5, .855, .078, W)
        fringe(cloth, P, W)


def fringe(cloth, P, W):
    for u in np.linspace(.02, .98, 21):
        q = P.at(u, 1)
        w = np.repeat(W(q[None]), 3, 0)
        cloth["metal"].tube([q, q - (0, 0, .022), q - (0, .002, .046 + .004 * math.sin(u * 40))], [.0024, .0030, .0016], w, 4, GOLD if round(u * 20) % 2 else OLDGOLD)


def cross(cloth, P, u, v, size, W, up=1):
    """A cross with flared ends, laid on the cloth as thick gold work."""
    w_, h_ = np.linalg.norm(P.at(1, v) - P.at(0, v)), np.linalg.norm(P.at(u, min(v + .02, 1)) - P.at(u, v - .02)) / .04
    for dx, dy, low, high in ((0, 1, -.78, 1.0), (1, 0, -.62, .62)):
        t = np.linspace(low, high, 15)
        flare = .135 + .075 * np.abs(t / (high if dx else np.where(t < 0, -low, high))) ** 3
        rows = []
        for k, lift in ((-1, .003), (-.97, .0080), (-.80, .0100), (-.72, .0078), (0, .0084), (.72, .0078), (.80, .0100), (.97, .0080), (1, .003)):
            x, y = (k * flare * size, t * size) if dy else (t * size, k * flare * size - .30 * size)
            rows.append(P.at(np.clip(u + x / w_, 0, 1), np.clip(v + up * y / h_, 0, 1), lift + (.001 if dy else 0)))
        cloth["metal"].grid(rows, W, tint=(1.0, .76, .40), flip=up < 0 if dy else up > 0)


# ---------------------------------------------------------------- sleeves
def sleeve(cloth, side):
    """A bell sleeve: close at the shoulder, a wide mouth at the wrist whose lower edge hangs deep."""
    s = 1 if side == "Left" else -1
    A_, E, Wr = (q * (s, 1, 1) for q in (SHOULDER, ELBOW, WRIST))
    m, n = 44, 57
    a, k = np.linspace(0, tau, n), np.linspace(0, 1, m)
    path = spline([A_ - unit(E - A_) * .030, lerp(A_, E, .33), lerp(A_, E, .70), lerp(E, Wr, .05), lerp(E, Wr, .45), lerp(E, Wr, .86)], m)
    T = unit(np.gradient(path, axis=0))
    x = np.broadcast_to(vec(0, 1, 0), T.shape)
    x = unit(x - T * (x * T).sum(-1, keepdims=True))
    y = np.cross(T, x)
    y *= np.sign(y[:, 2:3]) * -1
    rows, tint, hang = [], [], []
    for i in range(m):
        bell = float(ramp(k[i], .45, 1.0))
        low = (.5 + .5 * np.cos(a)) ** 1.25
        f = rolls(k[i] * 17 + 1.9 * np.sin(a + .7) + 1.2 * np.sin(2 * a + k[i] * 9), a + (s > 0) * 1.3, k[i] * 7)
        pleat = np.sin(a * 7 + 1.5 * np.sin(a * 2 + s))
        r = .077 - .004 * ramp(k[i], .05, .5) - .017 * ramp(k[i], .40, .22) + .042 * bell + .0070 * f * (1 - .7 * bell) * ramp(k[i], .10, .40) + .008 * bell * pleat
        drop = .250 * bell ** 1.5 * low
        rows.append(path[i] + (r * np.sin(a))[:, None] * x[i] * (1 + .15 * bell) + (r * np.cos(a))[:, None] * y[i] + np.stack([0 * a, .10 * drop, -drop], -1))
        tint.append(1 - .34 * (np.clip(.5 - .55 * f, 0, 1) * (1 - .5 * bell) + .5 * bell * np.clip(-pleat, 0, 1))[:, None] * (1 - DARK))
        hang.append(drop)
    P = Patch(np.array(rows), path[:, None])
    flat = np.array(rows).reshape(-1, 3)
    w = R.arm_weights(flat, side)
    twist = w[:, R.index(f"{side}Twist")].copy()
    w[:, R.index(f"{side}ForeArm")] += twist  # Cloth does not turn with the wrist.
    w[:, R.index(f"{side}Twist")] = 0
    drop = np.array(hang).reshape(-1)
    h, tip = ramp(drop, .004, .050), ramp(drop, .080, .220)
    w = w * (1 - h)[:, None]
    w[:, R.index(f"{side}Sleeve")] += h * (1 - tip)
    w[:, R.index(f"{side}SleeveTip")] += h * tip
    chest = (.45 * ramp(np.repeat(k, n), .10, .0))[:, None]
    w = w * (1 - chest)
    w[:, R.index("Chest")] += chest[:, 0]
    from mathutils.kdtree import KDTree
    tree = KDTree(len(flat))
    for i, q in enumerate(flat):
        tree.insert(q, i)
    tree.balance()
    near = lambda p: w[[tree.find(q)[1] for q in np.asarray(p).reshape(-1, 3)]]
    P.grid(cloth["cloth"], lambda p: w, tile=TILE, tint=np.array(tint))
    P.grid(cloth["lining"], near, nv=16, nu=37, off=-.007, tile=TILE, tint=np.array(LINING) * .95, inside=True)
    u = np.linspace(0, 1, n * 2)
    trim(cloth, P, u, 1, .074, near, inward=(0, -1), off=.0048, repeat=.40, n=5)
    trim(cloth, P, u, .845, .018, near, braid=True, inward=(0, -1), off=.0040, repeat=.22, n=3)
    P.cord(cloth["ribbon"], u, 1, .0048, near, tint=(.95, .90, .80))
    # A closer under-sleeve of linen ends at the wrist.
    under = limb(E, Wr, [(.10, .0530), (.45, .0500), (.80, .0440), (.90, .0430), (.905, .0400)], 32, .96, wave=lambda t, q: .03 * np.sin(t * 30 + q * 2))
    under.grid(cloth["cloth"], lambda p: R.arm_weights(p, side), tile=TILE, tint=(.90, .88, .86))
    trim(cloth, under, np.linspace(0, 1, 41), .99, .020, lambda p: R.arm_weights(p, side), braid=True, inward=(0, -1), off=.0030, repeat=.20, n=3)


# ---------------------------------------------------------------- mitre
def mitre(cloth):
    """Two stiff peaks, front and back, with soft cloth folded between them."""
    tilt = lambda p: R.tilt(p)
    tall = .335 if not SPIRIT else .215
    n, m = 61, 22
    for face in (1, -1):
        q, v = np.linspace(-1, 1, n), np.linspace(0, 1, m)[:, None]
        ang = q * 1.50
        edge = .125 * tall / .335 + tall * .627 * (1 - np.abs(np.sin(ang)) ** 1.22)  # Height of the panel: a pointed arch.
        z = edge * v
        h = z / tall
        rx = .1180 + .0200 * ramp(h, .0, .55)
        ry = .1420 * (1 - .78 * ramp(h, .25, 1.05)) + .010 * np.sin(np.clip(h * 1.5, 0, 1) * pi)
        x = rx * np.sin(ang)
        y = -face * ry * np.cos(ang)
        P = Patch(tilt(np.stack([x, y, z], -1)), tilt(vec(0, 0, .08)))
        P.grid(cloth["cloth" if not SPIRIT else "velvet"], "Hat", tile=TILE * .8)
        P.grid(cloth["lining"], "Hat", nu=31, nv=10, off=-.006, tile=TILE, tint=(.60, .50, .40), inside=True)
        u, k = np.linspace(0, 1, 73), np.linspace(0, 1, 34)
        trim(cloth, P, u, 0, .044, "Hat", inward=(0, 1), off=.0060, repeat=.30)
        trim(cloth, P, u, 1, .028, "Hat", inward=(0, -1), off=.0052, repeat=.24)
        P.cord(cloth["metal"], u, 1, .0044, "Hat", tint=GOLD)
        rim = np.interp(u, np.linspace(0, 1, n), edge)
        for c_ in (.002, .047):
            P.cord(cloth["metal"], u, c_ / rim, .0034, "Hat", off=.006, tint=GOLD)
        size = .104 if not SPIRIT else .062
        q_, z_ = np.meshgrid(np.linspace(-.62, .62, 31), np.linspace(.05, .27, 24) * tall / .335)  # The same surface in level rows.
        h_ = z_ / tall
        level = Patch(tilt(np.stack([(.1180 + .0200 * ramp(h_, .0, .55)) * np.sin(q_ * 1.5), -face * (.1420 * (1 - .78 * ramp(h_, .25, 1.05)) + .010 * np.sin(np.clip(h_ * 1.5, 0, 1) * pi)) * np.cos(q_ * 1.5), z_], -1)), tilt(vec(0, 0, .08)))
        cross(cloth, level, .5, .56, size, "Hat", up=-1)
        lozenge(cloth, level.at(.5, .56 + .30 * size / (np.linalg.norm(level.at(.5, .58) - level.at(.5, .54)) / .04), .013), frame(level.normal(.5, .6)), .015, "Hat", gem=True)
    # The fold between the peaks.
    q = np.linspace(-1, 1, 25)
    rows = []
    for t in np.linspace(0, 1, 9):
        y = lerp(-1, 1, t)
        rows.append([tilt(vec(.100 * k, y * .048 * (1 - .4 * abs(k)), .112 + (tall - .150) * max(0, 1 - abs(k) ** 1.45) * (.35 + .55 * abs(y)) - .004)) for k in q])
    cloth["lining"].grid(rows, "Hat", tint=(.70, .60, .48) if not SPIRIT else (.8, .8, .8))
    a = np.linspace(0, tau, 61)
    cloth["leather"].grid([tilt(np.stack([(.1180 - o) * np.sin(a), -(.1420 - o) * np.cos(a), 0 * a + h], -1)) for h, o in ((.030, .005), (.004, .005), (-.002, .001), (.003, -.0015), (.010, -.001))], "Hat", tint=(.8, .7, .6))
    for side, s in (("L", 1), ("R", -1)):
        j, name = R.RIBBON * (s, 1, 1), f"Ribbon{side}"
        line = spline([j[0] + (0, -.002, .012), *j], 40)
        rows = np.stack([line + vec(1, 0, 0) * k * np.linspace(.017, .027, 40)[:, None] + vec(0, .003, 0) * (1 - k * k) for k in (-1, -.5, 0, .5, 1)], 1)

        def W(p, j=j, name=name):
            at = np.interp(-p[:, 2], -j[:, 2], np.arange(len(j)))  # Which bone, counted from the hat.
            return F.blend(len(p), **{f"{name}{i + 1}": (ramp(at, i - .28, i + .28) if i else 1) * (ramp(at, i + 1.28, i + .72) if i < len(j) - 2 else 1) for i in range(len(j) - 1)})
        P = Patch(rows, vec(0, 0, 1.9))
        P.grid(cloth["cloth" if not SPIRIT else "velvet"], W, tile=TILE)
        P.grid(cloth["lining"], W, off=-.003, tile=TILE, tint=(.6, .5, .4), inside=True)
        trim(cloth, P, np.linspace(0, 1, 7), 1, .030, W, inward=(0, -1), off=.003, repeat=.10)
        for e in (0, 1):
            P.cord(cloth["ribbon"], np.full(40, e), np.linspace(0, 1, 40), .0024, W, tint=(.95, .9, .8))
        for x in np.linspace(.05, .95, 9):
            c = P.at(x, 1)
            cloth["metal"].tube([c, c - (0, 0, .030)], [.0022, .0016], f"{name}5", 4, GOLD)


# ---------------------------------------------------------------- hair and beard
def hair(cloth):
    """Short white hair brushed back from the temples, and a full, combed beard."""
    face_p, face_f = cloth["skin"].p[0], [f for f in cloth["skin"].f[:60000]]
    count = len(face_p)
    cast = Caster(face_p, [f for f in face_f if max(f) < count])
    mop, rng = groom.Hair(F.BONES), np.random.default_rng(11)
    C = HEAD + HS * vec(0, .020, -.040)

    def lay(points, lift, width, tone, W, across=3, curl=.0015, sag=.10, rows=10):
        """A lock along points, laid `lift` above his skin where it would sink in."""
        P = spline(points, rows)
        for i in range(len(P)):
            d = unit(P[i] - C)
            hit = cast.ray(C, d[None], .6)[0]
            if np.isfinite(hit):
                least = hit + lift[0] + (lift[1] - lift[0]) * i / (rows - 1)
                if np.linalg.norm(P[i] - C) < least:
                    P[i] = C + d * least
        for _ in range(2):
            P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        T = unit(np.gradient(P, axis=0))
        O = unit(P - C)
        O = unit(O - T * (O * T).sum(-1, keepdims=True))
        side = np.cross(T, O)
        t = np.linspace(0, 1, rows)
        phase = rng.uniform(0, 6)
        P = P + side * (curl * np.sin(phase + t * 7) * t)[:, None]
        w = width * np.minimum(1, .60 + t * 3) * (1 - .35 * ramp(t, .5, 1))
        shade = tone * (.80 + .20 * ramp(t, 0, .35))
        mop.lock(P, O, w, W(P), np.clip(np.stack([shade, shade * .995, shade * .98], -1), 0, 1), int(rng.integers(4)), across, sag, twist=.10 * np.sin(phase + t * 4))

    on_head = lambda P: F.blend(len(P), Head=np.ones(len(P)))

    def on_beard(P):
        q = (P - HEAD) / HS
        jaw = ramp(q[:, 2], V.MOUTH + .012, V.MOUTH - .020) * ramp(q[:, 1], .0, -.060)
        return F.blend(len(P), Jaw=jaw, Head=1 - jaw)
    at = lambda *q: HEAD + HS * vec(*q)
    # Hair: from under the mitre back and down to the nape.
    for layer in range(4):
        for i in range(26):
            for s in (-1, 1):
                q = (i + rng.uniform(0, 1)) / 26
                a = .98 + 2.10 * q
                z0 = .078 - .012 * layer
                z1 = lerp(-.030, -.105, ramp(a, 1.35, 2.3)) - .012 * rng.random() + .010 * layer
                b = a + .30 * (1 - q) + .10
                if a < 1.55:
                    z1 = lerp(.005, -.035, q * 3) - .010 * rng.random()
                    b = a + .48
                rr = .104 + .004 * layer
                p0 = at(s * .100 * math.sin(a), .020 - .135 * math.cos(a), z0)
                p1 = at(s * (rr + .006) * math.sin(lerp(a, b, .5)), .022 - (rr + .030) * math.cos(lerp(a, b, .5)), lerp(z0, z1, .55))
                p2 = at(s * (rr - .004) * math.sin(b), .024 - (rr + .022) * math.cos(b), z1)
                lay([p0, lerp(p0, p1, .6), p1, p2], (.002 + .0022 * layer, .004 + .0025 * layer), rng.uniform(.018, .030), rng.uniform(.74, 1.0), on_head, curl=.003)
    # Beard: rows from the ear to the chin, each combed down and forward over the one below.
    for layer in range(8):
        up = layer / 7
        for i in range(30):
            for s in (-1, 1):
                q = np.clip((i + rng.uniform(0, 1)) / 30, 0, 1)  # 0 at the chin, 1 at the sideburn.
                b = q * 1.56
                high = lerp(-.1060, -.0560, ramp(q, .22, .72)) + .034 * ramp(q, .82, 1)
                root = vec(s * .077 * math.sin(b) ** .9, -.012 - .092 * math.cos(b) ** 1.1, lerp(lerp(-.1620, -.1180, q), high, up))
                down = lerp(.078, .050, q ** .8) * rng.uniform(.85, 1.15) * lerp(1.0, .90, up)
                fore = lerp(.020, .010, q)
                tip = root + vec(-s * (.016 * q + .004) + rng.normal(0, .003), -fore * lerp(1, .5, up), -down)
                mid = lerp(root, tip, .5) + vec(s * .005, -.007, 0)
                lay([at(*root), at(*lerp(root, mid, .6)), at(*mid), at(*tip)], (.0004, .0035 + .0050 * up), rng.uniform(.011, .019), rng.uniform(.88, 1.0), on_beard, curl=.0022, rows=9)
    for i in range(16):  # The tuft under the lip.
        q = rng.uniform(-1, 1)
        root = vec(.019 * q, -.118 + .004 * q * q, -.1020 - .004 * rng.random())
        tip = root + vec(.004 * q, -.010, -.040)
        lay([at(*root), at(*lerp(root, tip, .33)), at(*lerp(root, tip, .66)), at(*tip)], (.0006, .0060), rng.uniform(.008, .012), rng.uniform(.86, .98), on_beard, curl=.001, rows=8)
    # Moustache: from under the nose out and down over the corners of the mouth.
    for layer in range(4):
        for i in range(20):
            for s in (-1, 1):
                q = (i + rng.uniform(0, 1)) / 20
                root = vec(s * (.001 + .029 * q), -.1245 + .016 * q ** 2, -.0605 - .0045 * q - .0040 * layer)
                tip = root + vec(s * (.026 + .012 * (1 - q)), .014 + .010 * q, -.028 - .016 * q - .004 * rng.random())
                mid = lerp(root, tip, .45) + vec(s * .004, -.004, .0015)
                lay([at(*root), at(*lerp(root, mid, .6)), at(*mid), at(*tip)], (.0006, .0030 + .0010 * layer), rng.uniform(.0070, .0110), rng.uniform(.88, 1.0), on_head, curl=.0010, rows=8)
    for i in range(44):  # Brows that have gone bushy.
        for s in (-1, 1):
            q = (i + rng.random()) / 44
            z = V.brow_line(q)
            root = vec(s * (.0125 + .054 * q), -.1185 + .020 * q ** 1.6, z - .0035 + .0050 * rng.random())
            tip = root + vec(s * (.0125 - .002 * q), .0005 + .005 * q, lerp(.0060, -.0040, q ** .7))
            lay([at(*root), at(*lerp(root, tip, .33)), at(*lerp(root, tip, .66)), at(*tip)], (.0003, .0013), rng.uniform(.0030, .0048), rng.uniform(.42, .60), lambda P, s=s: F.blend(len(P), **{"LeftBrow" if s > 0 else "RightBrow": np.ones(len(P))}), 2, .0003, rows=6)
    for p, _, uv, tint, w, f in mop.made:
        cloth["hair"].add(p, f - f.min(), w, np.stack([uv[:, 0] * groom.VARIANTS / groom.LOCKS, 1 - uv[:, 1]], -1), tint)


# ---------------------------------------------------------------- scepter and jewels
def scepter(cloth):
    """A gilded rod: knops and spirals, a ruby collar, and a cross inside a wheel of thorns."""
    o, up = R.GRIP, R.SHAFT
    front = unit(R.place((0, 0, -.1), -1)[0] - R.place((0, 0, 0), -1)[0])  # Where his fingers point: the wheel shows its face to whom he threatens.
    front = unit(front - up * (front @ up))
    x = np.cross(up, front) * math.cos(.35) + front * math.sin(.35)
    y = np.cross(up, x)
    metal, W = cloth["metal"], "Scepter"
    at = lambda h, a=0, b=0: o + up * h + x * a + y * b
    # The wheel stands across his palm, so that it shows its face when he raises it.
    turn = lambda prof, tint, n=20: metal.grid([[at(h, r * math.cos(q), r * math.sin(q)) for q in np.arange(n) * tau / n] for h, r in prof], W, tint=tint, closed=True, cap=True)
    turn([(-.505, .0060), (-.500, .0110), (-.490, .0135), (-.478, .0120), (-.470, .0085)], GOLD)
    turn([(-.470, .0085), (-.462, .0190), (-.445, .0260), (-.420, .0270), (-.398, .0200), (-.390, .0135)], OLDGOLD)
    turn([(-.390, .0135), (-.380, .0165), (-.372, .0135), (-.120, .0128), (-.112, .0175), (-.104, .0175), (-.096, .0135)], GOLD)
    turn([(-.096, .0140), (.096, .0140)], (.52, .34, .16))
    turn([(.096, .0135), (.104, .0180), (.112, .0180), (.120, .0135), (.330, .0140), (.338, .0210), (.350, .0230), (.362, .0200), (.370, .0150)], GOLD)
    turn([(.370, .0150), (.385, .0240), (.410, .0300), (.430, .0240), (.442, .0160), (.455, .0140)], OLDGOLD)
    for lo, hi, turns in ((-.370, -.122, 5), (.122, .328, 4)):  # A spiral of beads up the shaft.
        t = np.linspace(0, 1, 70)
        for q0 in (0, pi):
            metal.tube([at(lerp(lo, hi, k), .0142 * math.cos(q0 + k * turns * tau), .0142 * math.sin(q0 + k * turns * tau)) for k in t], .0034, W, 5, PALEGOLD)
    for k in np.linspace(-.085, .085, 9):
        metal.grid([[at(k + d, r * math.cos(q), r * math.sin(q)) for q in np.arange(16) * tau / 16] for d, r in ((-.008, .0140), (0, .0158), (.008, .0140))], W, tint=(.40, .25, .12), closed=True)
    for q in range(4):  # Rubies in the collar and the pommel.
        d = math.cos(q * pi / 2) * x + math.sin(q * pi / 2) * y
        facet(cloth["gem"], at(.410) + d * .0275, np.array([np.cross(up, d), up, d]), .0105, W, 1.3)
        facet(cloth["gem"], at(-.430) + d * .0245, np.array([np.cross(up, d), up, d]), .0085, W, 1.3)
        for s in (-1, 1):  # Leaves that curl away from the collar.
            leaf = [at(.445) + d * .012, at(.462) + d * .034, at(.486) + d * .040, at(.500) + d * .028]
            metal.tube([p + np.cross(up, d) * s * .006 for p in leaf], [.0060, .0075, .0050, .0015], W, 6, GOLD, .5)
    c, R0 = at(.580), .1020
    face = np.array([x, up, np.cross(x, up)])
    torus(metal, c, face, R0, .0105, W, 56, 8, GOLD)
    for k in (-1, 1):
        torus(metal, c + face[2] * .0085 * k, face, R0 + .0045, .0030, W, 56, 5, PALEGOLD)
        torus(metal, c + face[2] * .0085 * k, face, R0 - .0060, .0026, W, 56, 5, OLDGOLD)
    for i in range(28):
        q = (i + .5) * tau / 28
        d = math.cos(q) * x + math.sin(q) * up
        if d @ up < -.90:
            continue
        L = .030 if i % 2 else .020
        metal.tube([c + d * (R0 + .006), c + d * (R0 + .012), c + d * (R0 + .010 + L)], [.0058, .0050, .0006], W, 6, GOLD)
    for i in range(4):
        q = i * pi / 2
        d, e = math.cos(q) * x + math.sin(q) * up, -math.sin(q) * x + math.cos(q) * up
        flare = [(.016, .010), (.040, .0095), (.062, .014), (.078, .027), (.084, .030)]
        for k in (-1, 1):
            rows = [[c + d * r + e * w * j + face[2] * k * h for j, h in ((-1, .0015), (-.45, .0060), (0, .0090), (.45, .0060), (1, .0015))] for r, w in flare]
            metal.grid(rows, W, tint=GOLD, flip=k < 0)
        for s in (-1, 1):
            metal.tube([c + d * .084 + e * s * .029, c + d * .094 + e * s * .018, c + d * .100], [.0045, .0040, .0030], W, 5, PALEGOLD)
        if i != 3:  # Long points at the top and both sides.
            long = .105 if i == 1 else .070
            metal.tube([c + d * (R0 - .004), c + d * (R0 + .016), c + d * (R0 + .030), c + d * (R0 + long)], [.0090, .0150, .0120, .0008], W, 4, GOLD)
    metal.ball(c, (.019, .019, .019), W, 14, 8, OLDGOLD)
    for k in (-1, 1):
        facet(cloth["gem"], c + face[2] * k * .0125, face * np.array([[k], [1], [k]]), .0175, W)
        torus(metal, c + face[2] * k * .0130, face, .0190, .0034, W, 24, 5, PALEGOLD)


def jewels(cloth, chest):
    """A pectoral cross on its chain, and the heavy ring of his office."""
    metal = cloth["metal"]
    flat = chest.P.reshape(-1, 3)
    line = sag(vec(.060, -.100, 1.850), vec(-.060, -.100, 1.850), .175, 40)
    for i in range(len(line)):
        near = flat[np.hypot(flat[:, 0] - line[i, 0], flat[:, 2] - line[i, 2]) < .024]
        line[i, 1] = near[:, 1].min() - .007 if len(near) else line[i, 1]
    chain(metal, line, R.torso_weights, .0090, .0021, GOLD)
    c = line[20] + vec(0, -.010, -.060)
    fr = frame(vec(0, -1, .12))
    for d, L0, L1, e in ((fr[1], -.044, .030, fr[0]), (fr[0], -.026, .026, fr[1])):
        rows = [[c + (0, 0, .004 if d is fr[0] else 0) + d * r + e * w * j + fr[2] * h for j, h in ((-1, -.003), (-1, .002), (-.5, .0055), (0, .0065), (.5, .0055), (1, .002), (1, -.003))] for r, w in zip(np.linspace(L0, L1, 7), (.0100, .0070, .0055, .0055, .0055, .0070, .0100))]
        metal.grid(rows, "Chest", tint=GOLD)
    facet(cloth["gem"], c + (0, 0, .004) + fr[2] * .0060, fr, .0075, "Chest")
    q = R.finger(R.FINGERS[2], R.CURL[2])
    a, axis = lerp(q[0], q[1], .55), unit(q[1] - q[0])
    for side, s in (("Left", 1),):
        o = R.place(a, s)[0]
        t = unit(R.place(a + axis * .01, s)[0] - o)
        up = unit(R.place(a + vec(.01, 0, 0), s)[0] - o)
        up = unit(up - t * (up @ t))
        fr = np.array([np.cross(t, up), t, up])
        torus(metal, o, np.array([fr[0], up, t]), .0118, .0026, f"{side}Ring1", 24, 6, GOLD)
        torus(metal, o + up * .0130, fr, .0088, .0022, f"{side}Ring1", 20, 5, PALEGOLD)
        facet(cloth["gem"], o + up * .0128, fr, .0080, f"{side}Ring1")


def build(cloth):
    face = V.Face()
    face.build(cloth)
    hair(cloth)
    B.hands(cloth)
    boots.build(cloth, [(.118, .018, .0140), (.190, .012, .0120), (.200, .300), (.300, .400), (.405, -.010, .0130), (.492, .006, .0170)])
    limb_ = [vec(s, 1, 1) for s in (1, -1)]
    for side, s in zip(("Left", "Right"), limb_):  # Plain breeches, seen only in a lunge.
        P = np.array([R.HIP + (0, 0, .06), lerp(R.HIP, R.KNEE, .3), lerp(R.HIP, R.KNEE, .7), R.KNEE + (0, 0, .03), R.KNEE - (0, 0, .05), R.KNEE - (0, 0, .15)])
        cloth["leather"].tube(P * s, [.078, .080, .066, .062, .058, .050], B.leg_weights(P, side), 16, (.42, .40, .40))
    robe(cloth)
    chest = bodice(cloth)
    belt(cloth)
    sheet = cowl(cloth)
    stole(cloth, sheet, chest, None)
    for side in ("Left", "Right"):
        sleeve(cloth, side)
    mitre(cloth)
    jewels(cloth, chest)
    if not SPIRIT:
        scepter(cloth)
    return face
