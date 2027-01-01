"""Groomed hair: cards painted with fine strands, laid along a figure's own surface and skinned to its bones.

A lock is a curved strip that follows a guide line. It moves exactly like the surface below it, so it needs
no bones or clips of its own.
"""
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from workshop import WORK, blur, dump, linear, ramp, srgb, unit

LOCKS, VARIANTS = 4, 6  # The last two are short whiskers, thin at both ends.
UP = np.array((0, 1, 0), float)


def paint(tone, splice=0.0, seed=3, width=256, height=1024, strands=74):
    """Different locks side by side, root at the top, fraying into separate strands at the tip.

    Every other lock is shot through with dark strands; `splice` is their share.
    """
    rng = np.random.default_rng(seed)
    v = (np.arange(height) + .5) / height
    colour, relief, alpha = [], [], []
    for variant in range(VARIANTS):
        whisker = variant >= LOCKS
        depth, bright, cover = np.full((height, width), -9.0), np.zeros((height, width)), np.zeros((height, width))
        clumps = np.sort(rng.uniform(-.86, .86, 7))
        sway = .035 * np.sin(v * rng.uniform(5, 8) + rng.uniform(0, 6)) * v
        for n in range(26 if whisker else strands):
            s = rng.uniform(-1, 1)
            home = clumps[np.argmin(np.abs(clumps - s))]
            at = s + (home - s) * .72 * ramp(v, .25, 1.0)  # Strands gather into clumps on the way down.
            at = .5 + at * (.455 - .17 * ramp(v, .45, 1.0)) + sway + .010 * np.sin(v * rng.uniform(9, 22) + rng.uniform(0, 6))
            end = rng.uniform(.74, 1.0) - .10 * abs(s)
            r = rng.uniform(.010, .019) * ramp(v, end, end - .30)
            if whisker:
                r = r * 1.9 * ramp(v, .22 * rng.random() + .05 * abs(s), .40)
            level, shade = rng.uniform(0, 1), rng.uniform(.58, 1.12)
            if variant % 2 and not whisker and rng.random() < splice:
                shade *= .22
            reach = int((.037 if whisker else .02) * width) + 2
            middle = np.round(at * width).astype(int)
            for o in range(-reach, reach + 1):
                x = middle + o
                on = (x >= 0) & (x < width)
                d = np.abs((x + .5) / width - at) / np.maximum(r, 1e-6)
                full = np.clip((1.15 - d) * r * width, 0, 1) * (v < end)
                i, j = np.nonzero(on)[0], x[on]
                cover[i, j] = np.maximum(cover[i, j], full[on])
                top = level + .55 * np.sqrt(np.clip(1 - d * d, 0, 1))
                better = (full[on] > .35) & (top[on] > depth[i, j])
                depth[i[better], j[better]] = top[on][better]
                bright[i[better], j[better]] = (shade * (.62 + .38 * np.sqrt(np.clip(1 - d * d, 0, 1))))[on][better]
        on = depth > -5
        fill = lambda a: np.where(on, a, blur(a * on, 5) / np.maximum(blur(on.astype(float), 5), 1e-3))
        depth = np.where(on, depth, 0)
        # Lower strands sit in the shadow of the ones above.
        bright = fill(bright) * (.58 + .42 * np.clip(fill(depth) / 1.1, 0, 1)) * (1 + .06 * np.sin(v * 21)[:, None])
        bright = np.where(bright > .004, bright, .5)
        h = blur(fill(depth), 1)
        dx, dy = np.gradient(h, axis=1), np.gradient(h, axis=0)
        relief.append(unit(np.dstack([np.clip(-dx * 2.1, -1, 1), np.clip(dy * 1.0, -.4, .4), np.ones_like(h)])) * .5 + .5)
        colour.append(bright)
        alpha.append(np.maximum(cover, .02))  # Never quite clear: image packers blacken what is.
    bright = np.hstack(colour)[..., None]
    cool = np.clip(bright - .55, 0, 1) * np.array((-.02, 0, .035))  # The palest strands are a little cooler.
    pixels = np.dstack([srgb(np.clip(linear(np.array(tone, float)) * bright + cool, 0, 1)), np.hstack(alpha)])
    for name, a in dict(colour=pixels, relief=np.dstack([np.hstack(relief), np.ones(bright.shape[:2])])).items():
        image = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=True)
        image.colorspace_settings.name, image.alpha_mode = "Non-Color", "CHANNEL_PACKED"
        image.pixels.foreach_set(a[::-1].astype(np.float32).ravel())
        image.filepath_raw, image.file_format = str(WORK / f"hair-{name}.png"), "PNG"
        image.save()


class Scalp:
    """The surface that hair lies on, leaving out whatever must not push it away, such as a hat."""

    def __init__(self, body, without, calm=10, gone=None, extra=()):
        """`gone` marks removed faces of the body, `extra` are surfaces (points, faces, weights) that took their place."""
        p, f, weights, without = body.p, body.f, body.w, without[body.f].any(1)
        if gone is not None:
            without = without | gone
        for points, faces, w in extra:
            f, without = np.concatenate([f, faces + len(p)]), np.concatenate([without, np.zeros(len(faces), bool)])
            p, weights = np.concatenate([p, points]), np.concatenate([weights, w])
        ids = np.unique(np.round(p, 5), axis=0, return_inverse=True)[1].reshape(-1)
        tri, area = ids[f], np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        n = np.zeros((ids.max() + 1, 3))
        for i in range(3):
            np.add.at(n, tri[~without, i], area[~without])
        n, w = unit(n), np.zeros((ids.max() + 1, weights.shape[1]))
        w[ids] = weights
        edges = np.unique(np.sort(np.concatenate([tri[:, q] for q in ([0, 1], [1, 2], [2, 0])]), 1), axis=0)
        for _ in range(calm):  # Hair must not copy every fold below it, neither in shape nor in movement.
            for a, unit_length in ((n, True), (w, False)):
                total, count = a.copy(), np.ones(len(a))
                for q, r in ((0, 1), (1, 0)):
                    np.add.at(total, edges[:, q], a[edges[:, r]])
                    np.add.at(count, edges[:, q], 1)
                a[:] = unit(total) if unit_length else total / count[:, None]
        self.tri, self.n, self.w = tri[~without], n, w
        self.tree = BVHTree.FromPolygons([Vector(q) for q in p], f[~without].tolist())

    def near(self, p):
        at, _, k, _ = self.tree.find_nearest(Vector(p))
        return np.array(at), unit(self.n[self.tri[k]].mean(0)), self.w[self.tri[k]].mean(0)

    def hit(self, start, way):
        at, _, k, _ = self.tree.ray_cast(Vector(start), Vector(way))
        return None if at is None else np.array(at)


class Hair:
    def __init__(self, bones):
        self.bones, self.made, self.count = bones, [], 0

    def lock(self, line, normal, width, weights, tint, variant, across=4, cup=.16, twist=0.0):
        """`width` and `tint` hold one value per point of `line`; `cup` curves the strip round its guide."""
        line, normal, width = np.asarray(line, float), np.asarray(normal, float), np.asarray(width, float)
        along = unit(np.gradient(line, axis=0))
        side = unit(np.cross(along, normal))
        face = unit(np.cross(side, along))
        twist = np.broadcast_to(twist, len(line))[:, None]
        side, face = side * np.cos(twist) + face * np.sin(twist), face * np.cos(twist) - side * np.sin(twist)
        u = np.linspace(-1, 1, across)
        w = width[:, None, None]
        p = line[:, None] + side[:, None] * u[None, :, None] * w / 2 - face[:, None] * (u[None, :, None] ** 2) * w * cup
        n = unit(face[:, None] + side[:, None] * u[None, :, None] * cup * 3)
        arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        uv = np.stack(np.broadcast_arrays((variant + .5 + u[None] * .485) / VARIANTS, (arc / arc[-1])[:, None] * .996 + .002), -1)
        rows, k = len(line), np.arange((len(line) - 1) * (across - 1))
        a = k // (across - 1) * across + k % (across - 1)
        # The side vector is along x normal, so this order faces outwards.
        f = np.concatenate([np.stack([a, a + across, a + 1], 1), np.stack([a + 1, a + across, a + across + 1], 1)])
        q = unit(np.cross(p.reshape(-1, 3)[f[0, 1]] - p.reshape(-1, 3)[f[0, 0]], p.reshape(-1, 3)[f[0, 2]] - p.reshape(-1, 3)[f[0, 0]]))
        if q @ face[0] < 0:
            f = f[:, ::-1]
        spread = lambda a: np.repeat(np.asarray(a, float), across, 0)
        tint = np.broadcast_to(np.asarray(tint, float).reshape(rows, -1), (rows, 3))
        self.made.append((p.reshape(-1, 3), n.reshape(-1, 3), uv.reshape(-1, 2), spread(tint), spread(weights), f + self.count))
        self.count += rows * across

    def tree(self):
        """What is made so far, for asking what it covers."""
        p, *_, f = (np.concatenate(a) for a in zip(*self.made))
        return BVHTree.FromPolygons([Vector(q) for q in p], f.tolist())

    def above(self, tree, line, normal, width, gap=.0008, reach=.035):
        """Lift a guide line until its strip lies on top of the hair in `tree`, so that no lock sinks into another.

        Where it lies on something flat it may sink a little, or a thick stack would build up there.
        """
        side, push = unit(np.cross(unit(np.gradient(line, axis=0)), normal)), np.zeros(len(line))
        for i, (p, n, s, w) in enumerate(zip(line, normal, side, width)):
            for u in (-.42, -.21, 0, .21, .42):
                start = p + s * u * w + n * reach
                hit = tree.ray_cast(Vector(start), Vector(-n), reach + .004)
                if hit[0] is not None:
                    push[i] = max(push[i], reach - hit[3] + gap)
        for _ in range(2):  # Rise and sink gently.
            push = np.maximum(push, np.convolve(np.pad(push, 2, "edge"), (.1, .2, .4, .2, .1), "valid"))
        return line + normal * (np.minimum(push, .0015 + .0105 * np.clip(1 - 1.8 * normal[:, 1], 0, 1)) * ramp(np.arange(len(line)), 0, 2))[:, None]

    def write(self):
        p, n, uv, c, w, f = (np.concatenate(a) for a in zip(*self.made))
        order = np.argsort(-w, 1)[:, :4]
        top = np.take_along_axis(w, order, 1)
        for key, value in dict(p=p, n=n, uv=uv, c=np.clip(c, 0, 1), j=np.where(top > 1e-4, order, 0), w=np.where(top > 1e-4, top, 0) / np.maximum(top * (top > 1e-4), 0).sum(1, keepdims=True), f=f).items():
            dump("hair", key, value)
        return len(f)


def even(line, rounds=2):
    """Take the corners out of a guide line; its ends stay."""
    line = np.array(line, float)
    for _ in range(rounds):
        line[1:-1] = line[1:-1] * .5 + (line[:-2] + line[2:]) * .25
    return line


def resample(points, count, *along):
    """Spread `count` points evenly over a line, and carry values that belong to the old points."""
    points = np.asarray(points, float)
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    t = np.linspace(0, arc[-1], count)
    return [np.stack([np.interp(t, arc, a[:, i]) for i in range(a.shape[1])], 1) for a in (points, *map(np.asarray, along))]
