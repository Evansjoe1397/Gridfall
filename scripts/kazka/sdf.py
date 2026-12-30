"""Small signed-distance sculpting kit: numpy fields, meshed by OpenVDB."""
import numpy as np
import openvdb


class Field:
    """A block of clay. Coordinates are (x, y, z); the character faces -Y."""

    def __init__(self, low, high, voxel):
        self.low, self.voxel = np.array(low, float), voxel
        n = np.ceil((np.array(high) - self.low) / voxel).astype(int) + 1
        axes = [self.low[i] + voxel * np.arange(n[i]) for i in range(3)]
        self.x, self.y, self.z = np.meshgrid(*axes, indexing="ij")
        self.d = np.full(self.x.shape, 1.0)

    # Primitives return distances and never modify the block.
    def ellipsoid(self, c, r, roll=0.0, pitch=0.0):
        x, y, z = self.x - c[0], self.y - c[1], self.z - c[2]
        if roll:
            x, z = x * np.cos(roll) + z * np.sin(roll), z * np.cos(roll) - x * np.sin(roll)
        if pitch:
            y, z = y * np.cos(pitch) + z * np.sin(pitch), z * np.cos(pitch) - y * np.sin(pitch)
        k0 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
        k1 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)

    def cone(self, a, b, ra, rb):
        """Capsule whose radius changes from ra to rb."""
        a, b = np.array(a, float), np.array(b, float)
        ab = b - a
        px, py, pz = self.x - a[0], self.y - a[1], self.z - a[2]
        t = np.clip((px * ab[0] + py * ab[1] + pz * ab[2]) / ab.dot(ab), 0, 1)
        return np.sqrt((px - t * ab[0]) ** 2 + (py - t * ab[1]) ** 2 + (pz - t * ab[2]) ** 2) - (ra + (rb - ra) * t)

    def path(self, points, radii, k=0.0):
        d = None
        for i in range(len(points) - 1):
            part = self.cone(points[i], points[i + 1], radii[i], radii[i + 1])
            d = part if d is None else smin(d, part, k)
        return d

    def add(self, d, k=0.0):
        self.d = smin(self.d, d, k)

    def cut(self, d, k=0.0):
        self.d = -smin(-self.d, d, k)

    def mesh(self):
        grid = openvdb.FloatGrid(1.0)
        grid.copyFromArray(self.d.astype(np.float32))
        grid.transform = openvdb.createLinearTransform(self.voxel)
        points, quads = grid.convertToQuads(0.0)
        # OpenVDB winds quads inward relative to Blender.
        return points + self.low, quads[:, ::-1]


def smin(a, b, k):
    if not k:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6
