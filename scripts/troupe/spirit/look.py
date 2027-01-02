"""The Spirit of Justice: John Christ as he sees himself. The same square face, pale as candle wax, and no mercy in it."""
from pathlib import Path

_base = Path(__file__).resolve().parents[1] / "john" / "look.py"
exec(compile(_base.read_text(encoding="utf8"), str(_base), "exec"), globals())

SPIRIT = GLOW = False
SKIN = (.815, .735, .680)
OPEN = .0042  # Eyes narrowed at whoever stands before him.
WHITE, IRIS = (.90, .91, .92), (.66, .74, .82)
BROW, UNDER_JAW = (.60, .59, .58), .08
LINES = [
    ([(0, .0500), (.018, .0515), (.040, .0500), (.054, .0470)], .0013, .00040, .26),
    ([(.0085, .0060), (.0078, .0140), (.0092, .0235)], .0012, .00080, .46),  # Two furrows between the brows.
    ([(.0000, .0040), (.0060, .0022), (.0110, .0040)], .0011, .00050, .30),
    ([(.0200, -.0400), (.0290, -.0520), (.0350, -.0660)], .0021, .00065, .36),
    ([(.0260, -.0130), (.0400, -.0185), (.0560, -.0140)], .0016, .00035, .22),
]
