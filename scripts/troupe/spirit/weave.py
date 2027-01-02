"""His vestments seen through: white that leans to blue in its folds, and pale gold."""
from pathlib import Path

_base = Path(__file__).resolve().parents[1] / "john" / "weave.py"
exec(compile(_base.read_text(encoding="utf8"), str(_base), "exec"), globals())

WHITE, DAMASK = np.array((.900, .915, .940)), np.array((.985, .985, .975))
GROUND, THREAD, DEEP = np.array((.800, .640, .360)), np.array((1.0, .900, .600)), np.array((.600, .430, .190))
CRIMSON = np.array((.700, .560, .310))  # The stole is cloth of gold.
_hide = leather


def leather(n=512):
    c, t = _hide(n)
    return np.clip(c * np.array((2.0, 2.9, 3.4)), 0, 1), t
