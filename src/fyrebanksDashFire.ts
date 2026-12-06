import * as THREE from 'three';

const capacity = 128;
const lifetime = 1550;
const spacing = .24;
type Puff = { position: THREE.Vector3; velocity: THREE.Vector3; born: number; life: number; size: number; seed: number; smoke: boolean };

export class FyrebanksDashFire {
  private readonly geometry = new THREE.PlaneGeometry();
  private readonly particleData = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  private readonly material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      attribute vec3 particleData;
      varying vec2 point;
      varying vec3 puff;
      void main() {
        point = position.xy * 2.;
        puff = particleData;
        vec4 center = modelViewMatrix * instanceMatrix[3];
        center.xy += position.xy * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      varying vec2 point;
      varying vec3 puff;
      void main() {
        float age = puff.x;
        float smoke = puff.y;
        float phase = puff.z * 6.283 + age * 4.;
        vec2 p = point + .11 * vec2(sin(point.y * 8. + phase), cos(point.x * 7. - phase));
        float radius = length(p);
        float density = 1. - smoothstep(.22, .94, radius);
        float heat = density * (1. - age);
        vec3 fire = mix(vec3(1., .055, .004), vec3(1., .48, .026), smoothstep(.08, .58, heat));
        fire = mix(fire, vec3(1., .97, .68), smoothstep(.43, .9, heat));
        vec3 ash = mix(vec3(.16, .15, .16), vec3(.51, .48, .47), density);
        float opacity = density * (1. - smoothstep(.15, 1., age)) * mix(.97, .56, smoke);
        gl_FragColor = vec4(mix(fire, ash, smoke), opacity);
        #include <colorspace_fragment>
      }`,
  });
  private readonly mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
  private readonly matrix = new THREE.Matrix4();
  private readonly puffs: Puff[] = [];
  private readonly origin = new THREE.Vector3();
  private readonly previous = new THREE.Vector3();
  private readonly backwards = new THREE.Vector3();
  private lastEmission?: number;

  constructor(scene: THREE.Scene) {
    this.geometry.setAttribute('particleData', this.particleData.setUsage(THREE.DynamicDrawUsage));
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    scene.add(this.mesh);
  }

  private aim(root: THREE.Group, hips?: THREE.Object3D) {
    root.getWorldDirection(this.backwards).negate();
    if (hips) hips.getWorldPosition(this.origin);
    else {
      root.getWorldPosition(this.origin);
      this.origin.y += 1.04;
    }
    this.origin.addScaledVector(this.backwards, .42);
    this.origin.y -= .15;
  }

  private spawn(position: THREE.Vector3, time: number, smoke: boolean) {
    if (this.puffs.length === capacity) this.puffs.shift();
    const seed = Math.random();
    const velocity = this.backwards.clone().multiplyScalar(smoke ? .35 : 1.65 + seed);
    velocity.x += Math.random() - .5;
    velocity.z += Math.random() - .5;
    velocity.y = smoke ? .65 + Math.random() * .65 : -.33 + Math.random() * .64;
    this.puffs.push({ position, velocity, born: time, life: smoke ? 850 + seed * 340 : lifetime,
      size: smoke ? .56 + seed * .28 : .48 + seed * .25, seed, smoke });
  }

  emit(root: THREE.Group, time: number, hips?: THREE.Object3D) {
    this.aim(root, hips);
    if (this.lastEmission === undefined || time - this.lastEmission > 150) {
      this.spawn(this.origin.clone(), time, false);
    } else {
      const steps = Math.min(20, Math.floor(this.origin.distanceTo(this.previous) / spacing));
      if (!steps && time - this.lastEmission < 42) return;
      for (let i = 1; i <= Math.max(steps, 1); i++) {
        this.spawn(this.previous.clone().lerp(this.origin, i / Math.max(steps, 1)), time, false);
      }
    }
    this.lastEmission = time;
    this.previous.copy(this.origin);
  }

  extinguish(root: THREE.Group, time: number, hips?: THREE.Object3D) {
    this.stop();
    this.aim(root, hips);
    for (const puff of this.puffs) {
      if (!puff.smoke) puff.born = Math.min(puff.born, time - (puff.life - 240));
    }
    for (let i = 0; i < 10; i++) {
      const position = this.origin.clone().addScaledVector(this.backwards, Math.random() * .45);
      position.x += (Math.random() - .5) * .55;
      position.z += (Math.random() - .5) * .55;
      position.y += Math.random() * .24;
      this.spawn(position, time, true);
    }
  }

  stop() { this.lastEmission = undefined; }

  update(time: number) {
    if (!this.puffs.length && !this.mesh.count) return;
    let count = 0;
    for (const puff of this.puffs) {
      const elapsed = Math.max(0, time - puff.born);
      const age = elapsed / puff.life;
      if (age >= 1) continue;
      this.puffs[count] = puff;
      const size = puff.size * (puff.smoke ? .9 + age * 1.55 : 1 + age * .95);
      const drift = puff.smoke ? elapsed / 1000 : .35 * (1 - Math.exp(-elapsed / 350));
      this.matrix.makeScale(size, size * (puff.smoke ? .92 : 1.15), 1);
      this.matrix.setPosition(puff.position.x + puff.velocity.x * drift,
        puff.position.y + puff.velocity.y * drift + (puff.smoke ? 0 : age * .36),
        puff.position.z + puff.velocity.z * drift);
      this.mesh.setMatrixAt(count, this.matrix);
      this.particleData.setXYZ(count++, age, Number(puff.smoke), puff.seed);
    }
    this.puffs.length = count;
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = this.particleData.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
