import * as THREE from 'three';

export function updateStoicShellAura(group: THREE.Group, active: boolean): void {
  if (!group.getObjectByName('JohnBody')) return;
  let aura = group.getObjectByName('StoicShellAura') as THREE.Group | undefined;
  if (!aura) {
    aura = new THREE.Group();
    aura.name = 'StoicShellAura';
    aura.position.y = 1.12;
    const shield = new THREE.Mesh(
      new THREE.SphereGeometry(0.82, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0x9c4dff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    shield.scale.y = 1.35;
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xc28aff, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending });
    const equator = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.022, 10, 48), ringMaterial);
    equator.rotation.x = Math.PI / 2;
    const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.022, 10, 48), ringMaterial.clone());
    meridian.rotation.y = Math.PI / 2;
    aura.add(shield, equator, meridian);
    group.add(aura);
  }
  aura.visible = active;
  if (!active) aura.scale.setScalar(1);
}

function createHealGlowTexture() {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const radius = Math.hypot(2 * (x + 0.5) / size - 1, 2 * (y + 0.5) / size - 1);
      const alpha = Math.max(0, 1 - radius) ** 2;
      pixels.set([255, 255, 255, Math.round(alpha * 255)], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const healGlowTexture = createHealGlowTexture();

export function createStoicShellHealVisual() {
  const group = new THREE.Group();
  const material = (color: number, opacity: number, map: THREE.Texture | null = null) => new THREE.MeshBasicMaterial({
    color, opacity, map, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.82, 6.4, 32, 1, true), material(0xfff2a0, 0.72));
  beam.position.y = 3.2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.68, 48), material(0xffdc4d, 0.95));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  const crown = new THREE.Mesh(new THREE.RingGeometry(0.34, 1.05, 64), material(0xffffc7, 0.9));
  crown.rotation.x = -Math.PI / 2;
  crown.position.y = 6.18;
  // A local additive glow keeps the scene's light count stable during the heal.
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), material(0xffe77d, 0.8, healGlowTexture));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.05;
  const meshes = [beam, ring, crown, glow];
  group.add(...meshes);
  return {
    group,
    update(progress: number) {
      const pulse = 0.76 + Math.sin(progress * Math.PI * 6) * 0.14;
      beam.scale.set(pulse, 1, pulse);
      ring.scale.setScalar(0.7 + progress * 1.8);
      crown.rotation.z = progress * Math.PI * 1.5;
      crown.scale.setScalar(0.86 + Math.sin(progress * Math.PI) * 0.35);
      glow.scale.setScalar(0.85 + progress * 0.45);
      beam.material.opacity = 0.72 * (1 - progress);
      ring.material.opacity = 0.95 * (1 - progress);
      crown.material.opacity = 0.9 * (1 - progress);
      glow.material.opacity = 0.8 * (1 - progress);
    },
    dispose() {
      group.removeFromParent();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
