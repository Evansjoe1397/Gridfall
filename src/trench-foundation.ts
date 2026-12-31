import * as THREE from 'three';
import { THE_TRENCH_ARENA } from '../shared/arenas.ts';
import { loadGameTexture } from './game-assets.ts';

type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };
type Point = [x: number, y: number, z: number];

export function trenchFoundationGeometry(span: number, trenchDepth: number, tileBottom: number) {
  const pitch = 1.92;
  const { width, height, trenchSquares } = THE_TRENCH_ARENA;
  const apronHalfX = width * pitch / 2 + 1;
  const apronHalfZ = height * pitch / 2 + 1;
  const apron = { minX: -apronHalfX, maxX: apronHalfX, minZ: -apronHalfZ, maxZ: apronHalfZ };
  const outer = { minX: -span / 2, maxX: span / 2, minZ: -span / 2, maxZ: span / 2 };
  const trenchX = trenchSquares!.map(label => (label.charCodeAt(0) - 65 - (width - 1) / 2) * pitch);
  const trenchZ = trenchSquares!.map(label => (Number(label.slice(1)) - 1 - (height - 1) / 2) * pitch);
  const recess = {
    minX: Math.min(...trenchX) - pitch / 2, maxX: Math.max(...trenchX) + pitch / 2,
    minZ: Math.min(...trenchZ) - pitch / 2, maxZ: Math.max(...trenchZ) + pitch / 2,
  };
  // Leave clearance above the backing so the playable tile meshes own the seams and picking.
  const apronY = tileBottom - 0.01;
  const recessY = apronY - trenchDepth;
  const outerY = recessY - 0.03;
  const bottomY = outerY - 0.42;
  const stone = new THREE.Color().setRGB(0.82, 0.86, 0.88);
  const earth = new THREE.Color().setRGB(1.12, 0.78, 0.48);
  const wall = new THREE.Color().setRGB(0.62, 0.66, 0.68);
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];

  const quad = (points: [Point, Point, Point, Point], color: THREE.Color, side = false) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z] = points[i];
      positions.push(x, y, z);
      uvs.push((side ? x + z : x) / pitch, (side ? y : -z) / pitch);
      colors.push(color.r, color.g, color.b);
    }
  };
  const surface = ({ minX, maxX, minZ, maxZ }: Bounds, y: number, color: THREE.Color) => {
    quad([[minX, y, minZ], [minX, y, maxZ], [maxX, y, maxZ], [maxX, y, minZ]], color);
  };
  const ring = (outside: Bounds, inside: Bounds, y: number) => {
    surface({ ...outside, maxX: inside.minX }, y, stone);
    surface({ ...outside, minX: inside.maxX }, y, stone);
    surface({ minX: inside.minX, maxX: inside.maxX, minZ: outside.minZ, maxZ: inside.minZ }, y, stone);
    surface({ minX: inside.minX, maxX: inside.maxX, minZ: inside.maxZ, maxZ: outside.maxZ }, y, stone);
  };
  const sides = ({ minX, maxX, minZ, maxZ }: Bounds, low: number, high: number, inward = false) => {
    const corners = [[minX, minZ], [minX, maxZ], [maxX, maxZ], [maxX, minZ]];
    if (inward) corners.reverse();
    corners.forEach(([x, z], i) => {
      const [nextX, nextZ] = corners[(i + 1) % corners.length];
      quad([[x, low, z], [nextX, low, nextZ], [nextX, high, nextZ], [x, high, z]], inward ? earth : wall, true);
    });
  };

  ring(outer, apron, outerY);
  sides(outer, bottomY, outerY);
  sides(apron, outerY, apronY);
  ring(apron, recess, apronY);
  sides(recess, recessY, apronY, true);
  surface(recess, recessY, earth);
  quad([[outer.minX, bottomY, outer.minZ], [outer.maxX, bottomY, outer.minZ],
    [outer.maxX, bottomY, outer.maxZ], [outer.minX, bottomY, outer.maxZ]], wall);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createTrenchFoundation(span: number, trenchDepth: number, tileBottom: number, anisotropy: number) {
  const material = new THREE.MeshStandardMaterial({ color: 0x526061, vertexColors: true, roughness: 0.93 });
  const foundation = new THREE.Mesh(trenchFoundationGeometry(span, trenchDepth, tileBottom), material);
  foundation.name = 'TrenchFoundation';
  foundation.receiveShadow = true;
  void loadGameTexture(`${import.meta.env.BASE_URL}textures/trench/base-1.png`).then((texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, anisotropy);
    material.map = texture;
    material.color.setScalar(0.8);
    material.needsUpdate = true;
  }).catch(error => console.error('Failed to load The Trench foundation texture.', error));
  return foundation;
}
