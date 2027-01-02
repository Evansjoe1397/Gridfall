"""The skeleton of John Christ's Spirit Form, built with both arms straight out: he never lowers them.

Measures are John's own, in John's space. He has no legs: below the belt there are only ten columns of three joints for
a robe that is a third of a metre longer than he is tall. dress.stand() then lifts and enlarges the finished figure.
"""
import sys as _sys
from pathlib import Path

_base = Path(__file__).resolve().parents[1] / "john" / "rig.py"
exec(compile(_base.read_text(encoding="utf8"), str(_base), "exec"), globals())

SHOULDER, ELBOW, WRIST = vec(.222, .018, 1.785), vec(.578, .026, 1.794), vec(.880, .010, 1.800)
F.SHOULDER, F.ELBOW, F.WRIST = SHOULDER, ELBOW, WRIST
ARM_BOX = (.340, -.090, 1.690), (.930, .130, 1.890)
SKIRT_MID, HEM, TAIL = .740, .240, -.300
CUFF_AT, CUFF_DROP = .60, .640
CHARMS = {"CharmL": (.335, 1.350, .860, .400), "CharmR": (tau - .335, 1.350, .860, .400)}
STOLE_LOW = .400
LEGS = ("UpLeg", "Leg", "Foot", "Toes")


def cowl_lift(side):
    """The cape runs out over his arms instead of hanging beside them."""
    return 41 * ramp(side, .90, .985)


def skirt_profile(z):
    """It falls straight down from the hips, and widens only where the air gets under it."""
    t = np.clip((1.42 - np.asarray(z, float)) / 1.74, 0, 1.05)
    hip, flare = np.sin(np.clip(t / .15, 0, 1) * pi / 2), np.clip((t - .05) / .95, 0, 1.05) ** 1.15
    return .176 + .038 * hip + .180 * flare, .142 + .042 * hip + .165 * flare, .012 + .060 * t ** 2


def skirt_weights(p):
    a = np.arctan2(p[:, 0], skirt_profile(p[:, 2])[2] - p[:, 1])
    return columns(p, a, tau * np.arange(SKIRT_N) / SKIRT_N, [("Hips", 1.290), ("A", 1.020), ("B", .500), ("C", .000)], lambda i, k: f"Skirt{i}{k}", "Hips")


def build_joints():
    bones.body(globals_as_module)
    for name in [n for n in F.JOINTS if n.endswith(LEGS)]:
        del F.JOINTS[name]
    J = F.joint
    for i, a in enumerate(tau * np.arange(SKIRT_N) / SKIRT_N):
        J(f"Skirt{i}C", skirt_at(HEM, a), skirt_at(TAIL, a), f"Skirt{i}B")
    for side, s in (("L", 1), ("R", -1)):
        for i in range(len(RIBBON) - 1):
            J(f"Ribbon{side}{i + 1}", RIBBON[i] * (s, 1, 1), RIBBON[i + 1] * (s, 1, 1), f"Ribbon{side}{i}" if i else "Hat")
    F.BONES[:] = F.JOINTS
