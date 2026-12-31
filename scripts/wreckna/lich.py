"""Wreckna's figure: bones, grave clothes and the regalia of the three Phylacteries.

World space matches the board: z up, one unit is roughly a metre, face toward -Y.
He has no legs. Everything below the belt is torn cloth hanging in the air.
"""
import math

import numpy as np

import figure as K  # Kazka's mesh toolkit; her sizes are not used here.
import skull as S
from figure import blend, chain, lerp, ramp

pi, tau = math.pi, 2 * math.pi
HEAD, HEAD_SCALE = np.array((0, -.050, 2.105)), 1.07
SHOULDER, ELBOW, WRIST = (np.array(v) for v in ((.232, .012, 1.800), (.492, .024, 1.610), (.732, -.010, 1.446)))
HAND_SCALE = 1.06
ROBE, CAPE = 8, 5
BOOK = np.array((.66, -.42, 1.46))  # Bind position; the clips place it.
JOINTS, BONES = K.JOINTS, K.BONES

STEEL, BRONZE, IRON = (.40, .43, .50), (.50, .375, .235), (.20, .20, .245)
GOLD, GILT = (.98, .72, .33), (1.0, .82, .46)
OXBLOOD, RUBY, SAPPHIRE = (.66, .055, .085), (1, .16, .12), (.20, .62, 1.0)
CROWN = (.33, .43, .58)


def cape_axis(i, z):
    a = (i - (CAPE - 1) / 2) * .62  # Zero is the middle of the back.
    t = np.clip((1.86 - z) / 1.70, 0, 1)
    return np.array(((.24 + .26 * t) * math.sin(a), .06 + (.17 + .27 * t) * math.cos(a), z))


def build_joints():
    JOINTS.clear()
    j = K.joint
    j("Hips", (0, .02, 1.22), (0, .02, 1.38))
    j("Spine", (0, .02, 1.38), (0, .035, 1.58), "Hips")
    j("Chest", (0, .035, 1.58), (0, .035, 1.84), "Spine")
    j("Neck", (0, .035, 1.84), (0, -.005, 1.985), "Chest")
    j("Head", (0, -.005, 1.985), (0, -.005, 2.30), "Neck")
    hinge = HEAD + HEAD_SCALE * np.array((0, .018, -.034))
    j("Jaw", hinge, hinge + (0, -.16, -.12), "Head")
    j("Pendant", (0, -.150, 1.735), (0, -.185, 1.50), "Chest")
    for side, s in (("Left", 1), ("Right", -1)):
        m = np.array((s, 1, 1))
        j(f"{side}Arm", SHOULDER * m, ELBOW * m, "Chest")
        j(f"{side}ForeArm", ELBOW * m, WRIST * m, f"{side}Arm")
        j(f"{side}Hand", WRIST * m, (WRIST + (WRIST - ELBOW) * .4) * m, f"{side}ForeArm")
        for name, q in finger_joints(s).items():
            j(f"{side}{name}1", q[0], q[1], f"{side}Hand")
            j(f"{side}{name}2", q[1], q[2], f"{side}{name}1")
    mid = lerp(ELBOW, WRIST, .50)
    j("LeftSleeve1", mid, mid + (0, .02, -.24), "LeftForeArm")
    j("LeftSleeve2", mid + (0, .02, -.24), mid + (0, .04, -.50), "LeftSleeve1")
    for i in range(ROBE):
        a = tau * i / ROBE
        top, middle, low = (robe_axis(z, a) for z in (1.20, .72, .20))
        j(f"Robe{i}A", top, middle, "Hips")
        j(f"Robe{i}B", middle, low, f"Robe{i}A")
    for i in range(CAPE):
        p = [cape_axis(i, z) for z in (1.80, 1.28, .74, .16)]
        for k, letter in enumerate("ABC"):
            j(f"Cape{i}{letter}", p[k], p[k + 1], "Chest" if k == 0 else f"Cape{i}{'ABC'[k - 1]}")
    j("Book", BOOK, BOOK + (0, 0, .10))
    j("BookLeft", BOOK, BOOK + (-.20, 0, 0), "Book")
    j("BookRight", BOOK, BOOK + (.20, 0, 0), "Book")
    j("BookPage", BOOK + (0, 0, .012), BOOK + (.18, 0, .012), "Book")
    BONES[:] = JOINTS


def place_hand(p, s):
    """Hand clay to the wrist. The palm faces down in the rest pose."""
    p = np.atleast_2d(p)
    d = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
    down = np.array((0, 0, -1.0))
    palm = down - d * down.dot(d)
    palm /= np.linalg.norm(palm)
    thumb = np.cross(palm, d)
    thumb = thumb if thumb[1] < 0 else -thumb
    q = WRIST + HAND_SCALE * (p[:, :1] * -palm + p[:, 1:2] * -thumb + -p[:, 2:3] * d)
    return q * (s, 1, 1)


def finger_joints(s):
    return {n: place_hand(np.array(q), s) for n, q in S.hand_joints().items()}


def robe_profile(z):
    """Radii and rearward drift of the robe. It narrows again below the knees that are not there."""
    t = np.clip((1.40 - np.asarray(z, float)) / 1.24, 0, 1)
    swell = np.sin(np.clip(t / .20, 0, 1) * pi / 2)
    rx = .150 + .085 * swell + .175 * np.sin(np.clip(t / .82, 0, 1) * pi / 2) ** 1.4 - .075 * ramp(t, .76, 1.0)
    ry = .118 + .070 * swell + .165 * np.sin(np.clip(t / .82, 0, 1) * pi / 2) ** 1.4 - .070 * ramp(t, .76, 1.0)
    return rx, ry, .020 + .060 * t ** 1.8


def robe_axis(z, a):
    rx, ry, shift = robe_profile(z)
    return np.array((rx * math.sin(a), shift - ry * math.cos(a), z))


def robe_weights(p):
    w = np.zeros((len(p), len(BONES)))
    _, _, shift = robe_profile(p[:, 2])
    a = np.mod(np.arctan2(p[:, 0], -(p[:, 1] - shift)), tau) / tau * ROBE
    i0 = np.floor(a).astype(int) % ROBE
    t = a - np.floor(a)
    t = t * t * (3 - 2 * t)
    c = chain(p[:, 2], [("Hips", 1.27), ("A", .92), ("B", .46)])
    rows = np.arange(len(p))
    w[:, BONES.index("Hips")] = c["Hips"]
    for side, share in ((0, 1 - t), (1, t)):
        for part in "AB":
            index = np.array([BONES.index(f"Robe{i}{part}") for i in range(ROBE)])
            w[rows, index[(i0 + side) % ROBE]] += share * c[part]
    return w


def cape_weights(p):
    w = np.zeros((len(p), len(BONES)))
    a = np.arctan2(p[:, 0], np.maximum(p[:, 1] - .02, -.4)) / .62 + (CAPE - 1) / 2
    a = np.clip(a, 0, CAPE - 1.001)
    i0 = a.astype(int)
    t = a - i0
    t = t * t * (3 - 2 * t)
    c = chain(p[:, 2], [("Chest", 1.74), ("A", 1.48), ("B", 1.00), ("C", .50)])
    rows = np.arange(len(p))
    w[:, BONES.index("Chest")] = c["Chest"]
    for side, share in ((0, 1 - t), (1, t)):
        for part in "ABC":
            index = np.array([BONES.index(f"Cape{i}{part}") for i in range(CAPE)])
            w[rows, index[np.minimum(i0 + side, CAPE - 1)]] += share * c[part]
    return w


def torso_weights(p, arms=True):
    z, x = p[:, 2], np.abs(p[:, 0])
    c = chain(z, [("Neck", 1.98), ("Chest", 1.80), ("Spine", 1.50), ("Hips", 1.33)])
    arm = ramp(x + (1.80 - z) * .2, .20, .34) * ramp(z, 1.60, 1.70) * (.8 if arms else 0)
    for k in c:
        c[k] = c[k] * (1 - arm)
    c["LeftArm"], c["RightArm"] = arm * (p[:, 0] > 0), arm * (p[:, 0] <= 0)
    return blend(len(p), **c)


def tatter(a, seed, count=26, depth=1.0):
    """Ragged tongue lengths, 0..1, around a hem; sharp notches between torn strips."""
    r = np.random.default_rng(int(seed))
    out = np.zeros_like(a)
    # Strips of uneven width with frayed tips.
    edges = np.sort(np.concatenate([[0], np.cumsum(r.uniform(.45, 1.6, count))]))
    edges = edges / edges[-1] * tau
    length = r.uniform(.15, 1, count) ** 1.2
    q = np.mod(a, tau)
    k = np.clip(np.searchsorted(edges, q, "right") - 1, 0, count - 1)
    u = (q - edges[k]) / (edges[k + 1] - edges[k])
    lean = r.uniform(.3, .7, count)[k]
    tip = np.where(u < lean, u / lean, (1 - u) / (1 - lean))
    out = length[k] * tip ** .62
    out += .10 * np.abs(np.sin(q * 47 + seed)) * np.abs(np.sin(q * 19))
    return np.clip(out * depth, 0, 1.1)


# ---------------------------------------------------------------- bones

def bone_uv(p, scale=1.0, seed=0.0):
    return np.stack([np.arctan2(p[:, 0], p[:, 1]) / tau * 1.6 * scale + seed, p[:, 2] * 1.7 * scale + p[:, 1] * .5], -1)


def shaft(cloth, a, b, ra, rm, rb, weights, n=10, tint=(1, 1, 1), bow=(0, 0, 0)):
    """A long bone: swollen ends around a slim shaft."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.array((0, .05, .14, .30, .5, .70, .86, .95, 1))
    r = np.array((ra * .55, ra, ra * .92, rm * 1.05, rm, rm * 1.05, rb * .90, rb, rb * .55))
    P = a + (b - a) * t[:, None] + np.sin(t * pi)[:, None] * np.asarray(bow)
    cloth["bone"].tube(P, r, weights, n, tint, uv_scale=.4)


def skeleton(cloth):
    bone = cloth["bone"]
    p, f = K.simplify(*S.cranium(), 9500)
    front = np.clip(-p[:, 1] / .12, 0, 1)
    # Grime settles in the sockets, nose and temples.
    hollow = np.zeros(len(p))
    for s in (-1, 1):
        hollow = np.maximum(hollow, np.exp(-(((p[:, 0] - s * .05) / .034) ** 2 + ((p[:, 2] - .010) / .030) ** 2) ** 2) * ramp(p[:, 1], -.118, -.088) * (p[:, 1] < 0))
    hollow = np.maximum(hollow, np.exp(-((p[:, 0] / .020) ** 2 + ((p[:, 2] + .026) / .026) ** 2) ** 2) * ramp(p[:, 1], -.126, -.108) * (p[:, 1] < 0))
    tint = lerp(np.ones((len(p), 3)), np.array((.16, .10, .13)), np.clip(hollow, 0, 1)[:, None])
    tint *= (1 + .06 * front)[:, None]
    bone.add(HEAD + HEAD_SCALE * p, f, "Head", bone_uv(p, 3), tint)
    p, f = K.simplify(*S.jaw(), 3000)
    bone.add(HEAD + HEAD_SCALE * p, f, "Jaw", bone_uv(p, 3, .3), (.95, .93, .90))
    for a, b, r, lower in S.teeth():
        a, b = (HEAD + HEAD_SCALE * np.array(q) for q in (a, b))
        t = np.linspace(0, 1, 5)
        radii = HEAD_SCALE * r * (np.array((.72, 1, 1, .80, .30)) if abs(b[2] - a[2]) < .05 else np.array((.75, 1, .85, .50, .06)))
        bone.tube(a + (b - a) * t[:, None], radii, "Jaw" if lower else "Head", 7, (1.02, .90, .66), .80, (1.0, 0, 0))
    # Eyes: a hot pinprick and a ragged flame inside each socket.
    for s in (-1, 1):
        c = HEAD + HEAD_SCALE * S.EYE * (s, 1, 1)
        # Almond slits: flat on top under the brow, slanting down toward the nose.
        rows = []
        for b in np.linspace(-pi / 2 * .97, pi / 2 * .97, 9):
            row = []
            for j in range(18):
                k = tau * j / 18
                x, z = .0260 * math.cos(b) * math.cos(k), math.cos(b) * math.sin(k)
                z = z * (.0068 if z > 0 else .0148) * (1 - .55 * abs(x / .0260) ** 2)
                row.append(c + (s * (x * .93 - z * .36), -.0095 * math.sin(b) - .002, z * .93 + x * .36 - .001))
            rows.append(row)
        hot = np.array([[lerp((.34, .66, 1.0), (1.5, 1.35, 1.2), max(0, math.sin(b)) ** 3) for _ in range(18)] for b in np.linspace(-pi / 2, pi / 2, 9)])
        cloth["soul"].grid(rows, "Head", tint=hot, closed=True, cap=True, flip=s > 0)
    # Neck and spine.
    path = np.array([(0, .045, 1.33), (0, .062, 1.50), (0, .078, 1.66), (0, .070, 1.80), (0, .040, 1.90), (0, .010, 1.99), (0, -.002, 2.05)])
    k = np.linspace(0, len(path) - 1, 19)
    spots = np.stack([np.interp(k, range(len(path)), path[:, i]) for i in range(3)], -1)
    for i, q in enumerate(spots):
        w = torso_weights(np.repeat(q[None], 1, 0), False)
        r = .036 - .0006 * i
        for shape, offset in (((r, r * .82, .019), (0, 0, 0)), ((r * .45, .034, .011), (0, .030, -.010)), ((.052, .012, .010), (0, .012, 0))):
            bone.ball(q + offset, shape, np.repeat(w, 8 * 6, 0), 8, 5, (.88, .84, .78))
    # Ribs wrap forward and down to a cracked sternum.
    for i in range(6):
        z = 1.800 - i * .058
        rx = (.120, .146, .158, .160, .150, .130)[i]
        ry = (.095, .115, .126, .130, .126, .112)[i]
        end = (pi - .16) if i < 5 else pi * .66
        for s in (-1, 1):
            a = np.linspace(.12, end, 13)
            P = np.stack([s * rx * np.sin(a), .010 + ry * np.cos(a) * np.where(np.cos(a) > 0, .62, 1.05), z + .030 * np.sin(a) - .070 * (a / pi) ** 1.5], -1)
            snapped = 9 if (i, s) == (3, 1) else 13  # One rib is broken off.
            bone.tube(P[:snapped], np.linspace(.0125, .0105, snapped), torso_weights(P[:snapped], False), 7, (.94, .91, .85), .78, None, .5)
    bone.tube([(0, -.108, 1.765), (0, -.122, 1.725), (0, -.130, 1.640), (0, -.132, 1.545), (0, -.126, 1.485)], [.020, .031, .022, .024, .007], "Chest", 9, (.96, .93, .87), .45, (1.0, 0, 0))
    for s in (-1, 1):
        shaft(cloth, (s * .020, -.106, 1.790), tuple(SHOULDER * (s, 1, 1) + (0, -.030, .030)), .017, .0115, .018, "Chest", bow=(0, -.018, .016))
    # A caged soul burns where the heart was.
    P = np.array([(0, -.018, 1.545), (0, -.020, 1.590), (.004, -.020, 1.645), (-.004, -.016, 1.700), (.004, -.010, 1.755)])
    cloth["soul"].tube(P, [.008, .030, .032, .016, .002], "Chest", 12, (.55, .80, 1.0))
    # Arms: a humerus, then the ulna and radius side by side.
    for name, s in (("Left", 1), ("Right", -1)):
        m = np.array((s, 1, 1))
        sh, el, wr = SHOULDER * m, ELBOW * m, WRIST * m
        shaft(cloth, sh, el, .034, .0175, .029, f"{name}Arm", 11)
        d = (wr - el) / np.linalg.norm(wr - el)
        side = np.cross(d, (0, 0, 1.0))
        side /= np.linalg.norm(side)
        bone.ball(el, (.030, .030, .030), f"{name}ForeArm", 10, 7)
        shaft(cloth, el + side * .013, wr + side * .017, .021, .0115, .017, f"{name}ForeArm", 9, bow=side * .014)
        shaft(cloth, el - side * .013, wr - side * .017, .018, .0105, .020, f"{name}ForeArm", 9, bow=-side * .014)
    hp, hf = K.simplify(*S.hand(), 3000)
    for name, s in (("Left", 1), ("Right", -1)):
        q = place_hand(hp, s)
        tips = np.min([np.linalg.norm(q - r[3], axis=1) for r in finger_joints(s).values()], 0)
        tint = lerp(np.ones(3), (.36, .27, .26), ramp(tips, .060, .005)[:, None])  # Blackened talons.
        cloth["bone"].add(q, hf if s > 0 else [r[::-1] for r in hf], hand_weights(q, name, s), bone_uv(hp, 2.4), tint)


def hand_weights(q, name, s):
    """The nearest finger bone owns a vertex; knuckles blend."""
    w = np.zeros((len(q), len(BONES)))
    rows = finger_joints(s)
    dist = []
    for r in rows.values():
        best = None
        for a, b in zip(r, r[1:]):
            ab = b - a
            u = np.clip((q - a) @ ab / ab.dot(ab), 0, 1)
            d = np.linalg.norm(q - (a + u[:, None] * ab), axis=1)
            best = d if best is None else np.minimum(best, d)
        dist.append(best)
    owner = np.argmin(dist, 0)
    for i, (finger, (a, b, c, _)) in enumerate(rows.items()):
        on = owner == i
        d0, d1 = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        w1 = ramp((q - a) @ d0, -.010, .010)
        w2 = ramp((q - b) @ d1, -.009, .009) * w1
        w[on, BONES.index(f"{name}{finger}1")] = (w1 * (1 - w2))[on]
        w[on, BONES.index(f"{name}{finger}2")] = w2[on]
        w[on, BONES.index(f"{name}Hand")] = (1 - w1)[on]
    return w


# ---------------------------------------------------------------- cloth

def fold(aa, pleats, seed):
    q = aa * pleats + 1.2 * np.sin(aa * 3 + seed) + .8 * np.sin(aa * 5 - seed * 2)
    return (1 - np.abs(np.sin(q / 2)) ** .8) * 2 - .8


def robe(cloth):
    def surface(z, a, offset, pleats, depth, seed):
        rx, ry, shift = robe_profile(z)
        t = np.clip((1.40 - z) / 1.24, 0, 1)
        g = fold(a, pleats, seed)
        amount = depth * np.minimum(1, t * 6) * (.25 + .75 * t ** .7)
        slow = .022 * t ** 1.4 * np.sin(a * 4 + seed + t * 3)
        x = (rx + offset + g * amount + slow) * np.sin(a)
        y = shift - (ry + offset + g * amount + slow) * np.cos(a)
        return np.stack([x, y, z], -1), np.clip(.5 - g * .5, 0, 1) * np.minimum(1, t * 5)

    def layer(key, rows, cols, gap, top, low, reach, offset, pleats, depth, seed, count, tint, uv_low, flip=True, solid=False):
        s = np.linspace(0, 1, cols)
        tt, ss = np.meshgrid(np.linspace(0, 1, rows) ** .92, s, indexing="ij")
        opening = gap[0] + (gap[1] - gap[0]) * ramp(tt, 0, 1)
        aa = opening + ss * (tau - 2 * opening)
        hem = low + reach * (1 - tatter(ss[0] * tau * .999, seed, count))
        z = top - (top - hem[None]) * tt
        p, crease = surface(z, aa, offset, pleats, depth, seed)
        w = robe_weights(p.reshape(-1, 3))
        edge = ramp(tt, .86, 1)
        shade = (1 - .50 * crease - .28 * edge)[..., None] * np.asarray(tint)
        uv = np.stack([aa / tau, uv_low + (z - low) / (top - low) * (1 - uv_low)], -1)
        cloth[key].grid(p, w, uv, shade, flip=flip)
        return p, w.reshape(rows, cols, -1)

    # A black shift closes the inside, so nothing shows where legs should be.
    layer("shroud", 10, 130, (0, 0), 1.385, .30, .34, -.034, 22, .022, 4.0, 40, (.55, .52, .62), 0)
    layer("shroud", 7, 110, (0, 0), 1.30, .22, .42, -.075, 18, .018, 9.0, 34, (.32, .30, .38), 0)
    # Embroidered velvet, open in front and torn into strips behind.
    p, w = layer("velvet", 19, 200, (.20, .46), 1.395, .17, .40, .006, 19, .036, 2.0, 34, (1, 1, 1), 0)
    for j in (0, -1):
        cloth["metal"].tube(p[:-2, j] + (0, -.004, 0), .0068, w[:-2, j], 6, BRONZE)
    # Tabard down the front.
    rows, cols = 22, 11
    tt, s = np.meshgrid(np.linspace(0, 1, rows), np.linspace(-1, 1, cols), indexing="ij")
    low = .30 + .13 * np.abs(s[0]) ** 1.2 + np.array([.07, 0, .05, .01, .04, 0, .05, .02, .08, .01, .09])
    z = 1.375 - (1.375 - low[None]) * tt
    half = .078 + .034 * tt
    rx, ry, shift = robe_profile(z)
    p = np.stack([s * half, shift - (ry + .040 + .010 * np.sin(tt * 9) * tt) * np.cos(np.clip(s * half / rx, -1, 1)), z], -1)
    w = robe_weights(p.reshape(-1, 3))
    cloth["tabard"].grid(p, w, np.stack([(s + 1) / 2, (z - .30) / 1.075], -1), (1 - .3 * tt)[..., None] * np.ones(3), flip=True)
    w = w.reshape(rows, cols, -1)
    for j in (0, cols - 1):
        cloth["metal"].tube(p[:, j] + (0, -.003, 0), .0060, w[:, j], 6, BRONZE)

    # Belt of black iron plates with a death's-head buckle.
    n = 72
    aa = np.linspace(0, tau, n + 1)[:-1]
    rx, ry, shift = robe_profile(1.365)
    band = np.array([[((rx + .034 + o) * math.sin(a), shift - (ry + .040 + o) * math.cos(a), 1.352 + dz - .020 * math.cos(a)) for a in aa]
                     for dz, o in ((-.040, 0), (-.032, .010), (0, .013), (.032, .010), (.040, 0))])
    cloth["metal"].grid(band, "Hips", tint=IRON, closed=True)
    loop = list(range(n)) + [0]
    for k in (0, 4):
        cloth["metal"].tube(band[k][loop], .0075, "Hips", 6, BRONZE)
    for j in range(6, n, 6):
        d = band[2, j] - (0, shift, band[2, j, 2])
        cloth["metal"].ball(band[2, j] + d * .03, (.013, .013, .020), "Hips", 6, 4, BRONZE)
    c = band[2, 0] + (0, -.012, .004)
    mini_skull(cloth, c, .058, "Hips", (.86, .80, .70))
    cloth["metal"].tube([c + (.074 * math.sin(a), .006, .066 * math.cos(a)) for a in np.linspace(0, tau, 25)], .0100, "Hips", 7, BRONZE)
    # Chains swag from the belt and carry small charms.
    for s in (-1, 1):
        links(cloth, [band[1, 4 * s], (s * .17, -.265, 1.205), band[1, 11 * s]], "Hips", BRONZE, .0065)
        a = s * 1.05
        q = robe_axis(1.31, a) + np.array((math.sin(a), -math.cos(a), 0)) * .055
        drop = [q, q + (s * .012, -.012, -.11), q + (s * .022, -.028, -.23)]
        links(cloth, drop, robe_weights(np.array(drop)), BRONZE, .0060)
        if s > 0:
            mini_skull(cloth, drop[-1] + np.array((0, -.004, -.045)), .038, robe_weights(drop[-1][None]), (.90, .84, .72))
        else:
            e = drop[-1] + np.array((0, 0, -.045))
            cloth["metal"].tube([e + (0, 0, .045), e + (0, 0, .025), e - (0, 0, .035)], [.006, .020, .016], np.repeat(robe_weights(drop[-1][None]), 3, 0), 8, BRONZE)


def mini_skull(cloth, c, r, w, tint):
    c = np.asarray(c, float)

    def spread(n):
        return w if isinstance(w, str) else np.repeat(w, n, 0)
    cloth["bone"].ball(c + (0, 0, r * .18), (r * .80, r * .72, r * .74), spread(12 * 9), 12, 8, tint)
    cloth["bone"].tube([c + (0, -r * .16, -r * .18), c + (0, -r * .22, -r * .52), c + (0, -r * .20, -r * .92)], [r * .52, r * .46, r * .34], spread(3), 10, tint, .8, (1.0, 0, 0))
    for s in (-1, 1):
        cloth["shroud"].ball(c + (s * r * .33, -r * .60, r * .10), (r * .23, r * .16, r * .21), spread(8 * 6), 8, 5, (.10, .08, .10))
    cloth["shroud"].ball(c + (0, -r * .70, -r * .26), (r * .10, r * .08, r * .14), spread(6 * 5), 6, 4, (.10, .08, .10))
    for k in range(-2, 3):
        cloth["shroud"].tube([c + (k * r * .15, -r * .60, -r * .56), c + (k * r * .14, -r * .53, -r * .88)], r * .022, spread(2), 4, (.12, .09, .10))


def links(cloth, guide, w, tint, size, key="metal"):
    """Interlocking chain along a sagging polyline."""
    G = np.array(guide, float)
    fine = np.linspace(0, len(G) - 1, 40)
    if len(G) == 3:
        t = fine / 2
        P = ((1 - t) ** 2)[:, None] * G[0] + (2 * t * (1 - t))[:, None] * (2 * G[1] - (G[0] + G[2]) / 2) + (t ** 2)[:, None] * G[2]
    else:
        P = np.stack([np.interp(fine, range(len(G)), G[:, i]) for i in range(3)], -1)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    count = max(2, int(length[-1] / (size * 3.1)))
    for i in range(count):
        at = (i + .5) / count * length[-1]
        c = np.array([np.interp(at, length, P[:, k]) for k in range(3)])
        e = np.array([np.interp(at + .01, length, P[:, k]) - np.interp(at - .01, length, P[:, k]) for k in range(3)])
        e /= np.linalg.norm(e) + 1e-9
        u = np.cross(e, (0, 1.0, .1))
        u /= np.linalg.norm(u)
        v = np.cross(e, u)
        side = u if i % 2 else v
        ring = [c + e * math.cos(a) * size * 2.1 + side * math.sin(a) * size * 1.25 for a in np.linspace(0, tau, 9)]
        if isinstance(w, str):
            weight = w
        else:
            f = (i + .5) / count * (len(w) - 1)
            a, b = int(f), min(int(f) + 1, len(w) - 1)
            weight = np.repeat((w[a] * (1 - f + a) + w[b] * (f - a))[None], 9, 0)
        cloth[key].tube(ring, size * .42, weight, 4, tint)


def jacket(cloth):
    """Robe bodice hanging open over the ribs, a cowl and a torn shoulder mantle."""
    rows, cols = 13, 84
    tt, ss = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing="ij")
    z = 1.845 - .47 * tt
    gap = .80 * (1 - ramp(tt, .20, .96)) + .16
    aa = gap + ss * (tau - 2 * gap)
    rx = .205 - .034 * ramp(tt, .1, 1) - .050 * ramp(tt, .20, 0)
    ry = .176 - .032 * ramp(tt, .1, 1) - .040 * ramp(tt, .20, 0)
    g = fold(aa, 17, 1.0) * (.007 + .006 * tt)
    p = np.stack([(rx + g) * np.sin(aa), .020 - (ry + g) * np.cos(aa), z], -1)
    w = torso_weights(p.reshape(-1, 3))
    shade = (.94 - 28 * (np.maximum(0, .006 - g)))[..., None] * np.ones(3)
    cloth["velvet"].grid(p, w, np.stack([aa / tau, .62 + .36 * (1 - tt)], -1), shade, flip=True)
    wg = w.reshape(rows, cols, -1)
    for j in (0, -1):
        cloth["metal"].tube(p[1:, j] + (0, -.003, 0), .0085, wg[1:, j], 7, BRONZE)

    # Mantle: overlapping torn layers across the shoulders and back.
    for layer, (rx0, reach, seed, tint) in enumerate(((.300, .40, 3.0, .74), (.262, .27, 7.0, 1.0))):
        rows, cols = 10, 150
        tt, ss = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing="ij")
        gap = .62 + .22 * tt
        aa = gap + ss * (tau - 2 * gap)
        side, back = np.abs(np.sin(aa)), np.maximum(0, -np.cos(aa))
        long = reach * (.40 + .60 * tatter(ss * tau * .999, seed, 24)) * (.72 + .65 * back)
        out = np.sin(np.minimum(1, tt * 1.7) * pi / 2)
        g = fold(aa, 13, seed) * .016 * tt
        r = .110 + (rx0 - .110) * out + g
        x = r * np.sin(aa) * (.62 + .40 * side)
        y = .040 - (r * .66 + .03 * tt * back) * np.cos(aa)
        z = 1.935 - .075 * out * (1 - .35 * side) - .015 * layer * 0 - long * np.maximum(0, tt - .30) / .70 + .012 * (1 - layer)
        p = np.stack([x, y, z], -1)
        w = torso_weights(p.reshape(-1, 3))
        shade = (tint * (1 - .30 * ramp(tt, .8, 1) - 9 * np.maximum(0, .006 - g) * tt))[..., None] * np.ones(3)
        cloth["velvet"].grid(p, w, np.stack([aa / tau * 1.0, .98 - .32 * tt], -1), shade, flip=True)
    # The lowered hood: a heavy roll of cloth around the neck, deep at the back.
    n, m = 72, 12
    rowsp, tint, weights = [], [], []
    for j in range(m):
        b = tau * j / m
        row, shade = [], []
        for i in range(n):
            a = tau * i / n
            back = max(0, -math.cos(a))
            thick = .036 + .026 * back + .007 * math.sin(a * 9 + 1.5 * math.sin(a * 4)) + .005 * math.sin(a * 23 + b * 2)
            centre = np.array((.136 * math.sin(a), .024 - .116 * math.cos(a) + .030 * back, 1.895 + .085 * back - .062 * max(0, math.cos(a)) ** 2))
            out = np.array((math.sin(a), -math.cos(a), 0))
            crease = .75 + .25 * math.sin(b * 3 + a * 6 + 2 * math.sin(a * 5))
            row.append(centre + out * thick * math.cos(b) * (1 + .12 * crease) + np.array((0, 0, thick * (1.15 + .7 * back) * math.sin(b))))
            shade.append((.62 + .40 * crease,) * 3)
        rowsp.append(row)
        tint.append(shade)
    p = np.array(rowsp + [rowsp[0]])
    w = blend(p.shape[0] * n, Chest=.78, Neck=.22)
    uv = np.stack(np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(.70, .98, m + 1)), -1)
    cloth["velvet"].grid(p, w, uv, np.array(tint + [tint[0]]), closed=True, flip=False)


def left_sleeve(cloth):
    d = (WRIST - SHOULDER) / np.linalg.norm(WRIST - SHOULDER)
    u = np.array((0, 1.0, 0))
    v = np.cross(d, u)
    v = v if v[2] < 0 else -v
    m, n = 24, 84
    aa = np.linspace(0, tau, n + 1)[:-1]
    down = np.cos(aa) * .5 + .5
    fray = tatter(aa, 12, 22)
    rows, tints, hangs = [], [], []
    for t in np.linspace(0, 1, m):
        k = t * 2 * .93
        c = lerp(SHOULDER - d * .03, ELBOW, k) if k < 1 else lerp(ELBOW, WRIST, k - 1)
        bell = float(ramp(t, .34, 1.0)) ** 1.2
        g = np.sin(aa * 9 + 1.5 * np.sin(aa * 2)) * (.006 + .009 * bell)
        r = .080 - .014 * ramp(t, .1, .4) + .018 * ramp(t, .5, 1)
        hang = bell * down ** 1.7 * (.34 + .30 * fray * float(ramp(t, .55, 1)))
        ring = c + (r + g)[:, None] * (np.sin(aa)[:, None] * u * (1 - .45 * bell * down[:, None]) + np.cos(aa)[:, None] * v)
        ring = ring + np.stack([-.16 * hang, .10 * hang, -hang], -1) - d * (.05 * fray * float(ramp(t, .8, 1)))[:, None]
        rows.append(ring)
        hangs.append(hang)
        tints.append((1 - np.clip(.5 - g / .024, 0, 1) * .45)[:, None] * np.ones(3) * (1 - .25 * float(ramp(t, .85, 1))))
    p, hang = np.array(rows), np.array(hangs).reshape(-1)
    along = np.repeat(np.linspace(0, 1, m), n)
    s1, s2 = ramp(hang, .04, .20), ramp(hang, .22, .50)
    fore, shoulder = ramp(along, .46, .62), 1 - ramp(along, -.02, .12)
    w = blend(m * n, Chest=shoulder * .5, LeftArm=(1 - fore) * (1 - shoulder * .5), LeftForeArm=fore * (1 - s1), LeftSleeve1=fore * s1 * (1 - s2), LeftSleeve2=fore * s1 * s2)
    vv = np.linspace(.98, .02, m)[:, None] * np.ones((1, n + 1))
    uu = np.linspace(0, .5, n + 1)[None] * np.ones((m, 1))
    cloth["velvet"].grid(p, w, np.stack([uu, vv], -1), np.array(tints), closed=True, flip=True)
    axis = p.mean(1, keepdims=True)
    lining = p + (axis - p) * .06
    cloth["shroud"].grid(lining[10:], w.reshape(m, n, -1)[10:].reshape(-1, w.shape[-1]), tint=(.62, .34, .52), closed=True)


def right_sleeve(cloth):
    """Ripped away above the elbow, baring the casting arm."""
    m = np.array((-1, 1, 1))
    d = (ELBOW - SHOULDER) / np.linalg.norm(ELBOW - SHOULDER)
    u = np.array((0, 1.0, 0))
    v = np.cross(d, u)
    n = 90
    aa = np.linspace(0, tau, n + 1)[:-1]
    fray = tatter(aa, 5, 15)
    rows, tints = [], []
    for t in np.linspace(0, 1, 9):
        g = np.sin(aa * 7 + 1) * .007
        length = -.03 + t * (.10 + .15 * fray)
        rows.append(SHOULDER + d * length[:, None] + (.080 - .010 * t + g + .012 * fray * t)[:, None] * (np.sin(aa)[:, None] * u + np.cos(aa)[:, None] * v) - np.stack([0 * aa, 0 * aa, .035 * fray * t], -1))
        tints.append((1 - .25 * t - np.clip(-g * 50, 0, .4))[:, None] * np.ones(3))
    p = np.array(rows)
    along = np.repeat(np.linspace(0, 1, 9), n)
    uu, vv = np.meshgrid(np.linspace(.5, 1, n + 1), np.linspace(.98, .75, 9))
    cloth["velvet"].grid(p * m, blend(9 * n, Chest=(1 - along) * .5, RightArm=.5 + along * .5), np.stack([uu, vv], -1), np.array(tints), closed=True, flip=False)


def horn(mesh, base, direction, up, length, r, w, tint, curve=.35, n=7, flat=.7):
    """A curved, tapering spike."""
    base, d, up = (np.asarray(q, float) for q in (base, direction, up))
    d = d / np.linalg.norm(d)
    t = np.linspace(0, 1, 7)[:, None]
    P = base + d * length * t + up * length * curve * t ** 2
    wide = np.cross(d, up)
    mesh.tube(P, r * np.array((1.15, 1.0, .82, .62, .42, .21, .02)), w, n, tint, flat, wide if np.linalg.norm(wide) > .1 else None)


def dome(mesh, c, radii, s, w, tint, lat=(0, 1.35), lon=(-1.6, 1.6), lift=0.0, rim=None, n=20, m=9, tilt=.42, rim_r=.0075):
    """Pauldron plate: part of an ellipsoid around the outward axis."""
    axis = np.array((s * math.cos(tilt), 0, math.sin(tilt)))
    fwd = np.array((0, -1.0, 0))
    up = np.cross(axis, fwd) * (1 if s < 0 else -1)
    if up[2] < 0:
        up = -up
    rows = []
    for a in np.linspace(*lat, m):
        row = []
        for b in np.linspace(*lon, n):
            q = math.cos(a) * axis * (radii[0] + lift) + math.sin(a) * (math.cos(b) * up * (radii[2] + lift) + math.sin(b) * fwd * (radii[1] + lift))
            row.append(np.asarray(c) + q)
        rows.append(row)
    p = np.array(rows)
    uv = np.stack(np.meshgrid(np.linspace(0, .6, n), np.linspace(0, .5, m)), -1)
    mesh.grid(p, w, uv, tint, flip=s < 0)
    inner = p - (p - np.asarray(c)) * .06
    mesh.grid(inner, w, uv, tuple(np.array(tint) * .45), flip=s > 0)
    if rim is not None:
        rim[0].tube(np.concatenate([p[::-1, 0], p[0, :], p[:, -1]]) if lat[0] > .1 else p[-1], rim_r, w, 6, rim[1])
        if lat[0] > .1:
            rim[0].tube(p[-1], rim_r, w, 6, rim[1])
    return p


def pauldrons(cloth):
    """Corroded bronze; the right one gives way to the Gauntlet of Might."""
    for name, s, mesh in (("Left", 1, cloth["metal"]), ("Right", -1, cloth["bare"])):
        c = SHOULDER * (s, 1, 1) + np.array((-s * .012, 0, .010))
        w = blend(1, **{"Chest": .45, f"{name}Arm": .55})[0]
        W = lambda k: np.repeat(w[None], k, 0)
        for i, (r, lift) in enumerate(((.118, 0), (.112, .012))):
            shape = (r * 1.05, r * 1.05, r * (1.0 - .1 * i))
            lat, lon = ((0, 1.55), (-2.1, 2.1)) if i == 0 else ((0, .95), (-2.6, 2.6))
            p = dome(mesh, c, shape, s, W(9 * 20), np.array(BRONZE) * (.92 if i else .66), lat, lon, lift)
            mesh.tube(p[-1], .0085, W(20), 6, np.array(BRONZE) * 1.25)
        for b, length in ((-.75, .15), (0, .20), (.75, .15)):
            root = c + np.array((s * .070, -math.sin(b) * .080, .078 * math.cos(b) + .020))
            horn(mesh, root, (s * .55, -math.sin(b) * .55, .95), (s * -.25, 0, .35), length, .026, W(7), np.array(IRON) * 1.5)
        for b in (-1.35, -.45, .45, 1.35):
            mesh.ball(c + np.array((s * .108, -math.sin(b) * .078, .038 + .052 * math.cos(b))), .0105, W(6 * 5), 6, 4, np.array(BRONZE) * 1.3)


def pendant(cloth):
    q = np.array((0, -.178, 1.590))
    for s in (-1, 1):
        links(cloth, [(s * .125, -.092, 1.862), (s * .085, -.172, 1.735), q + (s * .012, 0, .062)], blend(3, Chest=(1, .6, 0), Pendant=(0, .4, 1)), BRONZE, .0078)
    gem = cloth["reliquary"]
    rows = [[q + (r * math.sin(a), r * .62 * -math.cos(a), z) for a in np.linspace(0, tau, 7)[:-1]] for z, r in ((-.082, .001), (-.030, .030), (.022, .031), (.052, .001))]
    gem.grid(rows, "Pendant", tint=np.array([[(.75 + .35 * (i % 2),) * 3 for i in range(6)]] * 4), closed=True)
    for a in np.linspace(0, tau, 7)[:-1]:
        o = np.array((math.sin(a), -math.cos(a) * .62, 0))
        cloth["metal"].tube([q + (0, 0, .066), q + o * .036 + (0, 0, .026), q + o * .036 + (0, 0, -.030), q + (0, 0, -.092)], [.0060, .0055, .0055, .0040], "Pendant", 5, np.array(BRONZE) * 1.2)
    horn(cloth["metal"], q + (0, 0, -.084), (0, 0, -1), (0, 0, 0), .055, .011, "Pendant", np.array(BRONZE) * 1.2, 0)
    for s in (-1, 1):
        horn(cloth["metal"], q + (s * .030, 0, .000), (s, 0, .35), (0, 0, 1), .060, .011, "Pendant", np.array(BRONZE) * 1.2, .5)


# ---------------------------------------------------------------- regalia

def crown(cloth):
    """Wisdom: a tall crown of blued steel, sapphires and witchfire."""
    steel, trim, gem = cloth["wisdom"], cloth["wisdomgold"], cloth["wisdomfire"]
    C, tilt = np.array((0, .022, .086)), .16

    def at(a, up, out=0.0):
        p = np.array(((.1235 + out) * math.sin(a), -(.150 + out) * math.cos(a), up))
        y, z = p[1] * math.cos(tilt) + p[2] * math.sin(tilt), p[2] * math.cos(tilt) - p[1] * math.sin(tilt)
        return HEAD + HEAD_SCALE * (C + (p[0], y, z))
    n = 72
    angles = np.linspace(0, tau, n + 1)[:-1]
    for out, sign in ((.004, False), (-.004, True)):
        steel.grid([[at(a, u, out + .008 * math.sin(pi * (u + .018) / .050)) for a in angles] for u in np.linspace(-.018, .032, 5)], "Head", tint=CROWN, closed=True, flip=sign)
    loop = np.linspace(0, tau, n + 1)
    trim.tube([at(a, -.019) for a in loop], .0066, "Head", 7, GOLD)
    trim.tube([at(a, .033) for a in loop], .0056, "Head", 7, GOLD)
    points = 10
    for i in range(points):
        a = tau * i / points
        front = math.cos(a)
        major = i % 2 == 0
        h = (.165 + .070 * max(0, front) ** 2) if major else .098
        half = .056 if major else .040
        # Gothic blade: broad shoulders, a waist, then a long point.
        outline = [(-1, 0), (-.72, .20), (-.30, .34), (-.44, .42), (-.16, .58), (0, 1), (.16, .58), (.44, .42), (.30, .34), (.72, .20), (1, 0)]
        lean = lambda t: .010 + .034 * t ** 1.5
        edge = np.array([at(a + half / .1235 * u * .62, .030 + h * t, lean(t)) for u, t in outline])
        ridge = [at(a, .030 + h * t, lean(t) + .010 * (1 - t)) for t in (0, .20, .34, .42, .58, .96)]
        back = [at(a, .030 + h * t, lean(t) - .008 * (1 - t)) for t in (0, .20, .34, .42, .58, .96)]
        for middle, flip in ((ridge, False), (back, True)):
            for left, turn in ((edge[:6], False), (edge[:4:-1], True)):
                steel.grid(np.stack([left, middle], 1), "Head", tint=np.array(CROWN) * (1.12 if turn else .88), flip=flip != turn)
        trim.tube(edge, .0034 if major else .0029, "Head", 5, GOLD)
        gem_at = at(a, .040 if major else .034, .019)
        radius = np.array((.0128, .0095, .0185)) if major else np.array((.0080, .0070, .0108))
        gem.ball(gem_at, radius, "Head", 8, 5, (1, 1, 1))
        if major:
            gem.tube([at(a, .030 + h * t, lean(t) + .013 * (1 - t)) for t in (.24, .42, .62, .80)], [.0036, .0047, .0034, .0006], "Head", 5, (.85, 1, 1))
    for a in np.linspace(0, tau, 21)[:-1]:
        trim.ball(at(a + tau / 40, .007, .013), .0054, "Head", 6, 4, GOLD)


def cloak(cloth):
    """Ritual: cloth of gold with a high collar and a death's-head clasp."""
    brocade, lining, trim, glow = cloth["ritual"], cloth["rituallining"], cloth["ritualgold"], cloth["ritualfire"]
    rows, cols = 24, 116
    tt, s = np.meshgrid(np.linspace(0, 1, rows), np.linspace(-1, 1, cols), indexing="ij")
    drop = ramp(tt, 0, 1) * .15 + tt * .85
    a = s * (1.92 - .34 * ramp(tt, .10, .75))
    hem = .150 + .030 * np.sin(s * 9 + 1) + .05 * np.abs(s) ** 3
    z = 1.900 - (1.900 - hem) * drop
    shoulder = np.sin(np.minimum(1, tt / .13) * pi / 2)
    g = fold(a, 11, 5.0) * .044 * ramp(tt, .06, .8) ** .8
    rx = .165 + .225 * shoulder + .150 * ramp(tt, .12, 1) + g
    ry = .125 + .105 * shoulder + .260 * ramp(tt, .10, 1) + g + .055 * ramp(tt, .03, .12) * (1 - ramp(tt, .38, .70))  # Clears the mantle.
    lift = .032 * shoulder * (1 - ramp(tt, .10, .24)) * np.abs(np.sin(a))
    p = np.stack([rx * np.sin(a), .050 + ry * np.cos(a), z + lift], -1)
    w = cape_weights(p.reshape(-1, 3))
    crease = np.clip(-g / .035, 0, 1)
    shade = (1 - .42 * crease)[..., None] * np.ones(3)
    uv = np.stack([(s + 1) / 2, 1 - drop], -1)
    brocade.grid(p, w, uv, shade, flip=False)
    normal = np.stack([np.sin(a), np.cos(a), 0 * a], -1)
    lining.grid(p - normal * .010, w, uv * (3, 3), (.95 - .4 * (1 - crease))[..., None] * np.array((.36, .11, .20)), flip=True)
    wg = w.reshape(rows, cols, -1)
    for j in (0, cols - 1):
        trim.tube(p[:, j], .0095, wg[:, j], 6, GOLD)
    trim.tube(p[-1, ::2], .0095, wg[-1, ::2], 6, GOLD)
    # Collar: tall fan panels rising behind the skull.
    m, n = 7, 57
    tt, s = np.meshgrid(np.linspace(0, 1, m), np.linspace(-1, 1, n), indexing="ij")
    a = s * 2.05
    peak = .30 * (1 - .42 * np.abs(s) ** 2.2) * (1 - .15 * np.abs(np.sin(s * pi * 3.5)))
    r = 1 + .62 * tt ** 1.25
    q = np.stack([.178 * r * np.sin(a), .040 + .140 * r * np.cos(a), 1.880 + peak * tt - .055 * np.clip(-np.cos(a), 0, 1)], -1)
    uv = np.stack([(s + 1) / 2, .28 + .30 * tt], -1)
    normal = np.stack([np.sin(a), np.cos(a), 0 * a], -1)
    brocade.grid(q + normal * .005, "Chest", uv, (1.0, 1.0, 1.0), flip=True)
    lining.grid(q - normal * .005, "Chest", uv * (3, 3), (.42, .13, .24), flip=False)
    trim.tube(np.concatenate([q[:, 0], q[-1], q[::-1, -1]]), .0095, "Chest", 6, GOLD)
    for k in range(-3, 4):
        j = int((k / 3.5 + 1) / 2 * (n - 1))
        trim.tube(q[:, j] + normal[:, j] * .008, .0052, "Chest", 5, GOLD)
        glow.ball(q[-1, j] + (0, 0, .012), (.013, .013, .021), "Chest", 7, 5)
    # Clasps at the collarbones, joined by a chain.
    ends = []
    for s in (-1, 1):
        c = np.array((s * .172, -.105, 1.850))
        ends.append(c)
        trim.tube([c + (0, .012, 0), c + (0, -.012, 0)], [.050, .046], "Chest", 16, GOLD)
        for k in range(8):
            b = tau * k / 8
            horn(trim, c + (math.sin(b) * .044, 0, math.cos(b) * .044), (math.sin(b), 0, math.cos(b)), (0, 0, 0), .030, .011, "Chest", GOLD, 0, 5)
        glow.ball(c + (0, -.016, 0), (.024, .013, .024), "Chest", 10, 6)
    links(cloth, [ends[0], (0, -.200, 1.775), ends[1]], "Chest", GOLD, .0090, "ritualgold")


def gauntlet(cloth):
    """Might: oxblood plate from shoulder to talon, veined with ruby light."""
    plate, trim, glow = cloth["might"], cloth["mightgold"], cloth["mightfire"]
    m = np.array((-1, 1, 1))
    sh, el, wr = SHOULDER * m, ELBOW * m, WRIST * m
    c = sh + np.array((.010, 0, .016))
    shoulder = blend(1, Chest=.35, RightArm=.65)[0]
    W = lambda k: np.repeat(shoulder[None], k, 0)
    # Three overlapping lames under a horned cap.
    for i, (r, lat) in enumerate(((.142, (0, 1.72)), (.154, (0, 1.34)), (.166, (0, .92)))):
        p = dome(plate, c, (r * 1.02, r * 1.04, r * .98), -1, W(9 * 20), np.array(OXBLOOD) * (.72, .86, 1.06)[i], lat, (-2.25, 2.25))
        trim.tube(p[-1], .0100, W(20), 6, GOLD)
    for b, length, r in ((-.85, .15, .026), (-.28, .21, .030), (.28, .21, .030), (.85, .15, .026)):
        root = c + np.array((-.085, -math.sin(b) * .125, .118 * math.cos(b) + .010))
        horn(plate, root, (-.60, -math.sin(b) * .7, 1), (.30, 0, .30), length, r, W(7), np.array(OXBLOOD) * .8)
        trim.tube([root + (.024 * math.cos(q), .024 * math.sin(q), .006 * math.cos(q)) for q in np.linspace(0, tau, 13)], .0065, W(13), 5, GOLD)
    glow.ball(c + np.array((-.166, -.030, .052)), (.022, .030, .030), W(10 * 7), 10, 6)
    trim.tube([c + np.array((-.166, -.030, .052)) + (.010, .034 * math.cos(q), .034 * math.sin(q)) for q in np.linspace(0, tau, 17)], .0070, W(17), 6, GOLD)

    def ring_plate(a, b, r0, r1, joint, tint, seam=True, belly=.010, n=22, rows=7):
        a, b = np.asarray(a), np.asarray(b)
        d = (b - a) / np.linalg.norm(b - a)
        t = np.linspace(0, 1, rows)
        plate.tube(a + (b - a) * t[:, None], r0 + (r1 - r0) * t + belly * np.sin(t * pi), joint, n, tint)
        if seam:
            for q, r in ((a, r0), (b, r1)):
                u = np.cross(d, (0, 1.0, 0)); u /= np.linalg.norm(u)
                v = np.cross(d, u)
                trim.tube([q + (u * math.cos(k) + v * math.sin(k)) * (r + .002) for k in np.linspace(0, tau, 21)], .0080, joint, 6, GOLD)
        return d
    ring_plate(lerp(sh, el, .30), lerp(sh, el, .56), .066, .062, "RightArm", np.array(OXBLOOD) * .82)
    ring_plate(lerp(sh, el, .54), lerp(sh, el, .84), .056, .052, "RightArm", np.array(OXBLOOD) * .95)
    # Elbow cop with a backward spike.
    plate.ball(el, (.062, .062, .062), "RightForeArm", 16, 10, OXBLOOD)
    trim.tube([el + (.060 * math.cos(k), .012, .060 * math.sin(k)) for k in np.linspace(0, tau, 21)], .0080, "RightForeArm", 6, GOLD)
    horn(plate, el + (-.012, .050, .010), (-.25, 1, .20), (0, 0, 1), .150, .030, "RightForeArm", np.array(OXBLOOD) * .85, .35)
    # Vambrace flares toward a bladed cuff.
    a, b = lerp(el, wr, .12), lerp(el, wr, .86)
    d = ring_plate(a, b, .052, .074, "RightForeArm", OXBLOOD, belly=.016, rows=9)
    ring_plate(lerp(el, wr, .62), lerp(el, wr, .95), .066, .084, "RightForeArm", np.array(OXBLOOD) * 1.12, belly=0)
    u = np.cross(d, (0, 1.0, 0)); u /= np.linalg.norm(u)
    v = np.cross(d, u)
    for k in range(4):
        q = tau * k / 4 + .5
        o = u * math.cos(q) + v * math.sin(q)
        path = np.array([a + d * .02 + o * .066, lerp(a, b, .45) + o * .080, lerp(a, b, .75) + o * .078])
        glow.tube(path, [.0040, .0078, .0045], "RightForeArm", 6, RUBY, .7)
    for k in range(6):
        q = tau * k / 6
        o = u * math.cos(q) + v * math.sin(q)
        horn(trim, lerp(el, wr, .95) + o * .083, o * .55 - d, o, .055, .0130, "RightForeArm", GOLD, .2, 5)
    # Hand: a dorsal shell and articulated talons.
    rows = finger_joints(-1)
    back = np.array([place_hand(np.array((x, y, z)), -1)[0] for x, y, z in ((.020, 0, -.010), (.026, 0, -.045), (.024, 0, -.085), (.016, 0, -.106))])
    plate.tube(back, np.array((.036, .049, .056, .046)) * HAND_SCALE, "RightHand", 16, OXBLOOD, .46, place_hand(np.array((0, 1.0, 0)), -1)[0] - place_hand(np.zeros(3), -1)[0])
    gem = place_hand(np.array((.052, .000, -.058)), -1)[0]
    glow.ball(gem, (.021, .021, .016), "RightHand", 10, 6)
    trim.tube([gem + (place_hand(np.array((-.004, .023 * math.cos(q), .023 * math.sin(q))), -1)[0] - place_hand(np.zeros(3), -1)[0]) for q in np.linspace(0, tau, 17)], .0062, "RightHand", 6, GOLD)
    for name, q in rows.items():
        r = (S.FINGERS[name][3] if name in S.FINGERS else .0100) * HAND_SCALE * 1.62
        for i in range(3):
            joint = f"Right{name}{1 if i == 0 else 2}"
            a, b = q[i], q[i + 1]
            k = 1 - .09 * i
            if i < 2:
                plate.tube([lerp(a, b, t) for t in (-.06, .30, .75, 1.02)], np.array((1.04, 1.0, .90, .98)) * r * k, joint, 9, np.array(OXBLOOD) * (1.10 - .12 * i))
            else:
                plate.tube([lerp(a, b, t) for t in (-.06, .35, .70, 1.0, 1.26)], np.array((1.05, .98, .72, .40, .03)) * r * k, joint, 9, np.array(OXBLOOD) * .75)
            side = np.cross(b - a, (0, 0, 1.0)); side /= np.linalg.norm(side)
            other = np.cross(b - a, side); other /= np.linalg.norm(other)
            trim.tube([a + (side * math.cos(t) + other * math.sin(t)) * r * 1.10 * k for t in np.linspace(0, tau, 11)], .0040, joint, 5, GOLD)


# ---------------------------------------------------------------- book

def book(cloth):
    """The Necronomicon, open in the air. It lies flat in the bind pose, its foot toward -Y."""
    hide, page, metal = cloth["shroud"], cloth["page"], cloth["metal"]
    W, D = .205, .150
    for s, joint in ((-1, "BookLeft"), (1, "BookRight")):
        board = np.array([[BOOK + (s * x, y, -.024) for y in (-D * 1.06, D * 1.06)] for x in (.012, W * 1.07)])
        under = board - (0, 0, .016)
        up = s > 0
        hide.grid(board, joint, tint=(.60, .24, .34), flip=not up)
        hide.grid(under, joint, tint=(.60, .24, .34), flip=up)
        rim = [board[0, 0], board[1, 0], board[1, 1], board[0, 1], board[0, 0]]
        metal.tube(np.array(rim) - (0, 0, .008), .0098, joint, 6, BRONZE)
        for y in (-1, 1):
            corner = BOOK + (s * W * 1.03, y * D * 1.02, -.032)
            metal.ball(corner, (.030, .030, .012), joint, 8, 4, np.array(BRONZE) * 1.25)
        mini_skull(cloth, BOOK + np.array((s * W * .55, -.01, -.052)), .040, joint, (.86, .78, .62))
        # Page block bows up from the gutter.
        cols, rows = 13, 5
        t, v = np.meshgrid(np.linspace(0, 1, cols), np.linspace(-1, 1, rows), indexing="ij")
        height = .006 + .034 * np.sin(np.minimum(1, t * 1.35 + .06) * pi) ** .8 * (1 - .35 * t) + .003
        p = np.stack([BOOK[0] + s * t * W, BOOK[1] + v * D, BOOK[2] - .018 + height], -1)
        page.grid(p, joint, np.stack([.5 + s * .5 * t * .995, (v + 1) / 2], -1), (1, 1, 1), flip=s < 0)
        for k in (0, rows - 1):
            strip = np.stack([p[:, k], np.stack([p[:, k, 0], p[:, k, 1], np.full(cols, BOOK[2] - .023)], -1)], 1)
            page.grid(strip, joint, np.full((cols, 2, 2), (.02, .02)), (.80, .74, .62), flip=(k == 0) != (s > 0))
        strip = np.stack([p[-1], p[-1] * (1, 1, 0) + (0, 0, BOOK[2] - .023)], 1)
        page.grid(strip, joint, np.full((rows, 2, 2), (.02, .02)), (.80, .74, .62), flip=s > 0)
    hide.tube([BOOK + (0, -D * 1.05, -.034), BOOK + (0, D * 1.05, -.034)], [.020, .020], "Book", 10, (.55, .22, .32))
    # One loose leaf turns by itself.
    cols, rows = 9, 4
    t, v = np.meshgrid(np.linspace(0, 1, cols), np.linspace(-1, 1, rows), indexing="ij")
    p = np.stack([BOOK[0] + t * W * .97, BOOK[1] + v * D * .97, BOOK[2] + .020 + .020 * np.sin(t * pi)], -1)
    page.grid(p, "BookPage", np.stack([.5 + .5 * t, (v + 1) / 2], -1), (1.04, 1.02, .98), flip=False)
    ribbon = np.array([(0, -D, -.014), (.005, -D - .05, -.05), (-.012, -D - .06, -.13), (.004, -D - .05, -.21)]) + BOOK
    cloth["tabard"].grid(np.stack([ribbon - (.010, 0, 0), ribbon + (.010, 0, 0)], 1), "Book", np.full((4, 2, 2), (.5, .30)), (1.6, .6, .7))


SLOTS = ("bone", "soul", "velvet", "shroud", "tabard", "metal", "bare", "reliquary", "page",
         "wisdom", "wisdomgold", "wisdomfire", "ritual", "rituallining", "ritualgold", "ritualfire", "might", "mightgold", "mightfire")


def build():
    build_joints()
    cloth = {k: K.Mesh() for k in SLOTS}
    skeleton(cloth)
    robe(cloth)
    jacket(cloth)
    left_sleeve(cloth)
    right_sleeve(cloth)
    pauldrons(cloth)
    pendant(cloth)
    book(cloth)
    crown(cloth)
    cloak(cloth)
    gauntlet(cloth)
    return cloth
