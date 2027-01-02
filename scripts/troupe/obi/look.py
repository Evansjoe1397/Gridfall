"""Who Obi Wan is: forty-five, weathered and calm, a dark beard gone grey at the chin, eyes that wait in the shade of his hood."""
import numpy as np

SKIN = (.690, .470, .345)
OPEN = .0052
BROW, BROW_WIDTH = (.135, .100, .080), .0060
BEARD, BEARD_FULL, BEARD_JAW, BEARD_SOLID = (.150, .115, .095), 1.0, 1.0, .30
GREY, GREY_TONE = .10, (.50, .48, .46)
HAIR_ROOT, SCALP = (.120, .090, .075), .95
UNDER_JAW = .35
GLOW = False
WHITE, IRIS = (.78, .75, .71), (.22, .36, .44)
LINES = [
    ([(0, .0480), (.018, .0495), (.040, .0485)], .0012, .00034, .20),
    ([(.0685, .0010), (.0750, .0020), (.0800, .0045)], .0009, .00028, .20),
    ([(.0200, -.0410), (.0290, -.0530), (.0350, -.0660)], .0019, .00038, .22),
]


def carve(f, mouth):
    """A lean but full face: no hollow cheek, a straight nose, and a beard trimmed to the jaw."""
    for s in (-1, 1):
        f.add(f.ellipsoid((s * .0490, -.0580, -.0600), (.0250, .0310, .0390)), .044)
    f.add(f.path([(0, -.1180, .0200), (0, -.1290, -.0060), (0, -.1355, -.0300)], [.0080, .0086, .0086], .01), .012)
    f.add(f.path([(-.0680, .004, -.0560), (-.0600, -.040, -.1020), (-.0340, -.0840, -.1330), (0, -.1000, -.1470), (.0340, -.0840, -.1330), (.0600, -.040, -.1020), (.0680, .004, -.0560)], [.0080, .0140, .0180, .0200, .0180, .0140, .0080], .03), .028)
    f.add(f.ellipsoid((0, -.1030, -.1120), (.0210, .0110, .0090)), .016)


def finish(f, mouth):
    pass


def paint(x, y, z, a, turn, noise, layer):
    ramp = lambda v, p, q: (lambda t: t * t * (3 - 2 * t))(np.clip((v - p) / (q - p), 0, 1))
    edge = -.0600 - .0300 * ramp(y, -.010, -.070) + .003 * np.clip(noise(20), -1, 1)
    under = ramp(z, edge + .006, edge - .012) * ramp(z, -.196, -.172) * ramp(y, .020, .000)
    mouth_ = np.exp(-((a / .030) ** 4 + ((z + .0885) / .0092) ** 4))
    strands = noise(4) * .5 + noise(9) * .5
    under = under * (1 - .95 * mouth_)
    layer(under * .92, (.130, .100, .082))
    layer(under * ramp(z, -.108, -.135) * ramp(a, .040, .008) * np.clip(.6 + .3 * strands, 0, .9), (.47, .45, .43))
    return under * .00010 * strands
