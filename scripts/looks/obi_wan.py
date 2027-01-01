"""Obi Wan, Keeper of the Archive: his grey robes with silver runes, and a hood that hides his eyes. See build.mjs."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from archive import *  # noqa: E402,F403

body = Body()
# The hood followed his shoulders so closely that his cheek came through it when he swung. Above the collar it now stays with his head.
follow = (ramp(body.p[:, 1], 1.40, 1.475) * (np.abs(body.p[:, 0]) < .2))[:, None]
body.w = body.w * (1 - follow) + follow * (np.arange(len(body.names)) == body.names.index("Head"))


def strongest(w):
    """The game keeps four bones for each point."""
    return np.take_along_axis(w, np.argsort(-w, 1)[:, :4], 1).sum(1)


def refine(limit, crease):
    """Cut long edges, except where the new point would need more than four bones: those points would jut out as he moves."""
    place = lambda p: [tuple(q) for q in np.round(p, 5)]
    weight = dict(zip(place(body.p), body.w))
    body.refine(lambda a, c: (np.linalg.norm(a - c, axis=1) > limit) & (strongest(np.array([weight[i] + weight[j] for i, j in zip(place(a), place(c))]) / 2) > .97), crease)
    rank = np.argsort(np.argsort(-body.w, 1, kind="stable"), 1)
    body.w = body.w * (rank < 4) / strongest(body.w)[:, None]


refine(.014, .45)
refine(.016, .55)
body.finish(.42)
body.rebound = True
body.smooth((body.group("Head", "neck") > .5) & (body.p[:, 1] > 1.44))  # No creases across the hood.
cv = Canvas(body)
X, Y, Z, L, Sa = cv.x, cv.y, cv.z, cv.light, cv.sat
A = np.abs(X)
head = cv.belongs("Head", "neck") > .5
fore = cv.belongs("LeftForeArm", "RightForeArm", "LeftHand", "RightHand") > .5
shoulders = cv.belongs("LeftArm", "RightArm", "LeftShoulder", "RightShoulder")
arms = (cv.belongs("LeftArm", "RightArm", "LeftForeArm", "RightForeArm", "LeftHand", "RightHand", "LeftShoulder", "RightShoulder") > .5)
front = cv.seen((0, 0, 1), .02)[0]
inside = lambda x, y: np.minimum(.180 - .9 * np.maximum(np.abs(x) - .022, 0) - .9 * np.maximum(y - 1.60, 0), .5)  # Behind this depth is face, before it hood.

# --- Sort the old painting into materials. ---
hand = (cv.belongs("LeftHand", "RightHand") > .5) & (Sa > .28) & (L > .38) & (Y < .93)
face = head & (A < .080 - .42 * np.maximum(Y - 1.515, 0)) & (Z > .02) & (Z < inside(X, Y)) & (Y > 1.405) & (Y < 1.625)
neck = cv.mask & (A < .062) & (A < (Y - 1.342) * .66) & (Y < 1.475) & (Z > .03) & (Z < .172) & ~face
tunic = cv.mask & ~head & ~arms & (A < .089) & (Y > 1.095) & (Y < 1.425) & (Z > .06)
tunic |= cv.mask & head & (Y < 1.41) & (A < .08) & (Z > .05) & (A > .045)
belt = cv.mask & ~arms & (Y > .985) & (Y < 1.10) & ((Sa > .24) | (Y < 1.09))
strap = cv.mask & ~arms & (X > .075) & (X < .185) & (Y > .71) & (Y < .99) & (Z > .17) & ((Sa > .27) | ((Y < .80) & front)) & (X > .09 + (.99 - Y) * .12)
legs = cv.belongs("LeftLeg", "RightLeg", "LeftFoot", "RightFoot", "LeftToe", "RightToe") > .5
boots = cv.mask & legs & ((Y < .285) | (np.hypot(A - .17, Z - .06) < .105))
trousers = cv.mask & (Y < .52) & (cv.belongs("LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg") > .3) & (np.hypot(A - .15, Z - .08) < .11) & ~boots
tabard = cv.mask & ~arms & (A < .100) & (Y > .34) & (Y < .985) & (Z > .205 + (.97 - Y) * .10 - .035) & ~boots
under = cv.mask & ~arms & ~tabard & ~boots & ~trousers & ~strap & (Y < .985) & (Y > .44) & (A < .205) & (Z > .07) & front & (A < .118 + (.98 - Y) * .17)
pads = cv.mask & (A > .165) & (Y > 1.285) & (Y < 1.43) & (A > .20 - (1.40 - Y) * .2) & (L > .24) & ~head & (shoulders > .25)
cloak = cv.mask & ~(face | hand | neck | tunic | belt | strap | boots | trousers | tabard | under | pads)
tunic &= ~neck
tunic, belt, strap, boots, trousers, tabard, under, pads, cloak = map(cv.soft, (tunic, belt, strap, boots, trousers, tabard, under, pads, cloak))

# --- Silver edges: round the hood's opening as it looks from the front, and down both sides of the coat. ---
hood = (cloak > .5) & head & cv.seen((0, 0, 1), .012)[0] & (Y > 1.40) & (Z > inside(X, Y))
rim = cloak * (A < .2) * (Y > 1.36) * (Z > .02) * hood_rim(cv, hood)
edge = np.interp(Y, [.27, .98, 1.10, 1.42], [.250, .113, .100, .088])
fronts = cloak * np.clip(1 - blur(strap, 3) * 4, 0, 1) * front * (~arms | (Y > 1.25)) * ramp(Y, 1.44, 1.41) * ramp(A - edge, .024, .022) * (Z > .05)
trim = np.maximum(rim, fronts)
tabrim = np.maximum(tabard * ramp(A, .070, .078), tabard * ramp(Y - (.345 + .75 * A), .030, .022))

# --- Cloth. ---
cv.calm(cloak)
seam = cloak * (Z < .02) * ramp(A, .075, .045) * ~head
cv.calm(seam, 16, 1.0)
if cv.nrm is not None:
    cv.nrm *= (1 - seam)[..., None]
cv.even(cloak, .75)
cv.even(cloak * head, .95)  # Some triangles of the hood were painted in another shade.
dress(cv, cloak=cloak, tunic=tunic, tabard=tabard, under=under, belt=belt, boots=boots, trousers=trousers)
cv.dye(strap, CLOTH["belt"], .4, 1.9)
cv.gild(pads, CLOTH["pads"], .45, .30)
cv.gild(trim * .9, TRIM, .42, .30)
inward = cv.facing[..., 0] * X + cv.facing[..., 1] * (Y - 1.5) + cv.facing[..., 2] * (Z - .02) < 0
cv.c *= (1 - .62 * cv.soft((cloak > .5) & (A < .2) & inward) * ramp(Y, 1.36, 1.46) * (1 - rim))[..., None]  # The hood is dark inside.
cv.grain(cloak + tunic + tabard, .06)
cv.gild(cv.soft(cv.mask & (((X / .054) ** 2 + ((Y - 1.041) / .046) ** 2) < 1) & (Z > .18) & front), TRIM, .32, .55)  # Buckle.

# --- Embroidery. ---
low = cv.hem((cloak > .5) & ~arms & (Y < .7))
cv.band("runes", low + .006, .058, .30, cloak * ~arms * (Y < .97), **THREAD)
cv.decal("seal", (0, .700), .360, cloak, (0, 0, -1), depth=.05, lift=.0006, **THREAD)
for s in (1, -1):
    cv.cuff("runes", vec(s * .29, 1.13, -.01), vec(s * .40, .94, .05), .165, .040, .085, cloak * fore * (s * X > 0), **THREAD)
cv.decal("runes-dark", (0, .66), .44, tabard * (1 - tabrim), turn=90, **THREAD)
cv.gild(tabrim * .9, TRIM, .42, .4)
buckle = clasp(vec(0, 1.041, np.nanmax(cv.surface(np.array([0, .01, -.01]), np.full(3, 1.041)))))

# --- The brim droops over his eyes. Done last, so the paint above could follow the old shape. ---
x, y, z = body.p.T
k = body.group("Head", "neck") * ramp(y, 1.50, 1.56) * np.exp(-(x / .060) ** 2) * ramp(z, .100, .185) * (z > inside(x, y))
body.p[:, 1] -= .030 * k
body.p[:, 2] += .010 * k
body.smooth(k > .001)
pack(body, cv, [("buckle", "Spine02", buckle)], MATERIALS)
