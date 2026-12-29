import * as THREE from 'three';
import { CombatVisualPool } from './combat-visual-pool.ts';
import { createArcaneMissile, reserveArcaneImpacts } from './arcaneMissileVisuals.ts';
import { aimChainLightning, createChainLightning } from './chainLightningVisuals.ts';
import { createMindBlast, updateMindBlast } from './mindBlastVisuals.ts';
import { createMoonlightWave } from './moonlightVisuals.ts';
import { disposeModelResources } from './model-resources.ts';

// All hops of a chain and all missiles of a volley are queued together, even
// when the next one is scheduled to appear several frames later.
const root = (mesh: THREE.Mesh) => mesh;
const chains = new CombatVisualPool(createChainLightning, root, 5);
const missiles = new CombatVisualPool(createArcaneMissile, root, 3);
const blasts = new CombatVisualPool(createMindBlast, root, 1);
const waves = new CombatVisualPool(createMoonlightWave, root, 1);

export function reserveProjectileVisuals(roster: readonly { character: string }[]) {
  const roots: THREE.Object3D[] = [];
  if (roster.some(player => player.character === 'magician')) {
    roots.push(...chains.reserve(5), ...missiles.reserve(3), ...reserveArcaneImpacts());
  }
  if (roster.some(player => player.character === 'john-christ')) roots.push(...blasts.reserve(1));
  if (roster.some(player => player.character === 'merylin')) roots.push(...waves.reserve(1));
  return roots;
}

export function acquireChainLightning(from: THREE.Vector3, to: THREE.Vector3) {
  const mesh = chains.acquire();
  aimChainLightning(mesh, from, to);
  return mesh;
}

export function acquireArcaneMissile() {
  const mesh = missiles.acquire();
  // Activation and all wake transforms are set by the first scheduled update.
  mesh.visible = false;
  return mesh;
}

export function acquireMindBlast() {
  const mesh = blasts.acquire();
  updateMindBlast(mesh, 0);
  return mesh;
}

export function acquireMoonlightWave() {
  const mesh = waves.acquire();
  mesh.visible = false;
  return mesh;
}

/** The pool owns its warm resources. Overflow and one-off projectiles have
 * private geometry and materials, which may be shared by several children. */
export function releaseProjectileVisual(mesh: THREE.Mesh) {
  mesh.removeFromParent();
  if (chains.retains(mesh) || missiles.retains(mesh) || blasts.retains(mesh) || waves.retains(mesh)) return;
  disposeModelResources(mesh);
}
