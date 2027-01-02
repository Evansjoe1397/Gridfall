"""The Spirit of Justice: John's vestments in white and pale gold, sleeves like banners, and a robe that ends in the air."""
from pathlib import Path

_base = Path(__file__).resolve().parents[1] / "john" / "dress.py"
exec(compile(_base.read_text(encoding="utf8"), str(_base), "exec"), globals())
_materials = materials

NAME = "Spirit"
GOLD, OLDGOLD, PALEGOLD = (1.0, .80, .46), (.78, .58, .30), (1.0, .90, .66)
RUBY = (1.0, .86, .52)
GAIN = {"flesh": 1.25}
DARK, LINING = np.array((.56, .64, .80)), (.92, .92, .90)
SHADOW = (1.0, .90, .74)  # Shade in his cloth is cool.
LIFT, SIZE = .402, 1.12  # Board units above the floor, and how much larger than John he is.
SKIRT_HIGH, SKIRT_LOW = .46, -.34


def materials(face, kit):
    mats = _materials(face, kit)
    kit.glow(mats["gem"], (1.0, .80, .42), .8)
    kit.glow(mats["eye"], (1.0, .84, .50), .01)  # The game turns this up when he is blessed.
    return mats


def veil(p):
    """Solid above, less and less below the knee, and nothing at all where his feet would be."""
    x, z = np.abs(p[:, 0]), p[:, 2]
    robe_ = ramp(z, SKIRT_LOW, SKIRT_HIGH) * .97 + .03
    sleeve_ = 1 - .60 * ramp(z, 1.62, 1.14) * (x > .46)
    return np.where(z < 1.0, robe_, sleeve_)


def stand(arm):
    arm.location, arm.scale = (0, 0, LIFT), (SIZE,) * 3


def wisps(cloth):
    """The last of the robe: tongues of cloth that thin out to nothing."""
    for a0, seed, count, out, low, deep in ((0, .7, 11, -.016, -.33, .044), (0, 2.9, 8, -.034, -.26, .040), (.62, 4.4, 7, .030, -.22, .054)):
        tt, s = np.meshgrid(np.linspace(0, 1, 20), np.linspace(0, 1, 181), indexing="ij")
        a = a0 + s * (tau - 2 * a0)
        tongue = np.abs(np.sin(a * count / 2 + .8 * np.sin(a * 2 + seed))) ** .8 * (.75 + .25 * np.sin(a * 3 + seed * 2))
        z = .46 - (.46 - (.16 + (low - .16) * tongue)) * tt
        ridge = fold(a, 1.9, 13)  # The folds of the robe it belongs to run on into it.
        if not a0:
            k = ramp(s, .94, 1)
            ridge = ridge * (1 - k) + ridge[:, :1] * k
        P = Patch(skirt_at(z, a, out + deep * ridge + .018 * np.sin(a * 4 + 3.9) - .022 * (1 - tt) + .022 * np.sin(a * 3 + seed) * tt ** 2), np.stack([0 * z, R.skirt_profile(z)[2], z], -1))
        P.grid(cloth["cloth"], skirt_weights, tile=TILE, tint=1 - .34 * np.clip(.45 - ridge * .5, 0, 1)[..., None] * (1 - DARK))


def robe(cloth):
    P = panel(cloth, 0, tau, -.02, .002, 1.9, 13, .044, 44, 200)
    k = np.linspace(.02, .985, 52)
    for u, d in ((.0, 1), (1.0, -1)):
        trim(cloth, P, u, k, .046, skirt_weights, inward=(d, 0), off=.0070, repeat=.30)
    wisps(cloth)
    return panel(cloth, .62, tau - .62, .10, .046, 1.9, 13, .054, 42, 186, edges=((0, 1, .056), (1, -1, .056)), dip=.045)


def sleeve(cloth, side):
    """From the elbow on it hangs like a banner: two sheets of cloth with a fold for an edge, and gold round its mouth."""
    s = 1 if side == "Left" else -1
    A_, E, Wr = (q * (s, 1, 1) for q in (SHOULDER, ELBOW, WRIST))
    m, n = 60, 113
    a, k = np.linspace(0, tau, n), np.linspace(0, 1, m)
    path = spline([A_ - unit(E - A_) * .030, lerp(A_, E, .33), lerp(A_, E, .70), lerp(E, Wr, .05), lerp(E, Wr, .45), lerp(E, Wr, .84)], m)
    T = unit(np.gradient(path, axis=0))
    x = np.broadcast_to(vec(0, 1, 0), T.shape)
    x = unit(x - T * (x * T).sum(-1, keepdims=True))
    y = np.cross(T, x)
    y *= np.sign(y[:, 2:3]) * -1
    rows, tint, hang = [], [], []
    for i in range(m):
        bell, fall = float(ramp(k[i], .45, 1.0)), float(ramp(k[i], .26, .98))
        low = ((.5 + .5 * np.cos(a)) ** 1.05 - .06).clip(0) / .94
        f = rolls(k[i] * 15 + 1.9 * np.sin(a + .7) + 1.2 * np.sin(2 * a + k[i] * 9), a + (s > 0) * 1.3, k[i] * 7)
        r = .077 - .004 * ramp(k[i], .05, .5) - .017 * ramp(k[i], .40, .22) + .026 * bell + .0070 * f * (1 - .8 * bell) * ramp(k[i], .10, .40)
        drop = .600 * fall ** 1.25 * low
        # Folds run straight down from the arm, and swing a little to and fro.
        way = np.sin(k[i] * 31 + 1.4 * np.sin(k[i] * 9 + s) + drop * 2.2)
        sway = (.034 * way + .014 * np.sin(k[i] * 13 + 1 + s)) * ramp(drop, .05, .30)
        rows.append(path[i] + (r * np.sin(a) * (1 - .35 * ramp(drop, .1, .6)) + sway)[:, None] * x[i] * (1 + .15 * bell) + (r * np.cos(a))[:, None] * y[i] + np.stack([s * .05 * drop, .05 * drop, -drop], -1))
        shade = np.clip(.5 - .55 * f, 0, 1) * (1 - ramp(drop, .02, .10)) + ramp(drop, .04, .18) * np.clip(.5 - .5 * way * np.sign(-np.sin(a)), 0, 1)
        tint.append(1 - .60 * shade[:, None] * (1 - DARK))
        hang.append(drop)
    P = Patch(np.array(rows), path[:, None])
    flat = np.array(rows).reshape(-1, 3)
    w = R.arm_weights(flat * (1, 1, 0) + (0, 0, 1.79), side)
    twist = w[:, R.index(f"{side}Twist")].copy()
    w[:, R.index(f"{side}ForeArm")] += twist
    w[:, R.index(f"{side}Twist")] = 0
    drop = np.array(hang).reshape(-1)
    h, tip = ramp(drop, .010, .110), ramp(drop, .200, .460)
    w = w * (1 - h)[:, None]
    w[:, R.index(f"{side}Sleeve")] += h * (1 - tip)
    w[:, R.index(f"{side}SleeveTip")] += h * tip
    chest = (.45 * ramp(np.repeat(k, n), .10, .0))[:, None]
    w = w * (1 - chest)
    w[:, R.index("Chest")] += chest[:, 0]
    from mathutils.kdtree import KDTree
    tree = KDTree(len(flat))
    for i, q in enumerate(flat):
        tree.insert(q, i)
    tree.balance()
    near = lambda p: w[[tree.find(q)[1] for q in np.asarray(p).reshape(-1, 3)]]
    P.grid(cloth["cloth"], lambda p: w, tile=TILE, tint=np.array(tint))
    P.grid(cloth["lining"], near, nv=46, nu=85, off=-.011, tile=TILE, tint=np.array(LINING) * .95, inside=True)
    u = np.linspace(0, 1, n * 2)
    trim(cloth, P, u, 1, .060, near, inward=(0, -1), off=.0048, repeat=.40, n=5)
    trim(cloth, P, u, .875, .016, near, braid=True, inward=(0, -1), off=.0040, repeat=.22, n=3)
    P.cord(cloth["ribbon"], u, 1, .0048, near, tint=(.95, .92, .86))
    under = limb(E, Wr, [(.10, .0530), (.45, .0500), (.80, .0440), (.90, .0430), (.905, .0400)], 32, .96, wave=lambda t, q: .03 * np.sin(t * 30 + q * 2))
    under.grid(cloth["cloth"], lambda p: R.arm_weights(p, side), tile=TILE, tint=(.90, .91, .94))
    trim(cloth, under, np.linspace(0, 1, 41), .99, .020, lambda p: R.arm_weights(p, side), braid=True, inward=(0, -1), off=.0030, repeat=.20, n=3)


def build(cloth):
    face = V.Face()
    face.build(cloth)
    hair(cloth)
    B.hands(cloth)
    robe(cloth)
    chest = bodice(cloth)
    belt(cloth)
    sheet = cowl(cloth)
    stole(cloth, sheet, chest, None)
    for side in ("Left", "Right"):
        sleeve(cloth, side)
    mitre(cloth)
    jewels(cloth, chest)
    return face
