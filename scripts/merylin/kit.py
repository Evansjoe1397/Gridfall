"""Tailoring and metalwork tools shared by Merylin's garments."""
import math

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import figure as F

pi, tau = math.pi, 2 * math.pi
ramp, lerp = F.ramp, F.lerp
BRASS, DARKBRASS = (.96, .70, .30), (.62, .40, .17)


def vec(*v):
    return np.array(v, float)


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def weigh(W, p):
    return W if isinstance(W, str) else W(np.asarray(p, float).reshape(-1, 3))


class Cloth(F.Mesh):
    """Weights may also be a function of the points themselves."""

    def add(self, points, faces, weights, uv=None, tint=(1, 1, 1)):
        super().add(points, faces, weigh(weights, points) if callable(weights) else weights, uv, tint)

    def grid(self, rows, weights, *args, **options):
        super().grid(rows, weigh(weights, rows) if callable(weights) else weights, *args, **options)

    def tube(self, path, radii, weights, *args, **options):
        super().tube(path, radii, weigh(weights, path) if callable(weights) else weights, *args, **options)


def between(a, b, first, second, at=.5, soft=.18):
    """Weights that pass from one bone to the next across fraction `at` of a..b."""
    d = np.asarray(b, float) - a

    def apply(p):
        k = ramp((p - a) @ d / d.dot(d), at - soft, at + soft)
        return F.blend(len(p), **{first: 1 - k, second: k})
    return apply


class Patch:
    """A sampled surface. (u, v) in 0..1; it can be meshed, trimmed and embroidered at any offset."""

    def __init__(self, points, ref):
        self.P = P = np.asarray(points, float)
        du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0)
        if np.allclose(P[:, 0], P[:, -1], atol=1e-6):
            du[:, 0] = du[:, -1] = (P[:, 1] - P[:, -2]) / 2
        n = unit(np.cross(du, dv))
        s = np.sign((n * (P - np.asarray(ref, float))).sum(-1))
        self.sign = 1 if s.sum() >= 0 else -1  # One winding for the whole sheet.
        self.N = n * self.sign

    def sample(self, T, u, v):
        m, n = T.shape[:2]
        x, y = np.clip(u, 0, 1) * (n - 1), np.clip(v, 0, 1) * (m - 1)
        i, j = np.minimum(x.astype(int), n - 2), np.minimum(y.astype(int), m - 2)
        a, b = (x - i)[..., None], (y - j)[..., None]
        return (T[j, i] * (1 - a) + T[j, i + 1] * a) * (1 - b) + (T[j + 1, i] * (1 - a) + T[j + 1, i + 1] * a) * b

    def at(self, u, v, off=0):
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float))
        p = self.sample(self.P, u, v)
        return p + unit(self.sample(self.N, u, v)) * np.asarray(off)[..., None] if np.any(off) else p

    def normal(self, u, v):
        return unit(self.sample(self.N, np.asarray(u, float), np.asarray(v, float)))

    def grid(self, out, W, nu=None, nv=None, off=0, uv=None, tint=(1, 1, 1), tile=.30, inside=False):
        nv, nu = nv or self.P.shape[0], nu or self.P.shape[1]
        v, u = np.meshgrid(np.linspace(0, 1, nv), np.linspace(0, 1, nu), indexing="ij")
        p = self.at(u, v, off)
        if uv is None:
            lu = np.linalg.norm(np.diff(p, axis=1), axis=-1).mean(0)
            lv = np.linalg.norm(np.diff(p, axis=0), axis=-1).mean(1)
            uv = np.stack(np.meshgrid(np.concatenate([[0], np.cumsum(lu)]) / tile, np.concatenate([[0], np.cumsum(lv)]) / tile), -1)
        if np.ndim(tint) == 3:
            tint = np.broadcast_to(tint, p.shape).copy()
        out.grid(p, weigh(W, p), uv, tint, flip=(self.sign < 0) != inside)
        return p

    def ribbon(self, out, u, v, width, W, off=.0022, n=4, repeat=.16, inward=(0, -1), tint=(1, 1, 1)):
        """Trim laid along the curve u(t), v(t); `width` in metres runs toward `inward`."""
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float))
        e, base = 1e-3, self.at(u, v)
        rate = [np.linalg.norm(self.at(u + s * inward[0] * e, v + s * inward[1] * e) - base, axis=-1) / e for s in (1, -1)]
        rate = np.maximum(np.maximum(*rate), 1e-3)
        k = np.linspace(0, 1, n)
        rows = np.array([self.at(u + inward[0] * width * t / rate, v + inward[1] * width * t / rate, off * (1 + .5 * math.sin(pi * t))) for t in k])
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(base, axis=0), axis=1))]) / repeat
        strip = np.cross(rows[1, 0] - rows[0, 0], rows[0, 1] - rows[0, 0]).dot(self.normal(u[0], v[0]))
        out.grid(rows, weigh(W, rows), np.stack(np.broadcast_arrays(s[None], k[:, None]), -1), tint, flip=strip > 0)

    def cord(self, out, u, v, r, W, off=0, n=5, tint=BRASS):
        q = self.at(u, v, off)
        out.tube(q, r, weigh(W, q), n, tint)


class Caster:
    """Finds the outside of a form from an axis, as if fabric were laid on it."""

    def __init__(self, p, f):
        self.tree = BVHTree.FromPolygons([tuple(q) for q in p], [tuple(map(int, q)) for q in f])

    def ray(self, origin, d, far=1.2):
        origin, d = np.broadcast_arrays(np.asarray(origin, float), np.asarray(d, float))
        out = np.empty(d.shape[:-1])
        for i in np.ndindex(out.shape):
            hit = self.tree.ray_cast(Vector(origin[i] + d[i] * far), Vector(-d[i]), far)
            out[i] = far - hit[3] if hit[0] is not None else np.nan
        return out

    def radial(self, a, z, cy):
        a, z = np.broadcast_arrays(np.asarray(a, float), np.asarray(z, float))
        return self.ray(np.stack([0 * z, 0 * z + cy, z], -1), np.stack([np.sin(a), -np.cos(a), 0 * a], -1))


def frame(n, up=(0, 0, 1)):
    """Rows: right, up, out."""
    n = unit(n)
    x = unit(np.cross(up, n))
    return np.array([x, np.cross(n, x), n])


def torus(out, c, fr, R, r, W, n=20, m=6, tint=BRASS, sy=1.0):
    a = np.linspace(0, tau, n + 1)[:-1]
    rows = []
    for b in np.linspace(0, tau, m + 1)[:-1]:
        q = np.stack([(R + r * math.cos(b)) * np.cos(a), (R * sy + r * math.cos(b)) * np.sin(a), r * math.sin(b) + 0 * a], -1)
        rows.append(np.asarray(c) + q @ fr)
    rows.append(rows[0])
    out.grid(rows, W, tint=tint, closed=True)


def solid_star(out, c, fr, R, W, points=8, inner=.32, h=.004, minor=.64, spin=pi / 2, tint=BRASS):
    n = points * 2
    ring = [(R * ((1 if k % 4 == 0 else minor) if k % 2 == 0 else inner)) * vec(math.cos(spin + tau * k / n), math.sin(spin + tau * k / n), 0) for k in range(n)]
    p = np.array([vec(0, 0, h), vec(0, 0, -h)] + ring)
    # Split faces keep the facets crisp under smooth shading.
    q, f = [], []
    for k in range(n):
        for tri in ((0, 2 + k, 2 + (k + 1) % n), (1, 2 + (k + 1) % n, 2 + k)):
            f.append((len(q), len(q) + 1, len(q) + 2))
            q += [p[i] for i in tri]
    out.add(np.asarray(c) + np.array(q) @ fr, f, W, tint=tint)


def wheel(out, c, n, R, W, up=(0, 0, 1), gem=None):
    """Her eight-spoked star medallion."""
    fr, c = frame(n, up), np.asarray(c, float)
    torus(out, c, fr, R, R * .13, W, 20, 5)
    torus(out, c + fr[2] * R * .03, fr, R * .78, R * .05, W, 16, 3, DARKBRASS)
    a = np.linspace(0, tau, 17)[:-1]
    rows = [c + (np.stack([k * np.cos(a), k * np.sin(a), 0 * a - R * .05], -1)) @ fr for k in (R * .02, R * .95)]
    out.grid(rows, W, tint=(.20, .10, .22), closed=True, flip=True)
    for k in range(8):
        d = math.cos(tau * k / 8) * fr[0] + math.sin(tau * k / 8) * fr[1]
        out.ball(c + d * R * 1.02, R * .11, W, 5, 3, BRASS)
    solid_star(out, c + fr[2] * R * .10, fr, R * .74, W, h=R * .20)
    (gem or out).ball(c + fr[2] * R * .24, R * .17, W, 8, 4, (.55, .16, .95) if gem else (1, .82, .45))


def chain(out, path, W, link=.0105, r=.0018, tint=BRASS):
    P = np.asarray(path, float)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    n = max(2, int(s[-1] / (link * 1.35)))
    k = np.linspace(0, s[-1], n)
    Q = np.stack([np.interp(k, s, P[:, i]) for i in range(3)], -1)
    T = unit(np.gradient(Q, axis=0))
    for i in range(n):
        side = unit(np.cross(T[i], (0, -1, .2)))
        nrm = side if i % 2 else np.cross(T[i], side)
        fr = np.array([T[i], unit(np.cross(nrm, T[i])), unit(nrm)])
        torus(out, Q[i], fr, link, r, W, 6, 3, tint, .62)


def sag(a, b, drop, n=24, push=.0):
    t = np.linspace(0, 1, n)[:, None]
    return lerp(np.asarray(a), np.asarray(b), t) + vec(0, -push, -drop) * (4 * t * (1 - t))


def tassel(out, c, W, L=.11, R=.018):
    c = np.asarray(c, float)
    out.ball(c, (R * .9, R * .9, R), W, 10, 6, BRASS)
    out.tube([c - (0, 0, .012), c - (0, 0, .026)], [R * .95, R * .8], W, 12, DARKBRASS)
    for i in range(12):
        a, k = i * 2.4, math.sqrt((i + .5) / 12)
        d = vec(math.cos(a), math.sin(a), 0) * k
        out.tube([c - (0, 0, .024) + d * R * .5, c - (0, 0, .058) + d * R * .95, c - (0, 0, .024 + L * (.92 + .08 * math.sin(i * 7))) + d * R * 1.15],
                 [.0040, .0043, .0022], W, 4, (.95, .70, .32) if i % 3 else (.74, .48, .20))


def limb(A, B, stops, n=40, squash=1.0, nose=(0, -1, 0), wave=None):
    """Surface of revolution between two joints: stops = [(t, radius), ...]."""
    A, B = np.asarray(A, float), np.asarray(B, float)
    d = unit(B - A)
    x = unit(np.asarray(nose, float) - d * np.dot(nose, d))
    y = np.cross(d, x)
    a = np.linspace(0, tau, n + 1)
    rows = []
    for t, r in stops:
        rr = r * (1 + (wave(t, a) if wave else 0))
        rows.append(A + (B - A) * t + (rr * np.cos(a))[:, None] * x + (rr * squash * np.sin(a))[:, None] * y)
    return Patch(np.array(rows), np.array([[A + (B - A) * t] * (n + 1) for t, _ in stops]))


def hermite(y, q):
    """Smooth curve through evenly spaced control points."""
    y, i = np.asarray(y, float), min(int(q), len(y) - 2)
    t = q - i
    m0 = (y[i + 1] - y[i - 1]) / 2 if i else y[1] - y[0]
    m1 = (y[i + 2] - y[i]) / 2 if i + 2 < len(y) else y[-1] - y[-2]
    return (2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * m0 + (-2 * t ** 3 + 3 * t ** 2) * y[i + 1] + (t ** 3 - t ** 2) * m1


def spline(points, n):
    points = np.asarray(points, float)
    return np.array([hermite(points, q) for q in np.linspace(0, len(points) - 1, n)])


def fold(a, seed, n):
    """Soft ridges with sharp valleys, irregular around the body."""
    q = a * n + 1.3 * np.sin(a * 3 + seed) + .8 * np.sin(a * 5 - seed * 2)
    return (1 - np.abs(np.sin(q / 2)) ** .8) * 2 - .8
