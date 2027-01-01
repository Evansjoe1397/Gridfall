"""Kazka's performance: keyed intent, analytic limbs and simulated cloth.

Every gesture is written as hand targets and body turns. Two-bone IK resolves
the limbs, then damped pendulums move the sleeves, skirt, braids and hair.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

import figure as F

FPS = 30
tau = 2 * math.pi

# Finger flexion in degrees: thumb, index, middle, ring, little.
HANDS = {
    "soft": (8, 14, 20, 26, 32), "open": (-6, -4, -2, 0, 4), "cup": (22, 30, 32, 34, 36), "point": (34, 0, 66, 74, 78),
    "pinch": (30, 44, 30, 18, 8), "fist": (40, 78, 82, 84, 84), "fan": (-14, -8, 4, 14, 24),
}
STANCE = dict(
    hips=(0, 0, 0), turn=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0), blink=0, jaw=0, gaze=(0, 0),
    lh=(.150, -.262, 1.350), lf=(-.74, -.56, -.08), lp=(0, .25, 1), le=(.75, .45, -.9), lg="soft",
    rh=(-.135, -.290, 1.445), rf=(.72, -.58, -.10), rp=(0, .30, 1), re=(-.75, .45, -.9), rg="soft",
    lt=(.085, .02, .115), rt=(-.085, .02, .115), lk=(0, 0, 0), rk=(0, 0, 0),
)


def quat(euler):
    return Matrix.Rotation(math.radians(euler[2]), 3, "Z").to_quaternion() @ Matrix.Rotation(math.radians(euler[1]), 3, "Y").to_quaternion() \
        @ Matrix.Rotation(math.radians(euler[0]), 3, "X").to_quaternion()


def swing(a, b):
    return Vector(a).rotation_difference(Vector(b))


def frame(d, normal):
    d = Vector(d).normalized()
    n = Vector(normal)
    n = (n - d * n.dot(d)).normalized()
    return Matrix((d, n, d.cross(n))).transposed().to_quaternion()


class Track:
    """Monotone cubic interpolation between sparse poses."""

    def __init__(self, keys, loop):
        poses, now = [], dict(STANCE)
        for t, change in keys:
            now = {**now, **change}
            flat = []
            for name in STANCE:
                v = now[name]
                flat += list(HANDS[v]) if isinstance(v, str) else list(np.atleast_1d(np.asarray(v, float)))
            poses.append(flat)
        self.t, self.v = np.array([k[0] for k in keys], float), np.array(poses, float)
        if loop:
            self.v[-1] = self.v[0]
        h = np.diff(self.t)[:, None]
        slope = np.diff(self.v, axis=0) / h
        m = np.zeros_like(self.v)
        same = slope[:-1] * slope[1:] > 0
        m[1:-1] = np.where(same, 2 * slope[:-1] * slope[1:] / np.where(same, slope[:-1] + slope[1:], 1), 0)
        self.m = m

    def at(self, t):
        i = int(np.clip(np.searchsorted(self.t, t, "right") - 1, 0, len(self.t) - 2))
        h = self.t[i + 1] - self.t[i]
        u = min(1, max(0, (t - self.t[i]) / h))
        a, b = self.v[i], self.v[i + 1]
        flat = (1 + 2 * u) * (1 - u) ** 2 * a + u * (1 - u) ** 2 * h * self.m[i] + u * u * (3 - 2 * u) * b + u * u * (u - 1) * h * self.m[i + 1]
        out, k = {}, 0
        for name, v in STANCE.items():
            n = 5 if isinstance(v, str) else np.size(v)
            out[name] = flat[k:k + n] if n > 1 else flat[k]
            k += n
        return out


class Puppet:
    def __init__(self):
        J = F.JOINTS
        self.head = {n: Vector(a) for n, (a, b, p) in J.items()}
        self.axis = {n: Vector(b) - Vector(a) for n, (a, b, p) in J.items()}
        self.parent = {n: p for n, (a, b, p) in J.items()}
        self.soft = {}
        for n in J:
            # stiffness, damping, follow (how strongly the parent sets the resting direction)
            if n.startswith("Skirt"):
                self.soft[n] = (46, 7.5, .30) if n.endswith("A") else (30, 5.6, .55)
            elif "Sleeve" in n:
                self.soft[n] = (54, 6.5, .12) if n.endswith("1") else (38, 5.2, .22)
            elif "Braid" in n:
                self.soft[n] = (62, 6.0, .35) if n.endswith("1") else (44, 4.8, .30)
            elif n.startswith("Hair"):
                self.soft[n] = (70, 8.5, .45) if n == "Hair1" else (46, 6.4, .50)
            elif n.startswith("Sash"):
                self.soft[n] = (50, 5.6, .30)
        self.gown()
        self.reset()

    def gown(self):
        """Sample the underskirt so the legs can press against the cloth itself, not only its bones."""
        a, z = (v.ravel() for v in np.meshgrid(np.linspace(0, tau, 40, endpoint=False), np.linspace(1.02, .05, 14), indexing="ij"))
        rx, ry, shift = F.skirt_profile(z)
        # The underskirt hangs a tenth inside the profile, and its pleats reach further in.
        cloth = np.stack([(rx * .90 - .012) * np.sin(a), shift - (ry * .90 - .012) * np.cos(a), z], -1)
        weights = F.skirt_weights(cloth)
        self.bones = ["Hips"] + [f"Skirt{i}{part}" for i in range(F.SKIRT_ANGLES) for part in "AB"]
        self.share = np.stack([weights[:, F.BONES.index(n)] for n in self.bones])
        self.cloth = np.stack([cloth - np.array(self.head[n]) for n in self.bones])
        self.outward = np.stack([np.sin(a), -np.cos(a), 0 * a], -1)
        # A push at height z turns a joint by its distance from the hinge.
        self.lever = np.stack([np.clip((self.head[n].z - z) / max(.01, -self.axis[n].z), .35, 1.2) for n in self.bones])

    def press(self, D, pos):
        """Lay the skirt over both legs: no part of the cloth may rest inside a limb."""
        centres, radii = [], []
        for side in ("Left", "Right"):
            for a, r0, r1 in ((f"{side}UpLeg", .080, .052), (f"{side}Leg", .052, .034), (f"{side}Foot", .034, .020)):
                for t in np.linspace(0, 1, 9):
                    centres.append(pos[a] + D[a] @ self.axis[a] * float(t))
                    radii.append(r0 + (r1 - r0) * t + .020)
        centres, radii = np.array(centres), np.array(radii)
        skirt = self.bones[1:]
        for _ in range(24):
            turn = {n: np.array(D[n].to_matrix()) for n in self.bones}
            points = sum(self.share[i][:, None] * (self.cloth[i] @ turn[n].T + np.array(pos[n])) for i, n in enumerate(self.bones))
            out = self.outward @ turn["Hips"].T
            reach = centres[None] - points[:, None]
            along = np.einsum("pck,pk->pc", reach, out)
            across = np.maximum(radii ** 2 - (reach ** 2).sum(-1) + along ** 2, 0)
            need = np.where(across > 0, along + np.sqrt(across), 0).max(1).clip(0, .20)
            if need.max() < .002:
                break
            for i, n in enumerate(skirt, 1):
                push = need * self.share[i] / self.lever[i]
                k = int(push.argmax())
                shove = Vector(out[k]) * float(push[k]) * .4
                q = self.parent[n]
                before = pos[n]
                pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
                self.tip[n] = self.tip[n] + (pos[n] - before) + shove
                self.tip[n] = pos[n] + (self.tip[n] - pos[n]).normalized() * self.axis[n].length
                if shove.length > 1e-6:  # Contact stops the cloth from swinging into the leg.
                    away = shove.normalized()
                    self.speed[n] = self.speed[n] - away * min(0, self.speed[n].dot(away))
                D[n] = swing(D[q] @ self.axis[n], self.tip[n] - pos[n]) @ D[q]

    def reset(self):
        self.tip, self.speed = {}, {}

    def pose(self, p, dt, wind, extra):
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
        place("Jaw", quat((max(0, p["jaw"]) * 8, 0, 0)))
        for s, side in (("l", "Left"), ("r", "Right")):
            sign = 1 if s == "l" else -1
            place(f"{side}Lid", quat((max(0, p["blink"]) * 47, 0, 0)))
            place(f"{side}Eye", quat((p["gaze"][1], 0, p["gaze"][0])))
            # Arm targets travel with half of the torso's movement.
            arm, fore, hand = f"{side}Arm", f"{side}ForeArm", f"{side}Hand"
            place(arm, Quaternion())
            S = pos[arm]
            root = Vector((0, .01, 1.45))
            carry = pos["Spine"] + D["Spine"] @ (root - self.head["Spine"]) - root
            goal = Vector(p[s + "h"]) + carry
            l1, l2 = self.axis[arm].length, self.axis[fore].length
            v = goal - S
            reach = min(v.length, (l1 + l2) * .995)
            v.normalize()
            cos = max(-1, min(1, (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)))
            pole = Vector(p[s + "e"])
            pole = (pole - v * pole.dot(v)).normalized()
            elbow = S + v * (l1 * cos) + pole * (l1 * math.sqrt(1 - cos * cos))
            D[arm] = swing(D["Chest"] @ self.axis[arm], elbow - S) @ D["Chest"]
            place(fore, world=Quaternion())
            D[fore] = swing(D[arm] @ self.axis[fore], S + v * reach - pos[fore]) @ D[arm]
            # The hand has an authored aim; its twist is shared along the forearm.
            rest_d = self.axis[fore].normalized()
            rest_p = Vector((0, 0, -1))
            aim = frame(p[s + "f"], p[s + "p"]) @ frame(rest_d, rest_p).inverted()
            local = D[fore].inverted() @ aim
            axis = rest_d
            twist = 2 * math.atan2(Vector((local.x, local.y, local.z)).dot(axis), local.w)
            twist = (twist + math.pi) % tau - math.pi
            D[fore] = D[fore] @ Quaternion(axis, twist * .5)
            place(hand, world=aim)
            curls = p[s + "g"]
            across = rest_d.cross(rest_p).normalized()
            for name, c in zip(("Thumb", "Index", "Middle", "Ring", "Little"), curls):
                ax = across if name != "Thumb" else (across * .4 + rest_p * -.2 * sign + rest_d * .7 * sign).normalized()
                flex = Quaternion(ax, math.radians(c))
                place(f"{side}{name}1", flex)
                place(f"{side}{name}2", Quaternion(across, math.radians(c * 1.05 + 4)))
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
            pole = D["Hips"] @ (Vector((sign * .12, -1, .15)) + Vector(p[s + "k"]))
            pole = (pole - v * pole.dot(v)).normalized()
            knee = a + v * (l1 * cos) + pole * (l1 * math.sqrt(1 - cos * cos))
            D[up] = swing(D["Hips"] @ self.axis[up], knee - a) @ D["Hips"]
            place(leg, world=Quaternion())
            D[leg] = swing(D[up] @ self.axis[leg], a + v * reach - pos[leg]) @ D[up]
            place(foot, D["Hips"].slerp(D[leg], .35).inverted() @ D["Hips"].slerp(D[leg], .35))
            D[foot] = D["Hips"].slerp(D[leg], .45)
        # Simulated chains, parents before children.
        steps = 4
        for n, (k, damp, follow) in self.soft.items():
            q = self.parent[n]
            pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
            base = D[q] @ self.axis[n]
            length = base.length
            upright = self.axis[n]
            if n.startswith(("Skirt", "Hair", "Sash", "LeftBraid", "RightBraid")):
                # Hang from gravity but keep the parent's heading.
                yaw = D["Hips" if n.startswith(("Skirt", "Sash")) else "Head"].to_euler("XYZ").z
                upright = Matrix.Rotation(yaw, 3, "Z") @ upright
            goal = (upright.normalized() * (1 - follow) + base.normalized() * follow).normalized() * length + Vector(wind) * length * (1.6 if n[-1] in "B23" else .8) * (.30 if n.startswith("Skirt") else 1)
            goal = goal.normalized() * length
            tip = self.tip.get(n, pos[n] + goal)
            speed = self.speed.get(n, Vector())
            h = dt / steps
            for _ in range(steps):
                speed = speed + ((pos[n] + goal - tip) * k - speed * damp) * h
                tip = tip + speed * h
                tip = pos[n] + (tip - pos[n]).normalized() * length
                tip = self.collide(n, tip, pos, D)
                tip = pos[n] + (tip - pos[n]).normalized() * length
            self.tip[n], self.speed[n] = tip, speed
            D[n] = swing(base, tip - pos[n]) @ D[q]
        self.press(D, pos)
        return D, pos

    def collide(self, n, tip, pos, D):
        # Pleats stand off the bone, so a skirt lying flat needs room beneath it.
        floor = .035
        if n.startswith("Skirt"):
            d = tip - pos[n]
            floor = .055 + .085 * math.hypot(d.x, d.y) / max(d.length, 1e-6)
        if tip.z < floor:
            tip = Vector((tip.x, tip.y, floor))
        if n.startswith("Skirt"):
            for side in ("Left", "Right"):
                for a, b, r in ((f"{side}UpLeg", f"{side}Leg", .19), (f"{side}Leg", f"{side}Foot", .19)):
                    A, B = pos[a], pos[b]
                    ab = B - A
                    t = max(0, min(1, (tip - A).dot(ab) / ab.length_squared))
                    c = A + ab * t
                    v = tip - c
                    if v.length < r:
                        out = self.axis[n].copy()
                        out.z = 0
                        out = D["Hips"] @ out.normalized()
                        tip = tip + (v.normalized() * .4 + out * .6) * (r - v.length)
        elif n.startswith(("Hair", "LeftBraid", "RightBraid")):
            # Keep hair outside a rounded torso.
            c = pos["Chest"] + D["Chest"] @ Vector((0, .0, -.01))
            v = D["Chest"].inverted() @ (tip - c)
            e = Vector((v.x / .17, v.y / .150, v.z / .34))
            if e.length < 1:
                w = Vector((v.x, v.y, 0))
                if n.startswith("Hair"):
                    w = Vector((v.x * .3, abs(v.y) + .02, 0))
                w.normalize()
                tip = tip + D["Chest"] @ (w * (1 - e.length) * .15)
        return tip


def bake(arm, name, keys, loop=False, wind=(0, 0, 0), overlay=None, step=1, puppet_type=Puppet):
    """Simulate a clip and store it as an NLA track."""
    puppet = puppet_type()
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
    for i in range(count * 2 if loop else 45):
        puppet.pose(sample((i % count) / FPS) if loop else first, dt, wind, None)
    action = bpy.data.actions.new(name)
    arm.animation_data_create().action = action
    bones = arm.pose.bones
    rest = {b.name: b.bone.matrix_local.to_quaternion() for b in bones}
    values = {b.name: [] for b in bones}
    lift = []
    # A settled loop repeats exactly, so its last frame reuses the first.
    for i in range(count + 1):
        D, pos = puppet.pose(sample((i % count if loop else i) / FPS), dt, wind, None)
        for n in values:
            q = puppet.parent[n]
            local = D[n] if q is None else D[q].inverted() @ D[n]
            r = (rest[n].inverted() @ local @ rest[n]).normalized()
            if values[n] and values[n][-1].dot(r) < 0:
                r.negate()
            values[n].append(r)
        lift.append(rest["Hips"].inverted() @ (pos["Hips"] - puppet.head["Hips"]))
    if loop:
        for n in values:
            # Remove the last trace of drift across the seam.
            a, b = values[n][0], values[n][count]
            if a.dot(b) < 0:
                a = -a
            fix = b.inverted() @ a
            for i in range(count + 1):
                values[n][i] = values[n][i] @ Quaternion().slerp(fix, F.ramp(i / count, .55, 1).item())
        lift[count] = lift[0]
    for b in bones:
        b.rotation_mode = "QUATERNION"
        # Blinks, glances and syllables are too quick for a thinned clip.
        thin = 1 if b.name == "Jaw" or b.name.endswith(("Lid", "Eye")) else step
        for i in range(count + 1):
            if i % thin and i != count:
                continue
            # Clips start at zero: the exporter keeps timeline seconds.
            b.rotation_quaternion = values[b.name][i]
            b.keyframe_insert("rotation_quaternion", frame=i, group=b.name)
            if b.name == "Hips":
                b.location = lift[i]
                b.keyframe_insert("location", frame=i, group=b.name)
    data = arm.animation_data
    slot = data.action_slot
    data.action = None
    nla = data.nla_tracks.new()
    nla.name = name
    strip = nla.strips.new(name, 0, action)
    strip.action_slot = slot
    nla.mute = True
    print("CLIP", name, f"{length:.2f}s")


def breathe(p, t, period=3.0):
    b = math.sin(tau * t / period)
    p["chest"] = p["chest"] + np.array((-1.3 * b, 0, 0))
    p["neck"] = p["neck"] + np.array((.9 * b, 0, 0))
    p["hips"] = p["hips"] + np.array((0, 0, .004 * b))
    for h in ("lh", "rh"):
        p[h] = p[h] + np.array((0, 0, .006 * math.sin(tau * t / period - .5)))


def blinks(*times):
    def apply(p, t):
        for b in times:
            # The lids stay shut for a whole frame wherever the blink falls between keys.
            p["blink"] = max(p["blink"], min(1, max(0, 1.3 * (1 - abs(t - b) / .12))))
    return apply


def speech(*spans):
    """Syllables with uneven weight, softened at each end of a phrase."""
    def apply(p, t):
        for a, b in spans:
            if a < t < b:
                edge = min(1, (t - a) / .12, (b - t) / .16)
                syllable = abs(math.sin((t - a) * 11.5 + .8 * math.sin((t - a) * 4.3)))
                p["jaw"] = max(p["jaw"], edge * (.18 + .82 * syllable ** 1.4) * (.72 + .28 * math.sin((t - a) * 3.1)))
    return apply


def glances(*looks):
    """Quick saccades that settle: (time, yaw, pitch)."""
    def apply(p, t):
        x = y = 0
        for start, yaw, pitch in looks:
            k = F.ramp(t, start, start + .09).item()
            x, y = x + (yaw - x) * k, y + (pitch - y) * k
        p["gaze"] = np.array((x, y))
    return apply


def layers(*fs):
    def apply(p, t):
        for f in fs:
            f(p, t)
    return apply


def stride(period, reach, height, bob, crouch, sway, stance=.56, rise=.9):
    """Heel-to-toe foot paths under the gown, with counter-turning hips.

    A planted foot travels 2 * reach in stance * period; src/kazkaModel.ts moves her at that speed.
    """
    def apply(p, t):
        ph = t / period
        for s, offset, sign in (("l", 0, 1), ("r", .5, -1)):
            u = (ph + offset) % 1
            if u < stance:
                y, z = -reach + 2 * reach * (u / stance), 0
            else:
                k = (u - stance) / (1 - stance)
                e = k * k * (3 - 2 * k)
                y, z = reach - 2 * reach * e, height * math.sin(math.pi * k)
            p[s + "t"] = np.array((sign * .072, .02 + y, .115 + z))
            p[s + "h"] = p[s + "h"] + np.array((0, (.035 + reach * .12) * math.cos(tau * (ph + offset)), .012 * math.sin(tau * (ph + offset) * 1)))
        p["hips"] = p["hips"] + np.array((sway * .012 * math.sin(tau * ph + .6), 0, -crouch + bob * math.cos(2 * tau * ph + rise)))
        p["turn"] = p["turn"] + np.array((0, 1.6 * sway * math.sin(tau * ph + .6), 5.5 * math.cos(tau * ph)))
        p["chest"] = p["chest"] + np.array((0, -1.2 * sway * math.sin(tau * ph + .6), -8 * math.cos(tau * ph)))
        p["head"] = p["head"] + np.array((-1.0 * math.cos(2 * tau * ph), 0, 2.4 * math.cos(tau * ph)))
    return apply


WIDE = dict(lh=(.44, -.27, 1.62), lf=(.62, -.62, .42), lp=(-.1, -.35, 1), lg="open", le=(.8, .5, -.8),
            rh=(-.44, -.27, 1.62), rf=(-.62, -.62, .42), rp=(.1, -.35, 1), rg="open", re=(-.8, .5, -.8))


def all_clips(arm):
    bake(arm, "Idle", [
        (0, dict(head=(3, 0, 0))),
        (1.3, dict(hips=(.008, 0, 0), turn=(0, 1, 2), head=(1, 3, -4))),
        (2.3, dict(rh=(-.270, -.330, 1.560), rf=(-.25, -.85, .30), rp=(.30, -.10, 1), rg="open", chest=(0, 1, -5), head=(-2, 4, -10), hips=(-.010, 0, -.002))),
        (3.3, dict(rh=(-.360, -.300, 1.600), rf=(-.55, -.70, .38), rg="fan", chest=(-2, 2, -8), head=(-3, 5, -13))),
        (4.4, dict(rh=(-.100, -.300, 1.450), rf=(.70, -.52, .05), rp=(0, .30, 1), rg="soft", chest=(0, 0, 0), head=(2, -2, 4))),
        (5.2, dict(lh=(.215, -.330, 1.500), lf=(.10, -.90, .25), lp=(-.25, -.10, 1), lg="open", chest=(0, -1, 4), head=(0, -4, 8), hips=(.012, 0, 0))),
        (6.2, dict(lh=(.250, -.330, 1.535), lf=(.25, -.86, .34), chest=(-1, -2, 5), head=(-1, -5, 9))),
        (7.2, dict(lh=(.130, -.272, 1.395), lf=(-.76, -.50, -.05), lp=(0, .25, 1), lg="soft", chest=(0, 0, 1), head=(4, 0, 1))),
        (8.0, {})], True, overlay=layers(lambda p, t: breathe(p, t, 4.0), blinks(.7, 3.9, 4.15, 6.9),
        speech((1.5, 2.6), (2.85, 3.7), (4.9, 5.7), (5.9, 6.6)), glances((1.2, -9, 1), (3.95, 0, 0), (4.7, 9, 0), (6.8, 0, 3), (7.6, 0, 0))), step=2)
    hold = dict(lh=(.200, -.240, 1.300), lf=(-.12, -.55, -.82), lp=(-.92, 0, .2), rh=(-.200, -.240, 1.300), rf=(.12, -.55, -.82), rp=(.92, 0, .2),
                spine=(3, 0, 0), chest=(2, 0, 0), head=(-4, 0, 0))
    bake(arm, "Walk", [(0, hold), (.7, {})], True, (0, .22, 0), stride(.7, .28, .035, .012, .040, 1, .52))
    dash = dict(lh=(.330, -.020, 1.330), lf=(.42, .25, -.86), lp=(-.8, .5, -.1), le=(.6, 1, .2), rh=(-.330, -.020, 1.330), rf=(-.42, .25, -.86), rp=(.8, .5, -.1), re=(-.6, 1, .2),
                turn=(9, 0, 0), spine=(8, 0, 0), chest=(4, 0, 0), neck=(-8, 0, 0), head=(-11, 0, 0))
    # Both feet leave the ground between strides, so the hips dip at each landing.
    bake(arm, "Run", [(0, dash), (.5, {})], True, (0, .50, .05), stride(.5, .28, .05, .022, .045, 1.2, .30, 1.26))

    release = dict(spine=(10, 0, 0), chest=(9, 0, 6), head=(-10, 0, -4), hips=(0, -.05, -.030))
    # Qombucha: cup the brew, stir it, lift it overhead and hurl it.
    bake(arm, "Qombucha", [
        (0, {}),
        (.26, dict(lh=(.060, -.330, 1.500), lf=(-.55, -.80, .05), lp=(0, 0, 1), lg="cup", rh=(-.060, -.330, 1.700), rf=(.60, -.70, -.35), rp=(0, 0, -1), rg="fan", spine=(4, 0, 0), head=(12, 0, 3))),
        (.42, dict(rh=(.055, -.400, 1.690), head=(12, 0, -4), chest=(0, 0, 5))),
        (.56, dict(rh=(-.010, -.255, 1.690), chest=(0, 0, 0))),
        (.70, dict(rh=(-.090, -.350, 1.690), chest=(0, 0, -5), head=(10, 0, 5))),
        (.96, dict(lh=(.110, -.060, 2.250), lf=(-.35, .10, .93), lp=(-.4, -.9, .1), le=(1, .2, 0), lg="cup", rh=(-.110, -.060, 2.250), rf=(.35, .10, .93), rp=(.4, -.9, .1), re=(-1, .2, 0), rg="cup",
                   spine=(-9, 0, 0), chest=(-10, 0, 0), neck=(-4, 0, 0), head=(-6, 0, 0), hips=(0, .035, .015), rt=(-.09, .10, .13))),
        (1.12, dict(lh=(.130, -.420, 1.800), lf=(.05, -.98, .10), lp=(-.2, -.1, -.95), lg="open", le=(1, .1, -.5), rh=(-.130, -.420, 1.800), rf=(-.05, -.98, .10), rp=(.2, -.1, -.95), re=(-1, .1, -.5), rg="open",
                    lt=(.085, -.15, .115), rt=(-.09, .12, .13), neck=(-2, 0, 0), **{**release, "chest": (9, 0, 0), "head": (-9, 0, 0)})),
        (1.34, dict(lh=(.180, -.400, 1.560), rh=(-.180, -.400, 1.560), spine=(13, 0, 0), hips=(0, -.06, -.05))),
        (2.0, dict(STANCE))], overlay=layers(blinks(.12, 1.72), glances((.2, 0, 9), (.8, 0, -8), (1.05, 0, 0))))
    # Escalation: the crimson thread is drawn higher on three beats, then cast down.
    bake(arm, "Escalation", [
        (0, {}),
        (.22, dict(lh=(.150, -.300, 1.330), lf=(-.40, -.88, .1), lp=(0, 0, 1), lg="open", rh=(-.080, -.330, 1.420), rf=(.45, -.75, -.30), rp=(.2, .1, -1), rg="pinch", spine=(6, 0, 0), chest=(0, 0, 8), head=(12, 0, 4))),
        (.40, dict(rh=(-.200, -.340, 1.700), rf=(.10, -.75, .60), rp=(.5, -.6, -.5), chest=(0, 0, -2), head=(4, 0, -5), hips=(0, 0, .008))),
        (.50, dict(rh=(-.190, -.340, 1.680))),
        (.68, dict(rh=(-.260, -.270, 1.940), rf=(.05, -.45, .90), spine=(0, 0, 0), chest=(-3, 0, -9), head=(-6, 0, -9), hips=(0, .01, .018))),
        (.78, dict(rh=(-.250, -.270, 1.915))),
        (1.00, dict(rh=(-.180, -.080, 2.260), rf=(.12, -.05, .99), rp=(.2, -.95, 0), re=(-1, .3, 0), rg="fist", lh=(.420, -.150, 1.480), lf=(.75, -.45, .2), lp=(0, -.2, 1), lg="fan",
                    spine=(-7, 0, 0), chest=(-8, 0, -14), head=(-9, 4, 4), hips=(0, .025, .030))),
        (1.16, dict(rh=(-.060, -.500, 1.620), rf=(.10, -.92, -.35), rp=(.1, -.3, -.95), re=(-1, .2, -.3), rg="open", lh=(.360, -.100, 1.380), lt=(.08, .10, .13), rt=(-.085, -.16, .115), **{**release, "chest": (10, 0, 16)})),
        (1.36, dict(rh=(.030, -.430, 1.400), rf=(.25, -.80, -.55), spine=(15, 0, 0), chest=(10, 0, 20), hips=(0, -.055, -.055))),
        (2.05, dict(STANCE))], overlay=layers(blinks(.10, 1.75), speech((.18, 1.0)), glances((.3, -10, 0), (.66, -8, -9), (1.05, 0, 0))))
    # Mockingjay: a whistle into cupped palms, then a wing-spread release.
    bake(arm, "Mockingjay", [
        (0, {}),
        (.34, dict(lh=(.055, -.245, 1.800), lf=(-.30, -.55, .78), lp=(-.8, .55, .05), lg="cup", le=(1, 0, -.8), rh=(-.055, -.245, 1.800), rf=(.30, -.55, .78), rp=(.8, .55, .05), rg="cup", re=(-1, 0, -.8),
                   head=(13, 0, 0), spine=(3, 0, 0), chest=(3, 0, 0), blink=.55)),
        (.66, dict(lh=(.050, -.255, 1.815), rh=(-.050, -.255, 1.815), head=(15, 0, 3), blink=.62, hips=(0, 0, -.018))),
        (.82, dict(lh=(.070, -.220, 1.700), rh=(-.070, -.220, 1.700), spine=(-3, 0, 0), chest=(-2, 0, 0), blink=0, hips=(0, .025, -.035), head=(6, 0, 0))),
        (1.00, dict(lh=(.210, -.420, 1.960), lf=(.35, -.62, .70), lp=(-.35, -.65, .60), lg="fan", rh=(-.210, -.420, 1.960), rf=(-.35, -.62, .70), rp=(.35, -.65, .60), rg="fan",
                    spine=(3, 0, 0), chest=(-8, 0, 0), head=(-14, 0, 0), hips=(0, -.03, .035), lt=(.08, .03, .15), rt=(-.08, .03, .15))),
        (1.22, dict(lh=(.560, -.150, 1.960), lf=(.86, -.20, .46), lp=(.1, -.95, .1), rh=(-.560, -.150, 1.960), rf=(-.86, -.20, .46), rp=(-.1, -.95, .1), chest=(-11, 0, 0), head=(-12, 0, 0), hips=(0, -.02, .020))),
        (1.48, dict(lh=(.500, -.180, 1.640), lf=(.86, -.40, -.20), rh=(-.500, -.180, 1.640), rf=(-.86, -.40, -.20), chest=(-3, 0, 0), head=(-4, 0, 0), hips=(0, 0, 0), lt=(.085, .02, .115), rt=(-.085, .02, .115))),
        (2.1, dict(STANCE))], overlay=layers(blinks(1.8), glances((.9, 0, -9), (1.5, 0, 0))))
    bake(arm, "Attack", [
        (0, {}),
        (.24, dict(rh=(-.330, -.060, 1.860), rf=(-.10, .10, .95), rp=(.3, -.9, 0), rg="cup", chest=(-3, 0, -18), spine=(-2, 0, -4), head=(0, 0, 14), lh=(.200, -.330, 1.480), lf=(-.2, -.9, .2), lg="open")),
        (.42, dict(rh=(-.040, -.500, 1.700), rf=(.15, -.98, .05), rp=(.5, -.1, -.85), rg="open", chest=(5, 0, 18), spine=(6, 0, 5), head=(-4, 0, -14), hips=(0, -.045, -.02), rt=(-.085, -.10, .115))),
        (.60, dict(rh=(.120, -.420, 1.580), rf=(.45, -.86, -.15), chest=(6, 0, 23))),
        (1.15, dict(STANCE))])
    bake(arm, "Ward", [
        (0, {}),
        (.20, dict(lh=(-.070, -.370, 1.720), lf=(-.52, -.10, .84), lp=(.15, -.98, 0), lg="fan", le=(1, .1, -.5), rh=(.070, -.395, 1.700), rf=(.52, -.10, .84), rp=(-.15, -.98, 0), rg="fan", re=(-1, .1, -.5),
                   spine=(-7, 0, 0), chest=(-3, 0, 0), head=(9, 0, 0), hips=(0, .050, -.045), lt=(.09, .13, .125))),
        (.42, dict(lh=(.180, -.440, 1.740), lf=(.12, -.15, .97), lp=(0, -1, 0), rh=(-.180, -.440, 1.740), rf=(-.12, -.15, .97), rp=(0, -1, 0), spine=(-2, 0, 0), hips=(0, .03, -.03), head=(4, 0, 0))),
        (.80, dict(lh=(.195, -.425, 1.720), rh=(-.195, -.425, 1.720))),
        (1.35, dict(STANCE))])
    bake(arm, "Narrate", [
        (0, {}),
        (.45, dict(lh=(.050, -.330, 1.520), lf=(-.3, -.85, .4), lp=(-.3, 0, 1), rh=(-.050, -.330, 1.520), rf=(.3, -.85, .4), rp=(.3, 0, 1), lg="cup", rg="cup", head=(12, 0, 0), spine=(4, 0, 0), blink=.5)),
        (1.05, dict(WIDE, spine=(-3, 0, 0), chest=(-6, 0, 0), head=(-10, 0, 0), hips=(0, 0, .030), blink=0)),
        (1.75, dict(lh=(.500, -.200, 1.760), rh=(-.500, -.200, 1.760), chest=(-8, 0, 0), head=(-14, 0, 0))),
        (2.6, dict(STANCE))], overlay=layers(speech((.5, 1.25), (1.4, 2.15)), glances((.9, 0, -7), (2.2, 0, 0))))
    # Fall: a hand to the brow, the knees give way, and the gown pools around her.
    bake(arm, "Fall", [
        (0, {}),
        (.35, dict(chest=(-9, 0, 6), spine=(-6, 0, 0), head=(-14, 5, 8), hips=(0, .04, -.01), rh=(-.060, -.235, 2.140), rf=(.80, -.1, .45), rp=(.1, -.95, .1), re=(-1, -.1, -.2), rg="soft", lh=(.360, -.120, 1.420), lf=(.6, -.5, -.4), lg="open")),
        (.95, dict(hips=(.01, .02, -.36), turn=(6, 0, 6), spine=(8, 0, 0), chest=(8, 0, 0), head=(14, 6, 4), rh=(-.200, -.270, 1.640), rf=(.4, -.7, -.3), lh=(.300, -.200, 1.340), blink=.4, lt=(.10, .30, .10), rt=(-.10, .34, .10))),
        (1.45, dict(hips=(.02, .03, -.47), turn=(10, 3, 7), spine=(20, 4, 0), chest=(15, 4, 4), neck=(10, 0, 0), head=(20, 8, 6), rh=(-.090, -.330, 1.330), rf=(.65, -.65, -.35), rp=(0, .2, 1), lh=(.110, -.330, 1.300), lf=(-.65, -.65, -.35), lp=(0, .2, 1), lg="soft", blink=.9,
                    lt=(.12, .42, .08), rt=(-.12, .44, .08))),
        (1.95, dict(hips=(.02, .03, -.49), spine=(25, 5, 0), chest=(19, 5, 5), neck=(13, 0, 0), head=(24, 10, 7), blink=1)),
        (2.4, dict(spine=(24, 5, 0), head=(23, 10, 7)))])
