import * as THREE from 'three';
import { createHandFlameMaterial } from './fyrebanksHandFlame.ts';

const { smoothstep, lerp } = THREE.MathUtils;
const strands = 6;
const samples = 14;
const trailLife = 220;
const burstLife = 800;
const up = new THREE.Vector3(0, 1, 0);

export function createFyrebanksFireMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { seconds: { value: 0 } },
    vertexShader: `
      varying vec3 surface;
      void main() {
        surface = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 surface;
      uniform float seconds;
      void main() {
        float curl = sin(surface.y * 8. - seconds * 12. + sin(surface.x * 5. + surface.z * 6.));
        float vein = smoothstep(-.8, .9, curl + .45 * sin(surface.z * 12. - seconds * 8.));
        gl_FragColor = vec4(mix(vec3(1., .07, .006), vec3(1., .91, .43), vein), .95);
        #include <colorspace_fragment>
      }`, toneMapped: false,
  });
}

// All six talons share one draw call. Each section joins two successive world-space
// fingertip samples, so turning the caster never swings an old trail around.
export class DragonClawsFire {
  readonly group = new THREE.Group();
  private readonly sphere = new THREE.SphereGeometry(1, 12, 10);
  private readonly talon = new THREE.CylinderGeometry(.72, 1, 1, 5);
  private readonly fire = createFyrebanksFireMaterial();
  private readonly glow = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  private readonly flameQuad = new THREE.PlaneGeometry();
  private readonly handFire = createHandFlameMaterial();
  private readonly orbs = [new THREE.Mesh(this.flameQuad, this.handFire), new THREE.Mesh(this.flameQuad, this.handFire)];
  private readonly trails = new THREE.InstancedMesh(this.talon, this.glow, strands * samples);
  private readonly sparks = new THREE.InstancedMesh(this.sphere, this.glow, 54);
  private readonly history: { time: number; tips: THREE.Vector3[] }[] = [];
  private readonly transform = new THREE.Object3D();
  private readonly direction = new THREE.Vector3();
  private readonly color = new THREE.Color();
  private readonly target = new THREE.Vector3();
  private readonly victimPosition = new THREE.Vector3();
  private readonly flash = new THREE.Mesh(this.sphere, this.fire);
  private points: THREE.Vector3[] = [];
  private flight?: THREE.CurvePath<THREE.Vector3>;
  private impact?: () => void;
  private victim?: THREE.Object3D;
  private releasedAt?: number;

  constructor() {
    for (const mesh of [this.trails, this.sparks]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(mesh.count - 1, this.color);
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    }
    this.trails.frustumCulled = this.sparks.frustumCulled = false;
    this.group.add(...this.orbs, this.trails, this.sparks, this.flash);
    this.reset();
  }

  start(points: THREE.Vector3[], victim?: THREE.Object3D) {
    this.reset();
    this.points = points;
    this.target.copy(points[points.length - 1]);
    this.victim = victim;
  }

  private reset() {
    for (const orb of this.orbs) orb.visible = false;
    this.flash.visible = false;
    this.trails.visible = true;
    this.trails.count = this.sparks.count = 0;
    this.history.length = 0;
    this.releasedAt = undefined;
    this.flight = undefined;
    this.impact = undefined;
  }

  charge(time: number, progress: number, tips: THREE.Vector3[]) {
    this.handFire.uniforms.seconds.value = time / 1000;
    const gather = smoothstep(progress, .83, 1);
    const radius = (.115 + .19 * smoothstep(progress, .55, .91)) * (1 - .78 * gather);
    const center = this.transform.position.copy(tips[1]).lerp(tips[4], .5);
    for (const tip of tips) tip.lerp(center, gather);
    for (const [i, orb] of this.orbs.entries()) {
      orb.visible = true;
      orb.position.copy(tips[i * 3 + 1]);
      orb.scale.setScalar(radius * (1 + .07 * Math.sin(time * .024 + i)));
    }
    const last = this.history.at(-1);
    if (!last || time - last.time >= trailLife / samples) this.history.push({ time, tips });
    while (this.history.length && time - this.history[0].time > trailLife) this.history.shift();
    let count = 0;
    let previous = tips;
    for (let h = this.history.length - 1; h >= 0; h--) {
      const sample = this.history[h];
      const width = (1 - (time - sample.time) / trailLife) * .024;
      for (let i = 0; i < strands; i++) {
        const length = this.direction.subVectors(previous[i], sample.tips[i]).length();
        if (length < .001 || count >= strands * samples) continue;
        this.transform.position.copy(sample.tips[i]).lerp(previous[i], .5);
        this.transform.quaternion.setFromUnitVectors(up, this.direction.divideScalar(length));
        this.transform.scale.set(width, length, width);
        this.transform.updateMatrix();
        this.trails.setMatrixAt(count, this.transform.matrix);
        this.trails.setColorAt(count++, this.color.setRGB(1, .10 + width * 19, .013));
      }
      previous = sample.tips;
    }
    this.trails.count = count;
    this.trails.instanceMatrix.needsUpdate = true;
    if (this.trails.instanceColor) this.trails.instanceColor.needsUpdate = true;
  }

  release(time: number, impact?: () => void) {
    this.impact = impact;
    this.flight = new THREE.CurvePath<THREE.Vector3>();
    let from = this.orbs[0].position.clone().lerp(this.orbs[1].position, .5);
    for (const to of this.points) {
      if (!from.equals(to)) this.flight.add(new THREE.LineCurve3(from, to));
      from = to;
    }
    this.releasedAt = time;
    for (const orb of this.orbs) orb.visible = false;
    this.trails.visible = false;
    this.flash.visible = true;
    this.flash.position.copy(this.orbs[0].position).lerp(this.orbs[1].position, .5);
  }

  update(time: number) {
    if (this.releasedAt === undefined) return true;
    const elapsed = time - this.releasedAt;
    const flightMs = 280;
    if (elapsed < flightMs && this.flight?.curves.length) {
      this.flight.getPoint(elapsed / flightMs, this.flash.position);
      this.flash.scale.setScalar(.23);
      this.fire.uniforms.seconds.value = time / 1000;
      return true;
    }
    this.flash.position.copy(this.target);
    const impact = this.impact;
    this.impact = undefined;
    impact?.();
    const t = Math.max(0, elapsed - flightMs) / (burstLife - flightMs);
    if (t >= 1) return false;
    this.fire.uniforms.seconds.value = time / 1000;
    this.flash.visible = t < .32;
    this.flash.scale.setScalar(.06 + .55 * Math.sin(Math.PI * Math.min(1, t / .32)));
    const body = this.victim?.getWorldPosition(this.victimPosition);
    this.sparks.count = body ? 54 : 32;
    for (let i = 0; i < this.sparks.count; i++) {
      const angle = i * 2.39996;
      if (i < 32) {
        const y = 2 * (i + .5) / 32 - 1;
        const horizontal = Math.sqrt(1 - y * y);
        this.direction.set(Math.cos(angle) * horizontal, y, Math.sin(angle) * horizontal);
        this.transform.position.copy(this.target).addScaledVector(this.direction, (1 - (1 - t) ** 3) * (1 + .22 * Math.sin(i)));
        this.transform.position.y -= .46 * t * t;
        this.transform.quaternion.setFromUnitVectors(up, this.direction);
        this.transform.scale.set(.05, .18, .05).multiplyScalar(1 - t);
      } else {
        const rise = (i * .618 + t * 1.65) % 1;
        this.transform.position.copy(body!);
        this.transform.position.x += .37 * Math.cos(angle + rise * .55);
        this.transform.position.z += .37 * Math.sin(angle + rise * .55);
        this.transform.position.y += .28 + 1.85 * rise;
        this.transform.rotation.set(.16 * Math.cos(angle), 0, .22 * Math.sin(angle + t * 12));
        this.transform.scale.set(.11, lerp(.18, .38, rise), .11).multiplyScalar(Math.sin(Math.PI * rise) * (1 - t));
      }
      this.transform.updateMatrix();
      this.sparks.setMatrixAt(i, this.transform.matrix);
      this.sparks.setColorAt(i, this.color.setRGB(1, .13 + .65 * ((i * .618) % 1), .025));
    }
    this.sparks.instanceMatrix.needsUpdate = true;
    this.sparks.instanceColor!.needsUpdate = true;
    return true;
  }

  stop() {
    this.group.removeFromParent();
    this.victim = undefined;
    this.reset();
  }
}
