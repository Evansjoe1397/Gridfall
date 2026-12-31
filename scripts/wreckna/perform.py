"""Wreckna's performance: levitation, one gesture per card, simulated grave clothes.

Gestures are sparse hand targets, resolved by Kazka's two-bone solver. He has no
legs; the hips drift freely and torn cloth follows on damped pendulums.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

import animate as A
import figure as K
import lich as L
from animate import frame, layers, quat, swing

FPS, tau = A.FPS, 2 * math.pi
A.HANDS.update({
    "claw": (10, 34, 38, 42, 46), "spread": (-22, 6, 4, 8, 12), "talon": (26, 46, 54, 58, 60), "rest": (12, 22, 28, 34, 40),
    "point": (38, -4, 72, 80, 84), "fist": (44, 80, 84, 86, 86), "cup": (18, 26, 30, 32, 34), "open": (-10, 2, 4, 6, 8),
})
STANCE = dict(
    hips=(0, 0, 0), turn=(0, 0, 0), spine=(7, 0, 0), chest=(9, 0, 0), neck=(-5, 0, 0), head=(-6, 0, 0), jaw=0,
    lh=(.385, -.330, 1.560), lf=(.10, -.92, -.30), lp=(-.10, -.25, -1), le=(1, .5, -.5), lg="claw",
    rh=(-.395, -.360, 1.520), rf=(-.10, -.80, .55), rp=(.55, -.45, .70), re=(-1, .55, -.55), rg="claw",
    bp=(.430, -.560, 1.330), bt=(30, 0, 196), bo=0, pg=0,
)
A.STANCE.clear()
A.STANCE.update(STANCE)
ONLY = None  # Clip names to bake while drafting.


class Lich:
    """Skeleton state for one clip."""

    def __init__(self):
        J = L.JOINTS
        self.head = {n: Vector(a) for n, (a, b, p) in J.items()}
        self.axis = {n: Vector(b) - Vector(a) for n, (a, b, p) in J.items()}
        self.parent = {n: p for n, (a, b, p) in J.items()}
        self.soft = {}
        for n in J:
            # stiffness, damping, follow (how strongly the parent sets the resting direction)
            if n.startswith("Robe"):
                self.soft[n] = (40, 7.0, .34) if n.endswith("A") else (24, 4.6, .50)
            elif n.startswith("Cape"):
                self.soft[n] = {"A": (46, 8.0, .42), "B": (28, 5.4, .50), "C": (20, 4.2, .55)}[n[-1]]
            elif "Sleeve" in n:
                self.soft[n] = (48, 6.0, .10) if n.endswith("1") else (30, 4.6, .22)
            elif n == "Pendant":
                self.soft[n] = (70, 5.0, .25)
        self.tip, self.speed = {}, {}

    def pose(self, p, dt, wind):
        D, pos = {}, {}

        def place(n, local=None, world=None):
            q = self.parent[n]
            pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
            D[n] = world if world is not None else D[q] @ (local or Quaternion())

        pos["Hips"], D["Hips"] = self.head["Hips"] + Vector(p["hips"]), quat(p["turn"])
        for n in ("Spine", "Chest", "Neck", "Head"):
            place(n, quat(p[n.lower()]))
        place("Jaw", quat((max(0, p["jaw"]) * 26, 0, 0)))
        for s, side in (("l", "Left"), ("r", "Right")):
            sign = 1 if s == "l" else -1
            arm, fore, hand = f"{side}Arm", f"{side}ForeArm", f"{side}Hand"
            place(arm, Quaternion())
            S = pos[arm]
            root = Vector((0, .01, 1.45))
            carry = pos["Spine"] + D["Spine"] @ (root - self.head["Spine"]) - root
            goal = Vector(p[s + "h"]) + carry * .7
            l1, l2 = self.axis[arm].length, self.axis[fore].length
            v = goal - S
            reach = max(.12, min(v.length, (l1 + l2) * .995))
            v.normalize()
            cos = max(-1, min(1, (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)))
            pole = Vector(p[s + "e"])
            pole = (pole - v * pole.dot(v)).normalized()
            elbow = S + v * (l1 * cos) + pole * (l1 * math.sqrt(1 - cos * cos))
            D[arm] = swing(D["Chest"] @ self.axis[arm], elbow - S) @ D["Chest"]
            place(fore, world=Quaternion())
            D[fore] = swing(D[arm] @ self.axis[fore], S + v * reach - pos[fore]) @ D[arm]
            rest_d, rest_p = self.axis[fore].normalized(), Vector((0, 0, -1))
            aim = frame(p[s + "f"], p[s + "p"]) @ frame(rest_d, rest_p).inverted()
            local = D[fore].inverted() @ aim
            twist = 2 * math.atan2(Vector((local.x, local.y, local.z)).dot(rest_d), local.w)
            twist = (twist + math.pi) % tau - math.pi
            D[fore] = D[fore] @ Quaternion(rest_d, twist * .5)
            place(hand, world=aim)
            across = rest_d.cross(rest_p).normalized()
            for name, c in zip(("Thumb", "Index", "Middle", "Ring", "Little"), p[s + "g"]):
                ax = across if name != "Thumb" else (across * .4 + rest_p * -.2 * sign + rest_d * .7 * sign).normalized()
                place(f"{side}{name}1", Quaternion(ax, math.radians(c)))
                place(f"{side}{name}2", Quaternion(across, math.radians(c * 1.05 + 4)))
        # The book floats by itself and only half follows the body.
        pos["Book"], D["Book"] = Vector(p["bp"]) + Vector(p["hips"]) * .5, quat(p["bt"])
        shut = math.radians(86 * max(0, min(1, p["bo"])) + 7)
        place("BookLeft", Quaternion((0, 1, 0), shut))
        place("BookRight", Quaternion((0, 1, 0), -shut))
        leaf = max(0, min(1, p["pg"]))
        place("BookPage", Quaternion((0, 1, 0), -(shut + leaf * (math.pi - 2 * shut))))
        steps = 4
        for n, (k, damp, follow) in self.soft.items():
            q = self.parent[n]
            pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
            base = D[q] @ self.axis[n]
            length = base.length
            yaw = D["Hips" if n.startswith("Robe") else "Chest"].to_euler("XYZ").z
            upright = Matrix.Rotation(yaw, 3, "Z") @ self.axis[n]
            sway = {"A": .7, "B": 1.5, "C": 2.1}.get(n[-1], .8)
            goal = (upright.normalized() * (1 - follow) + base.normalized() * follow).normalized() + Vector(wind) * sway
            goal = goal.normalized() * length
            tip, speed = self.tip.get(n, pos[n] + goal), self.speed.get(n, Vector())
            h = dt / steps
            for _ in range(steps):
                speed = speed + ((pos[n] + goal - tip) * k - speed * damp) * h
                tip = tip + speed * h
                tip = pos[n] + (tip - pos[n]).normalized() * length
                tip = self.collide(n, tip, pos, D)
                tip = pos[n] + (tip - pos[n]).normalized() * length
            self.tip[n], self.speed[n] = tip, speed
            D[n] = swing(base, tip - pos[n]) @ D[q]
        return D, pos

    def collide(self, n, tip, pos, D):
        floor = .035
        if n.startswith(("Robe", "Cape")):
            d = tip - pos[n]
            floor = .045 + .06 * math.hypot(d.x, d.y) / max(d.length, 1e-6)
        if tip.z < floor:
            tip = Vector((tip.x, tip.y, floor))
        if n.startswith("Cape"):
            # The cloak hangs outside the robe.
            v = D["Hips"].inverted() @ (tip - pos["Hips"]) + self.head["Hips"]
            rx, ry, shift = (float(q) for q in L.robe_profile(min(1.38, max(.2, v.z))))
            e = math.hypot(v.x / (rx + .075), (v.y - shift) / (ry + .075))
            if e < 1:
                out = Vector((v.x, v.y - shift, 0))
                out.normalize()
                tip = tip + D["Hips"] @ (out * (1 - e) * (rx + .075))
        return tip


def bake(arm, name, keys, loop=False, wind=(0, 0, 0), overlay=None, step=1):
    """Simulate a clip and store it as an NLA track."""
    if ONLY and name not in ONLY:
        return
    puppet, track = Lich(), A.Track(keys, loop)
    length = keys[-1][0]
    count, dt = round(length * FPS), 1 / FPS
    blow = wind if callable(wind) else lambda t: wind

    def sample(t):
        p = track.at(t)
        if overlay:
            overlay(p, t)
        return p
    for i in range(count * (2 if length > 3 else 4) if loop else 60):
        puppet.pose(sample((i % count) / FPS) if loop else sample(0), dt, blow((i % count) / FPS if loop else 0))
    action = bpy.data.actions.new(name)
    arm.animation_data_create().action = action
    bones = arm.pose.bones
    rest = {b.name: b.bone.matrix_local.to_quaternion() for b in bones}
    values = {b.name: [] for b in bones}
    moves = {"Hips": [], "Book": []}
    for i in range(count + 1):
        t = (i % count if loop else i) / FPS
        D, pos = puppet.pose(sample(t), dt, blow(t))
        for n in values:
            q = puppet.parent[n]
            local = D[n] if q is None else D[q].inverted() @ D[n]
            r = (rest[n].inverted() @ local @ rest[n]).normalized()
            if values[n] and values[n][-1].dot(r) < 0:
                r.negate()
            values[n].append(r)
        for n in moves:
            moves[n].append(rest[n].inverted() @ (pos[n] - puppet.head[n]))
    if loop:
        for n in values:
            a, b = values[n][0], values[n][count]
            if a.dot(b) < 0:
                a = -a
            fix = b.inverted() @ a
            for i in range(count + 1):
                values[n][i] = values[n][i] @ Quaternion().slerp(fix, K.ramp(i / count, .55, 1).item())
        for n in moves:
            moves[n][count] = moves[n][0]
    frames = [i for i in range(count + 1) if i % step == 0 or i == count]
    for b in bones:
        b.rotation_mode = "QUATERNION"
        for i in frames:
            b.rotation_quaternion = values[b.name][i]
            b.keyframe_insert("rotation_quaternion", frame=i + 1, group=b.name)
            if b.name in moves:
                b.location = moves[b.name][i]
                b.keyframe_insert("location", frame=i + 1, group=b.name)
    data = arm.animation_data
    slot = data.action_slot
    data.action = None
    nla = data.nla_tracks.new()
    nla.name = name
    strip = nla.strips.new(name, 1, action)
    strip.action_slot = slot
    nla.mute = True
    print("CLIP", name, f"{length:.2f}s", flush=True)


def adrift(period=3.0, lift=.030, book=.022):
    """Weightless bobbing: the body, hands and book each lag the last."""
    def apply(p, t):
        w = tau * t / period
        p["hips"] = p["hips"] + np.array((.010 * math.sin(w + .8), 0, lift * math.sin(w)))
        p["turn"] = p["turn"] + np.array((1.2 * math.sin(w + 1.2), 1.4 * math.sin(w + .5), 0))
        p["chest"] = p["chest"] + np.array((-1.6 * math.sin(w - .3), 0, 0))
        p["lh"] = p["lh"] + np.array((0, 0, .016 * math.sin(w - .9)))
        p["rh"] = p["rh"] + np.array((0, .010 * math.sin(w), .018 * math.sin(w - 1.2)))
        p["bp"] = p["bp"] + np.array((0, 0, book * math.sin(w - 1.7)))
        p["bt"] = p["bt"] + np.array((2.5 * math.sin(w - 1.4), 3 * math.sin(w - .6), 0))
    return apply


def rattle(*spans, size=2.2):
    """Bones shiver and the jaw chatters."""
    def apply(p, t):
        for a, b in spans:
            if a < t < b:
                e = min(1, (t - a) / .08, (b - t) / .12) * size
                p["head"] = p["head"] + np.array((.5 * math.sin(t * 71), .9 * math.sin(t * 83), .6 * math.sin(t * 67))) * e
                p["rf"] = p["rf"] + np.array((.020 * math.sin(t * 77), 0, .020 * math.sin(t * 89))) * e
                p["lf"] = p["lf"] + np.array((.020 * math.sin(t * 73), 0, .020 * math.sin(t * 97))) * e
                p["jaw"] = max(0, p["jaw"] + .06 * e * math.sin(t * 60))
    return apply


def leaves(*starts, span=.42):
    """Each leaf sweeps from right to left; the finished stack hides its return."""
    def apply(p, t):
        p["pg"] = 0
        for a in starts:
            if a <= t < a + span:
                u = (t - a) / span
                p["pg"] = u * u * (3 - 2 * u)
    return apply


def breeze(base, gust, period):
    def at(t):
        w = tau * t / period
        return (base[0] + gust * math.sin(w), base[1] + gust * .8 * math.sin(w * 2 + 1), base[2] + gust * .3 * math.sin(w + 2))
    return at


def both(h, f, p, e, g):
    """Mirror one arm onto the other."""
    m = lambda v: (-v[0], v[1], v[2])
    return dict(lh=h, lf=f, lp=p, le=e, lg=g, rh=m(h), rf=m(f), rp=m(p), re=m(e), rg=g)


BACK = dict(STANCE)
SHUT = dict(bo=1, bp=(.520, .060, 1.560), bt=(74, 0, 236))
ASIDE = dict(bp=(.620, -.260, 1.500), bt=(42, 0, 216))
SEEN = dict(bp=(.060, -.620, 1.450), bt=(48, 0, 182))


def all_clips(arm):
    bake(arm, "Hover", [
        (0, {}),
        (1.2, dict(head=(-3, 3, 8), rg="rest", rh=(-.380, -.350, 1.490))),
        (2.1, dict(rh=(-.420, -.400, 1.620), rf=(-.05, -.55, .85), rp=(.70, -.60, .30), rg="talon", head=(-8, -4, -12), chest=(8, 0, -6))),
        (2.6, dict(rg="spread", rh=(-.430, -.405, 1.640))),
        (3.1, dict(rg="talon", head=(-9, -6, -14))),
        (4.1, dict(rh=(-.390, -.355, 1.510), rf=(-.10, -.80, .55), rp=(.55, -.45, .70), rg="claw", head=(2, 4, 18), chest=(11, 0, 6), lh=(.400, -.420, 1.545))),
        (5.0, dict(head=(4, 3, 20), lh=(.350, -.450, 1.530))),
        (6.0, {})], True, breeze((0, .02, 0), .05, 3.0), layers(adrift(), leaves(4.2, 4.75), rattle((2.55, 3.0), size=.9)), step=2)
    glide = dict(turn=(15, 0, 0), spine=(9, 0, 0), chest=(7, 0, 0), neck=(-9, 0, 0), head=(-17, 0, 0),
                 lh=(.460, .020, 1.420), lf=(.35, .45, -.80), lp=(-.8, .3, -.3), le=(1, .5, .2), lg="rest",
                 rh=(-.350, -.480, 1.600), rf=(.05, -.95, .20), rp=(.2, -.2, -1), rg="claw", **SHUT)
    bake(arm, "Glide", [(0, glide), (1.6, {})], True, breeze((0, .46, .02), .09, .8), adrift(1.6, .026, .03), step=2)

    # Every cast ends by easing back into the stance; the releases are listed in src/wrecknaModel.ts.
    bake(arm, "Attack", [
        (0, {}),
        (.26, dict(rh=(-.420, .030, 1.880), rf=(-.10, .15, .95), rp=(.35, -.9, 0), rg="talon", chest=(3, 0, -20), spine=(2, 0, -6), head=(-4, 0, 16), hips=(0, .06, .02), jaw=.2, **ASIDE)),
        (.44, dict(rh=(-.110, -.640, 1.660), rf=(.10, -.98, .05), rp=(.4, -.1, -.9), rg="spread", chest=(13, 0, 20), spine=(11, 0, 6), head=(-14, 0, -16), hips=(0, -.12, -.01), jaw=.9)),
        (.66, dict(rh=(.060, -.560, 1.560), chest=(14, 0, 25), rg="claw", jaw=.4)),
        (1.25, BACK)])
    # Hex: a fingertip carves the seal in the air, then the palm drives it forward.
    seal = [(.26 + .09 * i, dict(rh=(-.150 + .150 * math.sin(a), -.500, 1.700 + .150 * math.cos(a)), chest=(9, 0, 5 * math.sin(a) + 3), head=(-6 - 4 * math.cos(a), 0, -6 * math.sin(a))))
            for i, a in enumerate(np.linspace(0, tau, 7))]
    bake(arm, "Hex", [
        (0, {}),
        (.14, dict(rf=(.05, -.95, .30), rp=(.2, -.2, -1), rg="point", rh=(-.230, -.430, 1.760), **ASIDE)),
        *seal,
        (.92, dict(rh=(-.250, -.150, 1.720), rf=(0, -.35, .93), rp=(.1, -.98, 0), rg="open", chest=(2, 0, -16), spine=(2, 0, -4), head=(-4, 0, 12), hips=(0, .06, .02))),
        (1.06, dict(rh=(-.090, -.640, 1.690), rf=(0, -.40, .92), rp=(0, -1, -.1), rg="spread", chest=(14, 0, 16), spine=(12, 0, 4), head=(-15, 0, -13), hips=(0, -.13, 0), jaw=.8)),
        (1.30, dict(rh=(-.090, -.620, 1.660), jaw=.3)),
        (1.95, BACK)], overlay=leaves(.1, .5, span=.36))
    # Shadow Barter: a coin on the open palm; the other hand takes what it is owed.
    bake(arm, "ShadowBarter", [
        (0, {}),
        (.34, dict(lh=(.200, -.580, 1.560), lf=(-.10, -.98, .05), lp=(0, -.10, 1), lg="cup", rh=(-.330, .040, 1.420), rf=(-.3, .1, -.95), rp=(.8, .4, 0), rg="talon",
                   chest=(11, 0, -12), spine=(9, 0, -4), head=(-2, 13, 4), hips=(0, -.03, -.02), **ASIDE)),
        (.70, dict(lh=(.180, -.600, 1.590), head=(0, 16, 6), jaw=.35)),
        (.86, dict(rh=(-.420, .100, 1.660), rf=(-.2, -.2, .95), rp=(.5, -.8, 0), rg="spread", chest=(7, 0, -24), jaw=.1)),
        (1.04, dict(rh=(.020, -.660, 1.640), rf=(.15, -.98, 0), rp=(.2, -.1, -.98), rg="spread", lh=(.330, -.300, 1.500), lg="fist", chest=(15, 0, 22), spine=(12, 0, 8), head=(-13, 0, -18), hips=(0, -.15, 0), jaw=.9)),
        (1.20, dict(rg="fist", rh=(-.020, -.600, 1.660))),
        (1.52, dict(rh=(-.250, -.180, 1.560), rf=(.35, -.80, .45), rp=(.3, .4, .9), chest=(6, 0, -10), spine=(5, 0, 0), head=(6, 8, 2), hips=(0, .03, .02), jaw=.25)),
        (2.10, BACK)])
    # Enfeeble: talons hook the air above and drag the strength out of it.
    bake(arm, "Enfeeble", [
        (0, {}),
        (.52, dict(both((.330, -.250, 2.160), (.05, -.40, .92), (-.2, -.95, -.2), (1, .3, -.1), "spread"), spine=(-2, 0, 0), chest=(-6, 0, 0), neck=(-6, 0, 0), head=(-10, 0, 0), hips=(0, .05, .10), jaw=.5, **ASIDE)),
        (.80, dict(lh=(.300, -.330, 2.200), rh=(-.300, -.330, 2.200), hips=(0, .05, .13), jaw=.7)),
        (1.02, dict(both((.230, -.560, 1.560), (-.10, -.90, -.42), (0, -.4, -.9), (1, .3, -.3), "talon"), spine=(14, 0, 0), chest=(17, 0, 0), neck=(-6, 0, 0), head=(-19, 0, 0), hips=(0, -.09, -.06), jaw=1)),
        (1.40, dict(lh=(.270, -.440, 1.260), rh=(-.270, -.440, 1.260), lf=(-.05, -.75, -.65), rf=(.05, -.75, -.65), lg="fist", rg="fist", hips=(0, -.06, -.09), jaw=.35)),
        (2.10, BACK)], overlay=rattle((.55, .95), (1.05, 1.45), size=1.3))
    # Finger of Death: stillness, one raised arm, one word.
    bake(arm, "FingerOfDeath", [
        (0, {}),
        (.50, dict(rh=(-.340, -.300, 1.980), rf=(-.05, -.30, .95), rp=(.5, -.85, 0), rg="point", lh=(.330, -.120, 1.440), lf=(-.3, -.75, -.55), lp=(-.8, 0, .4), lg="talon",
                   spine=(1, 0, -5), chest=(1, 0, -14), neck=(0, 0, 0), head=(8, 6, 14), hips=(0, .05, .06), **ASIDE)),
        (.82, dict(rh=(-.180, -.610, 1.830), rf=(.06, -1, .02), rp=(.25, 0, -1), spine=(6, 0, 0), chest=(8, 0, 9), head=(-6, 9, -9), hips=(0, 0, .06))),
        (1.06, dict(rh=(-.180, -.620, 1.835), head=(-6, 11, -9), jaw=.25)),
        (1.14, dict(rh=(-.200, -.470, 1.900), rf=(.02, -.93, .38), spine=(0, 0, -4), chest=(-1, 0, -2), head=(-3, 6, 0), hips=(0, .11, .07), jaw=1)),
        (1.50, dict(rh=(-.190, -.560, 1.840), rf=(.05, -.99, .12), hips=(0, .06, .06), jaw=.4)),
        (2.15, BACK)], overlay=layers(rattle((.88, 1.10), size=1.0), leaves(.15, .45, .75, span=.28)))
    # Bone Chill: a breath drawn through empty ribs and poured out as frost.
    bake(arm, "BoneChill", [
        (0, {}),
        (.62, dict(both((.560, -.080, 1.640), (.75, -.45, .40), (-.1, -.85, .4), (.9, .5, -.6), "spread"), spine=(-8, 0, 0), chest=(-14, 0, 0), neck=(-10, 0, 0), head=(-14, 0, 0), hips=(0, .10, .09), jaw=.45, **ASIDE)),
        (.84, dict(hips=(0, .12, .11), chest=(-16, 0, 0), jaw=.15)),
        (1.02, dict(both((.430, -.320, 1.480), (.35, -.90, -.10), (-.3, -.3, .9), (1, .5, -.4), "claw"), spine=(14, 0, 0), chest=(16, 0, 0), neck=(2, 0, 0), head=(-20, 0, 0), hips=(0, -.13, .02), jaw=1.15)),
        (1.52, dict(spine=(16, 0, 0), head=(-19, 0, 5), jaw=1.1)),
        (1.72, dict(jaw=.2)),
        (2.25, BACK)], overlay=rattle((1.02, 1.6), size=.8), wind=lambda t: (0, -.10 if t < .85 else .16 * max(0, 1 - (t - .85)), 0))

    # Defences resolve early: the blow is already on its way.
    bake(arm, "Ward", [
        (0, {}),
        (.22, dict(both((-.060, -.480, 1.760), (-.50, -.10, .86), (.15, -.98, 0), (1, .1, -.5), "spread"), spine=(-3, 0, 0), chest=(2, 0, 0), head=(6, 0, 0), hips=(0, .09, .02), jaw=.3, **ASIDE)),
        (.48, dict(lh=(.260, -.540, 1.800), rh=(-.260, -.540, 1.800), lf=(.12, -.15, .97), rf=(-.12, -.15, .97), lp=(0, -1, 0), rp=(0, -1, 0), hips=(0, .05, .02), head=(-4, 0, 0))),
        (.90, dict(lh=(.270, -.520, 1.780), rh=(-.270, -.520, 1.780))),
        (1.50, BACK)], overlay=rattle((.45, .75), size=.8))
    # Tomb Block: he hauls a stone lid up out of the ground between them.
    bake(arm, "TombBlock", [
        (0, {}),
        (.20, dict(both((.230, -.470, 1.180), (-.10, -.80, -.55), (0, -.45, .9), (1, .4, -.2), "talon"), spine=(16, 0, 0), chest=(15, 0, 0), head=(-20, 0, 0), hips=(0, -.02, -.10), **ASIDE)),
        (.52, dict(both((.260, -.520, 1.860), (0, -.70, .70), (0, -.70, .72), (1, .4, -.3), "talon"), spine=(0, 0, 0), chest=(-2, 0, 0), head=(-6, 0, 0), hips=(0, .08, .05), jaw=.7)),
        (.98, dict(lh=(.250, -.520, 1.820), rh=(-.250, -.520, 1.820), jaw=.2)),
        (1.60, BACK)], overlay=rattle((.24, .60), size=.9))
    # Brain Freeze: two fingers to the temple, then a thought thrown like a nail.
    bake(arm, "BrainFreeze", [
        (0, {}),
        (.24, dict(rh=(-.235, -.180, 2.130), rf=(.55, -.10, .80), rp=(.8, .2, -.5), re=(-1, .1, -.1), rg="point", lh=(.330, -.520, 1.700), lf=(-.05, -.60, .80), lp=(0, -.8, -.6), lg="spread",
                   head=(2, 10, 6), spine=(3, 0, 0), chest=(4, 0, 4), hips=(0, .05, .03), **ASIDE)),
        (.46, dict(rh=(-.150, -.640, 1.960), rf=(.05, -.97, .20), rp=(.2, -.2, -1), re=(-1, .3, -.2), head=(-14, 0, -4), chest=(12, 0, 12), spine=(9, 0, 0), hips=(0, -.07, .03), jaw=.6)),
        (.86, dict(rh=(-.160, -.620, 1.940), jaw=.2)),
        (1.55, BACK)], overlay=rattle((.10, .30), (.46, .8), size=.7))
    # Sacrifice: talons under his own ribs; the soul comes out by the roots.
    bake(arm, "Sacrifice", [
        (0, {}),
        (.24, dict(rh=(-.030, -.215, 1.610), rf=(.35, .75, .20), rp=(.3, .2, .9), re=(-1, -.25, -.3), rg="talon", lh=(.480, -.200, 1.460), lf=(.6, -.6, -.4), lp=(-.2, -.6, .7), lg="spread",
                   spine=(12, 0, 0), chest=(18, 0, 8), head=(16, 0, 0), hips=(0, -.02, -.05), jaw=.5, **ASIDE)),
        (.50, dict(rh=(-.120, -.600, 1.780), rf=(.10, -.80, .55), rp=(.1, -.45, .85), re=(-1, .4, -.4), rg="cup", spine=(-4, 0, 0), chest=(-8, 0, -8), head=(-18, 0, 4), hips=(0, .07, .06), jaw=1.1)),
        (.80, dict(rh=(-.110, -.620, 1.840), jaw=.9)),
        (1.00, dict(rg="fist", rh=(-.130, -.580, 1.760), jaw=.4, head=(-6, 0, -4), chest=(8, 0, 0), spine=(6, 0, 0))),
        (1.65, BACK)], overlay=rattle((.18, .50), size=1.6))
    # Immortality: arms wide, chin high, daring the blow to land.
    bake(arm, "Immortality", [
        (0, {}),
        (.36, dict(both((.600, -.140, 1.760), (.80, -.35, .48), (0, -.55, .82), (.8, .4, -.7), "open"), spine=(-6, 0, 0), chest=(-11, 0, 0), neck=(-6, 0, 0), head=(-10, 0, 0), hips=(0, .03, .16), jaw=.5,
                   bp=(.250, .420, 1.900), bt=(60, 0, 150))),
        (.95, dict(lh=(.610, -.120, 1.860), rh=(-.610, -.120, 1.860), hips=(0, .03, .20), chest=(-13, 0, 0), jaw=.9)),
        (1.35, dict(hips=(0, .02, .12), jaw=.3)),
        (2.00, BACK)], overlay=layers(rattle((.36, .7), size=.7), leaves(.3, .55, .8, 1.05, span=.24)))
    # Graveyard: palms up, and everything that was ever buried here stands with him.
    bake(arm, "Graveyard", [
        (0, {}),
        (.18, dict(both((.340, -.420, 1.200), (.15, -.90, -.40), (0, -.30, 1), (1, .5, -.2), "claw"), spine=(13, 0, 0), chest=(12, 0, 0), head=(-14, 0, 0), hips=(0, 0, -.08), **ASIDE)),
        (.56, dict(both((.430, -.420, 1.800), (.15, -.75, .60), (-.15, -.50, .85), (1, .5, -.4), "talon"), spine=(-3, 0, 0), chest=(-6, 0, 0), head=(-8, 0, 0), hips=(0, .05, .10), jaw=.8)),
        (1.05, dict(lh=(.440, -.410, 1.840), rh=(-.440, -.410, 1.840), jaw=.4)),
        (1.75, BACK)], overlay=rattle((.3, .85), size=1.0))

    # Sap: a crooked finger pulls the defence out of an enemy's hand.
    bake(arm, "Sap", [
        (0, {}),
        (.34, dict(rh=(-.150, -.640, 1.740), rf=(.05, -.98, .10), rp=(.1, -.1, 1), rg="open", chest=(13, 0, 12), spine=(10, 0, 4), head=(-10, 8, -8), hips=(0, -.07, 0), **ASIDE)),
        (.62, dict(rh=(-.160, -.630, 1.760), rf=(.05, -.80, .55), rg=(20, 40, 76, 80, 84), head=(-6, 13, -4), jaw=.2)),
        (.86, dict(rg="fist", rh=(-.260, -.260, 1.700), rf=(.10, -.60, .78), chest=(3, 0, -12), spine=(3, 0, 0), head=(0, 6, 6), hips=(0, .05, .02), jaw=.7)),
        (1.60, BACK)])
    # Dakkoth: an arm raised to an older power, then the ground is told to open.
    bake(arm, "Dakkoth", [
        (0, {}),
        (.46, dict(rh=(-.210, -.160, 2.370), rf=(.08, -.10, .99), rp=(.3, -.95, 0), re=(-1, .3, 0), rg="spread", lh=(.300, -.480, 1.540), spine=(-4, 0, 0), chest=(-8, 0, -6), neck=(-6, 0, 0), head=(-14, 0, -6), hips=(0, .04, .12), jaw=.6, **SEEN)),
        (.78, dict(rg="fist", rh=(-.200, -.150, 2.390), hips=(0, .04, .15), jaw=.9)),
        (.96, dict(rh=(-.190, -.560, 1.420), rf=(.05, -.75, -.66), rp=(0, -.6, -.75), re=(-1, .3, -.3), rg="spread", spine=(15, 0, 0), chest=(15, 0, 6), neck=(0, 0, 0), head=(-10, 0, 0), hips=(0, -.06, -.07), jaw=.4)),
        (1.24, dict(rh=(-.200, -.520, 1.340))),
        (1.95, BACK)], overlay=layers(rattle((.5, .8), size=.9), leaves(.2, .5, span=.28)))
    # Lichdom: he reads, and what he gives up rises from the page.
    bake(arm, "Lichdom", [
        (0, {}),
        (.44, dict(both((.300, -.520, 1.420), (-.35, -.85, .10), (-.35, -.05, .95), (1, .5, -.4), "cup"), spine=(11, 0, 0), chest=(13, 0, 0), head=(12, 0, 0), hips=(0, .02, -.02), jaw=.2, **SEEN)),
        (.80, dict(both((.210, -.500, 1.620), (-.20, -.70, .65), (-.45, -.50, .75), (1, .5, -.4), "claw"), head=(0, 0, 0), jaw=.6)),
        (1.02, dict(both((.330, -.340, 2.020), (.10, -.35, .92), (-.45, -.80, .30), (1, .4, -.2), "spread"), spine=(-3, 0, 0), chest=(-7, 0, 0), neck=(-8, 0, 0), head=(-14, 0, 0), hips=(0, .03, .13), jaw=.9)),
        (1.35, dict(hips=(0, .03, .14), jaw=.5)),
        (2.05, BACK)], overlay=leaves(.1, .34, .58, .82, span=.24))
    # Necronomicon: the book slams open before him and answers.
    bake(arm, "Necronomicon", [
        (0, {}),
        (.26, dict(bo=1, bp=(.040, -.520, 1.560), bt=(66, 0, 180), **both((.270, -.470, 1.560), (-.55, -.80, .10), (-.90, .30, 0), (1, .4, -.4), "open"), head=(6, 0, 0), spine=(8, 0, 0), chest=(10, 0, 0))),
        (.44, dict(bo=0, bp=(.000, -.600, 1.620), bt=(58, 0, 180), lh=(.470, -.440, 1.640), rh=(-.470, -.440, 1.640), lg="spread", rg="spread", spine=(-2, 0, 0), chest=(-4, 0, 0), head=(2, 0, 0), hips=(0, .06, .06), jaw=.6)),
        (.92, dict(lh=(.500, -.400, 1.840), rh=(-.500, -.400, 1.840), lf=(-.20, -.65, .70), rf=(.20, -.65, .70), hips=(0, .06, .11), head=(-6, 0, 0), jaw=.9)),
        (1.10, dict(both((.240, -.600, 1.500), (-.05, -.88, -.45), (0, -.40, -.90), (1, .4, -.3), "talon"), spine=(12, 0, 0), chest=(12, 0, 0), head=(-10, 0, 0), hips=(0, -.02, 0), jaw=.4)),
        (1.85, BACK)], overlay=layers(leaves(.44, .56, .68, .80, .92, span=.12), rattle((.5, .95), size=.9)))
    # Curse: a mark drawn between two hands, then blown off the palm.
    bake(arm, "Curse", [
        (0, {}),
        (.36, dict(rh=(-.090, -.470, 1.760), rf=(.45, -.60, .60), rp=(.7, .1, -.6), rg="point", lh=(.110, -.500, 1.600), lf=(-.45, -.85, .10), lp=(0, 0, 1), lg="cup", spine=(9, 0, 0), chest=(11, 0, 0), head=(6, 7, 0), **ASIDE)),
        (.50, dict(rh=(-.010, -.490, 1.700))), (.60, dict(rh=(-.110, -.480, 1.690))), (.70, dict(rh=(-.030, -.490, 1.770))),
        (.92, dict(lh=(.060, -.560, 1.860), lf=(-.10, -.90, .35), lp=(0, .25, .95), lg="open", rh=(-.380, -.300, 1.640), rg="claw", spine=(-1, 0, 0), chest=(-3, 0, 0), head=(-2, 0, -4), hips=(0, .05, .02), jaw=.1)),
        (1.06, dict(lh=(.050, -.620, 1.840), spine=(9, 0, 0), chest=(9, 0, -6), head=(-8, 0, 0), hips=(0, -.06, .02), jaw=.9)),
        (1.75, BACK)], overlay=leaves(.1, .5, span=.36))

    # Entomb: turned to the coffin's back, arms crossed like the relief on its lid. Emerge undoes it.
    laid = dict(lh=(-.115, -.285, 1.690), lf=(-.62, -.05, .78), lp=(.05, .99, .05), le=(1, -.15, -.7), lg="rest", rh=(.115, -.330, 1.640), rf=(.62, -.05, .78), rp=(-.05, .99, .05), re=(-1, -.15, -.7), rg="rest",
                hips=(0, .02, .02), spine=(0, 0, 0), chest=(-2, 0, 0), neck=(2, 0, 0), head=(9, 0, 0), jaw=0, bo=1, bp=(.020, -.470, 1.260), bt=(80, 0, 180))
    bake(arm, "Entomb", [
        (0, {}),
        (.34, dict(both((.480, -.300, 1.620), (.45, -.70, .55), (-.2, -.5, .85), (1, .4, -.5), "open"), spine=(2, 0, 0), chest=(0, 0, 0), head=(-8, 0, 0), hips=(0, .04, .08), jaw=.35, bo=.6, bp=(.300, -.560, 1.450))),
        (.76, laid),
        (1.60, dict(hips=(0, .02, 0)))], overlay=rattle((.70, .85), size=.6))
    bake(arm, "Emerge", [
        (0, laid),
        (.22, dict(head=(-4, 0, 0), jaw=.5)),
        (.62, dict(both((.560, -.300, 1.660), (.70, -.55, .45), (-.1, -.6, .8), (.9, .4, -.7), "spread"), spine=(4, 0, 0), chest=(-4, 0, 0), neck=(-5, 0, 0), head=(-14, 0, 0), hips=(0, -.02, .10), jaw=1, bo=.2, bp=ASIDE['bp'], bt=ASIDE['bt'])),
        (1.35, BACK)], overlay=rattle((.12, .55), size=1.0))
    # Fall: the spell that holds him up simply stops.
    bake(arm, "Fall", [
        (0, {}),
        (.30, dict(both((.480, -.260, 1.960), (.35, -.30, .88), (0, -.9, .2), (1, .3, -.3), "spread"), spine=(-8, 0, 0), chest=(-16, 0, 0), neck=(-12, 0, 0), head=(-20, 8, 0), hips=(0, .06, .10), jaw=1.2, **ASIDE)),
        (.62, dict(hips=(0, .07, .06), head=(-22, 12, 6), bp=(.660, -.340, 1.100))),
        (1.02, dict(both((.420, -.300, 1.300), (.40, -.60, -.60), (0, -.4, -.9), (1, .5, .1), "rest"), hips=(0, .06, -.62), turn=(8, 4, 5), spine=(16, 4, 0), chest=(14, 5, 4), neck=(4, 0, 0), head=(8, 12, 6), jaw=.7, bp=(.700, -.420, .070), bt=(4, 0, 226))),
        (1.34, dict(both((.340, -.360, 1.300), (.30, -.80, -.45), (0, -.3, -.95), (1, .5, .2), "rest"), hips=(.02, .04, -.86), turn=(14, 6, 8), spine=(26, 6, 0), chest=(26, 6, 5), neck=(14, 4, 0), head=(20, 16, 8), jaw=.9, bp=(.700, -.420, .062), bt=(0, 0, 228))),
        (1.56, dict(hips=(.02, .04, -.83), head=(14, 17, 8), jaw=.5)),
        (1.95, dict(hips=(.02, .04, -.87), spine=(28, 6, 0), chest=(28, 7, 5), head=(24, 18, 9), jaw=.7))],
        wind=lambda t: (0, 0, .5 if .7 < t < 1.1 else 0), overlay=rattle((.12, .7), size=1.8))
