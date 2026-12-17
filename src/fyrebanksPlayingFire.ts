import * as THREE from 'three';
import { createHandFlameMaterial, createHandTrailMaterial, handFlameRadius } from './fyrebanksHandFlame.ts';

const trailDuration = .64;
const sampleInterval = 1 / 45;
const sampleCount = Math.ceil(trailDuration / sampleInterval) + 1;
// Two edges per hand, plus the live palm between recorded poses.
const vertexCount = 4 * (sampleCount + 1);
function pathAttribute() {
  return new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3).setUsage(THREE.DynamicDrawUsage);
}

export class FyrebanksPlayingFire {
  readonly group = new THREE.Group();
  private readonly flameQuad = new THREE.PlaneGeometry();
  private readonly fire = createHandFlameMaterial();
  private readonly positions = pathAttribute();
  private readonly directions = pathAttribute();
  private readonly profiles = pathAttribute();
  private readonly indices = new THREE.BufferAttribute(new Uint16Array(sampleCount * 12), 1).setUsage(THREE.DynamicDrawUsage);
  private readonly trail = new THREE.Mesh(new THREE.BufferGeometry(), createHandTrailMaterial(this.fire.uniforms.seconds));
  private readonly point = new THREE.Vector3();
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
    this.trail.geometry.setAttribute('position', this.positions);
    this.trail.geometry.setAttribute('pathDirection', this.directions);
    this.trail.geometry.setAttribute('profile', this.profiles);
    this.trail.geometry.setIndex(this.indices);
    this.trail.geometry.setDrawRange(0, 0);
    this.trail.renderOrder = -1;
    this.trail.frustumCulled = false;
    this.group.add(...this.orbs, this.trail);
    model.add(this.group);
  }

  update(time: number, duration: number) {
    this.fire.uniforms.seconds.value = time;
    this.group.updateWorldMatrix(true, false);
    this.worldToLocal.copy(this.group.matrixWorld).invert();
    const fade = THREE.MathUtils.smoothstep(Math.min(time, duration - time), 0, .22);
    const palmEnergy = fade * THREE.MathUtils.smoothstep(duration - time, 0, trailDuration);
    for (const [i, orb] of this.orbs.entries()) {
      const { wrist, tip } = this.hands[i];
      wrist.getWorldPosition(this.centers[i]).lerp(tip.getWorldPosition(this.tipPosition), .6);
      orb.position.copy(this.centers[i]).applyMatrix4(this.worldToLocal);
      orb.scale.setScalar(.112 * fade * (1 + .07 * Math.sin(time * 15 + i)));
    }
    while (this.history.length && time - this.history[0].time >= trailDuration) this.history.shift();
    let vertex = 0;
    let count = 0;
    for (const [hand, orb] of this.orbs.entries()) {
      const first = vertex;
      for (let i = this.history.length; i >= 0; i--) {
        const sample = this.history[i];
        if (sample) this.point.copy(sample.points[hand]).applyMatrix4(this.worldToLocal);
        else this.point.copy(orb.position);
        if (vertex > first) {
          this.direction.fromBufferAttribute(this.positions, vertex - 2);
          if (this.direction.distanceToSquared(this.point) < .005 ** 2) {
            // A stationary hand must not keep refreshing the last moving segment.
            this.point.copy(this.direction);
            vertex -= 2;
          } else {
            this.indices.set([vertex - 2, vertex - 1, vertex, vertex, vertex - 1, vertex + 1], count);
            count += 6;
          }
        }
        const age = sample ? (time - sample.time) / trailDuration : 0;
        const energy = sample?.energy ?? palmEnergy;
        const radius = (sample?.radii[hand] ?? orb.scale.x * handFlameRadius) * Math.sqrt(1 - age);
        const opacity = energy * (1 - age) ** 1.65;
        for (const side of [-1, 1]) {
          this.positions.setXYZ(vertex, this.point.x, this.point.y, this.point.z);
          this.profiles.setXYZ(vertex++, side * radius, age, opacity);
        }
      }
      // Adjacent segments share both edge vertices and the same smoothed tangent.
      for (let j = first; j < vertex; j += 2) {
        this.direction.fromBufferAttribute(this.positions, Math.min(j + 2, vertex - 2))
          .sub(this.point.fromBufferAttribute(this.positions, Math.max(first, j - 2))).normalize();
        const { x, y, z } = this.direction;
        this.directions.setXYZ(j, x, y, z);
        this.directions.setXYZ(j + 1, x, y, z);
      }
    }
    const last = this.history.at(-1);
    if (fade > 0 && (!last || time - last.time >= sampleInterval)) {
      this.history.push({ time, energy: palmEnergy, points: this.centers.map(point => point.clone()),
        radii: this.orbs.map(orb => orb.scale.x * handFlameRadius) });
    }
    this.trail.geometry.setDrawRange(0, count);
    this.positions.needsUpdate = this.directions.needsUpdate = this.profiles.needsUpdate = this.indices.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.trail.geometry.dispose();
    this.trail.material.dispose();
    this.flameQuad.dispose();
    this.fire.dispose();
  }
}
