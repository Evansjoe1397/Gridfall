import * as THREE from 'three';
import { disposeCharacterHologram } from './characterHologram.ts';

// SkeletonUtils.clone borrows geometry and materials. Some characters clone
// only selected materials, and some copy a weapon geometry before editing it.
// Track the resources by identity so these private copies can still be freed.
type ModelResource = THREE.BufferGeometry | THREE.Material | THREE.Skeleton;
const shared = new WeakSet<ModelResource>();

export function shareModelGeometry(geometry: THREE.BufferGeometry) {
  shared.add(geometry);
}

function collect(root: THREE.Object3D, resources: WeakSet<ModelResource> | Set<ModelResource>, retiring: boolean) {
  root.traverse(part => {
    if (part instanceof THREE.Sprite) {
      resources.add(part.material); // The quad geometry belongs to Three.js.
      return;
    }
    if (retiring && (part instanceof THREE.InstancedMesh || part instanceof THREE.PointLight)) part.dispose();
    if (!(part instanceof THREE.Mesh || part instanceof THREE.Line || part instanceof THREE.Points)) return;
    if (part instanceof THREE.SkinnedMesh && part.skeleton) resources.add(part.skeleton);
    if (retiring && part instanceof THREE.Mesh) disposeCharacterHologram(part);
    resources.add(part.geometry);
    if (Array.isArray(part.material)) part.material.forEach(material => resources.add(material));
    else resources.add(part.material);
  });
}

export function registerModelTemplate(template: THREE.Object3D) {
  collect(template, shared, false);
}

/** For private character and arena instances. Textures belong to the asset
 * cache or the effect that created them, never to a material clone. */
export function disposeModelResources(root: THREE.Object3D) {
  const resources = new Set<ModelResource>();
  collect(root, resources, true);
  for (const resource of resources) if (!shared.has(resource)) resource.dispose();
}

export function fitArenaProp(model: THREE.Object3D, targetSize: THREE.Vector3 | number) {
  const sourceSize = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (sourceSize.x <= 0 || sourceSize.y <= 0 || sourceSize.z <= 0) throw new Error(`${model.name} has invalid bounds.`);
  if (typeof targetSize === 'number') model.scale.setScalar(targetSize / sourceSize.y);
  else model.scale.copy(targetSize).divide(sourceSize);
  model.position.y -= new THREE.Box3().setFromObject(model).min.y;
}
