"""A man's head: sculpted smooth and full, then painted. look.py of each figure says who he is.

The method is that of scripts/logan/visage.py. Head space: origin between the ears, x to his left, -y towards the viewer, z up.
"""
import bpy
import numpy as np

import figure as F
import look as K
import rig as R
from body import trunk
from rig import HEAD, HS
from kit import ramp as _ramp, unit, vec
from sdf import Field
from store import kept
from surface import blur

EYE, EYE_R, LID = vec(.0418, -.0825, .0030), .0268, .0222
VOXEL = .0017
MOUTH = -.0885
EAR = vec(.0870, .0150, -.0300)
SKIN = np.array(K.SKIN)
# The painting is wrapped round the head: across is the direction from its axis, with more room for the face.
AXIS, LOW, HIGH, SIZE = .015, -.430, .084, (2048, 2048)

ramp = lambda v, a, b: _ramp(v, a, b)
bearing = lambda p: np.arctan2(p[..., 0], AXIS - p[..., 1])  # 0 is straight ahead, positive to his left.
across = lambda a: .5 + .5 * (.62 * a / np.pi + .38 * np.sin(a / 2))


def lids(x):
    """Lash lines for x outward from the eye centre: narrowed, rising a little to the temple."""
    t = np.clip(x / LID, -1, 1)
    upper = np.maximum(1 - np.abs(t - .10 * (1 - t * t)) ** 2.2, 0) ** .85
    lower = np.maximum(1 - np.abs(t - .16 * (1 - t * t)) ** 2.2, 0) ** .90
    return .0018 * t + K.OPEN * upper, .0018 * t - K.OPEN * .92 * lower


def brow_line(q):
    """Height of the brow from the bridge (0) to the temple (1): it climbs steeply, then drops at the tail."""
    return .0098 + .0150 * np.sin(np.clip(q / .80, 0, 1.25) * np.pi / 2) ** 1.15 - .0030 * np.clip(q - .8, 0, 1)


def ear(f, s):
    """A rim, the fold inside it, the bowl, the lobe and the little flap in front."""
    at = lambda y, z, out=0.0: (s * (EAR[0] + .0045 + .42 * (y + .010) + out), EAR[1] + y, EAR[2] + z)
    f.add(f.ellipsoid(at(.0030, -.0005, -.0035), (.0050, .0145, .0245)), .008)
    f.add(f.path([at(-.0100, .0020, -.002), at(-.0095, .0150), at(-.0030, .0250), at(.0070, .0268), at(.0150, .0195), at(.0168, .0070), at(.0130, -.0070), at(.0060, -.0170)],
                 [.0024, .0030, .0032, .0032, .0032, .0031, .0029, .0028], .002), .0028)
    f.add(f.ellipsoid(at(-.0020, -.0225, .0005), (.0042, .0062, .0070)), .005)
    f.cut(f.ellipsoid(at(-.0010, -.0030, .0030), (.0066, .0074, .0105)), .0040)
    f.cut(f.path([at(-.0030, .0195, .003), at(.0085, .0190, .004), at(.0115, .0060, .004)], [.0016] * 3, .002), .0035)
    f.add(f.path([at(.0045, .0130, .001), at(.0075, .0010, .001), at(.0020, -.0125, .001)], [.0021] * 3, .002), .0035)
    f.add(f.ellipsoid(at(-.0098, -.0040, .0010), (.0036, .0030, .0050)), .0035)


def sculpt():
    """The head, and the same without the slits of the eyes, which the painting is wrapped on."""
    f = Field((-.205, -.172, -.440), (.205, .185, .085), VOXEL)
    both = (-1, 1)
    f.add(f.ellipsoid((0, .022, .052), (.104, .139, .122)))
    f.add(f.ellipsoid((0, .030, -.020), (.084, .120, .080)), .03)
    f.add(f.ellipsoid((0, -.026, -.006), (.080, .096, .116)), .05)
    # A wide jaw that runs to the chin in one full curve: no corner below the ear and no straight edge.
    f.add(f.ellipsoid((0, -.050, -.096), (.0490, .0590, .0480)), .035)
    f.add(f.ellipsoid((0, -.0905, -.1170), (.0290, .0230, .0230)), .028)
    f.add(f.ellipsoid((0, -.1005, -.1385), (.0165, .0165, .0155)), .024)
    for s in both:
        f.add(f.ellipsoid((s * .0175, -.0965, -.1410), (.0125, .0130, .0110)), .016)
        f.add(f.path([(s * .0670, .012, -.0300), (s * .0645, .000, -.0720), (s * .0530, -.0370, -.1070), (s * .0385, -.0680, -.1275), (s * .0240, -.0860, -.1375)], [.0150, .0165, .0175, .0165, .0145], .030), .040)
        # No cheekbone to speak of: a full and even cheek from the eye to the jaw.
        f.add(f.path([(s * .0410, -.0860, -.0320), (s * .0590, -.0640, -.0300), (s * .0720, -.0220, -.0260)], [.0110, .0125, .0110], .014), .044)
        f.add(f.ellipsoid((s * .0350, -.0790, -.0680), (.0210, .0190, .0330)), .040)
        f.add(f.ellipsoid((s * .0540, -.0470, -.0700), (.0220, .0300, .0380)), .044)
        f.cut(f.ellipsoid((s * EYE[0], -.1365, .0035), (.0325, .0238, .0185)), .028)
        # The brow bone follows the frown: low at the nose, straight, and high only at the temple.
        f.add(f.path([(s * .012, -.1175, .0140), (s * .036, -.1120, .0205), (s * .067, -.0935, .0265)], [.0086, .0078, .0050], .004), .026)
    f.add(f.ellipsoid((0, -.1150, .0200), (.0140, .0095, .0120)), .025)
    slits = []
    for s in both:
        c = (s * EYE[0], EYE[1], EYE[2])
        f.add(f.ellipsoid(c, (EYE_R + .0036,) * 3), .012)
        upper, lower = lids((f.x - c[0]) * s)
        z = f.z - c[2]
        opening = np.maximum(np.maximum(z - upper, lower - z), np.abs(f.x - c[0]) - LID)
        slits.append(np.maximum(opening, f.y - (c[1] - .004)))
        ball = lambda u, up, r=.0036: (s * (EYE[0] + u * LID), EYE[1] - np.sqrt(max((EYE_R + r) ** 2 - (u * LID) ** 2 - up ** 2, 1e-6)), EYE[2] + up)
        arch = lambda u, k: max(0, 1 - abs(u) ** 2.4) ** k
        f.cut(f.path([ball(u, .0034 + .0058 * arch(u, .8) + .0022 * u) for u in np.linspace(-.90, 1.10, 11)], [.0008] * 11), .0048)
        f.add(f.cone((s * .026, -.1105, .0125), (s * .068, -.0965, .0155), .0040, .0046), .013)  # The frown weighs on the lid.
        f.add(f.path([ball(u, -.0100 - .0034 * arch(u, .8), .0026) for u in np.linspace(-.75, .95, 8)], [.0010] * 8, .002), .014)
    # A straight nose with a high, narrow bridge.
    f.add(f.path([(0, -.1135, .0250), (0, -.1245, .0050), (0, -.1340, -.0170), (0, -.1390, -.0385)], [.0080, .0076, .0080, .0092], .01), .022)
    f.add(f.ellipsoid((0, -.1405, -.0440), (.0108, .0098, .0086)), .014)
    f.add(f.cone((0, -.1380, -.0505), (0, -.1170, -.0575), .0048, .0056), .010)
    for s in both:
        f.add(f.ellipsoid((s * .0155, -.1215, -.0458), (.0082, .0128, .0084)), .016)
        f.cut(f.ellipsoid((s * .0090, -.1285, -.0552), (.0040, .0056, .0024), roll=-s * .25), .0040)
        f.cut(f.path([(s * .0262, -.1115, -.0400), (s * .0268, -.1075, -.0500)], [.0005, .0005]), .0060)
        f.cut(f.path([(s * .0048, -.1270, .0260), (s * .0070, -.1275, .0130), (s * .0120, -.1235, .0070)], [.0008] * 3), .0055)  # Frown lines.
        f.cut(f.ellipsoid((s * .0200, -.1225, .0005), (.0080, .0170, .0070)), .018)
    # Full lips with the corners turned down.
    f.add(f.ellipsoid((0, -.0955, MOUTH + .003), (.0370, .0220, .0270)), .030)
    f.add(f.ellipsoid((0, -.1210, MOUTH + .0068), (.0060, .0052, .0042)), .008)
    for s in both:
        f.add(f.cone((s * .0065, -.1205, MOUTH + .0070), (s * .0300, -.1050, MOUTH + .0012), .0050, .0020), .008)
        f.add(f.cone((s * .0050, -.1185, MOUTH - .0082), (s * .0265, -.1055, MOUTH - .0022), .0064, .0026), .009)
        f.cut(f.path([(0, -.1268, MOUTH), (s * .012, -.1235, MOUTH + .0002), (s * .0325, -.1045, MOUTH - .0024)], [.0007] * 3), .0038)
        f.add(f.cone((s * .0044, -.1175, -.0605), (s * .0054, -.1200, MOUTH + .0125), .0010, .0011), .007)
    f.cut(f.ellipsoid((0, -.1165, -.1110), (.018, .0055, .0055)), .018)
    K.carve(f, MOUTH)
    for s in both:
        ear(f, s)
    # A strong neck.
    f.add(f.path([(0, .034, -.050), (0, .030, -.170), (0, .034, -.300)], [.0590, .0515, .0560], .02), .024)
    f.add(f.ellipsoid((0, -.0185, -.2020), (.0080, .0060, .0140)), .028)
    for s in both:
        f.add(f.cone((s * .0600, .026, -.080), (s * .014, -.018, -.285), .0105, .0080), .030)
    # Neck, collarbones and chest are one piece with the face.
    f.add(trunk(Field((-.205, -.172, -.440), (.205, .185, .085), VOXEL), lambda p: tuple((np.asarray(p, float) - HEAD) / HS), 1 / HS, neck=False).d, .034)
    soften(f)
    K.finish(f, MOUTH)
    solid = f.d.copy()
    for slit in slits:
        f.cut(slit, .0018)
    return f, solid


def soften(f, reach=.0085):
    """Rub the clay smooth on the cheeks, temples, jaw and throat; eyes, nose, lips and ears keep their edges."""
    soft, n = f.d, max(1, round(reach / f.voxel))
    for _ in range(3):
        for axis in range(3):
            size = soft.shape[axis]
            s = np.cumsum(np.concatenate([np.repeat(np.take(soft, [0], axis), n + 1, axis), soft, np.repeat(np.take(soft, [-1], axis), n, axis)], axis), axis)
            soft = (np.take(s, np.arange(size) + 2 * n + 1, axis) - np.take(s, np.arange(size), axis)) / (2 * n + 1)
    a = np.abs(f.x)
    near = lambda c, r: np.sqrt(((a - c[0]) / r[0]) ** 2 + ((f.y - c[1]) / r[1]) ** 2 + ((f.z - c[2]) / r[2]) ** 2)
    crisp = np.zeros_like(a)
    for c, r in (((EYE[0], -.110, .006), (.034, .050, .021)), ((0, -.130, -.018), (.028, .050, .050)), ((0, -.120, MOUTH), (.042, .050, .021)), (EAR, (.024, .030, .036))):
        crisp = np.maximum(crisp, ramp(near(c, r), 1.45, .85))
    crisp = np.maximum(crisp, .55 * ramp(near((0, -.115, -.125), (.030, .050, .024)), 1.5, .8))  # The chin keeps some of its shape.
    k = (1 - crisp) * ramp(f.z, -.290, -.200)
    f.d = f.d * (1 - k) + soft * k


def sample(f, p, d=None):
    """The field's value at any points, by trilinear interpolation; 1 outside the block."""
    d = f.d if d is None else d
    q = (p - f.low) / f.voxel
    inside = ((q >= 0) & (q <= np.array(d.shape) - 1.001)).all(-1)
    q = np.where(inside[..., None], q, 0)
    i, t = q.astype(int), q - q.astype(int)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                out = out + d[i[..., 0] + a, i[..., 1] + b, i[..., 2] + c] * np.abs(1 - a - t[..., 0]) * np.abs(1 - b - t[..., 1]) * np.abs(1 - c - t[..., 2])
    return np.where(inside, out, 1.0)


def slope(f, p, e=.0012):
    return unit(np.stack([sample(f, p + e * d) - sample(f, p - e * d) for d in np.eye(3)], -1))


def skin_mesh(f, triangles=27000):
    """The head up to the inside of his hat, with triangles spent where the shape bends."""
    p, quads = f.mesh()
    keep = (p[:, 1] < .180) & (p[:, 2] < .078) & (p[:, 2] > -.425) & (np.abs(p[:, 0]) < .198)
    for s in (-1, 1):  # Inside the eye sockets nothing is ever seen.
        keep &= np.linalg.norm(p - EYE * (s, 1, 1), axis=1) > EYE_R - .0045
    quads = quads[keep[quads].all(1)]
    used, flat = np.unique(quads, return_inverse=True)
    mesh = bpy.data.meshes.new("face")
    mesh.from_pydata(p[used].tolist(), [], flat.reshape(-1, 4).tolist())
    thing = bpy.data.objects.new("face", mesh)
    bpy.context.scene.collection.objects.link(thing)
    m = thing.modifiers.new("fewer", "DECIMATE")
    m.ratio, m.use_collapse_triangulate = min(1, triangles / (2 * len(quads))), True
    made = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    made.calc_loop_triangles()
    p = np.array([v.co for v in made.vertices], float)
    tri = np.array([t.vertices for t in made.loop_triangles], int)
    bpy.data.objects.remove(thing)
    n = slope(f, p)
    out = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    if (out * n[tri[:, 0]]).sum() < 0:
        tri = tri[:, ::-1]
    # At the nape the painting's two edges meet: triangles across the join get their own corners.
    a = bearing(p)
    torn = np.ptp(a[tri], axis=1) > np.pi
    move = tri[torn][a[tri[torn]] < 0]
    fresh, where = np.unique(move, return_inverse=True)
    side = np.zeros(len(p) + len(fresh), bool)
    rows = tri[torn]
    rows[a[rows] < 0] = len(p) + where
    tri[torn] = rows
    side[len(p):] = True
    return np.concatenate([p, p[fresh]]), np.concatenate([n, n[fresh]]), tri, side


def shade(f, p, n):
    """Soft shadow gathered in folds and sockets."""
    dark = np.zeros(len(p))
    for reach, weight in ((.004, .9), (.010, .7), (.022, .45)):
        dark += weight * np.clip(1 - sample(f, p + n * reach) / reach, 0, 1)
    return np.clip(1 - .50 * dark, .30, 1)


def chart(f, solid, step=4):
    """For every texel the spot on the head it covers: bearing, distance from the axis, height."""
    w, h = SIZE
    dense = np.linspace(-np.pi, np.pi, 4001)
    a = np.interp((np.arange(w) + .5) / w, across(dense), dense)
    z = HIGH - (np.arange(h) + .5) / h * (HIGH - LOW)
    ca, cz = np.meshgrid(a[step // 2::step], z[step // 2::step])
    r, before, found = np.full(ca.shape, .05), np.full(ca.shape, 1.0), np.zeros(ca.shape, bool)
    for q in np.arange(.185, .030, -.0020):
        d = sample(f, np.stack([q * np.sin(ca), AXIS - q * np.cos(ca), cz], -1), solid)
        new = ~found & (d < 0)
        r[new] = q + .0020 * (d[new] / np.minimum(d[new] - before[new], -1e-6))
        found |= new
        before = d
    for axis, n in ((0, h), (1, w)):  # Back to full size.
        k = (np.arange(n) + .5) / step - .5
        i = np.clip(np.floor(k).astype(int), 0, r.shape[axis] - 2)
        t = np.clip(k - i, 0, 1).reshape((-1, 1) if axis == 0 else (1, -1))
        r = np.take(r, i, axis) * (1 - t) + np.take(r, i + 1, axis) * t
    return np.broadcast_to(a, (h, w)), r, np.broadcast_to(z[:, None], (h, w))


def paint(f, solid):
    """Colour and relief. Row zero is the forehead, the middle column the tip of his nose."""
    turn, far_out, z = chart(f, solid)
    h, w = z.shape
    y = AXIS - far_out * np.cos(turn)
    ahead = np.abs(turn) < np.pi / 2
    x = np.where(ahead, far_out * np.sin(turn), np.sign(turn) * (far_out + .08 * (np.abs(turn) - np.pi / 2)))
    a, r = np.abs(x), np.random.default_rng(8)
    c, relief = np.broadcast_to(SKIN, x.shape + (3,)).copy(), np.zeros_like(x)

    def layer(mask, colour):
        nonlocal c
        m = np.clip(mask, 0, 1)[..., None]
        c = c * (1 - m) + np.array(colour) * m

    blob = lambda cx, cz, rx, rz: np.exp(-(((a - cx) / rx) ** 2 + ((z - cz) / rz) ** 2))

    def noise(step):
        """Smooth random field with features `step` texels wide."""
        g = blur(blur(r.normal(0, 1, x.shape), max(1, step // 2)), max(1, step // 2))
        return g / g.std()

    def crease(points, width, depth, tint=.5, over=None, sides=(-1, 1), colour=tuple(SKIN * (.50, .40, .38))):
        """A line through points that thins out at both ends: (x, z) on the face, or (y, z) on the side."""
        nonlocal relief
        q = np.array(points, float)
        t = np.linspace(0, len(q) - 1, 60)
        line = np.stack([np.interp(t, np.arange(len(q)), q[:, i]) for i in (0, 1)], 1)
        for _ in range(90):
            line[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
        for side in sides:
            flat = x * side if over is None else np.where(x * side > .05, y, 9.0)
            box = (flat > line[:, 0].min() - .006) & (flat < line[:, 0].max() + .006) & (z > line[:, 1].min() - .006) & (z < line[:, 1].max() + .006)
            px, pz = flat[box], z[box]
            far, k = np.full(px.shape, 9.0), np.zeros(px.shape)
            for i, (lx, lz) in enumerate(line):
                e = np.hypot(px - lx, pz - lz)
                k = np.where(e < far, i / 59, k)
                far = np.minimum(far, e)
            m = np.exp(-(far / width) ** 2) * np.sin(np.pi * np.clip(k * .96 + .02, 0, 1)) ** .6
            relief[box] -= depth * m
            f = (tint * m)[:, None]
            c[box] = c[box] * (1 - f) + np.array(colour) * f

    # Living skin, darker in the hollows and bright where the light catches it.
    for step, power in ((60, .05), (22, .03), (8, .02)):
        g = noise(step)
        layer(power * np.clip(g, 0, 2.5), tuple(SKIN * np.array((0.752, 0.632, 0.577))))
        layer(power * .8 * np.clip(-g, 0, 2.5), tuple(SKIN * np.array((1.143, 1.195, 1.202))))
    layer(.30 * blob(.052, -.030, .024, .016), tuple(SKIN * np.array((0.932, 0.724, 0.689))))
    layer(.34 * blob(0, -.043, .020, .012), tuple(SKIN * np.array((0.947, 0.747, 0.737))))
    layer(.30 * blob(.0180, -.0480, .0080, .0090), tuple(SKIN * np.array((0.692, 0.540, 0.529))))
    layer(.09 * blob(.0520, -.0300, .0280, .0220), tuple(SKIN * np.array((1.263, 1.379, 1.426))))
    layer(.34 * np.exp(-(a / .0060) ** 2) * ramp(z, -.040, -.020) * ramp(z, .020, .004), tuple(SKIN * np.array((1.233, 1.322, 1.346))))
    layer(.24 * blob(0, .042, .050, .016), tuple(SKIN * np.array((1.143, 1.195, 1.202))))
    layer(.36 * blob(.0400, -.0060, .0260, .0120) * ramp(a, .010, .020), tuple(SKIN * np.array((0.556, 0.471, 0.529))))  # Shadow round the eyes.
    layer(.55 * ramp(z, -.146, -.172) * ramp(z, -.330, -.220), tuple(SKIN * np.array((0.707, 0.655, 0.625))))  # The throat lies in the shade of his chin.
    flesh_tip = np.exp(-(((y - EAR[1]) / .018) ** 2 + ((z - EAR[2]) / .028) ** 2)) * (a > .06)
    layer(.30 * flesh_tip, tuple(SKIN * np.array((0.902, 0.724, 0.721))))
    pores = np.clip(noise(3), 0, 3)
    relief -= .000018 * pores * (1 + .8 * blob(0, -.040, .030, .020))
    c *= (1 - .018 * pores)[..., None]
    for _ in range(26):
        sx, sz, size = r.uniform(-.080, .080), r.uniform(-.06, .050), r.uniform(.0005, .0010)
        spot = (np.abs(z - sz) < .004) & (np.abs(x - sx) < .004)
        m = (.30 * np.exp(-((x[spot] - sx) ** 2 + (z[spot] - sz) ** 2) / size ** 2))[:, None]
        c[spot] = c[spot] * (1 - m) + SKIN * (.55, .45, .42) * m
    # Anger draws the only lines in his face.
    crease([(.0046, .0270), (.0068, .0140), (.0120, .0072)], .00100, .00030, .28)
    crease([(0, .0040), (.0050, .0036), (.0095, .0058)], .00080, .00025, .24)
    for points, width, depth, tint in K.LINES:  # What the years have drawn.
        crease(points, width, depth, tint)
    # Eyes: dark lids.
    ex, ez = a - EYE[0], z - EYE[2]
    upper, lower = lids(ex)
    span = ramp(np.abs(ex), LID * 1.25, LID * .75)
    layer(.50 * ramp(ez - upper, .0090, .0005) * ramp(ez - upper, -.004, .001) * span, tuple(SKIN * (.48, .40, .44)))
    layer(.46 * np.exp(-((ez - upper - .0044) / .0010) ** 2) * span, (.20, .11, .09))
    line = ramp(ez - upper, .0024, .0007) * ramp(ez - upper, -.005, -.003) * ramp(np.abs(ex), LID * 1.16, LID * .95)
    layer(.88 * line, (.075, .045, .05))
    under = ramp(lower - ez, .0026, .0007) * ramp(lower - ez, -.005, -.003) * ramp(np.abs(ex), LID * 1.10, LID * .92)
    layer(.66 * under, (.13, .07, .07))
    layer(.50 * ramp(np.hypot(ex + LID * .99, ez + .0026), .0032, .0008), (.50, .24, .20))
    # Brows: thick, dark and sharp.
    u = (a - .0130) / .0550
    q = np.clip(u, 0, 1)
    brow = brow_line(q)
    hairs = .5 + .5 * np.sin((a - (z - brow) * .8) * 4200 + 2 * np.sin(a * 600))
    thick = K.BROW_WIDTH * (1 - .62 * q ** 2.2)
    layer(ramp(np.abs(z - brow) / thick, 1.15, .45) * ramp(u, -.10, .06) * ramp(u, 1.05, .90) * (.72 + .22 * hairs), K.BROW)
    # A short boxed beard: full round the mouth and chin, stubble along the edge of the jaw to the ear.
    fuzz, grain = noise(3), np.clip(noise(2), -2, 2)
    t = np.clip(a / .0335, 0, 1.3)
    parting = MOUTH - .0016 * t ** 2
    lip = ramp(z, -.0590 - .25 * a - .40 * np.maximum(a - .018, 0), -.0635 - .25 * a - .40 * np.maximum(a - .018, 0)) * ramp(z, MOUTH + .0052 - 2.2 * np.maximum(a - .031, 0), MOUTH + .0100 - 2.2 * np.maximum(a - .031, 0)) * ramp(a, .046, .038)
    corner = np.exp(-((a - .0385 - .02 * (MOUTH - z)) / .0050) ** 2) * ramp(z, MOUTH + .013, MOUTH + .002) * ramp(z, -.150, -.120)
    soul = ramp(a, .0060 + .30 * np.clip(MOUTH - .014 - z, 0, .02), .0015) * ramp(z, MOUTH - .0130, MOUTH - .0170) * ramp(z, -.130, -.116)
    chin = ramp(z, -.108 + .26 * a - .25 * np.maximum(.012 - a, 0), -.126 + .26 * a) * ramp(z, -.215, -.165) * ramp(a, .056, .040)
    line_up = -.0200 - .0460 * ramp(y, -.018, -.064) - .55 * np.maximum(.070 - a, 0) * ramp(y, -.030, -.060)  # From the sideburn in a curve to the mouth.
    jaw = ramp(z, line_up + .008, line_up - .020) * ramp(a, .028, .044) * ramp(y, .004, -.012) * ramp(z, -.235 + .55 * np.clip(y + .07, 0, .1), -.160 + .55 * np.clip(y + .07, 0, .1))
    burn = ramp(a, .066, .074) * ramp(y, -.040, -.028) * ramp(y, .002, -.008) * ramp(z, -.064, -.050)
    full = np.clip(np.maximum.reduce([lip, corner, soul, chin]), 0, 1) * ramp(y, -.050, -.068)  # Not on the throat behind it.
    full = full * K.BEARD_FULL
    jaw = jaw * K.BEARD_JAW
    layer(full * np.clip(.74 + .08 * fuzz, 0, .92), K.BEARD)
    layer(np.maximum(jaw, burn) * (1 - full) * np.clip(.42 + .13 * fuzz + .09 * grain + K.BEARD_SOLID, 0, .92), K.BEARD)
    grey = full * ramp(z, -.112, -.140) * ramp(a, .030, .004) + .45 * full * ramp(a, .030, .044)
    layer(grey * np.clip(.22 + .22 * noise(4) + K.GREY, 0, .9), K.GREY_TONE)
    relief += np.maximum(full, jaw) * .000018 * fuzz
    # Under the long hair the scalp is dark with roots; they thin out into single hairs along the temple.
    front_edge = -.050 + .026 * ramp(z, .030, -.016) + .0016 * noise(24)
    bottom = np.where(y < .004, -.050, np.where(y < .034, -.046 - .9 * np.clip(y - .004, 0, .03), -.085))
    scalp = ramp(y, front_edge - .008, front_edge + .016) * ramp(z, bottom - .006, bottom + .014) * (a > .045) * (1 - .9 * np.clip(flesh_tip * 1.6 - .6, 0, 1))
    layer(scalp * np.clip(.80 + .12 * fuzz + .12 * grain, 0, .96) * K.SCALP, K.HAIR_ROOT)
    relief += scalp * .00005 * fuzz
    extra = K.paint(x, y, z, a, turn, noise, layer)
    if extra is not None:
        relief += extra
    # Lips.
    top = parting + (.0068 + .0018 * np.exp(-((a - .0068) / .0050) ** 2) - .0008 * np.exp(-(a / .0030) ** 2)) * np.maximum(1 - t ** 1.7, 0)
    bottom = parting - .0108 * np.maximum(1 - t ** 2.0, 0) ** .90
    lips = ramp(top - z, -.0014, .0014) * ramp(z - bottom, -.0018, .0016) * ramp(t, 1.02, .92)
    lines = .5 + .5 * np.sin(a * 2100 + 1.5 * np.sin(a * 900))
    layer(.72 * lips, tuple(SKIN * (.86, .66, .70)))
    layer(.14 * lips * lines, tuple(SKIN * (.53, .39, .43)))
    relief -= .00006 * lips * lines
    layer(.30 * lips * np.exp(-(((a - .005) / .013) ** 2 + ((z - MOUTH + .0086) / .0030) ** 2)), tuple(np.minimum(SKIN * (1.18, 1.10, 1.14), 1)))
    layer(.85 * np.exp(-((z - parting) / .0009) ** 2) * ramp(t, 1.06, .88), (.14, .06, .05))
    c = np.clip(c, 0, 1)
    dx = np.gradient(relief, axis=1) / np.maximum(np.gradient(turn, axis=1) * far_out, 1e-5)
    dz = np.gradient(relief, axis=0) / ((HIGH - LOW) / h)
    normal = unit(np.dstack([np.clip(-dx * 1.8, -.9, .9), np.clip(dz * 1.8, -.9, .9), np.ones_like(relief)])) * .5 + .5
    return c[::-1], normal[::-1]  # Blender counts rows from the bottom.


def eyeball(cloth, side, name):
    """White, iris with spokes, pupil and a fixed glint; or full of light when look.py says so."""
    spokes = 48
    radii = np.concatenate([np.linspace(.0003, .0032, 4), np.linspace(.0036, .0094, 7), np.linspace(.0100, EYE_R * .97, 10)])
    R, T = np.meshgrid(radii, np.arange(spokes) / spokes * 2 * np.pi, indexing="ij")
    x, z = R * np.cos(T), R * np.sin(T)
    y = -np.sqrt(np.maximum(EYE_R ** 2 - R ** 2, 0)) - .0011 * ramp(R, .0100, .0050)
    white, iris = np.array(K.WHITE), np.array(K.IRIS)
    colour = white * np.ones(R.shape + (1,))
    if K.GLOW:
        ring = (np.exp(-((R - .0088) / .0016) ** 2) * .5)[..., None]
        colour = colour * (1 - ring) + iris * ring
    else:
        grain = .80 + .22 * np.sin(T * 12 + 1) * np.sin(T * 7) + .28 * ramp(R, .0042, .0066) * ramp(R, .0092, .0072)
        m = ramp(R, .0098, .0090)[..., None]
        colour = colour * (1 - m) + iris * grain[..., None] * (1 - .62 * ramp(R, .0074, .0094)[..., None]) * m
        m = ramp(R, .0042, .0034)[..., None]
        colour = colour * (1 - m) + np.array((.012, .012, .016)) * m
        glint = np.exp(-(((x * side + .0030 * side) / .0012) ** 2 + ((z - .0032) / .0012) ** 2))[..., None]
        colour = colour * (1 - glint) + glint
        corner = ramp(np.abs(x), LID * .55, LID * 1.05)[..., None]
        colour = colour * (1 - .45 * corner) + np.array((.60, .36, .32)) * .45 * corner
    shade_ = ramp(z, K.OPEN * .2, K.OPEN * 1.2)[..., None] * (.25 if K.GLOW else .55)  # Under the upper lid.
    colour = colour * (1 - shade_ * np.array((.9, 1, .95)))
    cloth["eye"].grid(HEAD + HS * (np.stack([x, y, z], -1) + EYE * (side, 1, 1)), f"{name}Eye", tint=np.clip(colour, 0, 1), closed=True, flip=True)


class Face:
    def __init__(self):
        self.lp, self.ln, self.f, self.copied, self.tone, self.art = kept("face", ("portrait.py", "body.py"), self.make)

    @staticmethod
    def make():
        field, solid = sculpt()
        p, n, f, copied = skin_mesh(field)
        return p, n, f, copied, shade(field, p, n), tuple(a.astype(np.float32) for a in paint(field, solid))

    def uv(self):
        a = bearing(self.lp) + self.copied * 2 * np.pi
        # Seen from the side, the underside of his jaw lies behind the chin and would get its beard: it takes the throat's skin.
        y, z = self.lp[:, 1], self.lp[:, 2]
        under = ramp(-self.ln[:, 2], .05, .75) * ramp(y, -.098, -.074) * ramp(z, -.095, -.120) * ramp(y, .012, -.030)
        z = z * (1 - under) + np.minimum(z, -.190) * under
        z = z - .024 * ramp(y, -.062, -.052) * ramp(y, .010, -.008) * ramp(np.abs(self.lp[:, 0]), .042, .026) * ramp(z, -.130, -.142) * ramp(z, -.210, -.160)
        self.shadow = under
        return np.clip(np.stack([across(a), (z - LOW) / (HIGH - LOW)], -1), 0, 1)

    def weights(self):
        """Head, jaw, neck, and two bones that knit his brows."""
        p = self.lp
        a = np.abs(p[:, 0])
        neck = ramp(p[:, 2] - .5 * np.minimum(p[:, 1], .02), -.125, -.205)
        low = ramp(p[:, 2], -.215, -.300)
        lip = .5 * np.exp(-(p[:, 0] / .030) ** 4) + .5
        jaw = ramp(p[:, 2], MOUTH + .0006, MOUTH - .0050) * lip * ramp(p[:, 1], -.005, -.075) * (1 - neck)
        brow = ramp(p[:, 2], .0090, .0180) * ramp(p[:, 2], .0520, .0300) * ramp(a, .080, .055) * ramp(p[:, 1], -.060, -.085)
        side = ramp(p[:, 0], -.010, .010)
        free = (1 - neck) * (1 - jaw) * (1 - brow)
        w = F.blend(len(p), Head=free, Jaw=jaw, Neck=neck, LeftBrow=brow * side, RightBrow=brow * (1 - side))
        return w * (1 - low)[:, None] + R.torso_weights(HEAD + HS * p) * low[:, None]

    def build(self, cloth):
        uv = self.uv()
        tone = self.tone[:, None] ** np.array((1.0, 1.12, 1.18)) * (1 - self.shadow[:, None] ** .5 * np.array((.70, .67, .60)) * K.UNDER_JAW)  # Stubble under the jaw as well.
        cloth["skin"].add(HEAD + HS * self.lp, self.f, self.weights(), uv, tone)
        for name, s in (("Left", 1), ("Right", -1)):
            eyeball(cloth, s, name)
            # An upper lid folded into the socket, ready to blink.
            c, R = HEAD + HS * EYE * (s, 1, 1), HS * (EYE_R + .0020)
            rows = [[c + R * vec(s * np.sin(b), -np.cos(b) * np.cos(e), np.cos(b) * np.sin(e)) for b in np.linspace(-1.0, 1.0, 15)] for e in (.34, .42, .48, .55, .68, .86, 1.05, 1.25, 1.45, 1.62)]
            tint = np.array([[np.array((.34, .26, .25)) * (1 - k) + np.array((.92, .82, .80)) * k for _ in range(15)] for k in _ramp(np.arange(10), 1.0, 3.0)])
            cloth["skin"].grid(rows, f"{name}Lid", np.full((10, 15, 2), (.5, .95)), tint, flip=s < 0)


