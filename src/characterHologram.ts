import * as THREE from 'three';

type Materials = THREE.Material | THREE.Material[];
const surfaces = new WeakMap<THREE.Mesh, { original: Materials; hologram: Materials; castShadow: boolean }>();

/** A retired mesh may still have its original or alternate surface selected. */
export function disposeCharacterHologram(mesh: THREE.Mesh) {
  const materials = surfaces.get(mesh);
  if (!materials) return;
  mesh.material = materials.original;
  mesh.castShadow = materials.castShadow;
  surfaces.delete(mesh);
  for (const material of Array.isArray(materials.hologram) ? materials.hologram : [materials.hologram]) material.dispose();
}

/** Spell effects retain their own shaders and animation-controlled materials. */
export function applyCharacterHologram(model: THREE.Object3D, active: boolean, create: (source: Materials) => Materials) {
  model.traverse(child => {
    if (!(child instanceof THREE.Mesh) || child.userData.characterEffect) return;
    let materials = surfaces.get(child);
    if (!materials) {
      if (!active) return;
      materials = { original: child.material, hologram: create(child.material), castShadow: child.castShadow };
      surfaces.set(child, materials);
    }
    child.material = active ? materials.hologram : materials.original;
    child.castShadow = active ? false : materials.castShadow;
  });
}
