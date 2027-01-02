"""The Spirit of Justice never lowers his arms. He strikes with all of himself: he turns, tips and rushes, and the arms go with him.

A pose therefore has no hand targets. Arms are given in degrees from the straight line through his shoulders, and the
solver keeps them within a few degrees of it. He has no legs; the robe hangs from his hips and trails behind.
"""
import math
import sys
from pathlib import Path

import numpy as np

import stage as T
from animate import blinks, glances, layers
from stage import A, E
from kit import ramp, tau

sys.path.append(str(Path(__file__).resolve().parents[1] / "john"))
import ribbons  # noqa: E402  The mitre's ribbons lie on his collar; it also gives the actor they belong to.

Quaternion, Vector, quat = E.Quaternion, E.Vector, E.quat
A.HANDS.update(blade=(4, -6, -8, -10, -13), spread=(-12, -8, -8, -8, -10), hook=(20, 24, 26, 28, 30))
A.STANCE.clear()
A.STANCE.update(
    hips=(0, 0, 0), turn=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), neck=(3, 0, 0), head=(4, 0, 0), blink=.10, jaw=0, brow=-1.3, gaze=(0, -4),
    lu=(0, 0, 0), ru=(0, 0, 0),  # Each arm as a whole: raised, swept forward, and turned so that the palm looks ahead.
    lb=(0, 0), rb=(0, 0),  # Elbow: raised, swept forward.
    lw=(0, 0), rw=(0, 0), lg="blade", rg="blade", ls=0, rs=0,
    yaw=0, gust=(0, 0, 0), hat=(0, 0, 0), lie=0,
)
E.LIMBS = []
MOST = 24  # Degrees any part of an arm may leave the line of his shoulders.


class Spirit(ribbons.John):
    def __init__(self):
        super().__init__()
        for n in self.soft:
            if n.startswith("Skirt"):
                self.soft[n] = {"A": (40, 7.4, .34), "B": (26, 5.6, .22), "C": (19, 4.6, .20)}[n[-1]]
            elif n.endswith("Sleeve"):
                self.soft[n] = (44, 6.2, .10)
            elif n.endswith("SleeveTip"):
                self.soft[n] = (30, 4.9, .25)

    def reset(self):
        super().reset()
        self.heading, self.spin, self.middle, self.bent = None, 0.0, None, {}

    gown = lambda self: None
    press = lambda self, D, pos: None
    leg = lambda self, *_: None

    def arm(self, s, side, sign, p, carry, D, pos, place):
        u, b, w = (np.clip(np.array(p[s + k], float), -180 if k == "u" else -MOST, 180 if k == "u" else MOST) for k in "ubw")
        u[:2] = np.clip(u[:2], -MOST, MOST)
        bend = lambda v, k=1.0: quat((0, -sign * v[0] * k, -sign * v[1] * k))
        roll = lambda v: Quaternion((1, 0, 0), math.radians(-v))
        place(f"{side}Shoulder", bend(u, .3))
        place(f"{side}Arm", bend(u, .7))
        place(f"{side}ForeArm", bend(b))
        place(f"{side}Twist", roll(u[2] * .7))
        place(f"{side}Hand", bend(w) @ roll(u[2]))
        place(f"{side}Palm")
        d = self.axis[f"{side}ForeArm"].normalized()
        palm = Vector((0, 0, -1))
        across, flat = d.cross(palm).normalized(), (palm - d * palm.dot(d)).normalized()
        wide = 1 if flat.cross(d).y < 0 else -1
        for name, c in zip(E.FINGERS, p[s + "g"]):
            c = float(c)
            if name == "Thumb":
                axis = (across * .45 + flat * -.25 * wide + d * .55 * sign).normalized()
                place(f"{side}Thumb1", Quaternion(axis, math.radians(c * .8)) @ Quaternion(flat, math.radians(wide * float(p[s + "s"]) * .8)))
                place(f"{side}Thumb2", Quaternion(across, math.radians(c * .55)))
                place(f"{side}Thumb3", Quaternion(across, math.radians(c * .75 + 2)))
                continue
            apart = {"Index": .8, "Middle": .1, "Ring": -.55, "Little": -1.2}[name] * float(p[s + "s"]) * wide
            place(f"{side}{name}1", Quaternion(flat, math.radians(apart)) @ Quaternion(across, math.radians(c)))
            place(f"{side}{name}2", Quaternion(across, math.radians(c * 1.1)))
            place(f"{side}{name}3", Quaternion(across, math.radians(c * .62)))

    def pose(self, p, dt, wind, extra):
        way = float(p["yaw"]) + float(p["turn"][2])
        rate = 0 if self.heading is None else math.radians(way - self.heading) / dt
        self.heading, self.spin = way, self.spin + (rate - self.spin) * .5
        if self.middle and rate:  # The robe is carried round with him; left to itself it would wring itself into a rope.
            turn = quat((0, 0, math.degrees(rate * dt) * .92))
            for n in self.tip:
                if n.startswith(("Skirt", "Charm")):
                    self.tip[n], self.speed[n] = self.middle + turn @ (self.tip[n] - self.middle), turn @ self.speed[n]
            if self.rope is not None:  # And so are the mitre's ribbons, with the collar they lie on.
                m, c = np.array(turn.to_matrix()), np.array(self.middle)
                round_ = lambda x: (x - c) @ m.T + c
                pin, chest, at = self.was
                self.rope, self.pace, self.was = round_(self.rope), self.pace @ m.T, (round_(pin), m @ chest, round_(at))
        D, pos = super().pose(p, dt, wind, extra)
        self.middle = pos["Hips"].copy()
        self.calm(D, pos, dt)
        return D, pos

    def calm(self, D, pos, dt):
        """A ribbon that flies straight out could turn its other face in an instant. No joint of it bends faster than cloth can."""
        most = 1500 * dt
        for side in "LR":
            last, free = "Hat", D["Hat"].copy()
            for i in range(5):
                name = f"Ribbon{side}{i + 1}"
                mine = D[name].copy()
                q = free.inverted() @ mine
                if name in self.bent:
                    was = self.bent[name]
                    if was.dot(q) < 0:
                        q.negate()
                    angle = math.degrees(was.rotation_difference(q).angle)
                    angle = min(angle, 360 - angle)
                    if angle > most:
                        q = was.slerp(q, most / angle)
                self.bent[name] = q
                pos[name] = pos[last] + D[last] @ (self.head[name] - self.head[last])
                D[name] = D[last] @ q
                last, free = name, mine

    def hang(self, n, D, pos, dt, wind):
        """When he whirls, the robe flies outwards and lags behind the turn."""
        if n.startswith(("Skirt", "Charm")) and abs(self.spin) > .1:
            a = (tau * int(n[5]) / 10 if n.startswith("Skirt") else E.R.CHARMS[n[:6]][0]) + D["Hips"].to_euler("XYZ").z
            out, along = Vector((math.sin(a), -math.cos(a), 0)), Vector((math.cos(a), math.sin(a), 0))
            k = {"A": .7, "B": .8, "C": .6, "1": 1.0, "2": 1.0}[n[-1]]
            wind = wind + out * min(1.0, (self.spin / 10) ** 2) * k - along * max(-.9, min(.9, self.spin / 11)) * k
        super().hang(n, D, pos, dt, wind * .6 if "Sleeve" in n else wind)

    def column(self, i, z, top, a, b):
        """Where column i of the robe passes the point that lies at height z when he is at rest."""
        rest = [self.head[f"Skirt{i}A"], self.head[f"Skirt{i}B"], self.head[f"Skirt{i}C"]]
        k = 0 if z > rest[1].z else 1
        u = (rest[k].z - z) / (rest[k].z - rest[k + 1].z)
        return rest[k].lerp(rest[k + 1], u), (top, a, b)[k].lerp((top, a, b)[k + 1], u)

    def collide(self, n, tip, pos, D):
        if n.startswith("Charm"):  # The ends of the stole lie on the robe.
            if n not in self.limit:
                home = self.head[n] + self.axis[n]
                pairs = [self.column(i, home.z, pos["Hips"] + D["Hips"] @ (self.head[f"Skirt{i}A"] - self.head["Hips"]), self.tip[f"Skirt{i}A"], self.tip[f"Skirt{i}B"]) for i in ((0, 1) if n[5] == "L" else (0, 9))]
                rest, now = pairs[0][0].lerp(pairs[1][0], .5), pairs[0][1].lerp(pairs[1][1], .5)
                angle = float(E.R.CHARMS[n[:6]][0])
                out = Vector((math.sin(angle), -math.cos(angle), 0))
                self.limit[n] = now, D["Hips"] @ out, (home - rest).dot(out)
            at, out, gap = self.limit[n]
            off = (tip - at).dot(out)
            return tip + out * (max(gap, min(gap + .09, off)) - off)
        return tip


E.Actor = Spirit
FPS, CUES = A.FPS, E.CUES


def on(*poses, **more):
    return E.on(*poses, **more)


def clip(arm, name, keys, loop=False, wind=(0, .05, 0), overlay=None, step=2, **cues):
    CUES[name] = dict(seconds=round(float(keys[-1][0]), 3), loop=loop, **cues)
    if not E.ONLY or name in E.ONLY:
        A.bake(arm, name, keys, loop, wind, overlay, step, Spirit)


def hover(period, high=.035, lean=1.0, wave=.10, fade=None):
    """He rides on the air: up and down, with a slow lean, and a breath of wind that wanders round the hem."""
    def apply(p, t):
        k = 1 if fade is None else float(ramp(t, 0, .25) * 0 + ramp(t, fade[1], fade[0]) + ramp(t, fade[2], fade[3]))
        q = tau * t / period
        p["hips"] = p["hips"] + k * np.array((.010 * math.sin(q + .6), 0, high * math.sin(q)))
        p["turn"] = p["turn"] + k * np.array((.6 * math.sin(q + 1.1), lean * math.sin(q + .6), 0))
        p["chest"] = p["chest"] + k * np.array((-1.1 * math.sin(q * 2 * (period > 3) or q), 0, 0))
        for s, o in (("l", 0), ("r", .5)):  # The arms breathe with him, a finger's breadth.
            p[s + "u"] = p[s + "u"] + k * np.array((1.3 * math.sin(q - .7 + o), 0, 0))
            p[s + "w"] = p[s + "w"] + k * np.array((-1.2 * math.sin(q - 1.3 + o), 0))
        p["gust"] = p["gust"] + k * wave * np.array((math.sin(q + 1), .7 * math.cos(q), 0))
    return apply


def tremble(a, b, size=.5, rate=17):
    def apply(p, t):
        if a < t < b:
            k = size * min(1, (t - a) / .15, (b - t) / .2)
            p["lu"] = p["lu"] + k * np.array((math.sin(t * rate * 6.1), math.sin(t * rate * 5.3), 0))
            p["ru"] = p["ru"] + k * np.array((math.sin(t * rate * 5.7 + 1), math.sin(t * rate * 6.3 + 2), 0))
            p["head"] = p["head"] + k * .6 * np.array((math.sin(t * rate * 6), 0, math.sin(t * rate * 4.7)))
    return apply


GLARE = on(blink=.16, brow=-1.9, head=(9, 0, 0), neck=(6, 0, 0))


def base_clips(arm):
    clip(arm, "Idle", [
        (0, {}), (1.5, on(head=(5, 0, 5), gaze=(3, -4))), (2.9, on(head=(4, 0, 4))), (4.3, on(head=(5, 0, -6), gaze=(-4, -4))), (5.7, on(head=(4, 0, -5))), (7.2, on(head=(4, 0, 0), gaze=(0, -4)))],
        loop=True, overlay=layers(hover(3.6), blinks(3.4, 6.5)))
    # He leans into the air and it carries him. Nothing under the robe takes a step.
    glide = on(turn=(13, 0, 0), spine=(3, 0, 0), chest=(1, 0, 0), neck=(-5, 0, 0), head=(-4, 0, 0), lu=(3, -7, 0), ru=(3, -7, 0), lw=(-3, -4), rw=(-3, -4), gust=(0, .95, .10))
    clip(arm, "Glide", [(0, glide), (1.0, on(glide, head=(-3, 0, 2))), (2.0, glide)], loop=True, overlay=hover(2.0, .022, 1.6, .22))
    rush = on(turn=(27, 0, 0), spine=(4, 0, 0), chest=(2, 0, 0), neck=(-12, 0, 0), head=(-13, 0, 0), lu=(4, -13, 0), ru=(4, -13, 0), lw=(-4, -6), rw=(-4, -6), gust=(0, 2.0, .35), brow=-1.6)
    clip(arm, "Rush", [(0, rush), (.7, rush), (1.4, rush)], loop=True, overlay=hover(1.4, .020, 2.2, .30))
    clip(arm, "Hit", [
        (0, {}),
        (.10, on(hips=(.01, .130, -.030), turn=(-13, 2, 9), spine=(-6, 0, 4), chest=(-7, 0, 5), neck=(6, 0, 0), head=(10, 0, -12), lu=(8, 12, 0), ru=(-5, 14, 0), lw=(-10, 6), rw=(-10, 6), blink=.9, jaw=.5, lg="spread", rg="spread")),
        (.34, on(hips=(0, .100, .010), turn=(-5, 1, 4), head=(8, 0, -5), blink=.3, jaw=.1)),
        (.78, {})], impact=.10)
    # Light leaves him. The head sinks, the arms do not, and he goes down into the ground he stood over.
    low = on(neck=(13, 0, 0), head=(17, 0, 5), blink=1, brow=-.2, gaze=(0, -12), lg="blade", rg="blade")
    clip(arm, "Dead", [
        (0, {}),
        (.16, on(hips=(0, .090, .020), turn=(-15, 0, 4), spine=(-7, 0, 0), chest=(-9, 0, 0), neck=(-8, 0, 0), head=(-14, 0, 6), jaw=.9, blink=0, lu=(9, -6, 0), ru=(9, -6, 0), lg="spread", rg="spread", ls=8, rs=8)),
        (.62, on(hips=(0, .060, .100), turn=(-11, 0, 2), jaw=.5)),
        (1.15, on(low, hips=(0, .020, .030), turn=(3, 0, 0), spine=(4, 0, 0), chest=(6, 0, 0), jaw=.1, lu=(-2, 0, 0), ru=(-2, 0, 0), ls=0, rs=0)),
        (2.30, on(low, hips=(0, -.010, -.820), turn=(6, 2, 0), spine=(6, 0, 0), chest=(8, 0, 0), jaw=0, lu=(-5, 2, 0), ru=(-4, 2, 0), lw=(-12, 0), rw=(-12, 0), gust=(0, 0, .6))),
        (2.90, on(hips=(0, -.010, -.900), gust=(0, 0, .2))), (3.2, {})], sunk=2.9)


def attacks(arm):
    # With yaw at +90 his right arm points at the enemy, at -90 his left one.
    away = on(yaw=0, hips=(0, 0, 0), turn=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), neck=(3, 0, 0), head=(4, 0, 0), lu=(0, 0, 0), ru=(0, 0, 0), lb=(0, 0), rb=(0, 0), lw=(0, 0), rw=(0, 0), lg="blade", rg="blade", jaw=0, blink=.10, brow=-1.3, gust=(0, 0, 0))
    # The right arm like a scythe, from behind him through the enemy.
    clip(arm, "Scythe", [
        (0, {}),
        (.30, on(GLARE, yaw=-46, hips=(.03, .080, .060), turn=(-3, -5, 0), chest=(0, 0, -11), head=(6, 0, 42), ru=(-3, -14, 30), rw=(0, -10), lu=(4, 4, 0))),
        (.40, on(yaw=-50, head=(6, 0, 45))),
        (.56, on(yaw=84, hips=(-.03, -.300, -.010), turn=(8, 6, 0), chest=(2, 0, 10), head=(4, 0, -52), ru=(0, 10, 78), rw=(0, 6), lu=(2, -8, 0), jaw=.35)),
        (.68, on(yaw=142, hips=(-.03, -.270, -.020), chest=(1, 0, 8), head=(4, 0, -62), ru=(-3, 14, 70), rw=(0, 12))),
        (.84, on(yaw=150, hips=(0, -.200, 0), head=(4, 0, -62), jaw=.1)),
        (1.42, away)], impact=.56)
    # The left arm answers, backhanded and rising.
    clip(arm, "Backhand", [
        (0, {}),
        (.28, on(GLARE, yaw=58, hips=(-.02, .060, -.040), turn=(4, 9, 0), chest=(2, 0, 10), head=(6, 0, -50), lu=(-8, -10, -20), lw=(-6, -8), ru=(2, 4, 0))),
        (.36, on(yaw=62, head=(6, 0, -52))),
        (.52, on(yaw=-88, hips=(.03, -.300, .070), turn=(-2, -10, 0), chest=(-2, 0, -9), head=(2, 0, 54), lu=(8, 8, 60), lw=(4, 4), ru=(-4, -8, 0), jaw=.3)),
        (.66, on(yaw=-136, hips=(.03, -.260, .090), head=(2, 0, 62), lu=(12, 12, 50), lw=(4, 10))),
        (.80, on(yaw=-142, hips=(0, -.180, .060), head=(2, 0, 62), jaw=.1)),
        (1.36, away)], impact=.52)
    # One arm climbs until he stands like a tilted cross, then it comes down on them like the hammer of a judge.
    clip(arm, "Hammer", [
        (0, {}),
        (.36, on(GLARE, yaw=48, hips=(.06, .090, .100), turn=(-4, 40, 0), spine=(0, 6, 0), chest=(0, 8, 0), neck=(2, -12, 0), head=(4, -22, -34), ru=(9, 0, 20), rw=(8, 0), lu=(4, 0, 0), jaw=.2)),
        (.50, on(yaw=54, hips=(.06, .100, .140), turn=(-5, 46, 0), head=(4, -24, -38))),
        (.66, on(yaw=82, hips=(-.02, -.290, -.090), turn=(7, -17, 0), spine=(2, -5, 0), chest=(3, -6, 0), neck=(2, 6, 0), head=(6, 10, -52), ru=(-5, 4, 6), rw=(-10, 0), lu=(6, 0, 0), jaw=.6)),
        (.74, on(hips=(-.02, -.280, -.110), turn=(7, -21, 0), ru=(0, 2, 6), rw=(6, 0))),
        (.96, on(hips=(0, -.240, -.070), turn=(5, -15, 0), jaw=.1)),
        (1.56, away)], impact=.66)
    # Right, then left, without a pause between.
    clip(arm, "Two_Strokes", [
        (0, {}),
        (.24, on(GLARE, yaw=-40, hips=(.02, .060, .040), chest=(0, 0, -8), head=(6, 0, 38), ru=(0, -12, 30), lu=(3, 4, 0))),
        (.42, on(yaw=92, hips=(-.03, -.220, .010), turn=(5, 7, 0), chest=(2, 0, 8), head=(4, 0, -56), ru=(-2, 10, 70), lu=(0, -10, -20), jaw=.3)),
        (.54, on(yaw=116, hips=(-.03, -.220, .010), turn=(4, 3, 0), head=(4, 0, -62))),
        (.76, on(yaw=-88, hips=(.03, -.320, .020), turn=(5, -8, 0), chest=(2, 0, -8), head=(4, 0, 54), lu=(0, 10, 70), ru=(2, -10, 0), jaw=.4)),
        (.88, on(yaw=-126, hips=(.02, -.280, .010), head=(4, 0, 62), lu=(-3, 13, 62), jaw=.1)),
        (1.02, on(yaw=-130, hips=(0, -.190, 0))),
        (1.62, away)], impact=.42, second=.76)
    # He becomes the wheel: two whole turns, both arms through the enemy, and then he stands before them again.
    clip(arm, "Judgement", [
        (0, {}),
        (.34, on(GLARE, yaw=-62, hips=(0, .070, -.050), turn=(3, 0, 0), chest=(2, 0, -12), head=(8, 0, 50), ru=(-3, -12, 30), lu=(-3, 8, 20), blink=.5)),
        (.44, on(yaw=-66, hips=(0, .080, -.050))),
        (.66, on(yaw=90, hips=(0, -.200, .100), turn=(3, 6, 0), chest=(0, 0, 0), head=(6, 0, 0), ru=(4, 6, 76), lu=(4, 6, 76), blink=.1, jaw=.5)),
        (.82, on(yaw=270, hips=(0, -.320, .170), turn=(3, 0, 0))),
        (.98, on(yaw=450, hips=(0, -.340, .160), turn=(3, -4, 0))),
        (1.22, on(yaw=640, hips=(0, -.220, .060), turn=(2, 0, 0), jaw=.1, ru=(0, 0, 40), lu=(0, 0, 40))),
        (1.56, on(yaw=716, hips=(0, -.060, -.020), ru=(-3, 6, 10), lu=(-3, 6, 10), lw=(-6, 0), rw=(-6, 0), blink=.16, brow=-1.9, head=(9, 0, 0))),
        (1.96, on(away, yaw=720))], impact=.66, second=.82, third=.98)


def graces(arm):
    # Something good has reached him. He gathers, rises, and the light comes out of his eyes.
    clip(arm, "Zeal", [
        (0, {}),
        (.30, on(hips=(0, .010, -.070), neck=(12, 0, 0), head=(17, 0, 0), blink=.85, brow=-1.0, chest=(4, 0, 0), lu=(-5, 4, 0), ru=(-5, 4, 0), lw=(-6, 0), rw=(-6, 0), lg="hook", rg="hook")),
        (.44, on(hips=(0, .012, -.080), blink=1)),
        (.68, on(hips=(0, -.060, .170), chest=(-6, 0, 0), spine=(-3, 0, 0), neck=(3, 0, 0), head=(11, 0, 0), blink=0, brow=-1.9, gaze=(0, 0), lu=(6, -3, 46), ru=(6, -3, 46), lw=(5, -4), rw=(5, -4), lg="spread", rg="spread", ls=9, rs=9, gust=(0, .35, .95))),
        (1.50, on(hips=(0, -.070, .190), head=(13, 0, 0), gust=(0, .25, .70))),
        (2.30, {})], overlay=tremble(.66, 1.6, .45), lit=.52, full=.68, fade=1.6)


CARDS = {"enforce": "Scythe", "cleanse": "Backhand", "repent": "Hammer", "judgement": "Judgement"}


def all_clips(arm, notes=None):
    T.finish(CARDS, notes, (base_clips, attacks, graces), arm)
    if notes:  # His robe reaches below the plane of John's feet: see dress.stand.
        import json
        out = json.loads(notes.read_text(encoding="utf8"))
        notes.write_text(json.dumps({**out, "floor": -1.5}, indent=2), encoding="utf8")
