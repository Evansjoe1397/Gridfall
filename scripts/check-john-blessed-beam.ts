import assert from 'node:assert/strict';
import * as THREE from 'three';
import { JohnBlessedBeam, JOHN_BEAM_FADE_MS, JOHN_BEAM_HOLD_MS, johnBeamTravelMs } from '../src/johnBlessedBeam.ts';
import { JOHN_BLESSED_BEAM_RELEASE_SECONDS, johnAnimationAvailableInForm, johnAttackAnimation, johnAttackPlaybackRate, johnAttackReleaseSeconds, johnAttackUsesProjectile } from '../src/johnChristLocomotion.ts';

for (const card of ['blessed-might', 'blessed-light']) {
  const animation = johnAttackAnimation(card);
  assert.equal(animation, 'BlessedBeam');
  assert.equal(johnAttackUsesProjectile(card), false, 'Blessed attacks use the sustained beam instead of the old projectile.');
  assert.equal(johnAttackReleaseSeconds(animation), 24 / 24, 'Release is source frame 25 after rebasing source frame 1 to zero.');
  assert.equal(johnAttackPlaybackRate(animation), 2);
  assert.equal(JOHN_BLESSED_BEAM_RELEASE_SECONDS / johnAttackPlaybackRate(animation), 0.5);
  assert.equal(johnAnimationAvailableInForm(animation, true), false);
}

for (const style of ['light', 'might'] as const) {
  const effect = new JohnBlessedBeam(style);
  const scene = new THREE.Scene();
  const initialMeshes = effect.group.children.slice();
  const sparkBatches = initialMeshes.filter(child => child instanceof THREE.InstancedMesh);
  assert.deepEqual(sparkBatches.map(batch => batch.count), [6, 12], 'Both colors keep all 18 sparks in two batches.');
  for (const distance of [1.92, 5.76]) {
    const origin = new THREE.Vector3(0, 2.4, 0);
    const target = new THREE.Vector3(distance, 1.25, 0);
    let hits = 0;
    effect.start(distance, () => hits++);
    scene.add(effect.group);
    assert.equal(effect.update(16, origin, target), false);
    assert.equal(effect.update(833, origin, target), false, 'A stalled frame must not skip the beam flight.');
    let remainingTravel = effect.travelMs - 50 - 0.01;
    while (remainingTravel > 16) {
      effect.update(16, origin, target);
      remainingTravel -= 16;
    }
    effect.update(remainingTravel, origin, target);
    assert.equal(hits, 0, 'Damage cannot appear before the beam front reaches its target.');
    origin.add(new THREE.Vector3(0.2, 0.1, -0.1));
    target.z += 0.25;
    effect.update(0.02, origin, target);
    assert.equal(hits, 1);
    assert(effect.group.getObjectByName('StaffHeadLightHalo')!.position.equals(origin), 'Halo follows the staff socket.');
    assert(effect.group.getObjectByName('BlessedBeamImpact')!.position.equals(target), 'Impact follows the enemy model.');
    assert.equal(effect.update(833, origin, target), false, 'A stall after impact must not skip the hold and fade.');
    assert.equal(hits, 1, 'Sustained beam must not deal repeated damage.');
    for (let elapsed = 50; elapsed < JOHN_BEAM_HOLD_MS + JOHN_BEAM_FADE_MS - 20; elapsed += 20) {
      assert.equal(effect.update(20, origin, target), false);
    }
    assert.equal(effect.update(40, origin, target), true, 'The beam finishes after its visible hold and fade.');
    assert.equal(hits, 1);
    const lights: number[] = [];
    effect.group.traverse((part) => { if (part instanceof THREE.PointLight) lights.push(part.color.getHex()); });
    assert.deepEqual(lights, style === 'might' ? [0xff1838, 0xff4160] : [0xffdc87, 0xffefb8]);
    assert.deepEqual(effect.group.children, initialMeshes, 'Repeated casts reuse the effect objects.');
    effect.group.removeFromParent();
  }
  const geometries = new Set<THREE.BufferGeometry>();
  effect.group.traverse((part) => { if (part instanceof THREE.Mesh) geometries.add(part.geometry); });
  let disposed = 0;
  geometries.forEach((geometry) => geometry.addEventListener('dispose', () => disposed++));
  scene.add(effect.group);
  effect.dispose();
  assert.equal(effect.group.parent, null);
  assert.equal(disposed, geometries.size, 'Shared spark geometry is disposed exactly once.');
}
assert(johnBeamTravelMs(5.76) > johnBeamTravelMs(1.92));
console.log('Blessed beam routing, frame-25 timing, stalls during flight and hold, repeated casts, colors, and cleanup checks passed.');
