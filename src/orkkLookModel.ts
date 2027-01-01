import * as THREE from 'three';

/** Pieces that hover above or behind him; the health bar should not climb over them. */
const FLOATING = ['Orkk_Halo', 'Orkk_Grimoire'];

/** The wizard looks (scripts/orkk) share the classic rig, clips and shield, and add spectacles and other props. */
export function prepareOrkkLook(model: THREE.Group) {
  model.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    // Three.js gives glass a solid shadow, which would black out his eyes.
    if (materials.some(material => material.transparent)) child.castShadow = child.receiveShadow = false;
    // Three.js measures a skinned mesh once, so a small prop could vanish near the edge of the screen in a later pose.
    if (child instanceof THREE.SkinnedMesh && child.name !== 'Da_Orkh') child.frustumCulled = false;
  });
  for (const name of FLOATING) model.getObjectByName(name)?.traverse(part => { part.userData.ignoreForHealthHeight = true; });
}
