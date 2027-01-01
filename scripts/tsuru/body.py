"""Tsuru's figure: porcelain crane mask, feather mantle, indigo hakama and a glaive.

World space matches the board: z up, one unit is roughly a metre, face toward -Y.
Her left side is +X. Arms rest in an A pose; the glaive is bound upright beside her.
"""
import math

import numpy as np
from mathutils import Vector

import figure as K
from sdf import Field

pi, tau = math.pi, 2 * math.pi
lerp, ramp, blend = K.lerp, K.ramp, K.blend

HEAD = np.array((0, -.004, 2.100))
HEAD_SCALE = 1.08
SHOULDER, ELBOW, WRIST = K.SHOULDER, K.ELBOW, K.WRIST
HIP, KNEE, ANKLE = (np.array(v) for v in ((.092, .012, 1.165), (.102, .000, .645), (.112, .022, .115)))
GLAIVE = np.array((-.78, -.02, 1.30))  # Grip centre in the bind pose; the blade points up.
UP = np.array((0, 0, 1.0))
TAILS = 6
TAIL_ANGLES = [math.radians(a) for a in (68, 112, 158, 202, 248, 292)]  # 0 is the front, +X is 90.

JOINTS = {}


def joint(name, head, tail, parent=None):
    JOINTS[name] = (tuple(float(v) for v in head), tuple(float(v) for v in tail), parent)


def tail_point(i, z):
    a = TAIL_ANGLES[i]
    t = np.clip((1.33 - z) / .93, 0, 1)
    rx, ry = .165 + .235 * t ** .8, .125 + .275 * t ** .8
    return np.array((rx * math.sin(a), .022 + .05 * t - ry * math.cos(a), z))


def build_joints():
    JOINTS.clear()
    joint("Hips", (0, .01, 1.19), (0, .01, 1.36))
    joint("Spine", (0, .01, 1.36), (0, .012, 1.54), "Hips")
    joint("Chest", (0, .012, 1.54), (0, .02, 1.79), "Spine")
    joint("Neck", (0, .02, 1.79), (0, .020, 1.985), "Chest")
    joint("Head", (0, .020, 1.985), (0, .020, 2.33), "Neck")
    for side, s in (("Left", 1), ("Right", -1)):
        m = np.array((s, 1, 1))
        joint(f"{side}Arm", SHOULDER * m, ELBOW * m, "Chest")
        joint(f"{side}ForeArm", ELBOW * m, WRIST * m, f"{side}Arm")
        d = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
        joint(f"{side}Hand", WRIST * m, (WRIST + d * .09) * m, f"{side}ForeArm")
        for name, root, mid, tip in hand_chains():
            joint(f"{side}{name}1", hand_world(root, s), hand_world(mid, s), f"{side}Hand")
            joint(f"{side}{name}2", hand_world(mid, s), hand_world(tip, s), f"{side}{name}1")
        joint(f"{side}UpLeg", HIP * m, KNEE * m, "Hips")
        joint(f"{side}Leg", KNEE * m, ANKLE * m, f"{side}UpLeg")
        joint(f"{side}Foot", ANKLE * m, (s * .118, -.14, .035), f"{side}Leg")
        # Long feathers dangle from the forearm; their chain is what lets the wing flutter.
        for i, k in enumerate((.18, .55, .92)):
            root = lerp(ELBOW, WRIST, k) * m
            a = root + (s * .03, .045, -.19)
            b = a + (s * .02, .030, -.19)
            joint(f"{side}Wing{i}A", root, a, f"{side}ForeArm")
            joint(f"{side}Wing{i}B", a, b, f"{side}Wing{i}A")
        a, b, c = np.array((s * .075, -.105, 1.290)), np.array((s * .105, -.195, .990)), np.array((s * .120, -.235, .690))
        joint(f"{side}Ribbon1", a, b, "Hips")
        joint(f"{side}Ribbon2", b, c, f"{side}Ribbon1")
    pony = [(0, .075, 2.292), (0, .185, 2.275), (0, .245, 2.070), (0, .255, 1.830), (0, .265, 1.590), (0, .290, 1.360)]
    for i in range(5):
        joint(f"Pony{i + 1}", pony[i], pony[i + 1], "Head" if i == 0 else f"Pony{i}")
    for i in range(TAILS):
        top, mid, low = (tail_point(i, z) for z in (1.28, .86, .44))
        joint(f"Tail{i}A", top, mid, "Hips")
        joint(f"Tail{i}B", mid, low, f"Tail{i}A")
    for i, x in enumerate((-.13, 0, .13)):
        top = np.array((x, .140 - .02 * abs(x) / .13, 1.720))
        mid = top + (x * .35, .085, -.230)
        joint(f"Mantle{i}A", top, mid, "Chest")
        joint(f"Mantle{i}B", mid, mid + (x * .25, .035, -.230), f"Mantle{i}A")
    joint("Glaive", GLAIVE, GLAIVE + (0, 0, .5), "Hips")
    joint("Tassel1", GLAIVE + (0, -.020, .755), GLAIVE + (0, -.030, .625), "Glaive")
    joint("Tassel2", GLAIVE + (0, -.030, .625), GLAIVE + (0, -.035, .475), "Tassel1")


# ---------------------------------------------------------------- hands

def hand_chains():
    """Clay hand in wrist space: +x out of the back, -y to the thumb, -z to the tips."""
    rows = [("Grip", np.array((0, .004, -.088)), np.array((-.008, .004, -.132)), np.array((-.026, .004, -.168)))]
    rows.append(("Thumb", np.array((-.006, -.026, -.030)), np.array((-.018, -.056, -.068)), np.array((-.024, -.060, -.105))))
    return rows


def hand_world(p, s, scale=1.04):
    d = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
    down = np.array((0, 0, -1.0))
    palm = down - d * down.dot(d)
    palm /= np.linalg.norm(palm)
    thumb = np.cross(palm, d)
    thumb = thumb if thumb[1] < 0 else -thumb
    p = np.atleast_2d(p)
    q = WRIST + scale * (p[:, :1] * -palm + p[:, 1:2] * -thumb + (-p[:, 2:3] - .005) * d)
    q = q * (s, 1, 1)
    return q[0] if len(q) == 1 else q


def glove_clay():
    f = Field((-.075, -.095, -.195), (.045, .060, .030), .0042)
    f.add(f.cone((0, 0, .02), (0, .002, -.030), .023, .027))
    f.add(f.ellipsoid((-.002, .002, -.056), (.022, .040, .040)), .02)
    for y, length in ((-.022, .074), (-.002, .084), (.018, .078), (.036, .062)):
        a = np.array((0, y, -.084))
        b = a + (-.008, y * .04, -length * .55)
        c = b + (-.016, 0, -length * .45)
        f.add(f.path([a, b, c], [.0118, .0105, .0088], .004), .006)
    _, root, mid, tip = hand_chains()[1]
    f.add(f.path([(0, -.014, -.028), tuple(root), tuple(mid), tuple(tip)], [.020, .017, .0125, .0095], .006), .012)
    return f.mesh()


def segment_distance(p, a, b):
    ab = np.asarray(b) - a
    t = np.clip((p - a) @ ab / ab.dot(ab), 0, 1)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=1)


def hands(cloth):
    p, f = K.simplify(*glove_clay(), 2600)
    placed = hand_world(p, 1)
    w = np.zeros((len(p), len(K.BONES)))
    chains = [(n, hand_world(a, 1), hand_world(b, 1), hand_world(c, 1)) for n, a, b, c in hand_chains()]
    grip, thumb = chains
    d = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
    is_thumb = np.minimum(segment_distance(placed, thumb[1], thumb[2]), segment_distance(placed, thumb[2], thumb[3])) < \
        np.minimum(segment_distance(placed, WRIST, grip[1]), segment_distance(placed, grip[1], grip[3]) * .8)
    for name, a, b, c in chains:
        on = is_thumb if name == "Thumb" else ~is_thumb
        d0, d1 = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        w1 = ramp((placed - a) @ (d if name == "Grip" else d0), -.016, .016)
        w2 = ramp((placed - b) @ d1, -.012, .012) * w1
        w[on, K.BONES.index(f"Left{name}1")] = (w1 * (1 - w2))[on]
        w[on, K.BONES.index(f"Left{name}2")] = w2[on]
        w[on, K.BONES.index("LeftHand")] = (1 - w1)[on]
    # The back of the glove stays dark; bare finger pads show past the cut-off.
    along = (placed - WRIST) @ d
    tint = lerp(np.array((.085, .075, .10)), np.array((.93, .76, .68)), ramp(along, .120, .128)[:, None])
    cloth["leather"].add(placed, f, w, tint=tint)
    mirror = np.zeros_like(w)
    for i, name in enumerate(K.BONES):
        if name.startswith("Left"):
            mirror[:, K.BONES.index("Right" + name[4:])] = w[:, i]
        else:
            mirror[:, i] += w[:, i]
    cloth["leather"].add(placed * (-1, 1, 1), [q[::-1] for q in f], mirror, tint=tint)


# ---------------------------------------------------------------- torso

def torso_field(arms=True):
    f = Field((-.30, -.19, 1.10), (.30, .19, 1.94), .006)
    f.add(f.ellipsoid((0, .012, 1.20), (.150, .112, .15)))
    f.add(f.ellipsoid((0, .012, 1.39), (.108, .082, .16)), .05)
    f.add(f.ellipsoid((0, .012, 1.61), (.142, .098, .170)), .05)
    for s in (-1, 1):
        f.add(f.ellipsoid((s * .058, -.056, 1.625), (.056, .052, .054)), .040)
        f.add(f.cone((s * .03, .020, 1.775), (s * .172, .012, 1.765), .056, .058), .04)
        if arms:
            f.add(f.cone((s * .172, .012, 1.765), tuple(ELBOW * (s, 1, 1)), .054, .040), .02)
        f.add(f.cone((s * .012, .030, 1.88), (s * .118, .022, 1.800), .032, .030), .05)
    f.add(f.cone((0, .020, 1.74), (0, .022, 1.92), .050, .045), .035)
    return f


def torso_weights(p):
    z, x = p[:, 2], np.abs(p[:, 0])
    c = K.chain(z, [("Neck", 1.90), ("Chest", 1.70), ("Spine", 1.45), ("Hips", 1.26)])
    arm = ramp(x + (1.77 - z) * .25, .140, .232) * ramp(z, 1.56, 1.66)
    for k in c:
        c[k] = c[k] * (1 - arm)
    c["LeftArm"], c["RightArm"] = arm * (p[:, 0] > 0), arm * (p[:, 0] <= 0)
    return blend(len(p), **c)


def band(cloth, name, tree, path, widths, offset, tint=(1, 1, 1), rows=7, uv_span=(0, 1)):
    """A flat strip of cloth laid over the torso along a path."""
    path = np.array(path, float)
    n = 44
    t = np.linspace(0, 1, n)
    k = np.linspace(0, 1, len(path))
    line = np.stack([np.interp(t, k, path[:, i]) for i in range(3)], -1)
    for _ in range(4):
        line[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
    width = np.interp(t, k, widths)
    tangent = np.gradient(line, axis=0)
    strip = []
    for j in np.linspace(-.5, .5, rows):
        guess = line.copy()
        for i in range(n):
            normal = np.array((line[i][0], line[i][1] - .012, 0))
            normal = normal / (np.linalg.norm(normal) + 1e-9)
            side = np.cross(tangent[i], normal)
            guess[i] += side / (np.linalg.norm(side) + 1e-9) * width[i] * j
        strip.append(K.drape(tree, guess, offset + .004 * math.cos(j * pi)))
    p = np.array(strip)
    uv = np.stack(np.broadcast_arrays(np.linspace(uv_span[0], uv_span[1], rows)[:, None], t[None]), -1)
    cloth[name].grid(p, torso_weights(p.reshape(-1, 3)), uv, tint)
    return p


def torso(cloth):
    inner = K.outside(*torso_field(arms=False).mesh())
    p, f = K.simplify(*torso_field().mesh(), 7000)
    keep = [q for q in f if min(p[i][2] for i in q) > 1.235 and max(p[i][2] for i in q) < 1.835 and max(abs(p[i][0]) for i in q) < .255]
    used = sorted({i for q in keep for i in q})
    index = {v: i for i, v in enumerate(used)}
    q = p[used]
    q = q + (q - (0, .012, 0)) * (.035, .045, 0)
    uv = np.stack([q[:, 0] * 2.4 + .5, q[:, 2] * 2.4], -1)
    cloth["linen"].add(q, [[index[i] for i in face] for face in keep], torso_weights(q), uv)
    tree = K.outside(*torso_field(arms=False).mesh())
    # Crossed collar: crimson under-collar, then the ink outer lapels, left over right.
    for s, lift in ((-1, .016), (1, .021)):
        pts = [(s * .020, .095, 1.855), (s * .072, .030, 1.865), (s * .072, -.060, 1.790), (s * .022, -.135, 1.650), (-s * .055, -.140, 1.500), (-s * .095, -.115, 1.370)]
        band(cloth, "silk", tree, pts, [.035, .038, .042, .048, .050, .050], lift - .003)
        outer = [(x + s * .040, y, z - .006) for x, y, z in pts]
        band(cloth, "lacquer", tree, outer, [.030, .036, .042, .046, .048, .048], lift, (.26, .27, .45))
        edge = [(x + s * .063, y, z - .012) for x, y, z in pts]
        band(cloth, "gold", tree, edge, [.006] * 6, lift + .004, (1.0, .74, .34), rows=3)
    # Neck.
    P = [(0, .020, z) for z in (1.80, 1.86, 1.93, 2.00, 2.07)]
    k = ramp(np.array([p[2] for p in P]), 1.84, 2.0)
    cloth["skin"].tube(P, [.058, .049, .044, .044, .046], blend(5, Chest=(1 - ramp(np.array([p[2] for p in P]), 1.79, 1.87)), Neck=1 - k, Head=ramp(np.array([p[2] for p in P]), 1.97, 2.04)), 18, (.93, .77, .70))
    # A high wrapped collar closes the gap under the mask.
    zz = np.array((1.800, 1.860, 1.915, 1.965, 1.995))
    up = ramp(zz, 1.86, 1.99)
    low_ = ramp(zz, 1.79, 1.87)
    w = blend(5, Chest=1 - low_, Neck=low_ * (1 - up * .5), Head=up * .18)
    cloth["lacquer"].tube([(0, .020, z) for z in zz], [.078, .061, .054, .054, .058], w, 22, (.20, .20, .34))
    for i, r, mat, tint in ((1, .063, "silk", (1, 1, 1)), (4, .060, "gold", (1.0, .74, .34))):
        loop = [(r * math.sin(a), .020 - r * math.cos(a), zz[i]) for a in np.linspace(0, tau, 33)]
        cloth[mat].tube(loop, .0048, np.tile(w[i], (33, 1)), 6, tint)
    return tree


def obi(cloth, tree):
    """A broad ink sash, a crimson cord and two long hanging ribbons."""
    n = 72
    aa = np.linspace(0, tau, n + 1)[:-1]

    def ring(z, offset):
        g = np.stack([.24 * np.sin(aa), .012 - .19 * np.cos(aa), np.full(n, z)], -1)
        q = K.drape(tree, g, offset)
        q[:, 2] = z
        for _ in range(8):
            q[:, :2] = (np.roll(q, 1, 0)[:, :2] + 2 * q[:, :2] + np.roll(q, -1, 0)[:, :2]) / 4
        return q

    rows = np.array([ring(z, .030 + .007 * math.sin(pi * i / 8)) for i, z in enumerate(np.linspace(1.245, 1.420, 9))])
    w = torso_weights(rows.reshape(-1, 3))
    uv = np.stack(np.broadcast_arrays(np.linspace(0, 3, n + 1)[None], np.linspace(.35, .65, 9)[:, None]), -1)
    cloth["lacquer"].grid(rows, w, uv, (.22, .23, .40), closed=True)
    for i in (0, 8):
        loop = np.concatenate([rows[i], rows[i][:1]])
        cloth["gold"].tube(loop, .0055, torso_weights(loop), 7, (1.0, .74, .34))
    cord = ring(1.333, .044)
    loop = np.concatenate([cord, cord[:1]])
    cloth["silk"].tube(loop, .0115, torso_weights(loop), 8)
    # Knot and bow loops.
    front = cord[0] + (0, -.012, 0)
    cloth["silk"].ball(front, (.030, .022, .026), "Spine", 14, 8)
    for s in (-1, 1):
        loop = [front + (s * x, -y, z) for x, y, z in ((0, 0, 0), (.055, .012, .028), (.095, .006, .004), (.062, .010, -.026), (0, 0, -.004))]
        cloth["silk"].tube(loop, [.010, .012, .010, .009, .008], "Spine", 8, flat=.45, wide=(0, 0, 1))
    for s, side in ((1, "Left"), (-1, "Right")):
        a, b, c = (np.array(JOINTS[f"{side}Ribbon1"][0]), np.array(JOINTS[f"{side}Ribbon2"][0]), np.array(JOINTS[f"{side}Ribbon2"][1]))
        t = np.linspace(0, 1, 24)
        line = np.stack([np.interp(t, (0, .5, 1), (a[i], b[i], c[i])) for i in range(3)], -1)
        line[0] = front + (s * .012, -.004, -.012)
        width = .046 + .020 * t
        strip = [line + np.stack([width * j, -.006 * math.cos(j * pi * 2) * t, 0 * t], -1) for j in np.linspace(-.5, .5, 5)]
        v = line[:, 2]
        kk = ramp(v, b[2] + .10, b[2] - .10)
        top = ramp(v, a[2] - .10, a[2])
        w = blend(24, Hips=top, **{f"{side}Ribbon1": (1 - top) * (1 - kk), f"{side}Ribbon2": kk})
        cloth["silk"].grid(strip, np.tile(w, (5, 1)), np.stack(np.broadcast_arrays(np.linspace(0, 1, 5)[:, None], t[None]), -1))
        cloth["gold"].tube(np.stack([line[-1] + (width[-1] * j, -.006, -.002) for j in np.linspace(-.52, .52, 7)]), .0075, f"{side}Ribbon2", 8, (1.0, .74, .34))
        for j in np.linspace(-.4, .4, 7):
            p = line[-1] + (width[-1] * j, -.006, -.008)
            cloth["silk"].tube([p, p + (j * .012, -.002, -.055)], [.0040, .0014], f"{side}Ribbon2", 5)


# ---------------------------------------------------------------- legs

def hakama(cloth):
    """Wide pleated trousers: two bells that follow the legs, and a saddle between them."""
    rows, cols = 30, 112
    aa = np.linspace(0, tau, cols + 1)[:-1]
    for s, side in ((1, "Left"), (-1, "Right")):
        pts, crease = [], []
        for i, t in enumerate(np.linspace(0, 1, rows)):
            z = 1.285 - 1.165 * t
            centre = np.array((s * np.interp(z, (.12, .65, 1.17, 1.29), (.142, .116, .078, .060)), np.interp(z, (.12, .65, 1.29), (.028, .010, .012)), z))
            rx = np.interp(t, (0, .10, .45, 1), (.082, .106, .128, .168))
            ry = np.interp(t, (0, .10, .45, 1), (.098, .125, .140, .182))
            pleat = aa * 11 + .6 * np.sin(aa * 3 + s)
            fold = np.abs((np.mod(pleat / tau, 1) * 2) - 1) * 2 - 1
            depth = .017 * min(1, t * 4) * (.45 + .55 * t)
            wobble = .008 * t * np.sin(aa * 4 + t * 7 + s)
            ring = np.stack([centre[0] + np.sin(aa) * (rx + fold * depth + wobble), centre[1] - np.cos(aa) * (ry + fold * depth + wobble), np.full(cols, z)], -1)
            # The inner faces flatten where the two legs meet.
            inner = ring[:, 0] * s < .006
            ring[inner, 0] = s * .006 + (ring[inner, 0] - s * .006) * .12
            if i == rows - 1:
                ring[:, 2] += .012 * np.sin(aa * 5)
            pts.append(ring)
            crease.append(1 - .30 * np.clip(-fold, 0, 1) * min(1, t * 4))
        p = np.array(pts)
        z = p.reshape(-1, 3)[:, 2]
        hip = ramp(z, 1.07, 1.24)
        knee = 1 - ramp(z, .55, .76)
        w = blend(len(z), Hips=hip, **{f"{side}UpLeg": (1 - hip) * (1 - knee), f"{side}Leg": (1 - hip) * knee})
        uv = np.stack(np.broadcast_arrays(np.linspace(0, 1, cols + 1)[None] + (0 if s > 0 else .5), np.linspace(1, 0, rows)[:, None]), -1)
        cloth["indigo"].grid(p, w, uv, np.array(crease)[..., None] * np.ones(3), closed=True, flip=True)
        hem = np.concatenate([p[-1], p[-1][:1]])
        cloth["silk"].tube(hem, .0060, f"{side}Leg", 6)
        # Shin wraps and feet.
        leg = np.array([(s * .098, .004, .50), (s * .105, .010, .34), (s * .110, .018, .19), ANKLE * (s, 1, 1) + (0, 0, -.02)])
        cloth["lacquer"].tube(leg, [.052, .055, .040, .038], f"{side}Leg", 16, (.20, .20, .30))
        for z_ in (.20, .30, .40):
            x = s * np.interp(z_, (.19, .50), (.110, .098))
            r = np.interp(z_, (.19, .34, .50), (.044, .059, .056))
            loop = [(x + r * math.sin(a), np.interp(z_, (.19, .50), (.018, .004)) - r * math.cos(a), z_) for a in np.linspace(0, tau, 25)]
            cloth["silk"].tube(loop, .0050, f"{side}Leg", 6)
        # Split-toe tabi on a lacquer sandal.
        foot = [(s * .112, .050, .085), (s * .114, .000, .074), (s * .116, -.075, .056), (s * .118, -.135, .048)]
        cloth["linen"].tube(foot, [.040, .047, .042, .022], f"{side}Foot", 16, flat=.72, wide=(1, 0, 0))
        for dx, r in ((-.019 * s, .017), (.016 * s, .022)):
            cloth["linen"].ball((s * .117 + dx, -.128, .047), (r, .030, .018), f"{side}Foot", 12, 6)
        sole = [(s * .112, .078, .026), (s * .114, .010, .022), (s * .117, -.090, .022), (s * .119, -.165, .034)]
        cloth["lacquer"].tube(sole, [.040, .055, .054, .030], f"{side}Foot", 18, (.16, .08, .08), flat=.30, wide=(1, 0, 0))
        for a, b in (((-.030, -.035, .086), (.0, -.120, .066)), ((.030, -.035, .086), (.0, -.120, .066))):
            cloth["silk"].tube([(s * .115 + a[0], a[1], a[2]), (s * .1155 + (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, .092), (s * .117 + b[0], b[1], b[2])], .0062, f"{side}Foot", 7)
    # Saddle hiding the join under the sash.
    p, f = Field((-.22, -.17, .98), (.22, .18, 1.32), .007), None
    p.add(p.ellipsoid((0, .014, 1.200), (.138, .108, .105)))
    p.add(p.ellipsoid((0, .014, 1.120), (.085, .085, .085)), .03)
    pts, faces = K.simplify(*p.mesh(), 1400)
    hip = ramp(pts[:, 2], 1.03, 1.17)
    cloth["indigo"].add(pts, faces, blend(len(pts), Hips=hip, LeftUpLeg=(1 - hip) * (pts[:, 0] > 0), RightUpLeg=(1 - hip) * (pts[:, 0] <= 0)),
                        np.stack([pts[:, 0] + .5, pts[:, 2] * .5 + .2], -1), (.92, .92, .92))


def coat_tails(cloth):
    """Six long silk panels hanging from the sash, open at the front."""
    rows, cols = 26, 15
    for i in range(TAILS):
        length = (.42, .34, .27, .27, .34, .42)[i]
        pts = []
        for r, t in enumerate(np.linspace(0, 1, rows)):
            low = length
            row = []
            for u in np.linspace(-1, 1, cols):
                z = 1.300 - (1.300 - low) * t - .085 * t ** 5 * (1 - u * u)  # Pointed, feather-like ends.
                zc = max(z, .40)
                half = math.radians(27) * (1 - .22 * t ** 3)
                a = TAIL_ANGLES[i] + u * half
                base = np.clip((1.33 - zc) / .93, 0, 1) ** .8
                ripple = .016 * t * math.sin(u * 7 + i * 2.1 + t * 3)
                layer = .010 * (i % 2)
                rx, ry = .172 + .232 * base + ripple + layer, .132 + .272 * base + ripple + layer
                row.append((rx * math.sin(a), .022 + .05 * base - ry * math.cos(a), z))
            pts.append(row)
        p = np.array(pts)
        z = p.reshape(-1, 3)[:, 2]
        hip = ramp(z, 1.10, 1.28)
        low_ = 1 - ramp(z, .74, 1.00)
        w = blend(len(z), Hips=hip, **{f"Tail{i}A": (1 - hip) * (1 - low_), f"Tail{i}B": (1 - hip) * low_})
        uv = np.stack(np.broadcast_arrays(np.linspace(0, 1, cols)[None], np.linspace(1, 0, rows)[:, None]), -1)
        cloth["tail"].grid(p, w, uv, flip=True)
        for j in (0, cols - 1):
            cloth["gold"].tube(p[:, j] * (1.004, 1.004, 1), .0036, w.reshape(rows, cols, -1)[:, j], 5, (1.0, .74, .34))
        tip = p[-1, cols // 2]
        cloth["gold"].ball(tip + (0, 0, -.016), .016, f"Tail{i}B", 8, 5, (1.0, .74, .34))


# ---------------------------------------------------------------- feathers

def plume(cloth, root, direction, normal, length, width, weights_for, dipped=False, curl=.18, tint=(1, 1, 1), segments=7):
    """One feather: a cupped vane with a pointed tip. `weights_for(points, v)` skins it."""
    d = np.asarray(direction, float)
    d = d / np.linalg.norm(d)
    n = np.asarray(normal, float)
    n = n - d * n.dot(d)
    n = n / (np.linalg.norm(n) + 1e-9)
    side = np.cross(d, n)
    rows, uv = [], []
    for t in np.linspace(0, 1, segments):
        half = width * .5 * (.30 + .70 * math.sin(min(1, t * 1.25) * pi / 2)) * max(0, 1 - t ** 3.2) ** .75 + .0008
        spine = np.asarray(root) + d * length * t - n * length * curl * t * t * .35
        rows.append([spine + side * half * x + n * half * .34 * (1 - abs(x)) for x in (-1, -.5, 0, .5, 1)])
        uv.append([((.5 + x * .48) * .5 + (.5 if dipped else 0), t) for x in (-1, -.5, 0, .5, 1)])
    p = np.array(rows)
    flat = p.reshape(-1, 3)
    v = np.repeat(np.linspace(0, 1, segments), 5)
    cloth["feather"].grid(p, weights_for(flat, v), np.array(uv), tint)


def rigid(name):
    def weights(p, v):
        return blend(len(p), **{name: 1.0})
    return weights


def mantle(cloth, rng):
    """Layered crane feathers over the shoulders, longest down the back."""
    layers = [
        # z, radius x, radius y, length, width, count, dipped, droop
        (1.755, .232, .160, .440, .080, 25, True, .10),
        (1.785, .225, .152, .300, .074, 27, False, .14),
        (1.815, .196, .132, .215, .062, 29, False, .22),
        (1.850, .142, .100, .140, .046, 31, False, .34),
    ]
    for layer, (z, rx, ry, length, width, count, dipped, droop) in enumerate(layers):
        for i in range(count):
            a = tau * (i + .5 * (layer % 2)) / count
            front, side = math.cos(a), math.sin(a)
            if front > .55:  # The collar stays open over the chest.
                continue
            back = max(0, -front)
            shoulder = abs(side) ** 2
            reach = length * (.62 + .55 * back ** 1.6 + .10 * shoulder) * (1 - .45 * max(0, front))
            root = np.array((rx * side, .022 - ry * front, z - .020 * shoulder + .016 * back + rng.uniform(-.006, .006)))
            out = np.array((side, -front, 0))
            direction = out * (droop + .55 * shoulder) + np.array((0, .06 * back, -1))
            if back > .35:
                k = int(np.argmin([abs(root[0] - x) for x in (-.13, 0, .13)]))

                def weights(p, v, k=k, s=side):
                    low = ramp(v, .45, .85)
                    hold = 1 - ramp(v, .08, .40)
                    arm = .35 * shoulder * (1 - low)
                    return blend(len(p), Chest=hold + .06, **{f"Mantle{k}A": (1 - hold) * (1 - low), f"Mantle{k}B": (1 - hold) * low,
                                                             ("LeftArm" if s > 0 else "RightArm"): arm * (1 - hold)})
            else:
                def weights(p, v, s=side, sh=shoulder):
                    arm = ramp(sh, .35, .95) * (.35 + .55 * ramp(v, .1, .6))
                    return blend(len(p), Chest=1 - arm, **{("LeftArm" if s > 0 else "RightArm"): arm})
            shade = rng.uniform(.90, 1.04)
            plume(cloth, root, direction + rng.normal(0, .035, 3), out + np.array((0, 0, .45)), reach * rng.uniform(.93, 1.08), width * rng.uniform(.9, 1.1),
                  weights, dipped, .22, (shade, shade, shade))


def wings(cloth, rng):
    """Feathered sleeves: flight feathers hang from each forearm and open like a wing."""
    for side, s in (("Left", 1), ("Right", -1)):
        m = np.array((s, 1, 1))
        shoulder, elbow, wrist = SHOULDER * m, ELBOW * m, WRIST * m
        upper, fore = elbow - shoulder, wrist - elbow
        down = np.array((s * .16, .30, -.94))
        face = np.array((s * .35, -.93, -.08))

        def under(p, name, root_bone, chain=None):
            def weights(q, v):
                if chain is None:
                    return blend(len(q), **{root_bone: 1.0})
                a = ramp(v, .16, .50)
                b = ramp(v, .52, .88)
                return blend(len(q), **{root_bone: 1 - a * .80, f"{side}Wing{chain}A": a * .80 * (1 - b), f"{side}Wing{chain}B": a * .80 * b})
            return weights

        # Long dipped flight feathers along the forearm.
        count = 13
        for i in range(count):
            t = i / (count - 1)
            root = elbow + fore * (t * 1.02) + np.array((0, .030 + rng.uniform(-.004, .004), -.022))
            length = .38 + .30 * math.sin(pi * min(1, t * .82 + .06)) + .05 * t
            direction = down + np.array((s * .34 * t ** 1.6, .02, 0))
            plume(cloth, root + face * (.006 * (i % 2)), direction, face, length, .100, under(None, "", f"{side}ForeArm", min(2, int(t * 3))), True, .14, segments=8)
        # Shorter white coverts over their roots, on both faces of the wing.
        for flip in (1, -1):
            for row, (offset, length, width) in enumerate(((.012, .290, .076), (.022, .165, .060))):
                for i in range(12 + row * 2):
                    t = (i + .3 * row) / (11 + row * 2)
                    root = elbow + fore * (t * .96) + face * offset * flip + np.array((0, .020, -.006))
                    plume(cloth, root, down + np.array((s * .22 * t, 0, 0)), face * flip, length * (.85 + .3 * math.sin(pi * t)) * rng.uniform(.94, 1.06), width,
                          under(None, "", f"{side}ForeArm", min(2, int(t * 3)) if row == 0 else None), False, .18)
        # Upper arm: a soft white fringe from shoulder to elbow.
        for flip in (1, -1):
            for i in range(9):
                t = (i + .4) / 9
                root = shoulder + upper * t + face * .030 * flip + np.array((0, .016, -.006))

                def weights(q, v, t=t):
                    k = ramp(np.full(len(q), t), .6, 1.0) * .5
                    return blend(len(q), **{f"{side}Arm": 1 - k, f"{side}ForeArm": k})
                plume(cloth, root, down + np.array((s * .06, .05, 0)), face * flip, .19 + .09 * t + rng.uniform(-.01, .01), .062, weights, False, .2)


# ---------------------------------------------------------------- arms and armour

def arms(cloth):
    for side, s in (("Left", 1), ("Right", -1)):
        m = np.array((s, 1, 1))
        # Close white sleeve to the elbow, then a lacquered bracer.
        P = np.array([lerp(SHOULDER, ELBOW, t) for t in (.02, .3, .6, .85, 1.0)] + [lerp(ELBOW, WRIST, .16)]) * m
        k = np.array((0, 0, 0, .15, .5, 1))
        cloth["linen"].tube(P, [.062, .056, .048, .046, .044, .040], blend(6, **{f"{side}Arm": 1 - k, f"{side}ForeArm": k}), 18, uv_scale=2)
        P = np.array([lerp(ELBOW, WRIST, t) for t in (.12, .35, .65, .90, 1.02)]) * m
        cloth["lacquer"].tube(P, [.047, .048, .039, .030, .029], f"{side}ForeArm", 20, (.14, .14, .22))
        d = (WRIST - ELBOW) * m / np.linalg.norm(WRIST - ELBOW)
        u = np.cross(d, (0, 1, 0))
        u /= np.linalg.norm(u)
        v = np.cross(d, u)
        for t, r in ((.14, .050), (.52, .046), (.93, .032)):
            c = lerp(ELBOW, WRIST, t) * m
            loop = [c + r * (u * math.cos(a) + v * math.sin(a)) for a in np.linspace(0, tau, 25)]
            cloth["gold"].tube(loop, .0050, f"{side}ForeArm", 7, (1.0, .74, .34))
        out = np.array((s * .5, -.5, .7))
        out = out / np.linalg.norm(out)
        plate = [lerp(ELBOW, WRIST, t) * m + out * r for t, r in ((.16, .046), (.36, .054), (.62, .045), (.86, .033))]
        cloth["lacquer"].tube(plate, [.012, .028, .022, .006], f"{side}ForeArm", 12, (.55, .04, .05), flat=.35, wide=np.cross(d, out))


def pauldron(cloth):
    """A lamellar shoulder guard on her left: lacquered lames laced in crimson."""
    axis = (ELBOW - SHOULDER) / np.linalg.norm(ELBOW - SHOULDER)
    out = np.array((.62, 0, .78))
    out = out - axis * out.dot(axis)
    out /= np.linalg.norm(out)
    across = np.cross(axis, out)
    for i in range(5):
        start = SHOULDER + axis * (-.020 + .052 * i) + out * (.094 - .004 * i)
        rows = []
        for t in np.linspace(0, 1, 5):
            row = []
            for a in np.linspace(-1.08, 1.08, 19):
                r = .100 + .006 * i
                centre = start - out * r + axis * .074 * t
                flare = .016 * t * t
                scallop = .010 * t ** 4 * abs(math.sin(a * 5.6))
                row.append(centre + (r + flare) * (out * math.cos(a) + across * math.sin(a)) + axis * scallop)
            rows.append(row)
        p = np.array(rows)
        z = np.full(p.shape[0] * p.shape[1], 1.0)
        k = (.75, .92, 1, 1, 1)[i]
        w = blend(len(z), Chest=1 - k, LeftArm=k)
        cloth["lacquer"].grid(p, w, tint=(.16, .16, .27))
        cloth["lacquer"].grid(p - out * .008, w, tint=(.35, .03, .04), flip=True)
        wg = w.reshape(p.shape[0], p.shape[1], -1)
        cloth["gold"].tube(p[-1] + out * .002, .0052, wg[-1], 6, (1.0, .74, .34))
        for j in range(2, 19, 3):
            cloth["silk"].tube([p[0, j] + out * .004, p[2, j] + out * .010, p[3, j] + out * .004], .0048, wg[(0, 2, 3), j], 6)
            cloth["gold"].ball(p[3, j] + out * .006, .0068, "LeftArm", 8, 4, (1.0, .74, .34))
    # Crest medallion at the shoulder point.
    c = SHOULDER + axis * -.004 + out * .106
    for r, mat, tint, lift in ((.040, "gold", (1.0, .74, .34), 0), (.030, "silk", (1, 1, 1), .006), (.011, "gold", (1.0, .74, .34), .016)):
        loop = [c + out * lift + r * (across * math.cos(a) + axis * math.sin(a)) for a in np.linspace(0, tau, 25)]
        cloth[mat].tube(loop, r * .28, "LeftArm", 8, tint)
    cloth["silk"].ball(c + out * .004, (.024, .024, .016), "LeftArm", 14, 6)


# ---------------------------------------------------------------- head

def mask_field():
    f = Field((-.125, -.150, -.160), (.125, .040, .160), .0034)
    f.add(f.ellipsoid((0, -.008, .022), (.104, .098, .118)))
    f.add(f.ellipsoid((0, -.030, -.040), (.078, .078, .085)), .040)
    f.add(f.cone((0, -.075, -.072), (0, -.098, -.128), .030, .006), .030)  # Chin drawn to a point.
    # Brow ridge, a slim hooked bridge and high cheeks.
    for s in (-1, 1):
        f.add(f.cone((s * .010, -.096, .030), (s * .070, -.072, .040), .012, .008), .022)
        f.add(f.ellipsoid((s * .055, -.068, -.030), (.028, .026, .024)), .028)
    f.add(f.path([(0, -.096, .038), (0, -.116, -.004), (0, -.128, -.032), (0, -.119, -.044)], [.008, .010, .008, .003], .006), .016)
    f.add(f.ellipsoid((0, -.092, -.070), (.022, .016, .010)), .010)
    # Hollow it into a shell.
    f.cut(f.ellipsoid((0, .028, .012), (.092, .100, .118)), .008)
    f.cut(f.ellipsoid((0, .100, 0), (.16, .086, .20)), .004)
    for s in (-1, 1):
        # Narrow eyes tilted up at the outer corners.
        f.cut(f.ellipsoid((s * .040, -.095, .008), (.026, .050, .0068), roll=s * -.20), .003)
    return f


def mask_surface(tree, x, z):
    hit = tree.ray_cast(Vector((x, -.4, z)), Vector((0, 1, 0)))[0]
    return None if hit is None else np.array(hit)


def head(cloth):
    p, f = K.simplify(*mask_field().mesh(), 9000)
    uv = np.stack([p[:, 0] / .26 + .5, p[:, 2] / .34 + .5], -1)
    back = p[:, 1] > -.012
    uv[back] = (.5, .80)
    cloth["mask"].add(HEAD + HEAD_SCALE * p, f, "Head", uv)
    tree = K.outside(p, f)
    # Eyes: almond embers set just behind the slits.
    for s in (-1, 1):
        rows = []
        for t in np.linspace(-1, 1, 9):
            x = s * .040 + t * .027
            half = .0085 * math.sqrt(max(0, 1 - t * t)) + .0004
            zc = .008 + t * .027 * .20 * s * s * s
            y = -.078 + .020 * t * t * (1 if t * s > 0 else .3)
            rows.append([HEAD + HEAD_SCALE * np.array((x, y, zc + half * j)) for j in (-1, 0, 1)])
        cloth["eyes"].grid(rows, "Head", flip=s > 0, tint=(.52, .03, .05))
        cloth["eyes"].grid(rows, "Head", flip=s < 0, tint=(.52, .03, .05))
    # Gold seam around the mask's edge.
    rim = []
    for a in np.linspace(0, tau, 97):
        dx, dz = math.sin(a), math.cos(a)
        lo, hi = 0.0, .20
        for _ in range(18):
            mid = (lo + hi) / 2
            hit = mask_surface(tree, dx * mid, .010 + dz * mid)
            if hit is not None and hit[1] < -.012:
                lo = mid
            else:
                hi = mid
        hit = mask_surface(tree, dx * lo * .985, .010 + dz * lo * .985)
        rim.append(HEAD + HEAD_SCALE * ((hit if hit is not None else np.array((dx * lo, -.02, .01 + dz * lo))) + (0, -.001, 0)))
    cloth["gold"].tube(rim, .0034, "Head", 6, (1.0, .74, .34))
    # Red cords tying the mask back.
    for s in (-1, 1):
        cloth["silk"].tube([HEAD + (s * .098, -.022, .004), HEAD + (s * .114, .030, .012), HEAD + (s * .084, .110, .034), HEAD + (0, .138, .050)], .0048, "Head", 7)


def hair(cloth, rng):
    f = Field((-.17, -.11, -.15), (.17, .19, .19), .0055)
    f.add(f.ellipsoid((0, .028, .036), (.112, .118, .122)))
    f.add(f.ellipsoid((0, .055, -.030), (.092, .085, .095)), .030)
    f.add(f.ellipsoid((0, .075, .150), (.038, .040, .032)), .018)
    # Open the front for the mask and the face beneath it.
    f.cut(f.ellipsoid((0, -.100, -.030), (.096, .112, .150)), .010)
    p, faces = K.simplify(*f.mesh(), 3600)
    uv = np.stack([np.arctan2(p[:, 0], p[:, 1] - .03) / tau * 3, (p[:, 2] + .15) * 2.4], -1)
    cloth["hair"].add(HEAD + p, faces, "Head", uv)
    # Side locks framing the mask.
    for s in (-1, 1):
        for k, (dx, dy, length, r) in enumerate(((.104, -.030, .42, .017), (.112, -.006, .33, .014), (.095, -.052, .25, .010))):
            pts = [HEAD + (s * dx * .80, dy + .028, .085), HEAD + (s * dx, dy, .020), HEAD + (s * (dx + .012), dy - .004, -.080),
                   HEAD + (s * (dx + .004), dy - .022, -.080 - length * .40), HEAD + (s * (dx - .012), dy - .040, -length)]
            z = np.array([q[2] for q in pts])
            cloth["hair"].tube(pts, [r * .7, r, r * .85, r * .6, .0012], blend(5, Head=ramp(z, 1.86, 2.05), Chest=1 - ramp(z, 1.86, 2.05)), 8, flat=.45, wide=(1, 0, 0), uv_scale=1)
    # High ponytail: a thick stream of tapered strands along the chain.
    chain_points = [np.array(JOINTS["Pony1"][0])] + [np.array(JOINTS[f"Pony{i}"][1]) for i in range(1, 6)]
    t_chain = np.linspace(0, 1, 6)
    for strand in range(34):
        a, rad = rng.uniform(0, tau), math.sqrt(rng.uniform(0, 1))
        length = rng.uniform(.68, 1.0) if strand > 5 else 1.0
        phase = rng.uniform(0, tau)
        t = np.linspace(0, length, 16)
        line = np.stack([np.interp(t, t_chain, [q[i] for q in chain_points]) for i in range(3)], -1)
        for _ in range(2):
            line[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
        spread = .020 + .062 * np.sin(np.clip(t * 1.15, 0, 1) * pi) ** .8
        line[:, 0] += rad * math.cos(a) * spread * 1.15 + .010 * np.sin(t * 9 + phase) * t
        line[:, 1] += rad * math.sin(a) * spread * .55 + .008 * np.cos(t * 11 + phase) * t
        radius = np.interp(t / length, (0, .12, .65, 1), (.010, .021, .016, .001))
        w = np.zeros((16, len(K.BONES)))
        for j, tj in enumerate(t):
            x = np.clip(tj * 5 - .5, 0, 4)
            i0 = int(x)
            i1 = min(4, i0 + 1)
            w[j, K.BONES.index(f"Pony{i0 + 1}")] += 1 - (x - i0)
            w[j, K.BONES.index(f"Pony{i1 + 1}")] += x - i0
        head_share = 1 - ramp(t, 0, .10)
        w *= (1 - head_share)[:, None]
        w[:, K.BONES.index("Head")] += head_share
        cloth["hair"].tube(line, radius, w, 7, flat=.55, wide=(1, 0, 0), uv_scale=1.4)
    # Crimson tie, gold cuff and two crossed pins with hanging charms.
    base = np.array(JOINTS["Pony1"][0])
    for k, (mat, r, off, tint) in enumerate((("gold", .038, -.006, (1.0, .74, .34)), ("silk", .044, .018, (1, 1, 1)), ("gold", .040, .040, (1.0, .74, .34)))):
        c = base + (0, off, -off * .15)
        loop = [c + (r * math.cos(a), 0, r * math.sin(a)) for a in np.linspace(0, tau, 25)]
        cloth[mat].tube(loop, .010, "Head", 8, tint)
    for s in (-1, 1):
        a, b = base + (s * .020, -.005, -.020), base + (s * .150, .010, .045)
        cloth["lacquer"].tube([a, b], [.0062, .0045], "Head", 8, (.60, .05, .06))
        cloth["gold"].ball(b, .016, "Head", 10, 6, (1.0, .74, .34))
        for j, length in enumerate((.055, .038)):
            top = lerp(a, b, .84 - .16 * j)
            cloth["gold"].tube([top, top + (0, 0, -length)], .0016, "Head", 5, (1.0, .74, .34))
            cloth["silk"].ball(top + (0, 0, -length - .011), (.008, .008, .014), "Head", 8, 5)


# ---------------------------------------------------------------- glaive

def glaive(cloth):
    G = GLAIVE
    gold = (1.0, .74, .34)

    def at(z, x=0, y=0):
        return G + (x, y, z)

    def shaft(z0, z1, r, mat, tint=(1, 1, 1), uv_scale=1.0, n=14):
        zz = np.linspace(z0, z1, 12)
        cloth[mat].tube([at(z) for z in zz], r, "Glaive", n, tint, uv_scale=uv_scale)

    def collar(z, r, h, tint=gold, mat="gold"):
        cloth[mat].tube([at(z - h / 2), at(z - h / 4), at(z + h / 4), at(z + h / 2)], [r * .86, r, r, r * .86], "Glaive", 18, tint)

    shaft(-1.08, .74, .0225, "lacquer", (.10, .09, .14))
    shaft(-.46, .34, .0248, "grip")
    for z in (-.48, -.06, .36):
        collar(z, .0295, .030)
    for z in (-.84, -.70, .52, .62):
        collar(z, .0268, .016)
    # Butt spike.
    collar(-1.075, .032, .052)
    cloth["gold"].tube([at(-1.10), at(-1.16), at(-1.25)], [.022, .016, .001], "Glaive", 10, gold)
    # Blade collar and a crane-wing guard.
    collar(.755, .036, .070)
    collar(.805, .030, .028, (1, 1, 1), "silk")
    for s in (-1, 1):
        for i in range(3):
            y = s * (.026 + .016 * i)
            cloth["gold"].tube([at(.790, 0, s * .022), at(.800 - .012 * i, 0, y + s * .030), at(.855 - .030 * i, 0, y + s * .058)], [.010, .0085, .001], "Glaive", 8, gold, flat=.45, wide=(1, 0, 0))
    # Curved single-edged blade: the edge faces -Y, the point sweeps back.
    rows, cols = 40, 9
    front, back, uvs = [], [], []
    for i, t in enumerate(np.linspace(0, 1, rows)):
        z = .825 + .640 * t
        sweep = .175 * t ** 2.4
        width = (.052 + .030 * math.sin(pi * min(1, t * .92) ** 1.4)) * (1 - ramp(t, .80, 1.0).item() ** 1.6 * .995)
        spine_y = .026 + sweep + (.020 * ramp(t, .74, .80).item() * (1 - ramp(t, .80, .93).item()))
        edge_y = spine_y - width * 1.35
        row_f, row_b, row_uv = [], [], []
        for j, u in enumerate(np.linspace(0, 1, cols)):
            y = spine_y * (1 - u) + edge_y * u
            thick = .0085 * (1 - max(0, (u - .32) / .68) ** 1.3) + .0003
            groove = -.0032 * math.exp(-((u - .30) / .07) ** 2) * (t < .70)
            row_f.append(at(z + .012 * u * t, thick + groove, y))
            row_b.append(at(z + .012 * u * t, -thick - groove, y))
            row_uv.append((u, t))
        front.append(row_f)
        back.append(row_b)
        uvs.append(row_uv)
    cloth["blade"].grid(front, "Glaive", np.array(uvs))
    cloth["blade"].grid(back, "Glaive", np.array(uvs), flip=True)
    front, back = np.array(front), np.array(back)
    cloth["blade"].grid(np.stack([back[:, 0], front[:, 0]], 1), "Glaive", np.zeros((rows, 2, 2)) + .02)
    # Tassel: a knot and a spray of crimson threads.
    top = np.array(JOINTS["Tassel1"][0])
    knee = np.array(JOINTS["Tassel2"][0])
    end = np.array(JOINTS["Tassel2"][1])
    cloth["silk"].tube([at(.775, 0, -.030), top], .0060, "Glaive", 7)
    cloth["silk"].ball(top, (.024, .024, .026), "Tassel1", 12, 8)
    cloth["gold"].tube([top + (0, 0, -.018), top + (0, 0, -.036)], [.022, .025], "Tassel1", 14, gold)
    r = np.random.default_rng(5)
    for i in range(30):
        a, q = r.uniform(0, tau), math.sqrt(r.uniform(0, 1))
        off = np.array((math.cos(a) * q, math.sin(a) * q, 0))
        tip = end + off * .055 + (0, 0, r.uniform(-.045, .035))
        pts = [top + off * .014 + (0, 0, -.034), lerp(top, knee, .75) + off * .030, knee + off * .040 + (0, 0, -.02), tip]
        cloth["silk"].tube(pts, [.0050, .0046, .0038, .0012], blend(4, Tassel1=(1, .9, .25, 0), Tassel2=(0, .1, .75, 1)), 5)


MATERIALS = ("skin", "mask", "eyes", "hair", "linen", "indigo", "tail", "silk", "lacquer", "leather", "gold", "feather", "blade", "grip")


def build():
    build_joints()
    K.BONES[:] = JOINTS
    rng = np.random.default_rng(11)
    cloth = {k: K.Mesh() for k in MATERIALS}
    tree = torso(cloth)
    obi(cloth, tree)
    hakama(cloth)
    coat_tails(cloth)
    arms(cloth)
    pauldron(cloth)
    hands(cloth)
    mantle(cloth, rng)
    wings(cloth, rng)
    head(cloth)
    hair(cloth, rng)
    glaive(cloth)
    return cloth
