"""What Logan's new head needs around it: a cowl where the old hair was one piece with his cape, and his earring."""
from types import SimpleNamespace

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from logan_face import world
from logan_rings import GOLD, SILVER, Smith
from workshop import TAU, dump, ramp, unit, vec

AXIS, N = vec(-.0015, 0, .080), 112


def ring(values, passes=6):
    """Smooth a closed row of values."""
    for _ in range(passes):
        values = values * .5 + (np.roll(values, 1, 0) + np.roll(values, -1, 0)) * .25
    return values


class Brim:
    """The underside of his hat, as a smooth surface fitted to the old one, which was torn where the hair grew into it."""

    def __init__(self, body, felt):
        d = body.p - AXIS
        ok = felt & (body.n[:, 1] < -.75) & (np.hypot(d[:, 0], d[:, 2]) > .060) & (np.hypot(d[:, 0], d[:, 2]) < .165) & (d[:, 1] > 1.36) & (d[:, 1] < 1.50)
        for _ in range(8):
            self.fit = np.linalg.lstsq(self.terms(d[ok]), d[ok, 1], rcond=None)[0]
            off = d[:, 1] - self.terms(d) @ self.fit
            ok &= np.abs(off) < max(2.2 * off[ok].std(), .004)

    @staticmethod
    def terms(d):
        x, z = d[:, 0] * 8, d[:, 2] * 8
        return np.stack([x ** i * z ** k for i in range(5) for k in range(5 - i)], 1)

    def under(self, a, axis, r=.050):
        """Its height in direction `a` from an axis, close to his skull."""
        return -self.over(np.array([[axis[0] + r * np.sin(a), 0, axis[2] + r * np.cos(a)]]))[0]

    def over(self, p):
        """How far points lie above it."""
        return p[:, 1] - self.terms(p - AXIS) @ self.fit


class Cowl:
    """A short cape round his shoulders, rolled over at the neck, with soft folds and woven edges. It hides where the old hair was cut away."""

    STEPS = 25

    def __init__(self, face, old):
        """`face` is the new head, `old` the surface of the first model."""
        self.th = th = np.arange(N) / N * TAU - np.pi
        way = np.stack([np.sin(th), 0 * th, np.cos(th)], 1)
        neck = BVHTree.FromPolygons([Vector(p) for p in face.p], face.f.tolist())
        back = (1 - np.cos(th)) / 2
        self.top = 1.3060 + .0300 * back ** .8
        inner = [np.linalg.norm((np.array(neck.ray_cast(Vector(AXIS + (0, y, 0) + w * .12), Vector(-w))[0]) - AXIS)[[0, 2]]) for w, y in zip(way, self.top - .006)]
        self.inner = ring(np.array(inner), 10) + .0035
        # Its hem lies above the pendant, on top of the shoulders and lower on the back.
        behind = ramp(np.abs(th), 1.55, 2.35)
        most, low = .176 + .040 * behind, 1.290 - .007 * ramp(np.abs(th), .6, .25) - .098 * behind
        low = low - .092 * ramp(-th, .32, .62) * ramp(-th, 1.45, 1.02)  # Draped lower over the right side of his chest.
        reach, drop = [], []
        for w, far, y in zip(way, most, low):
            hit = old.hit(AXIS + (0, y, 0) + w * .35, -w)
            r = np.linalg.norm((hit - AXIS)[[0, 2]])
            if r > far:
                r, y = far, old.hit(AXIS + w * far + (0, 1.345, 0), (0, -1, 0))[1]
            reach.append(r), drop.append(y)
        self.outer, self.low = np.maximum(ring(np.array(reach), 10), self.inner + .012), ring(np.array(drop), 10)
        # Between roll and hem it is a straight line plus a bulge that follows the body below.
        a, b = np.stack([self.inner + .0080, self.top - .0030], 1), np.stack([self.outer, self.low + .0020], 1)
        self.a, self.along, self.long = a, unit(b - a), np.linalg.norm(b - a, axis=1)
        self.up = np.stack([-self.along[:, 1], self.along[:, 0]], 1)
        s = np.linspace(0, 1, self.STEPS)[:, None]
        flat = self.a + s[..., None] * self.along * self.long[:, None]
        bulge = np.zeros((self.STEPS, N))
        for i in range(1, self.STEPS - 1):
            for k, w in enumerate(way):
                start, d = flat[i, k] + self.up[k] * .20, w * self.up[k, 0] + (0, self.up[k, 1], 0)
                hit = old.hit(AXIS + w * start[0] + (0, start[1], 0), -d)
                bulge[i, k] = 0 if hit is None else .20 - np.linalg.norm(hit - AXIS - w * start[0] - (0, start[1], 0))
        ease = np.sin(np.pi * s) ** .7
        bulge = np.clip(bulge, -.004, .020) * ramp(self.long, .03, .09)
        for _ in range(14):
            bulge[1:-1] = bulge[1:-1] * .5 + (bulge[:-2] + bulge[2:]) * .25
            bulge = ring(bulge.T, 1).T
        fold = np.sin(TAU * 2.1 * s + 1.1 * np.sin(2 * th + .6) + .7 * np.sin(5 * th)) + .45 * np.sin(TAU * 3.7 * s + 3 * th)
        self.bulge = (bulge + .0036 * fold * ramp(self.long, .02, .10)) * np.clip(ease * 1.6, 0, 1) + .0035 * ramp(s, 0, .1)
        self.build(old, way)

    def spot(self, s, lift=0.0):
        """Distance from the axis and height of the cloth a share `s` of the way from the roll to the hem."""
        x = s * (self.STEPS - 1)
        i = min(int(x), self.STEPS - 2)
        bulge = self.bulge[i] * (1 - x + i) + self.bulge[i + 1] * (x - i)
        return (self.a + self.along * (s * self.long)[:, None] + self.up * (bulge + lift)[:, None]).T

    def build(self, old, way):
        rows, tone, share = [], [], []
        robe, trim, edge, dark = 1.0, 2.0, 3.0, .55
        put = lambda r, y, kind, s: (rows.append((r, y)), tone.append(np.full(N, kind)), share.append(s))
        i, t = self.inner, self.top
        put(i - .0010, t - .022, dark, 0), put(i - .0010, t - .006, dark, 0), put(i + .0004, t + .0008, trim, 0), put(i + .0030, t + .0028, trim, 0)
        put(i + .0062, t + .0016, trim, 0), put(i + .0080, t - .0018, edge, 0)
        for s in np.linspace(.04, .90, 24):
            put(*self.spot(s), robe, s)
        for s, kind in ((.905, edge), (.915, edge), (.922, trim), (.945, trim), (.968, trim), (.975, edge), (1, edge)):  # A woven band along the hem.
            put(*self.spot(s, .0010), kind, s)
        put(*(self.spot(1, -.0012) + .0016 * self.along.T), edge, 1), put(*self.spot(1, -.0060), dark, 1)
        r, y = np.array([q[0] for q in rows]), np.array([q[1] for q in rows])
        p = np.stack([AXIS[0] + r * way[:, 0], y, AXIS[2] + r * way[:, 2]], -1)
        n = unit(np.cross(np.roll(p, -1, 1) - np.roll(p, 1, 1), np.gradient(p, axis=0)))
        if n[10, :, 1].mean() < 0:
            n = -n
        k, c = np.meshgrid(np.arange(len(p) - 1), np.arange(N), indexing="ij")
        q = [(k * N + c).ravel(), (k * N + (c + 1) % N).ravel(), ((k + 1) * N + (c + 1) % N).ravel(), ((k + 1) * N + c).ravel()]
        f = np.concatenate([np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)])
        self.p, self.n, self.kind, self.rows = p.reshape(-1, 3), n.reshape(-1, 3), np.array(tone).ravel(), len(p)
        if (np.cross(self.p[f[:, 1]] - self.p[f[:, 0]], self.p[f[:, 2]] - self.p[f[:, 0]]) * self.n[f[:, 0]]).sum() < 0:
            f = f[:, ::-1]
        self.f = f
        # It moves with the body below, the roll with his neck, and the cloth between them shares it out.
        w = np.array([old.near(q)[2] for q in self.p]).reshape(len(p), N, -1)
        roll = ring(np.array([old.near(q)[2] for q in p[3] - (0, .012, 0)]), 30)
        s = np.array(share)[:, None, None]
        w = roll * ramp(s, .45, .05) + w * ramp(s, .05, .45)
        for _ in range(8):
            w[1:-1] = w[1:-1] * .5 + (w[:-2] + w[2:]) * .25
            w = ring(w.transpose(1, 0, 2), 1).transpose(1, 0, 2)
        self.w = w.reshape(-1, w.shape[-1])
        self.w /= self.w.sum(1, keepdims=True)

    def line_hat(self, brim, head, skull):
        """Close the crown above his head, so that nobody looks up into an empty hat."""
        r = np.linspace(.020, .132, 12)
        p = np.stack([AXIS[0] + r[:, None] * np.sin(self.th), np.zeros((12, N)), AXIS[2] + r[:, None] * np.cos(self.th)], -1).reshape(-1, 3)
        p[:, 1] = -brim.over(p) - .0050 + .0042 * np.tile(ramp(np.cos(self.th), .2, .7), 12)
        k, c = np.meshgrid(np.arange(11), np.arange(N), indexing="ij")
        q = [(k * N + c).ravel(), (k * N + (c + 1) % N).ravel(), ((k + 1) * N + (c + 1) % N).ravel(), ((k + 1) * N + c).ravel()]
        f = np.concatenate([np.stack([q[0], q[2], q[1]], 1), np.stack([q[0], q[3], q[2]], 1)])
        if np.cross(p[f[0, 1]] - p[f[0, 0]], p[f[0, 2]] - p[f[0, 0]])[1] > 0:
            f = f[:, ::-1]
        self.lining = p, f, np.tile(skull, (len(p), 1))

    def measure(self, p):
        """Share of the way from roll to hem, and height above the cloth."""
        d = p - AXIS
        k = ((np.arctan2(d[:, 0], d[:, 2]) + np.pi) / TAU * N).round().astype(int) % N
        q = np.stack([np.hypot(d[:, 0], d[:, 2]), p[:, 1]], 1) - self.a[k]
        s, high = (q * self.along[k]).sum(1) / self.long[k], (q * self.up[k]).sum(1)
        x = np.clip(s, 0, 1) * (self.STEPS - 1)
        i = np.minimum(x.astype(int), self.STEPS - 2)
        cloth = self.bulge[i, k] * (1 - x + i) + self.bulge[i + 1, k] * (x - i)
        return s, high - cloth, k, q[:, 0] + self.a[k, 0]

    def above(self, p):
        """Which points the cowl would leave sticking out on top."""
        s, high, k, r = self.measure(p)
        loose = (r < .235) & (p[:, 1] > self.low[k] + .014) & (p[:, 1] < 1.37)  # Torn ends beyond the hem.
        return (((s < .88) & (high > -.010)) | loose) & ~((r > .125) & (p[:, 1] > 1.372))  # Up there is his hat.

    def tuck(self, p):
        """Press what lies under the hem down, so that it does not show through the band."""
        s, high, k, r = self.measure(p)
        deep = np.clip(high + .0100, 0, .03) * ramp(s, .80, .86) * ramp(s, 1.10, 1.01) * (high < .05) * (p[:, 1] < 1.36)
        up, way = self.up[k], np.stack([np.sin(self.th[k]), np.cos(self.th[k])], 1)
        return p - np.stack([up[:, 0] * way[:, 0], up[:, 1], up[:, 0] * way[:, 1]], 1) * deep[:, None]

    def write(self, robe, trim, felt):
        """Coloured per corner, in linear light: the cloth is plain, so its folds are all there is to see."""
        p, c = self.p.reshape(self.rows, N, 3), self.kind.reshape(self.rows, N)
        bend = p[..., 1] - (np.roll(p[..., 1], 1, 0) + np.roll(p[..., 1], -1, 0)) / 2  # Valleys gather shade.
        bend[[0, -1]] = 0
        light = np.clip(1 + bend * 420, .55, 1.25)
        weave = 1 + .20 * (-1.0) ** np.add.outer(np.arange(self.rows), np.arange(N))
        tone = np.where((c >= 2)[..., None], np.array(trim) * np.where(c > 2, .42, weave)[..., None], np.array(robe) * np.where(c < 1, c, 1)[..., None] * light[..., None])
        q, g, v = self.lining
        weights, tone = np.concatenate([self.w, v]), np.concatenate([tone.reshape(-1, 3), np.tile(np.array(felt) * .9, (len(q), 1))])
        order = np.argsort(-weights, 1)[:, :4]
        top = np.take_along_axis(weights, order, 1)
        for key, value in dict(p=np.concatenate([self.p, q]), n=np.concatenate([self.n, np.tile(vec(0, -1, 0), (len(q), 1))]), c=np.clip(tone, 0, 1), f=np.concatenate([self.f, g + len(self.p)]), j=np.where(top > 1e-4, order, 0), w=top / top.sum(1, keepdims=True)).items():
            dump("cowl", key, value)


def earring(face):
    """His compass: a hoop, a disc with eight spokes, a spike below it and fine chains up to the rim of the ear."""
    low, high = (face.p[np.linalg.norm(face.p - world(vec(*q)), axis=1).argmin()] for q in ((-.0940, .0085, -.0510), (-.1020, .0340, -.0180)))
    s, out = Smith(), unit(vec(-1, .10, .30))
    side = unit(np.cross((0, 1, 0), out))
    up = np.cross(out, side)
    s.f = SimpleNamespace(c=low, o=out, s=side, a=up, R=0)
    lie = low + out * .0016
    hoop = lie + up * .0012
    a = np.arange(22) / 22 * TAU
    s.m.tube("metal", hoop + .0052 * (np.cos(a)[:, None] * up + np.sin(a)[:, None] * out), .0008, SILVER, 6, closed=True)
    c = lie - up * .0165 + out * .0022
    s.rim(c, (.0104, .0104), .0010, SILVER, 32)
    s.rim(c, (.0070, .0070), .0005, SILVER, 24)
    for k in range(8):
        t = k / 8 * TAU
        s.m.tube("metal", [c + r * (np.cos(t) * up + np.sin(t) * side) for r in (.002, .0104)], .0005, SILVER, 5)
    s.m.star("metal", c, up, out, .0098, .0012, GOLD, points=8, inner=.30, edge=.0003, tips=[1, .62] * 4)
    s.dome(c + out * .0008, (.0026, .0026, .0020), (.56, .28, .95))
    s.m.ball("metal", c - up * .0122, .0014, SILVER, 8, 6)
    s.m.tube("metal", [c - up * .0125, c - up * .0160, c - up * .0330], [.0008, .0019, .0002], SILVER, 6)
    for start, end, sag in ((c - side * .0100, high, .018), (c + side * .0100, hoop, .010)):
        t = np.linspace(0, 1, 26)[:, None]
        path = start * (1 - t) + (end + out * .0012) * t - up * sag * 4 * t * (1 - t) + out * .003 * np.sin(np.pi * t)
        s.m.tube("metal", path, .00034 + .00018 * (np.arange(26) % 2), SILVER, 4)
    return s.m
