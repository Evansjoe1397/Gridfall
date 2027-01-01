"""Tsuru's performance: the glaive leads, both arms are solved onto it.

Each key places the weapon (grip centre plus yaw, pitch, roll and edge twist) and says where
the hands sit along the shaft. Two-bone IK resolves the limbs, `spin` turns the whole figure,
and damped pendulums move feathers, coat tails, ribbons, hair and tassel afterwards.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

import animate as A
import body as B

FPS = 30
tau = 2 * math.pi

# Flexion of the finger block and thumb, in degrees.
HANDS = {"soft": (22, 10), "open": (-4, -6), "grip": (74, 46), "blade": (6, 22), "fan": (-12, -10), "seal": (34, 52)}
STANCE = dict(
    spin=0, move=(0, 0, 0), air=0, hips=(0, 0, 0), turn=(0, 0, -8), spine=(0, 0, 0), chest=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 8),
    g=(-.42, -.16, 1.34), ga=(0, 2, -2, 0),
    rs=.08, ls=.30, rw=1, lw=0, ro=1, lo=1,
    rh=(-.34, -.08, 1.24), rf=(-.15, -.35, -1), rp=(1, 0, 0), re=(-1, .55, -.4), rg="grip",
    lh=(.330, -.070, 1.235), lf=(.12, -.22, -1), lp=(-1, -.1, 0), le=(1, .55, -.4), lg="soft",
    lt=(.135, -.060, .115), rt=(-.120, .110, .115), lk=(0, 0, 0), rk=(0, 0, 0),
)
A.STANCE, A.HANDS = STANCE, HANDS  # Kazka's spline track reads the pose layout from its module.
quat, swing, frame = A.quat, A.swing, A.frame


class Track(A.Track):
    """Kazka's monotone spline, read back with this figure's two-joint hands."""

    def at(self, t):
        i = int(np.clip(np.searchsorted(self.t, t, "right") - 1, 0, len(self.t) - 2))
        h = self.t[i + 1] - self.t[i]
        u = min(1, max(0, (t - self.t[i]) / h))
        a, b = self.v[i], self.v[i + 1]
        flat = (1 + 2 * u) * (1 - u) ** 2 * a + u * (1 - u) ** 2 * h * self.m[i] + u * u * (3 - 2 * u) * b + u * u * (u - 1) * h * self.m[i + 1]
        out, k = {}, 0
        for name, v in STANCE.items():
            n = 2 if isinstance(v, str) else np.size(v)
            out[name] = flat[k:k + n] if n > 1 else flat[k]
            k += n
        return out


def blade_quat(ga):
    yaw, pitch, roll, twist = (math.radians(v) for v in ga)
    return Quaternion((0, 0, 1), yaw) @ Quaternion((0, 1, 0), roll) @ Quaternion((1, 0, 0), pitch) @ Quaternion((0, 0, 1), twist)


class Puppet:
    def __init__(self):
        J = B.JOINTS
        self.head = {n: Vector(a) for n, (a, b, p) in J.items()}
        self.axis = {n: Vector(b) - Vector(a) for n, (a, b, p) in J.items()}
        self.parent = {n: p for n, (a, b, p) in J.items()}
        self.soft = {}
        for n in J:
            # stiffness, damping, follow (how strongly the parent sets the resting direction)
            if n.startswith("Tail"):
                self.soft[n] = (44, 7.0, .30) if n.endswith("A") else (28, 5.2, .52)
            elif "Wing" in n:
                self.soft[n] = (95, 10.5, .52) if n.endswith("A") else (70, 7.6, .62)
            elif n.startswith("Mantle"):
                self.soft[n] = (80, 9.0, .50) if n.endswith("A") else (55, 7.0, .55)
            elif "Ribbon" in n:
                self.soft[n] = (52, 5.8, .22)
            elif n.startswith("Pony"):
                self.soft[n] = (150, 15, .78) if n == "Pony1" else (74, 8.2, .56) if n == "Pony2" else (42, 5.6, .40)
            elif n.startswith("Tassel"):
                self.soft[n] = (40, 3.6, .06)
        self.tip, self.speed = {}, {}
        self.miss = 0.0

    def pose(self, p, dt, wind):
        D, pos = {}, {}

        def place(n, local=None, world=None):
            q = self.parent[n]
            if q is None:
                pos[n] = self.head[n] + Vector(p["hips"])
                D[n] = local
            else:
                pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
                D[n] = world if world is not None else D[q] @ (local or Quaternion())

        place("Hips", quat(p["turn"]))
        for n in ("Spine", "Chest", "Neck", "Head"):
            place(n, quat(p[n.lower()]))
        shaft_q = blade_quat(p["ga"])
        shaft = shaft_q @ Vector((0, 0, 1))
        grip = Vector(p["g"])
        for s, side in (("l", "Left"), ("r", "Right")):
            sign = 1 if s == "l" else -1
            arm, fore, hand = f"{side}Arm", f"{side}ForeArm", f"{side}Hand"
            place(arm, Quaternion())
            S = pos[arm]
            # The hand either follows its own target or closes on the shaft.
            w, follow = min(1, max(0, p[s + "w"])), min(1, max(0, p[s + "o"]))
            rest_d = self.axis[hand].normalized()
            rest_p = Vector((0, 0, -1))
            rest_p = (rest_p - rest_d * rest_p.dot(rest_d)).normalized()
            free = frame(p[s + "f"], p[s + "p"]) @ frame(rest_d, rest_p).inverted()
            on = grip + shaft * p[s + "s"]
            reach_dir = on - (S + Vector((sign * .10, 0, -.22)))
            along = reach_dir - shaft * reach_dir.dot(shaft)
            if along.length < .05:
                along = shaft.orthogonal()
            along.normalize()
            # Thumbs point toward the blade.
            palm = along.cross(shaft) * sign
            held = frame(along, palm) @ frame(rest_d, rest_p).inverted()
            aim = free.slerp(held, w * follow)
            hd, pn = aim @ rest_d, aim @ rest_p
            wrist_on = on - hd * .082 - pn * .030
            goal = Vector(p[s + "h"]).lerp(wrist_on, w)
            l1, l2 = self.axis[arm].length, self.axis[fore].length
            v = goal - S
            reach = min(v.length, (l1 + l2) * .996)
            if w > .6:
                self.miss = max(self.miss, v.length - reach)
            v.normalize()
            cos = max(-1, min(1, (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)))
            pole = D["Chest"] @ Vector(p[s + "e"])
            pole = (pole - v * pole.dot(v)).normalized()
            elbow = S + v * (l1 * cos) + pole * (l1 * math.sqrt(1 - cos * cos))
            D[arm] = swing(D["Chest"] @ self.axis[arm], elbow - S) @ D["Chest"]
            place(fore, world=Quaternion())
            D[fore] = swing(D[arm] @ self.axis[fore], S + v * reach - pos[fore]) @ D[arm]
            # Share the wrist's twist along the forearm.
            axis = self.axis[fore].normalized()
            local = D[fore].inverted() @ aim
            twist = 2 * math.atan2(Vector((local.x, local.y, local.z)).dot(axis), local.w)
            twist = (twist + math.pi) % tau - math.pi
            D[fore] = D[fore] @ Quaternion(axis, twist * .55)
            place(hand, world=aim)
            across = rest_d.cross(rest_p).normalized()
            curl, thumb = p[s + "g"]
            place(f"{side}Grip1", Quaternion(across, math.radians(curl)))
            place(f"{side}Grip2", Quaternion(across, math.radians(curl * 1.15 + 4)))
            axis_t = (across * .35 + rest_p * -.2 * sign + rest_d * .75 * sign).normalized()
            place(f"{side}Thumb1", Quaternion(axis_t, math.radians(thumb)))
            place(f"{side}Thumb2", Quaternion(across, math.radians(thumb * .8)))
            # Legs.
            up, leg, foot = f"{side}UpLeg", f"{side}Leg", f"{side}Foot"
            place(up, Quaternion())
            a = pos[up]
            goal = Vector(p[s + "t"])
            l1, l2 = self.axis[up].length, self.axis[leg].length
            v = goal - a
            reach = min(v.length, (l1 + l2) * .999)
            v.normalize()
            cos = max(-1, min(1, (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)))
            pole = D["Hips"] @ (Vector((sign * .22, -1, .15)) + Vector(p[s + "k"]))
            pole = (pole - v * pole.dot(v)).normalized()
            knee = a + v * (l1 * cos) + pole * (l1 * math.sqrt(1 - cos * cos))
            D[up] = swing(D["Hips"] @ self.axis[up], knee - a) @ D["Hips"]
            place(leg, world=Quaternion())
            D[leg] = swing(D[up] @ self.axis[leg], a + v * reach - pos[leg]) @ D[up]
            place(foot, world=D["Hips"].slerp(D[leg], .30))
        pos["Glaive"], D["Glaive"] = grip, shaft_q
        # Turn and carry the whole figure.
        spin = Quaternion((0, 0, 1), math.radians(p["spin"]))
        travel = Vector(p["move"]) + Vector((0, 0, p["air"]))
        for n in pos:
            pos[n] = spin @ pos[n] + travel
            D[n] = spin @ D[n]
        # Simulated chains, parents before children.
        steps = 5
        for n, (k, damp, follow) in self.soft.items():
            q = self.parent[n]
            pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
            base = D[q] @ self.axis[n]
            length = base.length
            anchor = "Head" if n.startswith("Pony") else "Hips" if n.startswith(("Tail", "Ribbon")) else "Chest"
            forward = D[anchor] @ Vector((0, -1, 0))
            yaw = math.atan2(forward.x, -forward.y)
            upright = Matrix.Rotation(yaw, 3, "Z") @ self.axis[n]
            gust = Vector(wind) * length * (1.5 if n[-1] in "B2345" else .8) * (.35 if n.startswith("Tail") else 1)
            gust = Matrix.Rotation(yaw, 3, "Z") @ gust
            goal = ((upright.normalized() * (1 - follow) + base.normalized() * follow).normalized() * length + gust).normalized() * length
            tip = self.tip.get(n, pos[n] + goal)
            speed = self.speed.get(n, Vector())
            h = dt / steps
            for _ in range(steps):
                speed = speed + ((pos[n] + goal - tip) * k - speed * damp) * h
                tip = tip + speed * h
                tip = pos[n] + (tip - pos[n]).normalized() * length
                tip = self.collide(n, tip, pos, D, yaw)
                tip = pos[n] + (tip - pos[n]).normalized() * length
            self.tip[n], self.speed[n] = tip, speed
            D[n] = swing(base, tip - pos[n]) @ D[q]
        return D, pos

    def collide(self, n, tip, pos, D, yaw):
        floor = .05 if not n.startswith("Tail") else .07
        if tip.z < floor:
            tip = Vector((tip.x, tip.y, floor))
        if n.startswith(("Tail", "Ribbon")):
            for side in ("Left", "Right"):
                for a, b in ((f"{side}UpLeg", f"{side}Leg"), (f"{side}Leg", f"{side}Foot")):
                    P, Q = pos[a], pos[b]
                    ab = Q - P
                    t = max(0, min(1, (tip - P).dot(ab) / ab.length_squared))
                    v = tip - (P + ab * t)
                    r = .20
                    if v.length < r:
                        out = Matrix.Rotation(yaw, 3, "Z") @ Vector((self.axis[n].x, self.axis[n].y, 0)).normalized()
                        tip = tip + (v.normalized() * .35 + out * .65) * (r - v.length)
        elif n.startswith("Pony"):
            c = pos["Chest"] + D["Chest"] @ Vector((0, .0, -.01))
            v = D["Chest"].inverted() @ (tip - c)
            e = Vector((v.x / .26, v.y / .21, v.z / .36))
            if e.length < 1:
                w = Vector((v.x * .3, abs(v.y) + .03, 0)).normalized()
                tip = tip + D["Chest"] @ (w * (1 - e.length) * .2)
        return tip


def bake(arm, name, keys, loop=False, wind=(0, 0, 0), overlay=None, step=1):
    puppet = Puppet()
    track = Track(keys, loop)
    length = keys[-1][0]
    count = round(length * FPS)
    dt = 1 / FPS

    def sample(t):
        p = track.at(t)
        if overlay:
            overlay(p, t)
        return p

    first = sample(0)
    for i in range(count * 2 if loop else 60):
        puppet.pose(sample((i % count) / FPS) if loop else first, dt, wind)
    puppet.miss = 0.0
    action = bpy.data.actions.new(name)
    arm.animation_data_create().action = action
    bones = arm.pose.bones
    rest = {b.name: b.bone.matrix_local.to_quaternion() for b in bones}
    values = {b.name: [] for b in bones}
    moved = {"Hips": [], "Glaive": []}
    low = 9.0
    for i in range(count + 1):
        D, pos = puppet.pose(sample((i % count if loop else i) / FPS), dt, wind)
        for n in values:
            q = puppet.parent[n]
            local = D[n] if q is None else D[q].inverted() @ D[n]
            r = (rest[n].inverted() @ local @ rest[n]).normalized()
            if values[n] and values[n][-1].dot(r) < 0:
                r.negate()
            values[n].append(r)
        moved["Hips"].append(rest["Hips"].inverted() @ (pos["Hips"] - puppet.head["Hips"]))
        offset = D["Hips"].inverted() @ (pos["Glaive"] - pos["Hips"]) - (puppet.head["Glaive"] - puppet.head["Hips"])
        moved["Glaive"].append(rest["Glaive"].inverted() @ offset)
        for end in (-1.25, .64):
            low = min(low, (pos["Glaive"] + D["Glaive"] @ Vector((0, 0, end))).z)
    if loop:
        for n in values:
            # Remove the last trace of drift across the seam.
            a, b = values[n][0], values[n][count]
            if a.dot(b) < 0:
                a = -a
            fix = b.inverted() @ a
            for i in range(count + 1):
                values[n][i] = values[n][i] @ Quaternion().slerp(fix, B.ramp(i / count, .55, 1).item())
        for n in moved:
            moved[n][count] = moved[n][0]
    frames = [i for i in range(count + 1) if i % step == 0 or i == count]
    for b in bones:
        b.rotation_mode = "QUATERNION"
        for i in frames:
            b.rotation_quaternion = values[b.name][i]
            b.keyframe_insert("rotation_quaternion", frame=i + 1, group=b.name)
            if b.name in moved:
                b.location = moved[b.name][i]
                b.keyframe_insert("location", frame=i + 1, group=b.name)
    data = arm.animation_data
    slot = data.action_slot
    data.action = None
    nla = data.nla_tracks.new()
    nla.name = name
    strip = nla.strips.new(name, 1, action)
    strip.action_slot = slot
    nla.mute = True
    print(f"CLIP {name} {length:.2f}s grip-miss {puppet.miss:.3f} weapon-low {low:.2f}")


def breathe(period=4.0):
    def apply(p, t):
        b = math.sin(tau * t / period)
        p["chest"] = p["chest"] + np.array((-1.4 * b, 0, 0))
        p["neck"] = p["neck"] + np.array((.9 * b, 0, 0))
        p["hips"] = p["hips"] + np.array((0, 0, .005 * b))
        p["lh"] = p["lh"] + np.array((0, 0, .008 * math.sin(tau * t / period - .6)))
    return apply


def stride(period, reach, height, bob, crouch, swing_arm):
    """Heel-to-toe paths for both feet with counter-turning hips and a weighted weapon."""
    def apply(p, t):
        ph = t / period
        for s, offset, sign in (("l", 0, 1), ("r", .5, -1)):
            u = (ph + offset) % 1
            if u < .56:
                y, z = -reach + 2 * reach * (u / .56), 0
            else:
                k = (u - .56) / .44
                e = k * k * (3 - 2 * k)
                y, z = reach - 2 * reach * e, height * math.sin(math.pi * k)
            p[s + "t"] = np.array((sign * .085, .02 + y, .115 + z))
        c = math.cos(tau * ph)
        p["lh"] = p["lh"] + np.array((0, swing_arm * c, .02 * math.sin(2 * tau * ph)))
        p["g"] = p["g"] + np.array((0, -.03 * c, .022 * math.cos(2 * tau * ph + 1.6)))
        p["ga"] = p["ga"] + np.array((0, 3.5 * math.cos(2 * tau * ph + 2.2), 0, 0))
        p["hips"] = p["hips"] + np.array((.014 * math.sin(tau * ph + .6), 0, -crouch + bob * math.cos(2 * tau * ph + .9)))
        p["turn"] = p["turn"] + np.array((0, 1.8 * math.sin(tau * ph + .6), 6 * c))
        p["chest"] = p["chest"] + np.array((0, -1.4 * math.sin(tau * ph + .6), -9 * c))
        p["head"] = p["head"] + np.array((-1.2 * math.cos(2 * tau * ph), 0, 2.8 * c))
    return apply


def layers(*fs):
    def apply(p, t):
        for f in fs:
            f(p, t)
    return apply


def all_clips(arm):
    rest = dict(STANCE)

    def back(extra=None):
        return dict(rest, **(extra or {}))

    # Idle: planted glaive, a slow hand seal before the face, a turn of the head.
    bake(arm, "Idle", [
        (0, {}),
        (1.0, dict(head=(2, -3, 2), chest=(0, 0, -3))),
        (1.8, dict(lh=(.055, -.335, 1.660), lf=(-.35, -.20, 1), lp=(-1, -.35, -.1), lg="seal", le=(1, .2, -.7), head=(9, -4, -2), chest=(2, 0, -5), hips=(-.012, 0, -.008))),
        (2.8, dict(lh=(.045, -.345, 1.690), head=(11, -5, -5), hips=(-.016, 0, -.012))),
        (3.9, dict(lh=(.400, -.140, 1.420), lf=(.7, -.4, -.45), lp=(0, -.5, -1), lg="fan", le=(1, .55, -.4), head=(-2, 3, 22), chest=(-1, 0, 6), hips=(.012, 0, 0))),
        (4.8, dict(lh=(.390, -.120, 1.380), head=(-1, 4, 26))),
        (6.0, back())], True, overlay=breathe(3.0), step=2)
    carry = dict(g=(-.40, -.02, 1.30), ga=(0, -26, -6, 0), rs=0, re=(-1, .7, -.2), lh=(.340, -.040, 1.240), chest=(2, 0, 0), spine=(3, 0, 0), head=(-3, 0, 6), turn=(0, 0, 0),
                 lt=(.085, .02, .115), rt=(-.085, .02, .115))
    bake(arm, "Walk", [(0, carry), (1.0, {})], True, (0, .22, 0), stride(1.0, .21, .09, .014, .045, .13), step=2)
    dash = dict(g=(-.47, .08, 1.24), ga=(0, -74, -10, 0), rs=0, re=(-1, .8, .1), lh=(.600, .230, 1.400), lf=(.75, .55, -.2), lp=(0, -.2, -1), lg="fan", le=(.4, 1, .4),
                turn=(10, 0, 0), spine=(11, 0, 0), chest=(8, 0, 0), neck=(-10, 0, 0), head=(-14, 0, 4), lt=(.085, .02, .115), rt=(-.085, .02, .115))
    bake(arm, "Run", [(0, dash), (.6667, {})], True, (0, .70, .10), stride(.6667, .38, .22, .030, .085, .05))

    # Falling Heron: a crouch, a leap with the blade drawn behind, and a splitting stroke.
    high = dict(g=(-.03, -.02, 2.17), ga=(0, -62, -6, 0), rs=-.17, ls=.14, lw=1, re=(-1, -.1, -.3), le=(1, -.1, -.3), lg="grip")
    land = dict(g=(-.07, -.40, 1.17), ga=(6, 112, 0, 0), rs=-.22, ls=.14, re=(-1, .4, -.5), le=(1, .4, -.5))
    bake(arm, "Cleave", [
        (0, {}),
        (.22, dict(g=(-.30, .00, 1.28), ga=(-10, -70, -12, 0), rs=-.18, ls=.16, lw=1, lg="grip", le=(1, .3, -.6), hips=(0, .04, -.17), spine=(9, 0, -6), chest=(6, 0, -14), head=(2, 0, 16),
                   lt=(.13, -.14, .115), rt=(-.13, .20, .115), turn=(0, 0, -18))),
        (.44, dict(high, air=.34, move=(0, -.10, 0), hips=(0, .02, .02), turn=(0, 0, -4), spine=(-9, 0, 0), chest=(-14, 0, 0), head=(6, 0, 4),
                   lt=(.14, .04, .42), rt=(-.12, .30, .50), lk=(0, -.3, 0))),
        (.56, dict(high, air=.40, move=(0, -.17, 0), ga=(0, -78, -6, 0), chest=(-17, 0, 0), spine=(-11, 0, 0))),
        (.68, dict(land, air=0, move=(0, -.30, 0), hips=(0, -.06, -.33), turn=(8, 0, -14), spine=(20, 0, -4), chest=(14, 0, -6), neck=(-10, 0, 0), head=(-18, 0, 12),
                   lt=(.14, -.44, .115), rt=(-.15, .34, .115), lk=(0, 0, 0))),
        (.78, dict(land, g=(-.07, -.41, 1.13), ga=(6, 118, 0, 0), hips=(0, -.06, -.36))),
        (1.10, dict(land, g=(-.08, -.40, 1.15), ga=(6, 113, 0, 0), hips=(0, -.05, -.31))),
        (1.80, back())])
    # Wheeling Wing: one hand trails the blade while the whole body turns, wing spread wide.
    out = dict(lw=0, ls=.3, lg="fan", lp=(0, -.15, -1), le=(.2, .6, -1))
    bake(arm, "Sweep", [
        (0, {}),
        (.26, dict(out, spin=-34, g=(-.47, .10, 1.40), ga=(-78, 92, 0, 90), rs=0, re=(-.4, .9, -.6), lh=(.14, -.40, 1.56), lf=(-.8, -.55, .1), hips=(0, .02, -.16), spine=(8, 0, -8), chest=(4, 0, -22),
                   head=(4, 0, 34), lt=(.14, -.16, .115), rt=(-.14, .18, .115))),
        (.44, dict(out, spin=110, g=(-.66, .01, 1.48), ga=(-66, 92, 0, 90), lh=(.66, .05, 1.66), lf=(1, .1, .15), chest=(0, 0, -10), head=(0, 0, 0), hips=(0, 0, -.08), air=.07,
                   lt=(.11, -.04, .20), rt=(-.11, .06, .16))),
        (.62, dict(out, spin=305, g=(-.62, -.22, 1.46), ga=(36, 94, 0, 90), lh=(.68, .12, 1.74), air=.10, chest=(0, 0, 14), head=(0, 0, -12))),
        (.82, dict(out, spin=360, g=(-.20, -.50, 1.34), ga=(64, 98, 0, 90), lh=(.58, .22, 1.52), lf=(.8, .5, -.2), air=0, hips=(0, -.02, -.22), spine=(10, 0, 10), chest=(6, 0, 20),
                   head=(0, 0, -20), lt=(.20, -.18, .115), rt=(-.17, .16, .115))),
        (1.08, dict(out, spin=360, g=(-.14, -.49, 1.32), ga=(76, 98, 0, 90), hips=(0, -.02, -.20))),
        (1.75, back(dict(spin=360)))])
    # Piercing Bill: coil low, then the whole body follows the point.
    two = dict(lw=1, lg="grip", le=(1, .1, -.7), re=(-1, .5, -.4))
    bake(arm, "Thrust", [
        (0, {}),
        (.24, dict(two, g=(-.27, -.06, 1.40), ga=(4, 92, 0, 90), rs=-.24, ls=.13, turn=(0, 0, -30), spine=(3, 0, -8), chest=(0, 0, -16), head=(0, 0, 50), hips=(0, .12, -.18),
                   lt=(.10, -.24, .115), rt=(-.16, .28, .115))),
        (.40, dict(two, g=(-.29, .00, 1.42), ga=(5, 91, 0, 90), hips=(0, .16, -.23), chest=(-2, 0, -20))),
        (.54, dict(two, g=(-.08, -.64, 1.47), ga=(-2, 88, 0, 90), rs=-.28, ls=.02, move=(0, -.34, 0), hips=(0, -.16, -.30), turn=(6, 0, -44), spine=(9, 0, -6), chest=(6, 0, -8),
                   neck=(-6, 0, 0), head=(-6, 0, 52), lt=(.12, -.58, .115), rt=(-.15, .34, .115))),
        (.64, dict(two, g=(-.08, -.69, 1.46), hips=(0, -.20, -.32))),
        (.90, dict(two, g=(-.09, -.63, 1.46), hips=(0, -.15, -.29))),
        (1.20, dict(two, g=(-.26, -.20, 1.36), ga=(0, 55, -4, 40), move=(0, -.12, 0), air=.06, hips=(0, 0, -.08), turn=(0, 0, -18), lt=(.14, -.14, .16), rt=(-.13, .14, .115))),
        (1.65, back())])

    # Still Water: the shaft turns into a wheel in front of her, then stops dead.
    wheel = dict(g=(-.07, -.47, 1.50), rs=0, ro=0, rf=(.25, -1, .1), rp=(.9, .3, -.2), re=(-1, .2, -.8), lw=0, lh=(.30, -.35, 1.62), lf=(.1, -.5, .9), lp=(-.2, -1, 0), lg="blade",
                 le=(1, .2, -.7), hips=(0, .03, -.13), turn=(0, 0, 0), head=(3, 0, 0), lt=(.17, -.08, .115), rt=(-.17, .13, .115))
    bake(arm, "Windmill", [
        (0, {}),
        (.16, dict(wheel, ga=(0, 0, -40, 0))),
        (.34, dict(wheel, ga=(0, 0, 170, 0), g=(-.07, -.50, 1.54))),
        (.52, dict(wheel, ga=(0, 0, 430, 0), g=(-.05, -.51, 1.54), hips=(0, .04, -.16))),
        (.70, dict(wheel, ga=(0, 0, 665, 0))),
        (.86, dict(g=(-.10, -.42, 1.46), ga=(0, 8, 786, 0), ro=1, lw=1, rs=-.19, ls=.20, lg="grip", re=(-1, .3, -.7), le=(1, .3, -.7), hips=(0, .09, -.19), chest=(-5, 0, 0), head=(5, 0, 0))),
        (1.08, dict(g=(-.10, -.40, 1.45), ga=(0, 8, 780, 0), hips=(0, .07, -.16))),
        (1.62, back(dict(ga=(0, 2, 718, 0))))])
    # Feather Veil: both wings drawn across like a screen, then thrown open on a backward hop.
    veil = dict(g=(.02, -.38, 1.66), ga=(0, 10, -12, 0), rs=0, re=(-1, -.1, -.15), lw=0, lh=(-.14, -.43, 1.78), lf=(-.85, -.15, .5), lp=(0, -1, 0), lg="fan", le=(1, -.1, -.1))
    wide = dict(g=(-.70, -.05, 1.72), ga=(0, -8, -46, 0), rs=0, re=(-.3, .6, -1), lh=(.70, -.07, 1.86), lf=(.8, -.1, .6), lp=(0, -1, 0), lg="fan", le=(.3, .6, -1))
    bake(arm, "Veil", [
        (0, {}),
        (.24, dict(veil, hips=(0, .02, -.19), turn=(0, 0, 4), spine=(8, 0, 0), chest=(6, 0, 0), head=(15, 0, 0), lt=(.09, -.16, .115), rt=(-.11, .12, .115))),
        (.50, dict(veil, g=(.03, -.36, 1.68), hips=(0, .05, -.24), head=(17, 0, 0))),
        (.74, dict(wide, move=(0, .24, 0), air=.22, hips=(0, .03, -.04), spine=(-6, 0, 0), chest=(-12, 0, 0), head=(-8, 0, 0), lt=(.12, -.10, .34), rt=(-.12, .18, .24))),
        (.98, dict(wide, g=(-.64, -.08, 1.56), lh=(.62, -.10, 1.62), move=(0, .36, 0), air=0, hips=(0, .02, -.24), chest=(-3, 0, 0), head=(2, 0, 0), lt=(.12, -.22, .115), rt=(-.14, .20, .115))),
        (1.62, back())])
    # Reed Parry: the shaft catches the blow overhead, sinks with it and shoves it back.
    bar = dict(rs=-.31, ls=.31, lw=1, lg="grip", re=(-1, -.1, -.6), le=(1, -.1, -.6), lt=(.16, -.20, .115), rt=(-.16, .22, .115), turn=(0, 0, 0), head=(-4, 0, 0))
    bake(arm, "Parry", [
        (0, {}),
        (.22, dict(bar, g=(-.01, -.37, 1.98), ga=(0, 0, 94, 0), hips=(0, 0, -.08), chest=(-6, 0, 0))),
        (.34, dict(bar, g=(-.01, -.38, 2.01), ga=(0, 0, 92, 0))),
        (.46, dict(bar, g=(-.01, -.31, 1.78), ga=(0, 0, 86, 0), hips=(0, .08, -.28), spine=(-5, 0, 0), chest=(-8, 0, 0), head=(4, 0, 0))),
        (.62, dict(bar, g=(-.01, -.30, 1.76), ga=(0, 0, 87, 0), hips=(0, .09, -.30))),
        (.78, dict(bar, g=(-.01, -.56, 1.62), ga=(0, 0, 91, 0), move=(0, -.14, 0), hips=(0, -.07, -.18), spine=(11, 0, 0), chest=(9, 0, 0), head=(-10, 0, 0), lt=(.16, -.38, .115))),
        (1.00, dict(bar, g=(-.01, -.55, 1.60), move=(0, -.14, 0), hips=(0, -.06, -.18))),
        (1.55, back())])

    # Crane Wheel: one-legged stance, the blade whirling overhead, then the butt struck into the ground.
    sky = dict(g=(-.15, -.03, 2.28), rs=0, ro=0, rf=(.25, -.1, 1), rp=(.2, -1, 0), re=(-1, -.2, .2), lw=0, lh=(.62, -.08, 1.98), lf=(.65, -.1, .75), lp=(0, -1, -.1), lg="fan", le=(.5, .4, -1))
    crane = dict(rt=(-.07, -.20, .66), rk=(-.1, -.3, 0), lt=(.045, .02, .115), hips=(.075, 0, .012), turn=(0, -3, 0), head=(-6, 0, 0))
    plant = dict(g=(-.06, -.43, 1.27), ga=(0, 3, 0, 0), rs=-.04, ls=.22, ro=1, lw=1, lg="grip", re=(-1, .2, -.6), le=(1, .2, -.6))
    bake(arm, "Wheel", [
        (0, {}),
        (.34, dict(sky, **crane, ga=(-90, 90, 0, 0), chest=(-4, 0, 0))),
        (.56, dict(sky, ga=(90, 90, 0, 0))),
        (.76, dict(sky, ga=(380, 90, 0, 0), hips=(.075, 0, .02))),
        (.96, dict(sky, ga=(630, 90, 0, 0), rt=(-.07, -.24, .74))),
        (1.14, dict(sky, g=(-.06, -.22, 2.14), ga=(720, 6, 0, 0), ro=1, lw=1, rs=-.24, ls=.08, lg="grip", air=.30, rt=(-.12, .12, .46), lt=(.12, -.10, .42), hips=(0, 0, 0), spine=(-7, 0, 0), chest=(-10, 0, 0), head=(-10, 0, 0))),
        (1.32, dict(plant, ga=(720, 3, 0, 0), air=0, hips=(0, .06, -.40), spine=(18, 0, 0), chest=(12, 0, 0), neck=(4, 0, 0), head=(8, 0, 0), lt=(.24, -.12, .115), rt=(-.24, .16, .115), rk=(0, 0, 0), turn=(0, 0, 0))),
        (1.75, dict(plant, ga=(720, 3, 0, 0), g=(-.06, -.43, 1.28), hips=(0, .06, -.37), head=(0, 0, 0))),
        (2.55, back(dict(ga=(720, 2, -2, 0))))])

    # Fall: a stagger, then to her knees, leaning on the glaive as her head sinks.
    lean = dict(rs=.12, re=(-1, .2, -.5), lw=0)
    bake(arm, "Fall", [
        (0, {}),
        (.30, dict(lean, g=(-.46, -.20, 1.34), ga=(0, -6, -10, 0), hips=(0, .10, -.04), spine=(-9, 0, 6), chest=(-11, 0, 8), head=(-18, 6, 6), lh=(.52, -.16, 1.70), lf=(.6, -.4, .7), lg="open",
                   lt=(.12, -.10, .115), rt=(-.16, .32, .115))),
        (.90, dict(lean, g=(-.36, -.38, 1.19), ga=(0, -9, 3, 0), hips=(0, .06, -.54), spine=(10, 0, 0), chest=(8, 0, 0), head=(8, 5, 0), lh=(.34, -.20, 1.02), lf=(.1, -.4, -1), lg="soft",
                   lt=(.14, .34, .10), rt=(-.14, .40, .10), lk=(0, 0, -.5), rk=(0, 0, -.5))),
        (1.45, dict(lean, g=(-.34, -.39, 1.17), ga=(0, -11, 6, 0), hips=(.02, .04, -.58), turn=(6, 4, -8), spine=(20, 4, 0), chest=(16, 6, 0), neck=(9, 0, 0), head=(22, 10, 4), lh=(.28, -.24, .82))),
        (2.10, dict(lean, hips=(.03, .04, -.60), spine=(25, 6, 0), chest=(19, 8, 0), head=(27, 13, 6), lh=(.27, -.25, .76))),
        (2.5, dict(lean, head=(28, 13, 6)))])
