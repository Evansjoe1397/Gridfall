import * as THREE from 'three';

// Weld by position only for edge matching. The render vertices keep their UV
// seams and their original normals on the painted faces.
function thickenShard(shard: THREE.BufferGeometry, core: THREE.Vector3) {
  const pos = shard.getAttribute('position');
  const normal = shard.getAttribute('normal');
  const uv = shard.getAttribute('uv');
  const vertexIds = new Map<string, number>();
  const ids = Array.from({ length: pos.count }, (_, i) => {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].join(',');
    const id = vertexIds.get(key) ?? vertexIds.size;
    vertexIds.set(key, id);
    return id;
  });
  const edges = new Map<number, [number, number, number]>();
  const triangles: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    triangles.push(i, i + 1, i + 2);
    for (let j = 0; j < 3; j++) {
      const a = i + j, b = i + (j + 1) % 3;
      const key = Math.min(ids[a], ids[b]) * vertexIds.size + Math.max(ids[a], ids[b]);
      if (edges.has(key)) edges.delete(key);
      else edges.set(key, [a, b, i + (j + 2) % 3]);
    }
  }
  if (!edges.size) return;
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [];
  const point = new THREE.Vector3();
  for (const inner of [false, true]) {
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i);
      if (inner) point.lerp(core, .2);
      positions.push(point.x, point.y, point.z);
      point.fromBufferAttribute(normal, i);
      if (inner) point.negate();
      normals.push(point.x, point.y, point.z);
      uvs.push(uv.getX(i), uv.getY(i));
    }
  }
  for (let i = pos.count; i < 2 * pos.count; i += 3) triangles.push(i + 2, i + 1, i);
  const along = new THREE.Vector3(), inward = new THREE.Vector3();
  for (const [a, b, c] of edges.values()) {
    point.fromBufferAttribute(pos, a);
    along.fromBufferAttribute(pos, b).sub(point);
    inward.copy(core).sub(point);
    const rimNormal = inward.cross(along).normalize();
    const start = positions.length / 3;
    for (const i of [a, b, a + pos.count, b + pos.count]) {
      positions.push(positions[3*i], positions[3*i+1], positions[3*i+2]);
      normals.push(rimNormal.x, rimNormal.y, rimNormal.z);
      const outer = i % pos.count;
      // Sample a strip inside this triangle's atlas island for the cut edge.
      const inset = i >= pos.count ? .65 : 0;
      uvs.push(THREE.MathUtils.lerp(uv.getX(outer), uv.getX(c), inset),
        THREE.MathUtils.lerp(uv.getY(outer), uv.getY(c), inset));
    }
    triangles.push(start + 1, start, start + 2, start + 1, start + 2, start + 3);
  }
  shard.setIndex(triangles);
  shard.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shard.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  shard.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
}

// Partition the visible shell along existing triangle edges. Positions, normals
// and atlas coordinates stay attached even across the crate's UV seams.
export function fractureCrate(root: THREE.Group, model: THREE.Object3D) {
  root.updateWorldMatrix(true, true);
  const inverseRoot = root.matrixWorld.clone().invert();
  const fragments: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  model.traverseVisible(source => {
    if (!(source instanceof THREE.Mesh) || Array.isArray(source.material)) return;
    const geometry: THREE.BufferGeometry = source.geometry.index
      ? source.geometry.toNonIndexed() : source.geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverseRoot, source.matrixWorld));
    geometry.computeBoundingBox();
    const core = geometry.boundingBox!.getCenter(new THREE.Vector3());
    const position = geometry.getAttribute('position');
    // Stagger the breaks on the four walls and across the lid and base.
    const seeds: THREE.Vector3[] = [];
    for (const sign of [-1, 1]) {
      for (const offset of [-0.34, 0.34]) {
        seeds.push(new THREE.Vector3(sign * .65, .68 + offset * sign, offset));
        seeds.push(new THREE.Vector3(offset, .68 - offset * sign, sign * .65));
        seeds.push(new THREE.Vector3(offset, .68 + sign * .66, offset * sign * .45));
      }
    }
    const parts = seeds.map(() => [] as number[]);
    const center = new THREE.Vector3();
    const vertex = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 3) {
      center.fromBufferAttribute(position, i)
        .add(vertex.fromBufferAttribute(position, i + 1))
        .add(vertex.fromBufferAttribute(position, i + 2)).multiplyScalar(1 / 3);
      let nearest = 0;
      let distance = Infinity;
      for (let j = 0; j < seeds.length; j++) {
        const d = center.distanceToSquared(seeds[j]);
        if (d < distance) { distance = d; nearest = j; }
      }
      parts[nearest].push(i, i + 1, i + 2);
    }
    for (const indices of parts) {
      if (!indices.length) continue;
      const shard = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(geometry.attributes)) {
        const values = new Float32Array(indices.length * attribute.itemSize);
        indices.forEach((index, i) => {
          for (let k = 0; k < attribute.itemSize; k++)
            values[i * attribute.itemSize + k] = attribute.getComponent(index, k);
        });
        shard.setAttribute(name, new THREE.BufferAttribute(values, attribute.itemSize));
      }
      thickenShard(shard, core);
      shard.computeBoundingBox();
      const pivot = shard.boundingBox!.getCenter(new THREE.Vector3());
      shard.translate(-pivot.x, -pivot.y, -pivot.z);
      const material: THREE.Material = source.material.clone();
      material.side = THREE.FrontSide;
      material.transparent = true;
      const mesh = new THREE.Mesh(shard, material);
      mesh.position.copy(pivot);
      mesh.castShadow = source.castShadow;
      mesh.receiveShadow = source.receiveShadow;
      fragments.push(mesh);
    }
    geometry.dispose();
  });
  return fragments;
}
