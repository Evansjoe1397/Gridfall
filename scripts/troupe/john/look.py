"""Who John Christ is: sixty-five, square and well fed, white beard, grey brows, and eyes that have seen sin."""
import sys

import numpy as np

SPIRIT = "--spirit" in sys.argv  # The possessed form: same man and same bones, black robes, skin like ash.
SKIN = (.800, .575, .460) if not SPIRIT else (.735, .690, .675)
OPEN = .0049
BROW, BROW_WIDTH = (.46, .44, .42), .0056
BEARD, BEARD_FULL, BEARD_JAW, BEARD_SOLID = (.84, .82, .79), 1.0, 1.0, .34
GREY, GREY_TONE = .30, (.86, .84, .81)
HAIR_ROOT, SCALP = (.80, .78, .75), .9
UNDER_JAW = .15
GLOW = SPIRIT
WHITE, IRIS = ((.80, .77, .73), (.28, .40, .50)) if not SPIRIT else ((1.0, .96, .88), (1.0, .42, .25))
# Lines of (x, z) points: width, depth, tint. Few and soft: he is stern, not gaunt.
LINES = [
    ([(0, .0500), (.018, .0515), (.040, .0500), (.054, .0470)], .0013, .00040, .26),
    ([(0, .0395), (.016, .0410), (.036, .0405), (.050, .0375)], .0012, .00036, .22),
    ([(.0680, .0040), (.0740, .0070), (.0790, .0110)], .0009, .00030, .22),
    ([(.0685, .0000), (.0750, -.0005), (.0800, .0010)], .0009, .00030, .22),
    ([(.0200, -.0400), (.0290, -.0520), (.0350, -.0660)], .0019, .00045, .26),
    ([(.0260, -.0130), (.0400, -.0185), (.0560, -.0140)], .0016, .00030, .18),
]


def carve(f, mouth):
    """Broader and heavier than Logan: a thick neck, full cheeks, a strong nose, and the mass of his beard."""
    for s in (-1, 1):
        f.add(f.ellipsoid((s * .0500, -.0560, -.0620), (.0270, .0330, .0400)), .044)
        f.add(f.path([(s * .050, .020, -.120), (s * .060, .030, -.300)], [.030, .040], .02), .04)
    f.add(f.path([(0, -.1180, .0200), (0, -.1310, -.0060), (0, -.1375, -.0300)], [.0085, .0092, .0090], .01), .012)  # A strong straight bridge.
    f.add(f.ellipsoid((0, -.1040, -.1120), (.0230, .0120, .0100)), .016)
    # The beard is one soft volume from ear to ear; strand cards lie on top of it.
    f.add(f.path([(-.0690, .004, -.0560), (-.0620, -.040, -.1060), (-.0360, -.0860, -.1400), (0, -.1060, -.1560), (.0360, -.0860, -.1400), (.0620, -.040, -.1060), (.0690, .004, -.0560)], [.0120, .0200, .0250, .0270, .0250, .0200, .0120], .035), .030)
    f.add(f.ellipsoid((0, -.0860, -.1660), (.0430, .0340, .0300)), .040)


def finish(f, mouth):
    pass


def paint(x, y, z, a, turn, noise, layer):
    """The beard's ground, so that no skin shows between the strands."""
    ramp = lambda v, p, q: (lambda t: t * t * (3 - 2 * t))(np.clip((v - p) / (q - p), 0, 1))
    edge = -.0560 - .0320 * ramp(y, -.010, -.070) + .004 * np.clip(noise(20), -1, 1)  # From the sideburn down to the corner of the mouth.
    under = ramp(z, edge + .006, edge - .012) * ramp(z, -.196, -.172) * ramp(y, .026, .004)
    mouth_ = np.exp(-((a / .030) ** 4 + ((z + .0885) / .0092) ** 4))
    strands = noise(4) * .5 + noise(9) * .5
    under = under * (1 - .95 * mouth_)
    layer(under * .96, (.80, .78, .75))
    layer(under * np.clip(.35 * strands, 0, .6), (.90, .89, .87))
    layer(under * np.clip(-.40 * strands, 0, .6), (.62, .60, .57))
    return under * .00010 * strands
