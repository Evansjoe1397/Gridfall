"""The animation engine of scripts/logan/act.py for any figure of the troupe: one clip per card, poses as targets, cloth by pendulum."""
import importlib.util
import json
from pathlib import Path

import numpy as np
from mathutils import Quaternion

_spec = importlib.util.spec_from_file_location("engine", Path(__file__).resolve().parents[1] / "logan" / "act.py")
E = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(E)
from kit import unit, vec  # noqa: E402

A, on, steps, strain, stride, clip, CUES = E.A, E.on, E.steps, E.strain, E.stride, E.clip, E.CUES


class Actor(E.Actor):
    """Adds the second joint of a bell sleeve, and bones that simply go where their parent goes (what he holds)."""

    def __init__(self):
        super().__init__()

    def reset(self):
        for n in self.head:
            if n.endswith("SleeveTip") and n not in self.soft:
                self.soft[n] = (40, 5.2, .22)
                self.cloth_then.append(n)
        self.cloth_then.sort(key=lambda n: n.endswith("SleeveTip"))  # Parents first.
        super().reset()
        self.turned = {}

    def arm(self, s, side, sign, p, carry, D, pos, place):
        """A wrist that turns past half a circle goes on turning, instead of snapping round the other way."""
        super().arm(s, side, sign, p, carry, D, pos, place)
        fore, d = f"{side}ForeArm", self.axis[f"{side}ForeArm"].normalized()
        local = D[fore].inverted() @ D[f"{side}Hand"]
        twist = 2 * np.arctan2(E.Vector((local.x, local.y, local.z)).dot(d), local.w)
        twist = ((twist + np.pi) % (2 * np.pi) - np.pi) / .75
        last = self.turned.get(side, twist)
        whole = twist + 2 * np.pi * round((last - twist) / (2 * np.pi))
        self.turned[side] = whole
        if whole != twist:
            bare = D[fore] @ Quaternion(d, -twist * .25)
            D[fore], D[f"{side}Twist"] = bare @ Quaternion(d, whole * .25), bare @ Quaternion(d, whole * .72)

    def leg(self, s, side, sign, p, turn, D, pos, place):
        """In a somersault the knees follow his hips alone: halfway to the floor's direction would flip at the top."""
        far = abs((float(p["turn"][0]) + 180) % 360 - 180)
        if far < 30:
            return super().leg(s, side, sign, p, turn, D, pos, place)
        whole, k = D["Hips"], min(1, (far - 30) / 40)
        p = dict(p)
        flat = E.Matrix.Rotation(np.radians(float(p[s + "a"][1]) + float(p["yaw"])), 3, "Z").to_quaternion()
        pole = whole.slerp(flat, .5 * (1 - k)) @ (E.Vector((sign * .10, -1, .12)) + E.Vector(p[s + "k"]))
        p[s + "k"] = np.array(whole.slerp(flat, .5).inverted() @ pole) - np.array((sign * .10, -1, .12))
        super().leg(s, side, sign, p, turn, D, pos, place)

    def pose(self, p, dt, wind, extra):
        D, pos = super().pose(p, dt, wind, extra)
        for n, q in self.parent.items():
            if n not in D:
                pos[n], D[n] = pos[q] + D[q] @ (self.head[n] - self.head[q]), D[q] @ Quaternion()
        return D, pos


E.Actor = Actor


def rod(at, up, f, e=(-.7, .8, -.3), g="grip"):
    """The right hand at `at` holds a shaft that points `up`; its fingers point along f."""
    up, f = unit(up), unit(f)
    return dict(rh=at, rf=tuple(f), rp=tuple(np.cross(up, f)), re=e, rg=g, rs=0)


def both(at, up, f, f2, d, e=(-.7, .8, -.3), e2=(.7, .8, -.3)):
    """Both hands on the shaft, the left one `d` metres further along it."""
    out = rod(at, up, f, e)
    up, f2 = unit(up), unit(f2)
    p2 = np.cross(f2, up)
    grip = np.array(at) + .080 * np.array(out["rf"]) + .0285 * np.array(out["rp"]) + up * d
    return dict(out, lh=tuple(grip - .080 * f2 - .0285 * p2), lf=tuple(f2), lp=tuple(p2), le=e2, lg="grip", ls=0)


def finish(cards, notes, groups, arm):
    for group in groups:
        group(arm)
    assert set(cards.values()) <= set(CUES), "a card has no clip"
    if notes:
        notes.write_text(json.dumps(dict(cards=cards, clips=CUES), indent=2), encoding="utf8")
