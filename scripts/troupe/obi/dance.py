"""Dance Through as a low sword dance: a deep crouch, his left fist on his hip, and the lit saber sweeping wide.

Dance_Through is the attack. Dance_Step holds two squares of the walk that follows: two cuts, then one whole low turn.
The board moves him 1.92 m at an even speed for each, so his feet are written as places on the board and stay there.
"""
import math

import numpy as np
from mathutils import Matrix, Quaternion, Vector

import stage as T
from animate import blinks, layers
from kit import ramp
from stage import A, E, on

STEP = 25 / 24                 # Seconds for one square, as on the board.
SQUARE = 1.92 / 1.0248         # Metres for one square, before the game scales him.
PACE = SQUARE / 3              # Three footfalls for each square.
# His fist on his hip, where the belt runs: wrist, direction of the fingers, palm, elbow. They follow his trunk.
WAIST = dict(at=(.262, .018, 1.205), f=(-.62, -.52, -.58), p=(-.10, .70, -.70), e=(1, .30, .25))

WHIP = .75                     # The most a panel of his coat may swing within one frame.
FOLD = 1.45                     # And it does not fold back on itself further than this.
NEAREST = math.radians(44)    # A fist cannot point the blade closer to the line of the forearm than this.
for book in (A.STANCE, E.REST):
    book.update(waist=0, wrist=0, blade=(-.2, -.7, .7))


def sword(at, blade, e=(-.7, .8, -.3)):
    """The right wrist at `at`, the blade along `blade`. The hand turns with the forearm by itself."""
    return dict(rh=at, blade=blade, re=e, rg="grip", rs=0, wrist=1)


class Dancer(T.Actor):
    def arm(self, s, side, sign, p, carry, D, pos, place):
        k = float(p["waist"]) if s == "l" else 0
        if k > 0:
            trunk = D["Spine"]
            p = dict(p)
            goal = np.array(pos["Spine"] + trunk @ (Vector(WAIST["at"]) - self.head["Spine"]) - carry)
            for key, aim in (("lh", goal), ("lf", trunk @ Vector(WAIST["f"])), ("lp", trunk @ Vector(WAIST["p"])), ("le", trunk @ Vector(WAIST["e"]))):
                p[key] = np.array(p[key], float) * (1 - k) + np.array(aim, float) * k
        k = float(p["wrist"]) if s == "r" else 0
        if k > 0:
            turned = dict(self.turned)
            blade = Matrix.Rotation(math.radians(float(p["yaw"])), 3, "Z") @ Vector(p["blade"]).normalized()
            p = dict(p)
            for _ in range(2):
                self.turned = dict(turned)
                super().arm(s, side, sign, p, carry, D, pos, place)
                fore = (D["RightForeArm"] @ self.axis["RightForeArm"]).normalized()
                off = blade - fore * blade.dot(fore)
                up = blade if fore.angle(blade) > NEAREST else (fore * math.cos(NEAREST) + off.normalized() * math.sin(NEAREST))
                fingers = (fore - up * fore.dot(up)).normalized()
                f, palm = (np.array(p["_rf"] if "_rf" in p else p["rf"], float), np.array(p["_rp"] if "_rp" in p else p["rp"], float))
                p["_rf"], p["_rp"] = f, palm
                p["rf"], p["rp"] = f * (1 - k) + np.array(fingers) * k, palm * (1 - k) + np.array(up.cross(fingers)) * k
            self.turned = turned
        super().arm(s, side, sign, p, carry, D, pos, place)

    def reset(self):
        super().reset()
        self.lay = {}

    def press(self, D, pos):
        """The coat swings out as he stops turning, but no panel of it folds flat on itself or flips over within one frame."""
        super().press(D, pos)
        for n in self.bones[1:]:
            q = self.parent[n]
            pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
            lean = D[q].inverted() @ D[n]
            lean = lean if lean.w >= 0 else -lean
            if n[-1] == "B" and lean.angle > FOLD:
                lean = Quaternion().slerp(lean, FOLD / lean.angle)
            was = self.lay.get(n)
            if was is not None:
                lean = lean if lean.dot(was) >= 0 else -lean
                most = lean.rotation_difference(was).angle
                if most > WHIP:
                    lean = was.slerp(lean, WHIP / most)
            self.lay[n] = lean
            D[n] = D[q] @ lean
            self.tip[n] = pos[n] + D[n] @ self.axis[n]


def planted(feet, travel):
    """Feet as places on the board. `feet[s]` lists (from, until, side, ahead, way, way at the end, heel, heel at the end); in between he steps.

    A foot turns on its ball. The place is that of the ankle when he sets it down, or when he leaves if a ninth value says so.
    """
    def ankle(s, span, way):
        ball = np.array(E.R.F.JOINTS[("Left" if s == "l" else "Right") + "Foot"][1]) - np.array(E.R.F.JOINTS[("Left" if s == "l" else "Right") + "Foot"][0])
        turn = lambda d: np.array((ball[0] * math.cos(math.radians(d)) - ball[1] * math.sin(math.radians(d)), ball[0] * math.sin(math.radians(d)) + ball[1] * math.cos(math.radians(d))))
        x, y = np.array((span[2], -span[3])) + turn(span[5] if len(span) > 8 else span[4]) - turn(way)
        return x, -y

    def apply(p, t):
        yaw = math.radians(float(p["yaw"]))
        for s, spans in feet.items():
            i = next((n for n, span in enumerate(spans) if t <= span[1]), len(spans) - 1)
            a, b, _, _, w0, w1, h0, h1 = spans[i][:8]
            lift = 0
            if t < a:  # On his way there.
                was = spans[i - 1]
                k = (t - was[1]) / (a - was[1])
                e = float(ramp(k, 0, 1))
                way, heel = was[5] + (w0 - was[5]) * e, was[7] * (1 - e) + h0 * e + 16 * math.sin(math.pi * k)
                (x, y), (x2, y2) = ankle(s, was, was[5]), ankle(s, spans[i], w0)
                x, y, lift = x + (x2 - x) * e, y + (y2 - y) * e, .075 * math.sin(math.pi * k)
            else:
                e = float(ramp(min(1, (t - a) / max(b - a, 1e-6)), 0, 1))
                way, heel = w0 + (w1 - w0) * e, h0 + (h1 - h0) * e
                x, y = ankle(s, spans[i], way)
            ahead = -(y - travel(t))
            p[s + "t"] = np.array((x * math.cos(yaw) + ahead * math.sin(yaw), -x * math.sin(yaw) + ahead * math.cos(yaw), .108 + lift))
            p[s + "a"] = np.array((heel, way - math.degrees(yaw)))
    return apply


def sway(depth):
    """He rides a little lower as his weight comes onto each foot."""
    def apply(p, t):
        p["hips"] = p["hips"] + np.array((0, 0, -depth * math.sin(math.pi * 3 * t / STEP) ** 2))
    return apply


LOW = dict(blink=.02, brow=-1, waist=1, lg="fist", ls=0)
# The picture to remember: sunk over his left leg, the saber arm far out and the blade pointing at the floor.
OPEN = on(LOW, hips=(0, .010, -.520), turn=(15, 0, -38), spine=(7, 0, -6), chest=(4, 0, -8), head=(-16, 0, 48), lk=(.50, 0, 0), rk=(-.55, 0, 0),
          **sword((-.900, .150, 1.740), (-.66, .00, -.75), (-.1, .9, .2)))
# Wound up to his left, ready to whirl.
SHUT = on(LOW, hips=(0, .000, -.520), turn=(15, 0, 34), spine=(7, 0, 7), chest=(4, 0, 12), head=(-16, 0, -44), lk=(.55, 0, 0), rk=(-.50, 0, 0),
          **sword((.200, -.500, 1.370), (.88, -.34, .30), (-.8, .2, -.5)))


def dance(arm, clip):
    """Both clips. `clip` is the one of act.py, which also shows the hilt on his belt or in his hand."""
    usual, E.Actor = E.Actor, Dancer
    lit = [[0, "hand"]]
    s = STEP
    clip(arm, "Dance_Through", [
        (0, {}),
        # He sinks, the left fist goes to his hip, the right hand finds the hilt.
        (.20, on(hips=(0, .020, -.220), turn=(8, 0, 10), chest=(3, 0, 6), head=(-6, 0, -8), waist=.5, lg="fist", ls=0, lt=(.140, -.190, .108), rt=(-.150, .200, .108), la=(0, 4), ra=(14, -34), rh=(-.190, -.250, 1.240), rf=(.45, -.45, -.75), rp=(.70, .10, .30), rg="grip", rs=0, wrist=0, blade=(-.5, -.5, .7), **E.FACE)),
        (.44, on(LOW, hips=(0, .050, -.460), turn=(10, 0, -26), spine=(6, 0, -5), chest=(3, 0, -12), head=(-12, 0, 42), lt=(.130, -.330, .108), rt=(-.170, .310, .108), la=(0, 2), ra=(22, -44), lk=(.50, 0, 0), rk=(-.55, 0, 0),
                 **sword((-.420, .060, 1.560), (-.42, .40, .80), (-.5, .8, .3)))),
        (.66, on(**sword((-.560, .100, 1.600), (-.62, .55, .55), (-.4, .8, .3)), hips=(0, .070, -.500))),
        # One step in under the guard, and the first wide cut.
        (.84, on(hips=(0, -.060, -.560), turn=(17, 0, 4), spine=(8, 0, 4), chest=(5, 0, 6), head=(-20, 0, -4), rt=(-.150, -.380, .108), ra=(0, 2), lt=(.165, .280, .108), la=(20, 40), lk=(.55, 0, 0), rk=(-.50, 0, 0),
                 **sword((-.120, -.620, 1.290), (-.42, -.90, .06), (-.8, .4, -.2)))),
        (1.00, on(SHUT, rt=(-.150, -.380, .108), ra=(0, 2), lt=(.165, .280, .108), la=(20, 40))),
        # And back the other way as he draws the left foot through, into the stance from which the dance starts.
        (1.22, on(hips=(0, -.010, -.540), turn=(13, 0, 0), chest=(4, 0, 0), head=(-18, 0, 0), lt=(.150, -.020, .150), la=(10, 10), ra=(4, -14),
                  **sword((-.100, -.620, 1.330), (.40, -.91, .10), (-.8, .4, -.2)))),
        (1.32, on(turn=(15, 0, -20), head=(-16, 0, 24), **sword((-.620, -.480, 1.440), (-.38, -.92, -.10), (-.7, .6, .1)))),
        (1.44, on(OPEN, lt=(.155, -.312, .108), la=(0, 2), rt=(-.165, .312, .108), ra=(24, -40))),
        (1.62, on(hips=(0, .012, -.528))),
        (1.92, on(hips=(0, .012, -.260), turn=(7, 0, -16), chest=(2, 0, -4), head=(-4, 0, 20), waist=.8, **sword((-.420, -.330, 1.420), (-.35, -.35, .87), (-.6, .8, -.2)))),
        # Alone he stands up again; on the board the dance goes on from here.
        (2.30, on({k: E.REST[k] for k in ("hips", "turn", "spine", "chest", "head", "lh", "lf", "lp", "le", "lg", "ls", "rh", "rf", "rp", "re", "rg", "rs", "lt", "rt", "la", "ra", "lk", "rk", "waist", "wrist", "blade", "blink", "brow")}))],
         step=1, overlay=layers(T.steps((.20, .40, "l", .05), (.68, .84, "r", .07), (1.04, 1.20, "l", .03), (1.24, 1.42, "l", .05), (1.74, 1.98, "l", .05), (1.90, 2.16, "r", .05)), blinks(1.9)),
         saber=[[0, "belt"], [.30, "hand"], [2.06, "belt"]], blade=[.40, 1.96], lit=.40, release=.84, dance=1.50)

    third = s / 3
    keys = [
        (0, OPEN),
        # First square: a flat cut from right to left ...
        (.16 * s, on(hips=(0, .0, -.545), turn=(16, 0, -24), chest=(4, 0, -12), head=(-18, 0, 40), **sword((-.520, -.200, 1.330), (-.90, -.40, -.10), (-.6, .7, .3)))),
        (.30 * s, on(hips=(0, -.02, -.565), turn=(17, 0, 2), spine=(8, 0, 2), chest=(5, 0, 2), head=(-20, 0, 0), **sword((-.100, -.640, 1.250), (-.40, -.91, -.02), (-.8, .4, -.2)))),
        (.41 * s, on(turn=(13, 0, 22), chest=(4, 0, 10), head=(-18, 0, -28), **sword((.190, -.520, 1.380), (.50, -.72, .48), (-.8, .2, -.5)))),
        # ... the blade goes round over his hood ...
        (.50 * s, on(hips=(0, -.005, -.535), turn=(12, 0, 20), chest=(3, 0, 8), head=(-16, 0, -20), **sword((.130, -.540, 1.860), (.55, -.28, .79), (-.9, .1, -.3)))),
        (.59 * s, on(hips=(0, .0, -.520), turn=(12, 0, 10), chest=(2, 0, 2), head=(-14, 0, -6), **sword((-.080, -.450, 2.320), (.40, .30, .87), (-1, .1, -.1)))),
        (.69 * s, on(turn=(10, 0, -6), spine=(6, 0, -3), chest=(1, 0, -8), head=(-14, 0, 12), **sword((-.440, -.260, 2.200), (-.50, .50, .71), (-.9, .4, -.1)))),
        # ... and comes down across.
        (.82 * s, on(hips=(0, -.02, -.560), turn=(17, 0, 14), spine=(8, 0, 4), chest=(5, 0, 4), head=(-19, 0, -14), **sword((-.100, -.640, 1.480), (-.34, -.80, .48), (-.8, .4, -.2)))),
        (s, SHUT),
        # Second square: he unwinds to the right, once all the way round, with the blade at knee height.
        (s + .14 * s, on(yaw=-34, hips=(0, .0, -.565), turn=(16, 0, 18), chest=(4, 0, 4), head=(-18, 0, -18), **sword((.020, -.600, 1.290), (.50, -.86, .02), (-.8, .3, -.2)))),
        (s + .33 * s, on(yaw=-112, hips=(0, .0, -.560), turn=(16, 0, -6), spine=(7, 0, -4), chest=(4, 0, -6), head=(-18, 0, -34), **sword((-.680, -.440, 1.440), (-.45, -.88, -.06), (-.6, .7, .1)))),
        (s + .60 * s, on(yaw=-246, turn=(13, 0, -12), head=(-18, 0, -40), **sword((-.880, -.120, 1.480), (-.60, -.78, -.16), (-.3, .9, .1)))),
        (s + .84 * s, on(yaw=-338, hips=(0, .0, -.560), turn=(15, 0, -26), chest=(4, 0, -8), head=(-16, 0, 20), **sword((-.900, .020, 1.650), (-.62, -.55, -.56), (-.2, .9, .2)))),
        (2 * s, on(OPEN, yaw=-360))]
    a, b = PACE / 2, PACE
    feet = {}
    feet["r"] = [(0, .02, -.165, -a, -40, -40, 24, 30), (third, 2 * third, -.150, a + b, 2, -14, 0, 24), (s, s + third, -.150, a + 3 * b, 0, -70, 0, 20),
                 (s + 2 * third, 2 * s, -.165, a + 5 * b, -290, -400, 6, 24, "end")]
    feet["l"] = [(0, third, .155, a, 2, 24, 0, 26), (2 * third, s + .02, .165, a + 2 * b, 6, 40, 0, 24), (s + third, s + 2 * third, .030, a + 4 * b, -100, -236, 4, 22),
                 (2 * s, 2 * s, .155, a + 6 * b, -358, -358, 0, 0)]
    clip(arm, "Dance_Step", keys, step=1, overlay=layers(planted(feet, lambda t: SQUARE * t / s), sway(.018)), saber=lit, blade=[0, 2 * s], travel=round(SQUARE, 4))
    E.Actor = usual
