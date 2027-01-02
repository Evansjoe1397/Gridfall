"""Obi Wan's clothes after his combat images: pointed hood, crossed tunic, split robe, steel on the shoulders, wrapped leather, and the saber."""
import math

import numpy as np
from mathutils.kdtree import KDTree

import body as B
import boots
import figure as F
import hair as groom
import look as K
import mane as M
import portrait as V
import rig as R
import weave as X
from kit import Caster, Cloth, Patch, fold, frame, lerp, limb, pi, ramp, spline, tau, torus, unit, vec
from rig import ELBOW, HEAD, HIP, HS, KNEE, SHOULDER, WRIST, skirt_at, skirt_weights

NAME = "Obi Wan"
CY, TILE = .016, .30
# One wool, tinted for each garment.
ROBE, DEEP, TUNIC, SASH, PALE, VEST, TROUSER = (.490, .452, .436), (.290, .264, .256), (.72, .71, .70), (.86, .845, .83), (.97, .955, .94), (.440, .320, .245), (.345, .320, .325)
STEEL, DARK, BRIGHT = (.86, .87, .90), (.30, .31, .34), (1.15, 1.17, 1.20)
PARTS = ("skin", "flesh", "eye", "hair", "wool", "leather", "metal")
GAIN = {"wool": 1.55, "leather": 1.6, "metal": 1.2}
SHADE = {"skin": .80, "flesh": .58, "eye": 0, "hair": .50, "metal": .60, "wool": .78, "leather": .70}


def materials(face, kit):
    skin, pores = face.art
    M.TONE = (.60, .58, .56)
    lift = lambda art, k: (np.clip(art[0] * k, 0, 1), art[1])
    return {
        "skin": kit.A.material(f"{NAME} skin", skin, kit.A.halve(pores), rough=.56),
        "flesh": kit.textured("hands", X.flesh(V.SKIN), 1.6, .56, small=False),
        "eye": kit.A.material(f"{NAME} eyes", rough=.14),
        "hair": kit.hair_material(M.strands(), .60),
        "wool": kit.textured("wool", lift(X.wool(), GAIN["wool"]), 2.2, .88, two_sided=True),
        "leather": kit.textured("leather", lift(X.leather(), GAIN["leather"]), 1.8, .58, two_sided=True, small=False),
        "metal": kit.textured("steel", lift(X.steel(), GAIN["metal"]), 1.2, .36, .85, two_sided=True, small=False),
    }


def rolls(q, a, t):
    f = .62 * np.sin(q + .9 * np.sin(1.7 * a + .8 * t)) + .38 * np.sin(1.63 * q + 2.1 * np.sin(a - .6 * t) + 1.3)
    f = f * (.72 + .28 * np.sin(2.3 * a + 1.1 * t + .5))
    return np.sign(f) * np.abs(f) ** .85


def tinted(colour, dark, depth=.45):
    return np.array(colour) * (1 - depth * np.clip(dark, 0, 1))[..., None]


def band(cloth, part, P, u, v, width, W, tint, lift=.0035, inward=(0, 1), n=5, tile=TILE, thick=.0016):
    """A strip of cloth or leather with a rolled edge on both sides, so that it casts a line of its own."""
    u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float))
    first = len(cloth[part].uv)
    P.ribbon(cloth[part], u, v, width, W, lift, n, tile, inward, tint)
    uv = cloth[part].uv[first]
    uv[:, 1] = uv[:, 1] * width / tile
    e, base = 1e-3, P.at(u, v)
    rate = np.maximum(np.max([np.linalg.norm(P.at(u + s * inward[0] * e, v + s * inward[1] * e) - base, axis=-1) / e for s in (1, -1)], 0), 1e-3)
    for k in (0, 1):
        P.cord(cloth[part], u + inward[0] * width * k / rate, v + inward[1] * width * k / rate, thick * 1.5, W, off=lift * .8, tint=np.array(tint) * .80)


# ---------------------------------------------------------------- trousers
def trousers(cloth):
    def build(out, side):
        path = spline([HIP + (.006, .004, .100), lerp(HIP, KNEE, .30) + (.004, 0, 0), lerp(HIP, KNEE, .70) + (.002, -.004, 0), KNEE + (0, -.008, -.010), KNEE + (.002, .006, -.120), KNEE + (.002, .010, -.165)], 40)
        k = np.linspace(0, 1, 40)
        r = np.interp(k, (0, .2, .45, .62, .78, .88, .95, 1), (.098, .108, .104, .101, .106, .104, .086, .068))
        a = np.linspace(0, tau, 41)
        rows, tint = [], []
        for i in range(40):
            f = rolls(k[i] * 15 + 1.8 * np.sin(a + 1) + np.sin(2 * a + k[i] * 9), a, k[i] * 7)
            pleat = np.sin(a * 9 + 2 * np.sin(a)) * ramp(k[i], .78, .95)
            rr = r[i] + .0065 * f * ramp(k[i], .05, .3) * (1 - .5 * ramp(k[i], .9, 1)) + .0045 * pleat
            rows.append(path[i] + np.stack([rr * np.sin(a), -rr * np.cos(a) * 1.04, 0 * a], -1))
            tint.append(tinted(TROUSER, .5 - .55 * f + .4 * np.clip(-pleat, 0, 1)))
        rows = np.array(rows)
        flat = rows.reshape(-1, 3)
        w = B.leg_weights(flat, side)
        up = ramp(flat[:, 2], 1.150, 1.270)[:, None]
        w = w * (1 - up) + F.blend(len(flat), Hips=np.ones(len(flat))) * up
        out.grid(rows, w, np.stack(np.meshgrid(a / tau * 2.2, k * 2.6), -1), np.array(tint), flip=True)
    B.sides(cloth, "wool", build)
    cloth["wool"].ball((0, .014, 1.130), (.165, .118, .110), "Hips", 20, 10, TROUSER)


# ---------------------------------------------------------------- torso
def bodice(cloth):
    """The crossed tunic. The seam is at the back, under the robe."""
    cast = Caster(*B.torso_field(arms=False).mesh())
    n, m = 129, 30
    a, v = np.linspace(-pi, pi, n), np.linspace(0, 1, m)[:, None]
    neck = lambda a: 1.905 - .195 * np.maximum(0, 1 - np.abs(a) / .60) - .010 * np.maximum(np.cos(a), 0)
    top, low = neck(a), 1.385
    z = top * (1 - v) + low * v
    r = cast.radial(np.broadcast_to(a, z.shape), np.minimum(z, 1.90), CY)
    r = np.minimum(np.where(np.isfinite(r), r, .15), .225)
    for _ in range(4):
        r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
        r[:, 1:-1] = (r[:, :-2] + 2 * r[:, 1:-1] + r[:, 2:]) / 4
    rx, ry, _ = R.skirt_profile(1.40)
    waist = 1 / np.sqrt((np.sin(a) / rx) ** 2 + (np.cos(a) / ry) ** 2)
    r = np.where(z < 1.64, lerp(r, np.maximum(waist, np.minimum(r, waist + .01)), ramp(z, 1.60, 1.44)), r)
    f = rolls(a * 6 + z * 26, z * 9, a)
    r = r + .010 + .0036 * f * ramp(v, .05, .3)
    P = Patch(np.stack([r * np.sin(a), CY - r * np.cos(a), z], -1), np.stack([0 * z, 0 * z + CY, z], -1))
    P.grid(cloth["wool"], R.torso_weights, tile=TILE, tint=tinted(TUNIC, .5 - .5 * f, .32))

    def lapel(s, drop, width, tint, lift, far=-.95):
        t = np.linspace(0, 1, 60)
        bear = np.interp(t, (0, .40, 1), (.80, .0, far))
        high = np.interp(t, (0, .40, 1), (1.905, 1.715, 1.430)) - drop
        high = np.minimum(high, neck(bear) - drop * .9 * (bear > 0) - .001)
        u = (s * bear + pi) / tau
        v_ = np.clip((neck(bear) - high) / (neck(bear) - low), 0, .98)
        band(cloth, "wool", P, u, v_, width, R.torso_weights, tint, lift, (0, 1), 6)
    # From the skin outwards: a brown collar, then three folds of pale linen, left over right.
    lapel(-1, -.004, .030, VEST, .0030)
    lapel(1, -.004, .030, VEST, .0050)
    for i, (w, tint) in enumerate(((.044, PALE), (.046, SASH), (.050, TUNIC))):
        lapel(-1, .024 + .036 * i, w, tint, .0062 - .0006 * i)
    for i, (w, tint) in enumerate(((.046, PALE), (.048, SASH), (.052, TUNIC))):
        lapel(1, .024 + .036 * i, w, tint, .0112 - .0009 * i)
    return P


def robe(cloth):
    """The open robe: shoulders and back in grey wool, a broad brown border down both edges in front."""
    cast = Caster(*B.torso_field(puff=.014, k=.06).mesh())
    n, m = 121, 30
    a, v = np.linspace(.50, tau - .50, n), np.linspace(0, 1, m)[:, None]
    front, side = np.maximum(np.cos(a), 0), np.abs(np.sin(a))
    top, low = 1.905 - .010 * front, 1.375
    z = top * (1 - v) + low * v
    r = cast.radial(np.broadcast_to(a, z.shape), np.minimum(z, 1.90), CY)
    r = np.minimum(np.where(np.isfinite(r), r, .15), .262)
    for _ in range(4):
        r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
        r[:, 1:-1] = (r[:, :-2] + 2 * r[:, 1:-1] + r[:, 2:]) / 4
    rx, ry, _ = R.skirt_profile(1.39)
    waist = 1 / np.sqrt((np.sin(a) / (rx + .018)) ** 2 + (np.cos(a) / (ry + .018)) ** 2)
    r = np.where(z < 1.66, lerp(r, waist, ramp(z, 1.62, 1.44)), r)
    f = rolls(a * 5 + z * 17, z * 12, a)
    r = r + .032 + .0085 * f * ramp(v, .05, .4) + .010 * front * ramp(v, 1, .5)
    P = Patch(np.stack([r * np.sin(a), CY - r * np.cos(a), z], -1), np.stack([0 * z, 0 * z + CY, z], -1))
    P.grid(cloth["wool"], R.torso_weights, tile=TILE, tint=tinted(ROBE, .5 - .55 * f))
    P.grid(cloth["wool"], R.torso_weights, nv=12, nu=40, off=-.008, tile=TILE, tint=DEEP, inside=True)
    k = np.linspace(0, 1, 40)
    for e, d in ((0, 1), (1, -1)):
        band(cloth, "leather", P, e, k, .078, R.torso_weights, (.78, .66, .58), .0075, (d, 0), 6, .34, .0026)
        P.cord(cloth["leather"], e + d * .008, k, .0012, R.torso_weights, off=.0098, tint=(1.5, 1.35, 1.2))
    return P


def belt(cloth):
    W = lambda p: F.blend(len(p), Hips=np.full(len(p), .62), Spine=np.full(len(p), .38))
    a, v = np.linspace(0, tau, 97), np.linspace(0, 1, 9)[:, None]
    z = (1.352 + .104 * (1 - v)) * np.ones_like(a)
    rx, ry, cy = R.skirt_profile(z)
    w = .042 + .007 * np.sin(pi * np.clip(v, .05, .95)) ** .4
    P = Patch(np.stack([(rx + w) * np.sin(a), cy - (ry + w) * np.cos(a), z], -1), np.stack([0 * z, 0 * z + cy, z], -1))
    P.grid(cloth["leather"], W, tile=.30, tint=(.95, .90, .88))
    u = np.linspace(0, 1, 97)
    for q in (.02, .98):
        P.cord(cloth["leather"], u, q, .0046, W, off=.001, tint=(.62, .56, .54))
    # A second strap is wound round it, high on one side and low on the other.
    band(cloth, "leather", P, u, .36 + .16 * np.sin(u * tau + .6), .036, W, (1.12, 1.05, 1.0), .0070, (0, 1), 6, .30, .0026)
    c = P.at(.020, .52, .0140)
    fr = frame(P.normal(.020, .52))
    hexagon(cloth["metal"], c, fr, .050, W)
    for q in (.16, .80):  # Two small pouches.
        o, out = P.at(q, .62, .0), P.normal(q, .62)
        x, y = unit(np.cross((0, 0, 1), out)), vec(0, 0, 1)
        rows = [[o + x * .036 * i * s + y * (.046 * j) * s + out * h for i, j in ((-1, -1), (-.5, -1.08), (.5, -1.08), (1, -1), (1.04, 0), (1, .9), (.5, .96), (-.5, .96), (-1, .9), (-1.04, 0))] for h, s in ((0, 1), (.018, 1.03), (.030, .96), (.034, .80), (.034, .02))]
        cloth["leather"].grid(rows, W, tint=(.82, .76, .72), closed=True)
        flap = [[o + x * .038 * i + y * (.048 - .040 * t) + out * (.0365 + .003 * math.sin(pi * t)) for i in (-1, -.5, 0, .5, 1)] for t in (0, .25, .5, .75, 1)]
        cloth["leather"].grid(flap, W, tint=(1.0, .92, .88))
        cloth["metal"].ball(o + y * .012 + out * .040, (.006, .006, .006), W, 8, 4, STEEL)
    return P


def hexagon(out, c, fr, R_, W):
    a = np.arange(6) * tau / 6
    for k0, k1, h0, h1, tint in ((1, .97, -.006, .006, DARK), (.97, .84, .006, .010, STEEL), (.84, .80, .010, .007, DARK), (.80, .52, .007, .012, STEEL), (.52, .02, .012, .0135, BRIGHT)):
        for i in range(6):
            j = (i + 1) % 6
            q = [c + k * R_ * (math.cos(a[n]) * fr[0] + .92 * math.sin(a[n]) * fr[1]) + fr[2] * h for n, k, h in ((i, k0, h0), (j, k0, h0), (j, k1, h1), (i, k1, h1))]
            out.add(q, [(0, 1, 2, 3)], W, tint=np.array(tint) * (1, .90, .80, .76, .84, .95)[i])


# ---------------------------------------------------------------- tails and sash
def tail(cloth, a0, a1, low, out, tint, seed, points, deep=.020, lining=DEEP, cols=34, rows=26, hem=True):
    """One panel of a split robe. `points` shapes its lower edge: (across, how far it hangs past `low`)."""
    tt, s = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing="ij")
    drop = np.interp(s[0], *zip(*points))
    for _ in range(3):
        drop[1:-1] = (drop[:-2] + 2 * drop[1:-1] + drop[2:]) / 4
    z = 1.395 - (1.395 - low + drop) * tt
    t = np.clip((1.42 - z) / .90, 0, 1)
    spread = (1 + .10 * t)
    mid = (a0 + a1) / 2
    a = mid + (a0 + s * (a1 - a0) - mid) * spread
    ridge = fold(a, seed, 9)
    w = out + deep * ridge * (.15 + .85 * t) + .012 * t ** 1.5 * np.sin(a * 4 + seed)
    w = w + .020 * t ** 2 * (ramp(s, .10, 0) + ramp(s, .90, 1))  # Corners curl out.
    P = Patch(skirt_at(z, a, w), np.stack([0 * z, R.skirt_profile(z)[2], z], -1))
    crease = np.clip(.45 - ridge * .5, 0, 1) * np.minimum(1, t * 4)
    P.grid(cloth["wool"], skirt_weights, tile=TILE, tint=tinted(tint, crease, .48))
    P.grid(cloth["wool"], skirt_weights, nv=14, nu=18, off=-.006, tile=TILE, tint=lining, inside=True)
    if hem:
        pale = np.array(tint) * 1.28
        k = np.linspace(0, 1, 30)
        band(cloth, "wool", P, np.linspace(0, 1, cols), 1, .020, skirt_weights, pale, .0026, (0, -1), 3)
        for e, d in ((0, 1), (1, -1)):
            band(cloth, "wool", P, e, k, .020, skirt_weights, pale, .0030, (d, 0), 3)
    return P


def tails(cloth):
    # Under-robe: paler, shorter, six tongues.
    for i, (a0, a1, low, pts) in enumerate((( .44, 1.20, .760, ((0, .0), (.5, .07), (1, .02))), (1.24, 2.10, .730, ((0, .03), (.4, .0), (1, .06))), (2.14, 3.10, .700, ((0, .0), (.6, .06), (1, .0))))):
        for s in (1, -1):
            lo, hi = (a0, a1) if s > 0 else (tau - a1, tau - a0)
            tail(cloth, lo, hi, low, .012, np.array(TUNIC) * .74, 2.0 + i, pts if s > 0 else [(1 - q, d) for q, d in reversed(pts)], .016, np.array(TUNIC) * .5, hem=False)
    # The robe itself: dark tails with pointed corners, split at the sides and behind for kicking.
    for i, (a0, a1, low, pts) in enumerate((( .40, 1.16, .640, ((0, .07), (.45, .0), (1, .02))), (1.10, 2.02, .610, ((0, .0), (.55, .03), (1, .09))), (1.98, 3.26, .590, ((0, .0), (.5, .02), (1, .07))))):
        for s in (1, -1):
            lo, hi = (a0, a1) if s > 0 else (tau - a1, tau - a0)
            tail(cloth, lo, hi, low, .036 + .004 * (i % 2), ROBE, 4.0 + i * .7, pts if s > 0 else [(1 - q, d) for q, d in reversed(pts)], .022)


def sash(cloth):
    """Two ends of pale linen from under the belt, one over the other."""
    for name, s, x0, half, low, lift, tint, skew in (("CharmR", -1, -.052, .070, .730, .034, SASH, -.05), ("CharmL", 1, .040, .078, .660, .046, PALE, .06)):
        n, m = 17, 40
        q, t = np.linspace(-1, 1, n), np.linspace(0, 1, m)[:, None]
        z = 1.400 - (1.400 - low) * t - (.065 * q * np.sign(skew) + .03 * np.sin(q * 7)) * ramp(t, .6, 1)
        x = x0 + half * q * (.62 + .46 * t) + skew * t ** 1.5 + .008 * np.sin(t * 9 + q * 2) * t
        ridge = np.sin(q * 7.5 + 1.2 * np.sin(t * 4) + s) * (.5 + .5 * np.sin(q * 3 + s * 2))
        rx, ry, cy = R.skirt_profile(z)
        ang = np.arcsin(np.clip(x / (rx + .05), -1, 1))
        y = cy - (ry + lift + .010 * ridge * (.3 + .7 * t) + .018 * t) * np.cos(ang)
        P = Patch(np.stack([x, y, z], -1), vec(0, .05, 1.1))
        j = [np.array(F.JOINTS[f"{name}{k}"][0]) for k in (1, 2)]

        def W(p):
            low_ = ramp(p[:, 2], j[0][2] + .01, j[0][2] - .09)
            k = ramp(p[:, 2], j[1][2] + .10, j[1][2] - .10)
            return F.blend(len(p), **{"Hips": 1 - low_, f"{name}1": low_ * (1 - k), f"{name}2": low_ * k})
        P.grid(cloth["wool"], W, tile=TILE, tint=tinted(tint, .5 - .6 * ridge, .36))
        P.grid(cloth["wool"], W, nu=9, nv=16, off=-.004, tile=TILE, tint=np.array(tint) * .62, inside=True)
        for e in (0, 1):
            P.cord(cloth["wool"], np.full(40, e), np.linspace(0, 1, 40), .0024, W, tint=np.array(tint) * .85)
        P.cord(cloth["wool"], np.linspace(0, 1, 30), 1, .0024, W, tint=np.array(tint) * .85)


# ---------------------------------------------------------------- sleeves, wraps and steel
def sleeve(cloth, side):
    s = 1 if side == "Left" else -1
    A_, E, Wr = (q * (s, 1, 1) for q in (SHOULDER, ELBOW, WRIST))
    m, n = 42, 49
    a, k = np.linspace(0, tau, n), np.linspace(0, 1, m)
    path = spline([A_ - unit(E - A_) * .030, lerp(A_, E, .33), lerp(A_, E, .70), lerp(E, Wr, .02), lerp(E, Wr, .34), lerp(E, Wr, .62)], m)
    T = unit(np.gradient(path, axis=0))
    x = np.broadcast_to(vec(0, 1, 0), T.shape)
    x = unit(x - T * (x * T).sum(-1, keepdims=True))
    y = np.cross(T, x)
    y *= np.sign(y[:, 2:3]) * -1
    rows, tint, hang = [], [], []
    for i in range(m):
        bell, low = float(ramp(k[i], .48, 1.0)), (.5 + .5 * np.cos(a)) ** 1.3
        f = rolls(k[i] * 16 + 1.9 * np.sin(a + .7) + 1.2 * np.sin(2 * a + k[i] * 9), a + (s > 0) * 1.3, k[i] * 7)
        pleat = np.sin(a * 6 + 1.5 * np.sin(a * 2 + s))
        r = .076 - .006 * ramp(k[i], .05, .5) + .030 * bell + .0090 * f * (1 - .6 * bell) * ramp(k[i], .0, .15) + .007 * bell * pleat
        drop = .150 * bell ** 1.5 * low
        rows.append(path[i] + (r * np.sin(a))[:, None] * x[i] * (1 + .15 * bell) + (r * np.cos(a))[:, None] * y[i] + np.stack([0 * a, .10 * drop, -drop], -1))
        tint.append(tinted(ROBE, np.clip(.5 - .55 * f, 0, 1) * (1 - .5 * bell) + .5 * bell * np.clip(-pleat, 0, 1)))
        hang.append(drop)
    P = Patch(np.array(rows), path[:, None])
    flat = np.array(rows).reshape(-1, 3)
    w = R.arm_weights(flat, side)
    w[:, R.index(f"{side}ForeArm")] += w[:, R.index(f"{side}Twist")]
    w[:, R.index(f"{side}Twist")] = 0
    drop = np.array(hang).reshape(-1)
    h, tip = ramp(drop, .004, .040), ramp(drop, .060, .140)
    w = w * (1 - h)[:, None]
    w[:, R.index(f"{side}Sleeve")] += h * (1 - tip)
    w[:, R.index(f"{side}SleeveTip")] += h * tip
    chest = .45 * ramp(np.repeat(k, n), .10, .0)
    w = w * (1 - chest)[:, None]
    w[:, R.index("Chest")] += chest
    tree = KDTree(len(flat))
    for i, q in enumerate(flat):
        tree.insert(q, i)
    tree.balance()
    near = lambda p: w[[tree.find(q)[1] for q in np.asarray(p).reshape(-1, 3)]]
    P.grid(cloth["wool"], lambda p: w, tile=TILE, tint=np.array(tint))
    P.grid(cloth["wool"], near, nv=16, nu=33, off=-.006, tile=TILE, tint=np.array(ROBE) * 1.25, inside=True)
    u = np.linspace(0, 1, n * 2)
    band(cloth, "wool", P, u, 1, .036, near, np.array(ROBE) * 1.5, .0034, (0, -1), 4)
    for c_, w_ in ((.34, .018),):  # A stripe round the upper arm, as on his war coat.
        band(cloth, "wool", P, u, c_, w_, near, np.array(TUNIC) * .8, .0034, (0, 1), 3)
    # Wrist wraps.
    wrap = limb(E, Wr, [(.44, .0470), (.60, .0455), (.80, .0410), (.97, .0375), (.985, .0340)], 32, .96)
    Wa = lambda p: R.arm_weights(p, side)
    wrap.grid(cloth["leather"], Wa, tile=.22, tint=(.95, .88, .84))
    for i, (v0, lean) in enumerate(((.30, .05), (.42, -.06), (.55, .05), (.68, -.05), (.80, .03))):
        band(cloth, "leather", wrap, np.linspace(0, 1, 41), v0 + lean * np.sin(np.linspace(0, tau, 41) + i), .017, Wa, (1.1, 1.0, .94) if i % 2 else (.82, .74, .70), .0030, (0, 1), 4, .22, .0014)


def pauldron(cloth, side):
    """Four overlapping plates on a leather base; each ends in a shallow point."""
    s = 1 if side == "Left" else -1
    A_, E = SHOULDER * (s, 1, 1), ELBOW * (s, 1, 1)
    d = unit(E - A_)
    up = unit(vec(0, 0, 1) - d * d[2])
    side_ = np.cross(d, up) * s  # Towards his back on both sides.
    n, m = 31, 9
    q = np.linspace(-1, 1, n)

    def W(p):
        k = ramp((p - A_) @ d, -.040, .090)
        return F.blend(len(p), **{f"{side}Shoulder": (1 - k) * .7, "Chest": (1 - k) * .3, f"{side}Arm": k})

    def plate(t0, t1, r0, r1, wide, tint, part, thick=.004, point=.020):
        v = np.linspace(0, 1, m)[:, None]
        reach = point * (1 - np.abs(q) ** 1.1) + .008 * np.cos(q * pi * 3)
        t = t0 + (t1 - t0 + reach) * v
        r = r0 + (r1 - r0) * v + .006 * np.sin(v * pi)
        ang = q * wide
        P = Patch(A_ + d * t[..., None] + up * (r * np.cos(ang))[..., None] + side_ * (r * 1.06 * np.sin(ang))[..., None], A_)
        shade = np.array(tint) * (1 - .22 * (1 - v))[..., None] * np.ones((m, n, 1))
        P.grid(cloth[part], W, off=thick, tile=.16, tint=shade)
        P.grid(cloth[part], W, nu=17, nv=5, tile=.16, tint=np.array(tint) * .5, inside=True)
        edge = np.linspace(0, 1, 50)
        for u_, v_ in ((edge, 1), (0, edge[::2]), (1, edge[::2])):
            P.cord(cloth[part], *np.broadcast_arrays(np.asarray(u_, float), np.asarray(v_, float)), .0030, W, off=thick * .5, n=6, tint=np.array(tint) * (1.25 if part == "metal" else .75))
        if part == "metal":  # A chased line that follows the edge, and rivets.
            P.cord(cloth[part], np.linspace(.07, .93, 40), .74, .0012, W, off=thick + .0004, n=4, tint=DARK)
            for u_ in (.10, .90):
                cloth["metal"].ball(P.at(u_, .45, thick + .001), (.0052, .0052, .0052), W, 8, 4, BRIGHT)
    plate(-.085, .075, .094, .112, 1.25, (.70, .62, .58), "leather")
    for i, (t0, t1, r0, r1, wide) in enumerate(((.060, .175, .096, .102, 1.05), (.018, .122, .102, .112, 1.15), (-.028, .068, .104, .121, 1.18), (-.076, .014, .098, .125, 1.10))):
        plate(t0, t1, r0, r1, wide, np.array(STEEL) * (.86 + .05 * i), "metal")
    strap = [A_ + d * -.050 + up * .100 + side_ * .02, vec(s * .130, .030, 1.850), vec(s * .112, -.090, 1.800), vec(s * .118, -.150, 1.700)]


# ---------------------------------------------------------------- hood
def hood(cloth):
    """Pulled far forward: a seam over the crown, a pointed arch over the brow, and folds where it falls on his shoulders."""
    n, m = 73, 30
    v = np.linspace(0, 1, m)[:, None]
    ph = np.linspace(-2.52, 2.52, n) * lerp(1, pi / 2.52, ramp(v, .25, .50))  # Open at the throat, closed at the nape.
    c, s = np.cos(ph), np.sin(ph)
    up = np.maximum(c, 0)
    ridge = np.exp(-np.abs(ph) / .30)
    begin = 58 + 10 * (1 - up)
    psi = np.radians(begin + (179 - begin) * v ** .92)
    # Half-axes of the form: wide at the cheeks, tall at the crown, long below where it meets the collar.
    wide = .158 + .020 * np.clip(-c, 0, 1) ** 2 + .010 * np.exp(-((ph - 1.5) / .6) ** 2) + .010 * np.exp(-((ph + 1.5) / .6) ** 2) + .016 * np.clip(-c, 0, 1)
    tall = np.where(c > 0, lerp(.092 + .020 * ridge, .186 + .010 * ridge, ramp(v, .0, .42)), .330)
    ring = 1 / np.sqrt((s / wide) ** 2 + (c / tall) ** 2)
    near = np.sin(psi) ** .72
    f = rolls(v * 12 + 2.4 * np.abs(s) + 1.2 * np.sin(ph), ph, v * 3)
    rad = ring * near * (1 + .020 * f * ramp(v, .05, .4) * (1 - .6 * ridge))
    y = np.where(np.cos(psi) > 0, -.215 * np.cos(psi) * 1.55, -.172 * np.cos(psi)) + .012 - .030 * ridge * ramp(v, .35, 0) - .012 * up * ramp(v, .3, 0)
    z = rad * c + .006 + .012 * ridge * np.sin(pi * np.clip(v * 1.2, 0, 1)) - .030 * ramp(v, .5, 1) * up
    P = Patch(HEAD + HS * np.stack([rad * s, y, z], -1), HEAD)

    def W(p):
        low = ramp(p[:, 2], 2.020, 1.880)
        brim = .55 * ramp(p[:, 1], -.090, -.170) * (1 - low)
        return F.blend(len(p), Head=(1 - low) * (1 - brim), Hat=brim, Neck=low * .55, Chest=low * .45)
    seam = np.exp(-(ph / .035) ** 2)
    dark = np.clip(.5 - .6 * f, 0, 1) * ramp(v, .0, .3) + .35 * seam
    P.grid(cloth["wool"], W, tile=TILE, tint=tinted(np.array(ROBE) * 1.04, dark, .42))
    P.grid(cloth["wool"], W, nu=49, nv=18, off=-.009, tile=TILE, tint=np.array(DEEP) * .62, inside=True)
    u = np.linspace(0, 1, 110)
    band(cloth, "wool", P, u, 0, .026, W, np.array(ROBE) * 1.18, .0040, (0, 1), 5)
    P.cord(cloth["wool"], u, 0, .0052, W, off=-.003, n=6, tint=np.array(ROBE) * 1.15)
    for o in (-.011, .011):  # Stitching along the seam.
        P.cord(cloth["wool"], np.full(40, .5 + o), np.linspace(.03, .95, 40), .0016, W, off=.0012, n=4, tint=np.array(ROBE) * .62)
    collar(cloth)
    return P


def collar(cloth):
    """The cowl: what is left of the hood lies round his neck and over the shoulders in two deep folds."""
    cast = Caster(*B.torso_field(puff=.020, k=.10).mesh())
    n, m = 97, 24
    u = np.linspace(0, 1, n)
    a = .42 + u * (tau - .84)
    front, side, back = np.maximum(np.cos(a), 0), np.abs(np.sin(a)), np.maximum(-np.cos(a), 0)
    o = vec(0, .020, 1.660)
    k = np.linspace(0, 1, m)[:, None]
    e = np.radians(44 + 6 * side - 18 * back + 2 * front) * (1 - k) + np.radians(76 - 10 * front) * k
    aa = np.broadcast_to(a, e.shape)
    d = np.stack([np.cos(e) * np.sin(aa), -np.cos(e) * np.cos(aa), np.sin(e)], -1)
    r = cast.ray(o, d)
    r = np.where(np.isfinite(r), r, np.nanmean(r))
    for _ in range(5):
        r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
        r[:, 1:-1] = (r[:, :-2] + 2 * r[:, 1:-1] + r[:, 2:]) / 4
    f = rolls(k * 10 + 1.2 * np.sin(aa * 2 + .5), aa * 1.5, k * 3)
    r = r + .048 + .015 * f * ramp(k, 0, .2) + .016 * np.sin(pi * k)
    P = Patch(o + d * r[..., None], o)

    def W(p):
        w = R.torso_weights(p)
        high = ramp(p[:, 2], 1.88, 1.98)[:, None] * .45
        w = w * (1 - high)
        w[:, R.index("Neck")] += high[:, 0] * .6
        w[:, R.index("Chest")] += high[:, 0] * .4
        return w
    P.grid(cloth["wool"], W, tile=TILE, tint=tinted(np.array(ROBE) * 1.04, .5 - .55 * f, .46))
    P.grid(cloth["wool"], W, nv=10, nu=40, off=-.008, tile=TILE, tint=DEEP, inside=True)
    band(cloth, "wool", P, np.linspace(0, 1, 120), 0, .022, W, np.array(ROBE) * 1.25, .0034, (0, 1), 4)


# ---------------------------------------------------------------- hair
def crown(cast):
    """The top of his head as a function of the turn (0 in front) and the height: his own skull, then a dome where the skin ends."""
    turn, rise = np.linspace(-pi, pi, 97), np.linspace(.014, .050, 10)
    d = np.stack([np.sin(turn), -np.cos(turn), np.zeros_like(turn)], -1)
    rad = np.stack([cast.ray(HEAD + HS * vec(0, .020, z), d) for z in rise]) / HS
    form = 1 / np.sqrt((np.sin(turn) / .088) ** 2 + (np.cos(turn) / .134) ** 2)
    rad = np.where(np.isfinite(rad), np.clip(rad, form * .9, form * 1.09), form)
    for _ in range(4):
        rad[:, 1:-1] = (rad[:, :-2] + 2 * rad[:, 1:-1] + rad[:, 2:]) / 4

    def at(b, z, lift=0.0):
        b, z = np.broadcast_arrays(np.asarray(b, float), np.asarray(z, float))
        k = np.clip((z - rise[0]) / (rise[-1] - rise[0]), 0, 1) * (len(rise) - 1)
        low = np.minimum(k.astype(int), len(rise) - 2)
        ring = np.stack([np.interp(b.ravel(), turn, row) for row in rad]).reshape(len(rise), *b.shape)
        near = np.take_along_axis(ring, low[None], 0)[0] * (1 - (k - low)) + np.take_along_axis(ring, low[None] + 1, 0)[0] * (k - low)
        near = near * np.sqrt(np.clip(1 - (np.maximum(z - .050, 0) / .076) ** 2, 0, 1)) + lift
        return HEAD + HS * np.stack([near * np.sin(b), .020 - near * np.cos(b), z + lift * .6 * ramp(z, .05, .12)], -1)
    return at


def hairline(b):
    b = np.abs(b)
    return .0500 - .0030 * np.exp(-(b / .12) ** 2) + .0050 * np.exp(-((b - .48) / .17) ** 2) - .0200 * ramp(b, .62, .98) + .0080 * ramp(b, 1.1, 1.35)


def crop(cloth, top, lay, rng, head):
    """Cut short and combed back: a dark scalp, and strands that start at the hairline."""
    b, k = np.linspace(-pi, pi, 73), np.linspace(0, 1, 20)[:, None] ** 1.15
    z = lerp(hairline(b) + .0015, .1258, np.sin(k * pi / 2) ** .9)
    Patch(top(np.broadcast_to(b, z.shape), z, lerp(.0014, .0026, ramp(k, 0, .10))), HEAD).grid(cloth["wool"], "Head", tile=.10, tint=(.135, .108, .094))
    for layer in range(8):
        q = layer / 7
        count = 120 if layer < 2 else 46 - 3 * layer
        for i in range(count):
            a = ((i + rng.uniform(0, 1)) / count * 2 - 1) * 2.2
            low = float(hairline(a)) + .060 * q ** .9 + (rng.uniform(-.0016, .0030) if layer < 2 else rng.uniform(-.0015, .0025))
            reach = rng.uniform(.030, .040) * (1 - .35 * q)
            u = np.array([0, .33, .66, 1])
            way = a * (1 + .20 * u) + math.copysign(.10, a) * u * ramp(abs(a), .0, .5)
            line = top(way, np.minimum(low + reach * u * (1 - .55 * ramp(abs(a), .7, 1.3)), .1245), .0008 + .0050 * np.sin(u * 2.4))
            grey = .60 if rng.random() < .08 + .22 * float(ramp(abs(a), .75, 1.1)) else 0
            tone = lerp(np.array((.215, .165, .140)) * rng.uniform(.8, 1.25), np.array((.80, .78, .77)), grey)
            lay(list(line), (.0004, .0034), rng.uniform(.0030, .0052) if layer < 2 else rng.uniform(.0080, .0125), tone, head, curl=.0008)


# ---------------------------------------------------------------- beard
def beard(cloth):
    face_p = cloth["skin"].p[0]
    cast = Caster(face_p, [f for f in cloth["skin"].f[:60000] if max(f) < len(face_p)])
    mop, rng = groom.Hair(F.BONES), np.random.default_rng(23)
    C = HEAD + HS * vec(0, .020, -.040)
    at = lambda *q: HEAD + HS * vec(*q)

    def lay(points, lift, width, tone, W, across=3, curl=.0012, sag=.10, rows=8):
        P = spline(points, rows)
        for i in range(rows):
            d = unit(P[i] - C)
            hit = cast.ray(C, d[None], .6)[0]
            if np.isfinite(hit):
                P[i] = C + d * max(np.linalg.norm(P[i] - C), hit + lift[0] + (lift[1] - lift[0]) * i / (rows - 1))
        for _ in range(2):
            P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        T = unit(np.gradient(P, axis=0))
        O = unit(P - C)
        O = unit(O - T * (O * T).sum(-1, keepdims=True))
        t, phase = np.linspace(0, 1, rows), rng.uniform(0, 6)
        P = P + np.cross(T, O) * (curl * np.sin(phase + t * 7) * t)[:, None]
        w = width * np.minimum(1, .60 + t * 3) * (1 - .35 * ramp(t, .5, 1))
        shade = np.asarray(tone) * (.78 + .22 * ramp(t, 0, .4))[:, None]
        mop.lock(P, O, w, W(P), np.clip(shade, 0, 1), int(rng.integers(4)), across, sag, twist=.10 * np.sin(phase + t * 4))

    def tone(x, z):
        """Dark along the jaw and lip, grey on the chin, and a grey hair here and there."""
        grey = float(ramp(z, -.104, -.126) * ramp(abs(x), .036, .014)) * rng.uniform(.55, 1)
        grey = max(grey, .55 if rng.random() < .07 else 0)
        return lerp(np.array((.215, .165, .140)) * rng.uniform(.8, 1.25), np.array((.86, .84, .83)) * rng.uniform(.80, 1.05), grey)

    def jaw(P):
        q = (P - HEAD) / HS
        k = ramp(q[:, 2], V.MOUTH + .012, V.MOUTH - .020) * ramp(q[:, 1], .0, -.060)
        return F.blend(len(P), Jaw=k, Head=1 - k)
    head = lambda P: F.blend(len(P), Head=np.ones(len(P)))
    for layer in range(6):
        up = layer / 5
        for i in range(26):
            for s in (-1, 1):
                q = np.clip((i + rng.uniform(0, 1)) / 26, 0, 1)
                b = q * 1.52
                high = lerp(-.1040, -.0640, ramp(q, .22, .72)) + .030 * ramp(q, .82, 1)
                root = vec(s * .075 * math.sin(b) ** .9, -.012 - .090 * math.cos(b) ** 1.1, lerp(lerp(-.1480, -.1080, q), high, up))
                down = lerp(.050, .026, q ** .8) * rng.uniform(.85, 1.15)
                tip = root + vec(-s * (.010 * q + .003) + rng.normal(0, .002), -lerp(.014, .004, q) * lerp(1, .5, up), -down)
                mid = lerp(root, tip, .5) + vec(s * .003, -.004, 0)
                lay([at(*root), at(*lerp(root, mid, .6)), at(*mid), at(*tip)], (.0003, .0022 + .0030 * up), rng.uniform(.009, .015), tone(root[0], root[2] - .012), jaw)
    for i in range(14):
        q = rng.uniform(-1, 1)
        root = vec(.016 * q, -.117 + .004 * q * q, -.1020 - .004 * rng.random())
        tip = root + vec(.003 * q, -.008, -.030)
        lay([at(*root), at(*lerp(root, tip, .33)), at(*lerp(root, tip, .66)), at(*tip)], (.0005, .0040), rng.uniform(.006, .010), tone(.010, -.112), jaw)
    for layer in range(3):
        for i in range(18):
            for s in (-1, 1):
                q = (i + rng.uniform(0, 1)) / 18
                root = vec(s * (.001 + .028 * q), -.1245 + .016 * q ** 2, -.0620 - .0045 * q - .0040 * layer)
                tip = root + vec(s * (.022 + .010 * (1 - q)), .013 + .010 * q, -.020 - .014 * q - .004 * rng.random())
                mid = lerp(root, tip, .45) + vec(s * .003, -.003, .0010)
                lay([at(*root), at(*lerp(root, mid, .6)), at(*mid), at(*tip)], (.0005, .0022 + .0008 * layer), rng.uniform(.0060, .0095), tone(.05, -.08), head, curl=.0008)
    for i in range(30):
        for s in (-1, 1):
            q = (i + rng.random()) / 30
            root = vec(s * (.0125 + .054 * q), -.1185 + .020 * q ** 1.6, V.brow_line(q) - .0030 + .0040 * rng.random())
            tip = root + vec(s * .0120, .0005 + .005 * q, lerp(.0055, -.0040, q ** .7))
            lay([at(*root), at(*lerp(root, tip, .33)), at(*lerp(root, tip, .66)), at(*tip)], (.0003, .0010), rng.uniform(.0028, .0042), np.array((.20, .155, .13)) * rng.uniform(.8, 1.2), lambda P, s=s: F.blend(len(P), **{"LeftBrow" if s > 0 else "RightBrow": np.ones(len(P))}), 2, .0003, rows=5)
    crop(cloth, crown(cast), lay, rng, head)
    for p, _, uv, tint, w, f in mop.made:
        cloth["hair"].add(p, f - f.min(), w, np.stack([uv[:, 0] * groom.VARIANTS / groom.LOCKS, 1 - uv[:, 1]], -1), tint)


# ---------------------------------------------------------------- the saber
def hilt(cloth, o, up, bone):
    """Pommel, black grips, a brass band, the switch, a narrow neck and the emitter: 27 centimetres of it."""
    x = unit(np.cross(up, (0, 0, 1)) if abs(up[2]) < .9 else np.cross(up, (0, 1, 0)))
    y = np.cross(up, x)
    at = lambda h, a=0, b=0: o + up * h + x * a + y * b
    metal = cloth["metal"]

    def turn(prof, tint, n=20, part="metal"):
        cloth[part].grid([[at(h, r * math.cos(q), r * math.sin(q)) for q in np.arange(n) * tau / n] for h, r in prof], bone, tint=tint, closed=True, cap=True)
    turn([(-.135, .004), (-.134, .0130), (-.128, .0160), (-.118, .0165), (-.114, .0140)], BRIGHT)
    turn([(-.114, .0135), (-.100, .0135)], DARK)
    turn([(-.100, .0160), (.030, .0160)], (.13, .13, .14))
    for i in range(6):
        q = i * tau / 6
        c, s = math.cos(q), math.sin(q)
        metal.tube([at(-.098, c * .0165, s * .0165), at(.028, c * .0165, s * .0165)], .0034, bone, 6, STEEL)
    for h in (-.100, -.056, -.012, .030):
        turn([(h - .004, .0172), (h - .003, .0190), (h + .003, .0190), (h + .004, .0172)], BRIGHT)
    turn([(.034, .0170), (.036, .0185), (.058, .0185), (.060, .0170)], (1.15, .78, .36))
    metal.ball(at(.047, .0190), (.0050, .0050, .0050), bone, 8, 5, (1.2, .12, .08))
    turn([(.060, .0100), (.082, .0095), (.086, .0140)], DARK)
    turn([(.086, .0150), (.090, .0175), (.096, .0150), (.102, .0178), (.108, .0150), (.114, .0180), (.126, .0195), (.140, .0188), (.142, .0140), (.128, .0110)], STEEL)


def saber(cloth):
    hilt(cloth, R.GRIP, R.SHAFT, "Saber")
    hilt(cloth, R.HOOK - (0, 0, .060), R.HANG, "SaberBelt")
    c = R.HOOK + R.HANG * -.03
    cloth["leather"].tube([c + (-.020, .004, .03), c + (.006, -.016, .02), c + (.022, .0, .014), c + (.006, .020, .01), c + (-.020, .010, 0)], .0060, "Hips", 6, (.9, .8, .75), .6)


def build(cloth):
    face = V.Face()
    face.build(cloth)
    beard(cloth)
    B.hands(cloth)
    boots.build(cloth, [(.100, .020, .0135), (.140, .014, .0160), (.176, -.016, .0150), (.214, .018, .0160), (.258, -.018, .0160), (.302, .018, .0160), (.346, -.016, .0160), (.390, .016, .0160), (.300, .470), (.440, .004, .0150), (.486, .004, .0200)], (.92, .84, .78), (1.10, .98, .90), STEEL, buckle=.0190)
    trousers(cloth)
    bodice(cloth)
    robe(cloth)
    belt(cloth)
    tails(cloth)
    sash(cloth)
    for side in ("Left", "Right"):
        sleeve(cloth, side)
        pauldron(cloth, side)
    hood(cloth)
    saber(cloth)
    return face
