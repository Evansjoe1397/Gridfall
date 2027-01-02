"""John Christ's own skeleton: a broad old man in heavy vestments, with a scepter in his right hand.

World space matches the board: z up, he faces -Y, his left is +X, feet on z = 0. Measures and weight painting start
from scripts/logan/rig.py; everything that hangs on him is his own: ten robe columns, two joints in each bell sleeve,
the two ends of the stole, and the ribbons of the mitre.
"""
from pathlib import Path

_base = Path(__file__).resolve().parents[2] / "logan" / "rig.py"
exec(compile(_base.read_text(encoding="utf8"), str(_base), "exec"), globals())

import bones  # noqa: E402

SHOULDER, ELBOW, WRIST = vec(.222, .018, 1.785), vec(.474, .034, 1.528), vec(.688, -.006, 1.314)
F.SHOULDER, F.ELBOW, F.WRIST = SHOULDER, ELBOW, WRIST
HEM, SKIRT_MID = .255, .740
CUFF_AT, CUFF_DROP = .62, .300
CAPE_ANGLES, HAIR = np.zeros(0), ()
CHARMS = {"CharmL": (.335, 1.350, .980, .600), "CharmR": (tau - .335, 1.350, .980, .600)}  # The ends of his stole.
CHARM_OUT = .034
HAT_HINGE = vec(0, -.100, .050)
HAT, HAT_PITCH = vec(0, .012, 2.150), -.105
RIBBON = np.array([(.042, .170, 2.146), (.049, .199, 2.062), (.055, .212, 1.975), (.063, .213, 1.882), (.072, .254, 1.800), (.080, .284, 1.712)])


def skirt_profile(z):
    """A heavy robe with a full hem: wide enough for the lunge of his combat portrait."""
    t = np.clip((1.42 - np.asarray(z, float)) / 1.18, 0, 1)
    hip, flare = np.sin(np.clip(t / .22, 0, 1) * pi / 2), np.clip((t - .08) / .92, 0, 1) ** 1.05
    return .176 + .038 * hip + .225 * flare, .142 + .042 * hip + .205 * flare, .012 + .035 * t ** 2


def build_joints():
    bones.body(globals_as_module)
    J = F.joint
    for side, s in (("L", 1), ("R", -1)):  # Ribbons of the mitre: over the rim of the collar, then down on the hood.
        for i in range(len(RIBBON) - 1):
            J(f"Ribbon{side}{i + 1}", RIBBON[i] * (s, 1, 1), RIBBON[i + 1] * (s, 1, 1), f"Ribbon{side}{i}" if i else "Hat")
    globals()["GRIP"], globals()["SHAFT"] = bones.staff(globals_as_module, "Scepter", "Right", -.5, .6)
    F.BONES[:] = F.JOINTS


import sys as _sys  # noqa: E402
globals_as_module = _sys.modules[__name__]
