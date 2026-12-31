"""Da Orkk's body: smoother clay over the same bones, and a repainted skin texture.

glTF space throughout: x to his left, y up, z forward. The rig, its weights and every clip stay as they were;
new vertices only take the average of the two they were cut from.
"""
import numpy as np


def ramp(x, a, b):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Body:
    def __init__(self, read):
        self.p, self.uv = read("POSITION", 3), read("TEXCOORD_0", 2)
        joints, weights = read("JOINTS_0", 4).astype(int), read("WEIGHTS_0", 4)
        self.f = read("index", 3).astype(int)
        self.w = np.zeros((len(self.p), 24))
        np.add.at(self.w, (np.arange(len(self.p))[:, None], joints), weights)

    def weld(self):
        """Vertices split for the texture still share one point in space."""
        return np.unique(np.round(self.p, 5), axis=0, return_inverse=True)[1].reshape(-1)

    def face_normals(self):
        a, b, c = (self.p[self.f[:, i]] for i in range(3))
        return np.cross(b - a, c - a)

    def refine(self, choose, crease=.62):
        """Cut the chosen edges in two and lift each new point onto a curved patch (PN triangles)."""
        ids, area = self.weld(), self.face_normals()
        flat = unit(area)
        n = np.zeros((ids.max() + 1, 3))
        for i in range(3):
            np.add.at(n, ids[self.f[:, i]], area)
        n = unit(n)
        corners = np.stack([self.f[:, [0, 1]], self.f[:, [1, 2]], self.f[:, [2, 0]]], 1)  # Edge i follows corner i.
        key = np.sort(ids[corners], -1)
        code = key[..., 0] * (ids.max() + 1) + key[..., 1]
        edges, where = np.unique(code.reshape(-1), return_inverse=True)
        where = where.reshape(-1, 3)
        # An edge is smooth when exactly two faces meet there at a gentle angle.
        count = np.bincount(where.reshape(-1), minlength=len(edges))
        total = np.zeros((len(edges), 3))
        for i in range(3):
            np.add.at(total, where[:, i], flat)
        soft = (count == 2) & (np.linalg.norm(total, axis=1) ** 2 / 2 - 1 > crease)
        first = np.unique(where.reshape(-1), return_index=True)[1]
        ends = corners.reshape(-1, 2)[first]
        a, b = self.p[ends[:, 0]], self.p[ends[:, 1]]
        cut = choose(a, b)
        d, na, nb = b - a, n[ids[ends[:, 0]]], n[ids[ends[:, 1]]]
        lift = -((d * na).sum(1)[:, None] * na - (d * nb).sum(1)[:, None] * nb) / 8
        size, limit = np.linalg.norm(lift, axis=1), .16 * np.linalg.norm(d, axis=1)
        lift *= np.minimum(1, limit / np.maximum(size, 1e-9))[:, None] * soft[:, None]
        middle = (a + b) / 2 + lift
        p, uv, w, made, faces = [self.p], [self.uv], [self.w], {}, []
        base = len(self.p)

        def point(face, i):
            u, v = sorted(corners[face, i])
            if (u, v) not in made:
                made[u, v] = base + len(made)
                p.append(middle[where[face, i]][None])
                uv.append((self.uv[u] + self.uv[v])[None] / 2)
                w.append((self.w[u] + self.w[v])[None] / 2)
            return made[u, v]

        for k, (x, y, z) in enumerate(self.f):
            on = [i for i in range(3) if cut[where[k, i]]]
            if not on:
                faces.append((x, y, z))
            elif len(on) == 3:
                q = [point(k, i) for i in range(3)]
                faces += [(x, q[0], q[2]), (q[0], y, q[1]), (q[2], q[1], z), (q[0], q[1], q[2])]
            else:
                i = on[0] if len(on) == 1 or on != [0, 2] else 2
                s = [self.f[k, (i + j) % 3] for j in range(3)]
                m = point(k, i)
                if len(on) == 1:
                    faces += [(s[0], m, s[2]), (m, s[1], s[2])]
                else:
                    o = point(k, (i + 1) % 3)
                    faces += [(m, s[1], o), (s[0], m, o), (s[0], o, s[2])]
        self.p, self.uv, self.w, self.f = np.concatenate(p), np.concatenate(uv), np.concatenate(w), np.array(faces)

    def finish(self, angle=.50):
        """Smooth normals inside each surface, crisp ones across real folds. Splits vertices where they differ."""
        ids, area = self.weld(), self.face_normals()
        flat = unit(area)
        around = [[] for _ in range(ids.max() + 1)]
        for k, face in enumerate(ids[self.f]):
            for i in set(face):
                around[i].append(k)
        made, source, normals, faces = {}, [], [], []
        for k, face in enumerate(self.f):
            row = []
            for v in face:
                near = np.array(around[ids[v]])
                near = near[flat[near] @ flat[k] > angle]
                m = area[near].sum(0)
                m /= np.linalg.norm(m) + 1e-12
                q = (v, *np.round(m, 1))
                if q not in made:
                    made[q] = len(source)
                    source.append(v)
                    normals.append(m)
                row.append(made[q])
            faces.append(row)
        self.p, self.uv, self.w, self.n, self.f = self.p[source], self.uv[source], self.w[source], np.array(normals), np.array(faces)

    def skin(self):
        order = np.argsort(-self.w, 1)[:, :4]
        top = np.take_along_axis(self.w, order, 1)
        return np.where(top > 0, order, 0), top / top.sum(1, keepdims=True)

    def belongs(self, joint, size):
        """How strongly each texel follows a joint."""
        k = self.w[:, self.names.index(joint)]
        i, j, on, b = self.cover
        m = np.zeros((size, size))
        m[i, j] = (k[self.f[on]] * b).sum(1)
        return m

    def atlas(self, size):
        """Which point of him, facing which way, does each texel cover?"""
        place, facing, mask = np.zeros((size, size, 3)), np.zeros((size, size, 3)), np.zeros((size, size), bool)
        t = self.uv * size - .5
        cover = []
        for number, face in enumerate(self.f):
            q = t[face]
            lo, hi = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0), np.minimum(np.ceil(q.max(0)).astype(int) + 2, size)
            if (hi <= lo).any():
                continue
            y, x = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]
            a, u, v = q[0], q[1] - q[0], q[2] - q[0]
            det = u[0] * v[1] - u[1] * v[0]
            if abs(det) < 1e-9:
                continue
            i = ((x - a[0]) * v[1] - (y - a[1]) * v[0]) / det
            j = ((y - a[1]) * u[0] - (x - a[0]) * u[1]) / det
            on = (i > -.06) & (j > -.06) & (i + j < 1.06)
            k = np.stack([1 - i - j, i, j], -1)[on]
            r = (y[on], x[on])
            place[r], facing[r], mask[r] = k @ self.p[face], k @ self.n[face], True
            cover.append((*r, np.full(len(k), number), k))
        self.cover = [np.concatenate(a) for a in zip(*cover)]
        return place, unit(facing), mask


def enlarge(c, k):
    """Bicubic (Catmull-Rom) enlargement."""
    for axis in (0, 1):
        c = np.moveaxis(c, axis, 0)
        n = len(c)
        x = (np.arange(n * k) + .5) / k - .5
        i, t = np.floor(x).astype(int), (x % 1).reshape(-1, *[1] * (c.ndim - 1))
        g = [c[np.clip(i + o, 0, n - 1)] for o in (-1, 0, 1, 2)]
        c = g[1] + .5 * t * (g[2] - g[0] + t * (2 * g[0] - 5 * g[1] + 4 * g[2] - g[3] + t * (3 * (g[1] - g[2]) + g[3] - g[0])))
        c = np.moveaxis(c, 0, axis)
    return np.clip(c, 0, 1)


def blur(a, r):
    for axis in (0, 1):
        s = np.cumsum(np.concatenate([np.repeat(np.take(a, [0], axis), r + 1, axis), a, np.repeat(np.take(a, [-1], axis), r, axis)], axis), axis)
        n = a.shape[axis]
        a = (np.take(s, np.arange(n) + 2 * r + 1, axis) - np.take(s, np.arange(n), axis)) / (2 * r + 1)
    return a


linear = lambda c: np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - .055)


def star(x, y, points=4, inner=.34):
    """Signed distance-like value of a star of radius one: below one is inside."""
    a, r = np.arctan2(x, y), np.hypot(x, y)
    t = np.abs((a / (2 * np.pi / points) + .5) % 1 - .5) * 2
    corner = np.pi / points
    # Straight line from the tip to the notch, in polar form.
    line = inner * np.sin(corner) / (np.sin(corner * t) * (1 - inner * np.cos(corner)) + inner * np.sin(corner) * np.cos(corner * t))
    return r / line


def spiral(x, y):
    """One and a half turns of his tribe's coil, as distance from the painted line."""
    r, a = np.hypot(x, y), np.arctan2(y, x) / (2 * np.pi)
    turn = r / .36 - a
    line = np.abs((turn + .5) % 1 - .5) * .36
    return np.where((r > .93) | (r < .06), 1, line)


def paint(body, colour, style, seed=4):
    """Returns base colour, roughness, relief and glow images for the enlarged atlas."""
    size = colour.shape[0]
    place, facing, mask = body.atlas(size)
    x, y, z = place[..., 0], place[..., 1], place[..., 2]
    r, g, b = (colour[..., i] for i in range(3))
    light = colour.max(-1)
    skin = mask * ramp(g / np.maximum(r, .02), .90, 1.0) * ramp(g / np.maximum(b, .02), 1.35, 1.75) * ramp(light, .10, .16)
    blue = mask * ramp(b - np.maximum(r, g) * 1.12, .0, .04)
    dark = mask * ramp(light, .17, .10)
    pale = mask * ramp(light, .42, .58) * ramp((light - colour.min(-1)) / np.maximum(light, .01), .52, .36)
    dark = dark * (1 - blue)
    if style:  # Dyes keep to his clothes, hair dye to his hair, and every scrap of blue cloth counts.
        head = body.belongs("Head", size) * (y > 1.36)
        cloth = ramp(b / np.maximum(np.maximum(r, g), .01), 1.02, 1.16) * ramp(b, .02, .05)
        blue = mask * blur(np.maximum(blue, cloth) * mask, 2) * (1 - skin) * (1 - pale) * (head < .5)
        hair = blur(ramp(light, .30, .20) * (head > .5) * (1 - skin), 1) * ((np.abs(x + .0075) > .066) | (y > 1.525) | (y < 1.415)) * ~((np.abs(x + .0075) > .094) & (y > 1.43) & (y < 1.57))
        dark = dark * (1 - blue)

    # The old material lit itself at full strength; put that light into the paint so shadows can fall on him.
    c = linear(colour) * 1.75
    grey = c.mean(-1, keepdims=True)
    c = np.where(skin[..., None] > 0, c + skin[..., None] * ((c - grey) * .30 + c * .12), c)
    c = np.where(blue[..., None] > 0, c + blue[..., None] * (c - grey) * .45, c)
    brown = mask * ramp(r / np.maximum(g, .02), 1.14, 1.28) * ramp(r / np.maximum(b, .02), 1.30, 1.55) * ramp(light, .56, .46) * (1 - dark) * (1 - blue) * (1 - pale)
    if style:
        brown = brown * (head < .5)
    for m, tone in ((blue, style.get("cloth")), (brown, style.get("hide")), (hair if style else dark, style.get("hair"))):
        if tone is not None:  # Dye: keep the painted light and shade, change the colour.
            shade = c.mean(-1, keepdims=True)
            shade = np.clip(shade / np.average(shade[..., 0], weights=m + 1e-9), .50 if tone is style.get("hair") else .25, 1.15 if tone is style.get("hair") else 2.0)
            c = c * (1 - m[..., None]) + linear(np.array(tone, float)) * shade * m[..., None]
    if style.get("nebula"):
        sky = np.maximum(blue, brown * ramp(z, -.5, -.4))
        swirl = sum(np.sin(x * k * 1.3 + 2.1 * np.sin(y * k + i) + z * k * .9 + i * 1.7) / 3 for i, k in enumerate((9, 17, 31)))
        for lo, tone in ((.05, (.20, .16, .52)), (.45, (.12, .44, .66)), (.75, (.62, .40, .78))):
            m = (sky * ramp(swirl, lo, lo + .45) * .80)[..., None]
            c = c * (1 - m) + linear(np.array(tone, float)) * m
    detail = colour.mean(-1) - blur(colour.mean(-1), 5)
    c *= (1 + 1.6 * np.clip(detail, -.10, .10))[..., None]

    glow = np.zeros_like(c)

    def layer(m, tone, light=0.0):
        nonlocal c, glow
        m = np.clip(m, 0, 1)[..., None]
        c = c * (1 - m) + linear(np.array(tone, float)) * m
        glow = glow * (1 - m) + np.array(tone, float) * light * m

    if style.get("hair"):
        dark = dark * (1 - hair)
    c *= (1 - .55 * dark)[..., None]  # Hair stays black now that it no longer glows.

    # A little of the old inner light, so his back never falls into darkness on the board.
    glow = srgb(c * .16)

    # Gold stars on the blue hood and collar, placed on his surface and drawn flat against it.
    rng = np.random.default_rng(seed)
    beads = (z > .13) & (np.abs(x) < .125) & (y < 1.33)
    hood = blue * ramp(y, 1.12, 1.16) * ~beads
    if style.get("starry"):  # Stars run down the whole robe.
        hood = np.maximum(hood, np.maximum(brown, blue) * ~beads * ramp(y, .36, .42) * ramp(np.abs(x), .36, .33))
    spots = np.argwhere(hood > .9)
    stars = []
    for i, j in spots[rng.permutation(len(spots))[:9000]]:
        if len(stars) >= style.get("stars", 74):
            break
        q = place[i, j]
        big = len(stars) % 3 == 0
        radius = rng.uniform(.021, .027) if big else rng.uniform(.009, .014)
        if all(np.linalg.norm(q - s[0]) > 1.35 * (radius + s[2]) + .006 for s in stars):
            stars.append((q, facing[i, j], radius, 8 if big else 4))
    cloth = np.nonzero(hood > .02)
    spot, lean, gold = place[cloth], facing[cloth], np.zeros(len(cloth[0]))
    for q, n, radius, points in stars:
        d = spot - q
        near = ((d ** 2).sum(-1) < (radius * 1.1) ** 2) & (lean @ n > .35)
        side = unit(np.cross((0, 1, 0) if abs(n[1]) < .9 else (0, 0, 1), n))
        up = np.cross(n, side)
        s = star(d[near] @ side / radius, d[near] @ up / radius, 4)
        if points == 8:
            s = np.minimum(s, star((d[near] @ (side + up)) / radius / 1.4142 / .62, (d[near] @ (up - side)) / radius / 1.4142 / .62, 4))
        gold[near] = np.maximum(gold[near], ramp(s, 1.12, .88))
    m = np.zeros(mask.shape)
    m[cloth] = gold * hood[cloth]
    layer(m * .95, (.93, .68, .27), .10)

    if style.get("tattoos"):
        # Coils and bands of living light under the skin.
        bare = skin * ramp(y, .58, .62)
        mark = np.zeros(mask.shape)
        for q, radius in style["tattoos"]:
            q = np.array(q, float)
            on = np.argwhere(bare > .8)
            i, j = on[np.argmin(((place[bare > .8] - q) ** 2).sum(-1))]
            q, n = place[i, j], facing[i, j]
            side = unit(np.cross((0, 1, 0), n))
            up = np.cross(n, side)
            d = place - q
            near = mask & ((d ** 2).sum(-1) < radius ** 2) & (facing @ n > .1)
            mark[near] = np.maximum(mark[near], ramp(spiral(d[near] @ side / radius, d[near] @ up / radius), .085, .045))
        for side in ("Left", "Right"):  # Bands wrap each upper arm; a coil sits on the muscle above them.
            on = body.w[:, body.names.index(side + "Arm")] > .5
            low = body.w[:, body.names.index(side + "ForeArm")] > .5
            a, axis = body.p[on].mean(0), unit(body.p[low].mean(0) - body.p[on].mean(0))
            out = unit(np.array((np.sign(a[0]) * .55, .15, .85)) - axis * (np.array((np.sign(a[0]) * .55, .15, .85)) @ axis))
            back = np.cross(axis, out)
            d = place - a
            t, turn = d @ axis, np.arctan2(d @ back, d @ out)
            arm = (body.belongs(side + "Arm", size) + body.belongs(side + "ForeArm", size)) > .45
            for at, width, wave in ((.062, .0062, .0), (.080, .0040, .009), (.098, .0062, .0)):
                mark = np.maximum(mark, arm * ramp(np.abs(t - at - wave * np.sin(turn * 9)), width, width * .55))
            u, v = turn * .085, t + .012
            coil = ramp(spiral(u / .058, v / .058), .105, .06) * (np.hypot(u, v) < .058)
            mark = np.maximum(mark, arm * coil)
        brow = ramp(np.abs(np.abs(x + .0075) - .012 - (y - 1.52) * .35), .0032, .0016) * ramp(y, 1.518, 1.524) * ramp(y, 1.562, 1.552) * ramp(z, .05, .07)
        cheek = np.max([ramp(np.abs(y - 1.445 + k * .012 - np.abs(x + .0075) * .10), .0026, .0012) for k in range(3)], 0) * ramp(np.abs(x + .0075), .050, .055) * ramp(np.abs(x + .0075), .082, .076) * ramp(z, .03, .05)
        layer(np.maximum(mark, np.maximum(brow, cheek)) * bare * .95, style.get("light", (.30, .95, 1.0)), 1.0)

    # The runes on his tabard and the rings on belt and shoulders hold a spell.
    tabard = pale * ramp(np.abs(x), .105, .09) * ramp(y, .84, .82) * ramp(y, .42, .45) * ramp(z, .10, .13)
    layer(tabard * .85, style.get("runes", (.62, .90, 1.0)), .85)

    rough = .74 * np.ones(mask.shape)
    for m, value in ((skin, .56), (blue, .78), (dark, .50), (pale, .58)):
        rough = rough * (1 - m) + value * m
    height = blur(colour.mean(-1), 1)
    dy, dx = np.gradient(height)
    relief = unit(np.stack([-dx * 5.0, -dy * 5.0, np.ones_like(dx)], -1)) * .5 + .5
    relief[~mask] = (.5, .5, 1)
    return srgb(np.clip(c, 0, 1)), rough, relief, np.clip(glow, 0, 1), dict(stars=len(stars), skin=skin.sum(), blue=blue.sum(), runes=tabard.sum())
