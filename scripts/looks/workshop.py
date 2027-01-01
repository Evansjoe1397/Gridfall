"""Repaints a finished game body in 3D and models props for it. The skeleton is never changed.

Mesh space is the bind pose in metres: x towards the character's left, y up, z forward.
Run through scripts/looks/build.mjs, which unpacks the model into WORK and packs the result.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "orkk"), str(HERE.parent / "kazka")]
import surface as S  # noqa: E402
from props import TAU, Mesh, curve, vec  # noqa: E402,F401
from surface import blur, linear, ramp, srgb, unit  # noqa: E402,F401

WORK = Path(sys.argv[-1])


def load(path):
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name, image.alpha_mode = "Non-Color", "CHANNEL_PACKED"
    w, h = image.size
    pixels = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(h, w, 4)[::-1].astype(float)


def save(path, pixels):
    h, w = pixels.shape[:2]
    image = bpy.data.images.new("out", w, h, alpha=True)
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(np.dstack([np.clip(pixels, 0, 1), np.ones((h, w))])[::-1].astype(np.float32).ravel())
    image.filepath_raw, image.file_format = str(path), "PNG"
    image.save()


def spread(a, on, steps):
    """Carry values a few texels past the edge of their island."""
    a, on = a * (on[..., None] if a.ndim == 3 else on), on.copy()
    for _ in range(steps):
        total, count = np.zeros_like(a), np.zeros(on.shape)
        for axis in (0, 1):
            for way in (-1, 1):
                total += np.roll(a, way, axis)
                count += np.roll(on, way, axis)
        new = ~on & (count > 0)
        a[new] = total[new] / (count[new][:, None] if a.ndim == 3 else count[new])
        on |= new
    return a


class Body(S.Body):
    def __init__(self):
        def read(name, k):
            kind = ("u32", np.uint32) if name == "index" else ("f32", np.float32)
            return np.fromfile(WORK / f"{name}.{kind[0]}", kind[1]).reshape(-1, k)

        self.names = json.loads((WORK / "joints.json").read_text())
        self.p, self.n, self.uv = (read(name, k).astype(float) for name, k in (("POSITION", 3), ("NORMAL", 3), ("TEXCOORD_0", 2)))
        self.f = read("index", 3).astype(int)
        self.rebound = False
        self.w = np.zeros((len(self.p), max(1, len(self.names))))
        if self.names:  # A still figure has no skeleton.
            np.add.at(self.w, (np.arange(len(self.p))[:, None], read("JOINTS_0", 4).astype(int)), read("WEIGHTS_0", 4))

    def smooth(self, only):
        ids, area = self.weld(), self.face_normals()
        n = np.zeros((ids.max() + 1, 3))
        for i in range(3):
            np.add.at(n, ids[self.f[:, i]], area)
        self.n[only] = unit(n)[ids[only]]

    def flatten(self, only, passes, sink=0.0):
        """Iron out lumps in part of the surface and draw it in a little; its border stays where it is."""
        ids = self.weld()
        place, loose = np.zeros((ids.max() + 1, 3)), np.zeros(ids.max() + 1, bool)
        place[ids], loose[ids] = self.p, only
        tri = ids[self.f]
        edges = np.unique(np.sort(np.concatenate([tri[:, q] for q in ([0, 1], [1, 2], [2, 0])]), 1), axis=0)
        for _ in range(passes):
            total, count = place.copy(), np.ones(len(place))
            for a, b in ((0, 1), (1, 0)):
                np.add.at(total, edges[:, a], place[edges[:, b]])
                np.add.at(count, edges[:, a], 1)
            place[loose] = (total / count[:, None])[loose]
        before = self.p
        self.p = place[ids]
        self.smooth(only)
        move = self.p - self.n * (only * sink)[:, None] - before
        # Edges that only lie next to each other must move together, or the surface tears open.
        from mathutils.kdtree import KDTree
        tree = KDTree(len(before))
        for i, p in enumerate(before):
            tree.insert(p, i)
        tree.balance()
        near = {i: [hit[1] for hit in tree.find_range(before[i], .0025)] for i in np.nonzero(np.linalg.norm(move, axis=1) > 1e-6)[0]}
        near.update({k: [hit[1] for hit in tree.find_range(before[k], .0025)] for k in {k for group in near.values() for k in group} - near.keys()})
        for _ in range(3):
            fresh = move.copy()
            for i, group in near.items():
                fresh[i] = move[group].mean(0)
            move = fresh
        whole = np.zeros_like(place)  # Vertices split for the texture stay in one point.
        np.add.at(whole, ids, before + move)
        self.p = (whole / np.bincount(ids)[:, None])[ids]

    def crumbs(self, gone, least):
        """Loose pieces of fewer than `least` triangles that would be left once the faces `gone` are removed."""
        ids = self.weld()
        before, label = self.parts(ids, np.ones(len(self.f), bool)), self.parts(ids, ~gone)
        whole, size = np.bincount(before), np.bincount(label[~gone], minlength=len(self.p))
        cut = np.zeros(len(size), bool)
        cut[label[~gone & (whole[before] > least)]] = True  # Small pieces that were always separate stay.
        return ~gone & cut[label] & (size[label] < least)

    def specks(self, only, least):
        """Separate pieces of fewer than `least` triangles that lie mostly where `only` is set."""
        label = self.parts(self.weld(), np.ones(len(self.f), bool))
        size = np.bincount(label)
        share = np.bincount(label, only[self.f].mean(1)) / np.maximum(size, 1)
        return (size[label] < least) & (share[label] > .5)

    def parts(self, ids, use):
        """A number for every face: the same for faces that hang together through `use`d ones."""
        label = np.arange(ids.max() + 1)
        tri = ids[self.f]
        while True:
            low = np.where(use, label[tri].min(1), label.max() + 1)
            fresh = label.copy()
            for i in range(3):
                np.minimum.at(fresh, tri[use, i], low[use])
            fresh = fresh[fresh]
            if (fresh == label).all():
                return label[tri[:, 0]]
            label = fresh

    def group(self, *names):
        return self.w[:, [i for i, name in enumerate(self.names) if name.startswith(names)]].sum(1)

    def write(self):
        for key, value in dict(p=self.p, n=self.n, uv=self.uv, f=self.f).items():
            dump("body", key, value)
        if self.rebound:
            order = np.argsort(-self.w, 1)[:, :4]
            top = np.take_along_axis(self.w, order, 1)
            dump("body", "j", np.where(top > 0, order, 0))
            dump("body", "w", top / top.sum(1, keepdims=True))

    def release(self, only, *names, passes=12):
        """Free some cloth from the named bones, then ease the remaining weights so that no crease is left."""
        w = self.w.copy()
        w[np.ix_(only, [i for i, name in enumerate(self.names) if name.startswith(names)])] = 0
        ids = self.weld()
        count = np.bincount(ids)[:, None]
        mean = lambda a: np.stack([np.bincount(ids, a[:, i]) for i in range(a.shape[1])], 1) / count
        w, loose = mean(w), mean(only[:, None].astype(float))[:, 0] > .99
        edges = np.unique(np.sort(np.concatenate([ids[self.f[:, q]] for q in ([0, 1], [1, 2], [2, 0])]), 1), axis=0)
        for _ in range(passes):
            total, n = w.copy(), np.ones(len(w))
            for a, b in ((0, 1), (1, 0)):
                np.add.at(total, edges[:, a], w[edges[:, b]])
                np.add.at(n, edges[:, a], 1)
            w[loose] = (total / n[:, None])[loose]
        # Seams whose two sides lie a hair apart must move as one, or they open into slits.
        from mathutils.kdtree import KDTree
        place, tree = mean(self.p), KDTree(len(w))
        for i, p in enumerate(place):
            tree.insert(p, i)
        tree.balance()
        w = np.stack([w[[hit[1] for hit in tree.find_range(p, .0015)]].mean(0) for p in place])
        self.w[only] = (w / w.sum(1, keepdims=True))[ids[only]]
        self.rebound = True


def dump(name, key, value):
    np.ascontiguousarray(value).astype(np.uint32 if value.dtype.kind in "iu" else np.float32).tofile(WORK / f"{name}.{key}.bin")


class Canvas:
    """Every texel knows which point of the body it covers, so paint and thread can be placed in metres."""

    def __init__(self, body, size=2048):
        self.b, self.size = body, size
        colour = load(WORK / "colour.png")[..., :3]
        self.src = S.enlarge(colour, size // len(colour)) if size > len(colour) else colour
        self.place, self.facing, self.mask = body.atlas(size)
        self.x, self.y, self.z = np.moveaxis(self.place, -1, 0)
        r, g, b = np.moveaxis(self.src, -1, 0)
        self.light = self.src.max(-1)
        self.sat = 1 - self.src.min(-1) / np.maximum(self.light, .02)
        self.hue = (np.degrees(np.arctan2(1.732 * (g - b), 2 * r - g - b)) + 360) % 360
        self.c, self.rough, self.metal, self.h = linear(self.src), np.full((size, size), .78), np.zeros((size, size)), np.zeros((size, size))
        self.nrm = None
        if (WORK / "normal.png").exists():
            n = load(WORK / "normal.png")[..., :3]
            self.nrm = (S.enlarge(n, size // len(n)) if size > len(n) else n)[..., :2] * 2 - 1
        gx = np.linalg.norm(np.gradient(self.place, axis=1), axis=-1)
        good = self.mask & (gx < .004) & (gx > 1e-6)
        self.texel = float(np.median(gx[good]))
        self.step = np.where(good, gx, self.texel)
        self.around = np.maximum(blur(self.mask.astype(float), 1), .05)
        self.views = {}

    # --- Choosing where to work ---
    def belongs(self, *names):
        k = self.b.group(*names)
        i, j, on, b = self.b.cover
        m = np.zeros((self.size, self.size))
        m[i, j] = (k[self.b.f[on]] * b).sum(1)
        return m

    def near(self, point, radius):
        return self.mask & (((self.place - np.array(point, float)) ** 2).sum(-1) < radius * radius)

    def grown(self, m, radius, least):
        """Widen a yes/no selection by roughly `radius` texels."""
        return blur(m.astype(float), radius) > least

    def soft(self, m):
        """Feathered by a texel, without thinning along texture seams."""
        return np.clip(blur((m * self.mask).astype(float), 1) / self.around, 0, 1) * self.mask

    def settle(self, m, steps=12):
        """Turn a speckled selection into whole patches of the mesh. Returns it per texel and per vertex."""
        ids = self.b.weld()
        tri = ids[self.b.f]
        i, j, on, bary = self.b.cover
        value, count = np.zeros(ids.max() + 1), np.full(ids.max() + 1, 1e-6)
        for q in range(3):
            np.add.at(value, tri[on, q], np.clip(bary[:, q], 0, 1) * m[i, j])
            np.add.at(count, tri[on, q], np.clip(bary[:, q], 0, 1))
        value /= count
        edges = np.unique(np.sort(np.concatenate([tri[:, q] for q in ([0, 1], [1, 2], [2, 0])]), 1), axis=0)
        for _ in range(steps):
            total, count = value.copy(), np.ones(len(value))
            for a, b in ((0, 1), (1, 0)):
                np.add.at(total, edges[:, a], value[edges[:, b]])
                np.add.at(count, edges[:, a], 1)
            value = total / count
        return self.scatter(value[ids]), value[ids]

    def scatter(self, value):
        """Spread one value per vertex over the texels."""
        i, j, on, bary = self.b.cover
        out = np.zeros((self.size, self.size))
        out[i, j] = (value[self.b.f[on]] * bary).sum(1)
        return out

    def seen(self, d, depth=.03, cell=.004):
        """Texels with nothing in front of them, looking along -d."""
        d = unit(np.array(d, float))
        key = (*d, depth)
        if key not in self.views:
            side = unit(np.cross((0, 1, 0), d))
            w = self.place @ d
            on = self.mask & (self.facing @ d > .02)
            a, b = np.floor((self.place @ side + 1) / cell).astype(int), np.floor(self.y / cell).astype(int)
            front = np.full((int(2 / cell) + 2, int(1.9 / cell)), -9.0)
            np.maximum.at(front, (a[on], b[on]), w[on])
            self.views[key] = on & (w > front[np.clip(a, 0, len(front) - 1), np.clip(b, 0, front.shape[1] - 1)] - depth), side
        return self.views[key]

    def hem(self, m, bins=180, waves=3):
        """Height of a garment's lower edge all the way round, as a smooth curve."""
        th = np.arctan2(self.x, self.z)
        k, on = ((th / TAU + .5) * bins).astype(int) % bins, m > .5
        low = np.full(bins, 9.0)
        np.minimum.at(low, k[on], self.y[on])
        basis = lambda a: np.stack([np.ones_like(a)] + [g(n * a) for n in range(1, waves + 1) for g in (np.sin, np.cos)], -1)
        a = ((np.arange(bins) + .5) / bins - .5) * TAU
        good = low < 5
        for _ in range(4):  # A stray fold or lining must not bend the curve.
            fit = np.linalg.lstsq(basis(a[good]), low[good], rcond=None)[0]
            good = (low < 5) & (np.abs(low - basis(a) @ fit) < .012)
        return basis(th) @ fit

    # --- Paint ---
    def even(self, m, strength, steps=40):
        """Fade baked patches and streaks into the folds around them. Works on the mesh, so texture seams do not show."""
        ids = self.b.weld()
        tri = ids[self.b.f]
        i, j, on, bary = self.b.cover
        lum = self.c.mean(-1)
        total, weight = np.zeros(ids.max() + 1), np.zeros(ids.max() + 1)
        for q in range(3):
            w = np.clip(bary[:, q], 0, 1) * m[i, j]
            np.add.at(total, tri[on, q], w * lum[i, j])
            np.add.at(weight, tri[on, q], w)
        known = weight > 1e-6
        value, weight = np.where(known, total / np.maximum(weight, 1e-6), 0), known.astype(float)
        edges = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
        edges = np.unique(np.sort(edges, 1), axis=0)
        for _ in range(steps):
            total, count = value * weight, weight.copy()
            for a, b in ((0, 1), (1, 0)):
                np.add.at(total, edges[:, a], value[edges[:, b]] * weight[edges[:, b]])
                np.add.at(count, edges[:, a], weight[edges[:, b]])
            value, weight = total / np.maximum(count, 1e-9), (count > 0).astype(float)
        goal = lum.copy()
        goal[i, j] = (value[tri[on]] * bary).sum(1)
        self.c *= (1 - m + m * np.clip(goal / np.maximum(lum, 1e-4), .2, 4) ** strength)[..., None]

    def calm(self, m, radius=30, strength=.72, least=.3):
        """The same within texture islands, for meshes too fine for `even`. `radius` is in texels."""
        lum, on = self.c.mean(-1), (m > .5).astype(float)
        far = blur(lum * on, radius) / np.maximum(blur(on, radius), 1e-3)
        self.c *= (1 - m + m * np.clip(far / np.maximum(lum, 1e-4), least, 3) ** strength)[..., None]

    def dye(self, m, tone, low=.25, high=2.0, keep=1.0):
        """A new colour under the old light and shade."""
        m = np.clip(m, 0, 1)
        shade = self.c.mean(-1)
        shade = np.clip(shade / np.average(shade, weights=m + 1e-9), low, high) ** keep
        self.c = self.c * (1 - m[..., None]) + linear(np.array(tone, float)) * shade[..., None] * m[..., None]

    def finish(self, m, rough, metal=None):
        self.rough = self.rough * (1 - m) + rough * m
        if metal is not None:
            self.metal = self.metal * (1 - m) + metal * m

    def gild(self, m, tone, rough=.34, metal=.55):
        self.dye(m, tone, .35, 1.9)
        self.finish(m, rough, metal)

    def layer(self, m, tone):
        m = np.clip(m, 0, 1)[..., None]
        self.c = self.c * (1 - m) + linear(np.array(tone, float)) * m

    def heal(self, bad, source, k=12, feather=None):
        """Fill spoiled texels from the closest good ones on the body, fading out by the optional `feather` mask."""
        before = self.c.copy()
        from mathutils.kdtree import KDTree
        good = np.argwhere(source)
        good = good[np.random.default_rng(1).permutation(len(good))[:60000]]
        tree = KDTree(len(good))
        for n, (i, j) in enumerate(good):
            tree.insert(self.place[i, j], n)
        tree.balance()
        for i, j in np.argwhere(bad):
            hits = tree.find_n(self.place[i, j], k)
            w = np.array([1 / (hit[2] + .0015) ** 2 for hit in hits])
            self.c[i, j] = (np.array([self.c[tuple(good[hit[1]])] for hit in hits]) * w[:, None]).sum(0) / w.sum()
        fade = bad.astype(float) if feather is None else feather * bad
        self.c = before * (1 - fade[..., None]) + self.c * fade[..., None]
        if self.nrm is not None:
            self.nrm *= (1 - fade)[..., None]

    def grain(self, m, amount=.05):
        g = np.random.default_rng(2).normal(size=(self.size, self.size))
        g = np.clip((g - blur(g, 2)) * .8, -2, 2)
        self.c *= (1 + amount * g * m)[..., None]
        self.h += .00006 * g * m

    # --- Embroidery ---
    def stitch(self, art, u, v, m, scale, metal=.45, rough=.38, lift=.0011, wrap=False):
        """Lay artwork where u, v run 0..1 (v from the top). `scale` is its width in metres."""
        a = art.copy()
        k = max(1, int(round(self.texel * a.shape[1] / scale * .8)))
        a[..., :3] = linear(a[..., :3]) * a[..., 3:]
        if k > 1:
            H, W = a.shape[0] // k * k, a.shape[1] // k * k
            a = a[:H, :W].reshape(H // k, k, W // k, k, 4).mean((1, 3))
        H, W = a.shape[:2]
        on = np.nonzero(m > .01)
        uu, vv = u[on] % 1 if wrap else u[on], v[on]
        keep = (uu >= 0) & (uu <= 1) & (vv >= 0) & (vv <= 1)
        on = tuple(q[keep] for q in on)
        xx, yy = uu[keep] * W - .5, vv[keep] * H - .5
        i, j = np.floor(yy).astype(int), np.floor(xx).astype(int)
        s, t = (yy - i)[:, None], (xx - j)[:, None]
        row = lambda q: np.clip(q, 0, H - 1)
        column = (lambda q: q % W) if wrap else (lambda q: np.clip(q, 0, W - 1))
        q = (a[row(i), column(j)] * (1 - t) + a[row(i), column(j + 1)] * t) * (1 - s) + (a[row(i + 1), column(j)] * (1 - t) + a[row(i + 1), column(j + 1)] * t) * s
        alpha, colour = q[:, 3] * m[on], q[:, :3] / np.maximum(q[:, 3:], 1e-4)
        shade = self.c.mean(-1)
        under = np.clip(shade[on] / (np.average(shade, weights=m + 1e-9) + 1e-6), .45, 1.5)[:, None] ** .6  # Folds still shade the thread.
        self.c[on] = self.c[on] * (1 - alpha[:, None]) + colour * under * alpha[:, None]
        light = srgb(colour).max(-1)
        bright = ramp(light, .30, .60)
        self.metal[on] = self.metal[on] * (1 - alpha) + metal * bright * alpha
        self.rough[on] = self.rough[on] * (1 - alpha) + (rough + .3 * (1 - bright)) * alpha
        self.h[on] += lift * alpha * (.45 + .55 * light)

    def decal(self, art, at, width, m, d=(0, 0, 1), turn=0.0, flip=False, depth=.03, **kw):
        """Project artwork along -d, centred on a height and a sideways offset."""
        a = load(WORK / f"{art}.png")
        seen, side = self.seen(d, depth)
        u, v = self.place @ side - at[0], self.y - at[1]
        c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
        u, v = u * c + v * s, v * c - u * s
        self.stitch(a, u / width * (-1 if flip else 1) + .5, .5 - v / (width * a.shape[0] / a.shape[1]), m * seen, width, **kw)

    def band(self, art, base, height, radius, m, **kw):
        """A repeating strip round the body whose lower edge sits on `base`."""
        a = load(WORK / f"{art}.png")
        length = height * a.shape[1] / a.shape[0]
        self.stitch(a, np.arctan2(self.x, self.z) / TAU * max(1, round(TAU * radius / length)), 1 - (self.y - base) / height, m, length, wrap=True, **kw)

    def cuff(self, art, a0, a1, at, height, radius, m, ground=None, **kw):
        """A repeating strip round a limb running a0 to a1, `at` metres from a0, on a ground of its own colour if given."""
        a = load(WORK / f"{art}.png")
        axis = unit(a1 - a0)
        s = unit(np.cross(axis, (0, 0, 1)))
        d = self.place - a0
        along, length = d @ axis, height * a.shape[1] / a.shape[0]
        if ground is not None:
            self.layer(m * ramp(along, at - .002, at) * ramp(along, at + height + .002, at + height), ground)
        self.stitch(a, np.arctan2(d @ s, d @ np.cross(axis, s)) / TAU * max(1, round(TAU * radius / length)), (along - at) / height, m, length, wrap=True, **kw)

    def surface(self, x, y, r=.0025):
        """Height of the front surface at points x, y."""
        place = self.place[self.seen((0, 0, 1))[0]]
        found = [place[(np.abs(place[:, 0] - a) < r) & (np.abs(place[:, 1] - b) < r)][:, 2] for a, b in zip(x, y)]
        return np.array([q.max() if len(q) else np.nan for q in found])

    def write(self):
        h = blur(spread(self.h, self.mask, 6), 1)  # Without the spread, every texture seam would show as a ridge.
        dy, dx = np.gradient(h)
        n = np.stack([-dx / self.step, dy / self.step], -1)
        if self.nrm is not None:
            n += self.nrm
        n = unit(np.dstack([np.clip(n, -1.6, 1.6), np.ones(h.shape)])) * .5 + .5
        maps = dict(colour=srgb(np.clip(self.c, 0, 1)), orm=np.dstack([np.ones_like(h), np.clip(self.rough, .04, 1), np.clip(self.metal, 0, 1)]), relief=n)
        for name, pixels in maps.items():
            save(WORK / f"body-{name}.png", spread(pixels, self.mask, 6))


def eyes(canvas, centres, size, iris, slant, lid):
    """Painted eyeballs laid into the sockets: lids, iris, pupil and a catchlight."""
    mesh, (W, H) = Mesh(), size
    U, V = np.meshgrid(np.linspace(-1, 1, 45), np.linspace(-1, 1, 27))
    steps = np.array((-.008, -.004, 0, .004, .008))
    for s, c in centres.items():
        x, t = U * W / 2, (V + 1) / 2
        top, low = (1 - U ** 2) ** .62, -(1 - U ** 2) ** .8 * .78
        y = (low + (top - low) * t) * H / 2
        flat = canvas.surface(c[0] + steps, np.full(5, c[1]), .004)
        line = np.polyfit(steps, np.nan_to_num(flat, nan=np.nanmax(flat)), 1)
        z = np.polyval(line, x) + .0012 + .0035 * (1 - (x / (W / 2)) ** 2) * (1 - .5 * (y / (H / 2)) ** 2)
        colour = np.ones((*U.shape, 3)) * (.90, .88, .84) * ((1 - .35 * ramp(np.abs(U), .5, 1)) * (1 - .45 * ramp(t, .62, .95)))[..., None]

        def over(m, tone, base):
            return base * (1 - m[..., None]) + np.array(tone) * m[..., None]

        r = np.hypot(x, y + .0002) / (H * .50)
        colour = over(ramp(r, 1.0, .88), np.array(iris) * ((.65 + .75 * ramp(r, .95, .35)) * (1 - .30 * ramp(t, .5, .9)))[..., None], colour)
        colour *= (1 - .7 * ramp(r, 1.02, .92) * ramp(r, .78, .9))[..., None]
        colour = over(ramp(r, .46, .38), (.02, .02, .03), colour)
        colour = over(ramp(np.hypot(x + .0016, y - .0020), .0013, .0008), (1, 1, 1), colour)
        colour = over(np.maximum(ramp(t, .90, .97), np.maximum(ramp(t, .07, .02) * .8, ramp(np.abs(U), .95, .99))), lid, colour)
        mesh.grid("eye", np.stack([c[0] + x, c[1] + y + slant * s * x, z], -1), np.clip(colour, 0, 1))
    return mesh


def pack(body, canvas, props, materials):
    """`props` are (name, bone, mesh); each follows its bone rigidly."""
    canvas.write()
    body.write()
    parts = []
    for name, bone, mesh in props:
        made = mesh.finish()
        parts.append([name, bone, list(made)])
        for surface, (p, n, colour, f) in made.items():
            for key, value in dict(p=p, n=n, c=linear(colour), f=f).items():
                dump(f"{name}.{surface}", key, value)
    (WORK / "parts.json").write_text(json.dumps(dict(parts=parts, materials={"eye": dict(rough=.18), **materials})))
