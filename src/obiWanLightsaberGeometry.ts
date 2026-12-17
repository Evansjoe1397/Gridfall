import * as THREE from 'three';

// The blade in obi-wan-optimized.glb is tilted in mesh space. This plane
// follows the end of the metal emitter where the narrow blade begins.
const bladeAxis = new THREE.Vector3(0.33885, 0.93097, -0.13590).normalize();
const bladeBase = 0.036;

type SurfaceVertex = { from: number; to: number; amount: number };

export function splitObiWanLightsaberGeometry(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position');
  const point = new THREE.Vector3();
  const distances = Array.from({ length: position.count }, (_, index) =>
    bladeAxis.dot(point.fromBufferAttribute(position, index)) - bladeBase);
  const indices = geometry.getIndex();
  const indexCount = indices?.count ?? position.count;

  function geometryPart(side: number) {
    const triangles: SurfaceVertex[] = [];
    for (let offset = 0; offset < indexCount; offset += 3) {
      const face = indices
        ? [indices.getX(offset), indices.getX(offset + 1), indices.getX(offset + 2)]
        : [offset, offset + 1, offset + 2];
      const polygon: SurfaceVertex[] = [];
      for (let edge = 0; edge < 3; edge++) {
        const from = face[edge];
        const to = face[(edge + 1) % 3];
        const start = distances[from] * side;
        const end = distances[to] * side;
        if (start >= 0) polygon.push({ from, to: from, amount: 0 });
        if (start * end < 0) polygon.push({ from, to, amount: start / (start - end) });
      }
      for (let i = 1; i < polygon.length - 1; i++) {
        triangles.push(polygon[0], polygon[i], polygon[i + 1]);
      }
    }

    const result = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const values = new Float32Array(triangles.length * attribute.itemSize);
      let offset = 0;
      for (const { from, to, amount } of triangles) {
        for (let component = 0; component < attribute.itemSize; component++) {
          values[offset++] = THREE.MathUtils.lerp(attribute.getComponent(from, component), attribute.getComponent(to, component), amount);
        }
      }
      result.setAttribute(name, new THREE.BufferAttribute(values, attribute.itemSize));
    }
    return result;
  }

  const hilt = geometryPart(-1);
  const blade = geometryPart(1);
  const bladeOrigin = bladeAxis.clone().multiplyScalar(bladeBase);
  const bladeRotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), bladeAxis);
  // The reveal shader runs along local Y, starting at zero at the emitter.
  blade.translate(-bladeOrigin.x, -bladeOrigin.y, -bladeOrigin.z);
  blade.applyQuaternion(bladeRotation.clone().invert());
  blade.computeBoundingBox();
  return { hilt, blade, bladeOrigin, bladeRotation };
}
