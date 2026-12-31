import * as THREE from 'three';

type FadeVariant = Pick<THREE.Material, 'transparent' | 'alphaHash' | 'alphaToCoverage'>;
const fadeVariants = new WeakMap<THREE.Material, FadeVariant>();

export function registerFadeVariant(material: THREE.Material, variant: FadeVariant) {
  fadeVariants.set(material, variant);
}

function sceneMaterials(scene: THREE.Scene) {
  const materials = new Set<THREE.Material>();
  scene.traverse(object => {
    const material = (object as THREE.Mesh).material;
    if (material) for (const item of Array.isArray(material) ? material : [material]) materials.add(item);
  });
  return materials;
}

/** GLTF parsing decodes images; it does not upload hidden weapon/form textures to the GPU. */
export function initializeSceneTextures(renderer: Pick<THREE.WebGLRenderer, 'initTexture'>, scene: THREE.Scene) {
  const textures = new Set<THREE.Texture>();
  const collect = (value: unknown) => {
    if (value instanceof THREE.Texture) textures.add(value);
    else if (Array.isArray(value)) value.forEach(collect);
  };
  for (const material of sceneMaterials(scene)) {
    Object.values(material).forEach(collect);
    if (material instanceof THREE.ShaderMaterial) {
      for (const uniform of Object.values(material.uniforms)) collect(uniform.value);
    }
  }
  for (const texture of textures) renderer.initTexture(texture);
}

/** Compile transition flags as well as the resting material; always restore authored settings. */
export async function compileFadeVariants(renderer: Pick<THREE.WebGLRenderer, 'compileAsync'>, scene: THREE.Scene, camera: THREE.Camera, draw?: () => void) {
  const restore = new Map<THREE.Material, FadeVariant>();
  try {
    for (const material of sceneMaterials(scene)) {
      const variant = fadeVariants.get(material);
      if (!variant) continue;
      if (material.transparent === variant.transparent && material.alphaHash === variant.alphaHash
        && material.alphaToCoverage === variant.alphaToCoverage) continue;
      restore.set(material, { transparent: material.transparent, alphaHash: material.alphaHash, alphaToCoverage: material.alphaToCoverage });
      Object.assign(material, variant);
      material.needsUpdate = true;
    }
    if (restore.size) {
      await renderer.compileAsync(scene, camera);
      draw?.();
    }
  } finally {
    for (const [material, original] of restore) {
      Object.assign(material, original);
      material.needsUpdate = true;
    }
  }
}
