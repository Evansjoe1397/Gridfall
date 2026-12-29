import * as THREE from 'three';

const { clamp, smoothstep } = THREE.MathUtils;
const GATHER_MS = 420;
const PULSE_MS = 460;
const STRANDS = 3;
const SECTIONS = 40;
const EMBERS = 56;
const UP = new THREE.Vector3(0, 1, 0);

export type AbsorbFlamesPath = {
  /** Live flame origin: the burning Square's surface or the enemy's chest. */
  source: () => THREE.Vector3;
  /** Live position of the absorbing character's chest. */
  chest: () => THREE.Vector3;
  /** Intermediate Squares when absorption bends around blockers. */
  via?: THREE.Vector3[];
  fromGround: boolean;
};

const flameNoise = /* glsl */ `
  // Integer hash: a fractional one loses precision as time grows, leaving horizontal seams.
  float hashCell(vec2 cell) {
    uvec2 q = uvec2(ivec2(cell)) * uvec2(1597334673u, 3812015801u);
    uint h = (q.x ^ q.y) * 1597334673u;
    h = (h ^ (h >> 16u)) * 2246822519u;
    return float(h >> 8u) / 16777216.;
  }
  float noiseAt(vec2 point) {
    vec2 cell = floor(point);
    vec2 f = fract(point);
    f = f * f * (3. - 2. * f);
    return mix(mix(hashCell(cell), hashCell(cell + vec2(1., 0.)), f.x),
      mix(hashCell(cell + vec2(0., 1.)), hashCell(cell + vec2(1.)), f.x), f.y);
  }
`;

/** Fire gathers at its source, then streams as a twisting plume into the absorber's chest. */
export class AbsorbFlamesVisual {
  readonly group = new THREE.Group();
  /** The end of the plume has entered the chest. */
  impactAt = 0;
  startedAt = 0;
  private readonly plume: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly centers: THREE.BufferAttribute;
  private readonly tangents: THREE.BufferAttribute;
  private readonly embers: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly light = new THREE.PointLight(0xff7b20, 0, 5);
  private readonly curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3()], false, 'centripetal');
  private readonly source = new THREE.Vector3();
  private readonly chest = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly tangent = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly lift = new THREE.Vector3();
  private readonly samples = Array.from({ length: STRANDS * (SECTIONS + 1) }, () => new THREE.Vector3());
  private path?: AbsorbFlamesPath;
  private headMs = 0;
  private lagMs = 0;

  constructor() {
    const count = STRANDS * (SECTIONS + 1) * 2;
    const geometry = new THREE.BufferGeometry();
    this.centers = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.tangents = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const strip = new Float32Array(count * 3);
    const index: number[] = [];
    for (let strand = 0; strand < STRANDS; strand++) for (let section = 0; section <= SECTIONS; section++) {
      const vertex = (strand * (SECTIONS + 1) + section) * 2;
      strip.set([section / SECTIONS, -1, strand, section / SECTIONS, 1, strand], vertex * 3);
      if (section < SECTIONS) index.push(vertex, vertex + 1, vertex + 2, vertex + 2, vertex + 1, vertex + 3);
    }
    geometry.setAttribute('position', this.centers);
    geometry.setAttribute('tangentDirection', this.tangents);
    geometry.setAttribute('strip', new THREE.BufferAttribute(strip, 3));
    geometry.setIndex(index);
    this.plume = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: { seconds: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: /* glsl */ `
        attribute vec3 tangentDirection;
        attribute vec3 strip;
        varying vec3 flame;
        void main() {
          flame = strip;
          vec4 center = modelViewMatrix * vec4(position, 1.);
          vec3 direction = (modelViewMatrix * vec4(tangentDirection, 0.)).xyz;
          vec3 across = cross(direction, normalize(center.xyz));
          across /= max(.0001, length(across));
          // A frayed tail swells into a dense, rounded leading flame.
          float width = mix(.12, .36, smoothstep(0., .8, strip.x)) * (1. - .55 * smoothstep(.92, 1., strip.x));
          center.xyz += across * strip.y * width * (strip.z < .5 ? 1.25 : .7);
          gl_Position = projectionMatrix * center;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float seconds;
        varying vec3 flame;
        ${flameNoise}
        void main() {
          float along = flame.x;
          float phase = flame.z * 7.3;
          float sway = .22 * sin(along * 17. - seconds * 15. + phase);
          float across = abs(flame.y - sway * (1. - along));
          vec2 flow = vec2(flame.y * 1.7 + phase, along * 9. - seconds * 8.);
          float turbulence = .65 * noiseAt(flow) + .35 * noiseAt(flow * 2.3);
          float fuel = 1.02 - across - (1.05 - .55 * along) * turbulence;
          float body = smoothstep(0., .28, fuel);
          float core = smoothstep(.28, .72, fuel);
          vec3 color = mix(vec3(1., .07, .004), vec3(1., .42, .02), smoothstep(.02, .4, fuel));
          color = mix(color, vec3(1., .9, .45), core);
          float ends = smoothstep(0., .14, along) * (1. - smoothstep(.96, 1., along));
          gl_FragColor = vec4(color, body * ends * .95);
          #include <colorspace_fragment>
        }
      `,
    }));
    // Matrix column 0 carries size, opacity and heat; only the translation is a real transform.
    this.embers = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec2 look;
        void main() {
          vUv = uv * 2. - 1.;
          look = instanceMatrix[0].yz;
          vec4 center = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.);
          center.xy += position.xy * instanceMatrix[0].x;
          // Keep the chest glow in front of the robe it lights up.
          center.z += instanceMatrix[0].x * .3;
          gl_Position = projectionMatrix * center;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying vec2 look;
        void main() {
          float glow = pow(max(0., 1. - length(vUv)), 2.);
          vec3 color = mix(vec3(1., .16, .01), vec3(1., .82, .34), clamp(look.y * .6 + glow * .7, 0., 1.));
          gl_FragColor = vec4(color, glow * look.x);
          #include <colorspace_fragment>
        }
      `,
    }), EMBERS + 2);
    this.embers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (const mesh of [this.plume, this.embers]) { mesh.frustumCulled = false; mesh.raycast = () => {}; }
    this.group.name = 'AbsorbFlames';
    this.group.add(this.plume, this.embers, this.light);
  }

  start(path: AbsorbFlamesPath, startedAt: number) {
    this.path = path;
    this.startedAt = startedAt;
    this.shapeCurve();
    const length = this.curve.points.slice(1).reduce((sum, point, i) => sum + point.distanceTo(this.curve.points[i]), 0);
    this.headMs = 380 + Math.min(12, length) * 60;
    this.lagMs = 380 + Math.min(12, length) * 25;
    this.impactAt = startedAt + GATHER_MS + this.headMs + this.lagMs;
    this.update(startedAt);
  }

  private shapeCurve() {
    const { source, chest, curve, path } = this;
    source.copy(path!.source());
    chest.copy(path!.chest());
    const points = [source.clone()];
    if (Math.hypot(chest.x - source.x, chest.z - source.z) < .4) {
      // Standing in the fire: wind it up around the body before it enters the chest.
      for (let i = 1; i <= 7; i++) {
        const angle = i * .95;
        const radius = .78 - i * .045;
        points.push(new THREE.Vector3(chest.x + Math.cos(angle) * radius,
          source.y + (chest.y - source.y) * i / 7, chest.z + Math.sin(angle) * radius));
      }
    } else if (path!.via?.length) points.push(...path!.via);
    else {
      const middle = source.clone().lerp(chest, .45);
      middle.y = Math.max(source.y, chest.y) + .3;
      points.push(middle);
    }
    points.push(chest.clone());
    curve.points = points;
  }

  private ember(index: number, position: THREE.Vector3, size: number, opacity: number, heat: number) {
    const matrix = this.embers.instanceMatrix.array;
    const base = index * 16;
    matrix[base] = size; matrix[base + 1] = opacity; matrix[base + 2] = heat; matrix[base + 15] = 1;
    matrix[base + 12] = position.x; matrix[base + 13] = position.y; matrix[base + 14] = position.z;
  }

  /** Sample the travelling curve, including the perpendicular frame used for twisting. */
  private sample(progress: number) {
    const t = clamp(progress, 0, 1);
    this.curve.getPoint(t, this.point);
    this.curve.getPoint(Math.min(1, t + .01), this.ahead);
    this.curve.getPoint(Math.max(0, t - .01), this.tangent);
    this.tangent.subVectors(this.ahead, this.tangent).normalize();
    this.side.crossVectors(this.tangent, UP);
    if (this.side.lengthSq() < .0001) this.side.set(1, 0, 0);
    this.side.normalize();
    this.lift.crossVectors(this.side, this.tangent);
  }

  update(time: number): boolean {
    this.group.visible = Boolean(this.path) && time >= this.startedAt;
    if (!this.group.visible) return false;
    this.shapeCurve();
    const elapsed = time - this.startedAt;
    const seconds = time / 1000;
    const travel = elapsed - GATHER_MS;
    const gather = clamp(elapsed / GATHER_MS, 0, 1);
    const head = smoothstep(travel / this.headMs, 0, 1);
    const tail = smoothstep((travel - this.lagMs) / this.headMs, 0, 1);
    const pulse = Math.max(0, time - this.impactAt) / PULSE_MS;
    const streaming = travel > 0 && pulse === 0;

    this.plume.visible = streaming;
    if (streaming) this.updatePlume(head, tail, seconds);

    const fromGround = this.path!.fromGround;
    const remaining = 1 - tail;
    for (let i = 0; i < EMBERS; i++) {
      const seed = i * 2.399963;
      const scatter = (i * .618034) % 1;
      const size = .13 + (i % 4) * .045;
      if (i % 2 === 0) {
        // Half feed the source: ground fire closes in from the Square, body fire is drawn out.
        const cycle = (scatter + elapsed / 520) % 1;
        const radius = (fromGround ? .82 : .5) * (1 - cycle);
        const angle = seed + cycle * 3.2;
        this.point.set(this.source.x + Math.cos(angle) * radius,
          this.source.y + (fromGround ? cycle * .55 : Math.sin(seed * 3.1) * radius * .9),
          this.source.z + Math.sin(angle) * radius);
        this.ember(i, this.point, size * 1.7, Math.sin(Math.PI * cycle) * gather * remaining, cycle);
      } else {
        // The rest spiral loosely around the moving plume.
        this.sample(tail + (head - tail) * scatter);
        const swirl = seed + seconds * 9;
        const radius = (.16 + (i % 5) * .05) * Math.sin(Math.PI * Math.min(.96, scatter + .08));
        this.point.addScaledVector(this.side, Math.cos(swirl) * radius).addScaledVector(this.lift, Math.sin(swirl) * radius);
        this.ember(i, this.point, size, streaming ? .9 : 0, scatter);
      }
    }
    // One glow swells at the source; the other fills the chest as the plume enters it.
    this.ember(EMBERS, this.source, .5 + gather * .7 + Math.sin(seconds * 31) * .06, .85 * gather * remaining, .6);
    const filling = smoothstep(head, .82, 1);
    const fade = Math.max(0, 1 - pulse);
    this.ember(EMBERS + 1, this.chest, .55 + filling * .55 + Math.sin(Math.min(1, pulse) * Math.PI) * .9, filling * fade, 1);
    this.embers.instanceMatrix.needsUpdate = true;

    if (travel > 0) this.sample(head);
    this.light.position.copy(travel > 0 ? this.point : this.source);
    this.light.intensity = 3 * gather * fade;
    return pulse >= 1;
  }

  private updatePlume(head: number, tail: number, seconds: number) {
    this.plume.material.uniforms.seconds.value = seconds;
    const { samples } = this;
    const stride = SECTIONS + 1;
    for (let section = 0; section <= SECTIONS; section++) {
      const along = section / SECTIONS;
      this.sample(tail + (head - tail) * along);
      for (let strand = 0; strand < STRANDS; strand++) {
        const angle = strand * Math.PI + along * 9 - seconds * 8;
        // The outer strands close onto the core at both ends of the plume.
        const radius = strand === 0 ? 0 : .2 * Math.sin(Math.PI * along);
        samples[strand * stride + section].copy(this.point)
          .addScaledVector(this.side, Math.cos(angle) * radius).addScaledVector(this.lift, Math.sin(angle) * radius);
      }
    }
    for (let strand = 0; strand < STRANDS; strand++) for (let section = 0; section <= SECTIONS; section++) {
      const row = strand * stride;
      const center = samples[row + section];
      this.tangent.subVectors(samples[row + Math.min(SECTIONS, section + 1)], samples[row + Math.max(0, section - 1)]);
      for (let edge = 0; edge < 2; edge++) {
        const vertex = (row + section) * 2 + edge;
        this.centers.setXYZ(vertex, center.x, center.y, center.z);
        this.tangents.setXYZ(vertex, this.tangent.x, this.tangent.y, this.tangent.z);
      }
    }
    this.centers.needsUpdate = this.tangents.needsUpdate = true;
  }

  stop() {
    this.group.removeFromParent();
    this.path = undefined;
  }

  dispose() {
    this.stop();
    this.plume.geometry.dispose();
    this.plume.material.dispose();
    this.embers.geometry.dispose();
    this.embers.material.dispose();
    this.embers.dispose();
    this.light.dispose();
  }
}
