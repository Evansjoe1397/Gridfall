import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowMaterial, Motes, noise, shockMaterial } from './kazkaSpells.ts';
import { runeGlsl, WRECKNA_RELEASE_SECONDS, WRECKNA_TINTS, type WrecknaAnchor, type WrecknaCast } from './wrecknaModel.ts';

/** Travel time from release to impact. Defences and perks reuse it for their second beat. */
const FLIGHT_MS: Record<WrecknaCast, number> = {
  Attack: 300, Hex: 420, ShadowBarter: 460, Enfeeble: 260, FingerOfDeath: 120, BoneChill: 360,
  Ward: 60, TombBlock: 260, BrainFreeze: 240, Sacrifice: 420, Immortality: 200, Graveyard: 280,
  Sap: 380, Dakkoth: 60, Lichdom: 260, Necronomicon: 220, Curse: 420,
};
const AFTERMATH_MS: Record<WrecknaCast, number> = {
  Attack: 450, Hex: 950, ShadowBarter: 900, Enfeeble: 900, FingerOfDeath: 850, BoneChill: 1250,
  Ward: 950, TombBlock: 1000, BrainFreeze: 1150, Sacrifice: 700, Immortality: 1250, Graveyard: 1150,
  Sap: 550, Dakkoth: 900, Lichdom: 850, Necronomicon: 1150, Curse: 1000,
};
const CAST_TIMEOUT_MS = 8000;
const smooth = THREE.MathUtils.smoothstep, clamp01 = (value: number) => THREE.MathUtils.clamp(value, 0, 1);
const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 3;
const flat = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const additive = { transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending } as const;

/** A ritual seal that is written stroke by stroke. */
function sealMaterial(tint: number) {
  return new THREE.ShaderMaterial({
    ...additive, uniforms: { time: { value: 0 }, alpha: { value: 0 }, drawn: { value: 0 }, tint: { value: new THREE.Color(tint) } },
    vertexShader: flat,
    fragmentShader: `uniform float time, alpha, drawn; uniform vec3 tint; varying vec2 vUv; ${noise} ${runeGlsl}
      float line(float d, float w) { return (1.0 - smoothstep(w, w * 2.2, abs(d))) + 0.30 * (1.0 - smoothstep(w, w * 9.0, abs(d))); }
      void main() { vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.x, p.y);
        float turn = a / 6.2831853 + 0.5;
        float ink = line(r - 0.93, 0.010) + line(r - 0.70, 0.007) + 0.7 * line(r - 0.24, 0.006);
        // Two counter-rotating triangles.
        for (int k = 0; k < 2; k++) {
          float b = a + time * 0.35 + float(k) * 3.14159265;
          float s = mod(b + 1.0471976, 2.0943951) - 1.0471976;
          ink += line(r * cos(s) - 0.345, 0.007) * step(r, 0.70);
        }
        float cell = (a / 6.2831853 - time * 0.03) * 14.0, id = floor(cell);
        ink += rune(vec2(fract(cell) - 0.5, (r - 0.815) * 5.2), mod(id, 14.0));
        float head = smoothstep(drawn, drawn - 0.02, turn) * step(0.001, drawn);
        float spark = exp(-pow((turn - drawn) * 34.0, 2.0)) * step(drawn, 0.995) * step(0.001, drawn) * smoothstep(0.55, 0.95, r);
        float haze = 0.10 * (1.0 - smoothstep(0.2, 1.0, r)) * noise(p * 4.0 + time);
        gl_FragColor = vec4(tint * (ink * 0.85 + haze) * head + (tint + 0.5) * spark, (clamp(ink + haze, 0.0, 1.0) * head + spark) * alpha * (1.0 - smoothstep(0.97, 1.0, r))); }`,
  });
}

/** Spectral solids: hands, headstones, ice and soul-spheres. `grown` uncovers them from below. */
export function ghostMaterial(tint: number, body = .20) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, alpha: { value: 0 }, grown: { value: 1 }, body: { value: body }, tint: { value: new THREE.Color(tint) } },
    vertexShader: `varying vec3 vN, vV, vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; vec4 v = modelViewMatrix * vec4(position, 1.0);
      vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float time, alpha, grown, body; uniform vec3 tint; varying vec3 vN, vV, vP; ${noise}
      void main() { float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.7);
        float smoke = noise(vec2(vP.x * 3.0 + vP.z * 3.0, vP.y * 2.6 - time * 1.1)) * 0.6 + noise(vec2(vP.x * 7.0 - vP.z * 6.0, vP.y * 6.0 - time * 1.9)) * 0.4;
        float edge = grown * 1.2 - 0.1 - smoke;
        if (edge < 0.0) discard;
        float burn = (1.0 - smoothstep(0.0, 0.10, edge)) * step(grown, 0.995);
        vec3 c = mix(tint * 0.16, tint, rim * 0.9 + smoke * 0.28) + (tint + 0.35) * burn + vec3(0.30) * rim * rim;
        gl_FragColor = vec4(c, clamp(body + rim * 0.80 + smoke * 0.22 + burn, 0.0, 1.0) * alpha); }`,
  });
}

/** A writhing strand between two points; `core` hardens it into a ray. */
function strandMaterial(tint: number) {
  return new THREE.ShaderMaterial({
    ...additive, uniforms: { time: { value: 0 }, alpha: { value: 0 }, core: { value: 0 }, span: { value: 1 }, taper: { value: 0 }, flow: { value: -1 }, tint: { value: new THREE.Color(tint) } },
    vertexShader: `uniform float time, core, span; varying vec2 vUv; varying vec3 vN, vV;
      void main() { vUv = uv; vec3 p = position; float t = p.z, slack = sin(t * 3.14159265) * (1.0 - core);
        p.x += slack * (0.16 * sin(t * 7.0 + time * 6.0) + 0.05 * sin(t * 17.0 - time * 11.0));
        p.y += slack * (0.14 * cos(t * 6.0 - time * 5.0) + 0.16);
        vec4 v = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float time, alpha, core, span, flow, taper; uniform vec3 tint; varying vec2 vUv; varying vec3 vN, vV; ${noise}
      void main() { float facing = abs(dot(normalize(vN), normalize(vV)));
        float z = vUv.y * span, pull = noise(vec2(z * 3.2 + time * 7.0 * flow, vUv.x * 5.0));
        float heart = pow(facing, 3.0) * (0.45 + 0.75 * core);
        vec3 c = tint * (0.45 + pull) + (tint * 0.5 + 0.5) * heart;
        gl_FragColor = vec4(c, facing * facing * (0.35 + 0.65 * max(pull, core)) * alpha * mix(1.0, pow(1.0 - vUv.y, 1.3), taper)); }`,
  });
}

/** Frost poured out of an empty mouth. */
function breathMaterial(tint: number) {
  return new THREE.ShaderMaterial({
    ...additive, uniforms: { time: { value: 0 }, alpha: { value: 0 }, reach: { value: 0 }, tint: { value: new THREE.Color(tint) } },
    vertexShader: flat,
    fragmentShader: `uniform float time, alpha, reach; uniform vec3 tint; varying vec2 vUv; ${noise}
      void main() { float z = vUv.y, a = vUv.x * 6.2831853;
        // Wrapped around the cone, so the plume has no seam.
        vec2 turn = vec2(cos(a), sin(a));
        float cloud = noise(turn * 2.2 + vec2(z * 4.0 - time * 7.0, z * 2.0)) * 0.50 + noise(turn.yx * 5.0 + vec2(z * 3.0, z * 9.0 - time * 12.0)) * 0.32 + noise(turn * 11.0 + z * 20.0 - time * 19.0) * 0.18;
        float body = smoothstep(0.28, 0.76, cloud) * (1.0 - smoothstep(reach - 0.22, reach, z)) * (1.0 - smoothstep(0.72, 1.0, z)) * smoothstep(0.0, 0.10, z) * (1.0 - 0.6 * z);
        gl_FragColor = vec4(tint * (0.6 + cloud) + 0.25 * cloud, body * alpha); }`,
  });
}

function merged(parts: THREE.BufferGeometry[]) {
  const loose = parts.map(part => part.index ? part.toNonIndexed() : part);
  const geometry = mergeGeometries(loose);
  if (!geometry) throw new Error('Could not merge a Wreckna spell effect.');
  for (const part of new Set([...parts, ...loose])) part.dispose();
  return geometry;
}

/** A skeletal hand reaching up +Y, palm toward +Z, about one unit tall. */
function handGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const bone = (from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number) => {
    const length = from.distanceTo(to);
    parts.push(new THREE.CylinderGeometry(r1, r0, length, 6, 1).applyMatrix4(new THREE.Matrix4().compose(
      from.clone().add(to).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()), new THREE.Vector3(1, 1, 1))));
    parts.push(new THREE.IcosahedronGeometry(r0 * 1.25, 1).translate(from.x, from.y, from.z));
  };
  for (const x of [-.045, .045]) bone(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x * .7, .34, 0), .046, .036);
  parts.push(new THREE.SphereGeometry(.12, 10, 8).scale(1.15, 1.05, .55).translate(0, .44, 0));
  [[-.105, -.34, .84], [-.038, -.10, 1], [.036, .12, .95], [.10, .36, .78], [-.13, -1.0, .60]].forEach(([x, splay, reach], i) => {
    let from = new THREE.Vector3(x, i === 4 ? .40 : .50, 0), pitch = .10;
    [.20, .15, .15].forEach((length, k) => {
      const l = length * reach;
      const to = from.clone().add(new THREE.Vector3(Math.sin(splay) * Math.cos(pitch) * l, Math.cos(splay) * Math.cos(pitch) * l, Math.sin(pitch) * l));
      bone(from, to, .042 - k * .008, k === 2 ? .003 : .030 - k * .006);
      from = to;
      pitch += .55;
    });
  });
  return merged(parts);
}

function headstone(kind: number) {
  if (kind % 3 === 1) return merged([new THREE.BoxGeometry(.10, .72, .08).translate(0, .36, 0), new THREE.BoxGeometry(.38, .10, .08).translate(0, .50, 0), new THREE.BoxGeometry(.34, .08, .20).translate(0, .04, 0)]);
  const shape = new THREE.Shape();
  shape.moveTo(-.19, 0); shape.lineTo(-.19, .44);
  if (kind % 3) { shape.lineTo(0, .70); shape.lineTo(.19, .44); } else shape.absarc(0, .44, .19, Math.PI, 0, true);
  shape.lineTo(.19, 0);
  return merged([new THREE.ExtrudeGeometry(shape, { depth: .08, bevelEnabled: false }).translate(0, 0, -.04), new THREE.BoxGeometry(.48, .08, .20).translate(0, .04, 0)]);
}

function coffinLid() {
  const shape = new THREE.Shape([[-.34, 0], [.34, 0], [.62, 1.45], [.38, 2.1], [-.38, 2.1], [-.62, 1.45]].map(([x, y]) => new THREE.Vector2(x, y)));
  const parts: THREE.BufferGeometry[] = [new THREE.ExtrudeGeometry(shape, { depth: .10, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 1 })];
  parts.push(new THREE.BoxGeometry(.10, 1.15, .06).translate(0, 1.22, .16), new THREE.BoxGeometry(.52, .10, .06).translate(0, 1.50, .16));
  return merged(parts);
}

/** Leaning crystals standing in a ring. */
function icicles(count: number, radius: number, height: number, lean: number) {
  return merged(Array.from({ length: count }, (_, i) => {
    const angle = i / count * Math.PI * 2 + (i % 2) * .2, tall = height * (.65 + .35 * Math.abs(Math.sin(i * 2.7)));
    return new THREE.ConeGeometry(height * .13, tall, 5, 1).translate(0, tall / 2, 0).rotateZ(-lean * (.7 + .3 * Math.sin(i * 5)))
      .translate(radius * (i % 3 === 2 ? .55 : 1), 0, 0).rotateY(angle);
  }));
}

type Shape = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
export type WrecknaRig = {
  /** Animation clock; an interrupted rig returns undefined and releases at once. */
  seconds: (time: number) => number | undefined;
  anchor: (name: WrecknaAnchor, out: THREE.Vector3) => THREE.Vector3;
};

/** One gesture's effect: a windup in his hands, a release, and one strike. */
export class WrecknaSpellVisual {
  readonly root = new THREE.Group();
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.ShaderMaterial>();
  private readonly motes: Motes;
  private readonly shock: Shape;
  private readonly seals: Shape[] = [];
  private readonly ghosts: Shape[] = [];
  private readonly strand?: Shape;
  private readonly breath?: Shape;
  private readonly from = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly base = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3(0, 0, 1);
  private readonly side = new THREE.Vector3(1, 0, 0);
  private readonly chest: THREE.Vector3;
  private readonly feet: THREE.Vector3;
  private readonly tint: number;
  private yaw = 0;
  private releasedAt?: number;
  private impactedAt?: number;
  private emittedAt = 0;
  private disposed = false;

  /** `target` is chest height on the other party; without one the spell stays with the caster. */
  constructor(private readonly scene: THREE.Scene, private readonly spell: WrecknaCast, private readonly caster: THREE.Object3D,
    target: THREE.Vector3 | undefined, private readonly startedAt: number, private readonly rig: WrecknaRig,
    private readonly onImpact: () => void = () => {}, private readonly empowered = false, private readonly random: () => number = Math.random) {
    this.root.name = `Wreckna-${spell}`;
    this.root.userData.characterEffect = true;
    this.tint = empowered ? 0xff2a35 : WRECKNA_TINTS[spell];
    this.place();
    this.chest = target?.clone() ?? this.base.clone().addScaledVector(this.ahead, .9).setY(this.base.y + 1.25);
    this.feet = this.chest.clone().setY(this.chest.y - 1.2);
    this.motes = new Motes(spell === 'BoneChill' || spell === 'BrainFreeze' ? new THREE.OctahedronGeometry(1).scale(.45, .45, 1.3) : new THREE.SphereGeometry(1, 8, 6),
      glowMaterial(this.tint, 1, new THREE.Color(this.tint).lerp(new THREE.Color(1, 1, 1), .6)), 110);
    this.shock = this.mesh(new THREE.RingGeometry(.42, 1, 64), shockMaterial(this.tint));
    this.shock.rotation.x = -Math.PI / 2;
    this.root.add(this.motes.mesh);

    const seal = (size = 2, tint = this.tint) => this.seals.push(this.mesh(new THREE.PlaneGeometry(size, size), sealMaterial(tint)));
    const ghost = (geometry: THREE.BufferGeometry, tint = this.tint, body = .20) => this.ghosts.push(this.mesh(geometry, ghostMaterial(tint, body)));
    const orb = (radius = 1, tint = this.tint) => ghost(new THREE.SphereGeometry(radius, 20, 14), tint, .45);
    const strand = () => this.mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 28, true).rotateX(Math.PI / 2).translate(0, 0, .5), strandMaterial(this.tint));
    switch (spell) {
      case 'Hex': case 'Ward': seal(); break;
      case 'ShadowBarter': ghost(handGeometry(), this.tint, .55); orb(1, 0xffc65c); break;
      case 'Enfeeble': ghost(handGeometry()); ghost(this.ghosts[0].geometry); this.strand = strand(); seal(); break;
      case 'FingerOfDeath': orb(); this.strand = strand(); break;
      case 'BoneChill': ghost(icicles(15, .62, 1.05, .55), this.tint, .42);
        this.breath = this.mesh(new THREE.CylinderGeometry(.62, .05, 1, 24, 8, true).rotateX(Math.PI / 2).translate(0, 0, .5), breathMaterial(this.tint)); break;
      case 'TombBlock': ghost(coffinLid(), this.tint, .38); seal(); break;
      case 'BrainFreeze': ghost(icicles(11, .27, .40, .35), this.tint, .5); this.strand = strand(); break;
      case 'Sacrifice': orb(); this.strand = strand(); break;
      case 'Immortality': ghost(new THREE.SphereGeometry(1.32, 36, 24), this.tint, .02);
        for (const tint of [0xff3a2c, 0x3fa9ff, 0xffb53c]) orb(1, tint); break;
      case 'Graveyard': for (let i = 0; i < 7; i++) ghost(i % 2 ? handGeometry() : headstone(i / 2)); seal(2.6); break;
      case 'Sap': ghost(new THREE.BoxGeometry(.34, .48, .02), this.tint, .55); this.strand = strand(); break;
      case 'Dakkoth': orb(); seal(2.5); break;
      case 'Lichdom': orb(); seal(1.3); this.strand = strand(); break;
      case 'Necronomicon': seal(2.7); this.strand = strand(); ghost(handGeometry()); ghost(this.ghosts[0].geometry); break;
      case 'Curse': seal(1); orb(); break;
      default: orb();
    }
    scene.add(this.root);
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.ShaderMaterial): Shape {
    this.geometries.add(geometry);
    this.materials.add(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    this.root.add(mesh);
    return mesh;
  }

  private place() {
    this.caster.getWorldPosition(this.base);
    this.yaw = this.chest ? Math.atan2(this.chest.x - this.base.x, this.chest.z - this.base.z) : this.caster.rotation.y;
    this.ahead.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.side.set(this.ahead.z, 0, -this.ahead.x);
  }

  private show(mesh: Shape, alpha: number, scale?: number) {
    mesh.visible = alpha > .003;
    mesh.material.uniforms.alpha.value = alpha;
    if (scale !== undefined) mesh.scale.setScalar(Math.max(.001, scale));
  }

  private link(a: THREE.Vector3, b: THREE.Vector3, width: number, alpha: number, core = 0, flow = -1) {
    const strand = this.strand!, length = Math.max(.01, a.distanceTo(b));
    this.show(strand, alpha);
    strand.position.copy(a);
    if (length > .02) strand.lookAt(b);
    strand.scale.set(width, width, length);
    strand.material.uniforms.core.value = core;
    strand.material.uniforms.span.value = length;
    strand.material.uniforms.flow.value = flow;
  }

  private spray(origin: THREE.Vector3, count: number, speed: number, lift: number, size: number, life: number, gravity: number, time: number) {
    for (let i = 0; i < count; i++) {
      const angle = this.random() * Math.PI * 2, out = speed * (.35 + .65 * this.random());
      this.motes.emit({ origin: origin.clone(), velocity: new THREE.Vector3(Math.cos(angle) * out, lift * (.3 + .7 * this.random()), Math.sin(angle) * out),
        born: time, life: life * (.6 + .4 * this.random()), size: size * (.5 + .5 * this.random()), spin: (this.random() - .5) * 12, gravity });
    }
  }

  /** Motes gathered from around a point, or drawn from one point to another. */
  private gather(to: THREE.Vector3, count: number, radius: number, life: number, size: number, time: number, from?: THREE.Vector3) {
    for (let i = 0; i < count; i++) {
      const angle = this.random() * Math.PI * 2, tilt = this.random() * 2 - 1, ring = Math.sqrt(1 - tilt * tilt), reach = radius * (.55 + .45 * this.random());
      const origin = (from ?? to).clone().add(new THREE.Vector3(Math.cos(angle) * ring, tilt, Math.sin(angle) * ring).multiplyScalar(reach));
      // A stream leaves in ones and twos instead of one flying cluster.
      this.motes.emit({ origin, velocity: to.clone().sub(origin).divideScalar(life), born: time + (from ? this.random() * life * 550 : 0), life, size: size * (.5 + .5 * this.random()), spin: 0, gravity: 0 });
    }
  }

  private every(ms: number, time: number) {
    if (time - this.emittedAt < ms) return false;
    this.emittedAt = time;
    return true;
  }

  update(time: number) {
    if (this.disposed) return false;
    const seconds = (time - this.startedAt) / 1000;
    for (const material of this.materials) if (material.uniforms.time) material.uniforms.time.value = seconds;
    this.place();
    const release = WRECKNA_RELEASE_SECONDS[this.spell];
    if (this.releasedAt === undefined) {
      const at = this.rig.seconds(time);
      if (at !== undefined && at < release && time < this.startedAt + CAST_TIMEOUT_MS) {
        this.windup(at, at / release, time);
        this.motes.update(time);
        return true;
      }
      this.releasedAt = time;
      this.rig.anchor(this.spell === 'FingerOfDeath' || this.spell === 'BrainFreeze' ? 'finger' : this.spell === 'BoneChill' ? 'mouth' : this.spell === 'Curse' ? 'left' : 'right', this.from);
    }
    const flight = (time - this.releasedAt) / FLIGHT_MS[this.spell];
    if (flight < 1) this.fly(Math.max(0, flight), time);
    else {
      if (this.impactedAt === undefined) {
        this.impactedAt = time;
        this.fly(1, time);
        this.strike(time);
        this.onImpact();
        if (this.disposed) return false;
      }
      const after = (time - this.impactedAt) / AFTERMATH_MS[this.spell];
      if (after >= 1) { this.dispose(); return false; }
      this.fade(after, time);
    }
    this.motes.update(time);
    return true;
  }

  private floorSeal(seal: Shape, center: THREE.Vector3, alpha: number, scale: number, drawn: number) {
    this.show(seal, alpha, scale);
    seal.position.set(center.x, center.y + .06, center.z);
    seal.rotation.set(-Math.PI / 2, 0, 0);
    seal.material.uniforms.drawn.value = drawn;
  }

  private windup(at: number, t: number, time: number) {
    const [first, second] = this.ghosts, seal = this.seals[0];
    switch (this.spell) {
      case 'Hex':
        this.show(seal, 1, .40);
        seal.position.copy(this.base).addScaledVector(this.ahead, .86).setY(this.base.y + 1.68);
        seal.rotation.set(0, this.yaw, 0);
        seal.material.uniforms.drawn.value = smooth(at, .20, .84);
        if (at < .84 && this.every(30, time)) this.spray(this.rig.anchor('finger', this.point), 1, .25, .2, .028, .5, .6, time);
        break;
      case 'ShadowBarter':
        // A coin turns above one palm while the other hand gathers the dark.
        this.show(second, smooth(at, .18, .40) * (1 - smooth(at, .92, 1.04)));
        second.scale.set(.085, .085, .016);
        second.rotation.y = at * 9;
        this.rig.anchor('left', second.position).y += .16 + .03 * Math.sin(at * 8);
        if (at > .3 && this.every(34, time)) this.gather(this.rig.anchor('right', this.point), 2, .42, .34, .045, time);
        break;
      case 'Enfeeble': {
        const come = smooth(at, .46, .90);
        this.claws(1.0 + .25 * (1 - come), .85, come * .9, .55);
        this.floorSeal(seal, this.feet, come * .8, .75, come);
        break;
      }
      case 'FingerOfDeath':
        this.rig.anchor('finger', this.point);
        this.show(first, smooth(at, .45, .75), .035 + .075 * smooth(at, .5, 1.05) + .008 * Math.sin(at * 60));
        first.position.copy(this.point);
        if (at > .4 && this.every(24, time)) this.gather(this.point, 3, .75, .30, .030, time);
        break;
      case 'BoneChill':
        if (at > .15 && at < .9 && this.every(26, time)) this.gather(this.rig.anchor('mouth', this.point), 3, 1.0, .38, .035, time);
        break;
      case 'Immortality': case 'Graveyard': case 'TombBlock': case 'Ward': break;
      case 'BrainFreeze':
        if (this.every(28, time)) this.gather(this.rig.anchor('finger', this.point), 2, .4, .22, .030, time);
        break;
      case 'Sacrifice': {
        const torn = smooth(at, .24, .50);
        this.rig.anchor('heart', this.spot); this.rig.anchor('right', this.point);
        this.show(first, torn, .06 + .09 * torn);
        first.position.copy(this.point);
        this.link(this.spot, this.point, .045, torn, 0, 1);
        break;
      }
      case 'Dakkoth':
        this.rig.anchor('right', this.point);
        this.show(first, smooth(at, .3, .6), .06 + .12 * smooth(at, .4, .9));
        first.position.copy(this.point).y += .12;
        this.floorSeal(seal, this.base, smooth(at, .1, .4), .55 + .45 * t, smooth(at, .1, .8));
        if (at > .3 && this.every(30, time)) this.gather(first.position, 2, .8, .4, .035, time);
        break;
      case 'Lichdom': {
        const risen = smooth(at, .40, 1.0);
        this.rig.anchor('book', this.spot); this.rig.anchor('right', this.from); this.rig.anchor('left', this.point);
        this.point.lerp(this.from, .5);
        this.show(first, risen, .05 + .11 * risen);
        first.position.lerpVectors(this.spot, this.point, risen).y += .08;
        this.link(this.spot, first.position, .035, risen * .8, .2, 1);
        this.halo(seal, smooth(at, .3, .9), smooth(at, .3, .95));
        if (this.every(38, time)) this.spray(this.spot, 1, .25, 1.0, .030, .8, -.5, time);
        break;
      }
      case 'Curse':
        this.rig.anchor('left', this.point);
        this.show(seal, 1, .22);
        seal.position.copy(this.point).y += .20;
        seal.rotation.set(-.5, this.yaw, 0);
        seal.material.uniforms.drawn.value = smooth(at, .28, .80);
        if (at > .3 && at < .8 && this.every(34, time)) this.spray(this.rig.anchor('finger', this.point), 1, .2, .2, .022, .45, .5, time);
        break;
      default:
        this.rig.anchor('right', this.point);
        if (first && this.spell === 'Attack') {
          this.show(first, smooth(at, .08, .26), .04 + .10 * t);
          first.position.copy(this.point);
        }
        if (this.every(30, time)) this.gather(this.point, 2, .45, .24, .032, time);
    }
  }

  /** Two hands closing on the target from above and either side. */
  private claws(height: number, apart: number, alpha: number, tilt: number) {
    this.ghosts.slice(0, 2).forEach((claw, i) => {
      const s = i ? -1 : 1;
      this.show(claw, alpha, 1.45);
      claw.material.uniforms.grown.value = clamp01(alpha * 1.1);
      claw.position.copy(this.chest).addScaledVector(this.side, s * apart).setY(this.feet.y + height + 1.25);
      // Fingers point down and inward, palms facing each other.
      claw.rotation.set(0, this.yaw - s * Math.PI / 2, 0);
      claw.rotateX(Math.PI - tilt);
    });
  }

  private halo(seal: Shape, alpha: number, drawn: number) {
    this.show(seal, alpha * .9, 1);
    seal.position.copy(this.base).addScaledVector(this.ahead, -.34).setY(this.base.y + 2.10);
    seal.rotation.set(0, this.yaw, 0);
    seal.material.uniforms.drawn.value = drawn;
  }

  private fly(t: number, time: number) {
    const [first, second] = this.ghosts, seal = this.seals[0];
    switch (this.spell) {
      case 'Attack':
        this.show(first, 1, .15);
        first.position.lerpVectors(this.from, this.chest, t);
        if (this.every(16, time)) this.spray(first.position, 2, .35, .3, .045, .4, .5, time);
        break;
      case 'Hex': {
        this.show(seal, 1, THREE.MathUtils.lerp(.40, .72, t));
        this.spot.copy(this.base).addScaledVector(this.ahead, .86).setY(this.base.y + 1.68);
        seal.position.lerpVectors(this.spot, this.chest, t * t * (3 - 2 * t));
        seal.rotation.set(0, this.yaw, t * 5);
        seal.material.uniforms.drawn.value = 1.1;
        if (this.every(18, time)) this.spray(seal.position, 2, .7, .5, .040, .5, .8, time);
        break;
      }
      case 'ShadowBarter': {
        // The hand crosses the floor and closes around what it is owed.
        const reach = t * t * (3 - 2 * t);
        this.show(second, 0);
        this.show(first, 1, .75 + 1.15 * reach);
        this.spot.copy(this.from).setY(this.base.y + .5);
        this.point.copy(this.chest).addScaledVector(this.ahead, -.42).setY(this.feet.y + .10);
        first.position.lerpVectors(this.spot, this.point, reach);
        first.rotation.set(0, this.yaw, 0);
        first.rotateX(1.25 - 1.05 * reach);
        if (this.every(16, time)) this.spray(first.position, 3, .6, .5, .060, .6, .4, time);
        break;
      }
      case 'Enfeeble':
        this.claws(THREE.MathUtils.lerp(1.0, .62, easeOut(t)), THREE.MathUtils.lerp(.85, .58, easeOut(t)), 1, .55);
        this.floorSeal(seal, this.feet, .9, .75, 1.1);
        break;
      case 'FingerOfDeath':
        this.rig.anchor('finger', this.from);
        this.show(first, 1, .14);
        first.position.copy(this.from);
        this.point.lerpVectors(this.from, this.chest, t);
        this.link(this.from, this.point, .075, 1, 1, 1);
        break;
      case 'BoneChill':
        this.exhale(1, t * 1.1);
        break;
      case 'Ward':
        this.shield(t, 1);
        break;
      case 'TombBlock': {
        this.floorSeal(seal, this.spot.copy(this.base).addScaledVector(this.ahead, .80), 1, .6, 1.1);
        this.lid(easeOut(t), 1);
        break;
      }
      case 'BrainFreeze':
        this.rig.anchor('finger', this.from);
        this.point.copy(this.chest).setY(this.feet.y + 1.98);
        this.spot.lerpVectors(this.from, this.point, t);
        this.link(this.from, this.spot, .035, 1, .9, 1);
        break;
      case 'Sacrifice': {
        const squeeze = 1 - .55 * t * t;
        this.rig.anchor('heart', this.spot); this.rig.anchor('right', this.point);
        this.show(first, 1, .15 * squeeze + .012 * Math.sin(t * 50));
        first.position.copy(this.point);
        this.link(this.spot, this.point, .045 * squeeze, 1 - t * .5, 0, 1);
        if (this.every(26, time)) this.spray(this.point, 1, .3, -.2, .035, .6, 2.5, time);
        break;
      }
      case 'Immortality': this.dome(easeOut(t), t); break;
      case 'Graveyard': this.graves(easeOut(t), 1); break;
      case 'Sap': {
        // The torn-out card skips along the strand into his fist.
        this.rig.anchor('right', this.from);
        this.link(this.chest, this.from, .06, 1, .1, 1);
        this.show(first, 1, 1);
        first.position.lerpVectors(this.chest, this.from, t * t);
        first.position.y += Math.sin(t * Math.PI) * .25;
        first.rotation.set(t * 4, this.yaw + t * 6, .3);
        if (this.every(20, time)) this.gather(this.from, 2, .25, .30, .035, time, this.chest);
        break;
      }
      case 'Dakkoth':
        this.show(first, 1 - t, .2);
        break;
      case 'Lichdom': {
        this.rig.anchor('heart', this.spot);
        this.show(first, 1, .16);
        this.point.copy(first.position);
        first.position.lerp(this.spot, t);
        this.show(this.strand!, 0);
        this.halo(seal, 1, 1.1);
        break;
      }
      case 'Necronomicon': {
        this.floorSeal(seal, this.base, t, .5 + .5 * easeOut(t), t * 1.1);
        this.column(t);
        break;
      }
      case 'Curse': {
        this.show(first, .5, .09);
        this.point.copy(this.chest).setY(this.feet.y + 2.55);
        seal.position.lerpVectors(this.from, this.point, t);
        seal.position.y += Math.sin(t * Math.PI) * .5;
        first.position.copy(seal.position);
        this.show(seal, 1, .22 + .68 * t);
        seal.rotation.set(-Math.PI / 2 * t - .4 * (1 - t), this.yaw * (1 - t), 0);
        seal.material.uniforms.drawn.value = 1.1;
        if (this.every(18, time)) this.spray(seal.position, 2, .35, .2, .035, .6, .6, time);
        break;
      }
    }
  }

  private exhale(alpha: number, reach: number) {
    const breath = this.breath!;
    this.rig.anchor('mouth', this.point);
    this.show(breath, alpha);
    breath.position.copy(this.point);
    if (this.point.distanceToSquared(this.chest) > .001) breath.lookAt(this.chest);
    breath.scale.set(1, 1, this.point.distanceTo(this.chest) + .35);
    breath.material.uniforms.reach.value = reach;
  }

  private shield(t: number, alpha: number) {
    const seal = this.seals[0];
    this.show(seal, alpha, .35 + .55 * easeOut(t));
    seal.position.copy(this.base).addScaledVector(this.ahead, .82).setY(this.base.y + 1.45);
    seal.rotation.set(0, this.yaw, 0);
    seal.material.uniforms.drawn.value = t * 1.1;
  }

  private lid(risen: number, alpha: number) {
    const lid = this.ghosts[0];
    this.show(lid, alpha);
    lid.material.uniforms.grown.value = risen;
    lid.position.copy(this.base).addScaledVector(this.ahead, .80).setY(this.base.y - 1.1 * (1 - risen) + .04);
    lid.rotation.set(0, this.yaw, 0);
  }

  private dome(risen: number, alpha: number) {
    const [dome, ...souls] = this.ghosts, turn = (this.releasedAt ? dome.material.uniforms.time.value : 0) * 3.4;
    this.show(dome, alpha, .35 + .65 * risen);
    dome.position.set(this.base.x, this.base.y + 1.25, this.base.z);
    souls.forEach((soul, i) => {
      const angle = turn + i * Math.PI * 2 / 3;
      this.show(soul, alpha, .085);
      soul.position.set(this.base.x + Math.cos(angle) * 1.12 * risen, this.base.y + 1.25 + .45 * Math.sin(angle * 1.5 + i), this.base.z + Math.sin(angle) * 1.12 * risen);
    });
  }

  private graves(risen: number, alpha: number) {
    this.floorSeal(this.seals[0], this.base, alpha * .8, .55 + .45 * risen, risen * 1.1);
    this.ghosts.forEach((grave, i) => {
      const angle = this.yaw + (i / this.ghosts.length - .5) * Math.PI * 1.75 + .12, hand = i % 2 === 1;
      const late = clamp01(risen * 1.5 - Math.abs(i - 3) * .12);
      this.show(grave, alpha, hand ? 1.05 : 1.55);
      grave.material.uniforms.grown.value = late;
      grave.position.set(this.base.x + Math.sin(angle) * 1.05, this.base.y + .03 - (1 - late) * .7, this.base.z + Math.cos(angle) * 1.05);
      grave.rotation.set(0, angle, hand ? .10 * Math.sin(grave.material.uniforms.time.value * 7 + i * 2) : (i % 4 - 1) * .09);
    });
  }

  private column(alpha: number) {
    this.rig.anchor('book', this.spot);
    this.point.copy(this.spot).y += 2.1;
    this.link(this.spot, this.point, .13, alpha * .75, .75, -1);
    this.strand!.material.uniforms.taper.value = 1; // The light thins out toward the sky.
    this.ghosts.forEach((hand, i) => {
      const s = i ? -1 : 1;
      this.show(hand, alpha * .9, .55);
      hand.position.copy(this.spot).addScaledVector(this.side, s * .20);
      hand.rotation.set(0, this.yaw + s * .4, s * -.45);
    });
  }

  private strike(time: number) {
    const own = this.spell === 'Dakkoth' || this.spell === 'Necronomicon' || this.spell === 'Graveyard' || this.spell === 'Immortality' || this.spell === 'Lichdom';
    const center = this.spell === 'TombBlock' || this.spell === 'Ward' ? this.spot.copy(this.base).addScaledVector(this.ahead, .80) : own ? this.spot.copy(this.base) : this.spot.copy(this.feet);
    if (this.spell === 'Sacrifice') this.rig.anchor('right', center).y = this.base.y;
    this.shock.position.set(center.x, center.y + .07, center.z);
    this.shock.userData.quiet = this.spell === 'Sap' || this.spell === 'Lichdom' || this.spell === 'Curse' || this.spell === 'BrainFreeze' || this.spell === 'Sacrifice';
    switch (this.spell) {
      case 'Hex': this.point.copy(this.chest).y += .9; this.spray(this.point, 42, 1.0, .5, .045, 1.0, 1.4, time); break;
      case 'ShadowBarter': this.gather(this.rig.anchor('right', this.point), 40, .45, .62, .065, time, this.chest); break;
      case 'Enfeeble': this.gather(this.feet, 40, .55, .60, .055, time, this.chest); break;
      case 'FingerOfDeath': this.spray(this.chest, 56, 2.9, 1.8, .060, .75, 1.2, time); break;
      case 'BoneChill': this.spray(this.chest, 54, 1.9, 2.6, .060, 1.1, 4.5, time); break;
      case 'BrainFreeze': this.point.copy(this.chest).setY(this.feet.y + 2.0); this.spray(this.point, 30, .9, 1.0, .040, .9, 2.4, time); break;
      case 'Sacrifice':
        this.rig.anchor('right', this.point);
        this.spray(this.point, 26, 1.6, 1.4, .050, .7, 3, time);
        this.gather(this.chest, 22, .10, .45, .055, time, this.point);
        break;
      case 'Sap': this.rig.anchor('right', this.point); this.spray(this.point, 22, 1.0, .9, .035, .5, 1, time); break;
      case 'Dakkoth': case 'Graveyard': case 'TombBlock': this.spray(center, 46, 1.7, 2.8, .055, .95, 6, time); break;
      case 'Necronomicon': this.rig.anchor('book', this.point); this.spray(this.point, 46, .9, 2.6, .045, 1.1, 1.0, time); break;
      case 'Lichdom': this.rig.anchor('heart', this.point); this.spray(this.point, 38, 1.5, 1.0, .040, .7, 0, time); break;
      case 'Curse': this.point.copy(this.chest).setY(this.feet.y + 2.5); this.spray(this.point, 30, .7, -.4, .040, 1.0, 1.2, time); break;
      case 'Immortality': this.point.copy(this.base).y += 1.2; this.spray(this.point, 40, 2.0, 1.2, .040, .8, 0, time); break;
      default: this.spray(this.spell === 'Ward' ? this.seals[0].position : this.chest, 24, 1.9, 1.5, .050, .6, 2.5, time);
    }
  }

  private fade(t: number, time: number) {
    const [first, second] = this.ghosts, seal = this.seals[0], out = 1 - smooth(t, .55, 1), wave = Math.min(1, t * (AFTERMATH_MS[this.spell] / 700));
    if (!this.shock.userData.quiet) this.show(this.shock, (1 - wave) ** 1.7, .25 + easeOut(wave) * (this.spell === 'Attack' || this.spell === 'Ward' ? .7 : 1.2));
    switch (this.spell) {
      case 'Attack': this.show(first, (1 - t) ** 3, .15 + .35 * easeOut(t)); first.position.copy(this.chest); break;
      case 'Hex': {
        // The seal tips over and brands the ground beneath its victim.
        const fall = easeOut(t * 2.4);
        this.show(seal, out, .72 + .28 * fall);
        seal.position.copy(this.chest).setY(THREE.MathUtils.lerp(this.chest.y, this.feet.y + .07, fall));
        seal.rotation.set(-Math.PI / 2 * fall, this.yaw * (1 - fall), 5 + t * 1.5);
        break;
      }
      case 'ShadowBarter': {
        const back = easeOut(t * 1.3);
        this.show(first, 1 - smooth(t, .35, .8), 1.9 - .7 * back);
        first.material.uniforms.grown.value = 1 - smooth(t, .3, .85);
        first.position.copy(this.chest).addScaledVector(this.ahead, -.42 - 1.0 * back).setY(this.feet.y + .10 - .25 * back);
        first.rotation.set(0, this.yaw, 0);
        first.rotateX(.20 + 1.0 * back);
        break;
      }
      case 'Enfeeble': {
        const drag = easeOut(t * 1.4);
        this.claws(.62 - .75 * drag, .58, out, .55 + .25 * drag);
        this.floorSeal(seal, this.feet, out, .75 - .25 * drag, 1.1);
        this.rig.anchor('right', this.from);
        this.link(this.chest, this.from, .05, out * .9, 0, 1);
        break;
      }
      case 'FingerOfDeath':
        this.rig.anchor('finger', this.from);
        this.link(this.from, this.chest, .075 * (1 - t) ** 2 + .004, (1 - t) ** 1.4, 1 - t * .7, 1);
        this.show(first, (1 - t) ** 2, .14 + .46 * easeOut(t * 1.6));
        first.position.copy(this.chest);
        break;
      case 'BoneChill': {
        const burst = easeOut(t * 5);
        this.exhale(1 - smooth(t, .20, .45), 1.1);
        this.show(first, 1 - smooth(t, .70, 1), 1);
        first.scale.set(.7 + .3 * burst, burst * 1.05 + .001, .7 + .3 * burst);
        first.material.uniforms.grown.value = 1 - smooth(t, .62, 1);
        first.position.set(this.feet.x, this.feet.y + .03, this.feet.z);
        break;
      }
      case 'Ward': this.shield(1, out); break;
      case 'TombBlock':
        this.lid(1 - smooth(t, .55, 1), 1);
        this.ghosts[0].position.setY(this.base.y + .04);
        this.floorSeal(seal, this.spot.copy(this.base).addScaledVector(this.ahead, .80), out, .6, 1.1);
        break;
      case 'BrainFreeze': {
        const grown = easeOut(t * 5);
        this.show(this.strand!, 0);
        this.show(first, 1 - smooth(t, .70, 1), .6 + .4 * grown);
        first.material.uniforms.grown.value = grown * (1 - smooth(t, .65, 1));
        first.position.set(this.chest.x, this.feet.y + 2.02, this.chest.z);
        first.rotation.y = t * .8;
        if (t < .7 && this.every(60, time)) this.spray(first.position, 2, .4, .1, .025, .9, 1.4, time);
        break;
      }
      case 'Sacrifice':
        this.show(this.strand!, 0);
        this.rig.anchor('right', first.position);
        this.show(first, (1 - t) ** 3, .07 + .7 * easeOut(t));
        break;
      case 'Immortality': this.dome(1, out); break;
      case 'Graveyard': this.graves(1 - smooth(t, .6, 1), 1); break;
      case 'Sap':
        this.rig.anchor('right', first.position);
        this.show(first, (1 - t) ** 2, .8 * (1 - t));
        this.link(this.chest, first.position, .06 * (1 - t), (1 - t) ** 2, 0, 1);
        break;
      case 'Dakkoth':
        this.show(first, 0);
        this.floorSeal(seal, this.base, out, 1 + .25 * easeOut(t), 1.1);
        break;
      case 'Lichdom':
        this.rig.anchor('heart', first.position);
        this.show(first, (1 - t) ** 2, .16 + .5 * easeOut(t));
        this.halo(seal, out, 1.1);
        break;
      case 'Necronomicon': {
        this.floorSeal(seal, this.base, out, 1, 1.1);
        this.column(out);
        if (t < .6 && this.every(40, time)) this.spray(this.spot, 2, .35, 1.7, .035, .9, -.4, time);
        break;
      }
      case 'Curse': {
        // The mark sinks through the victim and disappears.
        const sink = smooth(t, .30, .90);
        this.show(first, 0);
        this.show(seal, 1 - smooth(t, .75, 1), .90);
        seal.position.copy(this.chest).setY(this.feet.y + 2.55 - 2.40 * sink);
        seal.rotation.set(-Math.PI / 2, 0, t * 2);
        break;
      }
    }
    if (second && this.spell === 'ShadowBarter') this.show(second, 0);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.remove(this.root);
    this.motes.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}

/** Retained instances of two spells cover every program, keeping them compiled between casts. */
export function wrecknaSpellWarmupRoots(): THREE.Object3D[] {
  const scene = new THREE.Scene(), caster = new THREE.Group();
  const rig: WrecknaRig = { seconds: () => 0, anchor: (_name, out) => out.set(0, 1.6, 0) };
  return (['Enfeeble', 'BoneChill'] as const).map(spell => {
    const { root } = new WrecknaSpellVisual(scene, spell, caster, new THREE.Vector3(0, 1.25, 2), 0, rig);
    scene.remove(root);
    root.traverse(child => { child.visible = true; });
    return root;
  });
}
