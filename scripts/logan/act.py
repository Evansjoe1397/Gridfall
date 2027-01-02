"""Logan's performances: one clip for each of his fifteen cards, and everything he does between them.

Poses are written as hand and foot targets with body turns. A solver finds the limbs, then pendulums move robe,
cape, hair, hat and charms. Key interpolation and clip baking are shared with scripts/kazka/animate.py.

CUES lists, in seconds, when a spell leaves his hands, a shield stands or a jump happens. export writes them to
a JSON file next to the model, so that effects can be tied to the movement.
"""
import json
import math
import sys

import numpy as np
from mathutils import Matrix, Quaternion, Vector

import animate as A
import rig as R
from animate import blinks, breathe, frame, glances, layers, quat, speech, swing
from kit import ramp, tau, unit, vec

F = R.F
SIDES = (("l", "Left", 1), ("r", "Right", -1))
FINGERS = ("Thumb", "Index", "Middle", "Ring", "Little")
# Flexion in degrees: thumb, index, middle, ring, little.
A.HANDS.clear()
A.HANDS.update(soft=(8, 16, 21, 26, 31), open=(-6, -4, -2, 0, 3), fan=(-16, -8, -4, -2, 0), claw=(14, 30, 33, 36, 40), cup=(20, 26, 28, 30, 33), fist=(40, 80, 84, 86, 86),
               point=(36, 0, 68, 76, 80), seal=(40, 0, 2, 74, 80), pinch=(30, 42, 34, 24, 16), hush=(34, 3, 74, 80, 84), cradle=(6, 12, 15, 18, 22))
A.STANCE.clear()
A.STANCE.update(
    hips=(-.014, .004, -.006), turn=(0, -1.5, -4), spine=(-1, 1, 0), chest=(-2, 1, 2), neck=(1, 0, 0), head=(2, 0, 3), blink=.06, jaw=0, brow=0, gaze=(0, 0),
    lh=(.345, -.070, 1.190), lf=(-.06, -.34, -.94), lp=(-1, -.16, .06), le=(.55, .85, -.1), lg="soft", ls=0,
    rh=(-.330, -.110, 1.215), rf=(.08, -.48, -.87), rp=(1, -.12, .10), re=(-.60, .80, -.1), rg="soft", rs=0,
    lt=(.140, -.060, .108), rt=(-.120, .060, .108), lk=(.16, 0, 0), rk=(-.12, 0, 0),
    la=(0, 6), ra=(0, -12),  # Feet: heel lift and turn.
    yaw=0, gust=(0, 0, 0), hat=(0, 0, 0),
    lie=0,  # 1 when he lies on the ground: his clothes then spread over it instead of hanging round him.
)
REST = dict(A.STANCE)
LIMBS = [s + k for s in "lr" for k in "hfpet"]


class Actor:
    def __init__(self):
        J = F.JOINTS
        self.head = {n: Vector(a) for n, (a, b, p) in J.items()}
        self.axis = {n: Vector(b) - Vector(a) for n, (a, b, p) in J.items()}
        self.parent = {n: p for n, (a, b, p) in J.items()}
        self.soft = {}
        for n in J:  # Stiffness, damping, and how strongly the parent sets the resting direction.
            last = n[-1]
            if n.startswith("Skirt"):
                self.soft[n] = (48, 7.6, .30) if last == "A" else (34, 6.2, .12)
            elif n.startswith(("Charm", "Tassel")):
                self.soft[n] = (58, 5.0, .10) if last == "1" else (44, 3.9, .20)
            elif n.startswith("Cape"):
                self.soft[n] = {"A": (46, 7.0, .42), "B": (30, 5.4, .45), "C": (24, 4.6, .50)}[last]
            elif n.startswith(("Hair", "LeftLock", "RightLock")):
                self.soft[n] = {"1": (80, 9.0, .45), "2": (54, 7.0, .40), "3": (42, 5.8, .45)}[last]
            elif n.startswith("HatTip"):
                self.soft[n] = {"1": (165, 9.5, 1), "2": (105, 7.0, 1), "3": (58, 3.6, .15)}[last]
            elif n.endswith("Sleeve"):
                self.soft[n] = (60, 6.8, .15)
        self.cloth_first = [n for n in self.soft if n.startswith("Skirt")]
        self.cloth_then = [n for n in self.soft if not n.startswith("Skirt")]
        self.gown()
        # Hair and cape may come as close to the body as they lie at rest, never closer.
        self.room = {}
        pos, D = {n: v.copy() for n, v in self.head.items()}, {n: Quaternion() for n in J}
        self.tip = {n: self.head[n] + self.axis[n] for n in self.soft}
        for n in self.cloth_then:
            tip = self.head[n] + self.axis[n]
            if n.startswith(("Cape", "Charm", "Tassel")):
                flat, a, r = self.around(tip, pos, D)
                self.room[n] = min(.050 if n.startswith("Cape") else .034, r - self.robe(a, tip.z, pos, D))
            elif n in self.soft and n.startswith(("Hair", "LeftLock", "RightLock")):
                v = tip - self.head["Chest"]
                self.room[n] = min(1, math.hypot(v.x / .225, v.y / .190) * .985)
        self.reset()

    def reset(self):
        self.tip, self.speed, self.way = {}, {}, {}

    # -------------------------------------------------- the robe against his legs
    def gown(self):
        a, z = (v.ravel() for v in np.meshgrid(np.linspace(0, tau, 40, endpoint=False), np.linspace(1.17, R.HEM, 14), indexing="ij"))
        cloth = R.skirt_at(z, a, -.012)
        weights = R.skirt_weights(cloth)
        self.bones = ["Hips"] + [f"Skirt{i}{part}" for i in range(R.SKIRT_N) for part in "AB"]
        self.share = np.stack([weights[:, R.index(n)] for n in self.bones])
        self.cloth = np.stack([cloth - np.array(self.head[n]) for n in self.bones])
        self.outward = np.stack([np.sin(a), -np.cos(a), 0 * a], -1)
        self.lever = np.stack([np.clip((self.head[n].z - z) / max(.01, -self.axis[n].z), .35, 1.2) for n in self.bones])

    def press(self, D, pos):
        """Lay the robe over both legs: no part of the cloth may rest inside a limb."""
        centres, radii, roof = [], [], 1.6 - 1.28 * float(ramp(self.lie, .70, 1))
        for _, side, _ in SIDES:
            for a, r0, r1 in ((f"{side}UpLeg", .092, .066), (f"{side}Leg", .062, .040), (f"{side}Foot", .042, .036))[:2 if self.lie > .5 else 3]:  # Lying down, his toes point up past the hem.
                for t in np.linspace(0, 1, 9):
                    centres.append(pos[a] + D[a] @ self.axis[a] * float(t))
                    radii.append(r0 + (r1 - r0) * t + .022)
        centres, radii = np.array(centres), np.array(radii)
        for _ in range(40):
            turn = {n: np.array(D[n].to_matrix()) for n in self.bones}
            points = sum(self.share[i][:, None] * (self.cloth[i] @ turn[n].T + np.array(pos[n])) for i, n in enumerate(self.bones))
            out = self.outward @ turn["Hips"].T
            reach = centres[None] - points[:, None]
            along = np.einsum("pck,pk->pc", reach, out)
            across = np.maximum(radii ** 2 - (reach ** 2).sum(-1) + along ** 2, 0)
            need = np.where(across > 0, along + np.sqrt(across), 0).max(1).clip(0, .42)
            if need.max() < .002:
                break
            for i, n in enumerate(self.bones[1:], 1):
                # Lying down, a panel answers only for its own cloth; tight spots at the hips would otherwise lift the hem.
                share = np.where(self.share[i] > .35, self.share[i], 0) if self.lie > .35 else self.share[i]
                push = need * share / self.lever[i]
                k = int(push.argmax())
                shove = Vector(out[k]) * float(push[k]) * .4
                q = self.parent[n]
                before = pos[n]
                pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
                self.tip[n] = self.tip[n] + (pos[n] - before) + shove
                self.tip[n] = pos[n] + (self.tip[n] - pos[n]).normalized() * self.axis[n].length
                level_z = min(roof, max(self.tip[n].z, .082 * float(ramp(self.lie, 0, .4))))
                if self.lie and level_z != self.tip[n].z:  # Wool falls flat over his shins, and lies on the floor.
                    drop = max(-.99 * self.axis[n].length, min(.99 * self.axis[n].length, level_z - pos[n].z))
                    level = Vector((self.tip[n].x - pos[n].x, self.tip[n].y - pos[n].y, 0)).normalized()
                    self.tip[n] = pos[n] + level * math.sqrt(max(self.axis[n].length ** 2 - drop ** 2, 1e-6)) + Vector((0, 0, drop))
                if shove.length > 1e-6:
                    away = shove.normalized()
                    self.speed[n] = self.speed[n] - away * min(0, self.speed[n].dot(away))
                D[n] = swing(D[q] @ self.axis[n], self.tip[n] - pos[n]) @ D[q]
        if self.lie:  # The floor has the last word.
            for n in self.bones[1:]:
                q = self.parent[n]
                pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
                base = D[q] @ self.axis[n]
                self.tip[n], self.speed[n] = self.settle(n, pos[n] + D[n] @ self.axis[n], self.speed[n], pos, base)
                D[n] = swing(base, self.tip[n] - pos[n]) @ D[q]
        if self.lie > .35:  # The top of the robe, for the belt charms to rest on.
            turn = {n: np.array(D[n].to_matrix()) for n in self.bones}
            points = sum(self.share[i][:, None] * (self.cloth[i] @ turn[n].T + np.array(pos[n])) for i, n in enumerate(self.bones))
            self.sheet = points[(self.outward @ turn["Hips"].T)[:, 2] > .2]

    def around(self, p, pos, D):
        """Direction from the axis of his hips, bearing (0 = front) and distance."""
        yaw = D["Hips"].to_euler("XYZ").z
        v = Matrix.Rotation(-yaw, 3, "Z") @ (p - pos["Hips"])
        return Vector((v.x, v.y, 0)), math.atan2(v.x, -v.y), math.hypot(v.x, v.y)

    def robe(self, a, z, pos, D):
        """How far the robe, as it hangs now, reaches from the axis at bearing `a` and height `z`."""
        out, at = [], []
        for i in range(R.SKIRT_N):
            A_, B = f"Skirt{i}A", f"Skirt{i}B"
            line = [pos["Hips"] + D["Hips"] @ (self.head[A_] - self.head["Hips"]), self.tip[A_], self.tip[B]]
            if z >= line[0].z:
                q = line[0]
            elif z <= line[2].z:
                q = line[2]
            else:
                k = 1 if z > line[1].z else 2
                u, v = line[k - 1], line[k]
                q = u.lerp(v, (u.z - z) / max(u.z - v.z, 1e-4))
            _, b, r = self.around(q, pos, D)
            at.append(b), out.append(r)
        order = np.argsort(at)
        return float(np.interp(a, np.array(at)[order], np.array(out)[order], period=tau))

    def collide(self, n, tip, pos, D):
        if self.lie > .35 and n.startswith(("Charm", "Tassel")):
            near = self.sheet[np.argsort(np.hypot(self.sheet[:, 0] - tip.x, self.sheet[:, 1] - tip.y))[:3], 2].max()
            return Vector((tip.x, tip.y, float(near) + .035))
        if self.lie > .35 and not n.startswith("HatTip"):
            return Vector((tip.x, tip.y, max(tip.z, .035 if n.startswith(("Hair", "LeftLock", "RightLock")) else .022 if n.startswith("Cape") else .055)))
        if n.startswith("Skirt"):
            d = tip - pos[n]
            floor = .050 + .070 * math.hypot(d.x, d.y) / max(d.length, 1e-6)
            return Vector((tip.x, tip.y, max(tip.z, floor)))
        if n.startswith(("Cape", "Charm", "Tassel")):
            tip = Vector((tip.x, tip.y, max(tip.z, .045)))
            flat, a, r = self.around(tip, pos, D)
            if n.startswith("Cape"):  # However fast he turns, the cape stays behind him.
                home = float(R.CAPE_ANGLES[int(n[4])])
                off = (a - home + math.pi) % tau - math.pi
                if abs(off) > .60:
                    a = home + math.copysign(.60, off)
                    flat = Vector((math.sin(a), -math.cos(a), 0)) * r
                    yaw = D["Hips"].to_euler("XYZ").z
                    foot = pos["Hips"] + Matrix.Rotation(yaw, 3, "Z") @ flat
                    tip = Vector((foot.x, foot.y, tip.z))
            least = self.limit[n] if n in self.limit else self.limit.setdefault(n, self.robe(a, tip.z, pos, D) + self.room[n])
            if r < least:
                yaw = D["Hips"].to_euler("XYZ").z
                tip = tip + Matrix.Rotation(yaw, 3, "Z") @ (flat.normalized() * (least - r))
        elif n in self.room:
            back = D["Chest"].inverted()
            v = back @ (tip - pos["Chest"])
            if -.26 < v.z < .32:
                e = math.hypot(v.x / .225, v.y / .190)
                if e < self.room[n]:
                    front = "Lock" in n
                    w = Vector((v.x * .5, -abs(v.y) - .03 if front else abs(v.y) + .03, 0)).normalized()
                    tip = tip + D["Chest"] @ (w * (self.room[n] - e) * .20)
        return tip

    # -------------------------------------------------- one pose
    def pose(self, p, dt, wind, extra):
        p = dict(p)
        turn = np.array(Matrix.Rotation(math.radians(float(p["yaw"])), 3, "Z"))
        for name in LIMBS:
            p[name] = turn @ np.array(p[name], float)
        p["hips"] = turn @ np.array(p["hips"], float)
        p["turn"] = np.array(p["turn"], float) + (0, 0, float(p["yaw"]))
        D, pos = {}, {}

        def place(n, local=None, world=None):
            q = self.parent[n]
            if q is None:
                pos[n], D[n] = self.head[n] + Vector(p["hips"]), local
            else:
                pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
                D[n] = world if world is not None else D[q] @ (local or Quaternion())

        place("Hips", quat(p["turn"]))
        for n in ("Spine", "Chest", "Neck", "Head"):
            place(n, quat(p[n.lower()]))
        place("Hat", quat(p["hat"]))
        place("Jaw", quat((max(0, p["jaw"]) * 9, 0, 0)))
        root = Vector((0, .01, 1.45))
        carry = pos["Spine"] + D["Spine"] @ (root - self.head["Spine"]) - root
        for s, side, sign in SIDES:
            place(f"{side}Lid", quat((max(0, p["blink"]) * 40, 0, 0)))
            place(f"{side}Eye", quat((p["gaze"][1], 0, p["gaze"][0])))
            place(f"{side}Brow", quat((-float(p["brow"]) * 9, -sign * float(p["brow"]) * 5, 0)))
            self.arm(s, side, sign, p, carry, D, pos, place)
            self.leg(s, side, sign, p, turn, D, pos, place)
        self.limit, self.lie = {}, float(p["lie"])
        wind = Vector(wind) + Vector(p["gust"])
        for n in self.cloth_first:
            self.hang(n, D, pos, dt, wind)
        self.press(D, pos)
        for n in self.cloth_then:
            self.hang(n, D, pos, dt, wind)
        return D, pos

    def arm(self, s, side, sign, p, carry, D, pos, place):
        clavicle, arm, fore, hand = (f"{side}{n}" for n in ("Shoulder", "Arm", "ForeArm", "Hand"))
        goal = Vector(p[s + "h"]) + carry
        place(clavicle)
        rest = self.axis[arm]
        start = pos[clavicle] + D["Chest"] @ (self.head[arm] - self.head[clavicle])
        # The collarbone follows a raised or outstretched arm part of the way.
        lift = swing(rest, D["Chest"].inverted() @ (goal - start))
        D[clavicle] = D["Chest"] @ Quaternion().slerp(lift, .20 if (goal - start).z > -.25 else .08)
        place(arm)
        S = pos[arm]
        l1, l2 = self.axis[arm].length, self.axis[fore].length
        v = goal - S
        reach = min(v.length, (l1 + l2) * .992)
        v.normalize()
        cos = max(-1, min(1, (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)))
        pole = Vector(p[s + "e"])
        pole = (pole - v * pole.dot(v)).normalized()
        elbow = S + v * (l1 * cos) + pole * (l1 * math.sqrt(1 - cos * cos))
        D[arm] = swing(D["Chest"] @ rest, elbow - S) @ D["Chest"]
        place(fore, world=Quaternion())
        D[fore] = swing(D[arm] @ self.axis[fore], S + v * reach - pos[fore]) @ D[arm]
        # The hand has an authored aim; its twist is spread along the forearm.
        d, palm = self.axis[fore].normalized(), Vector((0, 0, -1))
        aim = frame(p[s + "f"], p[s + "p"]) @ frame(d, palm).inverted()
        local = D[fore].inverted() @ aim
        twist = 2 * math.atan2(Vector((local.x, local.y, local.z)).dot(d), local.w)
        twist = (twist + math.pi) % tau - math.pi
        bare = D[fore]
        D[fore] = bare @ Quaternion(d, twist * .25)
        place(f"{side}Twist", world=bare @ Quaternion(d, twist * .72))
        place(hand, world=aim)
        place(f"{side}Palm")
        across = d.cross(palm).normalized()
        flat = (palm - d * palm.dot(d)).normalized()
        wide = 1 if flat.cross(d).y < 0 else -1  # Towards the thumb.
        for name, c in zip(FINGERS, p[s + "g"]):
            c = float(c)
            if name == "Thumb":
                axis = (across * .45 + flat * -.25 * sign * wide * sign + d * .55 * sign).normalized()
                place(f"{side}Thumb1", Quaternion(axis, math.radians(c * .8)) @ Quaternion(flat, math.radians(wide * float(p[s + "s"]) * .8)))
                place(f"{side}Thumb2", Quaternion(across, math.radians(c * .55)))
                place(f"{side}Thumb3", Quaternion(across, math.radians(c * .75 + 2)))
                continue
            apart = {"Index": .8, "Middle": .1, "Ring": -.55, "Little": -1.2}[name] * float(p[s + "s"]) * wide
            place(f"{side}{name}1", Quaternion(flat, math.radians(apart)) @ Quaternion(across, math.radians(c)))
            place(f"{side}{name}2", Quaternion(across, math.radians(c * 1.10 + 3)))
            place(f"{side}{name}3", Quaternion(across, math.radians(max(0, c) * .62 + 2)))

    def leg(self, s, side, sign, p, turn, D, pos, place):
        up, leg, foot = f"{side}UpLeg", f"{side}Leg", f"{side}Foot"
        heel, way = (float(v) for v in p[s + "a"])
        yaw = math.radians(way + float(p["yaw"]))
        flat = Matrix.Rotation(yaw, 3, "Z").to_quaternion()
        world = flat @ Matrix.Rotation(math.radians(heel), 3, "X").to_quaternion()
        ball = self.axis[foot]
        goal = Vector(p[s + "t"]) + flat @ ball - world @ ball  # He rolls over the ball of the foot.
        place(up)
        a = pos[up]
        l1, l2 = self.axis[up].length, self.axis[leg].length
        v = goal - a
        reach = min(v.length, (l1 + l2) * .9985)
        v.normalize()
        cos = max(-1, min(1, (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)))
        pole = D["Hips"].slerp(flat, .5) @ (Vector((sign * .10, -1, .12)) + Vector(p[s + "k"]))
        pole = (pole - v * pole.dot(v)).normalized()
        knee = a + v * (l1 * cos) + pole * (l1 * math.sqrt(1 - cos * cos))
        D[up] = swing(D["Hips"] @ self.axis[up], knee - a) @ D["Hips"]
        place(leg, world=Quaternion())
        D[leg] = swing(D[up] @ self.axis[leg], a + v * reach - pos[leg]) @ D[up]
        place(foot, world=world)
        place(f"{side}Toes", world=flat @ Matrix.Rotation(math.radians(heel * (.12 if heel > 0 else 1)), 3, "X").to_quaternion())

    def hang(self, n, D, pos, dt, wind):
        k, damp, follow = self.soft[n]
        q = self.parent[n]
        pos[n] = pos[q] + D[q] @ (self.head[n] - self.head[q])
        base = D[q] @ self.axis[n]
        length = base.length
        upright = self.axis[n]
        if not n.endswith("Sleeve") and not n.startswith("HatTip"):  # Hang from gravity but keep the body's heading.
            holder = "Chest" if n.startswith("Cape") else "Head" if n in self.room and not n.startswith(("Charm", "Tassel")) else "Hips"
            yaw = D[holder].to_euler("XYZ").z
            if holder == "Head":  # Hair that lies on his shoulders turns only half as far as his face.
                yaw = yaw * .5 + D["Chest"].to_euler("XYZ").z * .5 if abs(yaw - D["Chest"].to_euler("XYZ").z) < math.pi else yaw
            upright = Matrix.Rotation(yaw, 3, "Z") @ upright
        catch = {"1": .7, "2": 1.3, "3": 1.7, "A": .5, "B": 1.2, "C": 1.7}.get(n[-1], .8) * (.28 if n.startswith("Skirt") else .12 if n.startswith(("HatTip", "Charm", "Tassel")) else 1)
        goal = upright.normalized() * (1 - follow) + base.normalized() * follow
        if self.lie and not n.startswith("HatTip"):
            weight = (1.3 if n[-1] == "A" else 2.8) if n.startswith("Skirt") else .5 if n.startswith("Cape") else .6 if n.startswith(("Charm", "Tassel")) else 1.0
            goal = goal.normalized() * (1 - self.lie) + (base.normalized() + Vector((0, 0, -weight))).normalized() * self.lie
        goal = (goal.normalized() + wind * catch).normalized() * length
        tip, speed = self.tip.get(n, pos[n] + goal), self.speed.get(n, Vector())
        steps = 4
        h = dt / steps
        for _ in range(steps):
            speed = speed + ((pos[n] + goal - tip) * k - speed * damp) * h
            tip = tip + speed * h
            tip = pos[n] + (tip - pos[n]).normalized() * length
            tip = self.collide(n, tip, pos, D)
            if "Lock" in n or n.startswith("Hair"):
                lean = swing(goal, tip - pos[n])
                most = .45 if "Lock" in n else .80
                if lean.angle > most:
                    tip, speed = pos[n] + Quaternion().slerp(lean, most / lean.angle) @ goal, speed * .7
            if n.startswith("HatTip"):  # Felt bends, but it never whips right round.
                lean = swing(base, tip - pos[n])
                if n[-1] != "3" and lean.angle > .55:
                    tip = pos[n] + Quaternion().slerp(lean, .55 / lean.angle) @ base
                    speed = speed * .6
            tip = pos[n] + (tip - pos[n]).normalized() * length
            tip, speed = self.settle(n, tip, speed, pos, base)
        if self.lie and n.startswith("Cape"):  # Heavy cloth does not snap round in a single frame.
            was = self.way.get(n, tip - pos[n])
            lean = swing(was, tip - pos[n])
            if lean.angle > .75:
                tip = pos[n] + Quaternion().slerp(lean, .75 / lean.angle) @ was
                tip, speed = self.settle(n, tip, speed, pos, base)
        self.way[n] = tip - pos[n]
        self.tip[n], self.speed[n] = tip, speed
        D[n] = swing(base, tip - pos[n]) @ D[q]

    def settle(self, n, tip, speed, pos, base):
        """Nothing that hangs on him sinks into the floor he lies on."""
        length = base.length
        ground = .160 if n.startswith("Hair") else .045 if "Lock" in n else .125 if n.startswith("Cape") else .082 + .5 * self.lie * (1 - self.lie) if n.startswith("Skirt") else .055  # Half the thickness of what hangs on it.
        beyond = {"3": 1.75, "C": 1.35}.get(n[-1], 1.0)  # Hair and hem reach past their last joint.
        ground *= float(ramp(self.lie, 0, .4 if n.startswith("Skirt") else .9))
        if self.lie > .05 and pos[n].z + (tip.z - pos[n].z) * beyond < ground and not n.startswith("HatTip"):  # It spreads over the floor at full length.
            drop = max(-.99 * length, min(.99 * length, (ground - pos[n].z) / (beyond if pos[n].z > ground else 1)))
            level = Vector((tip.x - pos[n].x, tip.y - pos[n].y, 0))
            level = level if level.length > .02 * length else Vector((base.x, base.y, 0))
            tip = pos[n] + level.normalized() * math.sqrt(length ** 2 - drop ** 2) + Vector((0, 0, drop))
            speed = Vector((speed.x, speed.y, max(speed.z, 0)))
        return tip, speed


ONLY = next((a.split("=")[1].split(",") for a in sys.argv if a.startswith("--clips=")), None)
CUES = {}


def clip(arm, name, keys, loop=False, wind=(0, 0, 0), overlay=None, step=2, **cues):
    """Bake one clip and note its cues. Poses whose wrist would tumble between two keys are reported."""
    CUES[name] = dict(seconds=round(float(keys[-1][0]), 3), loop=loop, **cues)
    if ONLY and name not in ONLY:
        return
    track = A.Track(keys, loop)
    for t in np.arange(0, keys[-1][0], 1 / 30):
        p = track.at(t)
        for s in "lr":
            f, n = np.array(p[s + "f"]), np.array(p[s + "p"])
            size = min(np.linalg.norm(f), np.linalg.norm(np.cross(unit(f), n)))
            if size < .16:
                print("  tumbling wrist", name, s, round(float(t), 2), round(float(size), 2))
    A.bake(arm, name, keys, loop, wind, overlay, step, Actor)


def stride(period, reach, height, bob, crouch, sway, stance, rise, arms, heel, width, lean=0):
    """Heel-to-toe steps. A planted foot travels 2 * reach in stance * period: that is the speed to move him at."""
    def apply(p, t):
        ph = t / period
        for s, offset, sign in (("l", 0, 1), ("r", .5, -1)):
            u = (ph + offset) % 1
            if u < stance:
                k = u / stance
                y, z = -reach + 2 * reach * k, 0
                tip = -heel * .45 * (1 - ramp(k, 0, .22)) + heel * float(ramp(k, .55, 1)) ** 1.3
            else:
                k = (u - stance) / (1 - stance)
                e = k * k * (3 - 2 * k)
                y, z = reach - 2 * reach * e, height * math.sin(math.pi * k ** .85)
                tip = heel * (1 - ramp(k, 0, .55)) * 1.1 - heel * .45 * ramp(k, .55, 1)
            p[s + "t"] = np.array((sign * width, .010 + y, .108 + z))
            p[s + "a"] = np.array((float(tip), sign * 4))
            swing_ = arms[0 if s == "l" else 1] * math.cos(tau * (ph + offset))
            p[s + "h"] = p[s + "h"] + np.array((0, swing_, .22 * abs(swing_)))
        p["hips"] = p["hips"] + np.array((sway * .012 * math.sin(tau * ph + .6), lean, -crouch + bob * math.cos(2 * tau * ph + rise)))
        p["turn"] = p["turn"] + np.array((0, 1.6 * sway * math.sin(tau * ph + .6), 7 * math.cos(tau * ph)))
        p["chest"] = p["chest"] + np.array((0, -1.2 * sway * math.sin(tau * ph + .6), -11 * math.cos(tau * ph)))
        p["head"] = p["head"] + np.array((-1.0 * math.cos(2 * tau * ph), 0, 4 * math.cos(tau * ph)))
    return apply


def steps(*spans):
    """Lift a foot while it travels: (start, end, side, height)."""
    def apply(p, t):
        for a, b, s, h in spans:
            if a < t < b:
                p[s + "t"] = p[s + "t"] + np.array((0, 0, h * math.sin(math.pi * (t - a) / (b - a))))
    return apply


def strain(a, b, size, hands="lr", rate=13):
    """Hands that fight against something between two times."""
    def apply(p, t):
        if a < t < b:
            k = size * min(1, (t - a) / .08, (b - t) / .12)
            for i, s in enumerate(hands):
                p[s + "h"] = p[s + "h"] + k * np.array((math.sin(tau * rate * t + i * 2), .6 * math.sin(tau * rate * .83 * t + 1 + i), math.sin(tau * rate * 1.17 * t + 2 * i)))
            p["chest"] = p["chest"] + np.array((k * 60 * math.sin(tau * rate * t), 0, 0))
    return apply


def on(*poses, **more):
    """Poses laid over one another; the last word counts."""
    out = {}
    for pose in poses:
        out.update(pose)
    return {**out, **more}


# ---------------------------------------------------------------- shared stances
FACE = on(blink=.02, brow=-1)  # Brows drawn down.
# Left side to the enemy, as in his attack portrait.
LUNGE = on(hips=(.0, -.055, -.150), turn=(3, 0, -30), spine=(3, 0, -8), chest=(2, 0, -12), head=(-4, 0, 46), lt=(.110, -.390, .108), rt=(-.150, .330, .108), la=(0, 4), ra=(24, -38), **FACE)
# Right side to the enemy, as in his defence portraits.
GUARD = on(hips=(.0, .030, -.130), turn=(1, 0, 30), spine=(1, 0, 7), chest=(0, 0, 10), head=(-1, 0, -42), rt=(-.120, -.330, .108), lt=(.160, .300, .108), ra=(0, -4), la=(20, 40), **FACE)
SQUARE = on(hips=(0, -.02, -.130), turn=(4, 0, 0), spine=(3, 0, 0), chest=(2, 0, 0), head=(-5, 0, 0), lt=(.230, -.160, .108), rt=(-.220, .140, .108), la=(0, 12), ra=(6, -20), **FACE)
AWAY_L = on(lh=(.400, .100, 1.400), lf=(.42, -.40, -.60), lp=(.10, -.30, -.90), le=(.7, .8, .1), lg="claw", ls=8)
AWAY_R = on(rh=(-.420, .080, 1.430), rf=(-.35, -.45, .70), rp=(.25, -.50, .75), re=(-.5, .9, -.5), rg="claw", rs=10)
PALMS = on(lf=(.18, -.22, .96), lp=(.0, -1, -.15), rf=(-.18, -.22, .96), rp=(.0, -1, -.15))


def mirror(**pose):
    """The same gesture with the other hand."""
    out = {}
    for k, v in pose.items():
        k = {"l": "r", "r": "l"}[k[0]] + k[1:]
        out[k] = v if isinstance(v, (str, int, float)) else (-v[0], *v[1:]) if k[1] in "hfpetk" else v
    return out


def base_clips(arm):
    quiet = lambda p, t: breathe(p, t, 4.0)
    clip(arm, "Idle", [
        (0, {}),
        (1.8, on(hips=(-.022, .004, -.010), turn=(0, -2.5, -6), chest=(-3, 2, 4), head=(1, 1, -8))),
        # He turns the signet on his thumb while he thinks.
        (3.0, on(rh=(-.150, -.330, 1.420), rf=(.66, -.62, .30), rp=(.10, .55, .80), rg="pinch", re=(-.9, .4, -.5), head=(9, 1, -5), chest=(0, 1, 0))),
        (3.9, on(rh=(-.158, -.338, 1.438), rf=(.60, -.66, .36), rg="cup", head=(11, 2, -3))),
        (5.0, on(rh=(-.325, -.120, 1.215), rf=(.08, -.48, -.87), rp=(1, -.12, .10), re=(-.60, .80, -.1), rg="soft", hips=(-.004, 0, -.004), head=(0, -2, 9), chest=(-2, 0, 0))),
        (6.6, on(head=(-1, -2, 12), turn=(0, -1, -2))),
        (8.0, {})], True, overlay=layers(quiet, blinks(.9, 2.5, 4.5, 6.9), glances((1.3, -8, 0), (2.7, 0, 6), (4.6, 0, 0), (5.3, 9, -1), (7.3, 0, 0))))
    orb = on(lh=(.120, -.370, 1.440), lf=(-.62, -.74, .10), lp=(0, .12, 1), lg="cradle", le=(.9, .5, -.5), rh=(-.100, -.385, 1.660), rf=(.60, -.76, -.05), rp=(0, .05, -1), rg="claw", rs=6, re=(-1, .2, -.2))
    clip(arm, "Idle_Conjure", [
        (0, {}),
        (.9, on(orb, head=(10, 0, 0), chest=(1, 0, 0), spine=(1, 0, 0), brow=-.5)),
        (1.8, on(rh=(.020, -.420, 1.680), rf=(.30, -.92, -.10), lh=(.060, -.330, 1.430), head=(11, 2, 4))),
        (2.7, on(rh=(-.150, -.330, 1.690), rf=(.80, -.52, -.05), lh=(.140, -.400, 1.450), head=(10, -2, -4))),
        # The mana climbs; he lifts it and lets it scatter.
        (3.7, on(lh=(.090, -.390, 1.600), rh=(-.090, -.390, 1.800), lg="cup", head=(3, 0, 0), chest=(-3, 0, 0))),
        (4.0, on(lh=(.200, -.400, 1.710), lf=(-.05, -.90, .42), lp=(-.60, -.25, .70), rh=(-.200, -.400, 1.815), rf=(.10, -.88, .42), rp=(.92, -.10, -.15), rg="soft", head=(-2, 0, 0), chest=(-5, 0, 0))),
        (4.3, on(lh=(.330, -.380, 1.780), lf=(.50, -.55, .66), lp=(-.20, -.40, .90), rh=(-.330, -.380, 1.800), rf=(-.50, -.55, .66), rp=(.20, -.40, .90), lg="fan", rg="fan", ls=12, rs=12, head=(-8, 0, 0), chest=(-7, 0, 0), brow=.6)),
        (5.0, on(lh=(.350, -.370, 1.760), rh=(-.350, -.370, 1.780), head=(-9, 0, 3))),
        (6.2, on({k: REST[k] for k in ("lh", "lf", "lp", "le", "lg", "ls", "rh", "rf", "rp", "re", "rg", "rs")}, head=(3, 0, 2), chest=(-2, 1, 2), brow=0)),
        (7.0, {})], True, overlay=layers(quiet, blinks(.5, 3.3, 5.6), glances((1.0, 0, 7), (3.8, 0, 0), (4.3, 0, -7), (5.5, 0, 0))), release=4.3)
    clip(arm, "Idle_Brim", [
        (0, {}),
        (.60, on(rh=(-.285, -.360, 1.960), rf=(.38, .12, .92), rp=(.86, .35, -.30), rg="pinch", re=(-1, .1, -.5), head=(4, -3, 0), chest=(-1, 1, 5))),
        (.95, on(rh=(-.265, -.325, 1.990), head=(13, -4, 2), blink=.45)),
        (1.50, on(rh=(-.268, -.330, 1.985), head=(12, -4, 1))),
        (2.10, on(rh=(-.330, -.380, 1.860), rf=(.10, -.35, .90), rp=(.80, -.30, -.20), rg="open", head=(-3, 0, 8), blink=.02, chest=(-3, 1, 3))),
        (3.40, {})], overlay=layers(quiet, blinks(2.3), glances((.7, 0, 5), (1.9, 0, 0))))

    down = on(hips=(0, 0, 0), turn=(2, 0, 0), spine=(1, 0, 0), chest=(0, 0, 0), head=(-1, 0, 0), lh=(.335, -.060, 1.200), lf=(-.04, -.34, -.94), lp=(-1, -.12, .05), rh=(-.335, -.060, 1.200), rf=(.04, -.34, -.94), rp=(1, -.12, .05), re=(-.55, .85, -.1),
                lk=(.05, 0, 0), rk=(-.05, 0, 0))
    pace = on(period=.96, reach=.305, height=.060, bob=.013, crouch=.034, sway=1, stance=.60, rise=.9, arms=(.120, .120), heel=26, width=.095)
    clip(arm, "Walk", [(0, down), (.96, {})], True, (0, .20, 0), stride(**pace), speed=round(2 * .305 / .60 / .96, 4))
    dash = on(down, turn=(11, 0, 0), spine=(8, 0, 0), chest=(5, 0, 0), neck=(-6, 0, 0), head=(-12, 0, 0), lh=(.320, -.130, 1.430), lf=(-.24, -.86, .25), lp=(-.90, .1, -.3), le=(.6, 1, -.2), lg="fist",
                rh=(-.320, -.130, 1.430), rf=(.24, -.86, .25), rp=(.90, .1, -.3), re=(-.6, 1, -.2), rg="fist", brow=-1)
    pace = on(period=.60, reach=.42, height=.170, bob=.028, crouch=.085, sway=1.1, stance=.32, rise=1.26, arms=(.215, .215), heel=44, width=.085)
    clip(arm, "Running", [(0, dash), (.60, {})], True, (0, .55, .05), stride(**pace), speed=round(2 * .42 / .32 / .60, 4))
    # Held while the player picks a target.
    aim = on(lh=(.190, -.560, 1.640), lf=(.08, -.90, .36), lp=(-.10, -.34, -.92), le=(1, .2, -.5), lg="claw", ls=8, rh=(-.330, -.130, 1.350), rf=(.10, -.84, -.20), rp=(.80, -.10, .40), re=(-.7, .9, -.3), rg="claw",
               turn=(1, 0, -12), chest=(-1, 0, -8), head=(-1, 0, 20), hips=(0, -.010, -.040), lt=(.140, -.190, .108), rt=(-.130, .130, .108), ra=(0, -24), **FACE)
    clip(arm, "Aim", [
        (0, aim),
        (.8, on(lh=(.215, -.555, 1.662), lf=(.14, -.88, .40), lg="open", head=(-1, 0, 18))),
        (1.6, on(lh=(.170, -.565, 1.652), lf=(.02, -.90, .38), lg="claw", head=(0, 0, 22))),
        (2.4, {})], True, overlay=layers(lambda p, t: breathe(p, t, 2.4), blinks(1.9)))
    clip(arm, "Hit", [
        (0, {}),
        (.10, on(hips=(.010, .090, -.050), turn=(-7, 2, 10), spine=(-3, 0, 6), chest=(-10, 3, 14), neck=(-4, 0, 0), head=(-12, 5, -14), blink=1, brow=-1, jaw=.8, lh=(.420, -.220, 1.420), lf=(.45, -.75, .1), lp=(-.2, -.3, -.9), lg="fan",
                   rh=(-.240, -.330, 1.640), rf=(.45, -.45, .70), rp=(.3, .75, .35), rg="open", re=(-1, .1, -.6), rt=(-.140, .200, .108), ra=(16, -18))),
        (.26, on(hips=(.004, .070, -.090), spine=(7, 0, 4), chest=(8, 0, 10), head=(10, 3, -8), blink=.5, jaw=.3)),
        (.80, on(REST))], overlay=steps((.02, .12, "r", .03), (.45, .75, "r", .04)))
    # Thrown off his feet: he snatches at his hat, topples backwards at full length, reaches once more for the stars,
    # and the hat slides over his eyes.
    up = vec(0, .300, -1.245)  # How far his chest is from where it stands when he lies on his back.
    at = lambda *p: tuple(vec(*p) - up)
    flat = dict(turn=(-87, 0, -5), spine=(4, 0, 0), chest=(3, 0, 0), neck=(8, 0, 0), lie=1, lk=(1.6, .85, 0), rk=(-2.2, .90, 0))  # Knees out, or they would pitch the robe like a tent.
    clip(arm, "Dead", [
        (0, {}),
        (.16, on(hips=(0, .070, -.040), turn=(-9, 0, -10), spine=(-8, 0, 0), chest=(-16, 0, -12), head=(-20, -4, -8), neck=(-6, 0, 0), jaw=.8, brow=.9, lh=(.560, -.330, 1.640), lf=(.70, -.60, .35), lp=(.10, -.55, -.80), lg="fan", ls=14, rh=(-.520, -.260, 1.560), rf=(-.66, -.62, .30), rp=(-.10, -.55, -.80), rg="fan", rs=14, blink=.2)),
        # One step back, and a hand flies to the brim.
        (.46, on(hips=(.010, .200, -.090), turn=(4, 2, 12), spine=(5, 0, 0), chest=(9, 0, 10), head=(8, 6, 4), neck=(4, 0, 0), jaw=.3, brow=.3, rt=(-.140, .420, .108), ra=(6, -18), lt=(.150, -.060, .108), la=(0, 10), rh=(-.300, -.240, 1.960), rf=(.30, .10, .95), rp=(.80, .45, -.30), re=(-1, .1, -.5), rg="pinch", rs=0, lh=(.620, -.120, 1.480), lf=(.86, -.30, -.10), lp=(0, -.20, -.95), hat=(-5, 0, 6), blink=.35)),
        # The other heel finds nothing.
        (.78, on(hips=(0, .330, -.170), turn=(-20, 0, 2), spine=(-4, 0, 0), chest=(-4, 0, -6), head=(14, -3, 0), neck=(8, 0, 0), jaw=.7, brow=.8, lt=(.150, -.060, .240), la=(-34, 12), rh=(-.420, -.330, 1.800), rf=(-.10, -.50, .85), rp=(.50, -.70, -.35), rg="fan", rs=10, lh=(.600, -.420, 1.640), lf=(.45, -.80, .35), lp=(.10, -.45, -.85), hat=(-9, 0, 2), blink=.1, lie=.15)),
        (1.04, on(hips=(0, .300, -.640), turn=(-56, 0, -3), spine=(8, 0, 0), chest=(8, 0, 0), head=(18, 0, 4), neck=(14, 0, 0), lt=(.150, -.380, .440), la=(-60, 12), rt=(-.150, -.060, .240), ra=(-30, -14), lh=(.580, -.380, 1.500), lf=(.82, -.42, .38), lp=(-.25, -.78, .45), rh=(-.520, -.340, 1.580), lie=.75)),
        # He strikes the ground; arms and heels bounce.
        (1.20, on(flat, hips=(0, .250, -.965), head=(16, 0, 4), jaw=.9, brow=.4, lt=(.170, -.800, .505), la=(-70, 16), rt=(-.190, -.640, .330), ra=(-40, -24), lh=at(.700, .560, .240), lf=(.90, .05, .25), lp=(.10, .30, .95), lg="fan", ls=8, rh=at(-.680, .600, .260), rf=(-.90, .10, .25), rp=(-.10, .30, .95), rg="fan", rs=8, hat=(6, 0, 3), blink=.7)),
        (1.34, on(hips=(0, .250, -.935), lt=(.175, -.780, .560), lh=at(.700, .600, .330), rh=at(-.690, .640, .340), jaw=.5)),
        (1.54, on(hips=(0, .250, -.962), head=(20, 0, 8), lt=(.180, -.800, .445), la=(-62, 22), rt=(-.210, -.640, .300), ra=(-34, -34), lh=at(.720, .600, .080), lf=(.95, .12, -.02), lp=(.05, .15, 1), lg="soft", ls=2, rh=at(-.560, .420, .300), rf=(-.50, -.10, .80), rp=(.30, .60, .60), rg="soft", rs=2, hat=(12, 0, 4), jaw=.2, blink=.45)),
        # One last reach for the sky.
        (2.00, on(hips=(0, .250, -.962), chest=(7, 0, 5), head=(18, 0, -4), neck=(10, 0, 0), rh=at(-.190, .440, .830), rf=(.10, -.08, .98), rp=(.35, -.90, -.10), re=(-1, -.1, -.3), rg="open", rs=8, hat=(14, 0, 4), jaw=.25, brow=.7, blink=.1, rt=(-.215, -.620, .300))),
        (2.32, on(rh=at(-.180, .440, .845), rg="soft", head=(15, 0, 0), blink=.3)),
        # The arm falls, the knee falls, the hat slides down.
        (2.66, on(chest=(4, 0, 0), head=(3, 0, 16), neck=(4, 0, 4), rh=at(-.560, .330, .075), rf=(-.80, -.45, -.05), rp=(.05, .10, 1), re=(-.5, .4, -.6), rg="soft", rs=0, hat=(22, 0, 4), jaw=.1, brow=0, blink=1, rt=(-.300, -.620, .330), ra=(-44, -52))),
        (2.82, on(rh=at(-.565, .330, .095), hat=(25, 0, 5))),
        (3.20, on(rh=at(-.570, .330, .070), hips=(0, .250, -.965), rt=(-.320, -.630, .320), head=(2, 0, 18), hat=(26, 0, 5), jaw=.06))], step=1, down=1.20, rest=2.66)  # Every frame: between two keys the cape would cut through the floor.


def perks(arm):
    clip(arm, "Preparation", [
        (0, {}),
        (.34, on(lh=(.090, -.350, 1.420), lf=(-.60, -.78, .10), lp=(0, .15, 1), lg="cradle", le=(.9, .5, -.5), rh=(-.090, -.350, 1.420), rf=(.60, -.78, .10), rp=(0, .15, 1), rg="cradle", re=(-.9, .5, -.5), head=(13, 0, 0), chest=(3, 0, 0), blink=.9, hips=(0, 0, -.030))),
        # A wide circle of light, drawn with both hands.
        (.72, on(lh=(.500, -.260, 1.640), lf=(.72, -.56, .30), lp=(-.10, -.60, .75), lg="fan", ls=12, rh=(-.500, -.260, 1.640), rf=(-.72, -.56, .30), rp=(.10, -.60, .75), rg="fan", rs=12, head=(-4, 0, 0), chest=(-6, 0, 0), blink=.3, hips=(0, 0, .004))),
        (1.00, on(lh=(.200, -.330, 1.900), lf=(-.20, -.30, .93), lp=(-.90, -.20, -.25), lg="open", ls=4, rh=(-.200, -.330, 1.900), rf=(.20, -.30, .93), rp=(.90, -.20, -.25), rg="open", rs=4, head=(-6, 0, 0), blink=.05)),
        (1.24, on(lh=(.040, -.370, 1.600), lf=(-.06, -.26, .96), lp=(-1, 0, 0), ls=0, rh=(-.040, -.370, 1.600), rf=(.06, -.26, .96), rp=(1, 0, 0), rs=0, head=(5, 0, 0), chest=(-1, 0, 0), brow=-.6)),
        # A card slides out between his fingers.
        (1.56, on(rh=(-.235, -.450, 1.760), rf=(.18, -.56, .80), rp=(.72, .55, .20), rg="pinch", re=(-1, .2, -.5), lh=(.110, -.330, 1.480), lf=(-.50, -.72, .40), lp=(-.30, .30, .90), lg="cradle", head=(2, -2, -14), chest=(-2, 0, -4))),
        (1.86, on(rh=(-.240, -.455, 1.768), head=(3, -2, -15))),
        (2.40, on(REST))], overlay=layers(blinks(2.1), glances((1.35, -8, 2), (2.0, 0, 0))), release=1.24, card=1.56)
    # Two fingers from the ear: quick, and almost careless.
    clip(arm, "Arcane_Missile", [
        (0, {}),
        (.24, on(rh=(-.330, .020, 1.860), rf=(.30, .30, .88), rp=(.30, -.90, .25), rg="seal", re=(-1, .5, -.3), chest=(-3, 0, -16), spine=(-1, 0, -4), turn=(0, 0, -8), head=(0, 0, 24), lh=(.290, -.260, 1.380), lf=(-.10, -.90, .10), lp=(-.70, -.1, -.7), lg="open", hips=(0, .030, -.025), **FACE)),
        (.40, on(rh=(-.095, -.630, 1.790), rf=(.05, -.99, .08), rp=(.25, -.08, -.97), re=(-1, .2, -.6), chest=(3, 0, 17), spine=(3, 0, 6), turn=(2, 0, 6), head=(-3, 0, -24), hips=(0, -.050, -.050), lt=(.140, -.060, .108), rt=(-.120, -.140, .108), lh=(.390, -.020, 1.320), lf=(.10, -.60, -.70), lp=(-.9, 0, -.1))),
        (.54, on(rh=(-.120, -.600, 1.870), rf=(.05, -.80, .58), rp=(.25, -.58, -.78))),
        (.72, on(rh=(-.125, -.600, 1.860), head=(-3, 0, -23))),
        (1.20, on(REST))], overlay=layers(steps((.24, .40, "r", .05), (.82, 1.10, "r", .05)), blinks(.95)), release=.40)
    clip(arm, "Chain_Lightning", [
        (0, {}),
        (.34, on(SQUARE, rh=(-.190, -.360, 1.690), rf=(.55, -.75, -.25), rp=(.15, -.15, -1), rg="claw", rs=12, re=(-1, .3, .1), lh=(.060, -.370, 1.440), lf=(-.45, -.85, .30), lp=(-.10, .25, 1), lg="claw", ls=12, le=(.9, .5, -.6), chest=(3, 0, -14), spine=(3, 0, -5), head=(4, 0, 16))),
        (.54, on(rh=(-.300, -.200, 1.660), lh=(-.060, -.270, 1.460), chest=(4, 0, -24), spine=(3, 0, -8), head=(-2, 0, 32), hips=(0, .030, -.160))),
        (.61, on(lh=(.060, -.480, 1.600), lf=(-.20, -.92, .32), lp=(-1, .05, .05), rh=(-.200, -.460, 1.720))),
        (.66, on(rh=(-.130, -.640, 1.760), rf=(.08, -.94, .32), rp=(.10, -.35, -.93), rg="fan", rs=18, lh=(.130, -.620, 1.690), lf=(-.05, -.94, .32), lp=(-.10, -.35, -.93), lg="fan", ls=18, chest=(5, 0, 4), spine=(7, 0, 0), head=(-10, 0, -3), hips=(0, -.090, -.160), jaw=.7)),
        # The current jumps from one to the next, and his hands follow it.
        (.90, on(rh=(.010, -.640, 1.780), rf=(.30, -.90, .30), lh=(.290, -.560, 1.700), lf=(.25, -.92, .28), chest=(5, 0, 16), head=(-8, 0, -4), jaw=.3)),
        (1.14, on(rh=(-.250, -.590, 1.800), rf=(-.18, -.92, .34), lh=(.030, -.640, 1.710), lf=(-.24, -.92, .30), chest=(5, 0, -10), head=(-8, 0, 8))),
        (1.36, on(rh=(-.300, -.470, 1.600), rg="claw", rs=6, lh=(.260, -.470, 1.560), lg="claw", ls=6, chest=(3, 0, 0), spine=(3, 0, 0), head=(0, 0, 0), jaw=0, hips=(0, -.040, -.110))),
        (1.95, on(REST))], overlay=layers(strain(.66, 1.30, .009), strain(.20, .54, .005), steps((.05, .30, "l", .05), (1.45, 1.75, "l", .05), (1.50, 1.85, "r", .05)), blinks(1.6)), release=.66, jump=.90, last=1.14)
    clip(arm, "Magic_Hand", [
        (0, {}),
        (.35, on(lh=(.200, -.590, 1.720), lf=(.06, -.72, .68), lp=(-.05, -.74, -.66), le=(1, .2, -.5), lg="fan", ls=16, rh=(-.340, .010, 1.400), rf=(-.10, -.85, .20), rp=(.70, -.20, .60), rg="claw", re=(-.7, .9, -.3), turn=(1, 0, -14), chest=(1, 0, -12), spine=(2, 0, -4), head=(-2, 0, 27), hips=(0, -.040, -.060), lt=(.140, -.220, .108), rt=(-.130, .140, .108), ra=(8, -26), **FACE)),
        # He closes his fist round something far away, and the weight arrives in his shoulders.
        (.58, on(lh=(.200, -.520, 1.660), lf=(.04, -.88, .46), lg="claw", ls=4, hips=(0, .000, -.085), chest=(-2, 0, -8))),
        (.84, on(lh=(.180, -.510, 1.740), lf=(.00, -.80, .58), chest=(-4, 0, -12), hips=(-.010, .010, -.070), rh=(-.300, -.340, 1.560), rf=(.20, -.90, .30), rp=(.50, -.30, .70))),
        (1.30, on(lh=(.560, -.330, 1.800), lf=(.55, -.64, .52), lp=(-.20, -.66, -.72), le=(.9, .5, -.6), rh=(-.040, -.470, 1.560), rf=(.50, -.84, .15), rp=(.15, -.25, -.95), chest=(-1, 0, 20), spine=(1, 0, 6), turn=(1, 0, 4), head=(-2, 0, -4), hips=(.030, .000, -.070))),
        (1.50, on(lh=(.580, -.330, 1.700), lf=(.62, -.74, .20), lp=(-.05, -.25, -.95), lg="fan", ls=16)),
        (1.72, on(lh=(.585, -.325, 1.690), rg="soft")),
        (2.30, on(REST))], overlay=layers(strain(.50, 1.40, .005, "l", 9), steps((.05, .30, "l", .04), (1.80, 2.10, "l", .04), (1.85, 2.15, "r", .03)), blinks(1.95)), raised=.35, grip=.58, release=1.50)
    low = on(lt=(.110, -.420, .108), rt=(-.120, .470, .108), la=(0, 2), ra=(52, -6))
    clip(arm, "Shizzle", [
        (0, {}),
        (.20, on(hips=(0, .060, -.230), turn=(16, 0, 0), spine=(12, 0, 0), chest=(8, 0, 0), head=(-20, 0, 0), lh=(-.060, -.320, 1.560), lf=(-.80, -.40, .40), lp=(-.20, .80, .40), lg="fist", le=(.9, .2, -.5), rh=(.060, -.370, 1.480), rf=(.80, -.40, .40), rp=(.20, .80, .40), rg="fist", re=(-.9, .2, -.5),
                   lt=(.130, -.120, .108), rt=(-.120, .220, .108), ra=(34, -6), **FACE)),
        # The arms swing down past his hips, backs of the hands first.
        (.27, on(lh=(.330, -.060, 1.300), lf=(.42, -.10, -.90), lp=(-.72, .62, -.30), lg="soft", le=(.9, .2, .1), rh=(-.330, -.060, 1.300), rf=(-.42, -.10, -.90), rp=(.72, .62, -.30), rg="soft", re=(-.9, .2, .1), hips=(0, -.070, -.270), turn=(24, 0, 0), head=(-28, 0, 0))),
        # Flat, straight and through everything.
        (.34, on(low, hips=(0, -.190, -.300), turn=(30, 0, 0), spine=(13, 0, 0), chest=(6, 0, 0), neck=(-12, 0, 0), head=(-34, 0, 0), lh=(.390, .330, 1.600), lf=(.32, .88, .06), lp=(-.30, .15, -.90), lg="open", le=(.8, -.1, .5), rh=(-.390, .330, 1.600), rf=(-.32, .88, .06), rp=(.30, .15, -.90), rg="open", re=(-.8, -.1, .5), gust=(0, 1.3, .25), jaw=.5)),
        (.62, on(hips=(0, -.200, -.315), lh=(.400, .335, 1.590), rh=(-.400, .335, 1.590))),
        (.90, on(hips=(0, -.195, -.305), gust=(0, 1.2, .2), jaw=.1)),
        # He digs in his heels.
        (1.08, on(hips=(0, .080, -.220), turn=(-9, 0, 14), spine=(-2, 0, 4), chest=(4, 0, 6), neck=(0, 0, 0), head=(4, 0, -20), lh=(.460, -.260, 1.560), lf=(.55, -.75, .30), lp=(.0, -.30, -.95), le=(.7, .7, -.4), lg="fan", ls=10, rh=(-.420, -.230, 1.540), rf=(-.50, -.78, .30), rp=(.0, -.30, -.95), re=(-.7, .7, -.4), rg="fan", rs=10,
                    lt=(.170, .140, .108), rt=(-.140, -.240, .108), la=(18, 26), ra=(0, -4), gust=(0, -.25, 0))),
        (1.24, on(hips=(0, .060, -.200), gust=(0, 0, 0))),
        (1.75, on(REST))], overlay=layers(steps((.20, .34, "l", .06), (.92, 1.08, "r", .06), (1.30, 1.60, "r", .05)), blinks(1.45)), dash=.34, land=1.08)


def attacks(arm):
    clip(arm, "Arcane_Bolt", [
        (0, {}),
        (.28, on(LUNGE, hips=(0, .060, -.110), chest=(-1, 0, -26), head=(0, 0, 58), lh=(-.020, -.300, 1.580), lf=(-.45, -.70, .55), lp=(-.62, .30, .72), le=(.9, .1, -.5), lg="claw", ls=8, **AWAY_R)),
        (.44, on(LUNGE, lh=(.130, -.690, 1.770), lf=(.02, -.90, .42), lp=(.0, -.45, -.88), le=(1, .1, -.5), lg="fan", ls=18, jaw=.5)),
        (.60, on(lh=(.135, -.665, 1.800), hips=(0, -.045, -.145), jaw=.1)),
        (.90, on(lh=(.150, -.660, 1.785), lg="claw", ls=12)),
        (1.50, on(REST))], overlay=layers(strain(.44, .66, .006, "l"), steps((.28, .44, "l", .06), (1.00, 1.30, "l", .05), (1.08, 1.38, "r", .05)), blinks(1.2)), release=.44)
    # Silence first; then the snow.
    clip(arm, "Snowball_Effect", [
        (0, {}),
        (.42, on(rh=(-.068, -.235, 1.828), rf=(.24, .10, .965), rp=(.96, .10, -.24), rg="hush", re=(-1, .0, -.7), lh=(.120, -.370, 1.520), lf=(-.62, -.62, .46), lp=(-.45, .80, .30), le=(1, .3, -.5), lg="pinch", head=(5, 3, -14), chest=(0, 0, 10), spine=(1, 0, 4), turn=(1, 0, 12), hips=(.010, .0, -.060), lt=(.170, .080, .108), rt=(-.140, -.180, .108), la=(6, 24), **FACE)),
        (.86, on(rh=(-.066, -.235, 1.831), lh=(.125, -.375, 1.540), head=(6, 3, -16), hips=(.012, .004, -.064))),
        (1.10, on(rh=(-.420, .140, 1.960), rf=(-.10, .55, .82), rp=(-.10, -.80, .55), rg="cup", re=(-.8, .6, -.4), lh=(.170, -.560, 1.640), lf=(.0, -.95, .25), lp=(-.2, -.1, -.95), lg="open", chest=(-6, 0, -22), spine=(-3, 0, -7), turn=(-2, 0, -14), head=(-2, 0, 40), hips=(-.010, .080, -.100), rt=(-.150, .200, .108), ra=(10, -40), lt=(.140, -.200, .108), la=(0, 2))),
        (1.28, on(rh=(-.060, -.640, 1.820), rf=(.06, -.96, .10), rp=(.10, -.10, -.97), rg="open", re=(-.9, .0, -.5), lh=(.380, -.020, 1.380), lf=(.25, -.70, -.60), lp=(-.6, -.1, -.6), chest=(9, 0, 20), spine=(9, 0, 7), turn=(5, 0, 8), head=(-12, 0, -30), hips=(0, -.090, -.110), ra=(34, -14), jaw=.4)),
        (1.46, on(rh=(.110, -.520, 1.470), rf=(.35, -.76, -.52), rp=(.20, .45, -.86), chest=(13, 0, 26), head=(-12, 0, -36), jaw=0)),
        # The card comes back to his hand.
        (1.84, on(lh=(.230, -.470, 1.820), lf=(.02, -.55, .83), lp=(-.80, .45, .25), lg="pinch", le=(1, .2, -.5), rh=(-.300, -.200, 1.320), rf=(.10, -.80, -.30), rp=(.90, -.05, .2), rg="soft", chest=(-2, 0, 4), spine=(0, 0, 0), turn=(0, 0, 0), head=(0, 0, 8), hips=(0, -.020, -.040), ra=(0, -12))),
        (2.05, on(lh=(.225, -.462, 1.812))),
        (2.60, on(REST))], overlay=layers(steps((.05, .30, "r", .04), (.90, 1.10, "l", .05), (.95, 1.14, "r", .05), (1.55, 1.80, "r", .05), (2.15, 2.45, "l", .03)), blinks(.20, 1.70, 2.3), glances((.45, -8, 0), (.95, 0, 0), (1.7, 7, -5), (2.2, 0, 0))), hush=.42, release=1.28, returns=1.84)
    clip(arm, "Mana_Blast", [
        (0, {}),
        (.30, on(LUNGE, hips=(-.010, .050, -.170), chest=(4, 0, -20), head=(-2, 0, 50), rh=(-.300, .020, 1.400), rf=(.35, -.90, .10), rp=(.55, .15, .80), rg="cup", re=(-.8, .9, .0), lh=(-.160, -.160, 1.500), lf=(-.62, -.60, -.45), lp=(-.50, .55, -.70), lg="cup", le=(.8, -.2, -.3))),
        (.56, on(rh=(-.310, .040, 1.395), lh=(-.185, -.130, 1.500), hips=(-.014, .066, -.190), chest=(4, 0, -26), head=(-2, 0, 56))),
        (.70, on(LUNGE, PALMS, hips=(0, -.110, -.165), turn=(5, 0, -12), spine=(5, 0, -2), chest=(4, 0, 2), head=(-8, 0, 12), lh=(.085, -.660, 1.720), rh=(-.065, -.660, 1.680), lg="open", rg="open", ls=10, rs=10, le=(1, .1, -.5), re=(-1, .1, -.5), jaw=.8)),
        (.84, on(lh=(.095, -.610, 1.730), rh=(-.075, -.610, 1.690), hips=(0, -.060, -.150), jaw=.3)),
        (1.14, on(lh=(.100, -.615, 1.710), rh=(-.080, -.615, 1.670), jaw=0)),
        (1.75, on(REST))], overlay=layers(strain(.26, .60, .005), strain(.70, .94, .008), steps((.05, .28, "l", .05), (.56, .70, "l", .03), (1.22, 1.50, "l", .05), (1.30, 1.60, "r", .05)), blinks(1.4)), release=.70)
    # Left, right, left, and one more when there is mana to spend: three tenths of a second apart.
    jab_l = on(lh=(.090, -.690, 1.760), lf=(.05, -.62, .78), lp=(0, -.80, -.60), le=(1, .1, -.5), lg="open", ls=12, rh=(-.290, -.110, 1.560), rf=(.12, -.90, .30), rp=(.50, .10, .80), re=(-.7, .9, -.3), rg="claw", rs=8, chest=(3, 0, -18), spine=(4, 0, -6), head=(-5, 0, 24), turn=(4, 0, -8))
    jab_r = on(rh=(-.090, -.690, 1.740), rf=(-.05, -.62, .78), rp=(0, -.80, -.60), re=(-1, .1, -.5), rg="open", rs=12, lh=(.290, -.110, 1.560), lf=(-.12, -.90, .30), lp=(-.50, .10, .80), le=(.7, .9, -.3), lg="claw", ls=8, chest=(3, 0, 18), spine=(4, 0, 6), head=(-5, 0, -24), turn=(4, 0, 8))
    clip(arm, "Mana_Barrage", [
        (0, {}),
        (.24, on(SQUARE, **{k: v for k, v in jab_r.items() if k[0] == "l"}, rh=(-.330, -.230, 1.560), rf=(.10, -.90, .35), rp=(.60, .0, .70), rg="claw", re=(-.7, .9, -.3))),
        (.42, {**SQUARE, **jab_l}),
        (.54, on(lh=(.110, -.620, 1.740))),
        (.72, jab_r),
        (.84, on(rh=(-.110, -.620, 1.720))),
        (1.02, jab_l),
        (1.14, on(lh=(.110, -.620, 1.740))),
        (1.32, on(PALMS, lh=(.100, -.670, 1.770), rh=(-.100, -.670, 1.750), lg="fan", rg="fan", ls=16, rs=16, re=(-1, .1, -.5), le=(1, .1, -.5), chest=(6, 0, 0), spine=(7, 0, 0), turn=(6, 0, 0), head=(-12, 0, 0), hips=(0, -.110, -.150), jaw=.7)),
        (1.60, on(lh=(.110, -.640, 1.760), rh=(-.110, -.640, 1.740), jaw=.1)),
        (2.15, on(REST))], overlay=layers(strain(1.32, 1.56, .007), steps((.03, .22, "l", .05), (1.65, 1.90, "l", .05), (1.72, 2.02, "r", .05)), blinks(1.8)), release=.42, second=.72, third=1.02, bonus=1.32)
    # The chained grimoire, cradled against his chest as in his portrait.
    clip(arm, "Grimoire_Cleanse", [
        (0, {}),
        (.40, on(LUNGE, hips=(0, .010, -.120), turn=(1, 0, -14), spine=(3, 0, -4), chest=(4, 0, -6), head=(12, 0, 16), lh=(.090, -.440, 1.330), lf=(-.84, -.50, .15), lp=(-.10, .25, .95), le=(.9, .6, -.4), lg="cradle", rh=(-.130, -.430, 1.730), rf=(.80, -.58, -.05), rp=(.05, .10, -1), rg="claw", rs=8, re=(-1, .1, .2))),
        (.92, on(lh=(.080, -.430, 1.370), rh=(-.120, -.420, 1.700), head=(15, 0, 14), hips=(0, .020, -.135), jaw=.2)),
        # The chains break.
        (1.06, on(lh=(.430, -.370, 1.440), lf=(.42, -.80, .35), lp=(-.20, -.10, .95), lg="fan", ls=14, rh=(-.420, -.340, 1.860), rf=(-.45, -.60, .62), rp=(.10, -.55, -.80), rg="fan", rs=18, re=(-.9, .4, -.4), chest=(-9, 0, -4), spine=(-3, 0, 0), head=(-8, 0, 12), hips=(0, .040, -.090), jaw=.6, brow=-1)),
        (1.22, on(rh=(-.390, -.270, 1.920), chest=(-10, 0, -10), head=(-7, 0, 18), jaw=.3)),
        (1.38, on(LUNGE, turn=(6, 0, -4), spine=(8, 0, 2), chest=(7, 0, 12), head=(-12, 0, -8), hips=(0, -.110, -.170), rh=(-.040, -.690, 1.680), rf=(.05, -.60, .80), rp=(.05, -.85, -.55), rg="fan", rs=16, re=(-1, .1, -.4), lh=(.180, -.380, 1.400), lf=(-.45, -.85, .20), lp=(-.15, .0, 1), lg="cradle", ls=0, le=(.9, .6, -.4), jaw=.9)),
        (1.70, on(rh=(-.045, -.680, 1.690), jaw=.5)),
        (1.95, on(rh=(-.060, -.440, 1.610), rf=(.60, -.76, .0), rp=(.05, .15, -1), rg="open", rs=0, lh=(.090, -.420, 1.450), head=(8, 0, 4), chest=(3, 0, 0), spine=(3, 0, 0), jaw=0, hips=(0, -.030, -.100))),
        (2.60, on(REST))], overlay=layers(strain(.44, 1.02, .007, "lr", 11), strain(1.38, 1.66, .007, "r"), steps((.05, .32, "l", .05), (1.22, 1.38, "l", .04), (2.05, 2.30, "l", .05), (2.12, 2.42, "r", .05)), blinks(2.2), speech((1.38, 1.70))), summon=.40, burst=1.06, release=1.38)


def defends(arm):
    clip(arm, "Spellblock", [
        (0, {}),
        (.18, on(GUARD, hips=(0, .050, -.100), rh=(.100, -.330, 1.440), rf=(.60, -.78, .10), rp=(.20, .20, -.95), re=(-1, .0, -.4), rg="open", lh=(.390, -.060, 1.360), lf=(.20, -.70, -.60), lp=(-.60, -.20, -.70), lg="open", chest=(2, 0, 20), head=(0, 0, -48))),
        # The hand sweeps up in an arc and the wall stands behind it.
        (.36, on(GUARD, rh=(-.230, -.620, 1.870), rf=(-.10, -.22, .97), rp=(-.05, -1, -.15), rg="open", rs=12, re=(-1, .2, -.6), lh=(.440, .070, 1.370), lf=(.36, -.45, -.80), lp=(-.10, -.55, -.60), le=(.7, .8, .1), lg="soft")),
        (.60, on(rh=(-.225, -.605, 1.880), hips=(0, .045, -.135))),
        (1.20, on(rh=(-.235, -.612, 1.862), hips=(0, .038, -.130))),
        (1.80, on(REST))], overlay=layers(strain(.40, .70, .004, "r"), steps((.03, .17, "l", .05), (.14, .32, "r", .05), (1.28, 1.52, "r", .05), (1.36, 1.66, "l", .05)), blinks(1.5)), release=.36, hold=1.20)
    clip(arm, "Mana_Shield", [
        (0, {}),
        (.24, on(SQUARE, hips=(0, .030, -.200), spine=(8, 0, 0), chest=(6, 0, 0), head=(6, 0, 0), lh=(-.080, -.400, 1.790), lf=(-.42, -.12, .90), lp=(-.25, .95, .0), le=(.9, -.3, -.7), lg="fist", rh=(.080, -.450, 1.750), rf=(.42, -.12, .90), rp=(.25, .95, .0), re=(-.9, -.3, -.7), rg="fist", blink=.3)),
        # The blow sinks into the shield.
        (.46, on(hips=(0, .100, -.240), head=(9, 0, 0), lh=(-.080, -.340, 1.800), rh=(.080, -.390, 1.760), blink=.8, chest=(9, 0, 0))),
        (.60, on(hips=(0, .060, -.190), lh=(.120, -.440, 1.850), lf=(.0, -.22, .96), lp=(-1, .0, .0), rh=(-.120, -.440, 1.850), rf=(.0, -.22, .96), rp=(1, .0, .0), lg="open", rg="open", blink=.3)),
        (.74, on(hips=(0, .020, -.130), spine=(1, 0, 0), chest=(-4, 0, 0), head=(-5, 0, 0), lh=(.360, -.430, 1.800), lf=(.30, -.30, .90), lp=(.25, -.92, -.30), le=(.9, .5, -.5), lg="fan", ls=14, rh=(-.360, -.430, 1.800), rf=(-.30, -.30, .90), rp=(-.25, -.92, -.30), re=(-.9, .5, -.5), rg="fan", rs=14, blink=.02)),
        (1.15, on(lh=(.370, -.420, 1.790), rh=(-.370, -.420, 1.790), head=(-4, 0, 0))),
        (1.75, on(REST))], overlay=layers(strain(.44, .66, .010), steps((.03, .20, "l", .05), (1.25, 1.50, "l", .05), (1.32, 1.62, "r", .05)), blinks(1.5)), release=.24, impact=.46, open=.74)
    # A stamp, and a wall of air that throws the attacker back.
    clip(arm, "Arcane_Barrier", [
        (0, {}),
        (.26, on(hips=(-.030, .080, -.030), turn=(-5, 0, -22), spine=(-2, 0, -6), chest=(-5, 0, -16), head=(2, 0, 42), lt=(.120, -.200, .360), la=(-8, 2), rt=(-.110, .120, .108), ra=(0, -36), lk=(.05, 0, .3), lh=(.090, -.200, 1.700), lf=(-.05, -.30, .95), lp=(.0, -.95, -.25), le=(.9, .8, -.4), lg="open", rh=(-.340, -.060, 1.460), rf=(.10, -.60, .75), rp=(.75, -.55, .40), rg="open", re=(-.7, .8, -.4), **FACE)),
        (.42, on(LUNGE, PALMS, hips=(0, -.100, -.215), turn=(8, 0, -16), spine=(8, 0, -2), chest=(5, 0, 0), head=(-13, 0, 16), lt=(.150, -.400, .108), lk=(.16, 0, 0), la=(0, 6), lh=(.170, -.660, 1.590), lf=(.45, -.20, .86), lp=(.05, -1, -.10), rh=(-.110, -.640, 1.560), rf=(-.45, -.20, .86), rp=(-.05, -1, -.10), lg="fan", rg="fan", ls=14, rs=14, le=(1, .2, -.4), re=(-1, .2, -.4), jaw=.8)),
        (.60, on(hips=(0, -.140, -.225), lh=(.230, -.690, 1.620), rh=(-.170, -.670, 1.590), jaw=.4)),
        (1.00, on(lh=(.235, -.680, 1.610), rh=(-.175, -.660, 1.580), jaw=0)),
        (1.65, on(REST))], overlay=layers(strain(.42, .74, .007), steps((1.08, 1.36, "l", .05), (1.18, 1.48, "r", .05)), blinks(1.35)), stamp=.42, release=.42, push=.60)
    # Caught, carried round, and sent home with a headache.
    clip(arm, "Counterspell", [
        (0, {}),
        (.30, on(GUARD, hips=(0, -.020, -.110), rh=(-.170, -.620, 1.760), rf=(.10, -.80, .58), rp=(.10, -.60, -.78), rg="fan", rs=16, re=(-1, .2, -.5), lh=(.360, -.040, 1.400), lf=(.10, -.80, -.30), lp=(-.70, -.10, -.60), lg="open")),
        (.42, on(rh=(-.160, -.500, 1.740), rg="fist", rs=0, hips=(0, .060, -.140), chest=(-2, 0, 6), head=(-2, 0, -40))),
        (.74, on(rh=(-.470, .080, 1.640), rf=(-.60, .10, .75), rp=(-.10, -.95, .20), re=(-.8, .7, -.5), chest=(0, 0, -20), spine=(0, 0, -8), turn=(0, 0, 4), head=(0, 0, 18), hips=(-.010, .090, -.160), lh=(.120, -.420, 1.620), lf=(-.20, -.90, .35), lp=(-.30, -.20, -.90))),
        (.90, on(rh=(-.400, .120, 1.820), rf=(-.30, .30, .88), rg="claw", hips=(-.008, .090, -.150), chest=(-3, 0, -24), head=(0, 0, 24))),
        (1.06, on(LUNGE, turn=(5, 0, 2), spine=(6, 0, 4), chest=(5, 0, 14), head=(-9, 0, -18), lt=(.160, .240, .108), rt=(-.120, -.360, .108), ra=(0, -2), la=(30, 26), hips=(0, -.100, -.150), rh=(-.070, -.700, 1.790), rf=(.02, -.99, .10), rp=(.20, -.10, -.97), rg="fan", rs=18, re=(-1, .1, -.5), lh=(.380, .020, 1.400), lf=(.25, -.60, -.70), jaw=.6)),
        # Two fingers to his own temple: mind your head.
        (1.44, on(hips=(0, -.030, -.100), chest=(1, 0, 4), spine=(2, 0, 2), head=(3, -5, -6), rh=(-.262, -.290, 1.905), rf=(.66, .42, .60), rp=(.20, .70, -.66), rg="seal", rs=0, re=(-1, -.1, -.7), jaw=0)),
        (1.66, on(rh=(-.258, -.285, 1.910), head=(4, -6, -7))),
        (2.20, on(REST))], overlay=layers(steps((.05, .26, "r", .05), (.05, .22, "l", .03), (1.72, 1.98, "r", .05), (1.80, 2.06, "l", .05)), blinks(1.9), glances((1.5, 0, 0))), catch=.42, release=1.06)
    # The air is torn open from above, and he turns through the gap.
    clip(arm, "Blink", [
        (0, {}),
        (.24, on(rh=(-.090, -.470, 2.030), rf=(.10, -.20, .97), rp=(.80, -.50, -.20), rg="fist", re=(-1, .1, -.5), lh=(.330, -.170, 1.380), lf=(.0, -.90, .0), lp=(-.60, -.1, -.8), lg="open", chest=(-5, 0, 10), head=(-6, 0, -8), hips=(0, -.010, .006), turn=(0, 0, 8), **FACE)),
        (.44, on(rh=(-.110, -.520, 1.330), rf=(.20, -.85, -.30), rp=(.90, .10, .25), chest=(9, 0, 6), spine=(7, 0, 4), head=(-4, 0, -10), hips=(0, -.040, -.120), lt=(.130, .060, .108), rt=(-.110, -.240, .108), la=(20, 14))),
        (.58, on(lh=(.020, -.330, 1.560), lf=(-.80, -.45, .35), lp=(-.20, .85, .30), lg="soft", rh=(.0, -.350, 1.470), rf=(.80, -.45, .35), rp=(.20, .85, .30), rg="soft", hips=(0, -.060, -.110), chest=(6, 0, 0), spine=(4, 0, 0), head=(6, 0, 0), yaw=-50, blink=.8)),
        (.78, on(yaw=-215, hips=(0, 0, -.090), lt=(.075, .0, .108), rt=(-.075, .0, .108), la=(24, 0), ra=(24, 0), gust=(0, 0, .25))),
        (.98, on(SQUARE, yaw=-352, hips=(0, .010, -.300), spine=(12, 0, 0), chest=(8, 0, 0), head=(8, 0, 0), lh=(.460, -.230, 1.400), lf=(.60, -.60, -.35), lp=(-.05, -.35, -.90), lg="fan", ls=12, rh=(-.460, -.230, 1.400), rf=(-.60, -.60, -.35), rp=(.05, -.35, -.90), rg="fan", rs=12, le=(.8, .7, -.1), re=(-.8, .7, -.1), gust=(0, 0, 0), blink=.3)),
        (1.14, on(yaw=-360, hips=(0, .010, -.290), head=(-4, 0, 0), blink=.02)),
        (1.75, on(REST, yaw=-360))], overlay=layers(steps((.28, .44, "r", .05), (.58, .78, "l", .06), (.74, .96, "r", .06), (1.25, 1.50, "l", .05), (1.32, 1.62, "r", .05)), blinks(1.5)), vanish=.62, appear=.94)


CARDS = {
    "preparation": "Preparation", "arcane-missle": "Arcane_Missile", "chain-lightning": "Chain_Lightning", "magic-hand": "Magic_Hand", "shizzle": "Shizzle",
    "arcane-bolt": "Arcane_Bolt", "snowball-effect": "Snowball_Effect", "mana-blast": "Mana_Blast", "mana-barrage": "Mana_Barrage", "grimoire-cleanse": "Grimoire_Cleanse",
    "spellblock": "Spellblock", "mana-shield": "Mana_Shield", "arcane-barrier": "Arcane_Barrier", "counterspell": "Counterspell", "blink": "Blink",
}


def all_clips(arm, notes=None):
    for group in (base_clips, perks, attacks, defends):
        group(arm)
    assert set(CARDS.values()) <= set(CUES), "a card has no clip"
    if notes:
        notes.write_text(json.dumps(dict(cards=CARDS, clips=CUES), indent=2), encoding="utf8")
