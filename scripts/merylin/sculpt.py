"""Merylin's head and gauntlet. Head space follows scripts/kazka/head.py: x right, -y toward the viewer, z up.

Kazka is a porcelain doll; Merylin is a grown woman, so she keeps human measurements: eyes a
fifth of the face wide with the lid resting on the iris, the nose ending midway between brow
and chin, and make-up light enough to leave the skin showing. The shared helpers read these values.
"""
import numpy as np

import head as H
from sdf import Field

H.EYE = EYE = np.array((.0440, -.0800, .0035))
H.EYE_R = EYE_R = .0280
H.LID = LID = .0258


def lid_curves(x):
    t = np.clip(x / LID, -1, 1)
    # The upper lid peaks toward the nose and the lower one toward the temple.
    upper = np.maximum(1 - np.abs(t + .10 * (1 - t * t)) ** 2.2, 0) ** .80
    lower = np.maximum(1 - np.abs(t - .16 * (1 - t * t)) ** 2.2, 0) ** .90
    tilt = .0030 * t
    return tilt + .0110 * upper, tilt - .0068 * lower


H.lid_curves = lid_curves
smooth = H.smooth


def head():
    f = Field((-.17, -.20, -.32), (.17, .19, .20), .0026)
    f.add(f.ellipsoid((0, .022, .052), (.115, .140, .122)))
    f.add(f.ellipsoid((0, -.026, -.010), (.087, .096, .124)), .05)
    # An oval lower face: soft jaw corners running into a rounded chin.
    f.add(f.ellipsoid((0, -.052, -.086), (.049, .061, .055)), .048)
    f.add(f.ellipsoid((0, -.0930, -.1250), (.0165, .0185, .0170)), .040)
    for s in (-1, 1):
        f.add(f.cone((s * .061, .004, -.058), (s * .013, -.082, -.122), .0205, .0145), .046)
        # Cheekbone, then the fuller flesh beside the mouth.
        f.add(f.ellipsoid((s * .0560, -.0720, -.030), (.0310, .0290, .0220)), .042)
        f.add(f.ellipsoid((s * .0390, -.0820, -.052), (.0250, .0240, .0240)), .036)
        f.cut(f.ellipsoid((s * EYE[0], -.1360, .004), (.033, .0225, .0220)), .034)
        f.add(f.cone((s * .017, -.1090, .0330), (s * .066, -.0880, .0400), .0070, .0050), .034)
    for s in (-1, 1):
        c = (s * EYE[0], EYE[1], EYE[2])
        f.add(f.ellipsoid(c, (EYE_R + .0036,) * 3), .012)
        upper, lower = lid_curves((f.x - c[0]) * s)
        z = f.z - c[2]
        opening = np.maximum(np.maximum(z - upper, lower - z), np.abs(f.x - c[0]) - LID)
        opening = np.maximum(opening, f.y - (c[1] - .004))
        f.cut(opening, .0018)
        # Lid crease with a little hooding above it.
        ball = lambda u, up, k: (s * (EYE[0] + u * LID), EYE[1] - np.sqrt(max((EYE_R + .0036) ** 2 - (u * LID) ** 2 - up ** 2, 1e-6)), EYE[2] + up + k * u)
        crease = [ball(u, .0062 + .0098 * max(0, 1 - abs(u) ** 2.4) ** .8, .0022) for u in np.linspace(-.80, 1.02, 11)]
        f.cut(f.path(crease, [.0010] * 11), .0050)
        f.add(f.cone((s * .030, -.1010, .0300), (s * .066, -.0925, .0245), .0040, .0040), .022)
    # Nose: a straight bridge that widens into a soft tip and rounded wings.
    f.add(f.path([(0, -.1075, .0300), (0, -.1175, .0020), (0, -.1290, -.0240), (0, -.1355, -.0385)], [.0080, .0072, .0078, .0088], .01), .024)
    f.add(f.ellipsoid((0, -.1375, -.0425), (.0102, .0095, .0084)), .014)
    f.add(f.cone((0, -.1330, -.0480), (0, -.1150, -.0545), .0042, .0050), .010)
    for s in (-1, 1):
        f.add(f.ellipsoid((s * .0118, -.1215, -.0452), (.0074, .0100, .0072)), .015)
        f.cut(f.ellipsoid((s * .0074, -.1270, -.0535), (.0032, .0050, .0020), roll=-s * .25), .0040)
        f.cut(f.path([(s * .0205, -.1130, -.0390), (s * .0215, -.1080, -.0480)], [.0008, .0008]), .008)
    # Mouth: a gentle muzzle, a shaped upper lip, a rounder lower lip and relaxed corners.
    f.add(f.ellipsoid((0, -.0960, -.080), (.040, .0235, .028)), .036)
    f.add(f.ellipsoid((0, -.1205, -.0762), (.0060, .0052, .0044)), .008)
    for s in (-1, 1):
        f.add(f.cone((s * .0065, -.1200, -.0752), (s * .0285, -.1050, -.0786), .0056, .0022), .008)
        f.add(f.cone((s * .0050, -.1180, -.0902), (s * .0250, -.1055, -.0828), .0078, .0030), .009)
        f.cut(f.path([(0, -.1268, -.0826), (s * .012, -.1235, -.0820), (s * .0325, -.1050, -.0778)], [.0007, .0007, .0007]), .0038)
        f.cut(f.ellipsoid((s * .0355, -.1040, -.0772), (.0026, .0036, .0030)), .009)
        f.add(f.cone((s * .0042, -.1165, -.0580), (s * .0052, -.1195, -.0690), .0016, .0018), .006)
    f.cut(f.cone((0, -.1215, -.0610), (0, -.1250, -.0695), .0008, .0016), .008)
    f.cut(f.ellipsoid((0, -.1160, -.1050), (.017, .0055, .0050)), .018)
    for s in (-1, 1):
        f.add(f.ellipsoid((s * .107, .012, -.012), (.012, .020, .031), roll=s * .18), .012)
        f.cut(f.ellipsoid((s * .118, .004, -.010), (.008, .012, .020), roll=s * .18), .006)
    f.add(f.path([(0, .038, -.050), (0, .030, -.170), (0, .040, -.320)], [.050, .0365, .0420], .02), .030)
    for s in (-1, 1):
        f.add(f.cone((s * .058, .036, -.070), (s * .012, -.004, -.300), .0095, .0080), .024)
    return f.mesh()


SKIN = np.array((.940, .757, .655))
AUBURN = np.array((.40, .185, .100))


def freckles(c, x, z, count, place, keep, gap, r, scale=1):
    """Scatter soft, separate spots, strong enough to survive the bright lights of the character selector."""
    spots = []
    while len(spots) < count:
        fx, fz = place(r)
        if r.random() < keep(fx, fz) and all(np.hypot(fx - p, fz - q) > gap for p, q in spots):
            spots.append((fx, fz))
    for fx, fz in spots:
        # Mostly soft, with a few stronger ones; none of them quite round.
        size, power = scale * r.uniform(.0011, .0021), .30 + .32 * r.random() ** 1.6
        turn, squash = r.uniform(0, np.pi), r.uniform(1.0, 1.6)
        g = np.ix_(np.abs(z[:, 0] - fz) < .006, np.abs(x[0] - fx) < .006)
        dx, dz = x[g] - fx, z[g] - fz
        along, across = dx * np.cos(turn) + dz * np.sin(turn), dz * np.cos(turn) - dx * np.sin(turn)
        m = (power * smooth(1.7, .1, np.hypot(along, across * squash) / size))[..., None]
        c[g] = c[g] * (1 - m) + np.array((.60, .31, .19)) * m


def paint_chest(x, z):
    """Collarbones and neckline, in world x and z: plain skin with freckles that fade toward the neck and shoulders."""
    c = np.broadcast_to(SKIN, x.shape + (3,)).copy()
    freckles(c, x, z, 230, lambda q: (q.uniform(-.17, .17), q.uniform(1.60, 1.86)),
             lambda fx, fz: np.exp(-(fx / .10) ** 2) * smooth(1.86, 1.76, fz), .0065, np.random.default_rng(11), 1.25)
    return np.clip(c, 0, 1)


def paint_face(x, z):
    """Living skin, freckles and light violet make-up, painted as sRGB over the front projection."""
    a = np.abs(x)
    c = np.broadcast_to(SKIN, x.shape + (3,)).copy()

    def layer(mask, colour):
        nonlocal c
        m = np.clip(mask, 0, 1)[..., None]
        c = c * (1 - m) + np.array(colour) * m

    blob = lambda cx, cz, rx, rz: np.exp(-(((a - cx) / rx) ** 2 + ((z - cz) / rz) ** 2))
    r = np.random.default_rng(5)
    # Uneven warmth under the skin keeps it from reading as plastic.
    mottle = np.zeros_like(x)
    for _ in range(26):
        k, phase = r.normal(0, 1, 2) * r.choice((90, 170, 320)), r.uniform(0, 6.3)
        mottle += np.sin(k[0] * x + k[1] * z + phase) / 26 ** .5
    layer(.055 * np.clip(mottle, 0, 2), (.86, .50, .40))
    layer(.045 * np.clip(-mottle, 0, 2), (1.0, .88, .78))
    # Blood shows at the cheeks, nose, chin and eyelids; the forehead and jaw run paler.
    layer(.23 * blob(.056, -.034, .028, .022), (.88, .43, .36))
    layer(.24 * blob(0, -.045, .016, .010), (.88, .45, .37))
    layer(.12 * blob(0, -.128, .020, .013), (.88, .48, .40))
    layer(.16 * blob(.0170, -.0480, .0050, .0080), (.70, .33, .26))
    layer(.12 * np.exp(-((a - .098) / .020) ** 2), (.72, .44, .36))
    layer(.16 * blob(.060, -.014, .018, .008), (1.0, .90, .81))
    layer(.14 * np.exp(-(a / .0045) ** 2) * smooth(-.040, -.022, z) * smooth(.028, .010, z), (1.0, .90, .81))
    layer(.14 * blob(.0245, -.0085, .012, .008), (.62, .38, .44))
    # Over the nose and cheeks, thinning toward the jaw and temples.
    freckles(c, x, z, 140, lambda q: (q.uniform(-.080, .080), q.normal(-.027, .013)), lambda fx, fz: np.exp(-(fx / .058) ** 2), .0038, r)
    ex, ez = a - EYE[0], z - EYE[2]
    upper, lower = lid_curves(ex)
    span = smooth(LID * 1.35, LID * .70, np.abs(ex))
    layer(.34 * smooth(.0150, .0005, ez - upper) * smooth(-.004, .001, ez - upper) * span * smooth(-.036, .020, ex), (.44, .22, .40))
    layer(.24 * smooth(.0020, .0004, np.abs(ez - upper - .0068)) * span, (.45, .22, .20))
    layer(.16 * smooth(.0090, .0, lower - ez) * smooth(-.002, .001, lower - ez) * span, (.60, .32, .34))
    # A thin lash line that fades toward the nose, and the wet pink rim of the lower lid.
    line = smooth(.0026, .0008, ez - upper - .0007 * ex / LID) * smooth(-.005, -.003, ez - upper)
    layer(.50 * line * smooth(LID * 1.10, LID * .96, np.abs(ex)) * smooth(-1.05, -.2, ex / LID), (.150, .070, .070))
    layer(.55 * smooth(.0016, .0004, np.abs(ez - lower + .0004)) * span, (.80, .47, .42))
    layer(.34 * smooth(.0016, .0004, np.abs(ez - lower + .0020)) * smooth(-.012, .014, ex) * span, (.32, .16, .14))
    layer(.50 * smooth(.0030, .0008, np.hypot(ex + LID * .98, ez + .0024)), (.84, .46, .42))
    # Brows: separate hairs that fan upward near the nose and lie flat toward the temple.
    u = (a - .0190) / .0520
    q = np.clip(u, 0, 1)
    arch = .0355 + .0085 * np.sin(q * 2.35) - .0050 * q ** 3 + .0008 * (x > 0)
    width = .0040 * (1 - .66 * q ** 1.7)
    body = smooth(1.35, .25, np.abs(z - arch) / width) * smooth(-.10, .22, u) * smooth(1.05, .82, u)
    lean = 1.5 - 1.2 * smooth(0, .45, u)
    hairs = .5 + .5 * np.sin((a - (z - arch) / np.maximum(lean, .3)) * 5200 + 2.2 * np.sin(a * 700))
    layer(body * (.52 + .34 * hairs), AUBURN)
    # Lips: a rose stain close to her own colour, softly edged.
    t = np.clip(a / .0335, 0, 1.2)
    parting = -.0826 + .0046 * t ** 2.2
    top = parting + (.0082 + .0022 * np.exp(-((a - .0068) / .0050) ** 2) - .0010 * np.exp(-(a / .0030) ** 2)) * np.maximum(1 - t ** 1.6, 0)
    bottom = parting - .0132 * np.maximum(1 - t ** 2.0, 0) ** .90
    lips = smooth(-.0018, .0014, top - z) * smooth(-.0020, .0016, z - bottom) * smooth(1.02, .93, t)
    grain = .5 + .5 * np.sin(a * 2600 + 1.5 * np.sin(a * 900))
    layer(.74 * lips, np.array((.715, .300, .300)))
    layer(.10 * lips * grain, (.56, .20, .20))
    layer(.16 * lips * smooth(-.0826, -.0760, z), (.55, .20, .20))
    layer(.24 * lips * np.exp(-(((a - .005) / .012) ** 2 + ((z + .0905) / .0032) ** 2)), (.97, .68, .62))
    layer(.72 * smooth(.0017, .0003, np.abs(z - parting)) * smooth(1.04, .85, t), (.36, .110, .110))
    layer(.26 * smooth(.0050, .0008, np.hypot(a - .0345, z + .0776)), (.55, .27, .22))
    return np.clip(c, 0, 1)


def paint_iris(n=256):
    """Grey-green iris, amber round the pupil; neutral enough for the runtime Summon tint."""
    v, u = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    r, angle = np.hypot(u, v), np.arctan2(v, u)
    fibres = .5 + .26 * np.sin(angle * 38 + 5 * np.sin(angle * 5) + r * 9) + .24 * np.sin(angle * 71 - r * 14)
    base = np.array((.185, .345, .255)) * (.70 + .60 * fibres[..., None])
    ring = smooth(.70, .42, r)[..., None]
    base = base * (1 - .55 * ring) + np.array((.50, .39, .17)) * .55 * ring * (.7 + .5 * fibres[..., None])
    # Light enters from above and gathers low in the iris, under the lid's own shadow.
    c = base * (1 + .55 * smooth(.3, -.8, v) * smooth(.95, .5, r))[..., None]
    c *= (1 - .45 * smooth(.15, .95, v))[..., None]
    c *= (1 - .80 * smooth(.78, 1.0, r))[..., None]
    c *= (1 - smooth(.40, .33, r) * .97)[..., None]
    for px, py, pr, power in ((-.26, .30, .15, .95), (.30, -.42, .10, .22)):
        m = smooth(1.2, .7, np.hypot(u - px, v - py) / pr)[..., None] * power
        c = c * (1 - m) + m * np.array((1, .98, .95))
    return np.clip(c, 0, 1)


def lashes(side):
    """Fine separate lashes, longest past the middle of the lid."""
    points, faces = [], []
    count = 30
    R = EYE_R + .0032
    for i in range(count):
        u = -.70 + 1.68 * i / (count - 1)
        x = u * LID
        z = float(lid_curves(np.array(x))[0])
        y = -np.sqrt(max(R * R - x * x - z * z, 1e-5))
        length = (.0042 + .0050 * smooth(-.8, .7, u)) * (.86 + .14 * np.sin(i * 2.4))
        root = np.array((side * (EYE[0] + x), EYE[1] + y, EYE[2] + z))
        fan = side * u * length
        mid = root + (fan * .28, -length * .62, length * .10)
        tip = mid + (fan * .40, -length * .22, length * .46)
        n = len(points)
        for q, w in ((root, .00055), (mid, .00042)):
            points += [tuple(q - (side * w, 0, 0)), tuple(q + (side * w, 0, 0))]
        points.append(tuple(tip))
        faces += [(n, n + 1, n + 3, n + 2), (n + 2, n + 3, n + 4)]
    return np.array(points), faces


H.lashes = lashes


def gauntlet(curl=(.18, .26, .34, .46)):
    """Left hand in overlapping plates; same hand space and knuckles as head.hand()."""
    f = Field((-.085, -.105, -.225), (.065, .085, .075), .0025)
    f.add(f.path([(0, .002, .070), (0, .002, .020), (0, .000, -.012)], [.0330, .0265, .0250], .01))
    f.add(f.ellipsoid((.001, 0, -.050), (.0205, .0405, .0500)), .012)
    for (base, splay, lengths, radius), bend in zip(H.FINGERS, curl):
        p = np.array((0, base * 1.06, -.082 + abs(base) * .16))
        angle = 0.0
        f.add(f.ellipsoid(tuple(p + (.006, 0, .002)), (.0135, .0108, .0125)), .002)
        for i, length in enumerate(lengths):
            angle += bend * (.55 if i == 0 else 1)
            q = p + length * np.array((-np.sin(angle), np.sin(splay) * np.cos(angle), -np.cos(angle) * np.cos(splay)))
            k = radius * (1.28, 1.16, 1.04)[i]
            f.add(f.cone(p, q, k * .92, k * (1.10 if i < 2 else .62)), .0008)
            p = q
    f.add(f.path([(-.004, -.018, -.026), (-.014, -.046, -.052)], [.0170, .0150], .004), .010)
    f.add(f.cone((-.014, -.046, -.052), (-.020, -.055, -.082), .0118, .0132), .001)
    f.add(f.cone((-.020, -.055, -.082), (-.022, -.054, -.106), .0108, .0070), .001)
    return f.mesh()
