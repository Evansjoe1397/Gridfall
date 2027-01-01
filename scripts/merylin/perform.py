"""Merylin's own performances: sword work, stargazing, a waltz and a proud walk.

The solver, cloth simulation and clip baking come from scripts/kazka/animate.py. This module adds
a grip frame for her blades, a left hand that can follow the hilt, a turning stage and the hat.

Blade impacts match src/merylinWeapons.ts: Sting .25 s, Moonlight 1.125 s, the others 28/24 s.
"""
import math
import sys

import numpy as np
from mathutils import Matrix, Vector

import animate as A
import figure as F
import form
from animate import blinks, breathe, glances, layers, speech
from kit import ramp, tau, unit, vec

HIT, WAVE, JAB = 28 / 24, 26 / 24, 6 / 24
UP = vec(0, 0, 1)
LIMBS = [s + k for s in "lr" for k in "hfpet"]
A.HANDS.update(hold=(38, 47, 50, 53, 57), hip=(10, 26, 30, 34, 38), cast=(-10, 4, 16, 30, 40))
A.STANCE.clear()
A.STANCE.update(
    hips=(.012, 0, 0), turn=(0, 1.5, 3), spine=(-1, -1, 0), chest=(-1, -1, -3), neck=(0, 0, 0), head=(1, 1, -2), blink=.10, jaw=0, gaze=(0, 0),
    lh=(.262, -.010, 1.330), lf=(-.42, -.86, -.30), lp=(-.86, .30, .20), le=(1, .55, -.1), lg="hip",
    rh=(-.268, -.090, 1.275), rf=(.02, -.30, -.95), rp=(1, -.15, .05), re=(-.75, .60, -.3), rg="soft",
    lt=(.105, -.045, .115), rt=(-.092, .035, .115), lk=(.10, 0, 0), rk=(-.06, 0, 0),
    yaw=0, duo=0,  # Turns the whole pose about the vertical; draws the left hand to the hilt.
)


def grip(at, blade, reach=(0, -1, 0), **more):
    """The sword hand at `at`, its blade along `blade` and its knuckles toward `reach`."""
    b, f = unit(vec(*blade)), vec(*reach)
    f = unit(f - b * f.dot(b))
    return dict(rh=at, rf=tuple(f), rp=tuple(np.cross(b, f)), rg="hold", **more)


class Swordswoman(A.Puppet):
    """Kazka's solver, plus a hat with weight, a grip and an open coat."""

    def __init__(self):
        super().__init__()
        self.soft["HatTip1"], self.soft["HatTip2"] = (150, 9, 1), (95, 6.5, 1)
        self.hilt = self.head["Grip"] - self.head["RightHand"]
        self.reset()

    def gown(self):
        """The coat is open at the front, so only its real cloth and the tabard meet the legs."""
        a, t = (v.ravel() for v in np.meshgrid(np.linspace(0, tau, 40, endpoint=False), np.linspace(.22, 1, 14), indexing="ij"))
        z = 1.345 - 1.29 * t
        keep = np.minimum(a, tau - a) > form_gap(t)
        a, z = a[keep], z[keep]
        rx, ry, shift = form.skirt_profile(z)
        coat = np.stack([(rx * .93 - .012) * np.sin(a), shift - (ry * .93 - .012) * np.cos(a), z], -1)
        v, u = (q.ravel() for q in np.meshgrid(np.linspace(.25, 1, 10), np.linspace(-1, 1, 5), indexing="ij"))
        tz = 1.330 - .800 * v
        _, ty, tshift = form.skirt_profile(tz)
        panel = np.stack([(.070 + .042 * v) * u, tshift - np.minimum(ty * .90, .125 + .16 * v) - .010, tz], -1)
        cloth = np.concatenate([coat, panel])
        hang = {{"Hips": "Hips", "A": "Skirt0A", "B": "Skirt0B"}[k]: q for k, q in F.chain(tz, [("Hips", 1.24), ("A", .86), ("B", .50)]).items()}
        weights = np.concatenate([F.skirt_weights(coat), F.blend(len(tz), **hang)])
        self.bones = ["Hips"] + [f"Skirt{i}{part}" for i in range(F.SKIRT_ANGLES) for part in "AB"]
        self.share = np.stack([weights[:, F.BONES.index(n)] for n in self.bones])
        self.cloth = np.stack([cloth - np.array(self.head[n]) for n in self.bones])
        front = np.tile((0., -1, 0), (len(tz), 1))
        self.outward = np.concatenate([np.stack([np.sin(a), -np.cos(a), 0 * a], -1), front])
        # The coat is tailored close over her thighs: only movement beyond that fit may push it.
        centres, radii = [], []
        for side in ("Left", "Right"):
            for q, r0, r1 in ((f"{side}UpLeg", .080, .052), (f"{side}Leg", .052, .034), (f"{side}Foot", .034, .020)):
                for k in np.linspace(0, 1, 9):
                    centres.append(self.head[q] + self.axis[q] * float(k))
                    radii.append(r0 + (r1 - r0) * k + .020)
        reach = np.array(centres)[None] - cloth[:, None]
        along = np.einsum("pck,pk->pc", reach, self.outward)
        across = np.maximum(np.array(radii) ** 2 - (reach ** 2).sum(-1) + along ** 2, 0)
        fit = np.where(across > 0, along + np.sqrt(across), 0).max(1).clip(0, .20)
        self.cloth = self.cloth + (self.outward * fit[:, None])[None]
        self.lever = np.stack([np.clip((self.head[n].z - cloth[:, 2]) / max(.01, -self.axis[n].z), .35, 1.2) for n in self.bones])

    def follow_hilt(self, p):
        """Close the left hand around the end of the grip, thumb toward the guard."""
        k = float(np.clip(p["duo"], 0, 1))
        if k <= 0:
            return
        f = unit(np.array(p["rf"], float))
        n = np.array(p["rp"], float)
        n = unit(n - f * n.dot(f))
        blade = np.cross(f, n)
        down = Vector((0, 0, -1))
        right = A.frame(f, n) @ A.frame(self.axis["RightForeArm"].normalized(), down).inverted()
        pommel = np.array(p["rh"], float) + np.array(right @ self.hilt) - blade * .105
        reach = pommel - np.array(self.head["LeftArm"])
        lf = unit(reach - blade * reach.dot(blade))
        lp = np.cross(lf, blade)
        left = A.frame(lf, lp) @ A.frame(self.axis["LeftForeArm"].normalized(), down).inverted()
        wrist = pommel - np.array(left @ Vector((-self.hilt.x, self.hilt.y, self.hilt.z)))
        for name, target in (("lh", wrist), ("lf", lf), ("lp", lp), ("lg", np.array(A.HANDS["hold"], float))):
            p[name] = np.array(p[name], float) * (1 - k) + target * k

    def pose(self, p, dt, wind, extra):
        p = dict(p)
        self.follow_hilt(p)
        turn = np.array(Matrix.Rotation(math.radians(float(p["yaw"])), 3, "Z"))
        for name in LIMBS:
            p[name] = turn @ np.array(p[name], float)
        for s in "lr":  # Feet, hands and knees are set on a stage that turns with her.
            p[s + "k"] = np.array(p[s + "k"], float)
        p["hips"] = turn @ np.array(p["hips"], float)
        p["turn"] = np.array(p["turn"], float) + (0, 0, float(p["yaw"]))
        D, pos = super().pose(p, dt, wind, extra)
        D["Grip"] = D["RightHand"]
        pos["Grip"] = pos["RightHand"] + D["RightHand"] @ self.hilt
        return D, pos


    def collide(self, n, tip, pos, D):
        if not n.startswith("Skirt"):
            return super().collide(n, tip, pos, D)
        # The coat hangs close; pressing against the legs is resolved on the cloth itself.
        d = tip - pos[n]
        floor = .050 + .070 * math.hypot(d.x, d.y) / max(d.length, 1e-6)
        return Vector((tip.x, tip.y, max(tip.z, floor)))


def form_gap(t):
    import wear
    return wear.coat_gap(np.asarray(t, float)) + .06


A.Puppet = Swordswoman


ONLY = next((a.split("=")[1].split(",") for a in sys.argv if a.startswith("--clips=")), None)


def bake(arm, name, keys, *args, **options):
    """Refuse poses whose wrist would tumble between two keys."""
    if ONLY and name not in ONLY:
        return
    track = A.Track(keys, bool(args and args[0]))
    for t in np.arange(0, keys[-1][0], 1 / 30):
        p = track.at(t)
        for s in "lr":
            f, n = np.array(p[s + "f"]), np.array(p[s + "p"])
            size = min(np.linalg.norm(f), np.linalg.norm(np.cross(unit(f), n)))
            if size < .16:
                print("  tumbling wrist", name, s, round(float(t), 2), round(float(size), 2))
    A.bake(arm, name, keys, *args, **options)


def stride(period, reach, height, bob, crouch, sway, stance, rise, arms, heel=.05, width=.072):
    """Heel-to-toe steps. A planted foot travels 2 * reach in stance * period; src/merylinRig.ts moves her at that speed."""
    def apply(p, t):
        ph = t / period
        for s, offset, sign in (("l", 0, 1), ("r", .5, -1)):
            u = (ph + offset) % 1
            if u < stance:
                k = u / stance
                y, z = -reach + 2 * reach * k, heel * float(ramp(k, .62, 1)) ** 1.5
            else:
                k = (u - stance) / (1 - stance)
                e = k * k * (3 - 2 * k)
                y, z = reach - 2 * reach * e, heel * (1 - k) ** 2 + height * math.sin(math.pi * k ** .8)
            p[s + "t"] = np.array((sign * width, .015 + y, .115 + z))
            swing = arms[0 if s == "l" else 1] * math.cos(tau * (ph + offset))
            p[s + "h"] = p[s + "h"] + np.array((0, swing, .25 * abs(swing)))
        p["hips"] = p["hips"] + np.array((sway * .014 * math.sin(tau * ph + .6), 0, -crouch + bob * math.cos(2 * tau * ph + rise)))
        p["turn"] = p["turn"] + np.array((0, 2.2 * sway * math.sin(tau * ph + .6), 6 * math.cos(tau * ph)))
        p["chest"] = p["chest"] + np.array((0, -1.6 * sway * math.sin(tau * ph + .6), -9 * math.cos(tau * ph)))
        p["head"] = p["head"] + np.array((-1.0 * math.cos(2 * tau * ph), 0, 3 * math.cos(tau * ph)))
    return apply


def steps(*spans):
    """Lift each foot in turn while she pivots: (start, end, side)."""
    def apply(p, t):
        for a, b, s in spans:
            if a < t < b:
                p[s + "t"] = p[s + "t"] + np.array((0, 0, .055 * math.sin(math.pi * (t - a) / (b - a))))
    return apply


# At rest with a blade: point high at her sword side, the armoured hand on her hip.
WIELD = grip((-.262, -.235, 1.345), (-.34, -.20, .92), (.10, -.95, -.10), re=(-.8, .55, -.6))
GUARD = dict(turn=(0, 0, -6), chest=(0, 0, -5), head=(1, 0, 8), hips=(.010, .01, -.020), lt=(.105, -.105, .115), rt=(-.100, .090, .115))
BASE = dict(A.STANCE)


def all_clips(arm):
    READY = {**WIELD}
    bake(arm, "Idle", [
        (0, {}),
        (1.6, dict(hips=(.020, 0, -.002), turn=(0, 2.5, 4), chest=(-1, -2, -4), head=(0, 3, -9))),
        (2.7, dict(rh=(-.225, -.330, 1.500), rf=(.12, -.92, .30), rp=(.32, .25, .90), rg="cast", chest=(-1, -1, -1), head=(6, 3, -9))),
        # A small star turns above her palm.
        (3.6, dict(rh=(-.205, -.345, 1.545), rf=(.20, -.90, .38), rg="cup", head=(9, 4, -8))),
        (4.3, dict(rh=(-.225, -.340, 1.525), rf=(.08, -.92, .34), rg="fan", head=(4, 2, -7))),
        (5.3, dict(rh=(-.268, -.090, 1.275), rf=(.02, -.30, -.95), rp=(1, -.15, .05), rg="soft", hips=(.004, 0, 0), turn=(0, 0, 1), head=(0, -2, 6))),
        (6.6, dict(head=(-1, -3, 10), chest=(-1, 0, 2))),
        (8.0, {})], True, overlay=layers(lambda p, t: breathe(p, t, 4.0), blinks(.8, 2.45, 5.1, 7.0),
        glances((1.2, -9, 0), (2.5, -7, 9), (4.6, 0, 0), (5.6, 9, -1), (7.2, 0, 0))), step=2)
    bake(arm, "Idle_Wielding", [
        (0, READY),
        (1.8, dict(**grip((-.270, -.255, 1.365), (-.38, -.12, .92), (.10, -.95, -.10)), hips=(.020, 0, -.003), turn=(0, 2, 4), head=(2, 3, -12))),
        # She lowers the point across her body and lets her gauntlet pass along the flat.
        (3.2, dict(**grip((-.225, -.315, 1.330), (.50, -.52, .69), (-.10, -.80, -.55)), lh=(.120, -.400, 1.640), lf=(-.62, -.70, .32), lp=(-.45, .10, -.88), le=(1, .1, -.5), lg="cast", head=(5, -2, 4), chest=(1, 0, 0))),
        (4.3, dict(lh=(.215, -.395, 1.750), lf=(-.50, -.70, .48), head=(1, -4, 9))),
        (5.6, dict(**grip((-.268, -.225, 1.345), (-.30, -.24, .92), (.10, -.95, -.10)), lh=(.262, -.010, 1.330), lf=(-.42, -.86, -.30), lp=(-.86, .30, .20), le=(1, .55, -.1), lg="hip", head=(0, -1, 5), chest=(-1, 0, -2))),
        (8.0, READY)], True, overlay=layers(lambda p, t: breathe(p, t, 4.0), blinks(1.1, 3.0, 5.2, 7.3),
        glances((1.3, -10, -4), (2.9, 4, 6), (4.0, 9, -4), (5.3, 0, 0))), step=2)

    walk = dict(hips=(0, 0, 0), turn=(1, 0, 0), spine=(1, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), lh=(.285, -.060, 1.270), lf=(-.02, -.32, -.94), lp=(-1, -.10, .05), le=(.75, .75, -.2), lg="soft",
                rh=(-.285, -.060, 1.270), rf=(.02, -.32, -.94), rp=(1, -.10, .05), re=(-.75, .75, -.2), lk=(0, 0, 0), rk=(0, 0, 0))
    shoulder = grip((-.235, -.215, 1.460), (-.30, .50, .81), (.06, -.88, .42), re=(-.9, .35, -.5))
    armed = {**walk, **shoulder}
    pace = dict(period=.84, reach=.28, height=.060, bob=.013, crouch=.032, sway=1, stance=.56, rise=.9)
    bake(arm, "Casual_Walk", [(0, walk), (.84, {})], True, (0, .20, 0), stride(**pace, arms=(.105, .105)))
    bake(arm, "Walk_Wielding", [(0, armed), (.84, {})], True, (0, .20, 0), stride(**pace, arms=(.105, .012)))
    dash = dict(walk, turn=(8, 0, 0), spine=(6, 0, 0), chest=(5, 0, 0), neck=(-6, 0, 0), head=(-9, 0, 0), lh=(.270, -.150, 1.430), lf=(-.28, -.84, .30), lp=(-.85, .1, -.3), le=(.6, 1, -.2), lg="fist",
                rh=(-.270, -.150, 1.430), rf=(.28, -.84, .30), rp=(.85, .1, -.3), re=(-.6, 1, -.2), rg="fist")
    rush = {**dash, **grip((-.290, -.130, 1.440), (-.34, .66, .66), (.06, -.80, .50), re=(-.8, .7, -.3))}
    pace = dict(period=.56, reach=.38, height=.15, bob=.026, crouch=.075, sway=1.1, stance=.31, rise=1.26, heel=.085)
    bake(arm, "Running", [(0, dash), (.56, {})], True, (0, .50, .05), stride(**pace, arms=(.200, .200)))
    bake(arm, "Run_Wielding", [(0, rush), (.56, {})], True, (0, .50, .05), stride(**pace, arms=(.200, .030)))

    # Two fingers to the brim, a look along the horizon, a small nod.
    bake(arm, "Alert", [
        (0, {}),
        (.55, dict(rh=(-.215, -.345, 1.900), rf=(.36, -.10, .93), rp=(.52, .82, -.10), rg="pinch", re=(-1, -.1, -.6), head=(5, -4, 2), chest=(-1, 0, 4))),
        (.90, dict(rh=(-.205, -.335, 1.960), head=(9, -5, 3), blink=.5)),
        (1.35, dict(rh=(-.260, -.400, 1.900), rf=(.12, -.55, .82), rp=(.7, .55, .3), rg="open", head=(-5, 0, 10), blink=.05, chest=(-3, 0, 6), turn=(0, 0, 8))),
        (2.10, dict(rh=(-.268, -.110, 1.280), rf=(.02, -.30, -.95), rp=(1, -.15, .05), rg="soft", re=(-.75, .60, -.3), head=(-2, 1, 20), turn=(0, 0, 9))),
        (2.95, dict(head=(-2, 1, -20), turn=(0, 0, -4), chest=(-1, 0, -8))),
        (3.70, dict(BASE))], overlay=layers(blinks(1.7, 2.5, 3.4), glances((1.5, 12, 0), (2.4, -12, 0), (3.3, 0, 0))), step=2)
    # A wrist-turned wheel beside her, then the point levelled over her outstretched gauntlet.
    wheel = []
    for k in range(9):
        a = k / 8 * tau  # Up, forward, down, back and up again.
        wheel.append((.45 + k * .095, grip((-.360, -.260 - .03 * math.sin(a), 1.500 + .02 * math.cos(a)), (-.12, -math.sin(a), math.cos(a)), (.10, -math.cos(a) - .15, -math.sin(a)), re=(-1, .3, -.5))))
    bake(arm, "Alert_Wielding", [
        (0, READY),
        *[(t, dict(g, chest=(0, 0, -6), head=(2, 0, -6), turn=(0, 0, -2))) for t, g in wheel],
        (1.75, dict(**grip((-.330, -.060, 1.700), (.22, -.97, .04), (-.55, -.20, .80), re=(-1, .4, -.1)), lh=(.180, -.510, 1.660), lf=(.05, -.98, .15), lp=(.1, -.15, -1), le=(1, .1, -.4), lg="cast",
                    chest=(1, 0, -16), spine=(1, 0, -4), turn=(0, 0, -10), head=(2, 0, 26), hips=(-.005, .035, -.060), lt=(.110, -.180, .115), rt=(-.120, .150, .115))),
        (2.55, dict(hips=(-.005, .030, -.066), head=(1, 0, 27))),
        (3.40, {**BASE, **READY})], overlay=layers(blinks(.3, 2.9), glances((.5, -12, 0), (1.5, 0, 0))), step=2)

    # Stargazing: she draws a bright line across the sky and opens her arms to it.
    bake(arm, "Stargazing", [
        (0, {}),
        (.70, dict(rh=(-.120, -.360, 1.560), rf=(.30, -.88, .30), rp=(.2, .2, -1), rg="point", re=(-1, .2, -.5), head=(3, 0, -4), lh=(.262, -.030, 1.330))),
        (1.30, dict(rh=(-.340, -.330, 1.930), rf=(-.10, -.50, .86), rp=(.35, -.80, -.45), head=(-9, 2, -12), chest=(-4, 0, -6), spine=(-2, 0, 0))),
        (1.75, dict(rh=(-.255, -.390, 1.980), rf=(.12, -.55, .82), head=(-10, 0, -7))),
        (2.20, dict(rh=(-.130, -.440, 1.900), rf=(.25, -.70, .66), head=(-9, -2, -1))),
        (2.60, dict(rh=(.010, -.450, 1.950), rf=(.35, -.62, .70), head=(-10, -4, 6), chest=(-4, 0, 6))),
        (3.05, dict(rh=(.120, -.420, 1.860), rf=(.50, -.65, .55), head=(-9, -5, 10), chest=(-3, 0, 10))),
        (3.80, dict(rh=(-.500, -.180, 1.800), rf=(-.72, -.38, .58), rp=(.40, -.55, .72), rg="fan", lh=(.500, -.180, 1.780), lf=(.72, -.38, .58), lp=(-.40, -.55, .72), le=(.7, .6, -.8), lg="fan", re=(-.7, .6, -.8),
                    chest=(-9, 0, 0), spine=(-4, 0, 0), head=(-13, 0, 0), turn=(0, 0, 0), hips=(0, -.010, .012))),
        (4.80, dict(rh=(-.530, -.150, 1.840), lh=(.530, -.150, 1.820), head=(-15, 3, -5))),
        (5.70, dict(rh=(-.110, -.300, 1.560), rf=(.62, -.62, .30), rp=(.10, .55, .80), rg="soft", lh=(.100, -.285, 1.525), lf=(-.62, -.62, .30), lp=(-.10, .55, .80), lg="soft", chest=(1, 0, 0), spine=(1, 0, 0), head=(10, 0, 0), hips=(0, 0, -.006), blink=.75)),
        (6.80, dict(BASE))], overlay=layers(blinks(.5, 3.4, 6.3), glances((.9, -6, -6), (1.7, 0, -9), (2.4, 8, -8), (3.5, 0, -8), (5.2, 0, 0))), step=2)
    # Moonlit waltz: a sway to each side, a full turn with the coat flying, and a curtsey.
    left_out = dict(lh=(.500, -.200, 1.620), lf=(.80, -.50, .20), lp=(-.1, .2, 1), le=(.7, .6, -.8), lg="open")
    right_in = dict(rh=(-.120, -.320, 1.520), rf=(.70, -.60, .15), rp=(.1, .3, 1), re=(-.9, .2, -.5), rg="soft")
    right_out = dict(rh=(-.500, -.200, 1.620), rf=(-.80, -.50, .20), rp=(.1, .2, 1), re=(-.7, .6, -.8), rg="open")
    left_in = dict(lh=(.120, -.320, 1.500), lf=(-.70, -.60, .15), lp=(-.1, .3, 1), le=(.9, .2, -.5), lg="soft")
    bake(arm, "Moon_Waltz", [
        (0, {}),
        (.70, dict(left_out, **right_in, hips=(.065, 0, -.020), turn=(0, 3, 12), chest=(-2, -4, 6), head=(-2, -5, 14), lt=(.160, -.020, .115), rt=(-.080, .020, .125))),
        (1.40, dict(left_in, **right_out, hips=(-.065, 0, -.020), turn=(0, -3, -12), chest=(-2, 4, -6), head=(-2, 5, -14), lt=(.080, .020, .125), rt=(-.160, -.020, .115))),
        (2.00, dict(left_out, **right_in, hips=(.040, 0, -.030), turn=(0, 1, 0), chest=(-1, 0, -14), head=(0, 0, 4), yaw=-14, lt=(.090, -.030, .115), rt=(-.090, .030, .115))),
        (2.45, dict(hips=(0, 0, .030), yaw=95, chest=(-3, 0, 6), lh=(.460, -.240, 1.700), rh=(-.460, -.240, 1.700), rf=(-.70, -.60, .36), rp=(.1, .2, 1), rg="open", re=(-.7, .6, -.8), lt=(.050, -.020, .160), rt=(-.045, .020, .160))),
        (2.95, dict(yaw=280, lh=(.300, -.330, 1.760), rh=(-.300, -.330, 1.760))),
        (3.45, dict(yaw=368, hips=(0, 0, -.004), chest=(-2, 0, 2), lt=(.090, -.040, .115), rt=(-.090, .040, .115), head=(-4, 0, -4), **{k: v for k, v in left_out.items()}, **{k: v for k, v in right_out.items() if k != "rg"})),
        (4.15, dict(yaw=360, hips=(0, .030, -.105), spine=(9, 0, 0), chest=(6, 0, 0), head=(12, 0, 3), blink=.6, lh=(.430, -.140, 1.330), lf=(.62, -.50, -.60), lp=(.55, .1, .8), rh=(-.110, -.290, 1.560), rf=(.75, -.50, .10), rp=(.1, .5, .8), rg="soft",
                    lt=(.110, -.090, .115), rt=(-.140, .230, .150))),
        (4.60, dict(hips=(0, .030, -.100))),
        (5.40, dict(BASE, yaw=360))], overlay=layers(steps((.35, .70, "l"), (1.05, 1.40, "r"), (1.70, 2.00, "l"), (2.10, 2.40, "r"), (2.40, 2.70, "l"), (2.70, 3.00, "r"), (3.00, 3.35, "l"), (3.75, 4.10, "r"), (4.75, 5.20, "r")),
        blinks(1.0, 3.3, 5.0), glances((.4, 8, 0), (1.1, -8, 0), (1.8, 0, 0))), step=2)

    lunge = dict(hips=(0, -.110, -.085), lt=(.105, -.300, .115), rt=(-.110, .230, .150), turn=(4, 0, 4))
    home = {**BASE, **READY}
    # Frostmourne: both hands on the hilt, up beside the hat, and straight through.
    bake(arm, "Attack_Frostmourne", [
        (0, READY),
        (.34, dict(**grip((-.200, -.300, 1.300), (-.42, -.70, .57), (.25, -.80, -.55)), duo=1, chest=(3, 0, -8), head=(3, 0, 6), hips=(0, .010, -.030))),
        (.74, dict(**grip((-.260, -.150, 1.820), (-.30, .42, .86), (.10, -.82, .50), re=(-1, .1, -.2)), le=(.5, -.4, -.9), chest=(-7, 0, -22), spine=(-4, 0, -6), head=(0, 0, 24), hips=(-.030, .060, -.020), turn=(0, 0, -10), lt=(.110, -.120, .150), rt=(-.110, .100, .115))),
        (.92, dict(**grip((-.255, -.130, 1.855), (-.26, .56, .79), (.10, -.76, .60), re=(-1, .1, -.2)), hips=(-.030, .068, -.018))),
        (1.06, dict(**grip((-.130, -.380, 1.800), (-.08, -.52, .85), (.05, -.86, -.45), re=(-1, .1, -.4)), chest=(4, 0, -2), spine=(4, 0, 0), head=(-4, 0, 4), hips=(-.010, -.050, -.050), lt=(.105, -.280, .140))),
        (HIT, dict(**grip((-.040, -.460, 1.480), (.02, -.98, -.10), (.02, -.15, -.98), re=(-1, .2, -.5)), chest=(9, 0, 10), spine=(10, 0, 3), head=(-9, 0, -8), **lunge)),
        (1.34, dict(**grip((.070, -.390, 1.260), (.26, -.80, -.54), (.05, .50, -.86), re=(-1, .2, -.5)), chest=(12, 0, 17), spine=(14, 0, 4), hips=(0, -.120, -.110))),
        (1.52, dict(hips=(0, -.115, -.105))),
        (1.90, dict(**grip((-.180, -.320, 1.330), (-.15, -.72, .66), (.10, -.80, -.50)), duo=.35, chest=(3, 0, 0), spine=(3, 0, 0), head=(0, 0, 0), hips=(0, -.030, -.030), turn=(0, 0, 0), lt=(.105, -.120, .150), rt=(-.100, .090, .115))),
        (2.25, home)], overlay=layers(blinks(.10, 1.95), speech((.98, 1.34))))
    # Sting: a fencer's lunge.
    bake(arm, "Attack_Sting", [
        (0, READY),
        (.11, dict(**grip((-.265, -.120, 1.560), (-.05, -.96, .26), (.05, -.20, -.98), re=(-.9, .7, 0)), chest=(0, 0, -14), head=(0, 0, 12), hips=(0, .030, -.030), rt=(-.095, -.060, .160))),
        (JAB, dict(**grip((-.075, -.540, 1.690), (.02, -.99, .02), (.15, -.12, -.98), re=(-.8, .1, -.8)), chest=(5, 0, 24), spine=(7, 0, 6), head=(-6, 0, -22), hips=(0, -.170, -.105), rt=(-.100, -.370, .115), lt=(.110, .250, .150), lh=(.420, .150, 1.610), lf=(.55, .55, .60), lp=(.2, -.8, .4), lg="open", le=(.6, .6, -.6))),
        (.40, dict(rh=(-.070, -.545, 1.685), hips=(0, -.178, -.112))),
        (.66, dict(**grip((-.230, -.300, 1.480), (-.25, -.62, .75), (.10, -.90, -.40)), chest=(1, 0, 4), spine=(1, 0, 0), head=(0, 0, -2), hips=(0, -.050, -.040), rt=(-.095, -.120, .150), lt=(.105, .060, .115), lh=(.300, -.010, 1.400), lf=(-.10, -.90, .10), lp=(-.8, .1, .3), lg="hip"),),
        (.92, home)], overlay=blinks(.80))
    # Excalibur: a full turn gathers the blade into one level cut.
    bake(arm, "Attack_Excalibur", [
        (0, READY),
        (.38, dict(**grip((-.360, -.100, 1.480), (-.62, .76, .16), (-.50, -.45, .20), re=(-1, .4, -.2)), chest=(0, 0, -20), spine=(0, 0, -6), head=(2, 0, 22), hips=(-.020, .030, -.060), yaw=-24, lh=(.190, -.420, 1.560), lf=(-.10, -.95, .20), lp=(-.3, -.1, -1), le=(1, .1, -.4), lg="cast", lt=(.110, -.100, .115), rt=(-.110, .100, .115))),
        (.52, dict(yaw=-28, hips=(-.022, .034, -.066))),
        (.80, dict(**grip((-.440, -.180, 1.560), (-.90, .40, .08), (-.55, -.80, 0), re=(-1, .3, -.3)), chest=(1, 0, -12), head=(0, 0, 14), yaw=130, hips=(0, 0, -.010), lh=(.420, -.160, 1.560), lf=(.75, -.60, .10), lp=(.1, 0, -1), lt=(.075, -.040, .120), rt=(-.075, .040, .120))),
        (1.00, dict(**grip((-.390, -.330, 1.560), (-.90, -.36, .05), (.10, -.95, 0), re=(-1, .3, -.3)), chest=(3, 0, 0), yaw=278, head=(0, 0, 4))),
        (HIT, dict(**grip((-.070, -.520, 1.545), (-.02, -.99, 0), (.90, -.10, 0), re=(-1, .1, -.6)), chest=(4, 0, 14), spine=(6, 0, 4), head=(-6, 0, -12), yaw=360, hips=(0, -.080, -.075), lt=(.115, -.220, .115), rt=(-.120, .200, .140), lh=(.480, .040, 1.560), lf=(.80, .20, .30), lp=(.1, -.3, -.9))),
        (1.36, dict(**grip((.170, -.400, 1.500), (.86, -.50, .06), (.55, .80, 0), re=(-1, -.1, -.6)), chest=(3, 0, 24), spine=(5, 0, 8), head=(-4, 0, -20), yaw=378, hips=(.010, -.085, -.080))),
        (1.58, dict(yaw=378, hips=(.010, -.080, -.075))),
        (1.98, dict(**grip((-.170, -.360, 1.440), (-.10, -.55, .82), (.10, -.90, -.40), re=(-.9, .4, -.6)), chest=(1, 0, 4), spine=(1, 0, 0), head=(0, 0, 0), yaw=364, hips=(0, -.020, -.030), lh=(.300, -.060, 1.400), lf=(-.10, -.90, .10), lp=(-.8, .1, .3), lg="hip", lt=(.105, -.090, .140), rt=(-.100, .080, .115))),
        (2.35, dict(home, yaw=360))], overlay=layers(blinks(.12, 2.05), steps((.52, .74, "r"), (.74, .94, "l"), (.94, 1.14, "r"))))
    # Moonlight: drawn back across her body, charged, and loosed as a travelling wave.
    bake(arm, "Attack_Moonlight", [
        (0, READY),
        (.42, dict(**grip((.115, -.330, 1.400), (.80, .55, .16), (.45, -.80, 0), re=(-.8, -.5, -.6)), chest=(4, 0, 22), spine=(3, 0, 8), head=(3, 0, -28), turn=(0, 0, 8), hips=(.020, .030, -.080), lh=(.330, -.220, 1.420), lf=(.10, -.80, -.30), lp=(-.8, 0, -.5), le=(1, .5, -.2), lg="cast", lt=(.120, .110, .115), rt=(-.110, -.120, .115))),
        (.86, dict(**grip((.150, -.300, 1.375), (.72, .67, .12), (.55, -.70, 0), re=(-.8, -.5, -.6)), chest=(5, 0, 27), head=(4, 0, -33), hips=(.026, .048, -.098))),
        (.95, dict(rh=(.152, -.298, 1.373))),
        (WAVE, dict(**grip((-.040, -.520, 1.560), (.42, -.90, .10), (-.40, -.80, 0), re=(-.8, -.1, -.8)), chest=(4, 0, 4), spine=(6, 0, 0), head=(-4, 0, -6), turn=(3, 0, 0), hips=(0, -.080, -.070), rt=(-.110, -.300, .115), lt=(.120, .200, .140))),
        (27 / 24, dict(**grip((-.110, -.530, 1.590), (.02, -.99, .12), (-.90, -.10, 0), re=(-.9, 0, -.7)), chest=(3, 0, -4), head=(-3, 0, 2))),
        (1.30, dict(**grip((-.460, -.250, 1.760), (-.72, -.30, .62), (-.55, -.50, -.50), re=(-.9, .4, -.7)), chest=(-3, 0, -20), spine=(1, 0, -6), head=(-3, 0, 20), hips=(-.010, -.100, -.075), lh=(.420, .060, 1.400), lf=(.55, .20, -.50), lp=(-.3, .4, -.8), lg="open")),
        (1.52, dict(rh=(-.470, -.240, 1.770))),
        (1.92, dict(**grip((-.300, -.260, 1.450), (-.36, -.20, .90), (.05, -.95, -.10), re=(-.8, .55, -.6)), chest=(0, 0, -4), spine=(0, 0, 0), head=(0, 0, 4), turn=(0, 0, 2), hips=(0, -.020, -.030), lh=(.290, -.020, 1.370), lf=(-.20, -.90, -.10), lp=(-.86, .20, .20), lg="hip", rt=(-.095, -.080, .150), lt=(.105, .040, .115))),
        (2.25, home)], overlay=layers(blinks(.10, 1.90), glances((.35, 9, 0), (.85, 0, 0))))
    # Lightbringer: raised to call the light, then brought down as judgement.
    bake(arm, "Attack_Lightbringer", [
        (0, READY),
        (.34, dict(**grip((-.070, -.400, 1.480), (0, -.06, 1), (.35, -.90, 0), re=(-1, .1, -.4)), duo=1, chest=(2, 0, 4), head=(8, 0, 0), blink=.7, hips=(0, 0, -.015), turn=(0, 0, 0), lt=(.090, -.020, .115), rt=(-.090, .020, .115))),
        (.72, dict(**grip((-.400, -.210, 2.060), (-.10, -.04, 1), (-.10, -.75, .45), re=(-1, .3, -.2)), duo=0, lh=(.440, -.220, 1.520), lf=(.60, -.70, .10), lp=(-.1, -.2, 1), le=(.8, .6, -.6), lg="fan", chest=(-9, 0, -8), spine=(-5, 0, 0), head=(-12, 3, -8), blink=.05, hips=(0, .020, .020))),
        (.94, dict(rh=(-.400, -.200, 2.080), head=(-13, 3, -9), hips=(0, .026, .024))),
        (1.07, dict(**grip((-.250, -.440, 1.860), (-.10, -.60, .78), (.05, -.84, -.45), re=(-1, .1, -.5)), chest=(3, 0, 4), spine=(3, 0, 0), head=(-6, 0, -4), hips=(0, -.050, -.030), lt=(.100, -.200, .150))),
        (HIT, dict(**grip((-.085, -.500, 1.500), (0, -.96, -.22), (.02, -.10, -.98), re=(-1, .2, -.6)), chest=(9, 0, 18), spine=(10, 0, 4), head=(-9, 0, -18), lh=(.380, .080, 1.480), lf=(.55, .30, .20), lp=(.2, -.5, -.8), **lunge)),
        (1.33, dict(**grip((-.060, -.460, 1.300), (.04, -.80, -.58), (.02, .50, -.86), re=(-1, .2, -.6)), chest=(12, 0, 21), spine=(14, 0, 5), hips=(0, -.120, -.115))),
        (1.55, dict(hips=(0, -.118, -.110))),
        (1.95, dict(**grip((-.225, -.310, 1.380), (-.26, -.55, .79), (.10, -.90, -.35)), chest=(2, 0, 0), spine=(2, 0, 0), head=(0, 0, 0), turn=(0, 0, 0), hips=(0, -.030, -.030), lh=(.290, -.020, 1.370), lf=(-.20, -.90, -.10), lp=(-.86, .20, .20), lg="hip", lt=(.105, -.120, .150), rt=(-.100, .090, .115))),
        (2.30, home)], overlay=layers(blinks(2.0), speech((.50, .95)), glances((.55, 0, -9), (1.0, 0, 0))))
    # Dead: the breath leaves her, she sinks to her knees, and the hat bows last.
    bake(arm, "Dead", [
        (0, {}),
        (.32, dict(chest=(-10, 0, -8), spine=(-6, 0, 0), head=(-10, -5, -8), hips=(0, .050, -.010), rh=(-.060, -.250, 1.600), rf=(.75, -.35, .45), rp=(.2, .9, .1), rg="open", re=(-1, 0, -.4), lh=(.390, -.180, 1.440), lf=(.60, -.60, -.30), lp=(.3, .2, -.9), lg="open", blink=.3, rt=(-.100, .110, .115))),
        (.80, dict(hips=(0, .010, -.330), turn=(6, 0, -5), spine=(9, 0, 0), chest=(7, 0, 0), head=(12, 4, -6), lh=(.360, -.260, 1.180), lf=(.30, -.60, -.75), lt=(.110, .280, .110), rt=(-.110, .320, .110), blink=.4)),
        (1.25, dict(hips=(0, .020, -.480), turn=(10, 2, -6), spine=(16, 3, 0), chest=(12, 3, -5), neck=(6, 0, 0), head=(18, 6, -6), rh=(-.040, -.260, 1.420), rf=(.75, -.55, .10), lh=(.300, -.340, .960), lf=(.10, -.60, -.80), lp=(-.6, .5, -.5), lg="soft", blink=.85, lt=(.130, .420, .085), rt=(-.130, .440, .085))),
        (1.80, dict(hips=(0, .025, -.495), spine=(23, 5, 0), chest=(18, 5, -7), neck=(12, 0, 0), head=(23, 9, -7), rh=(-.120, -.320, 1.180), rf=(.45, -.70, -.55), rp=(.5, .6, -.4), rg="soft", lh=(.270, -.360, .880), blink=1)),
        (2.40, dict(spine=(25, 5, 0), head=(25, 10, -7), lh=(.268, -.360, .870)))], step=2)
