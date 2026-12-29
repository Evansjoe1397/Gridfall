import * as THREE from 'three';
import { CombatVisualPool } from './combat-visual-pool.ts';

type ImpactMesh = THREE.Mesh<THREE.IcosahedronGeometry, THREE.MeshBasicMaterial>;
const impacts: { mesh: ImpactMesh; age: number }[] = [];
const impactPool = new CombatVisualPool(() => new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 1),
  new THREE.MeshBasicMaterial({ color: 0xe4caff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true })), mesh => mesh, 3);
const direction = new THREE.Vector3();
const axis = new THREE.Vector3(1, 0, 0);
const worldToMissile = new THREE.Matrix4();
const wakeLength = 22;
const wakePosition = new THREE.Vector3();
const wakeTransform = new THREE.Matrix4();

export function createArcaneMissile(): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(0.11, 12, 8);
  geometry.scale(2.0, 0.75, 0.75);
  const root = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xeee0ff }));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), new THREE.MeshBasicMaterial({ color: 0x8c39ff, transparent: true, opacity: 0.23, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.set(1.8, 1, 1);
  root.add(halo);
  for (let index = 0; index < 2; index++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19 + index * 0.055, 0.012, 4, 28, Math.PI * 1.5), new THREE.MeshBasicMaterial({ color: index ? 0x689fff : 0xce85ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.name = 'ArcaneOrbit';
    ring.rotation.y = Math.PI / 2;
    root.add(ring);
  }
  // A four-component color attribute preserves the individual mote alphas.
  const colors = new THREE.InstancedBufferAttribute(new Float32Array(wakeLength * 4), 4);
  const color = new THREE.Color();
  for (let index = 0; index < wakeLength; index++) {
    color.setHex(index % 3 ? 0x9860ff : 0xb8dcff);
    colors.setXYZW(index, color.r, color.g, color.b, 0.6 * (1 - index / 23));
  }
  const geometryWake = new THREE.SphereGeometry(0.09, 6, 4).setAttribute('color', colors);
  const wake = new THREE.InstancedMesh(geometryWake, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }), wakeLength);
  wake.name = 'ArcaneWake';
  wake.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wake.frustumCulled = false; // The world-space trail follows a changing path.
  root.add(wake);
  root.add(new THREE.PointLight(0xa86bff, 2.5, 3));
  return root;
}

export function updateArcaneMissile(root: THREE.Mesh, points: THREE.Vector3[], progress: number, time: number): void {
  const segment = Math.min(points.length - 2, Math.floor(progress * (points.length - 1)));
  direction.subVectors(points[segment + 1], points[segment]).normalize();
  root.quaternion.setFromUnitVectors(axis, direction);
  root.updateWorldMatrix(true, false);
  worldToMissile.copy(root.matrixWorld).invert();
  root.children.forEach((child, index) => {
    if (child.name === 'ArcaneOrbit') child.rotation.x = time * 5 + index * 2.1;
    if (!(child instanceof THREE.InstancedMesh)) return;
    let count = 0;
    for (; count < wakeLength; count++) {
      const tailProgress = progress - ((count + 1) * 0.045) / (points.length - 1);
      if (tailProgress <= 0) break;
      const route = tailProgress * (points.length - 1);
      const segment = Math.min(points.length - 2, Math.floor(route));
      wakePosition.lerpVectors(points[segment], points[segment + 1], route - segment);
      const spiral = time * 9 - (count + 1) * 0.6;
      wakePosition.y += Math.sin(spiral) * 0.075;
      wakePosition.x += Math.cos(spiral) * 0.045;
      wakePosition.applyMatrix4(worldToMissile);
      const scale = 1 - count / 25;
      child.setMatrixAt(count, wakeTransform.makeScale(scale, scale, scale).setPosition(wakePosition));
    }
    child.count = count;
    child.visible = count > 0;
    if (count) child.instanceMatrix.needsUpdate = true;
  });
}

export function reserveArcaneImpacts() { return impactPool.reserve(3); }

export function spawnArcaneImpact(scene: THREE.Scene, position: THREE.Vector3): void {
  const mesh = impactPool.acquire();
  mesh.position.copy(position);
  mesh.scale.setScalar(1);
  mesh.rotation.y = 0;
  mesh.material.opacity = 0.8;
  scene.add(mesh);
  impacts.push({ mesh, age: 0 });
}

function releaseImpact(mesh: ImpactMesh) {
  mesh.removeFromParent();
  if (impactPool.retains(mesh)) return;
  mesh.geometry.dispose();
  mesh.material.dispose();
}

export function clearArcaneImpacts() {
  for (const { mesh } of impacts) releaseImpact(mesh);
  impacts.length = 0;
}

export function updateArcaneImpacts(delta: number): void {
  for (let index = impacts.length - 1; index >= 0; index--) {
    const impact = impacts[index];
    impact.age += delta;
    const progress = Math.min(1, impact.age / 0.35);
    impact.mesh.scale.setScalar(1 + progress * 5);
    impact.mesh.rotation.y = progress * 1.8;
    impact.mesh.material.opacity = (1 - progress) ** 2 * 0.8;
    if (progress === 1) {
      releaseImpact(impact.mesh);
      impacts.splice(index, 1);
    }
  }
}
