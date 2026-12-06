import * as THREE from 'three';
import { createHandFlameMaterial, handFlameRadius } from './fyrebanksHandFlame.ts';

const trailDuration = .64;
const sampleInterval = 1 / 45;
const sampleCount = Math.ceil(trailDuration / sampleInterval) + 1;
const up = new THREE.Vector3(0, 1, 0);

export class FyrebanksPlayingFire {
  readonly group = new THREE.Group();
  private readonly sphere = new THREE.SphereGeometry(1, 8, 6);
  private readonly flameQuad = new THREE.PlaneGeometry();
  private readonly fire = createHandFlameMaterial();
  private readonly glow = new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, opacity: .68, depthWrite: false });
  private readonly trail = new THREE.InstancedMesh(this.sphere, this.glow, 2 * sampleCount);
  private readonly transform = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly segmentStart = new THREE.Vector3();
  private readonly segmentEnd = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private readonly worldToLocal = new THREE.Matrix4();
  private readonly orbs = [new THREE.Mesh(this.flameQuad, this.fire), new THREE.Mesh(this.flameQuad, this.fire)];
  private readonly hands: { wrist: THREE.Object3D; tip: THREE.Object3D }[];
  private readonly centers = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly tipPosition = new THREE.Vector3();
  private readonly history: { time: number; energy: number; points: THREE.Vector3[]; radii: number[] }[] = [];

  constructor(model: THREE.Object3D) {
    this.group.name = 'FyrebanksPlayingFire';
    this.hands = ['Left', 'Right'].map(side => {
      const wrist = model.getObjectByName(`mixamorig${side}Hand`);
      const tip = model.getObjectByName(`mixamorig${side}HandMiddle4`);
      if (!wrist || !tip) throw new Error(`Missing Fyrebanks hand bones: ${side}`);
      return { wrist, tip };
    });
    this.trail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.trail.setColorAt(this.trail.count - 1, this.color);
    this.trail.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.trail.count = 0;
    this.trail.frustumCulled = false;
    this.group.add(...this.orbs, this.trail);
    model.add(this.group);
  }

  update(time: number, duration: number) {
    this.fire.uniforms.seconds.value = time;
    this.group.updateWorldMatrix(true, false);
    this.worldToLocal.copy(this.group.matrixWorld).invert();
    const fade = THREE.MathUtils.smoothstep(Math.min(time, duration - time), 0, .22);
    for (const [i, orb] of this.orbs.entries()) {
      const { wrist, tip } = this.hands[i];
      wrist.getWorldPosition(this.centers[i]).lerp(tip.getWorldPosition(this.tipPosition), .6);
      orb.position.copy(this.centers[i]).applyMatrix4(this.worldToLocal);
      orb.scale.setScalar(.112 * fade * (1 + .07 * Math.sin(time * 15 + i)));
    }
    while (this.history.length && time - this.history[0].time >= trailDuration) this.history.shift();
    let count = 0;
    let newer = this.centers;
    for (let i = this.history.length - 1; i >= 0; i--) {
      const sample = this.history[i];
      const heat = 1 - (time - sample.time) / trailDuration;
      const brightness = sample.energy * heat ** 1.65;
      const taper = Math.sqrt(sample.energy * heat);
      this.color.setRGB(1, .05 + .41 * heat, .018).multiplyScalar(brightness);
      for (const [hand, position] of sample.points.entries()) {
        this.segmentStart.copy(position).applyMatrix4(this.worldToLocal);
        this.segmentEnd.copy(newer[hand]).applyMatrix4(this.worldToLocal);
        const length = this.direction.subVectors(this.segmentEnd, this.segmentStart).length();
        if (length < .005 || count >= 2 * sampleCount) continue;
        this.transform.position.copy(this.segmentStart).lerp(this.segmentEnd, .5);
        this.transform.quaternion.setFromUnitVectors(up, this.direction.divideScalar(length));
        const radius = (i === this.history.length - 1 ? this.orbs[hand].scale.x * handFlameRadius : sample.radii[hand]) * taper;
        this.transform.scale.set(radius, Math.max(.042 * taper, length * .82), radius);
        this.transform.updateMatrix();
        this.trail.setMatrixAt(count, this.transform.matrix);
        this.trail.setColorAt(count++, this.color);
      }
      newer = sample.points;
    }
    const last = this.history.at(-1);
    if (fade > 0 && (!last || time - last.time >= sampleInterval)) {
      const energy = fade * THREE.MathUtils.smoothstep(duration - time, 0, trailDuration);
      this.history.push({ time, energy, points: this.centers.map(point => point.clone()),
        radii: this.orbs.map(orb => orb.scale.x * handFlameRadius) });
    }
    this.trail.count = count;
    this.trail.instanceMatrix.needsUpdate = true;
    if (this.trail.instanceColor) this.trail.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.trail.dispose();
    this.sphere.dispose();
    this.flameQuad.dispose();
    this.fire.dispose();
    this.glow.dispose();
  }
}
