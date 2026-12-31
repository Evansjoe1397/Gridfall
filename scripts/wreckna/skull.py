"""Wreckna's skull, jaw and hands, sculpted as signed-distance fields.

Head space: origin between the jaw hinges, x right, -y toward the viewer, z up.
"""
import numpy as np
from sdf import Field

EYE = np.array((.0500, -.0800, .0120))


def arch(t, width=.043, front=-.119, depth=.052):
    """Point on the dental arch for t in -1..1."""
    return width * np.sin(t * 1.45), front + depth * (1 - np.cos(t * 1.45))


def cranium():
    f = Field((-.17, -.19, -.15), (.17, .21, .21), .0030)
    f.add(f.ellipsoid((0, .036, .064), (.121, .146, .116)))
    f.add(f.ellipsoid((0, -.052, .068), (.094, .072, .076)), .05)
    # Upper jaw tapers from the cheeks to the teeth.
    f.add(f.ellipsoid((0, -.070, -.040), (.052, .052, .050)), .045)
    f.add(f.ellipsoid((0, .020, -.045), (.060, .070, .045)), .04)
    for s in (-1, 1):
        # Flaring cheekbones with an open arch behind them.
        f.add(f.path([(s * .052, -.106, -.036), (s * .082, -.088, -.026), (s * .108, -.040, -.018), (s * .116, .016, -.016)],
                     [.013, .0165, .0110, .0085], .01), .018)
        f.add(f.cone((s * .088, -.086, -.022), (s * .093, -.082, .036), .012, .009), .015)
        # Sunken temples and hollow cheeks.
        f.cut(f.ellipsoid((s * .138, -.040, .050), (.030, .046, .044)), .030)
        f.cut(f.ellipsoid((s * .083, -.052, -.066), (.030, .046, .030), roll=-s * .35), .020)
    # Deep sockets slant down toward the nose: a permanent scowl.
    for s in (-1, 1):
        f.cut(f.ellipsoid((s * .0500, -.118, .0110), (.0345, .056, .0305), roll=s * .34), .010)
        f.cut(f.ellipsoid((s * .0500, -.066, .0100), (.0290, .036, .0260)), .012)
    for s in (-1, 1):
        f.add(f.path([(s * .007, -.128, .0240), (s * .036, -.133, .0400), (s * .068, -.116, .0600), (s * .092, -.086, .0640)],
                     [.0120, .0145, .0130, .0085], .01), .012)
    f.cut(f.path([(0, -.150, .062), (0, -.140, .034)], [.004, .006]), .018)
    # Nasal bridge over a split, upside-down heart.
    f.add(f.path([(0, -.120, .020), (0, -.134, -.002)], [.0105, .0070]), .012)
    for s in (-1, 1):
        f.cut(f.path([(s * .0050, -.140, -.008), (s * .0125, -.132, -.036)], [.0050, .0088], .004), .004)
    f.add(f.cone((0, -.108, -.004), (0, -.114, -.044), .0028, .0034), .004)
    # Tooth roots ripple the gum line.
    for i in range(12):
        t = -1 + 2 * (i + .5) / 12
        x, y = arch(t)
        f.add(f.cone((x, y + .003, -.050), (x, y, -.078), .0040, .0074), .009)
    # Fractures: one splits the brow, one runs over the crown.
    f.cut(f.path([(.038, -.142, .046), (.047, -.126, .078), (.036, -.112, .098), (.050, -.090, .124), (.043, -.060, .144), (.062, -.030, .150)],
                 [.0030, .0044, .0036, .0042, .0030, .0014]), .003)
    f.cut(f.path([(.036, -.112, .098), (.018, -.108, .110), (.010, -.090, .126)], [.0034, .0026, .0010]), .003)
    f.cut(f.path([(-.085, -.030, .124), (-.096, .010, .118), (-.088, .046, .132), (-.100, .080, .108)], [.0010, .0030, .0032, .0010]), .003)
    f.cut(f.ellipsoid((-.080, -.078, .098), (.011, .014, .010)), .005)
    return f.mesh()


def jaw():
    """Long mandible with a jutting, square chin."""
    f = Field((-.14, -.17, -.20), (.14, .07, .00), .0030)
    for s in (-1, 1):
        f.add(f.path([(s * .100, .020, -.030), (s * .098, .014, -.075), (s * .088, .000, -.112), (s * .062, -.060, -.136), (s * .030, -.104, -.150)],
                     [.0100, .0125, .0170, .0160, .0170], .012), .012)
        f.add(f.cone((s * .100, .020, -.030), (s * .092, -.012, -.050), .009, .008), .014)
        f.add(f.ellipsoid((s * .021, -.118, -.163), (.018, .015, .015)), .014)
    f.add(f.ellipsoid((0, -.108, -.150), (.035, .018, .023)), .016)
    # Bar that carries the lower teeth.
    f.add(f.path([(x, y + .006, -.127) for x, y in (arch(t, .040, -.112) for t in np.linspace(-1, 1, 9))], [.0105] * 9), .012)
    for i in range(10):
        x, y = arch(-1 + 2 * (i + .5) / 10, .040, -.112)
        f.add(f.cone((x, y + .002, -.134), (x, y, -.116), .0040, .0068), .007)
    f.cut(f.path([(.020, -.140, -.170), (.024, -.128, -.150), (.018, -.128, -.136)], [.0018, .0030, .0012]), .003)
    return f.mesh()


def teeth():
    """(root, tip, radius, belongs to jaw) for each tooth; canines are fangs."""
    rows = []
    for i in range(12):
        x, y = arch(-1 + 2 * (i + .5) / 12)
        fang = i in (3, 8)
        rows.append(((x, y - .001, -.072), (x * 1.01, y - (.004 if fang else .001), -.1130 if fang else -.0985 + .0016 * ((i * 7) % 3)), .0072 if fang else .0068, False))
    for i in range(10):
        if i == 6:
            continue  # A gap from some forgotten duel.
        x, y = arch(-1 + 2 * (i + .5) / 10, .040, -.112)
        rows.append(((x, y - .001, -.124), (x, y - .001, -.1015 - .0018 * ((i * 5) % 3)), .0066, True))
    return rows


# Finger rows: base, splay, three segment lengths and radius, in hand space.
FINGERS = {"Index": (-.034, -.20, (.052, .036, .040), .0092), "Middle": (-.011, -.05, (.057, .040, .043), .0095),
           "Ring": (.012, .08, (.052, .037, .041), .0090), "Little": (.034, .24, (.041, .029, .035), .0080)}


def hand_joints():
    """name -> knuckle points in the hand's local space (fingers along -z, palm -x, thumb -y)."""
    rows = {}
    for name, (base, splay, lengths, _) in FINGERS.items():
        p = np.array((0, base, -.088 + abs(base) * .20))
        points, angle = [p], .14
        for i, length in enumerate(lengths):
            angle += (.05, .16, .22)[i]
            p = p + length * np.array((-np.sin(angle), np.sin(splay) * np.cos(angle), -np.cos(angle) * np.cos(splay)))
            points.append(p)
        rows[name] = points
    rows["Thumb"] = [np.array(p) for p in ((-.010, -.030, -.030), (-.024, -.062, -.058), (-.032, -.074, -.094), (-.037, -.070, -.132))]
    return rows


def hand():
    f = Field((-.090, -.110, -.250), (.040, .090, .050), .0030)
    # Eight small carpals.
    for i, (y, z) in enumerate(((-.018, -.010), (0, -.006), (.017, -.010), (-.022, -.028), (-.006, -.026), (.010, -.027), (.024, -.024))):
        f.add(f.ellipsoid((.001, y, z), (.0125, .0115, .0115)), .005)
    for name, points in hand_joints().items():
        r = FINGERS[name][3] if name in FINGERS else .0098
        root = np.array((.002, points[0][1] * .55, -.032)) if name != "Thumb" else np.array((0, -.016, -.014))
        chain = [root, *points]
        for i, (a, b) in enumerate(zip(chain, chain[1:])):
            last = i == len(chain) - 2
            k = 1 - .10 * max(0, i - 1)
            # Waisted shafts between swollen joints; the last bone is a talon.
            mid = (a + b) / 2
            f.add(f.path([a, mid, b], [r * 1.02 * k, r * .62 * k, r * .20 if last else r * .98 * k]), .004)
            if i:
                f.add(f.ellipsoid(a, (r * 1.18 * k,) * 3), .004)
    return f.mesh()
