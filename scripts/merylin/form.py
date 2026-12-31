"""Merylin's skeleton, body, legs and head. World space matches the board: z up, face toward -Y.

The mesh container, weight helpers and limb conventions come from scripts/kazka/figure.py;
this module re-measures them for Merylin's own proportions.
"""
import numpy as np
from mathutils import Vector

import figure as F
import head as H
import sculpt as S
from kit import BRASS, Caster, Patch, between, frame, lerp, limb, pi, ramp, solid_star, tau, unit, vec
from sdf import Field

import math

F.HEAD, F.HEAD_SCALE = vec(0, -.006, 2.094), .96
F.SHOULDER, F.ELBOW, F.WRIST = vec(.166, .012, 1.768), vec(.400, .020, 1.592), vec(.612, -.006, 1.434)
HEAD, HS = F.HEAD, F.HEAD_SCALE
SHOULDER, ELBOW, WRIST = F.SHOULDER, F.ELBOW, F.WRIST
CY = .012
HAT = vec(0, .018, 2.180)
HAT_PITCH = -.17
# Centreline and radius of the crooked cone, before the tilt.
CONE = np.array([(0, 0, 0), (0, .004, .070), (.002, .014, .145), (.010, .034, .222), (.034, .060, .290), (.082, .082, .338), (.142, .092, .352), (.200, .090, .322), (.234, .082, .262), (.246, .076, .196)])
CONE_R = [.1420, .1290, .1100, .0890, .0690, .0520, .0385, .0265, .0155, .0052]


def tilt(p):
    c, s = math.cos(HAT_PITCH), math.sin(HAT_PITCH)
    return HAT + np.asarray(p, float) @ np.array([[1, 0, 0], [0, c, -s], [0, s, c]]).T


def skirt_profile(z):
    """Slim over the hips, then a full sweep with a short train."""
    t = np.clip((1.36 - np.asarray(z, float)) / 1.32, 0, 1)
    hip = np.sin(np.clip(t / .17, 0, 1) * pi / 2)
    flare = np.clip((t - .10) / .90, 0, 1) ** 1.45
    return .092 + .078 * hip + .345 * flare, .078 + .068 * hip + .300 * flare, CY + .115 * t ** 2.0


F.skirt_profile = skirt_profile


def grip_point(p):
    return F.place_hand(np.atleast_2d(np.asarray(p, float)), -1)[0]


def build_joints():
    F.JOINTS.clear()
    J = F.joint
    J("Hips", (0, .01, 1.19), (0, .01, 1.36))
    J("Spine", (0, .01, 1.36), (0, .012, 1.54), "Hips")
    J("Chest", (0, .012, 1.54), (0, .02, 1.79), "Spine")
    J("Neck", (0, .02, 1.79), (0, .022, 1.985), "Chest")
    J("Head", (0, .022, 1.985), (0, .022, 2.33), "Neck")
    J("Jaw", HEAD + HS * vec(0, .005, -.045), HEAD + HS * vec(0, -.095, -.125), "Head")
    a, b, c = (tilt(CONE[i]) for i in (4, 6, 9))
    J("HatTip1", a, b, "Head")
    J("HatTip2", b, c, "HatTip1")
    for side, s in (("Left", 1), ("Right", -1)):
        m = vec(s, 1, 1)
        eye = HEAD + H.EYE * m * HS
        J(f"{side}Lid", eye, eye + (0, -.04, 0), "Head")
        J(f"{side}Eye", eye, eye + (0, -.03, 0), "Head")
        J(f"{side}Arm", SHOULDER * m, ELBOW * m, "Chest")
        J(f"{side}ForeArm", ELBOW * m, WRIST * m, f"{side}Arm")
        J(f"{side}Hand", WRIST * m, (WRIST + (WRIST - ELBOW) * .4) * m, f"{side}ForeArm")
        for name, root, mid, tip in F.finger_joints(s):
            J(f"{side}{name}1", root, mid, f"{side}Hand")
            J(f"{side}{name}2", mid, tip, f"{side}{name}1")
        J(f"{side}UpLeg", (s * .085, .01, 1.14), (s * .085, -.005, .64), "Hips")
        J(f"{side}Leg", (s * .085, -.005, .64), (s * .085, .02, .115), f"{side}UpLeg")
        J(f"{side}Foot", (s * .085, .02, .115), (s * .09, -.12, .03), f"{side}Leg")
        # The locks that fall over her collarbones; the simulator treats them like Kazka's braids.
        J(f"{side}Braid1", (s * .118, -.070, 1.950), (s * .125, -.150, 1.740), "Head")
        J(f"{side}Braid2", (s * .125, -.150, 1.740), (s * .115, -.165, 1.480), f"{side}Braid1")
    m = vec(-1, 1, 1)
    mid = lerp(ELBOW, WRIST, .36) * m
    J("RightSleeve1", mid, mid + (0, .02, -.18), "RightForeArm")
    J("RightSleeve2", mid + (0, .02, -.18), mid + (0, .04, -.36), "RightSleeve1")
    # The sword frame: +Y runs up the blade, out past the thumb.
    a, b = grip_point((-.037, -.002, -.077)), grip_point((-.037, -.102, -.077))
    J("Grip", a, b, "RightHand")
    J("Hair1", (0, .150, 2.00), (0, .165, 1.78), "Head")
    J("Hair2", (0, .165, 1.78), (0, .180, 1.52), "Hair1")
    J("Hair3", (0, .180, 1.52), (0, .190, 1.24), "Hair2")
    for i in range(F.SKIRT_ANGLES):
        a = tau * i / F.SKIRT_ANGLES
        top, mid, low = (F.skirt_axis(z, a) for z in (1.16, .64, .06))
        J(f"Skirt{i}A", top, mid, "Hips")
        J(f"Skirt{i}B", mid, low, f"Skirt{i}A")


def torso_field(arms=True, puff=0.0, k=.02):
    f = Field((-.34, -.22, 1.04), (.34, .22, 1.94), .006)
    f.add(f.ellipsoid((0, .014, 1.185), (.152, .116, .150)))
    f.add(f.ellipsoid((0, .012, 1.375), (.076, .062, .150)), .055)
    f.add(f.ellipsoid((0, .012, 1.600), (.120, .086, .160)), .055)
    for s in (-1, 1):
        f.add(f.ellipsoid((s * .056, -.060, 1.628), (.055, .055, .055)), .035)
        f.add(f.cone((s * .03, .020, 1.770), (s * .156, .012, 1.763), .048, .049), .04)
        if arms:
            f.add(f.cone((s * .156, .012, 1.763), tuple(ELBOW * (s, 1, 1)), .049 + puff, .034 + puff), k)
        f.add(f.cone((s * .010, .030, 1.88), (s * .108, .022, 1.792), .026, .025), .05)
        f.add(f.cone((s * .016, -.050, 1.766), (s * .130, -.022, 1.796), .0075, .0085), .020)
    f.add(f.cone((0, .020, 1.74), (0, .024, 1.92), .046, .040), .035)
    if puff:
        f.d -= puff * .5
    return f


def hand_weights(points, side):
    """Distance to each finger segment picks its joint; knuckles blend into the palm. Left-hand clay."""
    placed = F.place_hand(points, 1)
    rows = F.finger_joints(1)
    w, dist = np.zeros((len(points), len(F.BONES))), []
    for _, a, b, c in rows:
        for q0, q1 in ((a, b), (b, c)):
            ab = q1 - q0
            u = np.clip((placed - q0) @ ab / ab.dot(ab), 0, 1)
            dist.append(np.linalg.norm(placed - (q0 + u[:, None] * ab), axis=1))
    best = np.argmin(dist, 0) // 2
    B = F.BONES.index
    for i, (name, a, b, c) in enumerate(rows):
        on = best == i
        w1 = ramp((placed - a) @ unit(b - a), -.012, .012)
        w2 = ramp((placed - b) @ unit(c - b), -.009, .009) * w1
        w[on, B(f"{side}{name}1")] = (w1 * (1 - w2))[on]
        w[on, B(f"{side}{name}2")] = w2[on]
        w[on, B(f"{side}Hand")] = (1 - w1)[on]
    fore = ramp(points[:, 2], .000, .030)
    w *= (1 - fore)[:, None]
    w[:, B(f"{side}ForeArm")] += fore
    tips = np.min([np.linalg.norm(placed - r[3], axis=1) for r in rows], 0)
    return placed, w, tips


def head(cloth):
    p, f = F.simplify(*S.head(), 13500)
    uv = np.stack([p[:, 0] / .30 + .5, (np.clip(p[:, 2], -.145, .15) + .01) / .30 + .5], -1)
    uv[(p[:, 1] > .035) | (p[:, 2] < -.143)] = (.5, .03)
    neck = ramp(p[:, 2] - .5 * np.minimum(p[:, 1], .02), -.120, -.205)
    low = ramp(p[:, 2], -.245, -.300)
    lip = .5 * np.exp(-(p[:, 0] / .030) ** 4) + .5
    jaw = ramp(p[:, 2], -.0796, -.0850) * lip * ramp(p[:, 1], -.010, -.075) * (1 - neck)
    cloth["skin"].add(HEAD + HS * p, f, F.blend(len(p), Head=(1 - neck) * (1 - jaw), Jaw=jaw, Neck=neck * (1 - low), Chest=neck * low), uv)
    for name, s in (("Left", 1), ("Right", -1)):
        c = HEAD + HS * H.EYE * (s, 1, 1)
        rows = [[c + HS * H.EYE_R * vec(math.sin(l) * math.cos(tau * j / 24), -math.cos(l), math.sin(l) * math.sin(tau * j / 24)) for j in range(24)] for l in np.linspace(.02, 1.45, 11)]
        # The upper lid shades the eyeball.
        shade = np.array([[(1 - .30 * ramp((q[2] - c[2]) / (HS * H.EYE_R), .05, .45).item()) * g for q in row] for row, g in zip(rows, np.linspace(1, .74, 11))])
        cloth["eyewhite"].grid(rows, "Head", tint=shade[..., None] * vec(1, .965, .955), closed=True, flip=True)
        ip, jf, iuv = H.iris_cap(s, radius=.0126)
        cloth["iris"].add(HEAD + HS * ip, jf, f"{name}Eye", iuv)
        lp, lf = H.lashes(s)
        # Each lash rides the lid just far enough to meet the lower lid when the eye shuts.
        root = np.repeat(lp[::5], 5, 0) - H.EYE * (s, 1, 1)
        upper, lower = H.lid_curves(root[:, 0] * s)
        ride = np.clip((upper - lower) / np.abs(root[:, 1]) / .80, 0, 1)
        rest, q = .082 * ride, lp - H.EYE * (s, 1, 1)  # STANCE holds the lids a tenth closed.
        lp = H.EYE * (s, 1, 1) + np.stack([q[:, 0], q[:, 1] * np.cos(rest) + q[:, 2] * np.sin(rest), q[:, 2] * np.cos(rest) - q[:, 1] * np.sin(rest)], -1)
        cloth["lash"].add(HEAD + HS * lp, lf, F.blend(len(lp), **{f"{name}Lid": ride, "Head": 1 - ride}), tint=(.040, .014, .022))
        R = HS * (H.EYE_R + .0022)
        rows = [[c + R * vec(s * math.sin(b), -math.cos(b) * math.cos(e), math.cos(b) * math.sin(e)) for b in np.linspace(-1.12, 1.12, 17)] for e in (.46, .55, .60, .66, .78, .94, 1.10, 1.28, 1.45, 1.62)]
        tint = np.array([[lerp((.34, .17, .15), (.97, .90, .92), ramp(i, 1.0, 3.0)) for _ in range(17)] for i in range(10)])
        cloth["skin"].grid(rows, f"{name}Lid", np.full((10, 17, 2), (.5, .03)), tint, flip=s < 0)


# Width and lowest z of the painted neckline, which fills the second half of the skin texture.
CHEST = (.52, 1.50)


def body(cloth):
    p, f = F.simplify(*torso_field().mesh(), 6500)
    keep = [q for q in f if min(p[i][2] for i in q) > 1.60 and max(abs(p[i][0]) for i in q) < .26]
    used = sorted({i for q in keep for i in q})
    index = {v: i for i, v in enumerate(used)}
    p = p[used]
    cloth["skin"].add(p, [[index[i] for i in q] for q in keep], F.torso_weights(p),
                      np.stack([1.5 + p[:, 0] / CHEST[0], (p[:, 2] - CHEST[1]) / CHEST[0]], -1))
    # Bare sword hand and forearm.
    hp, hf = F.simplify(*H.hand(), 2600)
    placed, w, tips = hand_weights(hp, "Right")
    tint = lerp(np.ones(3), (1.0, .80, .77), ramp(tips, .045, .0)[:, None])
    cloth["skin"].add(placed * (-1, 1, 1), [q[::-1] for q in hf], w, np.tile((.5, .03), (len(hp), 1)), tint)
    P = np.array([lerp(SHOULDER, ELBOW, .55), lerp(SHOULDER, ELBOW, .85), ELBOW, lerp(ELBOW, WRIST, .35), lerp(ELBOW, WRIST, .8), WRIST]) * (-1, 1, 1)
    k = vec(0, .1, .5, 1, 1, 1)
    cloth["skin"].tube(P, [.038, .035, .034, .035, .0255, .0212], F.blend(6, RightArm=1 - k, RightForeArm=k), 16)
    cloth["skin"].uv[-1][:] = (.5, .03)


class Last:
    """A shoemaker's last: outline, sole line and instep measured along the foot from below the ankle.

    u runs from the heel to the toe, v from the inside of the foot to the outside.
    """
    HEEL, TOE = -.064, .196
    U = (-.064, -.040, -.010, .030, .070, .105, .135, .165, .185, .200)
    INSIDE = (.024, .0285, .0275, .0235, .0270, .0365, .0390, .0370, .0330, .0290)
    OUTSIDE = (.024, .0285, .0290, .0300, .0340, .0390, .0380, .0325, .0265, .0215)
    SOLE = (.0390, .0385, .0365, .0290, .0180, .0115, .0100, .0112, .0130, .0145)
    TOP = (.092, .112, .126, .124, .104, .080, .063, .051, .044, .039)

    def __init__(self, ankle, side, toe_out=.13):
        self.origin = np.array((ankle[0], ankle[1], 0))
        self.forward = vec(side * math.sin(toe_out), -math.cos(toe_out), 0)
        self.out = vec(side * math.cos(toe_out), math.sin(toe_out), 0)

    def curve(self, name, u):
        """Smooth reading of a measurement: the table is linear, so average over a short window."""
        u = np.asarray(u, float)
        return sum(np.interp(u + d, self.U, getattr(self, name)) for d in np.linspace(-.012, .012, 7)) / 7

    def round(self, u):
        """Rounds the plan at the heel and into an almond toe."""
        heel = np.clip((u - self.HEEL) / .030, 0, 1)
        toe = np.clip((self.TOE - u) / .040, 0, 1)
        return np.sqrt(np.maximum(1 - (1 - heel) ** 2, 0)) * np.maximum(1 - (1 - toe) ** 2.0, 0) ** .5

    def at(self, u, v, z):
        return self.origin + self.forward * u + self.out * v + (0, 0, z)

    def plan(self, f):
        x, y = f.x - self.origin[0], f.y - self.origin[1]
        return x * self.forward[0] + y * self.forward[1], x * self.out[0] + y * self.out[1]

    def upper(self, f):
        u, v = self.plan(f)
        plan = np.maximum(self.round(u), .02)
        w = np.where(v > 0, self.curve("OUTSIDE", u), self.curve("INSIDE", u)) * plan
        lo, hi = self.curve("SOLE", u), self.curve("TOP", u)
        height = (hi - lo) * (.45 + .55 * plan)
        z = f.z - lo - .30 * height
        # Upright near the sole, drawn in to a rounded ridge over the instep.
        k = (np.abs(v / w) ** 2.3 + np.abs(z / np.where(z > 0, .70 * height, .42 * height)) ** 2.0) ** (1 / 2.15)
        d = (k - 1) * np.minimum(w, .55 * height)
        d = np.maximum(d, np.maximum(self.HEEL - u, u - self.TOE))
        return np.maximum(d, lo - f.z)

    def over(self, cast, u, k):
        """Point on the finished vamp, k across it from inside (-1) to outside (1)."""
        w = float(self.curve("OUTSIDE" if k > 0 else "INSIDE", u) * self.round(np.float64(u)))
        q = self.at(u, k * w, .165)
        if abs(k) > .7:
            d = -unit(self.out * np.sign(k) * (abs(k) - .55) * 2.2 + vec(0, 0, 1.0))
            q = self.at(u, k * w * .55, float(self.curve("SOLE", u)) + .008) - d * .12
        else:
            d = vec(0, 0, -1)
        hit = cast.tree.ray_cast(Vector(q), Vector(d), .4)[0]
        return (np.array(hit) if hit is not None else self.at(u, k * w, float(self.curve("SOLE", u)) + .01)) - d * .0008

    def loop(self, start, end, grow, n=28):
        """The sole's plan as a closed ring of (u, v), widened by grow."""
        u = start + (end - start) * (.5 - .5 * np.cos(np.linspace(0, pi, n)))
        r = self.round(u)
        ring = [(a, b) for a, b in zip(u, (self.curve("OUTSIDE", u) + grow) * r)]
        ring += [(a, -b) for a, b in zip(u[-2:0:-1], ((self.curve("INSIDE", u) + grow) * r)[-2:0:-1])]
        ring = np.array(ring)
        ring[:, 0] += grow * np.clip((ring[:, 0] - .5 * (start + end)) / (.5 * (end - start)), -1, 1)
        return ring

    def slab(self, part, joint, ring, levels, tint):
        """Stack a plan at several heights: (inset, height function), closed above and below."""
        middle = ring.mean(0)
        rows = [np.array([self.at(*(middle + (q - middle) * k), z(q[0])) for q in ring]) for k, z in levels]
        part.grid(rows, joint, np.stack([np.append(ring, ring[:1], 0) / .3 + (0, .1 * i) for i in range(len(rows))]),
                  np.array([[t] * len(ring) for t in tint]), closed=True, flip=self.out[0] > 0)

    def bottom(self, part, joint):
        """Welted leather sole and a low stacked heel."""
        line = lambda drop: lambda u: max(float(self.curve("SOLE", u)) - drop, .0006)
        welt, edge, under = (1.25, 1.0, .86), (.80, .62, .54), (.50, .40, .36)
        self.slab(part, joint, self.loop(self.HEEL, self.TOE, .0042),
                  [(.86, line(-.0022)), (.985, line(-.0022)), (1, line(-.0012)), (1, line(.0076)), (.985, line(.0088)), (.60, line(.0088)), (.02, line(.0088))],
                  [welt, welt, edge, edge, under, under, under])
        heel = self.loop(self.HEEL, .006, .0030, 18)
        flat = lambda z: lambda u: z
        self.slab(part, joint, heel, [(.99, line(.0070)), (.955, flat(.0200)), (.930, flat(.0075)), (.945, flat(.0066)), (.940, flat(.0008)), (.92, flat(0)), (.02, flat(0))],
                  [edge, edge, edge, under, under, under, under])


def legs(cloth):
    """Fitted trousers, laced walking boots, and starred knee plates."""
    for name, s in (("Left", 1), ("Right", -1)):
        hip, knee, ankle = (vec(*F.JOINTS[f"{name}{k}"][0]) for k in ("UpLeg", "Leg", "Foot"))
        toe = vec(*F.JOINTS[f"{name}Foot"][1])
        W = lambda p, n=name: F.blend(len(p), **{f"{n}UpLeg": ramp(p[:, 2], .575, .705), f"{n}Leg": 1 - ramp(p[:, 2], .575, .705)})
        P = np.array([hip + (0, 0, .05), lerp(hip, knee, .22), lerp(hip, knee, .55), lerp(hip, knee, .84), knee + (0, -.004, 0), lerp(knee, ankle, .10), lerp(knee, ankle, .26)])
        cloth["leather"].tube(P, [.084, .080, .065, .053, .050, .048, .047], W(P), 20, (.40, .34, .58), uv_scale=3)
        f = Field((s * .085 - .10, -.24, -.004), (s * .085 + .10, .16, .60), .0040)
        f.add(f.path([lerp(knee, ankle, .10), lerp(knee, ankle, .30), lerp(knee, ankle, .70), ankle + (0, .006, .030), ankle + (0, .010, -.020)], [.056, .058, .044, .0365, .0350], .02))
        f.add(f.ellipsoid(lerp(knee, ankle, .30) + (0, .018, 0), (.048, .054, .10)), .03)
        last = Last(ankle, s)
        f.add(last.upper(f), .030)
        # Leather folds where the ankle and the ball of the foot bend.
        u, v = last.plan(f)
        fold = lambda q, at, width: np.exp(-((q + 6 * v ** 2 - at) / width) ** 2)
        f.d += .0026 * ramp(u, .004, .030) * sum(fold(f.z - u, at, .0055) for at in (.112, .090, .066))
        f.d += .0014 * ramp(f.z, .030, .050) * sum(fold(u, at, .0040) for at in (.112, .126))
        top = lerp(knee, ankle, .16)[2]
        f.cut(top + .026 * np.cos(np.arctan2(f.x - knee[0], -f.y)) - f.z, .004)
        p, q = F.simplify(*f.mesh(), 5000)
        a = np.arctan2(p[:, 0] - ankle[0], -(p[:, 1] - ankle[1]))
        on = ramp(p[:, 2] - (p[:, 1] - ankle[1]) * .2, .075, .140)
        cloth["leather"].add(p, q, F.blend(len(p), **{f"{name}Leg": on, f"{name}Foot": 1 - on}), np.stack([a * .5, p[:, 2] / .30], -1))
        last.bottom(cloth["leather"], f"{name}Foot")
        cast = Caster(p, q)
        on_front = lambda x, z: next((np.array(h) for h in [cast.tree.ray_cast(Vector((x, -.35, z)), Vector((0, 1, 0)), .6)[0]] if h is not None), vec(x, -.05, z))
        # Toe cap seam, laid over the vamp.
        seam = [last.over(cast, .150 - .012 * k * k, k * .96) for k in np.linspace(-1, 1, 13)]
        cloth["leather"].tube(seam, .0022, f"{name}Foot", 5, (.50, .42, .40))
        rows = []
        for i, z in enumerate(np.linspace(.155, top - .035, 9)):
            c = lerp(ankle, knee, np.clip((z - ankle[2]) / (knee[2] - ankle[2]), 0, 1))
            rows.append([on_front(c[0] + d * (.014 + .004 * i / 8), z) + (0, -.002, 0) for d in (-1, 1)])
        for (l0, r0), (l1, r1) in zip(rows, rows[1:]):
            for u, v in ((l0, r1), (r0, l1)):
                cloth["brass"].tube([u, lerp(u, v, .5) + (0, -.005, 0), v], .0027, f"{name}Leg", 5, (.90, .64, .28))
        # The lacing carries on over the instep to the vamp.
        rows = [[last.over(cast, u, k * w) for k in (-1, 1)] for u, w in ((.052, .40), (.072, .40), (.092, .38), (.110, .34))]
        for (l0, r0), (l1, r1) in zip(rows, rows[1:]):
            for u, v in ((l0, r1), (r0, l1)):
                cloth["brass"].tube([u, lerp(u, v, .5) + (0, -.002, .003), v], .0025, f"{name}Foot", 5, (.90, .64, .28))
        # Cuff: gilt cord along the scalloped top.
        ring = []
        for b in np.linspace(0, tau, 41)[:-1]:
            z = top + .026 * math.cos(b) - .006
            c, d = lerp(ankle, knee, (z - ankle[2]) / (knee[2] - ankle[2])), vec(math.sin(b), -math.cos(b), 0)
            hit = cast.tree.ray_cast(Vector(c * (1, 1, 0) + (0, 0, z - .012) + d * .2), Vector(-d), .2)[0]
            ring.append((np.array(hit) if hit is not None else c + d * .052) + d * .002 + (0, 0, .010))
        ring.append(ring[0])
        cloth["brass"].tube(ring, .0050, f"{name}Leg", 6, BRASS)
        # Knee plate.
        fr = frame((0, -1, .08))
        a = np.linspace(0, tau, 33)
        c = knee + (0, -.004, .004)
        rows = [c + np.stack([.050 * math.sin(th) * np.cos(a), .068 * math.sin(th) * np.sin(a) * (1 + .25 * (np.sin(a) > 0) * np.sin(a) ** 6), .062 * math.cos(th) + 0 * a], -1) @ fr for th in np.linspace(.03, 1.38, 9)]
        cop = Patch(np.array(rows), c)
        Wk = lambda p, n=name: F.blend(len(p), **{f"{n}UpLeg": np.full(len(p), .5), f"{n}Leg": np.full(len(p), .5)})
        cop.grid(cloth["steel"], Wk, tile=.22)
        cop.cord(cloth["brass"], np.linspace(0, 1, 33), 1, .0040, Wk)
        solid_star(cloth["brass"], c + fr[2] * .063, fr, .030, Wk, h=.008)
