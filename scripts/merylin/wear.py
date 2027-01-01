"""Merylin's wardrobe: starred coat, corset, mantle, armour, crooked hat and copper hair."""
import math

import numpy as np

import figure as F
import form
import sculpt as S
from form import CONE, CONE_R, CY, ELBOW, HEAD, HS, SHOULDER, WRIST, tilt
from kit import (BRASS, DARKBRASS, Caster, Cloth, Patch, between, chain, fold, frame, lerp, limb, pi, ramp, sag, solid_star,
                 spline, tassel, tau, torus, unit, vec, wheel)

torso = F.torso_weights


def coat_gap(t):
    """Half-angle of the open front, from the belt (t = 0) to the hem."""
    return .15 + .78 * ramp(t, .0, 1.0) ** 1.1


def coat(cloth):
    rows, cols = 26, 176
    tt, s = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing="ij")
    gap = coat_gap(tt)
    a = gap + s * (tau - 2 * gap)
    front = np.exp(-(np.minimum(a, tau - a) / 1.05) ** 2)
    low = .058 + .40 * front
    z = 1.345 - (1.345 - low) * tt
    rx, ry, shift = form.skirt_profile(z)
    t = np.clip((1.36 - z) / 1.32, 0, 1)
    around = s * tau  # Folds follow the weave, so no ridge cuts across the grid.
    ridge = fold(around, .6, 13)
    w = .012 + ridge * .050 * np.minimum(1, t * 6) * (.16 + .84 * t ** .9) + .020 * t ** 1.5 * np.sin(a * 4 + .6 + t * 2.5)
    w = w + .006 * ramp(tt, .80, 1) * np.sin(around * 21 + 2 * np.sin(around * 4))
    edge = np.minimum(s, 1 - s)
    roll = ramp(edge, .050, 0) * tt ** .8
    x, y = (rx + w) * np.sin(a), shift - (ry + w) * np.cos(a)
    x, y = x + np.sign(np.sin(a)) * .058 * roll, y - .034 * roll  # The cut edge turns back to show the sky.
    P = Patch(np.stack([x, y, z], -1), np.stack([0 * z, shift, z], -1))
    crease = np.clip(.45 - ridge * .5, 0, 1) * np.minimum(1, t * 4)
    uv = np.stack([s, 1 - tt], -1)
    P.grid(cloth["coat"], F.skirt_weights, uv=uv, tint=1 - .46 * crease[..., None] * vec(1, 1, .85))
    P.grid(cloth["sky"], F.skirt_weights, nv=14, off=-.007, uv=uv[np.linspace(0, rows - 1, 14).round().astype(int)] * (2.4, 1.2), inside=True)
    k = np.linspace(0, 1, 118)
    P.cord(cloth["brass"], k, 1, .0066, F.skirt_weights, off=-.003)
    for e in (0, 1):
        P.cord(cloth["brass"], e, np.linspace(.01, 1, 30), .0060, F.skirt_weights, off=-.003)


def tabard(cloth):
    """A narrow embroidered panel hangs from the belt between the open fronts."""
    v, u = np.meshgrid(np.linspace(0, 1, 26), np.linspace(-1, 1, 17), indexing="ij")
    z = 1.330 - .800 * v - .085 * v ** 8 * (1 - np.abs(u)) * 1.0
    half = .070 + .042 * v
    _, ry, shift = form.skirt_profile(z)
    x = half * u
    y = shift - np.minimum(ry * .90, .125 + .16 * v) - .022 + .055 * u ** 2 * (1 - .4 * v) + .006 * v * np.sin(u * 7 + v * 3)
    P = Patch(np.stack([x, y, z], -1), np.stack([0 * z, 0 * z + shift, z], -1))
    # Follow the front sway joints only.
    c = lambda p: F.blend(len(p), **{{"Hips": "Hips", "A": "Skirt0A", "B": "Skirt0B"}[k]: q for k, q in F.chain(p[:, 2], [("Hips", 1.24), ("A", .86), ("B", .50)]).items()})
    P.grid(cloth["velvet"], c, tile=.52, tint=(.62, .56, .92))
    P.grid(cloth["sky"], c, off=-.005, tile=.6, inside=True)
    t = np.linspace(0, 1, 50)
    for e, d in ((0, 1), (1, -1)):
        P.ribbon(cloth["ribbon"], e, t, .030, c, inward=(d, 0), off=.0028, repeat=.130)
        P.cord(cloth["brass"], e, t, .0040, c)
    P.ribbon(cloth["ribbon"], np.linspace(0, 1, 40), 1, .040, c, off=.0034, repeat=.130)
    P.cord(cloth["brass"], np.linspace(0, 1, 40), 1, .0046, c)
    spot = P.at(.5, .70, .006)
    fr = frame(P.normal(.5, .70))
    solid_star(cloth["brass"], spot, fr, .052, c, h=.008)
    torus(cloth["brass"], spot, fr, .060, .0030, c, 32, 4)
    for k, r in ((.44, .021), (.28, .014)):
        q = P.at(.5, k, .005)
        solid_star(cloth["brass"], q, frame(P.normal(.5, k)), r, c, h=.005)


def corset(cloth):
    cast = Caster(*form.torso_field(arms=False).mesh())
    n, m = 96, 17
    a = np.linspace(0, tau, n + 1)
    f, side, back = np.maximum(np.cos(a), 0), np.abs(np.sin(a)), np.maximum(-np.cos(a), 0)
    top = 1.622 + .036 * np.exp(-((side - .42) / .26) ** 2) * (np.cos(a) > 0) - .026 * f ** 10 + .060 * back
    low = 1.318 - .100 * f ** 7 - .030 * back ** 4
    v = np.linspace(0, 1, m)[:, None]
    z = top * (1 - v) + low * v
    R = cast.radial(np.broadcast_to(a, z.shape), z, CY)
    for _ in range(2):  # Boned cloth bridges the hollows.
        R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
        R[:, :-1] = (np.roll(R[:, :-1], 1, 1) + 2 * R[:, :-1] + np.roll(R[:, :-1], -1, 1)) / 4
        R[:, -1] = R[:, 0]
    R = R + .0145 + .0030 * np.abs(np.sin(a * 6)) ** .5
    P = Patch(np.stack([R * np.sin(a), CY - R * np.cos(a), z], -1), np.stack([0 * z, 0 * z + CY, z], -1))
    seam = np.abs(np.sin(a * 6)) ** .5
    P.grid(cloth["velvet"], torso, tile=.50, tint=np.broadcast_to((.70 + .32 * seam)[None, :, None] * vec(.92, .84, 1), P.P.shape))
    u = np.linspace(0, 1, 97)
    P.ribbon(cloth["ribbon"], u, 0, .030, torso, inward=(0, 1), off=.0026, repeat=.120)
    for v, r in ((0, .0054), (1, .0052)):
        P.cord(cloth["brass"], u, v, r, torso)
    for j in range(12):
        x = (j + .0) / 12
        if j:
            P.cord(cloth["brass"], x, np.linspace(.10, 1, 14), .0026, torso, off=.001, n=4)
    # A starred busk replaces the usual lacing.
    for s in (0, 1):
        t = np.linspace(.09, .97, 26)
        P.cord(cloth["brass"], s + (.020 if s == 0 else -.020) * (1 - .3 * t), t, .0030, torso, off=.001)
    for k in np.linspace(.17, .80, 5):
        q = P.at(0, k, .004)
        solid_star(cloth["brass"], q, frame(P.normal(0, k)), .0165, torso, h=.005)
    return P


def belts(cloth):
    a = np.linspace(-pi, pi, 81)
    v = np.linspace(0, 1, 5)[:, None]
    W = lambda p: F.blend(len(p), Hips=np.full(len(p), .75), Spine=np.full(len(p), .25))

    def spot(angle, z, out):
        rx, ry, cy = form.skirt_profile(z)
        return vec((rx + out) * math.sin(angle), cy - (ry + out) * math.cos(angle), z), unit(vec(math.sin(angle) / rx, -math.cos(angle) / ry, 0))

    for z0, lean, h, out in ((1.330, .004, .046, .018), (1.262, .030, .034, .022)):
        z = z0 + lean * np.sin(a)[None] - .010 * np.cos(a)[None] + h * (.5 - v)
        rx, ry, cy = form.skirt_profile(z)
        w = out + .007 * np.sin(pi * np.clip(v, .02, .98)) ** .4
        P = Patch(np.stack([(rx + w) * np.sin(a), cy - (ry + w) * np.cos(a), z], -1), np.stack([0 * z, cy, z], -1))
        P.grid(cloth["leather"], W, tint=(1.0, .86, .82), tile=.4)
        u = np.linspace(0, 1, 81)
        for e in (0, 1):
            P.cord(cloth["brass"], u, e, .0036, W, n=4)
        for k in np.linspace(0, 1, 27)[:-1]:
            cloth["brass"].ball(P.at(k, .5, .001), .0046, "Hips", 5, 3, BRASS)
    c, n = spot(0, 1.318, .034)
    wheel(cloth["brass"], c, n, .042, "Hips", gem=cloth["gem"])
    c2, n2 = spot(-.62, 1.235, .036)
    wheel(cloth["brass"], c2, n2, .028, "Hips")
    c3, _ = spot(-.66, 1.150, .052)
    chain(cloth["brass"], [c2 - (0, 0, .027), c3 + (0, 0, .014)], "Hips", .0085, .0019)
    tassel(cloth["brass"], c3, "Hips")
    for a1, z1, a2, z2, drop in ((.10, 1.290, 1.25, 1.288, .075), (.10, 1.285, .95, 1.280, .036)):
        t = np.linspace(0, 1, 36)
        path = np.array([spot(lerp(a1, a2, k), lerp(z1, z2, k) - drop * 4 * k * (1 - k), .034)[0] for k in t])
        chain(cloth["brass"], path, "Hips", .0082, .0018)
    c4, n4 = spot(1.25, 1.285, .032)
    wheel(cloth["brass"], c4, n4, .020, "Hips")


def mantle(cloth):
    """A short shoulder cape, open at the throat and pinned with two star medallions."""
    cast = Caster(*form.torso_field(puff=.018, k=.10).mesh())
    n, m = 121, 14
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)[:, None]
    gap = .60
    a = gap + u * (tau - 2 * gap)
    left = ramp(np.sin(a), .10, .60)  # Short on the armoured side.
    side, back, front = np.abs(np.sin(a)) ** 1.5, np.maximum(-np.cos(a), 0), np.maximum(np.cos(a), 0)
    top = np.radians(58 - 6 * back)
    end = np.radians(-14 * side * (1 - left) + 28 * left - 16 * back + 16 * front)
    e = top * (1 - v) + end * v
    aa = np.broadcast_to(a, e.shape)
    d = np.stack([np.cos(e) * np.sin(aa), -np.cos(e) * np.cos(aa), np.sin(e)], -1)
    o = vec(0, .010, 1.650)
    r = cast.ray(o, d)
    r = np.where(np.isfinite(r), r, np.nanmean(r))
    for _ in range(3):
        r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
    f = fold(aa, 1.3, 13)
    r = r + .010 + .012 * f * ramp(v, .10, .9) + .020 * ramp(v, .70, 1) * (1 - left)
    P = Patch(o + d * r[..., None], o)
    def torso(p):  # Where the cape lies on the arms, it goes with them.
        w = F.torso_weights(p)
        for name, s in (("RightArm", -1), ("LeftArm", 1)):
            k = ramp(p[:, 0] * s, .115, .235)[:, None]
            w = w * (1 - k)
            w[:, F.BONES.index(name)] += k[:, 0]
        return w
    dark = np.clip(.4 - .5 * f, 0, 1) * ramp(v, .05, .6)
    P.grid(cloth["velvet"], torso, tile=.52, tint=1 - .42 * dark[..., None])
    P.grid(cloth["sky"], torso, off=-.006, nu=61, nv=8, tile=.5, inside=True)
    k = np.linspace(0, 1, 121)
    P.ribbon(cloth["ribbon"], k, 1, .036, torso, off=.0032, repeat=.140)
    P.cord(cloth["brass"], k, 1, .0044, torso)
    t = np.linspace(0, 1, 18)
    for e0, dd in ((0, 1), (1, -1)):
        P.ribbon(cloth["ribbon"], e0, t, .026, torso, inward=(dd, 0), off=.0034, repeat=.100)
        P.cord(cloth["brass"], e0, t, .0040, torso)
    P.cord(cloth["velvet"], np.linspace(0, 1, 61), 0, .0100, torso, off=.002, n=6, tint=(.9, .85, 1))
    spots = []
    for uu in (.014, .986):
        c, nrm = P.at(uu, .34, .012), P.normal(uu, .34)
        wheel(cloth["brass"], c, nrm, .036, "Chest", gem=cloth["gem"])
        spots.append(c)
    mid = vec(0, spots[0][1] - .006, 1.700)
    hit = cast.ray(vec(0, .010, 1.700), vec(0, -1, 0))
    mid[1] = .010 - float(hit) + .010
    for s in spots:
        chain(cloth["brass"], sag(s + unit(mid - s) * .034, mid + (math.copysign(.005, s[0]), -.002, .006), .012, 20), "Chest", .0070, .0015)
    wheel(cloth["brass"], mid - (0, .004, .018), vec(0, -1, .30), .0190, "Chest")
    cloth["gem"].ball(mid - (0, .006, .050), (.0055, .0055, .0125), "Chest", 8, 6, (.55, .16, .95))


def plate(cloth, patch, W, tint=(1, 1, 1), rim=(1,), r=.0036, rivets=0):
    patch.grid(cloth["steel"], W, tint=tint, tile=.30)
    u = np.linspace(0, 1, patch.P.shape[1])
    for e in rim:
        patch.cord(cloth["brass"], u, e, r, W)
    for k in range(rivets):
        q = patch.at((k + .5) / rivets, .80, .001)
        cloth["brass"].ball(q, .0042, W, 5, 3, BRASS)


def armour(cloth):
    A, E, Wr = SHOULDER, ELBOW, WRIST
    sleeve = limb(A, E, [(0, .056), (.5, .052), (1.0, .046)], 24)
    sleeve.grid(cloth["leather"], "LeftArm", tint=(.42, .36, .60))
    # A domed cap over three sliding lames.
    c, axis = A + vec(.016, -.004, .008), unit(vec(.66, -.08, .75))
    fr = frame(axis, (0, -1, 0))
    a = np.linspace(0, tau, 57)
    rows = []
    for th in np.linspace(.02, 1.45, 15):
        flare = .018 * ramp(th, 1.15, 1.45)
        R = vec(.108, .118, .084) + flare
        ridge = 1 + .045 * np.exp(-(np.sin(a) / .16) ** 2) * math.sin(th)
        rows.append(c + np.stack([R[0] * math.sin(th) * np.cos(a) * ridge, R[1] * math.sin(th) * np.sin(a) * ridge, R[2] * math.cos(th) + 0 * a], -1) @ fr)
    cap = Patch(np.array(rows), c - axis * .05)
    Wp = lambda p: F.blend(len(p), LeftArm=np.full(len(p), .60), Chest=np.full(len(p), .40))
    plate(cloth, cap, Wp, r=.0050)
    u = np.linspace(0, 1, 57)
    cap.cord(cloth["brass"], u, .80, .0024, Wp, off=.001, n=5, tint=DARKBRASS)
    for k in range(18):
        cloth["brass"].ball(cap.at(k / 18, .91, .001), .0044, Wp, 5, 3, BRASS)
    # A star is chased into the crown of the pauldron.
    solid_star(cloth["brass"], c + axis * .086, fr, .066, Wp, h=.010)
    cloth["gem"].ball(c + axis * .096, .0125, Wp, 10, 6, (.55, .16, .95))
    for i, (t0, t1, r) in enumerate(((.22, .47, .084), (.39, .63, .075), (.56, .80, .067))):
        lame = limb(A, E, [(t0, r * .90), (t0 + (t1 - t0) * .35, r * .98), (t0 + (t1 - t0) * .75, r), (t1, r * 1.08)], 40)
        plate(cloth, lame, "LeftArm", tint=(.92 - .06 * i,) * 3, rivets=12)
    ax = unit(vec(.70, .62, .02))
    fr = frame(ax)
    a = np.linspace(0, tau, 41)
    rows = [E + np.stack([.058 * math.sin(th) * np.cos(a), .063 * math.sin(th) * np.sin(a), .060 * math.cos(th) + 0 * a + .012], -1) @ fr for th in np.linspace(.02, 1.70, 12)]
    Wc = lambda p: F.blend(len(p), LeftArm=np.full(len(p), .5), LeftForeArm=np.full(len(p), .5))
    plate(cloth, Patch(np.array(rows), E), Wc)
    solid_star(cloth["brass"], E + ax * .073, fr, .032, Wc, h=.007)
    vam = limb(E, Wr, [(.14, .058), (.20, .057), (.24, .0585), (.30, .056), (.55, .050), (.80, .0415), (.84, .0435), (.88, .0410)], 40, .94)
    plate(cloth, vam, "LeftForeArm", rim=(0, 1), r=.0040)
    u = np.linspace(0, 1, 41)
    for v in (.36, .80):
        vam.cord(cloth["brass"], u, v, .0030, "LeftForeArm", off=.001)
    for uu in (0, .25, .5, .75):
        vam.cord(cloth["brass"], uu, np.linspace(.40, .78, 12), .0022, "LeftForeArm", off=.0006, n=5, tint=DARKBRASS)
    for uu in (.125, .625):
        q = vam.at(uu, .56, .003)
        solid_star(cloth["brass"], q, frame(vam.normal(uu, .56), Wr - E), .028, "LeftForeArm", h=.005)
    cuff = limb(E, Wr, [(.84, .041), (.94, .042), (1.02, .050), (1.09, .061)], 48, .96, wave=lambda t, a: .05 * np.cos(a * 6) * ramp(t, .95, 1.09))
    plate(cloth, cuff, between(E, Wr, "LeftForeArm", "LeftHand", .97, .12), r=.0036)
    hp, hf = F.simplify(*S.gauntlet(), 5200)
    placed, w, _ = form.hand_weights(hp, "Left")
    cloth["steel"].add(placed, hf, w, np.stack([hp[:, 1] * 4 + hp[:, 0] * 3, hp[:, 2] * 4], -1), (.74, .75, .80))


def sleeve(cloth):
    """The sword arm: a fitted velvet sleeve opening into a bell lined with the night sky."""
    A, E, Wr = (q * (-1, 1, 1) for q in (SHOULDER, ELBOW, WRIST))
    d = unit(Wr - A)
    m, n = 24, 70
    a = np.linspace(0, tau, n + 1)
    down = np.cos(a) * .5 + .5
    t = np.linspace(0, 1, m)
    x = vec(0, 1.0, 0)
    y = np.cross(d, x)
    y = y if y[2] < 0 else -y
    rows, ref, creases, hangs = [], [], [], []
    for k in t:
        c = lerp(A - d * .020, E, k / .58) if k < .58 else lerp(E, lerp(E, Wr, .62), (k - .58) / .42)
        bell = float(ramp(k, .56, 1.0)) ** 1.2
        puff = .016 * math.sin(pi * min(1, k / .34)) ** .8 if k < .34 else 0
        gather = np.sin(a * 7 + 1.4 * np.sin(a * 2)) * (.0030 + .0085 * bell)
        r = .061 + puff - .009 * ramp(k, .1, .5) + .026 * bell + gather
        hang = .33 * bell * down ** 2.0
        ring = c + r[:, None] * (np.sin(a)[:, None] * x * (1 - .25 * bell * down[:, None]) + np.cos(a)[:, None] * y)
        ring = ring + np.stack([.08 * hang, .10 * hang, -hang * .97], -1)
        rows.append(ring)
        ref.append(np.broadcast_to(c - (0, 0, .5) * hang[:, None], ring.shape))
        creases.append(np.clip(.5 - gather / .020, 0, 1))
        hangs.append(hang)
    P = Patch(np.array(rows), np.array(ref))
    along, hang = np.repeat(t, n + 1), np.array(hangs).reshape(-1)
    s1, s2 = ramp(hang, .03, .15), ramp(hang, .16, .31)
    fore, shoulder = ramp(along, .50, .66), 1 - ramp(along, -.02, .14)
    w = F.blend(len(along), Chest=shoulder * .5, RightArm=(1 - fore) * (1 - shoulder * .5), RightForeArm=fore * (1 - s1),
                RightSleeve1=fore * s1 * (1 - s2), RightSleeve2=fore * s1 * s2)
    P.grid(cloth["velvet"], lambda p: w, tile=.48, tint=1 - .40 * np.array(creases)[..., None])
    P.grid(cloth["sky"], lambda p: w, off=-.007, tile=.45, inside=True)
    grid = w.reshape(m, n + 1, -1)
    end = lambda p: np.concatenate([grid[-1]] * (len(p) // (n + 1)))
    u = np.linspace(0, 1, n + 1)
    P.ribbon(cloth["ribbon"], u, 1, .040, end, off=.0034, repeat=.150)
    P.cord(cloth["brass"], u, 1, .0048, end)
    at = int(round(.58 * (m - 1)))
    P.cord(cloth["brass"], u, at / (m - 1), .0050, lambda p: grid[at], off=.001)
    # Laced leather bracer on the wrist.
    br = limb(E, Wr, [(.50, .0415), (.53, .0405), (.74, .0345), (.95, .0275), (1.02, .0285)], 32, .95)
    Wb = between(E, Wr, "RightForeArm", "RightHand", 1.0, .08)
    br.grid(cloth["leather"], Wb, tile=.2)
    for v in (0, .30, .72, 1):
        br.cord(cloth["brass"], np.linspace(0, 1, 33), v, .0030, Wb, off=.0006)
    q = br.at(.5, .5, .003)
    solid_star(cloth["brass"], q, frame(br.normal(.5, .5), Wr - E), .024, "RightForeArm", h=.005)


def hat(cloth):
    m, n = 44, 49
    C, r = spline(CONE, m), spline(np.array(CONE_R)[:, None], m)[:, 0]
    T = unit(np.gradient(C, axis=0))
    a, t = np.linspace(0, tau, n), np.linspace(0, 1, m)
    x, rows, dents = vec(0, -1, 0), [], []
    for i in range(m):
        x = unit(x - T[i] * x.dot(T[i]))
        y = np.cross(T[i], x)
        slump = .085 * math.sin(pi * min(1, t[i] * 1.12)) * np.sin(t[i] * 40 + 2.2 * np.sin(a + 1) + 1.2 * np.sin(2 * a))
        rr = r[i] * (1 + .08 * np.cos(a * 2) * (1 - t[i])) * (1 + slump + .05 * math.sin(pi * t[i]) * np.sin(a * 3 + t[i] * 9))
        rows.append(tilt(C[i] + (rr * np.cos(a))[:, None] * x + (rr * np.sin(a))[:, None] * y))
        dents.append(np.clip(-slump * 7, 0, .55))
    cone = Patch(np.array(rows), tilt(C)[:, None])
    at = np.repeat(t * (len(CONE) - 1), n)
    k1, k2 = ramp(at, 3.4, 5.2), ramp(at, 5.4, 7.0)
    w = F.blend(len(at), Head=1 - k1, HatTip1=k1 * (1 - k2), HatTip2=k1 * k2)
    cone.grid(cloth["velvet"], lambda p: w, tile=.50, tint=1 - np.array(dents)[..., None])
    u = np.linspace(0, 1, 65)
    cone.ribbon(cloth["ribbon"], u, .034, .052, "Head", inward=(0, 1), off=.0050, repeat=.190)
    for v in (.036, .112):
        cone.cord(cloth["brass"], u, v, .0046, "Head", off=.005)
    q = cone.at(.08, .074, .014)
    wheel(cloth["brass"], q, cone.normal(.08, .074), .044, "Head", gem=cloth["gem"])
    # A broad brim, cocked up at the front so the face stays visible, with the sky beneath.
    s, b = np.meshgrid(np.linspace(0, 1, 10), np.linspace(pi, 3 * pi, 97), indexing="ij")
    inner = CONE_R[0] * (1 + .08 * np.cos(b * 2)) * .985
    rad = inner + (.205 + .020 * np.cos(b * 2 + .5)) * s
    side = np.abs(np.sin(b))
    z = (-.075 * side ** 2 + .030 * np.cos(b)) * s ** 1.5 + (.018 * np.sin(b * 3 + .8) + .010 * np.sin(b * 5 + 2)) * s ** 1.4 + .022 * s ** 5
    P = Patch(tilt(np.stack([rad * np.sin(b), -rad * np.cos(b), z], -1)), tilt(np.zeros(3)) - (0, 0, .8))
    P.grid(cloth["velvet"], "Head", off=.004, tile=.50)
    P.grid(cloth["sky"], "Head", off=-.004, nu=65, nv=7, tile=.42, tint=(.85, .85, .9), inside=True)
    u = np.linspace(0, 1, 97)
    P.ribbon(cloth["ribbon"], u, 1, .034, "Head", off=.0075, repeat=.140)
    P.cord(cloth["brass"], u, 1, .0078, "Head", n=8)
    tip = tilt(C[-1])
    cloth["brass"].tube([tip + (0, 0, .020), tip - (0, 0, .006)], [.0125, .0090], "HatTip2", 10, BRASS)
    chain(cloth["brass"], [tip + (0, 0, .002), tip - (0, 0, .036)], "HatTip2", .0080, .0018)
    charm = tip - (0, 0, .068)
    solid_star(cloth["brass"], charm, frame((.25, -1, 0)), .046, "HatTip2", h=.010)
    cloth["gem"].ball(charm + unit(vec(.25, -1, 0)) * .008, .0085, "HatTip2", 8, 5, (.55, .16, .95))


def hair_weights(p):
    """Back hair follows one chain; the locks over each collarbone follow another."""
    z = p[:, 2]
    front = ramp(p[:, 1], .035, -.045)
    out = {k: v * (1 - front) for k, v in F.chain(z, [("Head", 2.02), ("Hair1", 1.86), ("Hair2", 1.62), ("Hair3", 1.36)]).items()}
    lock = F.chain(z, [("Head", 1.99), ("1", 1.84), ("2", 1.60)])
    left = ramp(p[:, 0], -.02, .02)
    out["Head"] = out["Head"] + lock["Head"] * front
    for part in "12":
        out[f"LeftBraid{part}"], out[f"RightBraid{part}"] = lock[part] * front * left, lock[part] * front * (1 - left)
    return F.blend(len(p), **out)


def hair(cloth):
    clothed = Caster(*form.torso_field(puff=.034, k=.10).mesh())
    ga, gz = np.linspace(-pi, pi, 73), np.linspace(1.14, 1.86, 40)
    table = clothed.radial(*np.meshgrid(ga, gz), CY)
    table = np.minimum(np.where(np.isfinite(table), table, .10), .182)  # Never out along the arm.

    def reach(a, z):
        x, y = ((a + pi) % tau) / tau * 72, np.clip((z - 1.14) / .72, 0, 1) * 39
        i, j = min(int(x), 71), min(int(y), 38)
        s, t = x - i, y - j
        return (table[j, i] * (1 - s) + table[j, i + 1] * s) * (1 - t) + (table[j + 1, i] * (1 - s) + table[j + 1, i + 1] * s) * t

    # Scalp below the hat, open at the face.
    rows = []
    for z in np.linspace(2.235, 1.965, 14):
        k = ramp(z, 2.02, 1.965)
        o = .66 + .62 * ramp(z, 2.200, 2.155)
        rows.append([vec((.116 - .040 * k) * math.sin(b), .020 - (.136 - .040 * k) * math.cos(b), z) for b in np.linspace(o, tau - o, 48)])
    cloth["hair"].grid(rows, "Head", tint=(.42, .36, .36))
    rng = np.random.default_rng(17)
    locks = []

    def lock(p0, p1, layer, width, end, seed, curl=1.0, sides=5, steps=50, flat=.46):
        r = np.random.default_rng(seed)
        s = 1 if p0 >= 0 else -1
        z, t = np.linspace(2.225, end, steps), np.linspace(0, 1, steps)
        # Neighbours share a wave, so the mass reads as curls rather than separate cords.
        phase = 2.4 * math.sin(p0 * 2.3 + s) + layer * 1.3 + r.normal(0, .30)
        length = r.uniform(.255, .300)
        P = []
        for zz in z:
            down = ramp(zz, 2.185, 2.085)
            a = abs(p0) + (max(abs(p0), 1.16) - abs(p0)) * down  # Sweep off the face.
            a = lerp(a, abs(p1), ramp(zz, 2.03, 1.72))
            hx, hy = .1135 + .008 * layer + .010 * down, .1370 + .008 * layer + .004 * down
            tuck = 1 - .26 * ramp(zz, 2.135, 2.180) * ramp(a, .85, 1.35)  # Gathered inside the hat behind the temples, clear of its band.
            crown = vec(s * hx * tuck * math.sin(a), .018 - hy * tuck * math.cos(a), zz)
            rr = reach(s * a, zz) + .016 + .016 * layer + .026 * math.exp(-((zz - 1.83) / .13) ** 2) * (1 + .4 * layer)
            drop = vec(s * rr * math.sin(a), CY - rr * math.cos(a), zz)
            P.append(lerp(crown, drop, float(ramp(zz, 1.99, 1.82))))
        P = np.array(P)
        for _ in range(2):
            P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        T = unit(np.gradient(P, axis=0))
        O = unit(P * (1, 1, 0) - (0, .015, 0))
        O = unit(O - T * (O * T).sum(-1, keepdims=True))
        side = np.cross(T, O)
        amp = curl * (.003 + .034 * ramp(t, .10, .85))
        w = phase + (2.225 - z) / length * tau * (1 + .10 * np.sin(t * 5 + phase))
        P = P + side * (amp * np.sin(w))[:, None] + O * (amp * .50 * (1 + np.cos(w)))[:, None]
        rad = width * np.minimum(1, .50 + t * 3) * (1 - ramp(t, .52, 1.0) * .95) * (1 + .12 * np.sin(w * 2))
        start = cloth["hair"].n
        T = np.gradient(P, axis=0)
        cloth["hair"].tube(P, rad, hair_weights(P), sides, (1, 1, 1), flat, np.cross(T, O), 1.6)
        rings = (cloth["hair"].n - start) // steps
        tone = r.uniform(.72, 1.10) * (.62 + .30 * ramp(t, 0, .30) + .22 * ramp(t, .5, 1))
        warm = np.stack([tone, tone * (.96 + .16 * ramp(t, .4, 1)), tone], -1)
        cloth["hair"].tint[-1][:] = np.repeat(warm, rings, 0)
        locks.append((p0, layer, P, rad, flat))

    seed = 100
    for layer, count, width, front, back in ((-.3, 13, .0360, 1.52, 1.27), (.6, 11, .0300, 1.56, 1.31), (1.4, 8, .0210, 1.60, 1.36)):
        for i in range(count):
            for s in (-1, 1):
                seed += 1
                q = (i + .5 * (int(layer * 2) % 2) + rng.uniform(-.2, .2)) / (count - .5)
                p0 = .16 + (pi - .20) * min(1, max(0, q))
                forward = p0 < 1.25
                p1 = .62 + .40 * (p0 / 1.25) if forward else lerp(2.08, pi - .06, (p0 - 1.25) / (pi - 1.25))
                end = (front + .06 * p0 if forward else back) + .10 * rng.random()
                lock(s * p0, s * p1, layer, width * rng.uniform(.85, 1.2), end, seed, rng.uniform(.8, 1.3))
    for i in range(24):
        s = 1 if i % 2 else -1
        p0 = rng.uniform(.35, 3.05)
        p1 = .60 + .5 * (p0 / 1.25) if p0 < 1.25 else lerp(2.0, pi - .05, (p0 - 1.25) / (pi - 1.25))
        lock(s * p0, s * p1, rng.uniform(1.4, 2.1), .0068, rng.uniform(1.24, 1.42) + (.25 if p0 < 1.25 else 0), 400 + i, rng.uniform(.8, 1.2), 3, 40, .8)
    # Two loose tendrils frame the face.
    for s in (-1, 1):
        P = spline([vec(s * .062, -.128, 2.178), vec(s * .098, -.128, 2.120), vec(s * .106, -.120, 2.050), vec(s * .096, -.126, 1.985), vec(s * .112, -.122, 1.925), vec(s * .098, -.134, 1.880)], 22)
        t = np.linspace(0, 1, 22)
        cloth["hair"].tube(P, .0125 * np.minimum(1, .45 + 3 * t) * (1 - .92 * ramp(t, .45, 1)), "Head", 6, (.98, 1.0, .95), .5, (0, 1, .2), 1.2)
    greys(cloth, locks)


def greys(cloth, locks):
    """A few silver strings lying along the outer locks. They only add to the copper hair: no lock moves or changes colour."""
    r = np.random.default_rng(41)
    outer = [k for k in locks if k[1] > 1 and k[3].max() > .012]
    for index, places in GREYS:
        _, _, P, rad, flat = outer[index]
        T = unit(np.gradient(P, axis=0))
        O = unit(P * (1, 1, 0) - (0, .015, 0))
        O = unit(O - T * (O * T).sum(-1, keepdims=True))
        side = np.cross(T, O)
        for k, place in enumerate(places):
            a, b = int(r.integers(5, 14)), int(r.integers(37, 48))
            t = np.linspace(0, 1, b - a)
            x = place + .09 * np.sin(t * r.uniform(5, 9) + r.uniform(0, tau))
            x = np.clip(x, -.74, .78)
            lift = flat * np.interp(x, (-.81, .31, 1), (.588, .951, 0))  # The locks are five-sided; this is their outer face.
            Q = P[a:b] + side[a:b] * (rad[a:b] * x)[:, None] + O[a:b] * (rad[a:b] * lift)[:, None]
            thick = (r.uniform(.0020, .0034) * np.minimum(1, .2 + 5 * t) * (1 - .8 * ramp(t, .55, 1)))[:, None]
            # A low ridge with its edges sunk into the lock.
            rows = np.stack([Q - side[a:b] * thick - O[a:b] * .0006, Q + O[a:b] * (thick * .62 + .0003), Q + side[a:b] * thick - O[a:b] * .0006], 1)
            u, v = np.meshgrid(np.linspace(.1, .4, 3) + .31 * k, t * 1.4)
            cloth["silver"].grid(rows, np.repeat(hair_weights(Q), 3, 0), np.stack([u, v], -1), np.array((1, 1, 1)) * r.uniform(.80, 1))


# Which outer locks carry grey (they alternate right and left, from the parting to the nape), and where across each lock.
# About a twentieth of the hair that shows; keep it under a tenth.
GREYS = ((0, (-.5,)), (1, (.5,)), (3, (.15, .6)), (4, (.2, .6)), (5, (-.3,)), (6, (-.5, .1, .55)), (7, (-.55, .05)), (8, (.3,)),
         (9, (-.25, .25)), (10, (.2,)), (12, (.5,)), (13, (0,)), (14, (.2,)), (15, (-.4, .2)))


def build():
    form.build_joints()
    F.BONES[:] = F.JOINTS
    names = ("skin", "eyewhite", "iris", "lash", "hair", "coat", "velvet", "sky", "ribbon", "leather", "steel", "brass", "gem", "silver")
    cloth = {k: Cloth() for k in names}
    form.head(cloth)
    form.body(cloth)
    form.legs(cloth)
    corset(cloth)
    for part in (coat, tabard, belts, mantle, armour, sleeve, hat, hair):
        part(cloth)
    return cloth
