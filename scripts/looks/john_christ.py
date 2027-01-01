"""John Christ, Radiant Pontiff: white and crimson vestments, gold vine work and a sunburst halo. See build.mjs."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from workshop import *  # noqa: E402,F403

WHITE, RED, GOLD = (.90, .84, .74), (.46, .030, .065), np.array((.95, .68, .27))
THREAD = dict(metal=.45, rough=.38)

body = Body()
# The back of the skirt was partly tied to his hands, which folded it over whenever he raised them.
x, y, z = body.p.T
HANDS = "LeftHand", "RightHand", "LeftForeArm", "RightForeArm"
skirt_back = (y > .42) & (y < 1.02) & (z < .06) & (((np.abs(x) < .30) & (body.group(*HANDS) < .5)) | ((np.abs(x) < .18) & (z < -.03)))
body.release(skirt_back, *HANDS)
cv = Canvas(body)
X, Y, Z, L, Sa, H = cv.x, cv.y, cv.z, cv.light, cv.sat, cv.hue
A = np.abs(X)
head = cv.belongs("Head") > .5
hands = cv.belongs("LeftHand", "RightHand") > .5
arms = cv.belongs("LeftArm", "RightArm", "LeftForeArm", "RightForeArm", "LeftHand", "RightHand") > .5
legs = cv.belongs("LeftLeg", "RightLeg", "LeftFoot", "RightFoot", "LeftToe", "RightToe") > .5
front = cv.seen((0, 0, 1))[0]
torso = ~arms & ~head
middle = lambda y: np.interp(y, [.5, 1.0, 1.4], [.163, .128, .118])  # Where the stole hangs.

# --- Sort the old painting into materials. ---
boots = cv.mask & ((Y < .205) | ((Y < .235) & legs & (L < .62) & (np.hypot(A - .09, Z - .02) < .075)))
mitre = head & (Y > 1.515)
lappet = head & (Z < -.03) & (Sa < .33) & ((cv.facing[..., 2] < -.3) | (L > .82))  # Hangs from the mitre down his neck.
ribbon = head & (Z < -.03) & (Y > 1.40) & (Y < 1.535) & (H > 27) & (H < 60) & (Sa > .25)
face = head & (Y > 1.385) & (Y < 1.535) & ~mitre & ~lappet & ~ribbon & (Z > -.06)
fleshy = (H > 8) & (H < 30) & (Sa > .33) & (Sa < .75) & (L > .30)
skin = (face & fleshy) | (cv.mask & hands & fleshy & (Y < .93) & (L < .85))
hair = face & ~fleshy & (Sa < .30) & (Y > 1.383 + .4 * A) & (Z > -.035)
neck = cv.mask & (A < .024) & (Y > 1.350) & (Y < 1.42) & (Z > 0) & ~hair & (Sa > .25) & (L < .58)  # Bare skin between the points of his shirt.
skin |= neck
rest = cv.mask & ~boots & ~face & ~skin
red = rest & ~head & ((H > 335) | (H < 10)) & (Sa > .55)
belt = rest & ~arms & (Y > 1.005) & (Y < 1.125) & (L < .48) & (H > 10) & (H < 45) & (Sa > .45)
collar = (Y > 1.33) & (Y < 1.475) & ~arms
lining = collar & (Sa > .16) & (H > 20) & (H < 65) & (cv.facing[..., 0] * X + cv.facing[..., 2] * (Z + .02) < 0)
gold = rest & ~red & ~belt & (H > 20) & (H < 50) & (((Sa > .33) & (L > .42)) | ((Sa > .22) & (L > .16) & (L < .70) & collar) | lining | ribbon)
gold |= rest & ~red & ((X / .038) ** 2 + ((Y - 1.063) / .046) ** 2 < 1) & front & (L > .5)
red |= rest & ~gold & ~belt & (Sa > .6) & (L < .45) & ((H > 330) | (H < 16))
# Texels halfway between red and gold belong to one of them, not to the white cloth.
between = rest & ~red & ~gold & ~belt & (Sa > .33)
red |= between & ~head & ((H < 20) | (H > 330))
gold |= between & (H >= 20) & (H < 60)
girdle = gold & torso & (Y > 1.012) & (Y < 1.118) & (A > .03) & (L < .52)
belt, gold = belt | girdle, gold & ~girdle
# At the back of the yoke red runs into gold: give it a trim of even width, like the front.
yoke = (red | gold) & ~head & (A < .24) & (Z < -.005) & (Y > 1.17) & (Y < 1.40)
trim = Y < np.interp(A, [0, .10, .163, .233], [1.188, 1.212, 1.243, 1.321]) + .030
red, gold = np.where(yoke, ~trim, red), np.where(yoke, trim, gold)
# Stray gold that leaked from the sleeves onto the skirt.
gold &= ~(torso & (X < -.188) & (Y > .74) & (Y < .88))
# A whole cross on the mitre, where the old one was half rubbed out.
badge = mitre & front & (np.abs(X) < .045) & (Y > 1.545) & (Y < 1.66)
post, arm = np.abs(X - .001) < .0100, (np.abs(Y - 1.611) < .0090) & (np.abs(X - .001) < .036)
gold = np.where(badge, post | arm, gold)
gold |= mitre & front & post & (Y >= 1.66)
panel = rest & front & ~arms & (np.abs(A - middle(Y)) < .030) & (Y > .445) & (Y < .625) & (Z > .05)
cross = panel & cv.grown(panel & gold, 2, .1)
white = rest & ~red & ~gold & ~belt
red, belt, gold, white, boots, hair, mitre, cross = map(cv.soft, (red, belt, gold, white, boots, hair, mitre & white, cross))

# --- Cloth. ---
cv.heal(cross > .2, (red > .9) & panel, 6)
red, gold = np.maximum(red, cross), gold * (1 - cross)
cv.even(white, .85)
cv.even(red, .75, 30)
for m, tone, rough in ((white, WHITE, .72), (red, RED, .62), (belt, (.30, .12, .07), .5), (boots, (.24, .12, .08), .5)):
    cv.dye(m, tone, .40, 1.9, .9)
    cv.finish(m, rough)
cv.gild(gold, GOLD, .34, .5)
cv.grain(white + red, .05)
cv.dye(hair, (.80, .78, .74), .35, 2.0)

# --- Embroidery. The flat painted band at the hem gives way to vines on crimson. ---
robe = (white + gold) * torso
low = cv.hem(robe * (Y < .6))
skirt = robe * (Y < .9) * (Y > low - .005)
cv.layer(robe * (Y <= low - .005) * ramp(Y, .30, .28), (.20, .10, .07))  # Out of sight, next to the boots.
old = gold * torso * (Y < low + .11)
cv.dye(old, WHITE, .5, 1.5)
cv.finish(old, .72, 0)
band = skirt * ramp(Y - low, .100, .098)
cv.layer(band, RED)
cv.finish(band, .62)
cv.band("vine", low + .004, .092, .30, skirt, **THREAD)
for s in (1, -1):
    for i in range(4):
        y = .405 + .375 * (i + .5)
        cv.decal("vine", (s * middle(y), y), .375, red * torso, turn=90 + (4.2 * s if y < 1.02 else 0), depth=.04, lift=.0008, **THREAD)
cv.decal("cross", (0, .690), .400, white * torso, (0, 0, -1), depth=.06, **THREAD)
cv.decal("cross", (0, 1.335), .150, white, (0, 0, -1), depth=.05, **THREAD)
for s, elbow, wrist in ((1, vec(.23, 1.08, -.01), vec(.315, .84, .01)), (-1, vec(-.25, 1.10, -.04), vec(-.315, .84, .01))):
    cv.cuff("vine", elbow, wrist, .125, .050, .10, white * arms * (s * X > 0), RED, **THREAD)


def halo():
    """A sunburst behind the mitre."""
    mesh, gold, c = Mesh(), GOLD * 1.02, vec(.001, 1.545, -.135)
    a = np.arange(72) / 72 * TAU
    loop = lambda r: c + r * np.stack([np.sin(a), np.cos(a), 0 * a], 1)
    mesh.tube("gold", loop(.158), .0042, gold, 8, closed=True)
    mesh.tube("gold", loop(.140), .0020, gold * .9, 6, closed=True)
    mesh.tube("glow", loop(.149), .0024, (1, 1, 1), 6, closed=True)
    for i in range(32):
        q = i / 32 * TAU
        d, s = vec(np.sin(q), np.cos(q), 0), vec(np.cos(q), -np.sin(q), 0)
        reach, wide = ((.235, .0100), (.183, .0055), (.208, .0080), (.183, .0055))[i % 4]
        for z in (1, -1):
            mesh.add("gold", [c + d * .161 - s * wide, c + d * .161 + s * wide, c + d * reach, c + d * .172 + (0, 0, .0035 * z)],
                     [(0, 3, 2), (3, 1, 2), (0, 1, 3)][::z], gold * (1.0 if i % 2 else 1.08))
        if i % 4 == 0:
            mesh.ball("glow", c + d * (reach + .007), .0048, (1, 1, 1), 10, 7)
    return mesh


look = eyes(cv, {1: vec(.0240, 1.4858, 0), -1: vec(-.0310, 1.4878, 0)}, (.0215, .0090), (.30, .50, .68), .18, (.28, .15, .10))
pack(body, cv, [("eyes", "Head", look), ("halo", "Head", halo())],
     dict(gold=dict(rough=.28, metal=.55), glow=dict(rough=.3, color=(.75, .50, .16), emit=(.55, .32, .07))))
