"""Kazka's head and hands, sculpted as signed-distance fields.

Head space: origin between the ears, x right, -y toward the viewer, z up.
"""
import numpy as np
from sdf import Field, smin

EYE = np.array((.0490, -.0800, .002))
EYE_R = .0330
LID = .0320


def lid_curves(x):
    """Upper and lower lash lines for x measured outward from the eye centre."""
    t = np.clip(x / LID, -1, 1)
    arch = np.maximum(1 - np.abs(t) ** 2.3, 0)
    tilt = .0042 * t
    return tilt + .0158 * arch ** .75, tilt - .0104 * arch


def head():
    f = Field((-.17, -.20, -.30), (.17, .19, .20), .0032)
    f.add(f.ellipsoid((0, .022, .052), (.122, .143, .122)))
    f.add(f.ellipsoid((0, -.028, -.012), (.101, .097, .125)), .05)
    # Jaw tapers to a small rounded chin.
    f.add(f.ellipsoid((0, -.052, -.082), (.071, .064, .060)), .05)
    f.add(f.ellipsoid((0, -.090, -.121), (.022, .021, .018)), .045)
    for s in (-1, 1):
        f.add(f.cone((s * .076, .008, -.056), (s * .020, -.080, -.116), .026, .017), .05)
        f.add(f.ellipsoid((s * .053, -.071, -.048), (.036, .032, .033)), .045)
    # Shallow orbital planes set the brow in front of the eyes.
    for s in (-1, 1):
        f.cut(f.ellipsoid((s * .049, -.137, .002), (.036, .021, .025)), .032)
        f.add(f.cone((s * .022, -.108, .037), (s * .070, -.088, .044), .007, .005), .035)
    # Lids are a thin shell over the separate eyeball, opened along the lash lines.
    for s in (-1, 1):
        c = (s * EYE[0], EYE[1], EYE[2])
        f.add(f.ellipsoid(c, (EYE_R + .0040,) * 3), .010)
        upper, lower = lid_curves((f.x - c[0]) * s)
        z = f.z - c[2]
        opening = np.maximum(np.maximum(z - upper, lower - z), np.abs(f.x - c[0]) - LID)
        opening = np.maximum(opening, f.y - (c[1] - .004))
        f.cut(opening, .0025)
        # Crease above the lid.
        crease = [(s * (EYE[0] + u * LID), EYE[1] - .0355 * np.sqrt(max(0, 1 - (u * .86) ** 2)) - .001,
                   EYE[2] + .0245 * max(0, 1 - abs(u) ** 2.4) ** .8 + .0035 * u) for u in np.linspace(-.85, .95, 9)]
        f.cut(f.path(crease, [.0013] * 9), .006)
    # A narrow bridge, lifted tip and small wings.
    f.add(f.path([(0, -.111, .026), (0, -.121, -.006), (0, -.135, -.033)], [.0078, .0070, .0078], .01), .022)
    f.add(f.ellipsoid((0, -.1375, -.0365), (.0094, .0100, .0084)), .010)
    for s in (-1, 1):
        f.add(f.ellipsoid((s * .0098, -.1250, -.0400), (.0064, .0088, .0060)), .009)
        f.cut(f.ellipsoid((s * .0054, -.1325, -.0462), (.0028, .0044, .0024)), .003)
    # Philtrum, cupid's bow and a fuller lower lip.
    f.add(f.ellipsoid((0, -.098, -.077), (.040, .024, .026)), .035)
    for s in (-1, 1):
        f.add(f.cone((s * .0055, -.1215, -.0705), (s * .0260, -.1085, -.0755), .0062, .0028), .008)
        f.add(f.cone((s * .0045, -.1195, -.0850), (s * .0225, -.1085, -.0785), .0076, .0032), .008)
        f.cut(f.path([(0, -.1290, -.0772), (s * .011, -.1260, -.0766), (s * .0285, -.1105, -.0752)],
                     [.0010, .0010, .0009]), .0045)
    f.cut(f.cone((0, -.1235, -.054), (0, -.1275, -.063), .0016, .0022), .008)
    f.cut(f.ellipsoid((0, -.1175, -.1000), (.018, .006, .0050)), .016)
    # Ears peek through the hair.
    for s in (-1, 1):
        f.add(f.ellipsoid((s * .112, .012, -.012), (.013, .021, .033), roll=s * .18), .012)
        f.cut(f.ellipsoid((s * .124, .004, -.010), (.008, .012, .021), roll=s * .18), .006)
    # Neck continues below the collar and overlaps the bust.
    f.add(f.path([(0, .040, -.050), (0, .034, -.160), (0, .046, -.300)], [.056, .041, .047], .02), .030)
    for s in (-1, 1):
        f.add(f.cone((s * .062, .040, -.070), (s * .013, .002, -.285), .010, .008), .025)
    return f.mesh()


# Finger rows: base, splay, segment lengths and radius in hand space.
FINGERS = [(-.0270, -.16, (.036, .023, .019), .0088), (-.0090, -.045, (.040, .026, .021), .0090),
           (.0090, .05, (.037, .024, .020), .0086), (.0255, .17, (.029, .018, .017), .0076)]


def hand(curl=(.18, .26, .34, .46)):
    """Left hand hanging along -z: palm faces the body (-x), thumb forward (-y)."""
    f = Field((-.075, -.095, -.215), (.055, .075, .055), .0027)
    f.add(f.path([(0, .002, .055), (0, .002, .010), (0, .000, -.012)], [.0225, .0190, .0200], .01))
    f.add(f.ellipsoid((.001, 0, -.050), (.0165, .0370, .0480)), .020)
    for (base, splay, lengths, radius), bend in zip(FINGERS, curl):
        p = np.array((0, base, -.082 + abs(base) * .16))
        points, radii, angle = [p + (0, 0, .020), p], [radius * 1.1, radius], 0.0
        for i, length in enumerate(lengths):
            angle += bend * (.55 if i == 0 else 1)
            p = p + length * np.array((-np.sin(angle), np.sin(splay) * np.cos(angle), -np.cos(angle) * np.cos(splay)))
            points.append(p)
            radii.append(radius * (.93, .84, .66)[i])
        f.add(f.path(points, radii, .002), .007)
    f.add(f.path([(-.004, -.018, -.026), (-.014, -.043, -.052), (-.020, -.052, -.080), (-.022, -.051, -.101)],
                 [.0140, .0112, .0092, .0066], .004), .014)
    return f.mesh()


def smooth(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


SKIN = np.array((.955, .800, .735))


def paint_face(x, z):
    """Porcelain skin and stage make-up as sRGB over the front projection."""
    a = np.abs(x)
    c = np.broadcast_to(SKIN, x.shape + (3,)).copy()

    def layer(mask, colour):
        nonlocal c
        m = np.clip(mask, 0, 1)[..., None]
        c = c * (1 - m) + np.array(colour) * m

    blob = lambda cx, cz, rx, rz: np.exp(-(((a - cx) / rx) ** 2 + ((z - cz) / rz) ** 2))
    layer(.42 * blob(.060, -.034, .026, .019), (.93, .47, .43))
    layer(.24 * blob(0, -.037, .013, .009), (.93, .50, .45))
    layer(.16 * blob(0, -.128, .018, .012), (.93, .52, .47))
    layer(.12 * np.exp(-((a - .098) / .022) ** 2), (.72, .43, .42))
    # Eye make-up follows the sculpted lid exactly.
    ex, ez = a - EYE[0], z - EYE[2]
    upper, lower = lid_curves(ex)
    span = smooth(LID * 1.28, LID * .80, np.abs(ex))
    shadow = smooth(.021, .001, ez - upper) * smooth(-.004, .001, ez - upper) * span
    layer(.60 * shadow * smooth(-.034, .026, ex), (.58, .13, .17))
    layer(.30 * smooth(.010, .0, lower - ez) * smooth(-.002, .001, lower - ez) * span, (.66, .25, .26))
    line = smooth(.0052, .0030, ez - upper + .0008 - .0014 * ex / LID) * smooth(-.006, -.004, ez - upper)
    layer(line * smooth(LID * 1.03, LID * .97, np.abs(ex)), (.09, .035, .055))
    wing = smooth(.0030, .0012, np.abs(ez - (.0042 + (ex - .030) * .62)) + np.maximum(ex - .031, 0) * .16)
    layer(wing * smooth(.028, .031, ex) * smooth(.047, .043, ex), (.09, .035, .055))
    layer(.75 * smooth(.0020, .0008, np.abs(ez - lower + .0014)) * smooth(-.012, .012, ex) * span, (.27, .09, .11))
    # Brows: a soft tapering arch broken into short directional hairs.
    u = (a - .017) / .068
    arch = .0420 + .0125 * np.sin(np.clip(u, 0, 1) * 2.25) - .0045 * np.clip(u, 0, 1) ** 3
    width = .0052 * (1 - .72 * np.clip(u, 0, 1) ** 1.6)
    hairs = .90 + .10 * np.sin((a * .9 - z * 1.1 * (1 - u)) * 1500)
    layer(.94 * hairs * smooth(1.08, .55, np.abs(z - arch) / width) * smooth(-.02, .10, u) * smooth(1.03, .93, u), (.115, .055, .075))
    # Lips: cupid's bow, darker parting line and a soft highlight.
    t = np.clip(a / .0290, 0, 1.2)
    parting = -.0772 + .0020 * t ** 2
    top = parting + (.0098 + .0026 * np.exp(-((a - .0060) / .0045) ** 2) - .0010 * np.exp(-(a / .0028) ** 2)) * np.maximum(1 - t ** 1.7, 0)
    bottom = parting - .0152 * np.maximum(1 - t ** 2.2, 0) ** .85
    lips = smooth(-.0009, .0009, top - z) * smooth(-.0009, .0009, z - bottom) * (t < 1)
    layer(.93 * lips, (.69, .085, .125))
    layer(.32 * lips * np.exp(-(((a - .004) / .010) ** 2 + ((z + .0855) / .0030) ** 2)), (.99, .62, .60))
    layer(.75 * lips * smooth(.0022, .0004, np.abs(z - parting)), (.27, .015, .045))
    # The Narrator's marks: three painted drops below each eye and a brow star.
    for i, (mx, mz, r) in enumerate(((.049, -.0215, .0027), (.0585, -.0195, .0021), (.0395, -.0205, .0021))):
        layer(smooth(1.15, .85, np.hypot((a - mx) / r, (z - mz) / (r * 1.55))), (.71, .06, .10))
    diamond = a / .0046 + np.abs(z - .070) / .0098
    layer(smooth(1.1, .9, diamond), (.71, .06, .10))
    for mz, r in ((.0855, .0021), (.0555, .0018)):
        layer(smooth(1.15, .85, np.hypot(a, z - mz) / r), (.71, .06, .10))
    layer(smooth(1.15, .85, np.hypot(a - .0100, z - .070) / .0019), (.71, .06, .10))
    return np.clip(c, 0, 1)


def paint_iris(n=256):
    """Garnet iris. The neutral range leaves room for the runtime pose tint."""
    v, u = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    r, angle = np.hypot(u, v), np.arctan2(v, u)
    fibres = .5 + .28 * np.sin(angle * 38 + 5 * np.sin(angle * 5) + r * 9) + .22 * np.sin(angle * 71 - r * 14)
    base = np.array((.44, .055, .085)) * (.62 + .62 * fibres[..., None])
    glow = smooth(-.2, .9, v)[..., None] * smooth(.95, .4, r)[..., None]
    c = base + glow * np.array((.62, .21, .16)) * (.55 + .45 * fibres[..., None])
    c *= (1 - .93 * smooth(.74, .97, r))[..., None]
    c *= (1 - smooth(.42, .34, r) * .97)[..., None]
    for px, py, pr, power in ((-.32, -.38, .19, 1), (.34, .40, .10, .75)):
        m = smooth(1.15, .8, np.hypot(u - px, v - py) / pr)[..., None] * power
        c = c * (1 - m) + m * np.array((1, .97, .95))
    return np.clip(c, 0, 1)


def iris_cap(side, rings=5, segments=28, radius=.0172):
    """A lens-shaped cap that sits just proud of the eyeball."""
    points, uvs = [], []
    R = EYE_R + .0004
    centre = np.array((side * (EYE[0] - .0012), EYE[1], EYE[2] + .0022))
    for i in range(rings + 1):
        for j in range(segments if i else 1):
            a, r = 2 * np.pi * j / segments, radius * i / rings
            x, z = r * np.cos(a), r * np.sin(a)
            points.append(centre + (x, -np.sqrt(R * R - r * r) - .0006, z))
            # Image row zero is the bottom in Blender; catchlight sits upper left.
            uvs.append((.5 + .5 * x / radius, .5 + .5 * z / radius))
    faces = [(0, 1 + j, 1 + (j + 1) % segments) for j in range(segments)]
    for i in range(1, rings):
        p, q = 1 + (i - 1) * segments, 1 + i * segments
        faces += [(p + j, q + j, q + (j + 1) % segments, p + (j + 1) % segments) for j in range(segments)]
    return np.array(points), faces, np.array(uvs)


def lashes(side):
    """A continuous upper lash ribbon cut into curled points."""
    points, faces = [], []
    count = 15
    for i in range(count):
        u = -.72 + 1.72 * i / (count - 1)
        for k, du in enumerate((-.062, .062)):
            x = np.clip(u + du, -.98, 1.0) * LID
            z = lid_curves(np.array(x))[0]
            y = -np.sqrt(max((EYE_R + .0038) ** 2 - x * x - z * z, 1e-5))
            points.append((side * (EYE[0] + x), EYE[1] + y, EYE[2] + z))
        length = .0065 + .0105 * max(0, (u + .6) / 1.6)
        x = u * LID
        z = lid_curves(np.array(x))[0]
        y = -np.sqrt(max((EYE_R + .0038) ** 2 - x * x - z * z, 1e-5))
        mid = np.array((side * (EYE[0] + x + u * length * .35), EYE[1] + y - length * .62, EYE[2] + z + length * .18))
        tip = mid + (side * u * length * .50, -length * .12, length * .66)
        n = len(points)
        points += [tuple(mid + (-side * .0009, 0, 0)), tuple(mid + (side * .0009, 0, 0)), tuple(tip)]
        faces += [(n - 2, n - 1, n + 1, n), (n, n + 1, n + 2)]
    return np.array(points), faces
