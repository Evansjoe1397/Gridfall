"""Generate the raw GLB for public/models/wreckna-tomb.glb.

blender -b --factory-startup -P scripts/wreckna/tomb.py -- RAW.glb [--draft] [--only=Yard]
node scripts/kazka/compress.mjs RAW.glb public/models/wreckna-tomb.glb
TombCoffin, TombLid (its origin is the hinge), TombEarth and TombSoul, the skull that travels between coffins.
TombCoffin1..3, TombLid1..3 and TombRubble1..3 are the damaged Tombs from ruin.py. Yard* objects are the fence and
decorations of grouped Tombs from graveyard.py. Everything shares one set of textures.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).parent
sys.path[:0] = [str(HERE), str(HERE.parent / "kazka")]
import build as B  # noqa: E402  (clears the scene)
import fabric as P  # noqa: E402
import figure as K  # noqa: E402
import graveyard as G  # noqa: E402
import lich as L  # noqa: E402
import make as M  # noqa: E402
import ruin as R  # noqa: E402
import skull as S  # noqa: E402

pi, tau = math.pi, 2 * math.pi
K.BONES[:] = ["Still"]
OUTLINE = np.array([(-.27, .16), (.27, .16), (.50, 1.64), (.30, 2.26), (-.30, 2.26), (-.50, 1.64)])
HINGE = np.array((-.50, -.15, 0))
BRONZE, IRON, GOLD = np.array(L.BRONZE), np.array(L.IRON) * 1.3, np.array((.80, .60, .33))


def ebony():
    """Dark grave timber: staggered planks, long grain and pale rot at the foot."""
    h, w = 1024, 512
    y, x = np.mgrid[0:h, 0:w]
    plank = (x // 86) % 6
    seam = np.minimum(x % 86, 86 - x % 86)
    r = np.random.default_rng(4)
    tone = r.uniform(.72, 1.18, 6)[plank]
    warp = 9 * P.noise(h, w, 5, 81) + 3 * P.noise(h, w, 13, 82)
    lines = P.noise(8, w, 150, 83)[0]
    grain = lines[(x + warp * 4 + plank * 37).astype(int) % w] * .6 + P.noise(h, w, 70, 84) * .4
    c = np.array((.235, .165, .235)) * (tone * (.62 + .75 * grain))[..., None]
    moss = np.clip((P.grime(h, w, 85) - .42) * 2.4, 0, 1) * np.clip((.36 - y / h) / .36, 0, 1)
    c = c * (1 - moss[..., None] * .7) + np.array((.20, .235, .20)) * moss[..., None] * .7
    groove = np.clip(1 - seam / 3.2, 0, 1)
    return np.clip(c * (1 - .75 * groove)[..., None], 0, 1), grain * .5 - groove * 1.6


def soil():
    n = 512
    g = P.noise(n, n, 60, 91) * .5 + P.noise(n, n, 150, 92) * .3 + P.noise(n, n, 12, 93) * .2
    pebble = np.clip(P.noise(n, n, 44, 94) - .72, 0, 1) * 3.2
    return np.clip(np.array((.30, .215, .155)) * (.45 + 1.0 * g)[..., None] + pebble[..., None] * np.array((.22, .21, .20)), 0, 1), g + pebble


def inset(amount, points=OUTLINE):
    out = []
    n = len(points)
    for i in range(n):
        a, b, c = points[i - 1], points[i], points[(i + 1) % n]
        d0, d1 = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        n0, n1 = np.array((-d0[1], d0[0])), np.array((-d1[1], d1[0]))
        out.append(b + (n0 + n1) / (1 + n0.dot(n1)) * amount)
    return np.array(out)


def loop(amount, parts=7):
    q = inset(amount)
    return np.concatenate([[q[i] + (q[(i + 1) % 6] - q[i]) * t for t in np.arange(parts) / parts] for i in range(6)])


def at(points, y):
    return np.stack([points[:, 0], np.full(len(points), y), points[:, 1]], -1)


def wall(mesh, a, ya, b, yb, tint=(1, 1, 1), steps=2, flip=False):
    """Skin between two outlines, with corners kept crisp by the edge texture."""
    A, C = at(loop(a), ya), at(loop(b), yb)
    rows = [A + (C - A) * t for t in np.linspace(0, 1, steps + 1)]
    uv = np.array([np.stack([np.append(r[:, 1], r[0, 1]) * 1.1 + .3, np.append(r[:, 2], r[0, 2]) * .42], -1) for r in rows])
    if abs(ya - yb) < .02:  # Faces seen from the front take planks across x.
        uv = np.array([np.stack([np.append(r[:, 0], r[0, 0]) * 1.1 + .5, np.append(r[:, 2], r[0, 2]) * .42], -1) for r in rows])
    mesh.grid(rows, "Still", uv, tint, closed=True, flip=flip)


def panel(mesh, amount, y, tint=(1, 1, 1), flip=False):
    """Closed face as nested loops, so contact shading has vertices to live on."""
    q, c = at(loop(amount), y), np.array((0, y, 1.30))
    rows = [c + (q - c) * t for t in (1, .85, .65, .42, .2, .02)]
    uv = np.array([np.stack([np.append(r[:, 0], r[0, 0]) * 1.1 + .5, np.append(r[:, 2], r[0, 2]) * .42], -1) for r in rows])
    mesh.grid(rows, "Still", uv, tint, closed=True, flip=flip)


def frame(mesh, amount, y, r, tint, n=7):
    q = at(inset(amount), y)
    fine = []
    for i in range(6):
        a, b = q[i], q[(i + 1) % 6]
        fine += [a + (b - a) * t for t in (.03, .5, .97)]
    mesh.tube(fine + fine[:1], r, "Still", n, tint)


def rivets(mesh, amount, y, tint, r=.014, count=4):
    q = inset(amount)
    for i in range(6):
        for t in (np.arange(count) + .5) / count:
            p = q[i] + (q[(i + 1) % 6] - q[i]) * t
            mesh.ball((p[0], y, p[1]), (r, r * .8, r), "Still", 6, 3, tint)


def coffin():
    c = {k: K.Mesh() for k in ("wood", "metal", "bone", "shroud", "soul")}
    wall(c["wood"], 0, .27, 0, -.13, steps=5, flip=True)
    wall(c["wood"], 0, -.13, .065, -.13, (.8, .8, .8), 1, flip=True)
    wall(c["wood"], .065, -.13, .065, .20, (.35, .32, .42), 3, flip=True)
    panel(c["wood"], 0, .27, flip=False)
    for amount, y, r in ((-.004, -.135, .020), (-.004, .275, .022)):
        frame(c["metal"], amount, y, r, BRONZE)
    # Iron straps around the body.
    for z in (.62, 1.42, 1.98):
        half = np.interp(z, (.16, 1.64, 2.26), (.27, .50, .30))
        path = [(-half - .012, -.13, z), (-half - .016, .06, z), (-half - .012, .285, z), (0, .292, z), (half + .012, .285, z), (half + .016, .06, z), (half + .012, -.13, z)]
        c["metal"].tube(path, .036, "Still", 6, IRON, .30, (0, 0, 1.0))
        for s in (-1, 1):
            for y in (-.07, .06, .20):
                c["metal"].ball((s * (half + .024), y, z), (.012, .015, .015), "Still", 6, 3, BRONZE * 1.3)
    # Ring handles hang from the jaws of small skulls.
    for s in (-1, 1):
        x = s * np.interp(1.12, (.16, 1.64), (.27, .50))
        L.mini_skull(c, (x + s * .035, .05, 1.16), .070, "Still", (.90, .84, .72))
        c["metal"].tube([(x + s * (.055 + .012 * math.cos(a)), .05 + .085 * math.sin(a), 1.04 - .085 * math.cos(a)) for a in np.linspace(0, tau, 21)], .0125, "Still", 7, BRONZE * 1.2)
    # Crest of black thorns.
    for x, length, lean in ((-.24, .16, -.35), (-.12, .22, -.15), (0, .32, 0), (.12, .22, .15), (.24, .16, .35)):
        L.horn(c["metal"], (x, .06, 2.25), (lean, 0, 1), (0, 0, 0), length, .036, "Still", IRON * 1.2, 0)
    # The back carries a cross and a burning mark.
    c["metal"].tube([(0, .30, .62), (0, .30, 2.02)], .045, "Still", 6, BRONZE, .45, (1.0, 0, 0))
    c["metal"].tube([(-.27, .30, 1.66), (.27, .30, 1.66)], .045, "Still", 6, BRONZE, .45, (0, 0, 1.0))
    c["soul"].ball((0, .325, 1.66), (.050, .022, .070), "Still", 8, 5)
    # A shaft of cold light fills the open coffin; brighter toward the heart.
    q = at(loop(.070), .19)
    heart = np.array((0, .19, 1.45))
    rows = [heart + (q - heart) * t for t in np.linspace(1, .0005, 9)]
    glow = np.array([[np.array((.05, .10, .24)) * (1 - t) + np.array((.62, .95, 1.15)) * t] * len(q) for t in np.linspace(0, 1, 9) ** 1.6])
    c["soul"].grid(rows, "Still", tint=glow, closed=True, flip=False)
    return c


def lid(detail=1.0):
    c = {k: K.Mesh() for k in ("wood", "metal", "bone", "shroud", "soul")}
    wall(c["wood"], -.012, -.150, -.012, -.215, flip=True)
    panel(c["wood"], -.012, -.150, (.5, .5, .5), flip=False)
    wall(c["wood"], -.012, -.215, .085, -.215, steps=1, flip=True)
    wall(c["wood"], .085, -.215, .100, -.190, (.55, .55, .55), 1, flip=True)
    panel(c["wood"], .100, -.190, (.92, .80, 1.0), flip=True)
    frame(c["metal"], -.008, -.212, .021, BRONZE)
    frame(c["metal"], .088, -.216, .013, GOLD)
    rivets(c["metal"], .040, -.222, BRONZE * 1.35)
    # A skeleton lies in relief with its hands crossed over a soul gem.
    p, f = K.simplify(*S.cranium(), 4200 * detail)
    head, k = np.array((0, -.235, 1.830)), 1.06
    c["bone"].add(head + k * p, f, "Still", L.bone_uv(p, 3), (1, .97, .92))
    p, f = K.simplify(*S.jaw(), 1500 * detail)
    c["bone"].add(head + k * p, f, "Still", L.bone_uv(p, 3), (.94, .90, .84))
    for a, b, r, _ in S.teeth():
        c["bone"].tube([head + k * np.array(a), head + k * np.array(b)], [r * k, r * k * .5], "Still", 5, (1.0, .88, .66), .8, (1.0, 0, 0))
    for s in (-1, 1):
        eye = head + k * S.EYE * (s, 1, 1)
        c["soul"].ball(eye + (0, .004, .002), (.022, .014, .013), "Still", 10, 5)
    for i in range(5):
        z, rx = 1.560 - i * .066, (.150, .172, .176, .164, .140)[i]
        for s in (-1, 1):
            a = np.linspace(.35, pi - .10, 9)
            c["bone"].tube(np.stack([s * rx * np.sin(a), -.190 - .075 * np.sin(a / 2) ** 2 - .030 * np.sin(a), z + .025 * np.sin(a) - .050 * a / pi], -1), np.linspace(.013, .011, 9), "Still", 6, (.94, .90, .82))
    c["bone"].tube([(0, -.268, 1.570), (0, -.285, 1.42), (0, -.270, 1.250)], [.024, .020, .010], "Still", 8, (.95, .91, .84), .5, (1.0, 0, 0))
    hp, hf = K.simplify(*S.hand(), 1700 * detail)
    for s in (-1, 1):
        shoulder, elbow, wrist = np.array((s * .215, -.215, 1.560)), np.array((s * .262, -.235, 1.215)), np.array((s * .070, -.300, 1.165))
        for a, b, r in ((shoulder, elbow, .024), (elbow, wrist, .020)):
            L.shaft(c, a, b, r, r * .62, r, "Still", 8)
        c["bone"].ball(elbow, (.026,) * 3, "Still", 8, 5)
        # Fingers reach across the body, palms pressed to the chest.
        d = np.array((-s * .82, 0, .57))
        out = np.array((0, -1.0, 0))
        side = np.cross(d, out)
        q = wrist + .72 * (hp[:, :1] * out + hp[:, 1:2] * side * s + -hp[:, 2:3] * d)
        c["bone"].add(q, hf if s < 0 else [r[::-1] for r in hf], "Still", L.bone_uv(hp, 2.4), (.97, .92, .84))
    gem = np.array((0, -.335, 1.255))
    c["soul"].ball(gem, (.036, .022, .050), "Still", 8, 5)
    # Burning runes below the hands.
    for i, rune in enumerate((3, 6, 0)):
        o, size = np.array((0, -.198, .96 - i * .235)), .165 - .022 * i
        for stroke in P.RUNES[rune]:
            c["soul"].tube([o + ((x - 1) * size / 4, 0, (z - 2) * size / 4) for x, z in stroke], .0065, "Still", 5)
        c["metal"].tube([o + (dx * size * .52, -.002, dz * size * .74) for dx, dz in ((0, 1), (1, 0), (0, -1), (-1, 0), (0, 1))], .0065, "Still", 5, GOLD)
    # Hinge barrels.
    for z in (.95, 1.50):
        x = -np.interp(z, (.16, 1.64), (.27, .50)) - .012
        c["metal"].tube([(x, -.165, z - .07), (x, -.165, z + .07)], .024, "Still", 9, IRON)
    # The relief stops inside the timber, so nothing shows when the lid stands open.
    c["bone"].p = [np.stack([p[:, 0], np.minimum(p[:, 1], -.165), p[:, 2]], -1) for p in c["bone"].p]
    return c


def shift(mesh, offset):
    mesh.p = [p + offset for p in mesh.p]
    return mesh


def clod(mesh, c, r, seed, tint, key=(1, 1, 1)):
    """Lumpy rock from a displaced ball."""
    rng = np.random.default_rng(seed)
    d = rng.normal(size=(5, 3))
    n, steps = 9, 6
    rows = []
    for l in np.linspace(-pi / 2 * .97, pi / 2 * .97, steps + 1):
        row = []
        for j in range(n):
            u = np.array((math.cos(l) * math.cos(tau * j / n), math.cos(l) * math.sin(tau * j / n), math.sin(l)))
            k = 1 + .16 * sum(math.sin(float(q @ u) * 2.4 + i) for i, q in enumerate(d)) / 1.6
            row.append(np.asarray(c) + u * r * k * key)
        rows.append(row)
    mesh.grid(rows, "Still", tint=tint, closed=True, cap=True)


def earth():
    c = {k: K.Mesh() for k in ("soil", "stone", "bone", "shroud")}
    rng = np.random.default_rng(12)
    # Heaped soil, open in the middle where the coffin stands.
    rings, n = 9, 60
    rows, uv = [], []
    a = np.linspace(0, tau, n + 1)[:-1]
    lump = lambda q, s: .5 + .25 * np.sin(q * 3 + s) + .15 * np.sin(q * 7 - s * 2) + .10 * np.sin(q * 13 + s)
    for i, t in enumerate(np.linspace(0, 1, rings)):
        r = .16 + (.60 + .15 * lump(a, 1)) * t
        z = .215 * (1 - t) ** .55 * (.65 + .55 * lump(a, 3 + i * .35)) * min(1, .72 + t) - .004
        rows.append(np.stack([r * np.cos(a), r * .86 * np.sin(a) - .01, np.maximum(z, -.004)], -1))
        q = np.append(a, tau)
        rr = np.append(r, r[0])
        uv.append(np.stack([rr * np.cos(q) * 1.1, rr * np.sin(q) * 1.1], -1))
    c["soil"].grid(rows, "Still", np.array(uv), (1, 1, 1), closed=True, flip=True)
    for i in range(34):
        b, r = rng.uniform(0, tau), rng.uniform(.42, .80)
        size = rng.uniform(.022, .070) * (1.15 - .5 * (r - .42))
        clod(c["soil"], (r * math.cos(b), r * .88 * math.sin(b), .10 * (1 - (r - .42) / .40) + size * .4), size, i, tuple(np.array((1, 1, 1)) * rng.uniform(.75, 1.25)), (1, 1, .8))
    # Flagstones thrown up and leaning on the coffin.
    for i in range(9):
        b = tau * (i + .3 * rng.normal()) / 9
        r, w, d, h = rng.uniform(.60, .72), rng.uniform(.13, .20), rng.uniform(.10, .15), .036
        out = np.array((math.cos(b), math.sin(b), 0))
        tilt = rng.uniform(.35, .85)
        up = np.array((out[0] * math.sin(tilt), out[1] * math.sin(tilt), math.cos(tilt)))
        side = np.array((-out[1], out[0], 0))
        run = np.cross(side, up)
        centre = out * r * np.array((1, .90, 0)) + np.array((0, 0, .060 + d * .45 * math.sin(tilt)))
        k = rng.uniform(.6, 1.0, 4)
        corner = [centre + side * w * sx * k[j] + run * d * sy * k[j] for j, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1)))]
        tone = tuple(np.array((.50, .50, .56)) * rng.uniform(.75, 1.15))
        # Bevelled box as five loops.
        q = np.array(corner)
        mid = q.mean(0)
        inner = mid + (q - mid) * .90
        slab = np.array([inner - up * h, q - up * h * .7, q + up * h * .7, inner + up * h])
        wrap = np.concatenate([slab, slab[:, :1]], 1)
        c["stone"].grid(slab, "Still", np.stack([wrap[..., 0] * 1.4 + i * .3, wrap[..., 1] * 1.4 + wrap[..., 2]], -1), tone, closed=True, cap=True)
    # Someone else's bones came up with it.
    L.mini_skull(c, (.50, -.42, .135), .085, "Still", (.88, .81, .67))
    L.shaft(c, (-.62, -.36, .075), (-.36, -.52, .105), .024, .014, .022, "Still", 8, (.88, .82, .70))
    L.shaft(c, (.30, .56, .085), (.55, .48, .070), .020, .012, .019, "Still", 8, (.84, .78, .66))
    return c


def soul():
    """His own skull with the jaw thrown open, centred on the origin."""
    c = {"soul": K.Mesh()}
    k = 1.35
    p, f = K.simplify(*S.cranium(), 3200)
    c["soul"].add(k * p, f, "Still")
    p, f = K.simplify(*S.jaw(), 1300)
    hinge, a = np.array((0, .018, -.034)), .52
    q = p - hinge
    p = hinge + np.stack([q[:, 0], q[:, 1] * math.cos(a) - q[:, 2] * math.sin(a), q[:, 1] * math.sin(a) + q[:, 2] * math.cos(a)], -1)
    c["soul"].add(k * p, f, "Still")
    for a, b, r, lower in S.teeth():
        if not lower:
            c["soul"].tube([k * np.array(a), k * np.array(b)], [r * k, r * k * .4], "Still", 5)
    return c


ONLY = next((a[7:] for a in sys.argv if a.startswith("--only=")), "")  # Quick previews of some objects.


def dress(name, parts, mats, tree_faces):
    parts = {k: m for k, m in parts.items() if m.n}
    names = list(parts)
    stack = lambda key: np.concatenate([np.concatenate(getattr(m, key)) for m in parts.values()])
    points, uvs, tints = stack("p"), stack("uv"), stack("tint")
    kind = np.concatenate([np.full(m.n, i) for i, m in enumerate(parts.values())])
    for key, dye in {"soul": (.55, .86, 1.0), "shroud": M.FLAT["shroud"]}.items():
        if key in names:
            tints[kind == names.index(key)] *= dye
    faces, slots, start = [], [], 0
    for i, m in enumerate(parts.values()):
        faces += [tuple(k + start for k in f) for f in m.f]
        slots += [i] * len(m.f)
        start += m.n
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.tolist(), [], faces)
    for key in names:
        mesh.materials.append(mats[key])
    mesh.polygons.foreach_set("material_index", slots)
    mesh.polygons.foreach_set("use_smooth", [names[i] not in ("wood", "stone") for i in slots])
    mesh.update()
    loops = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get("vertex_index", loops)
    mesh.uv_layers.new(name="UV").data.foreach_set("uv", uvs[loops].astype(np.float32).ravel())
    normals = np.empty(len(points) * 3)
    mesh.vertices.foreach_get("normal", normals)
    shade = B.occlusion(points, normals.reshape(-1, 3), BVHTree.FromPolygons(points.tolist(), faces), 16, .20) if B.FULL else np.ones(len(points))
    amount = np.array([0 if n == "soul" else .92 for n in names])[kind]
    colour = np.ones((len(points), 4), np.float32)
    colour[:, :3] = np.clip(B.linear(tints) * (1 - np.clip((1 - shade) * amount, 0, .92))[:, None], 0, 1)
    attribute = mesh.color_attributes.new("Tint", "BYTE_COLOR", "POINT")
    attribute.data.foreach_set("color", colour.ravel())
    mesh.color_attributes.active_color = attribute
    obj = bpy.data.objects.new(name, mesh)
    B.scene.collection.objects.link(obj)
    print(name, "triangles", sum(len(f) - 2 for f in faces), points.min(0).round(2), points.max(0).round(2))
    return obj


if __name__ == "__main__":
    destination = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    relief = lambda h, k: B.halve(P.normal_map(h, k))
    wood, metal, bone, dirt = ebony(), P.metal(), P.bone(), soil()
    stone_colour = np.clip(metal[0] * .8 + (P.noise(512, 512, 90, 99)[..., None] - .5) * .25, 0, 1)
    mats = {
        "wood": B.material("Tomb ebony", wood[0], relief(wood[1], 1.8), .58, two_sided=True),
        "metal": B.material("Tomb bronze", metal[0], relief(metal[1], 2.2), .44, .60, True, .7),
        "bone": B.material("Tomb bone", B.halve(bone[0]), relief(bone[1], 1.6), .64),
        "shroud": B.material("Tomb hollows", rough=.9, two_sided=True),
        "soul": M.glow(B.material("Tomb soulfire", rough=.3, two_sided=True), (.30, .74, 1.0), 1.4),
        "soil": B.material("Tomb soil", dirt[0], relief(dirt[1], 2.4), .97),
        "stone": B.material("Tomb flagstones", stone_colour, relief(metal[1], 2.6), .90, two_sided=True),
    }
    from_hinge = lambda parts: {k: shift(m, -HINGE) for k, m in parts.items()}
    if not ONLY:
        dress("TombCoffin", coffin(), mats, None)
        dress("TombLid", from_hinge(lid()), mats, None).location = HINGE
        dress("TombEarth", earth(), mats, None)
        dress("TombSoul", soul(), mats, None)
    for i, damage in enumerate(R.VARIANTS, 1):
        if ONLY and not f"TombCoffin{i}".startswith(ONLY):
            continue
        body, top, rubble = damage(coffin(), lid(.42))
        dress(f"TombCoffin{i}", body, mats, None)
        dress(f"TombLid{i}", from_hinge(top), mats, None).location = HINGE
        dress(f"TombRubble{i}", rubble, mats, None)
    for name, make in G.OBJECTS.items():
        if name.startswith(ONLY):
            dress(name, make(), mats, None)
    bpy.ops.wm.save_as_mainfile(filepath=str(destination.with_suffix(".blend")))
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB", export_yup=True, export_image_format="AUTO", export_vertex_color="ACTIVE",
                              export_normals=True, export_tangents=False, export_animations=False, export_cameras=False, export_lights=False, export_extras=False)
    print("EXPORTED", destination, destination.stat().st_size)
