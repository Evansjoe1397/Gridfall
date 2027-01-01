"""Long Hat Logan, Comet Chaser: purple and gold, with constellations and a comet on the cape. See build.mjs.

The comets that show his stored mana are not part of this model; the game draws them (src/manaComets.ts).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from workshop import *  # noqa: E402,F403
import hair as groom  # noqa: E402
import logan_dress  # noqa: E402
import logan_face  # noqa: E402
import logan_rings  # noqa: E402
from mathutils import Vector  # noqa: E402

ROBE, HAT, TRIM, GOLD, HAIR = (.235, .115, .255), (.215, .105, .235), (.80, .58, .40), (.90, .66, .30), np.array((.50, .46, .43))
THREAD = dict(metal=.45, rough=.36)
BACK = (0, 0, -1)

body = Body()
cv = Canvas(body)
X, Y, Z, L, Sa, H, M = cv.x, cv.y, cv.z, cv.light, cv.sat, cv.hue, cv.mask
A = np.abs(X)
head = cv.belongs("Head") > .5
hands = cv.belongs("LeftHand", "RightHand") > .45
fore = cv.belongs("LeftForeArm", "RightForeArm", "LeftHand", "RightHand") > .5
arms = cv.belongs("LeftArm", "RightArm", "LeftForeArm", "RightForeArm", "LeftHand", "RightHand") > .5
ankles = cv.belongs("LeftFoot", "RightFoot", "LeftToe", "RightToe", "LeftLeg", "RightLeg") > .5
front = cv.seen((0, 0, 1))[0]
torso = ~arms & ~head
far = lambda m, r: blur(m.astype(float), r) / np.maximum(blur(M.astype(float), r), .2)  # How much of the neighbourhood it covers.

# --- Sort the old painting into materials. ---
charm = M & (X < -.165) & (Y > 1.40) & (Y < 1.60) & (np.hypot(X + .2, Y - 1.49) < .11) & ((Sa < .25) | ((H > 25) & (H < 70)))  # Hangs from his hat.
hat = head & (Y > 1.385) & ~((Y < 1.462) & (np.hypot(A, Z - .11) < .135) & (L > .285) & (cv.facing[..., 1] > -.62)) & ~charm
hat &= ~((A < .056) & (Z > .11) & (Z < .196) & (Y < 1.452))  # His dark brows and moustache are not felt.
warm = (H > 5) & (H < 32)
face = M & (A < .052) & (Y > 1.335) & (Y < 1.466) & (Z > .15) & ~hat
neck = M & (A < .060) & (Y > 1.276 + .45 * A) & (Y < 1.37) & warm & (Sa > .24) & (Z > .08) & (L > .16)
cheek = M & ~hat & (A < .078) & (Y > 1.335) & (Y < 1.470) & (Z > .10) & (H < 34) & (Sa > .24) & (L > .2)
feet = M & (Y < .15) & warm & (Sa > .28) & (L > .42) & (Z > .05)
skin = (face & (Sa > .16) & (L > .25)) | neck | cheek | (hands & ((H < 42) | (H > 335)) & (Sa > .12) & (Y < .925)) | feet
palm = hands & (Y < .893)  # All of it is skin, once the painted rings are gone.
skin |= palm
hair = M & ~skin & ~hat & ~face & ~charm & (Y > 1.185) & (Y < 1.465) & (L > .27) & (Sa < .26) & ~((Y < 1.235) & (L < .33))
pendant = hair & (Y > 1.250) & (Y < 1.296) & (np.abs(X + .003) < .019) & (Z > .05)
hair &= ~pendant
mane, strand = cv.settle(hair)  # The old hair is a mottled mass: dark gaps in it are hair too, and pale specks on the cape are not.
felt, under_hat = cv.settle(hat | charm, 2)
beside = M & ~hat & ~charm & (A > .040) & (A < .125) & (Y > 1.27) & (Y < 1.47) & (Z > .02)
bare = cv.settle(skin, 5)[0] > .5
edge = (neck | cheek) & ((A > .042) | (Y > 1.325))  # Sides of the old face lie under his hair; the new one covers the rest.
skin &= ~edge
hair = M & ((mane > .45) | edge | (beside & ~bare & (Y > 1.31))) & ~skin & ~hat & ~face & ~charm & (felt < .5)
smudge = beside & bare & ~hair & ((L < .30) | (Sa < .24) | (H > 40))

# --- Hair: the old lumps are pressed flat and locks are combed over them. ---
bx, by, bz = body.p.T
jewel = (bz > .05) & ((np.hypot(bx - .106, by - 1.252) < .050) | ((np.abs(bx + .003) < .026) & (by < 1.300)))  # His brooch and pendant.
body.flatten((strand > .5) & (under_hat < .5) & ~jewel, 22, .004)
body.flatten((strand > .14) & (body.p[:, 1] < 1.31) & ~jewel, 140, .006)  # The thin strings at its ends shrink away.

# --- A new head takes the place of the old one, and real rings that of the painted ones. ---
visage, skull = logan_face.Face(), np.eye(len(body.names))[body.names.index("Head")]
old = groom.Scalp(body, under_hat > .5)
cowl, brim = logan_dress.Cowl(visage, old), logan_dress.Brim(body, under_hat > .5)
cowl.line_hat(brim, visage, skull)
# His old face, neck and hair were one lump with the cape: all of it above the cowl goes.
over, pin = brim.over(body.p), cv.settle(charm, 2)[1] > .3
inner = np.hypot(body.p[:, 0], body.p[:, 2] - .080) < .150
jewel &= ~((np.hypot(bx - .106, by - 1.252) > .036) & (bx > .05))  # Only the brooch itself, not the cloth round it.
lump = cowl.above(body.p) & ~jewel & ~pin & (((under_hat < .5) & (over < .004) & (body.p[:, 1] < 1.455)) | (inner & (over < np.where(np.hypot(body.p[:, 0], body.p[:, 2] - .080) < .125, .003, -.004))))
body.p = np.where(jewel[:, None], body.p, cowl.tuck(body.p))
strings = (strand > .2) & (body.p[:, 1] > 1.15) & (body.p[:, 1] < 1.36) & ~jewel  # Loose ends of the old hair.
gone = body.crumbs(lump[body.f].all(1), 400) | lump[body.f].all(1) | body.specks(strings, 400)
turn = ramp(visage.p[:, 1], 1.325, 1.362)[:, None]  # The neck bends as it did; the rest is all head.
flesh_weights = skull * turn + np.array([old.near(p)[2] for p in visage.p]) * (1 - turn)
scalp = groom.Scalp(body, (under_hat > .5) | (body.p[:, 1] > 1.36), gone=gone, extra=[(visage.p, visage.f, flesh_weights), (cowl.p, cowl.f, cowl.w)])
rings, slimmed = logan_rings.forge(body)
body.smooth(slimmed)
stain = palm & cv.grown((cv.scatter(slimmed.astype(float)) > .3) | (Sa < .37) | (L < .30) | ((H > 29) & (H < 345)), 2, .25)

rng = np.random.default_rng(12)
CROWN = vec(-.0015, 0, .088)
bald = groom.BVHTree.FromPolygons([Vector(p) for p in visage.p], visage.f.tolist())


def root(a):
    """Where the hair grows in direction `a`: on his skull, hidden well inside the hat."""
    out, y = vec(np.sin(a), 0, np.cos(a)), min(brim.under(a, CROWN) + .011, 1.473)
    return np.array(bald.ray_cast(Vector(CROWN + (0, y, 0) + out * .2), Vector(-out))[0]) + out * .002


LONGER = 1.2  # Length of the locks that show, against the first cut, which just touched his shoulders.


def comb(a, lift, length, low, wave, lying=1.0):
    """Let a lock fall from inside the hat: along the skull, then straight down, and at last onto the cowl."""
    p, way = root(a), vec(0, -1, 0)
    sweep = .44 * np.tanh(5 * (np.cos(a) + .12)) + rng.uniform(-.06, .06)  # Apart over the shoulder.
    line, normals, weights, gone = [], [], [], 0.0
    rest = rng.uniform(.050, .072) * lying  # How much of it comes to lie on the cloth.
    end = None
    while end is None or gone < end:
        at, n, w = scalp.near(p)
        out = unit(vec(p[0] - CROWN[0], 0, p[2] - CROWN[2]))
        gap, goal = (p - at) @ n, lift * (.4 + .6 * ramp(gone, 0, .05))
        cloth = n[1] > .30 and p[1] < 1.37
        if cloth:
            goal = .0015 + .10 * lift
        lies = cloth * ramp(gap, goal + .006, goal + .001)
        rest -= .012 * (lies > .5)
        if end is None and (gone >= length or p[1] <= low or rest < 0):
            end = gone + (LONGER - 1) * (gone - .012) * (lying > 0)  # A share of what shows below the hat.
        line.append(p), normals.append(unit(out * (1 - lies) + n * lies + .25 * out)), weights.append(w)
        pull = -groom.UP + vec(0, 0, sweep * (ramp(gone, .05, .15) + 2.2 * lies))  # On the cloth it slides to the front or the back.
        if p[2] > .100 and abs(p[0]) < .062:  # Keep his face and throat clear.
            pull = pull + vec(np.sign(np.sin(a)) * 1.3, 0, -.5)
        if gap < goal + (.001 if cloth else .004):
            pull = pull - n * min(pull @ n, 0)
        way = unit(way * .62 + unit(pull) * .38)
        way = unit(vec(way[0], min(way[1], -.25), way[2]))  # Hair falls; it never turns up.
        p = p + way * .012
        gone += .012
        at, n, _ = scalp.near(p)
        gap = (p - at) @ n
        if gap < goal:
            p = p + n * min(goal - gap, .008)
        elif not cloth:
            p = p - out * min(gap - goal, .004) * .10  # It hangs; it does not cling to his nape.
    line, n, w = groom.resample(groom.even(line, 3), POINTS, groom.even(normals, 8), groom.even(weights, 6))
    # Neighbours wave together, or the locks would tangle.
    fall = np.linspace(0, gone, POINTS)
    turn = fall * TAU / .125 + 2.1 * np.sin(a * 3) + rng.uniform(-.22, .22)
    side = unit(np.cross(unit(np.gradient(line, axis=0)), n))
    line = line + (side * np.sin(turn)[:, None] + n * .22 * (1 + np.cos(turn))[:, None]) * (wave * ramp(fall, .02, .12))[:, None]
    return line, n, w, .10 * np.sin(turn + .8) * ramp(fall, .03, .12)


POINTS = 22
mop, t = groom.Hair(body.names), np.linspace(0, 1, POINTS)
# The right side is shaved; the rest falls to his shoulders.
SHAVED = (-2.14, -.30)
places = [(a, *layer, 2 * k + i % 2) for k, (count, *layer) in enumerate(((60, .003, .034, .50, .003), (60, .007, .028, .74, .0045), (58, .012, .024, .92, .0055), (52, .017, .019, 1.0, .0065), (40, .021, .015, 1.0, .0075), (30, .0235, .012, 1.0, .0080)))
          for i, a in enumerate(-np.pi + TAU * (np.arange(count) + rng.uniform(.3, .7, count)) / count) if not SHAVED[0] < a < .80]
for k in range(22):  # These frame his face on the left.
    q = k / 21
    a = .76 + .26 * q + rng.uniform(-.03, .03)
    places.append((a, .004 + .012 * rng.random(), .014 + .012 * rng.random(), .62 + .38 * rng.random(), .0055, 12 + k % 3))
places.sort(key=lambda place: place[-1])
below, last = None, 0
for a, lift, size, tint, wave, layer in places:
    if layer != last:  # Each layer lies on the ones before it.
        below, last = mop.tree(), layer
    beside = ramp(np.abs(a), 2.3, 1.5)
    low = 1.212 + .030 * beside + rng.uniform(0, .030)
    line, n, w, twist = comb(a, lift * rng.uniform(.94, 1.06), rng.uniform(.200, .222) if abs(a) > 1.9 else rng.uniform(.290, .345), low, wave, 0 if layer < 6 else .2 if layer < 8 else 1)  # Inner layers stop at the cloth, or they would prop up the outer ones.
    width = size * rng.uniform(.85, 1.15) * (.72 + .28 * ramp(t, 0, .25)) * (1 - .30 * ramp(t, .6, 1))
    if below:
        line = mop.above(below, line, n, width)
    streak = np.sin(a * 9.0 + 1.0) + .8 * np.sin(a * 23.0) + rng.uniform(-.7, .7) > .95  # Dark grey runs through it in streaks.
    shade = tint * rng.uniform(.74, 1.0) * (.42 + .58 * ramp(t, .0, .30)) * (1 - .12 * ramp(t, .7, 1)) * (rng.uniform(.14, .26) if streak else 1)
    mop.lock(line, n, width, w, shade, rng.integers(groom.LOCKS), across=3 if tint <= .6 else 4, twist=twist)
# What is left of the old hair is part of the cape now.
gems = cv.grown(pendant, 3, .2) | ((Z > .05) & (np.hypot(X - .106, Y - 1.252) < .044))
was_hair = (cv.grown(hair | (cv.scatter(strand) > .05), 6, .03) | ((A < .070) & (Z > .05) & (Y > 1.252))) & (Y > 1.16) & (Y < 1.36) & ~hat & ~charm & ~gems & ~(arms & (A > .24))
hair[:] = smudge[:] = False
skin, face = skin & ~was_hair, face & ~was_hair

hair &= ~pendant
sandals = M & (Y < .155) & ~feet & ankles & ~((H > 255) & (H < 352))
bracers = pendant | fore & ~palm & (((Y > .875) & (Y < 1.02) & (A > .325) & (Sa < .24) & (L > .30)) | ((A > .345) & (Y > .90) & (Y < 1.0) & (Sa < .3)))
yellow = M & ~skin & ~hair & ~face & (H > 27) & (H < 62) & (Sa > .30) & (L > .32)
metal = (yellow & (front | charm) & ~hat & (A < .19) & (Y < 1.30) & (Y > .46)) | charm
metal &= ~was_hair
cloth = M & ~(skin | smudge | hair | face | sandals | bracers | metal)
# The woven trims are broad; the scattered stars of the old robe are small.
peach = cloth & ~(was_hair & (A < .075) & (Y > 1.25)) & (mane < .2) & ((H < 45) | (H > 340)) & (L > .36) & (Sa > .16)
band = peach & (far(peach, 11) > .30) & (far(peach, 30) > .17) & ~(hat & ((Y > 1.522) | (Y < 1.452)))
# Round the hat it is drawn afresh as an even ribbon that follows the old one.
ribbon, around_hat = band & hat, np.arctan2(X + .002, Z - .045)
waves = lambda q: np.stack([np.ones_like(q)] + [g(n * q) for n in (1, 2, 3) for g in (np.sin, np.cos)], -1)
middle = np.linalg.lstsq(waves(around_hat[ribbon]), Y[ribbon], rcond=None)[0]
for _ in range(5):
    close = ribbon & (np.abs(Y - waves(around_hat) @ middle) < .018)
    middle = np.linalg.lstsq(waves(around_hat[close]), Y[close], rcond=None)[0]
band = (band & ~hat) | (hat & (np.hypot(X, Z - .045) < .17) & (cv.facing[..., 1] < .80) & (np.abs(Y - waves(around_hat) @ middle) < .0125))
away = ~cv.grown(band, 3, .1)
stars = (cloth & (L > blur(L, 24) + .07) & away)
whole = cloth
metal, band, cloth, hair, flesh, sandals, bracers = map(cv.soft, (metal, band, cloth, hair, skin & ~feet, sandals, bracers))
stars = np.clip(blur((stars | (peach & away)).astype(float), 2) * 2.4, 0, 1) * cloth
robe = np.maximum(cloth, (whole | was_hair) & M) * (1 - band) * (1 - metal)  # In full up to the edge of every scrap.
crown = hat * robe

# --- Cloth. The old pattern fades into the folds. ---
cv.calm(robe, 26, .80, .2)
k, near = blur(stars, 1)[..., None], np.maximum(blur(robe, 20), 1e-3)
cv.c = cv.c * (1 - k) + np.stack([blur(cv.c[..., i] * robe, 20) / near for i in range(3)], -1) * k
if cv.nrm is not None:
    cv.nrm *= (1 - .55 * robe)[..., None]
cv.dye(robe * (1 - crown), ROBE, .40, 1.8, .85)
cv.dye(crown, HAT, .45, 1.8, .85)
plain = np.median(cv.c[(robe * torso * (Y > 1.0) * (Y < 1.3) > .9) & ~was_hair], 0)
k = (cv.soft(was_hair) * robe * .85)[..., None]
cv.c = cv.c * (1 - k) + plain * k
cv.finish(robe, .68)
for m, tone, rough, shine, low, high in ((band, TRIM, .42, .45, .5, 1.7), (metal, GOLD, .28, .6, .45, 1.7), (bracers, (.62, .66, .70), .32, .55, .45, 1.6)):
    cv.dye(m, tone, low, high)
    cv.finish(m, rough, shine)
cv.heal(stain, hands & (Y < .905) & ~stain & (Sa > .40) & (L > .45) & (H < 27), 10)
cv.dye(sandals, (.25, .14, .09), .5, 1.6)
cv.grain(robe, .05)
cv.dye(np.maximum(flesh, cv.soft(feet)), logan_face.SKIN, .45, 1.6, .9)  # As bronze as his face.

# --- Dusk gathers at the hem, with a band of violet light above it. ---
around = np.arctan2(X, Z - .03)
light = np.exp(-((Y - .36 - .035 * np.sin(around * 7) - .02 * np.sin(around * 17)) / .050) ** 2)
cv.layer(robe * torso * ramp(Y, .62, .16) * .80, (.085, .055, .215))
cv.layer(robe * torso * light * .42, (.56, .30, .86))

# --- Embroidery. ---
cape, gown = robe * torso * (Z < .02), robe * torso * front * (Y < .98)
cv.decal("comet", (0, .700), .400, cape, BACK, depth=.09, lift=.0008, **THREAD)
for at, width, m, d, flip, depth in (
        ((0, .36), .62, cape * (Y < .47), BACK, False, .09), ((-.11, .44), .46, gown, (0, 0, 1), False, .05), ((.16, .42), .36, gown * (X > .05), (0, 0, 1), True, .05),
        ((-.02, 1.60), .30, crown * (Y > 1.512), (0, 0, 1), False, .05), ((-.02, 1.60), .30, crown * (Y > 1.512), BACK, True, .05),
        ((.27, 1.10), .30, robe * arms * (X > 0), (0, 0, 1), False, .05), ((-.27, 1.10), .30, robe * arms * (X < 0), (0, 0, 1), True, .05)):
    cv.decal("stars", at, width, m, d, flip=flip, depth=depth, lift=.0005, **THREAD)

# --- Whiskers that give the painted beard and brows their depth. ---
def tuft(points, width, tint, lift=.0012, tip=.004, hang=False):
    """A few whiskers that lie on his face along `points` (x, z in head space), lifting off towards their tip."""
    flat = groom.even(groom.resample(logan_face.HERE[:2] + logan_face.SCALE * np.array(points, float), 9)[0], 2)
    found = [scalp.hit((x, y, .5), (0, 0, -1)) for x, y in flat]
    z = np.array([q[2] if q is not None else np.nan for q in found])
    z = np.interp(np.arange(9), np.nonzero(~np.isnan(z))[0], z[~np.isnan(z)])
    if hang and z[0] < logan_face.HERE[2] + .088 * logan_face.SCALE:
        return  # That far back it would sit under his jaw.
    if hang:  # Past the chin they hang free instead of following the throat.
        for i in range(1, 9):
            z[i] = max(z[i], z[i - 1] - .0016)
    s = np.linspace(0, 1, 9)
    line = groom.even(np.column_stack([flat, z + lift + tip * s ** 2]), 2)
    mop.lock(line, np.tile(unit(vec(line[:, 0].mean() * 9, 0, 1)), (9, 1)), width * (1 - .35 * s), np.tile(skull, (9, 1)), tint * (.66 + .34 * ramp(s, 0, .5)), groom.LOCKS + rng.integers(2), across=3)


j = lambda r: rng.uniform(-r, r)
MOUTH = logan_face.MOUTH
for s in (-1, 1):
    for k in range(30):  # Moustache: from below the nose round the corners of the mouth.
        q = k / 29
        up = .003 * rng.random()
        tuft([(s * (.001 + .022 * q), -.0665 - .004 * q - up), (s * (.016 + .016 * q), -.0720 - .004 * q - up), (s * (.0355 + .003 * q) + j(.0012), MOUTH + .006 - .008 * q), (s * (.0385 + .002 * q) + j(.0015), -.106 - .014 * q + j(.005))], .0060, .045 + .05 * rng.random(), .0005 + .0010 * rng.random(), .0003)
    for k in range(12):  # And on into the beard.
        x, z = .0390 + j(.0022), MOUTH + .004 - .030 * k / 11
        tuft([(s * x, z), (s * (x - .0005), z - .009), (s * (x - .0030), z - .019)], .0062, .05 + .05 * rng.random(), .0005, .0008)
    for k in range(24):  # Brows.
        q = k / 23
        x, rise = .0130 + .0480 * q, logan_face.brow_line
        tuft([(s * x, rise(q) - .0022 + j(.0012)), (s * (x + .007), rise(min(q + .12, 1)) + .0004), (s * (x + .015), rise(min(q + .26, 1)) - .0006)], .0052 * (1 - .40 * q), .035 + .03 * rng.random(), .0005, .0012)
for top, count, wide, fall in ((-.146, 13, .020, .012), (-.140, 15, .026, .015), (-.131, 15, .031, .019), (-.121, 13, .034, .020), (-.113, 7, .012, .020)):  # Trimmed close, so that the square chin shows.
    for k in range(count):
        q = 2 * k / (count - 1) - 1
        x = q * wide + j(.002)
        drop = fall * rng.uniform(.85, 1.15) * (1 - .30 * q * q)
        tuft([(x, top + j(.003)), (x * .95, top - drop * .5), (x * .80 + j(.002), top - drop)], .0085, (.020 + .024 * rng.random()) * (1.5 - .5 * abs(q)), .0005, .0022, hang=True)
groom.paint((.70, .655, .62), splice=.30)
mop.write()
visage.write(flesh_weights)
cowl.write(plain * 1.1, np.median(cv.c[band * (1 - hat) > .9], 0), np.median(cv.c[(crown > .9) & (cv.facing[..., 1] < -.5)], 0))
body.f = body.f[~gone]
# The flattened scraps lie every which way: turn them all to face outwards.
out = unit((body.p - (-.0015, 0, .03)) * (1, 0, 1) + (0, .04, 0))
rough = (strand > .05) & (body.p[:, 1] > 1.17) & (body.p[:, 1] < 1.36) & ~jewel
inward = rough & ((body.n * out).sum(1) < .15)
body.n[inward] = unit(body.n - 2 * np.minimum((body.n * out).sum(1), 0)[:, None] * out + .5 * out)[inward]
side = (np.cross(body.p[body.f[:, 1]] - body.p[body.f[:, 0]], body.p[body.f[:, 2]] - body.p[body.f[:, 0]]) * out[body.f[:, 0]]).sum(1) < 0
wrong = rough[body.f].all(1) & side
body.f[wrong] = body.f[wrong][:, ::-1]
# Some scraps of the old hair are too small to have room in the painting; they borrow a spot of plain cloth.
at = np.clip((body.uv * cv.size).astype(int), 0, cv.size - 1)
blank = ~M[at[:, 1], at[:, 0]] & (body.p[:, 1] > 1.16) & (body.p[:, 1] < 1.36)
island = body.parts(np.arange(len(body.p)), np.ones(len(body.f), bool))
share = np.bincount(island, blank[body.f].mean(1)) / np.maximum(np.bincount(island), 1)
spot = np.argwhere((robe * torso > .99) & was_hair & (blur(robe, 6) > .99))
spot = spot[np.abs(cv.c[tuple(spot.T)] - plain).sum(1).argmin()]
body.uv[np.unique(body.f[share[island] > .3])] = (spot[::-1] + .5) / cv.size
pack(body, cv, [("eyes", "Head", logan_face.eyeballs()), ("earring", "Head", logan_dress.earring(visage)), ("rings-left", "LeftHand", rings["left"]), ("rings-right", "RightHand", rings["right"])], dict(logan_rings.MATERIALS, eye=dict(rough=.3, emit=(.14, .15, .24))))
