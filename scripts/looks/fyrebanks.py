"""Fyrebanks, Imperial Scarlet: brighter robes with golden dragons, and a monocle for the spectacles. See build.mjs."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mathutils.kdtree import KDTree  # noqa: E402
from workshop import *  # noqa: E402,F403

SCARLET, GOLD = (.60, .045, .075), (.95, .68, .25)
THREAD = dict(metal=.45, rough=.38)
EYE = {1: vec(.0274, 1.4560, 0), -1: vec(-.0284, 1.4560, 0)}


def smooth_sockets(body):
    """The spectacles are sculpted into the face, so lay them flat against a smooth cheek and socket."""
    colour = load(WORK / "colour.png")[..., :3]
    q = np.clip((body.uv * len(colour)).astype(int), 0, len(colour) - 1)
    colour = colour[q[:, 1], q[:, 0]]
    blue, green = (colour[:, i] / np.maximum(colour[:, 0], .01) for i in (2, 1))
    gold = (colour[:, 0] > .45) & (blue < .52) & (green > .50)
    x, y, z = body.p.T
    zone = (y > 1.418) & (y < 1.480) & (np.abs(x) < .058) & (z > .03) & (body.group("Head") > .5)
    skin = body.p[zone & ~gold & (body.n[:, 2] > .15)]
    tree = KDTree(len(skin))
    for i, p in enumerate(skin):
        tree.insert((p[0], p[1], 0), i)
    tree.balance()

    def level(a, b):
        hits = tree.find_n((a, b, 0), 24)
        depth, w = np.array([skin[hit[1]][2] for hit in hits]), np.array([1 / (hit[2] + .003) for hit in hits])
        low = depth <= np.median(depth) + .003
        return (depth[low] * w[low]).sum() / w[low].sum()

    r = np.hypot(np.abs(x) - .0285, y - 1.4540)
    rim = zone & (r > .0125) & (r < .036) & (np.abs(x) > .0135) & (y < 1.4705) & ((blue < .60) | (body.n[:, 2] < .1) | (np.abs(x) > .046))
    moved = zone & (gold | rim)
    for i in np.nonzero(moved)[0]:
        a, b, d = x[i], y[i], .0025
        surface = level(a, b)
        if z[i] > surface - .004:
            body.p[i, 2] = surface
            body.n[i] = unit(vec(level(a - d, b) - level(a + d, b), level(a, b - d) - level(a, b + d), 2 * d))
    # Flattening folds the back of the frames over; those triangles would only show as dark flecks.
    body.f = body.f[~(moved[body.f].any(1) & (body.face_normals()[:, 2] <= 0))]


body = Body()
smooth_sockets(body)
cv = Canvas(body)
X, Y, Z, L, Sa, H = cv.x, cv.y, cv.z, cv.light, cv.sat, cv.hue
A = np.abs(X)
head = cv.belongs("Head") > .5
hands = cv.belongs("LeftHand", "RightHand") > .5
arms = cv.belongs("LeftArm", "RightArm", "LeftForeArm", "RightForeArm") > .5
torso = ~arms & ~head

# --- Sort the old painting into materials. ---
reddish = (H < 12) | (H > 330)
gilt = cv.mask * ramp(H, 24, 30) * ramp(H, 58, 50) * ramp(Sa, .42, .55) * ramp(L, .38, .50)
hat = head & (Y > 1.405) & ~((Y < 1.487) & (np.hypot(X, Z - .02) < .104) & (Z > -.06))
# Faces turned away from the axis of the head; the inside of the collar faces it.
outward = cv.facing[..., 0] * X + cv.facing[..., 2] * (Z - .02) > 0
flesh = cv.mask & (cv.belongs("Head", "Neck") > .5) & outward & (Y > 1.40) & (Y < 1.478) & (A < .088) & ~hat

# --- Paint out the rims, hinges, temples and the old chain. ---
yellow = (H > 24) & (H < 66)
facial = flesh & (Z > .03) & (Y > 1.415) & (A < .062)
below = ~((A > .010) & (Y > 1.4675))  # Leave the eyebrows alone.
around = np.hypot(A - .0285, Y - 1.4535)
rims = facial & below & ((around < .029) | (gilt > .06) | (yellow & (Sa > .42)))
face = facial & below & cv.grown(rims, 6, .02)
plain = facial & ~cv.grown(rims, 4, .02) & (L > .50) & (Sa < .60) & ((H < 24) | (H > 340))
cv.heal(face, plain, 60, ramp(blur(rims.astype(float), 4), .03, .40))
side = cv.mask & (cv.belongs("Head", "Neck") > .5) & outward & ~hat & (Y < 1.478) & (A > .045) & (Z > -.03) & ~facial & ((Y > 1.425) | ((Y > 1.365) & (Z > .02) & (A < .075) & (Sa < .75)))
strand = side & ((gilt > .06) | (yellow & (H > 28) & (Sa > .44)))
wide = side & cv.grown(strand, 2, .03)
cv.heal(wide, side & ~wide & (L > .40) & (Sa < .50), 10, ramp(blur(strand.astype(float), 2), .03, .30))
gilt[face | wide] = 0

bright = ramp(L, .30, .42)
robe = cv.mask * reddish * (1 - gilt) * ~flesh
red = robe * ramp(Sa, .60, .72) * bright
wine = robe * ramp(Sa, .35, .5) * (1 - bright) * ~hands


def clear(spot, source):
    """Plain scarlet where a small flame was painted."""
    cv.heal(spot, source & (red > .9) & ~spot, 6)
    red[spot], gilt[spot] = 1, 0


for x in (-.085, .085):
    spot = cv.near((x, .70, .16), .075) & (np.abs(A - .085) < .040) & (Y > .655) & (Y < .76) & (Z > .05) & (gilt > .03)
    clear(cv.grown(spot, 3, .05) & cv.mask & (np.abs(A - .083) < .034) & (Y > .662) & (Z > .05), cv.near((x, .75, .15), .13))
lapel = (np.abs(A - .112) < .026) & (np.abs(Y - 1.255) < .034) & (Z > .02) & torso & cv.mask
spot = lapel & (np.abs(A - .112) < .021) & ((gilt > .03) | ((np.abs(A - .112) < .019) & (np.abs(Y - 1.255) < .027) & (red < .9)))
clear(cv.grown(spot, 5, .02) & lapel & (np.abs(A - .112) < .023), lapel)

# --- Dye and gild. Scraps of bare cream along the trims and the old chain are gilded too. ---
cream = cv.mask & ~head & ~hands & (Y > 1.0) & (Y < 1.36) & (H > 8) & (H < 58) & (Sa > .12) & (Sa < .62) & (L > .38) & (cv.belongs("Neck") < .05)
cord = cv.near((.067, 1.29, .08), .16) & cv.seen((0, 0, 1))[0] & (np.abs(X - .067) < .009) & (Y > 1.16) & (Y < 1.42) & (L > .33) & (Sa < .78) & ~head & ~cv.near((.056, 1.38, .033), .022)
gilt = np.maximum(gilt, cv.soft((cream & (red < .4)) | cord))
red *= 1 - gilt
skirts = ramp(Y, .60, .575)
wine = np.maximum(wine, red * skirts)
red = np.where(hat, np.maximum(red, wine), red * (1 - skirts))
cv.dye(red, SCARLET, .3, 1.9)
cv.gild(gilt, GOLD)
cv.finish(red, .70)
cv.grain(np.maximum(red, wine), .05)

# --- Dragons. ---
cloth, sleeves = red * torso, red * arms
cv.decal("back", (0, .925), .370, cloth, (0, 0, -1), depth=.06, **THREAD)
for s in (1, -1):
    cv.decal("front", (s * .103, .800), .140, cloth, flip=s > 0, depth=.05, **THREAD)
    for side in (1, -1):  # Heads towards the shoulder on both sides of the sleeve.
        cv.decal("sleeve", (s * side * .345, 1.243), .235, sleeves, (0, 0, side), flip=s * side > 0, lift=.0009, **THREAD)


def monocle(R=.0205):
    mesh, gold = Mesh(), np.array((1.0, .70, .24))
    c = EYE[1] - (0, .0015, 0)
    o = vec(c[0] + .001, c[1], cv.surface([c[0]], [c[1]], .005)[0] + .0115)
    n = unit(vec(.20, -.03, 1))
    s = unit(np.cross((0, 1, 0), n))
    u = np.cross(n, s)
    a = np.arange(48) / 48 * TAU
    loop = lambda r, d=0: o + r * (np.cos(a)[:, None] * s + np.sin(a)[:, None] * u) + d * n
    mesh.tube("gold", loop(R), .0021, gold, 10, closed=True)
    mesh.tube("gold", loop(R + .0006, .0014), .0010, gold * 1.1, 6, closed=True)
    mesh.tube("gold", loop(R * .93, -.0006), .0009, gold * .8, 6, closed=True)
    for q in np.arange(24) / 24 * TAU:
        mesh.ball("gold", o + (R + .0021) * (np.cos(q) * s + np.sin(q) * u), .00095, gold * 1.05, 6, 4)
    mesh.grid("lens", [loop(R * k, .0030 * (1 - k * k)) for k in (.02, .35, .7, .97)], (1, 1, 1), closed=True, flip=True)
    for lo, hi in ((.30, .52), (.62, .72)):  # Two slanting glints.
        reach = np.sqrt(.78 - ((lo + hi) / 2) ** 2) * .85 * .7071
        mesh.grid("glare", [[o + R * ((v * reach - w * .7071) * s + (v * reach + w * .7071) * u) + .0036 * n for w in (lo, hi)] for v in np.linspace(-1, 1, 11)], (1, 1, 1))
    top = o + R * u * 1.02
    mesh.tube("gold", curve([top, top - n * .004 + u * .0015, top - n * .0085 + u * .001], 6), .0014, gold, 6)  # Rests on the brow.
    hook = o + (R + .0035) * unit(s - u * .15)
    mesh.ring("gold", hook, n, .0026, .0008, gold, 14, 6)
    chain = curve([hook, hook + (.007, -.018, -.006), vec(.082, 1.405, .052), vec(.086, 1.425, .020), vec(.079, 1.452, .004)], 60)
    length = np.r_[0, np.cumsum(np.linalg.norm(np.diff(chain, axis=0), axis=1))]
    at = lambda q: np.array([np.interp(q, length, chain[:, j]) for j in range(3)])
    for i, q in enumerate(np.arange(0, length[-1], .0026)):
        mesh.ring("gold", at(q), unit(np.cross(at(q + .001) - at(q - .001), (0, 0, 1) if i % 2 else (0, 1, .2))), .0016, .00052, gold, 8, 4)
    return mesh


pack(body, cv, [("eyes", "Head", eyes(cv, EYE, (.0240, .0108), (.28, .50, .62), .16, (.42, .25, .20))), ("monocle", "Head", monocle())],
     dict(gold=dict(rough=.24, metal=.55), lens=dict(rough=.04, alpha=.10, color=(.85, .95, 1)), glare=dict(rough=.3, alpha=.42, emit=(.25, .28, .30))))
