import * as THREE from 'three';
import { compileFadeVariants } from './material-warmup.ts';

type Compiler = Pick<THREE.WebGLRenderer, 'compileAsync'>;
const active = new WeakMap<Compiler, WeakMap<THREE.Scene, Promise<void>>>();
const warmingScenes = new WeakMap<THREE.Scene, number>();

export function isScenePrewarming(scene: THREE.Scene) { return (warmingScenes.get(scene) ?? 0) > 0; }

export function visiblePointLightCount(scene: THREE.Scene, camera: THREE.Camera) {
  let count = 0;
  scene.traverseVisible(object => {
    if (object instanceof THREE.PointLight && object.layers.test(camera.layers)) count++;
  });
  return count;
}

export function combatLightVariants(john: boolean, fyrebanks: boolean) {
  // Two simultaneous absorptions and ignition can coincide with an aura.
  return john ? 5 : fyrebanks ? 4 : 3;
}

// WebGLRenderer.compile gathers lights via traverseVisible and compiles surfaces
// via traverse. Borrow the actual skinned/instanced meshes for the latter only.
// An arena mesh is never detached or copied, even for a single frame.
class LightVariantBatch extends THREE.Group {
  readonly surfaces: THREE.Mesh[] = [];
  override traverse(visit: (object: THREE.Object3D) => void) {
    for (const surface of this.surfaces) visit(surface);
  }
}

type BackgroundCompiler = Pick<THREE.WebGLRenderer, 'compile'>;
type IdleScheduler = Pick<Window, 'requestIdleCallback' | 'cancelIdleCallback'>;
type PreparationStats = { batches: number; variants: number; maxSubmitMs: number; submitMs: number; meshes: number };

/** Online readiness and rendering never wait for this work. Only submit small
 * batches when the browser supplies idle time and supports parallel linking.
 * compileAsync polls live material properties which can be disposed on reconnect.
 * compile submits the same programs without leaving those polls behind. */
export function scheduleCombatShaders(renderer: BackgroundCompiler, scene: THREE.Scene, camera: THREE.Camera,
  variants: number, idle: IdleScheduler, available: () => boolean, done: (stats: PreparationStats) => void,
  failed: (error: unknown) => void) {
  const batch = new LightVariantBatch();
  const meshes: THREE.Mesh[] = [];
  const lights: THREE.PointLight[] = [];
  let cursor = 0, ticket: number | undefined, stopped = false;
  const stats = { batches: 0, variants: 0, maxSubmitMs: 0, submitMs: 0, meshes: 0 };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (ticket !== undefined) idle.cancelIdleCallback(ticket);
    meshes.length = batch.surfaces.length = 0;
    for (const light of lights) light.dispose();
    batch.clear();
  };
  const collect = () => {
    const seen = new Set<THREE.Material>();
    scene.traverseVisible(object => {
      if (!(object instanceof THREE.Mesh) || !camera.layers.test(object.layers)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      let needed = false;
      for (const material of materials) {
        if (!material.visible || seen.has(material)) continue;
        if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhongMaterial
          || material instanceof THREE.MeshLambertMaterial || (material instanceof THREE.ShaderMaterial && material.lights)) {
          seen.add(material);
          needed = true;
        }
      }
      if (needed) meshes.push(object);
    });
    stats.meshes = meshes.length;
  };
  function step(deadline: IdleDeadline) {
    ticket = undefined;
    if (stopped) return;
    try {
      if (deadline.timeRemaining() >= 3 && available()) {
        const start = performance.now();
        if (!stats.meshes) collect();
        if (meshes.length && deadline.timeRemaining() >= 2) {
          if (cursor === 0) {
            const light = new THREE.PointLight(0xffffff, 0, 1);
            light.layers.mask = camera.layers.mask;
            lights.push(light);
            batch.add(light);
          }
          // A material may have been retired since collection. Never revive it.
          batch.surfaces.length = 0;
          for (let i = 0; i < 8 && cursor < meshes.length; i++) {
            const mesh = meshes[cursor++];
            let node: THREE.Object3D | null = mesh;
            while (node && node !== scene && node.visible) node = node.parent;
            if (node === scene) batch.surfaces.push(mesh);
          }
          if (batch.surfaces.length) {
            renderer.compile(batch, camera, scene);
            stats.batches++;
          }
          if (cursor === meshes.length) { stats.variants++; cursor = 0; }
        }
        const duration = performance.now() - start;
        stats.submitMs += duration;
        stats.maxSubmitMs = Math.max(stats.maxSubmitMs, duration);
        if (stats.variants === variants || !meshes.length) {
          stop();
          done(stats);
          return;
        }
      }
      if (!stopped) ticket = idle.requestIdleCallback(step);
    } catch (error) {
      stop();
      failed(error);
    }
  }
  ticket = idle.requestIdleCallback(step);
  return stop;
}

/** Move common spell-light variants into loading, without permanent extra lights.
 * compileAsync skips the shadow pass, so `draw` submits a frame per variant. That
 * pass still sees the previous frame's light count, hence the repeated last draw. */
export function prewarmPointLightVariants(renderer: Compiler, scene: THREE.Scene, camera: THREE.Camera, extraLights = 3, draw?: () => void): Promise<void> {
  let scenes = active.get(renderer);
  if (!scenes) { scenes = new WeakMap(); active.set(renderer, scenes); }
  const running = scenes.get(scene);
  if (running) return running;
  warmingScenes.set(scene, (warmingScenes.get(scene) ?? 0) + 1);
  const task = (async () => {
    const temporary: THREE.PointLight[] = [];
    try {
      const compile = async () => {
        await renderer.compileAsync(scene, camera);
        draw?.();
        await compileFadeVariants(renderer, scene, camera, draw);
      };
      await compile();
      for (let index = 0; index < extraLights; index++) {
        const light = new THREE.PointLight(0xffffff, 0, 1);
        light.name = 'ShaderWarmupLight';
        light.layers.mask = camera.layers.mask;
        temporary.push(light);
        scene.add(light);
        await compile();
      }
      draw?.();
    } finally {
      for (const light of temporary) { scene.remove(light); light.dispose(); }
      warmingScenes.set(scene, (warmingScenes.get(scene) ?? 1) - 1);
    }
  })().finally(() => scenes!.delete(scene));
  scenes.set(scene, task);
  return task;
}
