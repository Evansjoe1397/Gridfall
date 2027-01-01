"""Obi Wan, Keeper of the Archive, while he meditates: a still figure dressed like obi_wan.py. See build.mjs."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from archive import *  # noqa: E402,F403

body = Body()
lowest, highest = body.p.min(0), body.p.max(0)
size = highest[1] - lowest[1]
middle = (lowest + highest) / 2
body.p = (body.p - (middle[0], lowest[1], middle[2])) * 1.7 / size  # As tall as the standing figure, like in the game.
cv = Canvas(body)
X, Y, Z, L, Sa, H = cv.x, cv.y, cv.z, cv.light, cv.sat, cv.hue
A = np.abs(X)
front = cv.seen((0, 0, 1), .02)[0]
head = (Y > 1.40) & (A < .2)
warm = (H > 5) & (H < 40)

# --- Sort the old painting into materials. ---
face = head & (A < .085) & (Z > -.16) & (Y < 1.60) & front & ((Sa > .30) | ((Y < 1.56) & (L < .50) & (Z < -.02)))
neck = cv.mask & (Y > 1.33) & (Y < 1.47) & (A < .07) & front & warm & (Sa > .30)
hands = cv.mask & (A > .22) & (Y > .88) & (Y < 1.02) & (Z > .08) & warm & (Sa > .33) & (L > .35)
skin = face | neck | hands
leather = cv.mask & ~skin & ~head & warm & (Sa > .27)
belt = leather & (Y > .88) & (Y < 1.07) & (A < .22)
strap = leather & (X > .08) & (X < .17) & (Y > .74) & (Y < .93) & (Z > .0)
boots = cv.mask & ~skin & (Y > .40) & (Y < .88) & (A < .26) & (Z > .08) & (Sa > .24) & (L < .45) & ~strap
trousers = cv.mask & (Y > .55) & (Y < .95) & (L < .22) & (Sa < .28) & (Z > -.05) & ~boots
tabard = cv.mask & (A < .098) & (Y > .36) & (Y < .90) & (Z > .02) & (Sa < .20) & (L > .28) & front & ~boots
tunic = cv.mask & ~skin & (A < .135) & (Y > 1.04) & (Y < 1.43) & front & (Sa < .10) & (L > .30)
pads = cv.mask & (A > .19) & (Y > 1.25) & (Y < 1.45) & ((L > .55) | (leather & (Z > -.25)))
buckle = cv.mask & (((X / .054) ** 2 + ((Y - .979) / .046) ** 2) < 1) & (Z > .03) & front
cloak = cv.mask & ~(skin | belt | strap | boots | trousers | tabard | tunic | pads | buckle)
# The pale hems down the coat and round the sleeves. Elsewhere the old painting has scratches of the same colour.
hems = (front & (A < .115) & (Y > 1.05) & (Y < 1.37)) | (front & (A > .18) & (Y < .74)) | ((A > .20) & (Z > -.06) & (Y > .74) & (Y < 1.05))
edges = cloak & hems & ~head & (Sa < .19) & (L > .48) & (L > blur(L * cv.mask, 26) / np.maximum(blur(cv.mask.astype(float), 26), .1) + .05)
edges &= cv.grown(edges, 4, .45)
belt, strap, boots, trousers, tabard, tunic, pads, buckle, cloak, edges = map(cv.soft, (belt, strap, boots, trousers, tabard, tunic, pads, buckle, cloak, edges))

rim = cloak * head * (Z > -.06) * hood_rim(cv, (cloak > .5) & head & cv.seen((0, 0, 1), .012)[0] & (Z > -.045))
edges = np.maximum(edges, rim)
tabrim = np.maximum(tabard * ramp(A, .060, .068), tabard * ramp(Y - (.385 + .75 * A), .030, .022))

# --- Cloth. ---
cv.calm(cloak, 30, .6)
cv.even(cloak * head, .95)
cv.even(cloak, .6, 30)
# This painting is darker than the standing figure's, hence the lighter tones.
CLOTH.update(cloak=(.385, .363, .352), tabard=(.60, .575, .56))
dress(cv, cloak=cloak, tunic=tunic, tabard=tabard * (1 - tabrim), belt=np.maximum(belt, strap), boots=boots, trousers=trousers)
cv.gild(pads, CLOTH["pads"], .45, .30)
cv.gild(edges * .9, TRIM, .42, .30)
cv.gild(buckle, TRIM, .32, .55)
inward = cv.facing[..., 0] * X + cv.facing[..., 1] * (Y - 1.5) + cv.facing[..., 2] * (Z + .15) < 0
cv.c *= (1 - .62 * cv.soft(head & (cloak > .5) & (Y > 1.42) & inward & (rim < .5)))[..., None]
cv.grain(cloak + tunic + tabard, .06)

# --- Embroidery. The coat hangs in panels of different lengths, so the band follows the edge below it. ---
around = np.arctan2(X, Z)
slot = ((around / TAU + .5) * 120).astype(int) % 120
coat = (cloak > .5) & (Y < .5)
low = np.full(120, np.nan)
for q in range(120):
    if (coat & (slot == q)).sum() > 30:
        low[q] = Y[coat & (slot == q)].min()
known = ~np.isnan(low)
low = np.interp(np.arange(120), np.nonzero(known)[0], low[known], period=120)
low = np.convolve(np.pad(low, 3, "wrap"), np.ones(7) / 7, "valid")
cv.band("runes", np.interp((around / TAU + .5) * 120 - .5, np.arange(120), low, period=120) + .034, .050, .36, cloak * (Y < .5), **THREAD)
cv.decal("seal", (0, .640), .330, cloak, (0, 0, -1), depth=.06, lift=.0006, **THREAD)
axis = vec(0, -.26, .97)
for s in (1, -1):
    wrist = vec(s * .35, .885, .03)
    near = np.linalg.norm(np.cross(cv.place - wrist, axis), axis=-1) < .16
    cv.cuff("runes", wrist - axis * .2, wrist, .100, .036, .11, cloak * near * (Y > .74), **THREAD)
cv.decal("runes-dark", (0, .64), .40, tabard * (1 - tabrim), turn=90, depth=.05, **THREAD)
cv.gild(tabrim * .9, TRIM, .42, .4)
pack(body, cv, [("buckle", None, clasp(vec(0, .979, np.nanmax(cv.surface(np.array([0, .01, -.01]), np.full(3, .979))))))], MATERIALS)
