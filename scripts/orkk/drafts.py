"""Four alternative readings of Da Orkk the wizard. Each returns its paint style and its props.

A prop is (name, bone, Mesh, weights): weights None hangs it rigidly from the bone, otherwise it bends with the skin.
"""
import numpy as np

from props import BONE, GOLD, LEATHER, TAU, WOOD, Mesh, curve, lerp, spectacles, spellbook, vec, wand
from sdf import Field
from surface import ramp, unit

INK, SILVER, SKY = vec(.07, .065, .08), vec(.74, .75, .78), vec(.42, .86, 1.0)
CORE = vec(0, .663, 0)
MIDDLE = -.0075  # His face sits slightly to his right.


def shaft(m, tone, grip, low=-.86, high=.40, r=.050):
    """A turned wand: plain, tapering, with the same grip as the scepter."""
    y = np.linspace(low, high, 30)
    m.tube("matte", np.stack([0 * y, y, 0 * y], -1), r + .022 * ramp(y, -.1, high), tone, 14)
    y = np.linspace(-.655, -.175, 130)
    a = y * TAU / .050
    m.tube("matte", np.stack([np.cos(a) * .058, y, np.sin(a) * .058], -1), .0190, grip, 6)
    for h in (-.165, -.665):
        m.ring("gold", vec(0, h, 0), (0, 1, 0), .076, .015, GOLD, 24, 8, 1.4)


def core(m):
    m.ball("gem", CORE, .190, (1, 1, 1), 30, 18)


def crystal(m, material, base, tip, r, colour, sides=6):
    """A six-sided shard with a cut point."""
    base, tip = np.asarray(base, float), np.asarray(tip, float)
    d = unit(tip - base)
    u = unit(np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)))
    v = np.cross(d, u)
    L = np.linalg.norm(tip - base)
    ring = lambda t, k: [base + d * L * t + r * k * (np.cos(a) * u + np.sin(a) * v) for a in np.arange(sides) / sides * TAU]
    low, mid = ring(0, .70), ring(.68, 1.0)
    for j in range(sides):
        i = (j + 1) % sides
        shade = (.72, 1.12, .88, 1.25, .80, 1.0)[j % 6]
        m.add(material, [low[j], low[i], mid[i], mid[j]], [(0, 1, 2, 3)], np.asarray(colour) * shade)
        m.add(material, [mid[j], mid[i], tip], [(0, 1, 2)], np.asarray(colour) * min(shade * 1.15, 1.3))


def lathe(m, material, centre, rows, colour, n=40):
    """Stacked ellipses: (height, radius x, radius z, shift x, shift z)."""
    a = np.arange(n) / n * TAU
    m.grid(material, [[centre + (rx * np.sin(t) + sx, h, rz * np.cos(t) + sz) for t in a] for h, rx, rz, sx, sz in rows], colour, closed=True, flip=True)


# A. The Professor ---------------------------------------------------------------------------------------------------

def mortarboard():
    m = Mesh()
    c = vec(MIDDLE, 1.556, -.010)
    lathe(m, "matte", c, [(-.012, .088, .112, 0, 0), (.010, .089, .113, 0, 0), (.045, .084, .100, 0, -.004), (.066, .070, .080, 0, -.006)], INK * 1.5)
    lathe(m, "gold", c, [(-.014, .0885, .1125, 0, 0), (-.002, .0905, .1145, 0, 0), (.004, .0895, .1135, 0, 0)], GOLD)
    tilt, roll = -.16, .10
    fr = np.array([(1, 0, 0), (0, np.cos(tilt), np.sin(tilt)), (0, -np.sin(tilt), np.cos(tilt))]) @ np.array([(np.cos(roll), np.sin(roll), 0), (-np.sin(roll), np.cos(roll), 0), (0, 0, 1)])
    top = c + (0, .074, -.004)
    turn = np.array([(.7071, 0, .7071), (0, 1, 0), (-.7071, 0, .7071)]) @ fr  # A corner points forward.
    m.box("matte", top, (.262, .011, .262), INK * 1.7, turn, .01)
    e = .131
    corners = [top + vec(x, .0060, z) @ turn for x, z in ((-e, -e), (e, -e), (e, e), (-e, e))]
    for i in range(4):
        m.tube("gold", [corners[i], corners[(i + 1) % 4]], .0032, GOLD, 6)
    up = fr[1]
    m.ball("gold", top + up * .009, .0105, GOLD, 12, 7)
    edge = top + vec(-e, .008, e) @ turn if (vec(-e, 0, e) @ turn)[0] > 0 else top + vec(e, .008, -e) @ turn
    edge = lerp(top, max(corners, key=lambda q: q[0]), 1.0) + up * .004
    cord = curve([top + up * .012, lerp(top, edge, .5) + up * .010, edge, edge + (.008, -.030, .004), edge + (.006, -.062, .006)], 16)
    m.tube("gold", cord, .0036, GOLD, 6)
    end = cord[-1]
    m.ball("gold", end, .0100, GOLD, 10, 7)
    for a in np.arange(9) / 9 * TAU:
        d = vec(np.cos(a), 0, np.sin(a))
        m.tube("gold", [end + d * .004, end + d * .009 + (0, -.024, 0), end + d * .011 + (0, -.052, 0)], .0030, GOLD * (.85 + .2 * (np.sin(a * 3) > 0)), 5)
    # A quill waits behind his right ear.
    spine = curve([(-.092, 1.476, .062), (-.106, 1.505, .010), (-.128, 1.560, -.050), (-.168, 1.640, -.095), (-.222, 1.705, -.105)], 26)
    m.tube("matte", spine, np.linspace(.0032, .0012, 26), BONE, 6)
    t = np.linspace(0, 1, 26)
    width = .031 * np.sin(np.clip((t - .34) / .66, 0, 1) * np.pi) ** .55 * (1 - .25 * t)
    along = unit(np.gradient(spine, axis=0))
    side = unit(np.cross(along, (.55, .25, .80)))
    notch = 1 - .30 * (np.arange(26) % 6 == 0)
    for s, k in ((1, 1.0), (-1, .75)):
        rows = [[p, p + s * w * k * .55 * v + d * .004, p + s * w * k * q * v + d * .013] for p, w, v, d, q in zip(spine, width, side, along, notch)]
        for flip in (False, True):
            m.grid("matte", rows, (.96, .95, .92), flip=flip)
    return m


def professor_wand():
    """A lecturer's wand: ebony with ivory ends, its core in a gilt lantern."""
    m = Mesh()
    shaft(m, INK * 1.5, vec(.46, .10, .12))
    for lo, hi in ((-.99, -.74), (.14, .36)):
        y = np.linspace(lo, hi, 9)
        m.tube("matte", np.stack([0 * y, y, 0 * y], -1), .066 + .020 * ramp(y, -.2, .3), BONE, 16)
    for y, R in ((-.735, .070), (-.985, .058), (.135, .086), (.365, .094)):
        m.ring("gold", vec(0, y, 0), (0, 1, 0), R, .015, GOLD, 24, 8, 1.3)
    core(m)
    for k in range(6):
        a = k / 6 * TAU
        d = vec(np.cos(a), 0, np.sin(a))
        rib = curve([(0, .37, 0) + d * .085, (0, .46, 0) + d * .215, (0, .663, 0) + d * .272, (0, .85, 0) + d * .205, (0, .95, 0) + d * .050], 14)
        m.tube("gold", rib, .0175, GOLD, 8)
        m.star("gold", rib[7] + d * .012, (0, 1, 0), d, .095, .060, GOLD, 4, .40, 0)
    m.ring("gold", CORE, (0, 1, 0), .270, .016, GOLD, 40, 8, 1.6)
    m.ball("matte", vec(0, 1.005, 0), .062, BONE, 16, 10)
    m.ring("gold", vec(0, .950, 0), (0, 1, 0), .062, .018, GOLD, 20, 8)
    crystal(m, "gold", (0, 1.05, 0), (0, 1.17, 0), .026, GOLD)
    return m


def satchel():
    """The belt tome, with rolled lecture notes above it."""
    m = spellbook()
    for x, y, z, tone in ((-.02, 1.098, -.285, 1.0), (.02, 1.108, -.325, .92), (0, 1.140, -.300, 1.05)):
        ends = [vec(x - .125, y - .004, z), vec(x + .125, y + .004, z)]
        m.tube("matte", [lerp(*ends, t) for t in np.linspace(0, 1, 6)], .0195, vec(.88, .80, .62) * tone, 14)
        for e, s in ((ends[0], -1), (ends[1], 1)):
            m.ring("matte", e + (s * .001, 0, 0), (1, 0, 0), .0110, .0028, vec(.55, .42, .26), 16, 5)
        m.ring("matte", lerp(*ends, .5), (1, 0, 0), .0205, .0032, vec(.62, .10, .10), 18, 5, 2.2)
    return m


# B. The Archmage ----------------------------------------------------------------------------------------------------

def hat():
    m = Mesh()
    c = vec(MIDDLE, 1.562, -.006)
    cloth = vec(.095, .150, .400)
    n, a = 56, np.arange(56) / 56 * TAU
    # Wide brim: lifts over the ears, dips in front and behind.
    def brim(k, lift=0.0):
        rx, rz = lerp(.090, .232, k), np.where(np.cos(a) > 0, lerp(.120, .200, k), lerp(.120, .240, k))
        wave = .050 * np.sin(a) ** 2 * k + .042 * np.cos(a) * k - .008 * k ** 2 + .008 * np.sin(a * 3 + 1) * k
        return c + np.stack([rx * np.sin(a), wave + lift, rz * np.cos(a)], -1)
    m.grid("matte", [brim(k) for k in np.linspace(0, 1, 7)], cloth * 1.05, closed=True)
    m.grid("matte", [brim(k, -.006) for k in np.linspace(0, 1, 7)], vec(.36, .24, .09), closed=True, flip=True)
    m.tube("gold", brim(1.0, -.003), .0058, GOLD, 8, closed=True)
    # The cone slumps back and to the side, creased like something slept in.
    path = curve([(0, 0, 0), (0, .070, -.006), (.006, .150, -.022), (.026, .225, -.055), (.070, .275, -.098), (.118, .280, -.135)], 34)
    t = np.linspace(0, 1, 34)
    radius = np.interp(t, [0, .16, .4, .65, .85, 1], [1.0, .90, .66, .42, .20, .04]) * (1 + .035 * np.sin(t * 34) * ramp(t, .10, .3))
    along = unit(np.gradient(path, axis=0))
    rows = []
    for p, r, d in zip(path, radius, along):
        side = unit(np.cross(d, (0, 0, 1)))
        fore = np.cross(side, d)
        rows.append(c + p + r * (.092 * np.sin(a)[:, None] * side + .121 * np.cos(a)[:, None] * fore))
    rows = np.array(rows)
    outward = np.sign(((rows[3] - rows[3].mean(0)) * np.cross(rows[3][(np.arange(n) + 1) % n] - rows[3], rows[4] - rows[3])).sum(1).mean())
    m.grid("matte", rows, cloth, closed=True, flip=outward < 0)
    for k in (1, 6):
        m.tube("gold", rows[k] + unit(rows[k] - rows[k].mean(0)) * .002, .0040, GOLD, 6, closed=True)
    band = [rows[k] + unit(rows[k] - rows[k].mean(0)) * .0022 for k in range(1, 7)]
    m.grid("matte", band, vec(.30, .055, .10), closed=True, flip=outward < 0)
    front = lambda k, j: (rows[k][j] + unit(rows[k][j] - rows[k].mean(0)) * .004, unit(rows[k][j] - rows[k].mean(0)))
    q, d = front(4, 0)
    m.ring("gold", q + d * .002, d, .026, .0050, GOLD, 24, 8)
    m.ball("gem", q, .0165, (1, 1, 1), 16, 10)
    rng = np.random.default_rng(8)
    placed = []
    for _ in range(900):
        k, j = rng.integers(9, 30), rng.integers(0, n)
        q, d = front(k, j)
        R = rng.choice([.0125, .017, .024]) * lerp(1, .55, k / 30)
        if all(np.linalg.norm(q - o) > (R + s) * 1.25 for o, s in placed):
            placed.append((q, R))
            m.star("gold", q, along[k], d, R, .0028, GOLD * 1.08, 5 if R > .012 else 4, .42)
    tip = rows[-1].mean(0)
    m.tube("gold", [tip, tip + (.004, -.016, -.002), tip + (.005, -.030, -.002)], .0022, GOLD, 5)
    m.star("gold", tip + (.005, -.052, -.002), (0, 1, 0), (0, 0, 1), .026, .006, GOLD, 5, .42)
    return m


def beard():
    """Combed silver to the chest, gathered in a gold ring."""
    m = Mesh()
    rng = np.random.default_rng(3)
    for i in range(58):
        u = rng.uniform(-1, 1)
        depth = rng.uniform(0, 1)
        root = vec(MIDDLE + u * .064, 1.392 + .038 * abs(u) ** 1.6 - .008 * depth, .108 - .040 * u * u + .020 * depth)
        low = rng.uniform(.0, .045)
        tie = vec(MIDDLE + u * .018, 1.175, .247 + .012 * depth)
        end = vec(MIDDLE + u * .040, 1.085 + low, .268 + .008 * depth)
        belly = lerp(root, tie, .48) + (u * .022, 0, .036)
        p = curve([root, belly, tie, end], 15)
        p[:, 0] += .0060 * np.sin(np.linspace(0, 10, 15) + i * 1.7)
        t = np.linspace(0, 1, 15)
        m.tube("matte", p, .0092 * (.55 + .45 * np.sin(np.clip(t * 1.5, 0, 1) * np.pi / 2)) * (1 - .82 * ramp(t, .74, 1)), SILVER * lerp(.42, 1.04, depth) * rng.uniform(.82, 1.08), 6)
    m.ring("gold", vec(MIDDLE, 1.180, .252), (0, 1, .12), .0265, .0075, GOLD, 24, 8, 1.7)
    # Moustache over the tusks.
    for s in (-1, 1):
        for k in range(6):
            p = curve([(MIDDLE + s * .005, 1.444 - k * .0012, .143), (MIDDLE + s * .030, 1.446 - k * .003, .130), (MIDDLE + s * (.066 + k * .002), 1.426 - k * .005, .105), (MIDDLE + s * (.092 + k * .002), 1.366 - k * .006, .104)], 12)
            m.tube("matte", p, np.linspace(.0062, .0014, 12), SILVER * (.62 + .09 * k), 6)
    # Brows that have read by candlelight for a century.
    for s in (-1, 1):
        for k in range(5):
            p = curve([(MIDDLE + s * .014, 1.4985 + k * .0022, .128), (MIDDLE + s * .042, 1.514 + k * .0026, .121), (MIDDLE + s * .074, 1.512 + k * .004, .096), (MIDDLE + s * .096, 1.520 + k * .006, .078)], 10)
            m.tube("matte", p, np.linspace(.0050, .0012, 10), SILVER * (.62 + .09 * k), 5)
    return m


def moon_wand():
    """A crescent cradles the core under a rising star."""
    m = Mesh()
    f_low, f_high = -.90, .34
    y = np.linspace(f_low, f_high, 60)
    for k in range(2):
        a = np.pi * k + (y + .9) * 7.0
        m.tube("matte", np.stack([np.cos(a) * .034, y, np.sin(a) * .034], -1), .044 + .012 * ramp(y, 0, .34), WOOD * (.95 + .35 * k), 10)
    s = np.linspace(-.655, -.175, 130)
    a = s * TAU / .050
    m.tube("matte", np.stack([np.cos(a) * .062, s, np.sin(a) * .062], -1), .0200, LEATHER, 6)
    for h, R in ((-.165, .080), (-.665, .080), (.24, .092), (.335, .100)):
        m.ring("gold", vec(0, h, 0), (0, 1, 0), R, .018, GOLD, 24, 8, 1.4)
    core(m)
    t = np.linspace(-2.30, 2.30, 41)
    for normal, k in (((0, 0, 1), 1.0), ((1, 0, 0), .86)):
        side = unit(np.cross((0, 1, 0), normal))
        R = .285 * k
        p = CORE + np.sin(t)[:, None] * R * side - np.cos(t)[:, None] * vec(0, R, 0)
        m.tube("gold", p, .010 + .062 * k * np.cos(t / 2.30 * np.pi / 2) ** .9, GOLD * (1 if k == 1 else .92), 10, squash=.55, up=normal)
    for normal in ((0, 0, 1), (1, 0, 0)):
        m.star("gold", vec(0, 1.015, 0), (0, 1, 0), normal, .190, .045, GOLD * 1.05, 5, .42, .010)
    m.ball("gem", vec(0, 1.015, 0), .052, (1, 1, 1), 14, 9)
    m.ball("gold", vec(0, -.945, 0), .070, GOLD, 16, 10)
    return m


# C. The Stargazer ---------------------------------------------------------------------------------------------------

def halo():
    """An astrolabe hangs behind his head; a crescent rests on his brow."""
    m = Mesh()
    c = vec(MIDDLE, 1.535, -.205)
    out = unit(vec(0, .10, 1))
    up = unit(np.cross(out, (1, 0, 0)))
    side = np.cross(up, out)
    at = lambda a, r, d=0.0: c + r * (np.sin(a) * side + np.cos(a) * up) + d * out
    a = np.arange(72) / 72 * TAU
    m.tube("gold", [at(q, .222) for q in a], .0060, GOLD, 8, closed=True)
    m.tube("light", [at(q, .204) for q in a], .0030, SKY, 6, closed=True)
    for k in range(48):
        q = k / 48 * TAU
        m.tube("gold", [at(q, .206), at(q, .222 if k % 4 else .234)], .0018 if k % 4 else .0032, GOLD, 5)
    # Phases of the moon round the rim, a star at the crown.
    for k in range(-3, 4):
        q = k * .50
        if k == 0:
            m.star("light", at(0, .262), up, out, .052, .010, SKY, 4, .30)
            m.star("gold", at(0, .262, -.004), up, out, .040, .006, GOLD, 8, .55)
            continue
        p = at(q, .250)
        m.ball("matte", p, (.0205, .0205, .009), INK * 2, 16, 9)
        t = np.linspace(-2.6 + .45 * abs(k), 2.6 - .45 * abs(k), 13)
        m.tube("light", [p + .0165 * (np.cos(b) * side * -np.sign(k) + np.sin(b) * up) + .006 * out for b in t], .0030 + .0040 * np.cos(t / t[-1] * np.pi / 2), SKY, 6)
    band = curve([(MIDDLE - .086, 1.535, -.030), (MIDDLE - .079, 1.540, .030), (MIDDLE - .050, 1.543, .083), (MIDDLE, 1.538, .110), (MIDDLE + .050, 1.543, .083), (MIDDLE + .079, 1.540, .030), (MIDDLE + .086, 1.535, -.030)], 34)
    m.tube("gold", band, .0052, GOLD, 8)
    t = np.linspace(-2.2, 2.2, 17)
    m.tube("gold", [vec(MIDDLE, 1.556, .110) + .0235 * vec(np.sin(b), -np.cos(b), 0) for b in t], .0018 + .0062 * np.cos(t / 2.2 * np.pi / 2), GOLD, 8, up=(0, 0, 1))
    m.star("light", vec(MIDDLE, 1.566, .112), (0, 1, 0), (0, 0, 1), .0135, .004, SKY, 4, .36)
    return m


def loupe():
    """Round spectacles with a second, smaller lens swung up from the hinge."""
    m = spectacles()
    hinge = vec(.0660, 1.4830, .1310)
    c = vec(.0800, 1.5290, .1290)
    out = unit(vec(.34, .10, 1))
    side = unit(np.cross((0, 1, 0), out))
    up = np.cross(out, side)
    a = np.arange(30) / 30 * TAU
    loop = lambda r, d=0: c + r * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up) + d * out
    m.tube("gold", loop(.0215), .0040, GOLD, 8, closed=True)
    m.grid("tint", [loop(.0215 * k, .003 * (1 - k * k)) for k in (.02, .5, .985)], (1, 1, 1), closed=True, flip=True)
    m.tube("gold", curve([hinge, hinge + (.010, .012, .004), c - up * .0215], 8), .0032, GOLD, 6)
    m.ball("gold", hinge, .0072, GOLD, 12, 8)
    return m


def armillary():
    """The core is a red star; brass rings chart what circles it."""
    m = Mesh()
    shaft(m, vec(.10, .13, .30), vec(.52, .42, .22))
    for y, R in ((-.13, .068), (.02, .072), (.17, .080), (.30, .092), (.385, .098)):
        m.ring("gold", vec(0, y, 0), (0, 1, 0), R, .014, GOLD, 24, 8, 1.3)
    y = np.linspace(-.11, .28, 40)
    a = y * 15
    m.tube("light", np.stack([np.cos(a) * .066, y, np.sin(a) * .066], -1), .0065, SKY, 5)
    core(m)
    for axis, R, r, tall in (((1, 0, 0), .335, .017, 1.7), ((.15, .30, 1), .310, .015, 1.7), ((0, 1, .42), .372, .020, 2.4)):
        m.ring("gold", CORE, axis, R, r, GOLD, 48, 8, tall)
    n = unit(vec(0, 1, .42))
    u = unit(np.cross(n, (1, 0, 0)))
    v = np.cross(n, u)
    for k in range(8):  # Studs on the ecliptic make it a mace.
        d = np.cos(k / 8 * TAU) * u + np.sin(k / 8 * TAU) * v
        crystal(m, "gold", CORE + d * .365, CORE + d * (.475 if k % 2 else .440), .030, GOLD, 4)
    for d, R in ((vec(.62, .55, .56), .042), (vec(-.70, .10, -.70), .034), (vec(.30, -.72, -.62), .028)):
        m.ball("light", CORE + unit(d) * .318, R, SKY, 14, 9)
    m.tube("gold", [(0, .34, 0), (0, .48, 0)], .030, GOLD, 10)
    m.tube("gold", [(0, .84, 0), (0, 1.06, 0)], .022, GOLD, 10)
    for normal in ((0, 0, 1), (1, 0, 0)):
        m.star("gold", vec(0, 1.105, 0), (0, 1, 0), normal, .125, .028, GOLD * 1.05, 4, .32, .006)
    m.ball("gold", vec(0, -.915, 0), .078, GOLD, 18, 11)
    m.star("light", vec(0, -.915, 0), (0, 0, 1), (0, -1, 0), .060, .088, SKY, 6, .5)
    return m


def telescope():
    """A brass glass slung across his back, with star charts beside the book."""
    m = Mesh()
    a, b = vec(-.215, 1.010, -.285), vec(.250, 1.335, -.335)
    at = lambda t: lerp(a, b, t)
    for lo, hi, r, material, tone in ((0, .42, .0245, "gold", GOLD), (.40, .74, .0300, "matte", vec(.26, .10, .08)), (.72, 1, .0365, "gold", GOLD)):
        m.tube(material, [at(t) for t in np.linspace(lo, hi, 5)], r, tone, 18)
    for t, R in ((0, .0275), (.41, .0325), (.73, .0385), (.985, .0400)):
        m.ring("gold", at(t), b - a, R, .0055, GOLD * 1.05, 24, 8, 1.4)
    m.ball("light", at(1.0), (.024, .024, .024), SKY, 16, 9)
    return m


# D. The Runebinder --------------------------------------------------------------------------------------------------

AMETHYST = vec(.52, .30, 1.0)


def shards(anchor, normal, count, seed, size=1.0):
    m = Mesh()
    rng = np.random.default_rng(seed)
    normal = unit(np.asarray(normal, float))
    for k in range(count):
        d = unit(normal + rng.normal(0, .34, 3) * (k > 0))
        base = anchor + rng.normal(0, .016, 3) * (k > 0) * (1, .4, 1) * size - normal * .012
        L = size * (.115 if k == 0 else rng.uniform(.045, .085))
        crystal(m, "crystal", base, base + d * L, .0165 * size * (1 if k == 0 else rng.uniform(.55, .80)), (1, 1, 1))
    return m


def grimoire():
    """An open book that follows at his shoulder and turns its own pages."""
    m = Mesh()
    c = vec(.440, 1.700, -.300)  # Clear of wand, shield and limbs in every living pose.
    look = unit(vec(-.20, .62, .76))
    side = unit(np.cross((0, 1, 0), look))
    up = np.cross(look, side)
    at = lambda x, y, z: c + x * side + y * up + z * look
    H = .170
    for s in (-1, 1):
        page = lambda x, k: at(s * x, 0, .030 * np.sin(np.clip(x / .135, 0, 1) * np.pi) * k + .022 * (x / .135))
        x = np.linspace(.002, .135, 9)
        for k, tone, grow in ((1.0, vec(.93, .87, .70), 0), (.35, vec(.80, .72, .55), 0)):
            rows = [[page(q, k) + h * up for h in (-H / 2, H / 2)] for q in x]
            for flip in (False, True):
                m.grid("matte", rows, tone, flip=flip)
        edge = [[page(q, k) + h * H / 2 * up for k in (.35, 1.0)] for q in x for h in (1,)]
        for h in (-1, 1):
            rows = [[page(q, k) + h * H / 2 * up for k in (.35, 1.0)] for q in x]
            for flip in (False, True):
                m.grid("matte", rows, vec(.84, .77, .60), flip=flip)
        cover = [[at(s * q, h * (H / 2 + .008), -.008 + .020 * q / .146) for h in (-1, 1)] for q in np.linspace(0, .146, 5)]
        for flip in (False, True):
            m.grid("matte", cover, vec(.24, .11, .34), flip=flip)
        rim = [cover[0][0], cover[-1][0], cover[-1][1], cover[0][1]]
        m.tube("gold", rim, .0036, GOLD, 6)
        for line in range(5):  # Glowing script.
            h = .056 - line * .026
            for lo, hi in ((.028, .060), (.068, .092 + .012 * (line % 2))):
                rows = [[page(q, 1.0) + (h + g) * up + .0022 * look for g in (-.0036, .0036)] for q in np.linspace(lo, hi, 5)]
                for flip in (False, True):
                    m.grid("light", rows, SKY, flip=flip)
    # Runes lifting off the page.
    for x, y, z, R in ((-.045, .030, .090, .020), (.050, -.010, .115, .024), (.000, .055, .155, .017)):
        m.star("light", at(x, y, z), up, look, R, .004, SKY, 4, .34)
    m.ring("light", at(0, 0, .115), look, .062, .0024, SKY, 40, 5)
    return m


def crystal_wand(simplify):
    """A root that has grown through a geode."""
    m = Mesh()
    f = Field((-.40, -.98, -.40), (.40, .80, .40), .0095)
    for k in range(3):
        y = np.linspace(-.90, .38, 34)
        a = TAU * k / 3 + (y + .86) * 5.2
        r = .028 + .020 * ramp(y, -.1, .40)
        f.add(f.path(np.stack([np.cos(a) * r, y, np.sin(a) * r], -1), .042 + .014 * ramp(y, -.2, .38), .008), .010)
        b = a[-1]
        claw = curve([(np.cos(b) * .05, .34, np.sin(b) * .05), (np.cos(b + .3) * .18, .44, np.sin(b + .3) * .18), (np.cos(b + .7) * .232, .60, np.sin(b + .7) * .232), (np.cos(b + 1.1) * .215, .78, np.sin(b + 1.1) * .215)], 12)
        f.add(f.path(claw, np.linspace(.046, .010, 12), .008), .030)
    p, q = simplify(*f.mesh(), 5200)
    grain = .5 + .5 * np.sin(np.arctan2(p[:, 2], p[:, 0]) * 9 + p[:, 1] * 40)
    m.add("matte", p, q, vec(.20, .15, .19) * (.62 + .62 * grain)[:, None])
    core(m)
    rng = np.random.default_rng(6)
    spikes = [(0, 1, 0, .52)] + [(np.cos(k / 5 * TAU + .3), .42, np.sin(k / 5 * TAU + .3), .44) for k in range(5)] + [(np.cos(k / 5 * TAU + .93), -.30, np.sin(k / 5 * TAU + .93), .38) for k in range(5)]
    for x, y, z, L in spikes:
        d = unit(vec(x, y, z))
        crystal(m, "crystal", CORE + d * .150, CORE + d * L, .056 if L > .4 else .046, (1, 1, 1))
    for d in unit(rng.normal(0, 1, (12, 3))):
        crystal(m, "crystal", CORE + d * .16, CORE + d * rng.uniform(.25, .31), .026, (1, 1, 1))
    y = np.linspace(-.655, -.175, 130)
    a = y * TAU / .050
    m.tube("matte", np.stack([np.cos(a) * .068, y, np.sin(a) * .068], -1), .0190, vec(.24, .13, .36), 6)
    for h in (-.165, -.665, .270):
        m.ring("gold", vec(0, h, 0), (0, 1, 0), .086 if h < .2 else .108, .017, GOLD, 24, 8, 1.4)
    y = np.linspace(-.14, .25, 40)
    a = y * 12 + 1
    m.tube("light", np.stack([np.cos(a) * .084, y, np.sin(a) * .084], -1), .0075, SKY, 5)
    crystal(m, "crystal", (0, -.86, 0), (0, -1.05, 0), .050, (1, 1, 1))
    for k in range(4):
        a = k / 4 * TAU
        crystal(m, "crystal", (np.cos(a) * .03, -.87, np.sin(a) * .03), (np.cos(a) * .10, -.98, np.sin(a) * .10), .024, (1, 1, 1))
    return m


# --------------------------------------------------------------------------------------------------------------------

def tailor(name, body, simplify):
    """Returns (style, props, faces to cut away under headgear)."""
    def nearest(q):
        return body.w[np.argmin(((body.p - q) ** 2).sum(1))]

    if name == "professor":
        return (dict(cloth=(.46, .085, .105), hide=(.155, .120, .135), stars=0, runes=(1.0, .82, .42)),
                [("mortarboard", "Head", mortarboard(), None), ("spectacles", "Head", spectacles(frame="matte", tone=vec(.16, .075, .035), thick=1.55, R=.0325), None),
                 ("spellbook", "Hips", satchel(), None), ("wand", None, professor_wand(), None)], "cap")
    if name == "archmage":
        def weights(p):
            k = ramp(p[:, 1], 1.18, 1.36)[:, None]
            row = lambda bone: np.eye(24)[body.names.index(bone)]
            return row("Head") * k + row("Spine") * (1 - k)
        return (dict(cloth=(.115, .185, .47), hide=(.105, .135, .33), hair=(.60, .61, .65), starry=True, stars=150, runes=(1.0, .86, .45)),
                [("hat", "Head", hat(), None), ("spectacles", "Head", spectacles(half=True), None), ("beard", None, beard(), weights),
                 ("spellbook", "Hips", spellbook(), None), ("wand", None, moon_wand(), None)], "hat")
    if name == "stargazer":
        return (dict(cloth=(.060, .075, .24), hide=(.050, .060, .19), nebula=True, starry=True, stars=190),
                [("halo", "Head", halo(), None), ("spectacles", "Head", loupe(), None), ("telescope", "Spine", telescope(), None),
                 ("wand", None, armillary(), None)], None)
    if name == "runebinder":
        spots = [((s * .30, 1.27, .06), .060) for s in (-1, 1)] + [((s * .215, 1.40, -.14), .045) for s in (-1, 1)] + [((s * .44, .98, .06), .034) for s in (-1, 1)] + [((0, 1.24, .20), .040), ((0, 1.10, -.18), .055)] + [((s * .12, .58, .12), .040) for s in (-1, 1)]
        items = [("grimoire", "Spine", grimoire(), None), ("spectacles", "Head", spectacles(lens="tint"), None), ("spellbook", "Hips", spellbook(), None), ("wand", None, crystal_wand(simplify), None)]
        for s, side in ((1, "left"), (-1, "right")):
            for i, (q, n, count, size) in enumerate((((s * .245, 1.345, -.02), (s * .45, 1, -.10), 6, 1.15), ((s * .300, 1.300, -.060), (s * .85, .85, -.35), 4, .85))):
                top = body.p[np.argmin(((body.p - q) ** 2).sum(1))]
                items.append((f"shards-{side}-{i}", None, shards(top, n, count, 5 + i + (s > 0) * 7, size), lambda p, w=nearest(top): np.repeat(w[None], len(p), 0)))
        return dict(cloth=(.20, .13, .44), tattoos=spots, stars=26), items, None
    return (dict(), [("spectacles", "Head", spectacles(), None), ("spellbook", "Hips", spellbook(), None), ("wand", None, wand(simplify), None)], None)
