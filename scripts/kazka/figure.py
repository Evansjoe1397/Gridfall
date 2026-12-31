"""Kazka's figure: sculpted torso, tailored cloth, hair, wreath and jewellery.

World space matches the board: z up, one unit is roughly a metre, face toward -Y.
"""
import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import head as H
from sdf import Field

pi, tau = math.pi, 2 * math.pi
HEAD, HEAD_SCALE = np.array((0, -.004, 2.125)), 1.14
SHOULDER, ELBOW, WRIST = (np.array(v) for v in ((.178, .012, 1.772), (.402, .018, 1.618), (.603, -.006, 1.482)))
SKIRT_ANGLES = 8

JOINTS = {}


def joint(name, head, tail, parent=None):
    JOINTS[name] = (tuple(head), tuple(tail), parent)


def lerp(a, b, t):
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def build_joints():
    joint("Hips", (0, .01, 1.19), (0, .01, 1.36))
    joint("Spine", (0, .01, 1.36), (0, .012, 1.54), "Hips")
    joint("Chest", (0, .012, 1.54), (0, .02, 1.79), "Spine")
    joint("Neck", (0, .02, 1.79), (0, .022, 1.985), "Chest")
    joint("Head", (0, .022, 1.985), (0, .022, 2.33), "Neck")
    joint("Jaw", HEAD + HEAD_SCALE * np.array((0, .005, -.045)), HEAD + HEAD_SCALE * np.array((0, -.095, -.120)), "Head")
    for side, s in (("Left", 1), ("Right", -1)):
        m = np.array((s, 1, 1))
        joint(f"{side}Lid", (HEAD + H.EYE * m * HEAD_SCALE), (HEAD + H.EYE * m * HEAD_SCALE + (0, -.04, 0)), "Head")
        joint(f"{side}Eye", (HEAD + H.EYE * m * HEAD_SCALE), (HEAD + H.EYE * m * HEAD_SCALE + (0, -.03, 0)), "Head")
        joint(f"{side}Arm", SHOULDER * m, ELBOW * m, "Chest")
        joint(f"{side}ForeArm", ELBOW * m, WRIST * m, f"{side}Arm")
        joint(f"{side}Hand", WRIST * m, (WRIST + (WRIST - ELBOW) * .4) * m, f"{side}ForeArm")
        for name, root, mid, tip in finger_joints(s):
            joint(f"{side}{name}1", root, mid, f"{side}Hand")
            joint(f"{side}{name}2", mid, tip, f"{side}{name}1")
        mid = lerp(ELBOW, WRIST, .72) * m
        joint(f"{side}Sleeve1", mid, mid + (0, .02, -.20), f"{side}ForeArm")
        joint(f"{side}Sleeve2", mid + (0, .02, -.20), mid + (0, .04, -.42), f"{side}Sleeve1")
        joint(f"{side}UpLeg", (s * .085, .01, 1.14), (s * .085, -.005, .64), "Hips")
        joint(f"{side}Leg", (s * .085, -.005, .64), (s * .085, .02, .115), f"{side}UpLeg")
        joint(f"{side}Foot", (s * .085, .02, .115), (s * .09, -.12, .03), f"{side}Leg")
        joint(f"{side}Braid1", (s * .125, -.075, 1.93), (s * .125, -.135, 1.70), "Head")
        joint(f"{side}Braid2", (s * .125, -.135, 1.70), (s * .115, -.150, 1.46), f"{side}Braid1")
    joint("Hair1", (0, .155, 2.00), (0, .165, 1.78), "Head")
    joint("Hair2", (0, .165, 1.78), (0, .175, 1.52), "Hair1")
    joint("Hair3", (0, .175, 1.52), (0, .185, 1.24), "Hair2")
    joint("Sash1", (.10, -.12, 1.30), (.13, -.21, 1.02), "Hips")
    joint("Sash2", (.13, -.21, 1.02), (.15, -.29, .72), "Sash1")
    for i in range(SKIRT_ANGLES):
        a = tau * i / SKIRT_ANGLES
        top, mid, low = (skirt_axis(z, a) for z in (1.16, .64, .06))
        joint(f"Skirt{i}A", top, mid, "Hips")
        joint(f"Skirt{i}B", mid, low, f"Skirt{i}A")


def skirt_profile(z):
    """Radii and rearward shift of the gown at height z."""
    t = np.clip((1.36 - np.asarray(z, float)) / 1.34, 0, 1)
    rx = .118 + .115 * np.sin(np.clip(t / .16, 0, 1) * pi / 2) + .255 * np.clip((t - .08) / .92, 0, 1) ** 1.08
    ry = .092 + .098 * np.sin(np.clip(t / .16, 0, 1) * pi / 2) + .245 * np.clip((t - .08) / .92, 0, 1) ** 1.10
    return rx, ry, .012 + .085 * t ** 2.2


def skirt_axis(z, a):
    # Angle zero is the front (-Y), increasing toward +X.
    rx, ry, shift = skirt_profile(z)
    return np.array((rx * math.sin(a), shift - ry * math.cos(a), z))


BONES = []


class Mesh:
    """Accumulates vertices, UVs, tints and skin weights for one material."""

    def __init__(self):
        self.p, self.uv, self.tint, self.w, self.f = [], [], [], [], []
        self.n = 0

    def add(self, points, faces, weights, uv=None, tint=(1, 1, 1)):
        points = np.asarray(points, float).reshape(-1, 3)
        n = len(points)
        self.p.append(points)
        self.uv.append(np.zeros((n, 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2))
        self.tint.append(np.broadcast_to(np.asarray(tint, float), (n, 3)).copy())
        if isinstance(weights, str):
            w = np.zeros((n, len(BONES)))
            w[:, BONES.index(weights)] = 1
            weights = w
        self.w.append(weights)
        self.f += [tuple(int(i) + self.n for i in f) for f in faces]
        self.n += n

    def grid(self, rows, weights, uv=None, tint=(1, 1, 1), closed=False, flip=False, cap=False):
        rows = np.asarray(rows, float)
        m, n = rows.shape[:2]
        if closed:  # Duplicate the seam so textures wrap cleanly.
            rows = np.concatenate([rows, rows[:, :1]], 1)
            if not isinstance(weights, str):
                weights = weights.reshape(m, n, -1)
                weights = np.concatenate([weights, weights[:, :1]], 1).reshape(m * (n + 1), -1)
            if np.ndim(tint) == 3:
                tint = np.concatenate([tint, tint[:, :1]], 1)
            n += 1
        if uv is None:
            v, u = np.mgrid[0:m, 0:n]
            uv = np.stack([u / (n - 1), v / (m - 1)], -1)
        faces = []
        for i in range(m - 1):
            for j in range(n - 1):
                q = (i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j)
                faces.append(q[::-1] if flip else q)
        if cap:
            count = n - 1 if closed else n
            a, b = tuple(range(count)), tuple((m - 1) * n + j for j in range(count))
            faces += [a if flip else a[::-1], b[::-1] if flip else b]
        self.add(rows, faces, weights, uv, tint if np.ndim(tint) == 1 else np.asarray(tint).reshape(-1, 3))

    def tube(self, path, radii, weights, n=8, tint=(1, 1, 1), flat=1.0, wide=None, uv_scale=1.0):
        """Tapered sweep; `flat` squashes across the `wide` direction."""
        P = np.asarray(path, float)
        m = len(P)
        radii = np.broadcast_to(radii, (m,))
        T = np.gradient(P, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
        rows, u = [], None
        for i in range(m):
            if wide is not None:
                u = np.asarray(wide[i] if np.ndim(wide) == 2 else wide, float)
            elif u is None:
                u = np.cross(T[i], (0, 0, 1.0) if abs(T[i][2]) < .9 else (1.0, 0, 0))
            u = u - T[i] * u.dot(T[i])
            u = u / (np.linalg.norm(u) + 1e-9)
            v = np.cross(T[i], u)
            rows.append([P[i] + radii[i] * (math.cos(tau * j / n) * u + math.sin(tau * j / n) * flat * v) for j in range(n)])
        if not isinstance(weights, str):
            weights = np.repeat(np.asarray(weights), n, 0)
        vv, uu = np.mgrid[0:m, 0:n + 1]
        self.grid(rows, weights, np.stack([uu / n, vv / max(1, m - 1) * uv_scale], -1), tint, closed=True, cap=True)

    def ball(self, c, r, weights, n=8, steps=5, tint=(1, 1, 1)):
        r = np.broadcast_to(r, (3,))
        rows = [[np.array(c) + r * (math.cos(l) * math.cos(tau * j / n), math.cos(l) * math.sin(tau * j / n), math.sin(l))
                 for j in range(n)] for l in np.linspace(-pi / 2 * .97, pi / 2 * .97, steps + 1)]
        self.grid(rows, weights, tint=tint, closed=True, cap=True)


def blend(n, **parts):
    """Weights from named per-vertex arrays, normalised."""
    w = np.zeros((n, len(BONES)))
    for name, value in parts.items():
        w[:, BONES.index(name)] += np.broadcast_to(value, (n,))
    return w / np.maximum(w.sum(1, keepdims=True), 1e-9)


def ramp(v, a, b):
    t = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def chain(z, stops):
    """Smoothly split weight along a chain: stops = [(name, z where it is full), ...] descending."""
    out = {}
    names = [s[0] for s in stops]
    zs = [s[1] for s in stops]
    for i, name in enumerate(names):
        w = np.ones_like(z)
        if i > 0:
            w = w * ramp(z, zs[i - 1], zs[i])
        if i < len(names) - 1:
            w = w * (1 - ramp(z, zs[i], zs[i + 1]))
        out[name] = w
    return out


def simplify(points, faces, target):
    """Collapse a voxel mesh to a triangle budget while keeping curvature."""
    mesh = bpy.data.meshes.new("clay")
    mesh.from_pydata(points.tolist(), [], [list(map(int, f)) for f in faces])
    obj = bpy.data.objects.new("clay", mesh)
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new("d", "DECIMATE")
    mod.ratio = min(1, target / (2 * len(faces)))
    mod.use_symmetry = True
    result = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    p = np.empty(len(result.vertices) * 3)
    result.vertices.foreach_get("co", p)
    f = [tuple(q.vertices) for q in result.polygons]
    bpy.data.objects.remove(obj)
    return p.reshape(-1, 3), f


def torso_field(arms=True):
    f = Field((-.30, -.18, 1.10), (.30, .18, 1.94), .006)
    f.add(f.ellipsoid((0, .012, 1.20), (.165, .125, .15)))
    f.add(f.ellipsoid((0, .012, 1.38), (.104, .080, .15)), .05)
    f.add(f.ellipsoid((0, .010, 1.60), (.132, .092, .175)), .05)
    for s in (-1, 1):
        f.add(f.ellipsoid((s * .060, -.062, 1.632), (.056, .058, .056)), .035)
        f.add(f.cone((s * .03, .020, 1.770), (s * .168, .012, 1.765), .052, .054), .04)
        if arms:
            f.add(f.cone((s * .168, .012, 1.765), tuple(ELBOW * (s, 1, 1)), .052, .036), .02)
        f.add(f.cone((s * .012, .030, 1.88), (s * .115, .022, 1.795), .030, .028), .05)
        f.add(f.cone((s * .018, -.052, 1.768), (s * .135, -.022, 1.800), .008, .009), .022)
    f.add(f.cone((0, .020, 1.74), (0, .024, 1.92), .050, .047), .035)
    return f


def finger_joints(s):
    """Knuckles mirrored from the sculpted hand, transformed onto the wrist."""
    rows = []
    for name, (base, splay, lengths, _) in zip(("Index", "Middle", "Ring", "Little"), H.FINGERS):
        z = -.082 + abs(base) * .16
        a = np.array((0, base, z))
        d = np.array((-.22, math.sin(splay), -math.cos(splay)))
        rows.append((name, a, a + d * lengths[0], a + d * sum(lengths)))
    rows.append(("Thumb", np.array((-.006, -.022, -.030)), np.array((-.018, -.050, -.070)), np.array((-.022, -.051, -.108))))
    return [(n, *(place_hand(p[None], s)[0] for p in q)) for n, *q in rows]


def place_hand(p, s, scale=1.06):
    """Left-hand clay to the wrist. The palm faces down in the rest pose."""
    d = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
    down = np.array((0, 0, -1.0))
    palm = down - d * down.dot(d)
    palm /= np.linalg.norm(palm)
    thumb = np.cross(palm, d)
    thumb = thumb if thumb[1] < 0 else -thumb
    q = WRIST + scale * (p[:, :1] * -palm + p[:, 1:2] * -thumb + (-p[:, 2:3] - .005) * d)
    return q * (s, 1, 1)


def outside(points, faces):
    return BVHTree.FromPolygons([tuple(p) for p in points], [tuple(map(int, f)) for f in faces])


def drape(tree, guess, offset):
    """Fit points to the body surface, then lift them along its normal."""
    out = np.empty_like(guess)
    for i, g in enumerate(guess.reshape(-1, 3)):
        co, normal, _, _ = tree.find_nearest(Vector(g))
        n = Vector(g) - co
        if n.dot(normal) < 0 or n.length < 1e-5:
            n = normal
        out.reshape(-1, 3)[i] = co + normal * (offset if np.isscalar(offset) else offset.reshape(-1)[i])
    return out


def torso_weights(p):
    z, x = p[:, 2], np.abs(p[:, 0])
    c = chain(z, [("Neck", 1.90), ("Chest", 1.70), ("Spine", 1.45), ("Hips", 1.26)])
    arm = ramp(x + (1.77 - z) * .25, .135, .225) * ramp(z, 1.56, 1.66)
    for k in c:
        c[k] = c[k] * (1 - arm)
    c["LeftArm"], c["RightArm"] = arm * (p[:, 0] > 0), arm * (p[:, 0] <= 0)
    return blend(len(p), **c)


def skirt_weights(p, top=1.30):
    """Eight pairs of sway joints share each vertex by angle and height."""
    w = np.zeros((len(p), len(BONES)))
    _, _, shift = skirt_profile(p[:, 2])
    a = np.mod(np.arctan2(p[:, 0], -(p[:, 1] - shift)), tau) / tau * SKIRT_ANGLES
    i0 = a.astype(int) % SKIRT_ANGLES
    t = a - np.floor(a)
    t = t * t * (3 - 2 * t)
    c = chain(p[:, 2], [("Hips", top - .06), ("A", .86), ("B", .36)])
    rows = np.arange(len(p))
    w[:, BONES.index("Hips")] = c["Hips"]
    for side, share in ((0, 1 - t), (1, t)):
        for part in "AB":
            index = np.array([BONES.index(f"Skirt{i}{part}") for i in range(SKIRT_ANGLES)])
            w[rows, index[(i0 + side) % SKIRT_ANGLES]] += share * c[part]
    return w


def gown(cloth):
    """Pleated linen overskirt, garnet underskirt and their hems."""
    def surface(z, a, offset, pleats, depth, seed, flare=1.0):
        rx, ry, shift = skirt_profile(z)
        t = np.clip((1.36 - z) / 1.34, 0, 1)
        q = a * pleats + 1.1 * np.sin(a * 3 + seed) + .7 * np.sin(a * 5 - seed * 2) * t
        fold = (1 - np.abs(np.sin(q / 2)) ** .75) * 2 - .75
        amount = depth * np.minimum(1, t * 7) * (.22 + .78 * t ** .8)
        slow = .020 * t ** 1.5 * np.sin(a * 4 + seed + t * 2.5)
        r = 1 + offset / .3
        x = (rx * r + (fold * amount + slow) * flare) * np.sin(a)
        y = shift - (ry * r + (fold * amount + slow) * flare) * np.cos(a)
        crease = np.clip(.5 - fold * .55, 0, 1) * np.minimum(1, t * 5)
        return np.stack([x, y, z], -1), crease

    # Underskirt.
    rows, cols = 18, 168
    tt, aa = np.meshgrid(np.linspace(0, 1, rows) ** .9, np.linspace(0, tau, cols + 1)[:-1], indexing="ij")
    z = 1.350 - 1.325 * tt
    # Pleats deepen only where the overskirt leaves them visible.
    shown = np.maximum(np.exp(-(np.minimum(aa, tau - aa) / .55) ** 4), ramp(tt, .82, .97))
    p, crease = surface(z, aa, -.030 + .012 * shown, 24, .012 + .017 * shown, 2.0)
    p[-1, :, 2] = .022 + .006 * np.sin(aa[-1] * 9)
    tint = 1 - crease[..., None] * np.array((.45, .52, .50))
    v = .46 * (1 - tt)
    uu = np.linspace(0, 2, cols + 1)
    uv = np.stack([np.broadcast_to(uu, (rows, cols + 1)), np.concatenate([v, v[:, :1]], 1)], -1)
    cloth["velvet"].grid(p, skirt_weights(p.reshape(-1, 3)), uv, tint, closed=True, flip=True)
    # Overskirt: opens at the front and rises there in a scooped hem.
    rows, cols = 28, 192
    tt, s = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing="ij")
    gap = .10 + .50 * ramp(tt, .02, 1.0) ** 1.2
    aa = gap + s * (tau - 2 * gap)
    front = np.exp(-((np.minimum(aa, tau - aa)) / .95) ** 2)
    low = .105 + .30 * front
    z = 1.345 - (1.345 - low) * tt
    p, crease = surface(z, aa, .010, 20, .034, .6, 1.10)
    lift = ramp(np.minimum(s, 1 - s), .035, 0) * tt  # The cut edge rolls outward.
    p[..., 1] -= .030 * lift
    p[..., 0] += np.sign(np.sin(aa)) * .012 * lift
    tint = 1 - crease[..., None] * np.array((.26, .31, .33)) * (.5 + .5 * tt[..., None])
    uv = np.stack([s, 1 - tt], -1)
    w = skirt_weights(p.reshape(-1, 3))
    cloth["skirt"].grid(p, w, uv, tint, flip=True)
    for j, sgn in ((0, 1), (cols - 1, -1)):
        cloth["gold"].tube(p[:, j] + (0, -.003, 0), .0042, w.reshape(rows, cols, -1)[:, j], 6, (.95, .70, .32))
    cloth["gold"].tube(p[-1, ::2] - (0, 0, .001), .0045, w.reshape(rows, cols, -1)[-1, ::2], 6, (.95, .70, .32))


def bodice(cloth, tree):
    """Off-shoulder blouse with a gathered neckline and a laced velvet corset."""
    cols = 112
    aa = np.linspace(0, tau, cols + 1)[:-1]
    front, side = np.maximum(np.cos(aa), 0), np.abs(np.sin(aa))
    neck = np.stack([.150 * np.sin(aa), .016 - .092 * np.cos(aa), 1.716 + .075 * side ** 1.5 + .055 * np.maximum(-np.cos(aa), 0)], -1)
    waist = np.stack([.20 * np.sin(aa), .012 - .18 * np.cos(aa), np.full(cols, 1.50)], -1)
    rows, tint = [], []
    for i, t in enumerate(np.linspace(0, 1, 13)):
        g = lerp(neck, waist, t)
        gather = .5 + .5 * np.cos(aa * 34 + 2 * np.sin(aa * 3))
        q = drape(tree, g, .008 + .0065 * gather * (1 - t * .5) + .005 * math.sin(pi * t))
        rows.append(q)
        tint.append(1 - (1 - gather)[:, None] * np.array((.17, .21, .23)))
    p = np.array(rows)
    cloth["sleeve"].grid(p, torso_weights(p.reshape(-1, 3)), np.stack(np.broadcast_arrays(np.linspace(0, 2, cols + 1)[None], .600 + .035 * np.linspace(0, 1, 13)[:, None]), -1),
                         np.array(tint), closed=True, flip=True)
    # Standing ruffle with a stitched band beneath it.
    ruffle = []
    for k in range(5):
        t = k / 4
        wave = np.sin(aa * 34) * .0075 * t
        out = np.stack([np.sin(aa), -np.cos(aa), 0 * aa], -1)
        ruffle.append(p[0] + out * (.003 + .016 * t + wave)[:, None] + np.stack([0 * aa, 0 * aa, .026 * math.sin(t * 2.2) + 0 * aa], -1))
    r = np.array(ruffle)
    cloth["sleeve"].grid(r, torso_weights(np.repeat(p[:1], 5, 0).reshape(-1, 3)),
                         np.stack(np.broadcast_arrays(np.linspace(0, 3, cols + 1)[None], np.linspace(.945, .997, 5)[:, None]), -1), closed=True)
    cloth["red"].tube(np.concatenate([p[0], p[0][:1]]) + (0, 0, .002), .0050, torso_weights(np.concatenate([p[0], p[0][:1]])), 6)

    # Corset: sweetheart top edge, pointed basque and vertical boning.
    n, m = 96, 20
    aa = np.linspace(0, tau, n + 1)[:-1]
    f = np.maximum(np.cos(aa), 0)
    top = 1.600 + .036 * np.exp(-((np.abs(np.sin(aa)) - .42) / .26) ** 2) * (np.cos(aa) > 0) - .020 * f ** 8 + .045 * np.maximum(-np.cos(aa), 0)
    low = 1.315 - .085 * f ** 6 - .030 * np.maximum(-np.cos(aa), 0) ** 4
    rows, tint = [], []
    for t in np.linspace(0, 1, m):
        z = top * (1 - t) + low * t
        g = np.stack([.26 * np.sin(aa), .012 - .22 * np.cos(aa), z], -1)
        rib = np.abs(np.sin(aa * 8)) ** .5
        q = drape(tree, g, .0195 + .0035 * rib)
        q[:, 2] = z
        rows.append(q)
        tint.append(.72 + .33 * rib[:, None] * np.ones(3))
    p = np.array(rows)
    w = torso_weights(p.reshape(-1, 3))
    wg = w.reshape(m, n, -1)
    cloth["velvet"].grid(p, w, np.stack(np.broadcast_arrays(np.linspace(0, 1, n + 1)[None], np.linspace(.985, .53, m)[:, None]), -1), np.array(tint), closed=True, flip=True)
    close = lambda i: list(range(n)) + [0]
    for i, r in ((0, .0058), (m - 1, .0058)):
        cloth["gold"].tube(p[i][close(i)], r, wg[i][close(i)], 7, (.95, .70, .32))
    for j in range(6, n, 12):
        cloth["gold"].tube(p[:, j] + (p[:, j] - (0, .012, 0)) * (.012, .012, 0), .0026, wg[:, j], 5, (.95, .70, .32))
    # Front lacing over a linen placket.
    out = np.array((0, -.004, 0))
    left, right = p[:, 3], p[:, n - 3]
    end = int(np.sum(p[:, 0, 2] > 1.372))  # The belt covers the lower lacing.
    cloth["sleeve"].grid(np.stack([left + out * 1.6, p[:, 0] + out * 3.2, right + out * 1.6], 1)[:end], np.stack([wg[:, 3], wg[:, 0], wg[:, n - 3]], 1)[:end].reshape(end * 3, -1),
                         np.stack(np.broadcast_arrays(np.linspace(.3, .4, 3)[None], np.linspace(.605, .635, end)[:, None]), -1), flip=False)
    for i in range(1, end - 2, 2):
        for a, b in ((left, right), (right, left)):
            mid = (a[i] + b[i + 2]) / 2 + (0, -.018, 0)
            cloth["red"].tube([a[i] + out * 2, mid, b[i + 2] + out * 2], .0036, np.stack([wg[i, 0], wg[i + 1, 0], wg[i + 2, 0]]), 6)
        for q in (left, right):
            cloth["gold"].ball(q[i] + out, .0068, "Spine" if q[i][2] < 1.55 else "Chest", 8, 4, (.95, .70, .32))
    # A flat woven belt: gold selvedges and a row of counted diamonds.
    n = 80
    aa = np.linspace(0, tau, n + 1)[:-1]
    band = []
    for k in range(5):
        z = 1.327 + .078 * (k / 4 - .5) - .014 * np.cos(aa)
        g = np.stack([.25 * np.sin(aa), .012 - .2 * np.cos(aa), z], -1)
        q = drape(tree, g, .0295 + .003 * math.sin(pi * k / 4))
        q[:, 2] = z
        band.append(q)
    q = np.array(band)
    # Relax the fit so the cloth spans the hollows of the waist.
    for _ in range(6):
        q[..., :2] = (np.roll(q, 1, 1)[..., :2] + 2 * q[..., :2] + np.roll(q, -1, 1)[..., :2]) / 4
    bw = torso_weights(q.reshape(-1, 3))
    cloth["red"].grid(q, bw, tint=np.array([[(.86 + .16 * (j % 2),) * 3 for j in range(n)] for k in range(5)]), closed=True)
    bw = bw.reshape(5, n, -1)
    loop = list(range(n)) + [0]
    for k in (0, 4):
        cloth["gold"].tube(q[k][loop], .0046, bw[k][loop], 6, (.95, .70, .32))
    for j in range(0, n, 4):
        d = q[2, j] - (0, .012, q[2, j, 2])
        d = d / np.linalg.norm(d)
        c = q[2, j] + d * .0025
        side = np.array((-d[1], d[0], 0))
        diamond = [c + (0, 0, .021), c + side * .0135, c - (0, 0, .021), c - side * .0135, c + (0, 0, .021)]
        cloth["gold"].tube(diamond, .0022, np.repeat(bw[2, j][None], 5, 0), 4, (.95, .70, .32))
        cloth["gold"].ball(c + d * .001, .0042, np.repeat(bw[2, j][None], 24, 0), 6, 3, (.95, .70, .32))
    knot = np.array((.095, -.140, 1.318))
    for dx, dz, r in ((-.030, .012, .026), (.030, .008, .026), (0, 0, .020)):
        cloth["red"].ball(knot + (dx, -.012, dz), (r * 1.25, r * .75, r), "Hips", 12, 8)
    for sway, length, phase in ((-.022, .47, 0), (.036, .56, 1.5)):
        t = np.linspace(0, 1, 14)
        z = knot[2] - length * t
        rx, ry, shift = skirt_profile(z)
        a = .52 + sway * 3 * t + .06 * np.sin(t * 5 + phase)
        centre = np.stack([(rx + .045 + .02 * t) * np.sin(a), shift - (ry + .045 + .02 * t) * np.cos(a), z], -1)
        centre[0] = knot + (0, -.014, 0)
        across = np.stack([np.cos(a), np.sin(a), 0 * a], -1)
        half = (.017 + .014 * t)[:, None]
        strip = np.stack([centre - across * half, centre + np.stack([0 * t, -.007 + 0 * t, 0 * t], -1), centre + across * half], 1)
        c = chain(z, [("Hips", 1.30), ("Sash1", 1.16), ("Sash2", .86)])
        w = np.repeat(blend(len(t), **c), 3, 0)
        shade = np.ones((14, 3, 3))
        for i in range(9, 14):
            shade[i] = ((1.5, 3.2, 2.4), (1, 1, 1))[i % 2]
        cloth["red"].grid(strip, w, tint=shade)
        for k in np.linspace(-1, 1, 7):
            a0 = centre[-1] + across[-1] * half[-1] * k
            cloth["gold"].tube([a0, a0 + (k * .004, -.004, -.034), a0 + (k * .010, -.002, -.070)], [.0032, .0040, .0022], "Sash2", 5, (.95, .70, .32))


def sleeves(cloth):
    d = (WRIST - SHOULDER) / np.linalg.norm(WRIST - SHOULDER)
    for name, s in (("Left", 1), ("Right", -1)):
        rows, tints, cuts = [], [], []
        m, n = 32, 60
        aa = np.linspace(0, tau, n + 1)[:-1]
        down = np.cos(aa) * .5 + .5  # One at the underside.
        for i, t in enumerate(np.linspace(0, 1, m)):
            # Centreline from shoulder cap through the elbow to the cuff.
            k = t * 2
            c = lerp(SHOULDER - d * .030, ELBOW, k) if k < 1 else lerp(ELBOW, WRIST + d * .012, k - 1)
            puff = .034 * math.sin(pi * min(1, t / .36)) ** .8 if t < .36 else 0
            band = -.014 * math.exp(-((t - .40) / .035) ** 2)
            r = .070 + puff + band - .012 * ramp(t, .1, .4) + .012 * ramp(t, .5, 1)
            bell = float(ramp(t, .47, 1.0)) ** 1.25
            gather = np.sin(aa * 10 + 1.4 * np.sin(aa * 2)) * (.0045 + .0065 * bell) * (1 if t < .36 or t > .46 else .4)
            u = np.array((0, 1.0, 0))
            v = np.cross(d, u)
            v = v if v[2] < 0 else -v
            hang = .36 * bell * down ** 2.1
            ring = c + (r + gather)[:, None] * (np.sin(aa)[:, None] * u * (1 - .30 * bell * down[:, None]) + np.cos(aa)[:, None] * v)
            ring = ring + np.stack([-.10 * hang, .10 * hang, -hang * .97], -1)
            rows.append(ring)
            tints.append(1 - np.clip(.5 - gather / .018, 0, 1)[:, None] * np.array((.24, .29, .31)))
        p = np.array(rows)
        flat = p.reshape(-1, 3)
        along = np.repeat(np.linspace(0, 1, m), n)
        hang = (.36 * ramp(np.linspace(0, 1, m), .47, 1.0)[:, None] ** 1.25 * down[None] ** 2.1).reshape(-1)
        s1, s2 = ramp(hang, .03, .15), ramp(hang, .16, .34)
        fore = ramp(along, .43, .57)
        shoulder = 1 - ramp(along, -.02, .11)
        w = blend(len(flat), **{"Chest": shoulder * .55, f"{name}Arm": (1 - fore) * (1 - shoulder * .55), f"{name}ForeArm": fore * (1 - s1),
                                f"{name}Sleeve1": fore * s1 * (1 - s2), f"{name}Sleeve2": fore * s1 * s2})
        p = p * (s, 1, 1)
        cloth["sleeve"].grid(p, w, tint=np.array(tints), closed=True, flip=s < 0)
        wg = w.reshape(m, n, -1)
        lining = p.copy()
        axis = lining.mean(1, keepdims=True)
        lining = lining + (axis - lining) * .07
        cloth["red"].grid(lining[21:], wg[21:].reshape(-1, wg.shape[-1]), tint=(.55, .5, .5), closed=True, flip=s > 0)
        loop = list(range(n)) + [0]
        cloth["gold"].tube(p[-1][loop], .0042, wg[-1][loop], 6, (.95, .70, .32))
        i = 13
        cloth["red"].tube(p[i][loop], .0075, wg[i][loop], 7)
        cloth["gold"].ball(p[i][n // 2] * (1, 1, 1) + (0, -.004, .006), .012, f"{name}Arm", 10, 6, (.95, .70, .32))


def skull_point(phi, theta, lift):
    """Point over the cranium: phi 0 is the face, pi the nape; theta from the crown."""
    c, r = np.array((0, .024, .050)), np.array((.123, .146, .124)) + lift
    p = c + r * np.array((math.sin(theta) * math.sin(phi), -math.sin(theta) * math.cos(phi), math.cos(theta)))
    return HEAD + HEAD_SCALE * p


def hair_weights(p):
    c = chain(p[:, 2], [("Head", 2.02), ("Hair1", 1.86), ("Hair2", 1.62), ("Hair3", 1.36)])
    return blend(len(p), **c)


def hair(cloth):
    rng = np.random.default_rng(11)
    # Scalp cap closes gaps between locks.
    rows = []
    for th in np.linspace(.02, 1.0, 14):
        row = []
        for phi in np.linspace(0, tau, 49)[:-1]:
            f = max(0, math.cos(phi))
            limit = 1.90 - .93 * f ** .75
            row.append(skull_point(phi, th * limit, .0045))
        rows.append(row)
    cloth["hair"].grid(rows, "Head", tint=(.62, .6, .62), closed=True)

    def lock(phi, layer, width, end, swing, seed):
        """Combed from the centre parting, behind the ear and down the back."""
        r = np.random.default_rng(seed)
        s = 1 if math.sin(phi) >= 0 else -1
        ph = abs(phi)
        pts, wide = [], []
        start = np.array((s * .004, -.112 + .222 * (ph - .55) / (pi - .55), 0))
        lift = .010 + .0065 * layer
        steps = 7
        for i in range(steps):
            t = i / (steps - 1)
            # Sweep back as it descends so the face stays open.
            f = ph + (.62 * t ** 1.3 if ph < 1.7 else .10 * t)
            th = .20 + t * 1.62
            q = skull_point(s * min(f, pi - .02), th * (.88 if ph < 1.0 else 1), lift + .004 * math.sin(pi * t))
            if i < 3:
                x = HEAD[0] + HEAD_SCALE * start[0]
                y = HEAD[1] + HEAD_SCALE * (.024 + start[1])
                zz = 1 - ((start[1]) / (.146 + lift)) ** 2
                root = np.array((x, y, HEAD[2] + HEAD_SCALE * (.050 + (.124 + lift) * math.sqrt(max(.05, zz)))))
                q = lerp(root, q, (0, .42, .80)[i])
            pts.append(q)
        last = pts[-1]
        length = last[2] - end
        a = s * (ph - pi) / pi  # Lateral place across the back.
        target = np.array((-a * .30 + swing * .016, .128 + .026 * layer - .035 * abs(a), end))
        for i in range(1, 11):
            t = i / 10
            ease = 1 - (1 - min(1, t * 1.8)) ** 2
            x = last[0] + (target[0] - last[0]) * ease
            y = last[1] + (target[1] - last[1]) * ease + .045 * t * t
            wave = math.sin(t * 7.5 + seed * .9) * .013 * t ** .6
            pts.append(np.array((x + wave, y + .010 * math.cos(t * 6 + seed), last[2] - length * t)))
        P = np.array(pts)
        t = np.linspace(0, 1, len(P))
        rad = width * np.minimum(1, .30 + t * 4.5) * (1 - .10 * t) * np.maximum(0, 1 - ramp(t, .74, 1.02) * .93)
        centre = np.stack([0 * t, np.full(len(t), .03), P[:, 2] * .6 + 2.12 * .4], -1)
        normal = P - centre
        T = np.gradient(P, axis=0)
        cloth["hair"].tube(P, rad, hair_weights(P), 5, (.80 + .30 * r.random(),) * 3, .36, np.cross(T, normal), 1.4)

    seed = 0
    for layer, count, width, end in ((0, 17, .037, 1.28), (1, 15, .032, 1.22), (2, 11, .024, 1.32)):
        for i in range(count):
            for s in (-1, 1):
                seed += 1
                ph = .60 + (pi - .66) * (i + .5 * (layer % 2)) / (count - .4)
                lock(s * ph, layer, width * (.85 + .3 * rng.random()), end + .10 * rng.random() + .14 * max(0, 1.4 - ph), rng.normal(), seed)
    # Fine flyaway strands break up the outline.
    for i in range(26):
        s = 1 if i % 2 else -1
        lock(s * rng.uniform(.6, 3.1), 3, .0065, 1.18 + .30 * rng.random(), rng.normal() * 2, 200 + i)

    # Two face-framing braids carry silk bows and gold cuffs.
    for name, s in (("Left", 1), ("Right", -1)):
        guide = [skull_point(s * .50, .52, .014), skull_point(s * .80, .95, .020), skull_point(s * .98, 1.35, .020), HEAD + HEAD_SCALE * np.array((s * .117, -.040, -.090)),
                 np.array((s * .130, -.090, 1.900)), np.array((s * .128, -.130, 1.800)), np.array((s * .122, -.158, 1.690)),
                 np.array((s * .118, -.168, 1.580)), np.array((s * .118, -.165, 1.470))]
        G = np.array(guide)
        m = 66
        k = np.linspace(0, len(G) - 1, m)
        P = np.stack([np.interp(k, range(len(G)), G[:, i]) for i in range(3)], -1)
        for _ in range(14):
            P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        T = np.gradient(P, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        U = np.cross(T, (0, -1.0, 0))
        U /= np.linalg.norm(U, axis=1, keepdims=True)
        V = np.cross(T, U)
        t = np.linspace(0, 1, m)
        size = (.0165 * (1 - .28 * t) * np.minimum(1, .35 + t * 5))[:, None]
        w = blend(m, **chain(P[:, 2], [("Head", 1.98), (f"{name}Braid1", 1.83), (f"{name}Braid2", 1.58)]))
        for q in range(3):
            phase = t * 34 + tau * q / 3
            path = P + U * size * np.sin(phase)[:, None] + V * size * .62 * np.sin(2 * phase)[:, None]
            cloth["hair"].tube(path, size[:, 0] * .74, w, 6, (.95 + .12 * q,) * 3, .85, None, 3)
        tip, tw = P[-1], f"{name}Braid2"
        cloth["gold"].tube([P[-8], P[-6], P[-4]], [.0165, .0178, .0165], tw, 12, (.95, .70, .32))
        for j in range(7):
            a = tau * j / 7
            cloth["hair"].tube([tip + (0, 0, .012), tip + (.011 * math.cos(a), .009 * math.sin(a), -.030), tip + (.004 * math.cos(a), .004 * math.sin(a), -.085)],
                               [.0065, .0085, .0012], tw, 5, (1, 1, 1))
        b = P[-9] + (0, -.017, 0)
        cloth["red"].ball(b, (.011, .009, .011), tw, 8, 5)
        for dx in (-1, 1):
            # A pinched satin loop: narrow at the knot, full and folded at the end.
            bow, shade = [], []
            for t in np.linspace(0, 1, 7):
                half = .004 + .017 * math.sin(pi * min(1, t * .80 + .06)) ** .9
                bow.append([b + (dx * .050 * t, -.004 - .010 * math.sin(pi * t) * (1 - abs(q)) - .003 * math.cos(q * 5), .010 * t + half * q) for q in np.linspace(-1, 1, 7)])
                shade.append([(.62 + .45 * t + .12 * math.cos(q * 6),) * 3 for q in np.linspace(-1, 1, 7)])
            cloth["red"].grid(bow, tw, tint=np.array(shade))
            cloth["red"].tube([b, b + (dx * .014, -.004, -.040), b + (dx * .027, -.002, -.092)], [.003, .0095, .0110], tw, 6, (.85, .85, .85), .22)


def wreath(cloth):
    """Poppies, daisies, wheat and guelder-rose berries on a braided ring."""
    flora = cloth["flora"]
    rng = np.random.default_rng(3)
    C = HEAD + HEAD_SCALE * np.array((0, .026, .098))

    def at(a, up=0, out=0):
        n = np.array((math.sin(a), -math.cos(a), 0))
        r = np.array((.136, .158, 0)) * HEAD_SCALE + out
        tilt = -.030 * math.cos(a)  # Raised above the brow, low at the nape.
        return C + (r[0] * n[0], r[1] * n[1], up - tilt), n

    ring = np.linspace(0, tau, 73)
    for k in range(2):
        flora.tube([at(a, .008 * math.sin(a * 11 + k * pi), .008 * math.cos(a * 11 + k * pi))[0] for a in ring], .0085, "Head", 6, (.17, .20, .09))

    def frame(n, up=.45):
        z = np.array(n, float) + (0, 0, up)
        z /= np.linalg.norm(z)
        x = np.cross((0, 0, 1.0), z)
        x /= np.linalg.norm(x)
        return x, np.cross(z, x), z

    def leaf(a, spin, length, colour, up=0):
        c, n = at(a, up, .004)
        x, y, z = frame(n, .3)
        d = x * math.cos(spin) + y * math.sin(spin)
        e = np.cross(z, d)
        rows, shade = [], []
        for i in range(5):
            t = i / 4
            width = length * .23 * math.sin(pi * min(1, t * .93 + .05)) ** .8
            centre = c + d * length * t + z * (.018 * math.sin(pi * t * .9) + .004)
            rows.append([centre - e * width + z * .005, centre, centre + e * width + z * .005])
            shade.append([np.array(colour) * q for q in (.85 + .3 * t, .62, 1 + .25 * t)])
        flora.grid(rows, "Head", tint=np.array(shade))

    def poppy(a, size, up=0, tone=1.0, face=.40):
        c, n = at(a, up, .016)
        x, y, z = frame(n, face)
        for layer in range(2):
            for k in range(3):
                b = tau * (k + .5 * layer) / 3 + a * 3
                rows, shade = [], []
                for i in range(6):
                    t = i / 5
                    row, tint = [], []
                    for j in range(9):
                        q = (j / 8 - .5) * 2
                        ang = b + q * 1.02 * (1 - .10 * t)
                        ruffle = .055 * t ** 3 * math.sin(q * 9 + k * 2 + layer)
                        r = size * t * (1.02 - .10 * abs(q) ** 3) * (1 - .10 * layer)
                        h = size * ((.16 + .20 * layer) * t + .46 * t ** 2.4 * (.55 + .45 * layer) + ruffle)
                        row.append(c + (x * math.cos(ang) + y * math.sin(ang)) * r + z * h)
                        dark = ramp(t, .34, .10)
                        tint.append(lerp(np.array((.80, .055, .070)) * tone * (.62 + .52 * t) * (1 - .12 * abs(math.sin(q * 11))), (.05, .01, .03), dark))
                    rows.append(row)
                    shade.append(tint)
                flora.grid(rows, "Head", tint=np.array(shade))
        flora.ball(c + z * size * .20, size * .19, "Head", 10, 6, (.13, .17, .08))
        for k in range(10):
            b = tau * k / 10
            q = c + z * size * .14
            tip = q + (x * math.cos(b) + y * math.sin(b)) * size * .33 + z * size * .20
            flora.tube([q, tip], [.0011, .0011], "Head", 3, (.08, .03, .06))
            flora.ball(tip, size * .035, "Head", 4, 2, (.86, .62, .20) if k % 2 else (.10, .04, .08))

    def daisy(a, size, up):
        c, n = at(a, up, .020)
        x, y, z = frame(n, .35)
        for k in range(12):
            b = tau * k / 12
            d, e = x * math.cos(b) + y * math.sin(b), -x * math.sin(b) + y * math.cos(b)
            rows = [[c + d * size * t + e * size * w * s + z * size * (.18 * math.sin(t * 2.4) + .05 * abs(s)) for s in (-1, 0, 1)]
                    for t, w in ((.15, .07), (.5, .15), (.85, .15), (1.02, .05))]
            flora.grid(rows, "Head", tint=np.array([[(g, g * .97, g * .90)] * 3 for g in (.72, .92, 1, .97)]))
        flora.ball(c + z * size * .12, (size * .27,) * 3, "Head", 10, 5, (.93, .62, .10))

    for i in range(30):
        a = tau * i / 30 + rng.normal() * .05
        leaf(a, rng.uniform(0, tau), rng.uniform(.050, .080), lerp((.13, .24, .09), (.25, .34, .13), rng.random()), rng.uniform(-.008, .014))
    for a, size, up, face in ((.42, .066, .012, .35), (-.46, .060, .010, .35), (1.02, .054, .006, .30), (-1.08, .056, .008, .30), (1.75, .052, .002, .30),
                              (-1.80, .054, .002, .30), (2.55, .050, 0, .30), (-2.6, .050, 0, .30)):
        poppy(a, size * 1.02, up, rng.uniform(.88, 1.08), face)
    for a, up in ((0, .022), (.76, .036), (-.80, .034), (1.40, .022), (-1.46, .022), (2.15, .014), (-2.2, .014), (pi, .01)):
        daisy(a, .033, up)
    for a in (-.20, .19, .62, -.66, 1.25, -1.30, 1.98, -2.02):
        c, n = at(a, -.010, .018)
        for k in range(7):
            q = c + rng.normal(size=3) * (.013, .008, .011) + np.array(n) * .006
            flora.ball(q, .0088, "Head", 6, 4, np.array((.78, .05, .06)) * rng.uniform(.8, 1.2))
    for a, s in ((.98, 1), (-1.0, -1), (1.32, 1), (-1.34, -1)):
        base, n = at(a, .018, .004)
        tip = base + np.array(n) * .055 + np.array((s * .040, .075, .072))
        path = [base, lerp(base, tip, .5) + np.array(n) * .012, tip]
        flora.tube(path, .0018, "Head", 4, (.70, .52, .20))
        for k in range(12):
            t = .46 + .56 * k / 12
            q = lerp(base, tip, t) + np.array(n) * .012 * math.sin(pi * t)
            side = (-1) ** k
            flora.ball(q + (side * .0050, 0, 0), (.0046, .0046, .0088), "Head", 5, 3, (.90, .66, .27))
    # Silk ribbons stream from the back of the ring.
    colours = ((.72, .05, .08), (.93, .90, .84), (.86, .60, .22), (.42, .03, .08), (.72, .05, .08), (.93, .90, .84))
    for i, colour in enumerate(colours):
        a = pi + (i - 2.5) * .23
        root, n = at(a, -.010, .012)
        t = np.linspace(0, 1, 20)
        end = 1.12 + .09 * math.sin(i * 2.7)
        x = root[0] * (1 + .85 * t) + .014 * np.sin(t * 8 + i * 1.7) * t
        y = root[1] + .060 * np.minimum(1, t * 3) + .055 * t + .012 * np.cos(t * 9 + i * 2.3) * t
        centre = np.stack([x, y, root[2] + (end - root[2]) * t], -1)
        twist = .45 * np.sin(t * 5 + i)
        across = np.stack([np.cos(twist), np.sin(twist), 0 * t], -1) * .0145
        strip = np.stack([centre - across, centre, centre + across], 1)
        strip[-1, 1, 2] += .022
        shade = np.array([[np.array(colour) * (g * (1 + .18 * math.sin(k * 1.1 + i)))] * 1 for k in range(20) for g in (.82, 1.05, .9)]).reshape(20, 3, 3)
        flora.grid(strip, np.repeat(hair_weights(centre), 3, 0), tint=shade)


def jewellery(cloth, tree):
    red, gold = cloth["bead"], cloth["gold"]
    for row, (count, rx, drop, r) in enumerate(((30, .064, .052, .0070), (36, .083, .098, .0080), (42, .104, .148, .0088))):
        for i in range(count):
            a = -pi * .93 + tau * .93 * i / (count - 1)
            f = max(0, math.cos(a)) ** 1.5
            guess = np.array([(rx * math.sin(a), .020 - rx * 1.05 * math.cos(a), 1.870 - .012 * row - drop * f)])
            q = drape(tree, guess, r * 1.15)[0]
            big = 1 + .22 * f
            if i % 7 == 3:
                gold.ball(q, r * 1.12 * big, torso_weights(np.repeat(q[None], 7 * 5, 0)), 7, 4, (.95, .70, .32))
            else:
                red.ball(q, np.array((1, 1, .92)) * r * big, torso_weights(np.repeat(q[None], 8 * 5, 0)), 8, 4, np.array((.75, .055, .05)) * (.85 + .25 * ((i * 7) % 5) / 4))
    q = drape(tree, np.array([(0, -.20, 1.690)]), .024)[0]
    q[0] = 0  # The pendant hangs on the centre line, clear of the bust.
    q[1] -= .012
    gold.tube([q + (0, .004, 0), q - (0, .004, 0)], [.023, .023], "Chest", 24, (.95, .70, .32))
    gold.tube([q + (.0195 * math.sin(a), -.005, .0195 * math.cos(a)) for a in np.linspace(0, tau, 25)], .0022, "Chest", 5, (1, .80, .42))
    red.ball(q - (0, .005, 0), (.0095, .006, .0095), "Chest", 12, 6, (.80, .03, .06))
    for name, s in (("Left", 1), ("Right", -1)):
        e = HEAD + HEAD_SCALE * np.array((s * .121, .002, -.050))
        gold.tube([e + (0, .010 * math.sin(a), .010 * math.cos(a) - .006) for a in np.linspace(0, tau, 15)], .0020, "Head", 5, (.95, .70, .32))
        red.ball(e + (0, 0, -.030), (.0075, .0075, .0125), "Head", 10, 7, (.80, .03, .06))
        gold.ball(e + (0, 0, -.045), .0040, "Head", 7, 4, (.95, .70, .32))
        root, knuckle = next((a, b) for n, a, b, _ in finger_joints(s) if n == "Ring")
        ring, d = lerp(root, knuckle, .52), knuckle - root
        x = np.cross(d, (0, 0, 1.0)); x /= np.linalg.norm(x)
        y = np.cross(d, x); y /= np.linalg.norm(y)
        gold.tube([ring + (x * math.cos(a) + y * math.sin(a)) * .0098 for a in np.linspace(0, tau, 15)], .0019, f"{name}Ring1", 5, (.95, .70, .32))
        c, d = WRIST * (s, 1, 1), (WRIST - ELBOW) * (s, 1, 1)
        x = np.cross(d, (0, 0, 1.0)); x /= np.linalg.norm(x)
        y = np.cross(d, x); y /= np.linalg.norm(y)
        for k in (0, .012):
            q = c - d / np.linalg.norm(d) * k
            gold.tube([q + (x * math.cos(a) * .0235 + y * math.sin(a) * .0235) for a in np.linspace(0, tau, 21)], .0030, f"{name}ForeArm", 6, (.95, .70, .32))


def skin(cloth):
    p, f = H.head()
    p, f = simplify(p, f, 12500)
    flat = np.stack([p[:, 0] / .30 + .5, (np.clip(p[:, 2], -.14, .15) + .01) / .30 + .5], -1)
    plain = (p[:, 1] > .035) | (p[:, 2] < -.138)
    flat[plain] = (.5, .03)
    world = HEAD + HEAD_SCALE * p
    neck = ramp(p[:, 2] - .5 * np.minimum(p[:, 1], .02), -.115, -.200)
    low = ramp(p[:, 2], -.235, -.285)
    # The lower lip and chin follow the jaw; the painted parting stretches into an open mouth.
    lip = .5 * np.exp(-(p[:, 0] / .030) ** 4) + .5
    jaw = ramp(p[:, 2], -.0748, -.0802) * lip * ramp(p[:, 1], -.010, -.075) * (1 - neck)
    cloth["skin"].add(world, f, blend(len(p), Head=(1 - neck) * (1 - jaw), Jaw=jaw, Neck=neck * (1 - low), Chest=neck * low), flat)
    tree = outside(*torso_field(arms=False).mesh())  # Clothing is fitted to the armless form.
    tp, tf = torso_field().mesh()
    sp, sf = simplify(tp, tf, 6500)
    keep = [q for q in sf if min(sp[i][2] for i in q) > 1.60 and max(abs(sp[i][0]) for i in q) < .26]
    used = sorted({i for q in keep for i in q})
    index = {v: i for i, v in enumerate(used)}
    sp = sp[used]
    cloth["skin"].add(sp, [[index[i] for i in q] for q in keep], torso_weights(sp), np.tile((.5, .03), (len(sp), 1)))
    hp, hf = simplify(*H.hand(), 2600)
    names = ("Index", "Middle", "Ring", "Little", "Thumb")
    rows = finger_joints(1)
    placed = place_hand(hp, 1)
    # Distance to each finger segment picks its joint; knuckles blend into the palm.
    w = np.zeros((len(hp), len(BONES)))
    dist = []
    for _, a, b, c in rows:
        for q0, q1 in ((a, b), (b, c)):
            ab = q1 - q0
            u = np.clip((placed - q0) @ ab / ab.dot(ab), 0, 1)
            dist.append(np.linalg.norm(placed - (q0 + u[:, None] * ab), axis=1))
    best = np.argmin(dist, 0) // 2
    for i, (name, a, b, c) in enumerate(rows):
        on = best == i
        d0, d1 = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        w1 = ramp((placed - a) @ d0, -.012, .012)
        w2 = ramp((placed - b) @ d1, -.009, .009) * w1
        w[on, BONES.index(f"Left{name}1")] = (w1 * (1 - w2))[on]
        w[on, BONES.index(f"Left{name}2")] = w2[on]
        w[on, BONES.index("LeftHand")] = (1 - w1)[on]
    fore = ramp(hp[:, 2], .000, .030)
    w *= (1 - fore)[:, None]
    w[:, BONES.index("LeftForeArm")] += fore
    tips = np.min([np.linalg.norm(placed - r[3], axis=1) for r in rows], 0)
    tint = lerp(np.ones(3), (1.0, .80, .78), ramp(tips, .045, .0)[:, None])
    nail = ramp(tips, .014, .010) * (hp[:, 0] > .0)
    cloth["skin"].add(placed, hf, w, np.tile((.5, .03), (len(hp), 1)), tint)
    mirror = w.copy()
    for i, name in enumerate(BONES):
        if name.startswith("Left"):
            mirror[:, BONES.index("Right" + name[4:])] = w[:, i]
            mirror[:, i] = 0
    cloth["skin"].add(placed * (-1, 1, 1), [q[::-1] for q in hf], mirror, np.tile((.5, .03), (len(hp), 1)), tint)
    # Forearms run up inside the sleeves.
    for name, s in (("Left", 1), ("Right", -1)):
        P = np.array([lerp(SHOULDER, ELBOW, .55), lerp(SHOULDER, ELBOW, .85), ELBOW, lerp(ELBOW, WRIST, .35), lerp(ELBOW, WRIST, .8), WRIST]) * (s, 1, 1)
        k = np.array((0, .1, .5, 1, 1, 1))
        cloth["skin"].tube(P, [.040, .037, .035, .036, .026, .021], blend(6, **{f"{name}Arm": 1 - k, f"{name}ForeArm": k}), 14)
        cloth["skin"].uv[-1][:] = (.5, .03)
        # Stockings and heeled boots under the petticoats.
        leg = np.array([(s * .085, .01, 1.16), (s * .085, .0, .90), (s * .085, -.005, .64), (s * .085, .015, .42), (s * .085, .025, .07)])
        k = np.array((0, 0, .5, 1, 1))
        cloth["red"].tube(leg, [.080, .068, .052, .050, .034], blend(5, **{f"{name}UpLeg": 1 - k, f"{name}Leg": k}), 12, (.5, .4, .4))
        cloth["red"].tube([(s * .085, .050, .075), (s * .086, .0, .062), (s * .088, -.07, .040), (s * .089, -.135, .034)], [.032, .036, .034, .018], f"{name}Foot", 12, (.8, .7, .7), .8)
    # Eyes, irises, moving lids and lashes.
    for name, s in (("Left", 1), ("Right", -1)):
        c = HEAD + HEAD_SCALE * H.EYE * (s, 1, 1)
        rows = [[c + HEAD_SCALE * H.EYE_R * np.array((math.sin(l) * math.cos(tau * j / 24), -math.cos(l), math.sin(l) * math.sin(tau * j / 24))) for j in range(24)]
                for l in np.linspace(.02, 1.45, 11)]
        g = np.linspace(1, .72, 11)
        cloth["eyewhite"].grid(rows, "Head", tint=np.array([[(k, k * .97, k * .97)] * 24 for k in g]), closed=True, flip=True)
        ip, jf, iuv = H.iris_cap(s)
        cloth["iris"].add(HEAD + HEAD_SCALE * ip, jf, f"{name}Eye", iuv)
        lp, lf = H.lashes(s)
        cloth["lash"].add(HEAD + HEAD_SCALE * lp, lf, "Head", tint=(.035, .014, .022))
        R = HEAD_SCALE * (H.EYE_R + .0022)
        rows, uv = [], []
        for e in np.linspace(.50, 1.62, 10):  # Resting high under the brow.
            rows.append([c + R * np.array((s * math.sin(b), -math.cos(b) * math.cos(e), math.cos(b) * math.sin(e))) for b in np.linspace(-1.12, 1.12, 17)])
        shade = np.array([[lerp((.10, .03, .05), (.86, .62, .62), ramp(i, .4, 2.0)) for _ in range(17)] for i in range(10)])
        cloth["skin"].grid(rows, f"{name}Lid", np.full((10, 17, 2), (.5, .03)), shade, flip=s > 0)
    return tree


def build():
    build_joints()
    BONES[:] = JOINTS
    cloth = {k: Mesh() for k in ("skin", "eyewhite", "iris", "lash", "hair", "skirt", "sleeve", "velvet", "red", "gold", "bead", "flora")}
    tree = skin(cloth)
    gown(cloth)
    bodice(cloth, tree)
    sleeves(cloth)
    hair(cloth)
    wreath(cloth)
    jewellery(cloth, tree)
    return cloth
