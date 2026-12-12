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

type Corner = { point: THREE.Vector3; normal: THREE.Vector3; uv: THREE.Vector2 };

// Interpolate from the inside endpoint in either winding so adjacent
// triangles agree on the new vertex, including across UV seams.
function clipPanel(polygon: Corner[], plane: THREE.Vector3) {
  const result: Corner[] = [];
  let previous = polygon[polygon.length - 1];
  let distance = previous.point.dot(plane);
  for (const current of polygon) {
    const next = current.point.dot(plane);
    if (distance * next < 0) {
      const inside = distance > 0 ? previous : current;
      const outside = distance > 0 ? current : previous;
      const t = Math.max(distance, next) / Math.abs(distance - next);
      result.push({
        point: inside.point.clone().lerp(outside.point, t),
        normal: inside.normal.clone().lerp(outside.normal, t),
        uv: inside.uv.clone().lerp(outside.uv, t),
      });
    }
    if (next >= 0) result.push(current);
    previous = current;
    distance = next;
  }
  return result;
}

// Each panel meets its four neighbours at 45 degrees through the crate centre.
function cratePanels(geometry: THREE.BufferGeometry, core: THREE.Vector3) {
  const { position, normal, uv } = geometry.attributes;
  const faces = [
    new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
    new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
  ];
  const panels = faces.map(face => ({
    planes: faces.filter(other => face.dot(other) === 0).map(other => face.clone().sub(other)),
    positions: [] as number[], normals: [] as number[], uvs: [] as number[],
  }));
  const triangle = Array.from({ length: 3 }, () => ({
    point: new THREE.Vector3(), normal: new THREE.Vector3(), uv: new THREE.Vector2(),
  }));
  for (let i = 0; i < position.count; i += 3) {
    triangle.forEach((v, j) => {
      v.point.fromBufferAttribute(position, i + j).sub(core);
      v.normal.fromBufferAttribute(normal, i + j);
      v.uv.set(uv.getX(i + j), uv.getY(i + j));
    });
    for (const panel of panels) {
      let polygon = triangle;
      for (const plane of panel.planes) {
        if (polygon.every(v => v.point.dot(plane) >= 0)) continue;
        polygon = clipPanel(polygon, plane);
        if (polygon.length < 3) break;
      }
      for (let j = 2; j < polygon.length; j++) {
        for (const v of [polygon[0], polygon[j - 1], polygon[j]]) {
          panel.positions.push(v.point.x + core.x, v.point.y + core.y, v.point.z + core.z);
          panel.normals.push(v.normal.x, v.normal.y, v.normal.z);
          panel.uvs.push(v.uv.x, v.uv.y);
        }
      }
    }
  }
  return panels.filter(panel => panel.positions.length).map(panel => {
    const shard = new THREE.BufferGeometry();
    shard.setAttribute('position', new THREE.Float32BufferAttribute(panel.positions, 3));
    shard.setAttribute('normal', new THREE.Float32BufferAttribute(panel.normals, 3));
    shard.setAttribute('uv', new THREE.Float32BufferAttribute(panel.uvs, 2));
    thickenShard(shard, core);
    return shard;
  });
}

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
    // The broken planks and fallback are already separate solid pieces.
    const solid = model.name === 'WoodenBoxProceduralFallback' || model.name === 'DamagedCrateBoards';
    const panels = solid ? [geometry] : cratePanels(geometry, core);
    for (const shard of panels) {
      shard.computeBoundingBox();
      const pivot = shard.boundingBox!.getCenter(new THREE.Vector3());
      shard.translate(-pivot.x, -pivot.y, -pivot.z);
      const material: THREE.Material = source.material.clone();
      if (!shard.hasAttribute('color')) material.vertexColors = false;
      material.side = THREE.FrontSide;
      material.transparent = true;
      const mesh = new THREE.Mesh(shard, material);
      mesh.position.copy(pivot);
      mesh.castShadow = source.castShadow;
      mesh.receiveShadow = source.receiveShadow;
      fragments.push(mesh);
    }
    if (!panels.includes(geometry)) geometry.dispose();
  });
  return fragments;
}
