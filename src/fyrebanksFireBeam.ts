import * as THREE from 'three';

const DURATION_MS = 480;
// Crossed ribbons keep the flame visible from the board camera and character level.
const geometry = new THREE.PlaneGeometry(1, 1).rotateZ(Math.PI / 2).translate(0, .5, 0);
const up = new THREE.Vector3(0, 1, 0);

type BeamTiming = { durationMs: number; elapsedMs: (time: number) => number };

export class FyrebanksFireBeam {
  readonly group = new THREE.Group();
  private readonly material = new THREE.ShaderMaterial({
    uniforms: { elapsed: { value: 0 }, opacity: { value: 1 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      varying vec2 flameUv;
      void main() {
        flameUv = vec2(uv.y, uv.x);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float elapsed;
      uniform float opacity;
      varying vec2 flameUv;
      void main() {
        float u = flameUv.x - .5;
        float v = flameUv.y;
        float flow = v * 31. - elapsed * 42.;
        float sway = .13 * sin(flow) + .05 * sin(flow * 2.3);
        float width = .30 + .10 * sin(flow * 1.7);
        float flame = 1. - smoothstep(.04, width, abs(u - sway));
        float core = 1. - smoothstep(.01, .09, abs(u + .04 * sin(flow * 1.4)));
        float tail = smoothstep(0., .06, v) * (1. - smoothstep(.90, 1., v));
        vec3 color = mix(vec3(1., .09, .008), vec3(1., .86, .38), core);
        gl_FragColor = vec4(color, (flame * .68 + core * .44) * tail * opacity);
        #include <colorspace_fragment>
      }
    `,
  });
  private readonly segments: THREE.Group[] = [];
  private readonly direction = new THREE.Vector3();
  private startedAt = 0;
  private timing?: BeamTiming;
  private origin?: () => THREE.Vector3;
  private points: THREE.Vector3[] = [];

  constructor() {
    // Keep room for the direct and Lens-bent routes used by Arch Beam.
    this.reserveSegments(2);
  }

  start(startedAt: number, origin: () => THREE.Vector3, points: THREE.Vector3[], timing?: BeamTiming) {
    this.startedAt = startedAt;
    this.timing = timing;
    this.origin = origin;
    this.points = points;
    this.reserveSegments(points.length);
    this.segments.forEach((segment, i) => { segment.visible = i < points.length; });
    this.update(startedAt);
  }

  private reserveSegments(count: number) {
    while (this.segments.length < count) {
      const segment = new THREE.Group();
      for (let i = 0; i < 2; i++) {
        const ribbon = new THREE.Mesh(geometry, this.material);
        ribbon.rotation.y = Math.PI * .5 * i;
        ribbon.raycast = () => {};
        segment.add(ribbon);
      }
      this.segments.push(segment);
      this.group.add(segment);
    }
  }

  update(time: number) {
    const elapsed = this.timing?.elapsedMs(time) ?? Math.max(0, time - this.startedAt);
    if (!this.origin || (this.timing ? elapsed > this.timing.durationMs : elapsed >= DURATION_MS)) return false;
    this.material.uniforms.elapsed.value = elapsed / 1000;
    this.material.uniforms.opacity.value = this.timing ? 1 : 1 - THREE.MathUtils.smoothstep(elapsed, 100, DURATION_MS);
    let from = this.origin();
    const direction = this.direction;
    for (const [index, to] of this.points.entries()) {
      const segment = this.segments[index];
      direction.subVectors(to, from);
      const length = direction.length();
      segment.position.copy(from);
      segment.scale.set(.52, length, .52);
      if (length > 0) segment.quaternion.setFromUnitVectors(up, direction.divideScalar(length));
      from = to;
    }
    return true;
  }

  stop() {
    this.group.removeFromParent();
    this.origin = undefined;
    this.timing = undefined;
    this.points = [];
  }
}
