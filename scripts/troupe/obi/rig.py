"""Obi Wan's own skeleton: a fighter's body under split robes, a hood that moves, and two places for his saber.

Measures and weight painting start from scripts/logan/rig.py; the short, slit robe, the sash, the sleeves and the
saber bones are his own. `Saber` lies across the right palm and `SaberBelt` hangs at his left hip; every clip
shows one of the two by scale, so that the hilt is never in both places.
"""
from pathlib import Path

_base = Path(__file__).resolve().parents[2] / "logan" / "rig.py"
exec(compile(_base.read_text(encoding="utf8"), str(_base), "exec"), globals())

import bones  # noqa: E402

SHOULDER, ELBOW, WRIST = vec(.212, .018, 1.788), vec(.462, .034, 1.530), vec(.680, -.006, 1.316)
F.SHOULDER, F.ELBOW, F.WRIST = SHOULDER, ELBOW, WRIST
HEM, SKIRT_MID = .560, .880
CUFF_AT, CUFF_DROP = .52, .170
CAPE_ANGLES, HAIR = np.zeros(0), ()
CHARMS = {"CharmL": (.17, 1.345, 1.010, .700), "CharmR": (tau - .20, 1.345, 1.040, .760)}  # The loose ends of his sash.
CHARM_OUT = .050
HAT_HINGE = vec(0, -.020, .060)
HAT, HAT_PITCH = vec(0, .012, 2.150), 0


def skirt_profile(z):
    """Close over the hips; the tails hang almost straight and only open when he moves."""
    t = np.clip((1.42 - np.asarray(z, float)) / .90, 0, 1)
    hip, flare = np.sin(np.clip(t / .28, 0, 1) * pi / 2), np.clip((t - .10) / .90, 0, 1) ** 1.05
    return .160 + .042 * hip + .112 * flare, .126 + .044 * hip + .100 * flare, .012 + .026 * t ** 2


def skirt_weights(p):
    a = np.arctan2(p[:, 0], skirt_profile(p[:, 2])[2] - p[:, 1])
    return columns(p, a, tau * np.arange(SKIRT_N) / SKIRT_N, [("Hips", 1.290), ("A", 1.080), ("B", .740)], lambda i, k: f"Skirt{i}{k}", "Hips")


def build_joints():
    bones.body(globals_as_module)
    globals()["GRIP"], globals()["SHAFT"] = bones.staff(globals_as_module, "Saber", "Right", -.14, .16)
    globals()["HOOK"], globals()["HANG"] = vec(.205, -.060, 1.330), unit(vec(.10, .22, 1))
    F.joint("SaberBelt", HOOK, HOOK + HANG * .12, "Hips")
    F.BONES[:] = F.JOINTS


import sys as _sys  # noqa: E402
globals_as_module = _sys.modules[__name__]
