"""Logan's wardrobe after his combat images: wrapped star robe, draped shawl, cape, rope belt, silver cuffs and hat."""
import math
import sys

import numpy as np
from mathutils import Vector

import body as B
import figure as F
import rig as R
from body import BRONZE, GOLD, MIRROR, OLDGOLD, SILVER
from kit import (Caster, Patch, between, chain, fold, frame, lerp, limb, pi, ramp, sag, solid_star, spline, tassel, tau, torus, unit, vec)
from rig import ELBOW, HEAD, HEM, HS, SHOULDER, WRIST, skirt_at, skirt_weights, tilt

VIOLET, TILE = (.46, .10, .86), .62
CY = .016


def trim(cloth, P, u, v, width, W, knot=False, **options):
    """A woven border; the hat gets the interlaced one."""
    P.ribbon(cloth["ribbon"], u, v, width, W, **options)
    uv = cloth["ribbon"].uv[-1]
    uv[:, 1] = uv[:, 1] * .47 + (.515 if knot else .008)


def flow(path, n):
    """Even spacing along a curve."""
    path = np.asarray(path, float)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, path[:, i]) for i in range(path.shape[1])], -1)


def rolls(q, a, t):
    """Soft rolls of cloth: uneven in height and spacing, and they run into one another."""
    f = .62 * np.sin(q + .9 * np.sin(1.7 * a + .8 * t)) + .38 * np.sin(1.63 * q + 2.1 * np.sin(a - .6 * t) + 1.3)
    f = f * (.72 + .28 * np.sin(2.3 * a + 1.1 * t + .5))
    return np.sign(f) * np.abs(f) ** .85


# ---------------------------------------------------------------- robe
def skirt(cloth):
    """Wrapped once round him: the outer edge runs down the front as an embroidered band."""
    rows, cols = 32, 186
    tt, s = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing="ij")
    lap = .20 - .10 * tt  # Where the outer edge lies, turned to his left.
    a = lap + s * (tau + .30)
    z = 1.405 - (1.405 - HEM) * tt
    t = np.clip((1.42 - z) / 1.20, 0, 1)
    around = s * (tau + .30)
    ridge = fold(around, 1.9, 13)
    slant = np.sin(around * 1.0 - 2.1 + t * 1.4)  # Cloth is drawn up to the knot at his left hip.
    gather = np.minimum(1, t * 7) * (.16 + .84 * t ** .85)
    w = .010 + .036 * ridge * gather + .016 * t ** 1.4 * np.sin(a * 3 + .6 + t * 2.2) + .008 * slant * gather
    w = w + .020 * ramp(s, .06, .0) * (.4 + .6 * t) - .016 * ramp(s, .955, 1)  # The outer end lies on top, the inner one beneath.
    w = np.where(s < .5, w + .014 * (1 - ramp(s, .0, .12)) * 0, w)
    p = skirt_at(z, a, w)
    p[..., 2] += .012 * np.sin(around * 4 + 1) * tt ** 4
    P = Patch(p, np.stack([0 * z, R.skirt_profile(z)[2], z], -1))
    crease = np.clip(.45 - ridge * .5, 0, 1) * np.minimum(1, t * 4)
    uv = np.stack([s * 1.05, 1 - tt], -1)
    P.grid(cloth["robe"], skirt_weights, uv=uv, tint=1 - .50 * crease[..., None] * vec(1, 1, .9))
    P.grid(cloth["cloth"], skirt_weights, nv=14, nu=108, off=-.007, tile=TILE, tint=(.46, .42, .50), inside=True)
    k = np.linspace(0, 1, 40)
    trim(cloth, P, 0, k, .092, skirt_weights, inward=(1, 0), off=.0042, repeat=.62, n=4)
    P.cord(cloth["cloth"], 0, k, .0052, skirt_weights, off=.001, tint=(.72, .62, .72))
    P.cord(cloth["cloth"], np.linspace(0, 1, 150), 1, .0046, skirt_weights, off=-.003, tint=(.62, .55, .65))


def bodice(cloth):
    """Cloth drawn from his right hip up to the left shoulder, blousing over the belt."""
    cast = Caster(*B.torso_field(arms=False).mesh())
    n, m = 101, 25
    a = np.linspace(0, tau, n)
    v = np.linspace(0, 1, m)[:, None]
    front = np.maximum(np.cos(a), 0)
    top, low = 1.835 - .085 * front ** 6 - .030 * np.abs(np.sin(a)) ** 4, 1.392
    z = top * (1 - v) + low * v
    r = cast.radial(np.broadcast_to(a, z.shape), np.minimum(z, 1.80), CY)
    r = np.minimum(np.where(np.isfinite(r), r, .15), .235)
    for _ in range(4):
        r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
        r[:, :-1] = (np.roll(r[:, :-1], 1, 1) + 2 * r[:, :-1] + np.roll(r[:, :-1], -1, 1)) / 4
        r[:, -1] = r[:, 0]
    folds = rolls(z * 34 + 2.9 * np.sin(a - .9) + 1.1 * np.sin(2 * a + z * 7), a, z * 9)
    blouse = np.exp(-((z - 1.455) / .050) ** 2)
    rx, ry, _ = R.skirt_profile(1.40)
    waist = 1 / np.sqrt((np.sin(a) / (rx + .006)) ** 2 + (np.cos(a) / (ry + .006)) ** 2)
    r = np.maximum(r, lerp(np.minimum(r[int(m * .45)], .215), waist, ramp(z, 1.66, 1.44)) * (z < 1.66))  # A man's straight sides.
    r = r + .016 + .0060 * folds * ramp(v, .0, .2) + .018 * blouse
    P = Patch(np.stack([r * np.sin(a), CY - r * np.cos(a), z], -1), np.stack([0 * z, 0 * z + CY, z], -1))
    dark = np.clip(.5 - .55 * folds, 0, 1)
    P.grid(cloth["cloth"], R.torso_weights, tile=TILE, tint=1 - .46 * dark[..., None])
    # Neckline, and the band that falls from the brooch to the belt.
    trim(cloth, P, np.linspace(0, 1, 90), .010, .030, R.torso_weights, inward=(0, 1), off=.005, repeat=.34)
    k = np.linspace(.10, .97, 30)
    trim(cloth, P, .088, k, .070, R.torso_weights, inward=(-1, 0), off=.014, repeat=.50)
    for e in (.088, .088 - .0585):
        P.cord(cloth["metal"], e, k, .0026, R.torso_weights, off=.013, tint=BRONZE)
    return P


def belt(cloth):
    """Three turns of plaited copper cord over a wrapped sash, with a knot at the front."""
    W = lambda p: F.blend(len(p), Hips=np.full(len(p), .62), Spine=np.full(len(p), .38))
    a = np.linspace(0, tau, 97)
    v = np.linspace(0, 1, 11)[:, None]
    z = (1.368 + .084 * (1 - v)) * np.ones_like(a)
    rx, ry, cy = R.skirt_profile(z)
    w = .020 + .014 * np.sin(pi * np.clip(v, .03, .97)) ** .5 + .004 * np.sin(v * 19 + 1.5 * np.sin(a * 2))
    P = Patch(np.stack([(rx + w) * np.sin(a), cy - (ry + w) * np.cos(a), z], -1), np.stack([0 * z, 0 * z + cy, z], -1))
    P.grid(cloth["cloth"], W, tile=TILE, tint=(.74, .68, .74))

    def spot(angle, height, out=0.0):
        rx, ry, cy = R.skirt_profile(height)
        return vec((rx + out) * math.sin(angle), cy - (ry + out) * math.cos(angle), height)

    t = np.linspace(0, tau, 118)
    for z0, lean, out, phase in ((1.438, .010, .040, 0), (1.412, -.012, .045, 1.3), (1.384, .014, .043, 2.4)):
        for i in range(3):
            q = t * 19 + i * tau / 3 + phase
            z = z0 + lean * np.sin(t + phase) + .0095 * np.sin(q)
            rx, ry, cy = R.skirt_profile(z)
            o = out + .0062 * np.cos(2 * q)
            path = np.stack([(rx + o) * np.sin(t), cy - (ry + o) * np.cos(t), z], -1)
            cloth["leather"].tube(path, .0072, W, 4, lerp(vec(1.50, 1.28, 1.02), vec(1.12, .92, .74), i / 2), uv_scale=14)
    knot = spot(R.CHARMS["Charm"][0], 1.408, .062)
    cloth["metal"].ball(knot, (.019, .015, .019), "Hips", 12, 8, GOLD)
    torus(cloth["metal"], knot, frame((.2, -1, 0)), .018, .0036, "Hips", 20, 5, OLDGOLD)
    # Silver chain slung from hip to hip.
    for a0, a1, drop, height in ((-.70, .17, .080, 1.372), (.20, 1.10, .060, 1.375)):
        path = [spot(lerp(a0, a1, k), height - drop * 4 * k * (1 - k), .044) for k in np.linspace(0, 1, 30)]
        chain(cloth["metal"], path, "Hips", .0105, .0023, SILVER)
    charms(cloth)


def charms(cloth):
    """Star wheel, crescent, tassels and a plumb bob, each hanging from its own joints."""
    def hang(name):
        q = [vec(*F.JOINTS[f"{name}1"][0]), vec(*F.JOINTS[f"{name}2"][0]), vec(*F.JOINTS[f"{name}2"][1])]
        W = lambda p: (lambda k: F.blend(len(p), **{f"{name}1": 1 - k, f"{name}2": k}))(ramp(p[:, 2], q[1][2] + .03, q[1][2] - .03))
        return (lambda k: lerp(q[0], q[1], k * 2) if k < .5 else lerp(q[1], q[2], k * 2 - 1)), W

    metal, gem = cloth["metal"], cloth["gem"]
    at, W = hang("Charm")
    n = unit(vec(.20, -1, .10))
    fr = frame(n)
    off = n * .014
    metal.ball(at(.05) + off, (.011, .011, .017), W, 10, 6, SILVER)
    c = at(.20) + off
    wheel(metal, c, fr, .050, W, GOLD)
    gem.ball(c + n * .009, .0075, W, 8, 5, VIOLET)
    chain(metal, [at(.28) + off, at(.40) + off], W, .0088, .0021, GOLD)
    moon(metal, at(.45) + off, fr, .030, W, SILVER)
    chain(metal, [at(.50) + off, at(.70) + off], W, .0088, .0021, GOLD)
    side = fr[0] * .030
    chain(metal, [at(.42) + off + side, at(.52) + off + side], W, .0080, .0019, GOLD)
    bell(metal, at(.54) + off + side, W, .125, .026)
    bell(metal, at(.68) + off, W, .135, .027)
    for k, r in ((.855, .0125), (.895, .0100)):
        metal.ball(at(k) + off, r, W, 10, 6, GOLD)
    metal.tube([at(.90) + off, at(.915) + off, at(.93) + off, at(1.0) + off], [.006, .0135, .0120, .0012], W, 10, GOLD)
    at, W = hang("Tassel")
    n = unit(vec(-.66, -.75, .08))
    metal.ball(at(.03) + n * .012, .0125, W, 10, 6, GOLD)
    chain(metal, [at(.06) + n * .012, at(.22) + n * .012], W, .0088, .0021, GOLD)
    bell(metal, at(.24) + n * .012, W, .120, .025)
    bell(metal, at(.60) + n * .012, W, .150, .028)


def bell(metal, c, W, L, r):
    """A heavy gold tassel: capped, bound and fringed."""
    c = np.asarray(c, float)
    metal.tube([c, c - (0, 0, .006), c - (0, 0, .018), c - (0, 0, .030), c - (0, 0, .036)], [r * .30, r * .55, r * .72, r * .58, r * .66], W, 14, GOLD)
    for i in range(12):
        a, k = i * tau / 12, 1.0 if i % 2 else .82
        d = vec(math.cos(a), math.sin(a), 0) * k
        metal.tube([c - (0, 0, .030) + d * r * .55, c - (0, 0, .030 + L * .40) + d * r * .86, c - (0, 0, L * (.97 + .03 * math.sin(i * 7))) + d * r * 1.12],
                   [.0052, .0062, .0050], W, 4, GOLD if i % 2 else OLDGOLD)


def wheel(out, c, fr, r, W, tint, back=(.10, .05, .13)):
    """Eight-spoked star wheel, his emblem."""
    torus(out, c, fr, r, r * .105, W, 32, 6, tint)
    torus(out, c, fr, r * .80, r * .040, W, 28, 4, tint)
    for k in range(8):
        d = math.cos(tau * k / 8) * fr[0] + math.sin(tau * k / 8) * fr[1]
        out.tube([c + d * r * .16, c + d * r * .50, c + d * r * .96], [r * .045, r * .060, r * .035], W, 5, tint)
        out.ball(c + d * r * 1.04, r * .085, W, 6, 4, tint)
    solid_star(out, c + fr[2] * r * .05, fr, r * .46, W, h=r * .10, tint=tint)
    torus(out, c + fr[2] * r * .05, fr, r * .22, r * .05, W, 16, 4, tint)


def moon(out, c, fr, r, W, tint):
    a = np.linspace(-2.45, 2.45, 27)
    path = np.array([c + r * (-math.cos(q) * fr[0] + math.sin(q) * fr[1]) for q in a])
    out.tube(path, .0006 + r * .27 * np.cos(a / 2.45 * pi / 2) ** .8, W, 7, tint, .55, fr[2])


# ---------------------------------------------------------------- shawl and cape
def shawl(cloth):
    """A heavy cloth folded round neck and shoulders, pinned over his heart."""
    cast = Caster(*B.torso_field(puff=.030, k=.12).mesh())
    n, m = 145, 28
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)[:, None]
    a0 = .44  # The pin. The cloth starts there, goes round his back and returns across his chest.
    a = a0 + u * tau
    side, back, front = np.abs(np.sin(a)) ** 1.4, np.maximum(-np.cos(a), 0), np.maximum(np.cos(a), 0)
    right = ramp(-np.sin(a), -.1, .8)
    top = np.radians(64 - 8 * back - 14 * front)
    end = np.radians(2 - 13 * side * right - 4 * side * (1 - right) + 11 * front * (1 - .0 * right) - 4 * back)
    end = end + np.radians(17) * (np.exp(-(u / .07) ** 2) + np.exp(-((1 - u) / .09) ** 2))  # Gathered at the pin.
    top = top - np.radians(10) * (np.exp(-(u / .06) ** 2) + np.exp(-((1 - u) / .06) ** 2))
    e = top * (1 - v) + end * v
    aa = np.broadcast_to(a, e.shape)
    d = np.stack([np.cos(e) * np.sin(aa), -np.cos(e) * np.cos(aa), np.sin(e)], -1)
    o = vec(0, .018, 1.655)
    r = cast.ray(o, d)
    r = np.where(np.isfinite(r), r, np.nanmean(r))
    for _ in range(5):
        r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
        r[:, 1:-1] = (r[:, :-2] + 2 * r[:, 1:-1] + r[:, 2:]) / 4
    # Folds run round the body and crowd together towards the pin.
    f = rolls(v * 24 + 1.3 * np.sin(aa * 2 + .5) + .5 * np.sin(aa * 5 + v * 4), aa * 1.5, v * 3)
    pin = np.minimum(1, np.minimum(u, 1 - u) / .05)
    r = r + .016 + .0115 * f * ramp(v, .0, .10) * (.45 + .55 * pin) + .016 * ramp(v, .75, 1) + .022 * front * np.sin(pi * v)
    r = r + .012 * ramp(u, .90, 1)  # The returning end lies on top.
    P = Patch(o + d * r[..., None], o)

    def W(p):  # Where it lies on the arms, it goes part of the way with them.
        w = R.torso_weights(p)
        for name, s in (("Left", 1), ("Right", -1)):
            k = ramp(p[:, 0] * s, .120, .290)[:, None] * .62
            w = w * (1 - k)
            w[:, R.index(f"{name}Arm")] += k[:, 0] * .72
            w[:, R.index(f"{name}Shoulder")] += k[:, 0] * .28
        return w
    dark = np.clip(.45 - .5 * f, 0, 1)
    P.grid(cloth["cloth"], W, tile=TILE, tint=1 - .52 * dark[..., None])
    P.grid(cloth["cloth"], W, nu=97, nv=12, off=-.007, tile=TILE, tint=(.42, .38, .46), inside=True)
    k = np.linspace(0, 1, 150)
    trim(cloth, P, k, 1, .046, W, off=.0050, repeat=.46)
    P.cord(cloth["cloth"], k, 1, .0055, W, off=-.002, tint=(.66, .58, .68))
    P.cord(cloth["cloth"], k, 0, .0070, W, off=-.002, tint=(.8, .72, .8))
    c, nrm = P.at(.012, .47, .020), unit(P.normal(.012, .47) + vec(0, -.4, 0))
    fr = frame(nrm)
    rows = [c + np.stack([q * .041 * np.cos(np.arange(28) * tau / 28), q * .041 * np.sin(np.arange(28) * tau / 28), np.full(28, h)], -1) @ fr for q, h in ((.3, -.014), (1, -.006), (1, .002), (.02, .003))]
    cloth["metal"].grid(rows, "Chest", tint=(.42, .26, .12), closed=True)
    wheel(cloth["metal"], c + nrm * .004, fr, .044, "Chest", GOLD)
    cloth["gem"].ball(c + nrm * .012, .0070, "Chest", 8, 5, VIOLET)
    far = P.at(.86, .62, .012)
    chain(cloth["metal"], drape(P, c, far, .050), "Chest", .0105, .0024, SILVER)
    return P


def drape(P, a, b, drop, n=34):
    """A chain between two points that lies on the cloth in front of it."""
    line = sag(a, b, drop, n)
    flat = P.P.reshape(-1, 3)
    for i in range(1, n - 1):
        near = flat[np.hypot(flat[:, 0] - line[i, 0], flat[:, 2] - line[i, 2]) < .022]
        if len(near):
            line[i, 1] = min(line[i, 1], near[:, 1].min() - .006)
    line[1:-1, 1] = (line[:-2, 1] + 2 * line[1:-1, 1] + line[2:, 1]) / 4
    return line


def cape(cloth):
    rows, cols = 30, 128
    tt, s = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing="ij")
    half = 1.28 + .18 * tt
    a = pi - half + s * 2 * half
    z = 1.775 - (1.775 - .480 - .085 * np.cos(a - pi) * 0 + .050 * np.abs(s - .5) * 2) * tt
    z = z + .060 * (np.abs(s * 2 - 1) ** 3) * tt
    t = np.clip((1.80 - z) / 1.32, 0, 1)
    around = (s - .5) * 2 * 1.45
    ridge = fold(around * 1.0 + 4, .9, 15)
    edge = np.minimum(s, 1 - s)
    w = .012 + .040 * ridge * np.minimum(1, t * 4) * (.22 + .78 * t) + .024 * t ** 1.4 * np.sin(around * 4.5 + 1 + t * 2)
    p = R.cape_at(z, a, w)
    p[..., 1] -= .030 * ramp(edge, .06, 0) * tt  # Front edges curl forward.
    P = Patch(p, np.stack([0 * z, R.cape_profile(z)[2], z], -1))
    crease = np.clip(.45 - ridge * .5, 0, 1) * np.minimum(1, t * 4)
    uv = np.stack([.06 + s * .76, 1 - tt], -1)
    P.grid(cloth["robe"], R.cape_weights, uv=uv, tint=1 - .48 * crease[..., None] * vec(1, 1, .9))
    P.grid(cloth["cloth"], R.cape_weights, nv=18, nu=76, off=-.007, tile=TILE, tint=(.46, .42, .50), inside=True)
    sheet = P
    k = np.linspace(.02, 1, 40)
    for e, d in ((0, 1), (1, -1)):
        trim(cloth, P, e, k, .052, R.cape_weights, inward=(d, 0), off=.0042, repeat=.46)
        P.cord(cloth["cloth"], e, k, .0048, R.cape_weights, off=-.002, tint=(.66, .58, .68))
    P.cord(cloth["cloth"], np.linspace(0, 1, 110), 1, .0048, R.cape_weights, off=-.003, tint=(.62, .55, .65))
    return sheet


# ---------------------------------------------------------------- arms
def sleeve(cloth, side):
    s = 1 if side == "Left" else -1
    A, E, Wr = (q * (s, 1, 1) for q in (SHOULDER, ELBOW, WRIST))
    m, n = 34, 49
    a, k = np.linspace(0, tau, n), np.linspace(0, 1, m)
    path = spline([A - unit(E - A) * .030, lerp(A, E, .25), lerp(A, E, .50), lerp(A, E, .74), lerp(A, E, .98)], m)  # It ends at the elbow.
    T = unit(np.gradient(path, axis=0))
    x = np.broadcast_to(vec(0, 1, 0), T.shape)
    x = unit(x - T * (x * T).sum(-1, keepdims=True))
    y = np.cross(T, x)
    y *= np.sign(y[:, 2:3]) * -1  # Downwards.
    rows, tint, hang = [], [], []
    for i in range(m):
        bell = float(ramp(k[i], .50, 1.0))
        low = (.5 + .5 * np.cos(a)) ** 1.6
        # Soft rolls of cloth round the upper arm.
        f = rolls(k[i] * 20 + 1.9 * np.sin(a + .7) + 1.2 * np.sin(2 * a + k[i] * 9), a + (s > 0) * 1.3, k[i] * 7)
        roll = .0075 * f * (1 - .55 * bell) * ramp(k[i], .0, .15)
        r = .074 - .006 * ramp(k[i], .05, .5) + .017 * bell + roll + .006 * bell * np.sin(a * 5 + 1)
        drop = .038 * bell * low
        rows.append(path[i] + (r * np.sin(a))[:, None] * x[i] + (r * np.cos(a))[:, None] * y[i] + np.stack([0 * a, .15 * drop, -drop], -1))
        tint.append(1 - .48 * np.clip(.5 - .55 * f, 0, 1) * (1 - .5 * bell))
        hang.append(drop)
    P = Patch(np.array(rows), path[:, None])
    flat = np.array(rows).reshape(-1, 3)
    w = R.arm_weights(flat, side)
    for part in ("ForeArm", "Twist"):  # Short sleeves stay with the upper arm when he bends his elbow.
        w[:, R.index(f"{side}Arm")] += w[:, R.index(side + part)]
        w[:, R.index(side + part)] = 0
    h = (.85 * ramp(np.array(hang).reshape(-1), .004, .036))[:, None]
    w = w * (1 - h)
    w[:, R.index(f"{side}Sleeve")] += h[:, 0]
    chest = (.45 * ramp(np.repeat(k, n), .10, .0))[:, None]
    w = w * (1 - chest)
    w[:, R.index("Chest")] += chest[:, 0]
    grid = w.reshape(m, n, -1)
    W = lambda p: w
    near = lambda p: sample_weights(flat, w, p)
    P.grid(cloth["cloth"], W, tile=TILE, tint=np.array(tint)[..., None])
    P.grid(cloth["cloth"], near, nv=9, nu=31, off=-.006, tile=TILE, tint=(.40, .36, .44), inside=True)
    u = np.linspace(0, 1, n)
    trim(cloth, P, u, 1, .066, near, off=.0042, repeat=.50, n=5)
    P.cord(cloth["cloth"], u, 1, .0050, near, tint=(.66, .58, .68))


def sample_weights(points, w, p):
    """Weights of the nearest point of a finished sheet."""
    from mathutils.kdtree import KDTree
    tree = KDTree(len(points))
    for i, q in enumerate(points):
        tree.insert(q, i)
    tree.balance()
    return w[[tree.find(q)[1] for q in np.asarray(p).reshape(-1, 3)]]


def cuff(cloth, side):
    """A tall engraved silver cuff set with amethysts."""
    s = 1 if side == "Left" else -1
    E, Wr = ELBOW * (s, 1, 1), WRIST * (s, 1, 1)
    W = lambda p: F.blend(len(p), **{f"{side}Twist": np.ones(len(p))})
    stops = [(.60, .0505), (.615, .0520), (.64, .0490), (.78, .0430), (.90, .0385), (.935, .0405), (.95, .0395)]
    P = limb(E, Wr, stops, 56, .94)
    uv = np.stack(np.meshgrid(np.linspace(0, 2, 57), np.interp([q for q, _ in stops], (.60, .95), (0, 1))), -1)
    P.grid(cloth["silver"], W, uv=uv)
    P.grid(cloth["silver"], W, off=-.004, nu=29, uv=uv[:, ::2], tint=(.35, .35, .38), inside=True)
    u = np.linspace(0, 1, 57)
    for v, r in ((0, .0042), (.155, .0026), (.87, .0026), (1, .0040)):
        P.cord(cloth["metal"], u, v, r, W, off=.0006, tint=SILVER)
    for i in range(6):
        c = P.at((i + .5) / 6, .52, .0030)
        nrm = P.normal((i + .5) / 6, .52)
        big = i % 2 == 0
        size = vec(.0125, .0165, .0085) if big else vec(.0072, .0090, .0060)
        fr = frame(nrm, Wr - E)
        ring = np.linspace(0, tau, 25)
        path = c + np.stack([size[0] * 1.12 * np.cos(ring), size[1] * 1.12 * np.sin(ring), 0 * ring], -1) @ fr
        cloth["metal"].tube(path, .0022, W, 5, SILVER)
        rows = [c + np.stack([size[0] * math.cos(q) * np.cos(ring[:-1]), size[1] * math.cos(q) * np.sin(ring[:-1]), size[2] * math.sin(q) + 0 * ring[:-1]], -1) @ fr for q in np.linspace(0, pi / 2 * .97, 6)]
        cloth["gem"].grid(rows, W, tint=VIOLET if big else (.60, .22, .92), closed=True)


# ---------------------------------------------------------------- hat and jewellery
def hat(cloth):
    m, n = 50, 53
    C, r = spline(R.CONE, m), spline(np.array(R.CONE_R)[:, None], m)[:, 0]
    C[0, 2] -= .016  # Tucked into the brim.
    T = unit(np.gradient(C, axis=0))
    a, t = np.linspace(0, tau, n), np.linspace(0, 1, m)
    x, rows, dents = vec(0, 1, 0), [], []  # The seam runs down the back.
    for i in range(m):
        x = unit(x - T[i] * x.dot(T[i]))
        y = np.cross(T[i], x)
        # Old felt sags into rolls where the cone bends.
        slump = (.022 + .062 * ramp(t[i], .30, .62)) * ramp(t[i], .10, .2) * (1.15 - .5 * np.sin(a)) * rolls(t[i] * 40 + 2.4 * np.sin(a + 1) + 1.3 * np.sin(2 * a), a, t[i] * 8)
        rr = r[i] * (1 + .07 * np.cos(a * 2) * (1 - t[i])) * (1 + slump + .05 * math.sin(pi * t[i]) * np.sin(a * 3 + t[i] * 9))
        rows.append(tilt(C[i] + (rr * np.cos(a))[:, None] * x + (rr * np.sin(a))[:, None] * y))
        dents.append(np.clip(-slump * 6, 0, .55))
    cone = Patch(np.array(rows), tilt(C)[:, None])
    at = np.repeat(t * (len(R.CONE) - 1), n)
    k = [ramp(at, lo, hi) for lo, hi in ((3.2, 5.0), (5.2, 6.8), (7.2, 8.4))]
    w = F.blend(len(at), Hat=1 - k[0], HatTip1=k[0] * (1 - k[1]), HatTip2=k[0] * k[1] * (1 - k[2]), HatTip3=k[0] * k[1] * k[2])
    cone.grid(cloth["cloth"], lambda p: w, tile=TILE, tint=1 - np.array(dents)[..., None])
    u = np.linspace(0, 1, 81)
    cloth["leather"].grid([cone.at(u, v, off) for v, off in ((0, -.003), (0, .0022), (.008, .0026), (.016, .0026), (.024, .0020))], "Hat", tint=(.50, .42, .52))
    cloth["leather"].grid([cone.at(u, 0, off) - (0, 0, d) for d, off in ((.009, -.006), (.009, -.001), (.004, .0026), (-.002, .0028))], "Hat", tint=(.50, .42, .52))  # The sweatband shows under the brim.
    trim(cloth, cone, u, .030, .056, "Hat", knot=True, inward=(0, 1), off=.0052, repeat=.58)
    for v in (.030, .118):
        cone.cord(cloth["metal"], u, v, .0046, "Hat", off=.005, tint=BRONZE)
    # A broad brim that dips a little over the brow and to both sides.
    s, b = np.meshgrid(np.linspace(0, 1, 12), np.linspace(pi, 3 * pi, 121), indexing="ij")
    inner = R.CONE_R[0] * (1 + .07 * np.cos(b * 2)) * .93
    rad = inner + (.158 + .012 * np.cos(b * 2 + .5)) * s
    side = np.abs(np.sin(b))
    z = (-.052 * side ** 2 + .012 * np.cos(b) - .020) * s ** 1.4 + (.011 * np.sin(b * 3 + .8) + .006 * np.sin(b * 5 + 2)) * s ** 1.4 + .012 * s ** 5
    P = Patch(tilt(np.stack([rad * np.sin(b), -rad * np.cos(b), z], -1)), tilt(np.zeros(3)) - (0, 0, .8))
    P.grid(cloth["cloth"], "Hat", off=.0035, tile=TILE)
    P.grid(cloth["cloth"], "Hat", off=-.0035, nu=81, nv=8, tile=TILE, tint=(.50, .45, .54), inside=True)
    u = np.linspace(0, 1, 121)
    for off in (.0062, -.0062):
        P.cord(cloth["metal"], u, .985, .0022, "Hat", off=off, tint=BRONZE, n=4)
    P.cord(cloth["cloth"], u, 1, .0062, "Hat", n=7, tint=(.72, .62, .74))
    hat_charms(cloth, P)


def hat_charms(cloth, brim):
    """Crescent and sun on a chain that is hooked back to the brim."""
    metal = cloth["metal"]
    tip = tilt(R.CONE[-1])
    metal.tube([tip + (0, 0, .020), tip + (0, 0, .004), tip - (0, 0, .008)], [.0125, .0120, .0070], "HatTip3", 10, GOLD)
    n = unit(vec(-.25, -1, .05))
    fr = frame(n)
    chain(metal, [tip - (0, 0, .004), tip - (0, 0, .034)], "HatTip3", .0070, .0016, GOLD)
    moon(metal, tip - (0, 0, .062), fr, .026, "HatTip3", GOLD)
    chain(metal, [tip - (0, 0, .086), tip - (0, 0, .108)], "HatTip3", .0066, .0015, GOLD)
    c = tip - (0, 0, .144)
    solid_star(metal, c, fr, .040, "HatTip3", 8, .46, .008, .78, pi / 2, GOLD)
    torus(metal, c + n * .004, fr, .0165, .0034, "HatTip3", 20, 5, OLDGOLD)
    cloth["gem"].ball(c + n * .005, (.0125, .0090, .0125), "HatTip3", 10, 6, VIOLET)
    u = .5 - 1.20 / tau  # His right side, a little forward.
    hook = brim.at(u, .96, .006)
    path = sag(c + vec(.012, 0, .012), hook, .050, 26)
    W = lambda p: (lambda k: F.blend(len(p), HatTip3=1 - k, Hat=k))(ramp(np.linalg.norm(p - c, axis=1) / np.linalg.norm(hook - c), .05, .95))
    chain(metal, path, W, .0060, .0013, OLDGOLD)
    metal.ball(hook, .0062, "Hat", 8, 5, GOLD)


EARRINGS = (-1,) if "--right-ear" in sys.argv else (1,)  # One only: his left ear, where the hair is short.


def jewels(cloth, neck):
    """Necklace with a worn silver coin, and a wheel earring with fringes of fine chain."""
    metal = cloth["metal"]
    W = R.torso_weights
    drop = []
    for k in np.linspace(-1, 1, 41):
        a = k * 2.2
        z = 1.868 - .092 * (.5 + .5 * math.cos(k * pi)) ** 1.1
        r = neck.radial(np.array([a]), np.array([z]), .020)[0]
        drop.append(vec((r + .007) * math.sin(a), .020 - (r + .007) * math.cos(a), z))
    chain(metal, drop, W, .0092, .0021, SILVER)
    c = drop[20] + vec(0, -.006, -.030)
    fr = frame(unit(vec(0, -1, .25)))
    metal.ball(c + (0, 0, .024), .0055, "Chest", 8, 5, SILVER)
    a = np.linspace(0, tau, 29)[:-1]
    rows = [c + np.stack([k * .0225 * np.cos(a), k * .0225 * np.sin(a), 0 * a + h], -1) @ fr for k, h in ((.4, -.004), (1, -.003), (1.03, .001), (.92, .003), (.84, .0015), (.02, .0020))]
    metal.grid(rows, "Chest", tint=(.62, .63, .66), closed=True)
    solid_star(metal, c + fr[2] * .002, fr, .0175, "Chest", h=.0028, tint=SILVER)
    for s in EARRINGS:
        lobe = HEAD + HS * (vec(-.1290, -.046, -.0560) if s < 0 else vec(.1010, .0050, -.0560))  # On his right it would hang in front of the long hair.
        fr = frame(unit(vec(s * .75, -.66, 0)))
        metal.tube([lobe + (0, 0, .006), lobe + fr[2] * .006, lobe - (0, 0, .006)], .0014, "Head", 5, SILVER)
        c = lobe - (0, 0, .026) + fr[2] * .004
        wheel(metal, c, fr, .0200, "Head", SILVER)
        cloth["gem"].ball(c + fr[2] * .004, .0035, "Head", 6, 4, (.84, .20, .34))
        for i in range(5):
            x = (i - 2) * .0074
            q = c + fr[0] * x - (0, 0, math.sqrt(max(.0200 ** 2 - x * x, 0)))
            L = .050 - .0045 * abs(i - 2)
            chain(metal, [q, q - (0, 0, L)], "Head", .0046, .0010, SILVER)
            metal.ball(q - (0, 0, L + .004), (.0026, .0026, .0055), "Head", 5, 4, SILVER)


def rings(cloth):
    """Nine rings, no two alike; the smith's designs come from scripts/looks/logan_rings.py."""
    import logan_rings as L
    worn = {"Left": {"Thumb": L.signet, "Index": L.amethyst, "Middle": L.emerald, "Ring": L.serpent},
            "Right": {"Thumb": L.runes, "Index": L.star, "Middle": L.ruby, "Ring": L.crescent, "Little": L.trio}}
    cast = Caster(*B.hand_field().mesh())
    grow = 1.55  # The designs were drawn for a smaller man.
    for side, made in worn.items():
        s = 1 if side == "Left" else -1
        for name, design in made.items():
            row = next((q for q in zip(R.FINGERS, R.CURL) if q[0][0] == name), None)
            q = R.finger(*row) if row else R.THUMB
            a, b = q[0 if row else 1], q[1 if row else 2]
            c, axis = lerp(a, b, .58 if row else .50), unit(b - a)
            up = vec(1, 0, 0) if row else unit(vec(.55, -.85, 0))
            up = unit(up - axis * (up @ axis))
            over = np.cross(axis, up)
            t = np.linspace(0, tau, 24, endpoint=False)
            hits = cast.ray(c, np.cos(t)[:, None] * up + np.sin(t)[:, None] * over, .02)
            d = np.cos(t)[:, None] * up + np.sin(t)[:, None] * over
            good = np.isfinite(hits) & (hits < .014)
            c = c + (d[good] * (hits[good] - np.median(hits[good]))[:, None]).mean(0)
            r = float(np.quantile(hits[good], .72)) * R.HAND_SCALE

            class Finger:
                pass
            f, o = Finger(), R.place(c, s)[0]
            turn = lambda w: unit(R.place(c + w * .01, s)[0] - o)
            f.R, f.c, f.a, f.o = r / grow, vec(0, 0, 0), turn(axis), turn(up)
            f.s = np.cross(f.a, f.o)
            smith = L.Smith()
            smith.put(f)
            design(smith)
            for material, (p, _, tint, faces) in smith.m.finish().items():
                cloth[material].add(o + p * grow, faces, f"{side}{name}1" if row else f"{side}Thumb2", tint=tint)
