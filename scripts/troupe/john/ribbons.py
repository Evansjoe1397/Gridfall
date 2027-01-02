"""The two ribbons of the mitre: ropes that hang from the hat and lie on the collar and the hood, and never pass through them."""
import math

import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

import dress as D_
import rig as R
import stage as T
from kit import unit, vec

AXIS_Y, REACH = .020, np.radians(125)  # The collar is measured from a line through his neck.
GAP = .0165  # Gold trim of the collar, and half the ribbon.
Z0, Z1, NZ, NA = 1.30, 2.12, 83, 101
BACK, CLING = vec(0, 1, 0), np.array([0, .12, .4, .8, 1, 1])


def surface():
    """How far collar and hood reach from the neck, by angle from his back and by height; a ribbon's width is added."""
    points, faces = [], []
    for grid in D_.OVER:
        n, m = grid.shape[:2]
        start = sum(len(p) for p in points)
        points.append(grid.reshape(-1, 3))
        i = np.arange((n - 1) * m).reshape(n - 1, m)[:, :-1].ravel() + start
        faces += np.stack([i, i + 1, i + 1 + m, i + m], -1).tolist()
    tree = BVHTree.FromPolygons(np.concatenate(points).tolist(), faces)
    a, z = np.linspace(-REACH, REACH, NA), np.linspace(Z0, Z1, NZ)
    far = np.zeros((NZ, NA))
    for i, h in enumerate(z):
        for j, q in enumerate(a):
            way = Vector((math.sin(q), math.cos(q), 0))
            hit = tree.ray_cast(Vector((0, AXIS_Y, h)) + way * .8, -way, .8)[0]
            far[i, j] = math.hypot(hit.x, hit.y - AXIS_Y) if hit else 0
    wide = np.max([np.roll(far, k, 1) for k in range(-3, 4)], 0)
    wide = np.max([wide] + [np.roll(wide, k, 0) for k in (-1, 1)], 0)
    for _ in range(2):  # Smoothed, but never below the cloth itself.
        soft = wide.copy()
        soft[1:-1] = (wide[:-2] + 2 * wide[1:-1] + wide[2:]) / 4
        soft[:, 1:-1] = (soft[:, :-2] + 2 * soft[:, 1:-1] + soft[:, 2:]) / 4
        wide = np.maximum(soft, far)
    high = wide.copy()  # Above the rim it goes straight up: what hangs outside never slips into the collar.
    for i in range(1, NZ):
        high[i] = np.where((wide[i] < .5 * high[i - 1]) | (high[i - 1] > wide[i]) & (z[i] > 1.97), high[i - 1], wide[i])
    return wide, high


def turn(way, out):
    """A frame along the ribbon whose flat side looks outwards."""
    way = unit(way)
    out = unit(out - way * (out @ way))
    return np.stack([way, out, np.cross(way, out)], 1)


class John(T.Actor):
    far = None

    def reset(self):
        super().reset()
        self.rope = self.pace = None
        if John.far is None:
            John.far = surface()

    def needed(self, p, kind=0):
        """How far from his neck the cloth reaches at these points, given in the space of his chest."""
        x, y, z = p[..., 0], p[..., 1] - AXIS_Y, p[..., 2]
        a = np.arctan2(x, y)
        u, v = (a + REACH) / (2 * REACH) * (NA - 1), (z - Z0) / (Z1 - Z0) * (NZ - 1)
        inside = (u > 0) & (u < NA - 1) & (v > 0) & (v < NZ - 1)
        i, j = np.clip(v.astype(int), 0, NZ - 2), np.clip(u.astype(int), 0, NA - 2)
        fv, fu, q = np.clip(v - i, 0, 1), np.clip(u - j, 0, 1), John.far[kind]
        need = (q[i, j] * (1 - fu) + q[i, j + 1] * fu) * (1 - fv) + (q[i + 1, j] * (1 - fu) + q[i + 1, j + 1] * fu) * fv
        return np.where(inside, need, 0)

    def outside(self, p):
        """Push points out of collar and hood."""
        return np.concatenate([self.push(p[:, :2], 0), self.push(p[:, 2:], 1)], 1)

    def push(self, p, kind):
        x, y = p[..., 0], p[..., 1] - AXIS_Y
        r, need = np.maximum(np.hypot(x, y), 1e-6), self.needed(p, kind)
        push = np.maximum(need + GAP * np.minimum(need / .1, 1) - r, 0)
        return np.stack([x / r * push, y / r * push, 0 * r], -1)

    def pose(self, p, dt, wind, extra):
        D, pos = super().pose(p, dt, wind, extra)
        rest = np.stack([R.RIBBON, R.RIBBON * (-1, 1, 1)])
        long = np.linalg.norm(np.diff(rest, axis=1), axis=-1)[..., None]
        hat, chest = np.array(D["Hat"].to_matrix()), np.array(D["Chest"].to_matrix())
        hat_at, chest_at = np.array(pos["Hat"]), np.array(pos["Chest"])
        h0, c0 = np.array(self.head["Hat"]), np.array(self.head["Chest"])
        pin = (rest[:, 0] - h0) @ hat.T + hat_at
        lie = float(p["lie"])
        if self.rope is None:
            self.rope, self.pace = (rest - c0) @ chest.T + chest_at, np.zeros_like(rest)
            self.was = (pin.copy(), chest.copy(), chest_at.copy())
        x, v = self.rope, self.pace
        pin0, ch0, ca0 = self.was
        steps = 4
        h = dt / steps
        air = np.array(Vector(wind)) * 5
        for s in range(1, steps + 1):
            k = s / steps
            held, c, at = pin0 + (pin - pin0) * k, ch0 + (chest - ch0) * k, ca0 + (chest_at - ca0) * k
            # Weight, half of it down his back; and the lower half clings to the hood, so that it stays there when he bows or turns his head.
            mine = (x - at) @ c + c0
            r = np.maximum(np.hypot(mine[..., 0], mine[..., 1] - AXIS_Y), 1e-6)
            off = np.maximum(r - self.needed(mine) - GAP, 0) * np.minimum(1, CLING * 1.5)
            side = np.sign(rest[:, :, 0]) * np.interp(-mine[..., 2], -R.RIBBON[:, 2], R.RIBBON[:, 0]) - mine[..., 0]
            hold = np.stack([side * 260 * CLING - mine[..., 0] / r * off * 160, -(mine[..., 1] - AXIS_Y) / r * off * 160, np.zeros_like(r)], -1)
            v = (v + (vec(0, 0, -5) + (hold + vec(0, 0, -9)) @ c.T + air) * h) * math.exp(-7 * h)
            old = x.copy()
            x = x + v * h
            x[:, 0] = held
            touch = np.zeros(x.shape[:2])
            for turnround in range(9):
                for i in range(5):
                    d = x[:, i + 1] - x[:, i]
                    size = np.linalg.norm(d, axis=-1, keepdims=True)
                    fix = d * (1 - long[:, i] / np.maximum(size, 1e-6))
                    if i:
                        x[:, i] += fix * .5
                        x[:, i + 1] -= fix * .5
                    else:
                        x[:, 1] -= fix
                for q in (0, .5) if turnround % 2 else (0, .25, .75):  # Joints, and points between them.
                    m = x[:, :-1] * (1 - q) + x[:, 1:] * q if q else x
                    push = self.outside((m - at) @ c + c0) @ c.T
                    push[..., 2] += np.maximum(.016 * lie - m[..., 2] - push[..., 2], 0) if lie else 0
                    hit = np.linalg.norm(push, axis=-1) > 1e-5
                    if q:
                        size = (1 - q) ** 2 + q ** 2
                        x[:, :-1] += push * (1 - q) / size
                        x[:, 1:] += push * q / size
                    else:
                        x += push
                        touch = np.maximum(touch, hit)
                # Slack bulges away from his back, never sideways.
                mine = (x[:, :4] - at) @ c + c0
                slip = np.zeros((2, 4, 3))
                slip[:, 1:3, 0] = (mine[:, :1, 0] + (mine[:, 3:, 0] - mine[:, :1, 0]) * vec(1 / 3, 2 / 3, 0)[:2] - mine[:, 1:3, 0]) * .6
                x[:, :4] += slip @ c.T
                x[:, 0] = held
            v = (x - old) / h
            # Cloth on cloth: what lies on him goes along with him.
            carried = ((x - at) @ c @ ch0.T + ca0 - (x - at) @ c @ chest.T - chest_at) / -dt
            grip = (1 - math.exp(-4 * h)) * touch[..., None]
            v = v * (1 - grip) + carried * grip
            fast = np.linalg.norm(v, axis=-1, keepdims=True)
            v = v * np.minimum(1, 3.2 / np.maximum(fast, 1e-6))
        self.rope, self.pace, self.was = x, v, (pin.copy(), chest.copy(), chest_at.copy())
        for n, side in enumerate("LR"):
            for i in range(5):
                name, last = f"Ribbon{side}{i + 1}", f"Ribbon{side}{i}" if i else "Hat"
                way = x[n, i + 1] - x[n, i]
                mid = ((x[n, i + 1] + x[n, i]) / 2 - chest_at) @ chest + c0
                out = chest @ unit(vec(mid[0] * .6, mid[1] - AXIS_Y, 0))
                k = (.35, .75, 1, 1, 1)[i]
                out = unit(out * k + hat @ BACK * (1 - k))
                mid0 = (rest[n, i + 1] + rest[n, i]) / 2
                out0 = unit(unit(vec(mid0[0] * .6, mid0[1] - AXIS_Y, 0)) * k + BACK * (1 - k))
                q = Matrix((turn(way, out) @ turn(rest[n, i + 1] - rest[n, i], out0).T).tolist()).to_quaternion()
                pos[name] = pos[last] + D[last] @ (self.head[name] - self.head[last])
                D[name] = q
        return D, pos


T.E.Actor = John
