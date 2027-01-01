import * as THREE from 'three';
import { VESPER_RELEASE_SECONDS, type VesperStrike, KAZKA_RELEASE_SECONDS, type KazkaCast } from './kazkaModel.ts';

const FLIGHT_MS: Record<KazkaCast, number> = { Qombucha: 520, Escalation: 460, Mockingjay: 780, Attack: 300 };
const AFTERMATH_MS: Record<KazkaCast, number> = { Qombucha: 1150, Escalation: 850, Mockingjay: 950, Attack: 450 };
const CAST_TIMEOUT_MS = 8000;

/** A falling edge; GLSL leaves smoothstep undefined when its bounds descend. */
export const fall = 'float fall(float a, float b, float x) { return 1.0 - smoothstep(a, b, x); }';
export const noise = `${fall}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

type Mote = { velocity: THREE.Vector3; origin: THREE.Vector3; born: number; life: number; size: number; spin: number; gravity: number };

/** A fixed pool of flying drops, stitches or feathers with ballistic motion. */
export class Motes {
  readonly mesh: THREE.InstancedMesh;
  private readonly motes: (Mote | undefined)[];
  private next = 0;
  private readonly node = new THREE.Object3D();
  private readonly lead = new THREE.Vector3();

  constructor(geometry: THREE.BufferGeometry, private readonly material: THREE.Material, private readonly count: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.userData.characterEffect = true;
    this.motes = new Array(count).fill(undefined);
    this.node.scale.setScalar(0);
    this.node.updateMatrix();
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, this.node.matrix);
  }

  emit(mote: Mote) {
    this.motes[this.next] = mote;
    this.next = (this.next + 1) % this.count;
  }

  update(time: number) {
    for (let i = 0; i < this.count; i++) {
      const mote = this.motes[i];
      const age = mote ? (time - mote.born) / 1000 : 0;
      if (!mote || age < 0 || age >= mote.life) this.node.scale.setScalar(0);
      else {
        const t = age / mote.life;
        this.node.position.copy(mote.origin).addScaledVector(mote.velocity, age);
        this.node.position.y -= mote.gravity * age * age * .5;
        if (this.node.position.y < .04) this.node.position.y = .04;
        this.lead.copy(this.node.position).add(mote.velocity);
        this.lead.y -= mote.gravity * age;
        this.node.lookAt(this.lead);
        this.node.rotateZ(mote.spin * age);
        this.node.scale.setScalar(mote.size * Math.min(1, t * 8) * (1 - t * t));
      }
      this.node.updateMatrix();
      this.mesh.setMatrixAt(i, this.node.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); this.mesh.dispose(); }
}

/** A lit, translucent bead: hot where it faces the viewer and deep at the rim. */
export function glowMaterial(tint: number, alpha = 1, core = new THREE.Color(1, .72, .42)) {
  return new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(tint) }, alpha: { value: alpha }, heart: { value: core } },
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN, vV;
      void main() { vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 v = modelViewMatrix * p; vN = normalMatrix * n; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 tint, heart; uniform float alpha; varying vec3 vN, vV;
      void main() { float facing = abs(dot(normalize(vN), normalize(vV)));
        float core = pow(facing, 5.0);
        gl_FragColor = vec4(tint * (0.55 + 0.75 * facing) + heart * core * 0.65, (0.25 + 0.75 * facing) * alpha); }`,
  });
}

/** A ground wave with a bright leading edge and a soft wake. */
export function shockMaterial(tint: number) {
  return new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(tint) }, alpha: { value: 0 } },
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 tint; uniform float alpha; varying vec2 vUv; ${fall}
      void main() { float r = length(vUv * 2.0 - 1.0);
        float wake = smoothstep(0.45, 0.93, r) * fall(0.93, 1.0, r), lip = smoothstep(0.86, 0.94, r) * fall(0.94, 1.0, r);
        gl_FragColor = vec4(tint * (0.7 + lip) + vec3(1.0, 0.8, 0.6) * lip * 0.35, (wake * wake * 0.55 + lip * 0.6) * alpha); }`,
  });
}

/** Amber tea sloshing in an invisible vessel. */
function brewMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, alpha: { value: 1 } },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `uniform float time; varying vec3 vN, vV, vP;
      void main() { vP = position;
        vec3 p = position * (1.0 + 0.055 * sin(position.y * 9.0 + time * 9.0) + 0.045 * sin(position.x * 11.0 - time * 7.0));
        vec4 v = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float time, alpha; varying vec3 vN, vV, vP; ${noise}
      void main() { float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float a = atan(vP.z, vP.x);
        float swirl = noise(vec2(a * 2.0 + time * 3.0 + vP.y * 5.0, vP.y * 6.0 - time * 2.0));
        float froth = smoothstep(0.62, 0.86, noise(vP.xz * 9.0 + vP.y * 7.0 + time * 1.6));
        vec3 c = mix(vec3(0.42, 0.08, 0.01), vec3(0.98, 0.44, 0.05), swirl);
        c += rim * vec3(0.90, 0.52, 0.16) + froth * vec3(0.60, 0.48, 0.26);
        gl_FragColor = vec4(c * 0.80, (0.72 + 0.28 * rim) * alpha); }`,
  });
}

/** The spilled brew spreads, fizzes and evaporates. */
function puddleMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, spread: { value: 0 }, alpha: { value: 0 } },
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, spread, alpha; varying vec2 p; ${noise}
      void main() { float r = length(p), a = atan(p.y, p.x);
        float edge = spread * (0.78 + 0.07 * sin(a * 3.0 + 1.0) + 0.05 * sin(a * 5.0 - 0.6) + 0.10 * noise(p * 6.0));
        float body = fall(edge - 0.10, edge, r);
        float lip = smoothstep(edge - 0.16, edge - 0.03, r) * body;
        float id = hash(floor(p * 9.0));
        vec2 cell = fract(p * 9.0) - 0.5 - 0.36 * (vec2(id, hash(floor(p * 9.0) + 7.0)) - 0.5);
        float bubble = fall(0.0, 0.06, abs(length(cell) - 0.30 * id * fract(id * 5.0 + time * (0.7 + id))));
        vec3 c = mix(vec3(0.75, 0.24, 0.03), vec3(1.0, 0.66, 0.16), lip + 0.35 * noise(p * 5.0 + time)) + bubble * vec3(0.7, 0.6, 0.35);
        gl_FragColor = vec4(c, body * alpha * (0.62 + 0.38 * lip)); }`,
  });
}

/** An embroidered band of light: counted cross-stitches on an open cylinder. */
function bandMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, alpha: { value: 0 }, sewn: { value: 1 }, gold: { value: 0 }, dial: { value: 0 } },
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, alpha, sewn, gold, dial; varying vec2 vUv; ${fall}
      void main() {
        if (dial > 0.5) {
          // A pair of brass rims and twelve luminous hour marks, like the breastplate.
          float x = fract(vUv.x + time * 0.63);
          float y = abs(vUv.y - 0.5);
          float tick = abs(fract(12.0 * x) - 0.5);
          float brass = smoothstep(0.30, 0.39, y) + fall(0.04, 0.095, tick) * fall(0.14, 0.22, y);
          float quill = fall(0.0, 0.035, abs(y - 0.29 * tick));
          vec3 enamel = vec3(0.04, 1.0, 0.86) * (0.32 + quill * 1.7);
          gl_FragColor = vec4(mix(enamel, vec3(1.8, 0.97, 0.26), brass), alpha * sewn);
          return;
        }
        vec2 grid = vec2(vUv.x * 168.0, vUv.y * 17.0), cell = floor(grid), f = fract(grid);
        // Eight-pointed stars alternate with diamonds between two running borders.
        vec2 q = abs(vec2(mod(cell.x, 21.0) - 10.0, cell.y - 8.0));
        float hi = max(q.x, q.y), lo = min(q.x, q.y);
        float star = step(lo, 3.0) * step(hi - lo, 3.0) * step(0.5, hi - lo) * step(0.5, lo) * step(hi, 6.5);
        float d = abs(mod(cell.x + 10.5, 21.0) - 10.5 + 0.5) + q.y;
        float diamond = step(d, 3.5) * step(mod(d, 2.0), 0.6);
        float border = step(7.5, q.y) + step(6.5, q.y) * step(mod(cell.x, 4.0), 1.5);
        float thread = clamp(star + diamond + border, 0.0, 1.0);
        float cross_ = max(fall(0.08, 0.30, abs(f.x - f.y)), fall(0.08, 0.30, abs(f.x + f.y - 1.0)));
        float drawn = smoothstep(0.0, 0.02, sewn - vUv.x);
        float needle = exp(-abs(sewn - vUv.x) * 60.0) * step(sewn, 0.999);
        float shimmer = 0.75 + 0.45 * sin(vUv.x * 37.7 - time * 9.0);
        vec3 c = mix(vec3(1.0, 0.07, 0.13), vec3(1.0, 0.66, 0.22), clamp(gold + border * 0.55, 0.0, 1.0));
        float glow = 0.13 * smoothstep(0.0, 0.35, vUv.y) * fall(0.65, 1.0, vUv.y);
        gl_FragColor = vec4(c * shimmer * 1.7 + needle * vec3(1.0, 0.8, 0.6), (thread * cross_ + glow) * drawn * alpha + needle * alpha * 0.8); }`,
  });
}

/** One wing drawn from the shoulder; feathers are cut and lit in the shader. */
function wingGeometry(side: number) {
  const geometry = new THREE.PlaneGeometry(1, 1, 10, 6);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) + .5, v = position.getY(i) + .5;
    const sweep = -.55 * u * u;
    const chord = .52 * (1 - .45 * u);
    position.setXYZ(i, side * u * .92, .10 * Math.sin(u * Math.PI), .16 + sweep + (v - 1) * chord + .10 * u);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function plumageMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, alpha: { value: 0 } },
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, alpha; varying vec2 vUv; ${noise}
      void main() { float quill = vUv.x * 9.0, f = fract(quill) - 0.5;
        float tip = 0.06 + 0.30 * f * f * 4.0 + 0.12 * hash(vec2(floor(quill), 3.0));
        float cut = smoothstep(tip - 0.02, tip + 0.05, vUv.y);
        float barb = 0.72 + 0.28 * sin((vUv.y * 60.0 + abs(f) * 34.0));
        float shaft = fall(0.0, 0.07, abs(f));
        float flame = noise(vec2(vUv.x * 7.0, vUv.y * 5.0 + time * 4.0));
        vec3 c = mix(vec3(1.0, 0.06, 0.08), vec3(1.0, 0.62, 0.16), smoothstep(0.35, 1.0, vUv.y) * 0.8 + flame * 0.25);
        // The mockingjay's white wing bar.
        c = mix(c, vec3(1.0, 0.93, 0.82), fall(0.0, 0.07, abs(vUv.y - 0.60)) * smoothstep(0.12, 0.32, vUv.x) * 0.9);
        gl_FragColor = vec4(c * (0.75 * barb + shaft * 0.5 + 0.35), cut * alpha * 0.92); }`,
  });
}

/** A bounded cast: windup in Kazka's palms, flight, impact and dissolving traces. */
export class KazkaSpellVisual {
  readonly root = new THREE.Group();
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly shaders: THREE.ShaderMaterial[] = [];
  private readonly motes: Motes;
  private readonly head = new THREE.Group();
  private readonly orb?: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly puddle?: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly bands: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>[] = [];
  private readonly wings: THREE.Group[] = [];
  private readonly plumage?: THREE.ShaderMaterial;
  private readonly skin?: THREE.ShaderMaterial;
  private readonly shock: THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial>;
  private readonly launch = new THREE.Vector3();
  private readonly palm = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly feet: THREE.Vector3;
  private releasedAt?: number;
  private impactedAt?: number;
  private emittedAt = 0;
  private disposed = false;

  constructor(private readonly scene: THREE.Scene, private readonly spell: KazkaCast, private readonly caster: THREE.Object3D,
    private readonly target: THREE.Vector3, private readonly startedAt: number,
    /** Animation clock and palm position; an interrupted rig returns undefined and releases at once. */
    private readonly rig: { strike?: VesperStrike; seconds: (time: number) => number | undefined; palm: (out: THREE.Vector3, right: boolean) => THREE.Vector3 },
    private readonly onImpact: () => void, private readonly random: () => number = Math.random) {
    this.root.name = rig.strike ? `Vesper-${rig.strike}` : `Kazka-${spell}`;
    this.root.userData.characterEffect = true;
    this.feet = target.clone().setY(target.y - 1.2);
    const tint = rig.strike ? 0x32ffe1 : spell === 'Qombucha' ? 0xff8a1c : spell === 'Mockingjay' ? 0xff3a1c : 0xff1d3c;
    this.shock = new THREE.Mesh(this.own(new THREE.RingGeometry(.42, 1, 64)), this.keep(shockMaterial(tint)));
    this.shock.rotation.x = -Math.PI / 2;
    this.shock.visible = false;
    this.root.add(this.head, this.shock);

    if (spell === 'Qombucha') {
      this.motes = new Motes(new THREE.SphereGeometry(1, 10, 8), glowMaterial(tint), 96);
      this.orb = new THREE.Mesh(this.own(new THREE.SphereGeometry(1, 32, 22)), this.shader(brewMaterial()));
      this.head.add(this.orb);
      this.puddle = new THREE.Mesh(this.own(new THREE.PlaneGeometry(2.7, 2.7)), this.shader(puddleMaterial()));
      this.puddle.rotation.x = -Math.PI / 2;
      this.puddle.position.copy(this.feet).setY(this.feet.y + .05);
      this.puddle.visible = false;
      this.root.add(this.puddle);
    } else if (spell === 'Mockingjay') {
      this.motes = new Motes(featherGeometry(), glowMaterial(tint, .95), 84);
      this.plumage = this.shader(plumageMaterial());
      this.skin = this.keep(glowMaterial(0xff2a1c, 0));
      const bird = new THREE.Mesh(this.own(birdBody()), this.skin);
      this.head.add(bird);
      for (const side of [-1, 1]) {
        const wing = new THREE.Group();
        wing.position.set(side * .05, .04, .06);
        wing.add(new THREE.Mesh(this.own(wingGeometry(side)), this.plumage));
        this.wings.push(wing);
        this.head.add(wing);
      }
      const tail = new THREE.PlaneGeometry(.42, .80, 6, 4);
      const p = tail.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = p.getY(i) / .80 + .5;
        p.setXYZ(i, p.getX(i) * (1.35 - v), .04 * Math.cos(p.getX(i) * 7), -.18 - (1 - v) * .72);
      }
      this.head.add(new THREE.Mesh(this.own(tail), this.plumage));
    } else {
      this.motes = new Motes(rig.strike ? featherGeometry() : stitchGeometry(), glowMaterial(tint), 72);
      const count = spell === 'Escalation' ? 3 : 1;
      for (let i = 0; i < count; i++) {
        const material = this.shader(bandMaterial());
        material.uniforms.dial.value = rig.strike ? 1 : 0;
        material.uniforms.gold.value = i === 2 ? .55 : i * .12;
        const band = new THREE.Mesh(this.own(new THREE.CylinderGeometry(1, 1, .30, 72, 1, true)), material);
        band.visible = false;
        this.bands.push(band);
        this.root.add(band);
      }
    }
    this.root.add(this.motes.mesh);
    this.head.visible = false;
    scene.add(this.root);
  }

  private own<T extends THREE.BufferGeometry>(geometry: T) { this.geometries.add(geometry); return geometry; }
  private keep(material: THREE.ShaderMaterial) { this.materials.push(material); return material; }
  private shader(material: THREE.ShaderMaterial) { this.materials.push(material); this.shaders.push(material); return material; }

  private spray(origin: THREE.Vector3, count: number, speed: number, lift: number, size: number, life: number, gravity: number, time: number) {
    for (let i = 0; i < count; i++) {
      const angle = this.random() * Math.PI * 2, out = speed * (.35 + .65 * this.random());
      this.motes.emit({ origin: origin.clone(), velocity: new THREE.Vector3(Math.cos(angle) * out, lift * (.3 + .7 * this.random()), Math.sin(angle) * out),
        born: time, life: life * (.6 + .4 * this.random()), size: size * (.5 + .5 * this.random()), spin: (this.random() - .5) * 12, gravity });
    }
  }

  /** Position on the flight path; 0 is the palms and 1 the target's chest. */
  private route(t: number, out: THREE.Vector3) {
    out.lerpVectors(this.launch, this.target, t);
    if (this.spell === 'Qombucha') out.y += 4 * t * (1 - t) * (.45 + .10 * this.launch.distanceTo(this.target));
    if (this.spell === 'Mockingjay') {
      // Soar, bank to one side, then stoop onto the target.
      out.y += Math.sin(Math.PI * Math.pow(t, .72)) * 1.35;
      const dx = this.target.x - this.launch.x, dz = this.target.z - this.launch.z, length = Math.hypot(dx, dz) || 1;
      const bank = Math.sin(Math.PI * 2 * t) * .55 * (1 - t * .4);
      out.x += -dz / length * bank;
      out.z += dx / length * bank;
    }
    return out;
  }

  update(time: number) {
    if (this.disposed) return false;
    for (const material of this.shaders) material.uniforms.time.value = (time - this.startedAt) / 1000;
    const release = this.rig.strike ? VESPER_RELEASE_SECONDS[this.rig.strike] : KAZKA_RELEASE_SECONDS[this.spell];
    if (this.releasedAt === undefined) {
      const seconds = this.rig.seconds(time);
      this.rig.palm(this.palm, this.spell === 'Escalation' || this.spell === 'Attack');
      if (seconds !== undefined && seconds < release && time < this.startedAt + CAST_TIMEOUT_MS) {
        this.windup(seconds, time);
        this.motes.update(time);
        return true;
      }
      this.launch.copy(this.palm);
      this.releasedAt = time;
    }
    const flight = (time - this.releasedAt) / FLIGHT_MS[this.spell];
    if (flight < 1) this.fly(Math.max(0, flight), time);
    else {
      if (this.impactedAt === undefined) {
        this.impactedAt = time;
        this.strike(time);
        this.onImpact();
        if (this.disposed) return false;
      }
      const after = (time - this.impactedAt) / AFTERMATH_MS[this.spell];
      if (after >= 1) { this.dispose(); return false; }
      this.fade(after);
    }
    this.motes.update(time);
    return true;
  }

  private every(ms: number, time: number) {
    if (time - this.emittedAt < ms) return false;
    this.emittedAt = time;
    return true;
  }

  private windup(seconds: number, time: number) {
    const smooth = THREE.MathUtils.smoothstep;
    if (this.orb) {
      const grown = smooth(seconds, .22, .82);
      this.head.visible = grown > 0;
      this.head.position.copy(this.palm);
      // The brew hovers between the stirring hand and the cup, then above the lifted palms.
      this.head.position.y += .10 * smooth(seconds, .75, .96);
      this.head.rotation.y = seconds * 9;
      this.orb.scale.setScalar(.001 + .185 * grown);
      if (grown > .05 && this.every(45, time)) this.spray(this.head.position, 1, .28, .9, .022, .6, -.4, time);
    } else if (this.spell === 'Mockingjay') {
      const kindled = smooth(seconds, .28, .80);
      this.head.visible = kindled > 0;
      this.head.position.copy(this.palm);
      this.head.quaternion.copy(this.caster.getWorldQuaternion(new THREE.Quaternion()));
      this.head.scale.setScalar(.10 + .16 * kindled);
      this.skin!.uniforms.alpha.value = kindled;
      this.plumage!.uniforms.alpha.value = kindled;
      this.flap(.95 + .12 * Math.sin(seconds * 40));
      if (kindled > .1 && this.every(70, time)) this.spray(this.palm, 1, .45, .7, .10, .7, .3, time);
    } else {
      this.caster.getWorldPosition(this.point);
      const beats = this.spell === 'Escalation' ? [.12, .42, .74] : [.04];
      beats.forEach((beat, i) => {
        const band = this.bands[i], t = smooth(seconds, beat, beat + .28);
        band.visible = t > 0;
        band.material.uniforms.alpha.value = Math.min(1, t * 2);
        band.material.uniforms.sewn.value = t;
        band.rotation.y = (i % 2 ? -1 : 1) * seconds * (1.4 + i * .5);
        if (this.spell === 'Attack') {
          band.position.copy(this.palm);
          band.scale.setScalar(.24 * t + .001);
        } else {
          // Every beat stacks another, wider verse around the storyteller.
          band.position.set(this.point.x, this.point.y + .55 + i * .62 + .05 * Math.sin(seconds * 5 + i), this.point.z);
          const beatPulse = 1 + .12 * Math.exp(-Math.max(0, seconds - beat - .28) * 9) * t;
          band.scale.set((.74 + i * .13) * beatPulse, 1 + i * .12, (.74 + i * .13) * beatPulse);
        }
      });
      if (this.spell === 'Escalation' && seconds > .15 && this.every(40, time)) this.spray(this.palm, 1, .25, .35, .035, .5, .2, time);
    }
  }

  private flap(angle: number) { this.wings.forEach((wing, i) => { wing.rotation.z = (i ? 1 : -1) * angle; }); }

  private fly(t: number, time: number) {
    if (this.bands.length) {
      this.bands.forEach((band, i) => {
        // Bands leave in order and tighten one by one around the victim.
        const lag = this.bands.length > 1 ? i * .16 : 0;
        const k = THREE.MathUtils.clamp((t - lag) / (1 - (this.bands.length - 1) * .16), 0, 1), eased = k * k * (3 - 2 * k);
        if (this.spell === 'Attack') {
          band.visible = true;
          band.position.lerpVectors(this.launch, this.target, k);
          band.scale.setScalar(.24 + .10 * Math.sin(k * Math.PI));
          if (this.rig.strike) {
            const sweep = Math.sin(k * Math.PI);
            const dive = this.rig.strike === 'Dive';
            band.position.y += sweep * (dive ? .72 : .17);
            band.rotation.set(.66 + sweep * .48, time * .013, dive ? -.4 : .75);
            band.scale.setScalar(.26 + sweep * (dive ? .31 : .16));
          } else band.rotation.set(Math.PI / 2, 0, time * .02);
        } else {
          this.caster.getWorldPosition(this.point);
          const x = THREE.MathUtils.lerp(this.point.x, this.target.x, eased), z = THREE.MathUtils.lerp(this.point.z, this.target.z, eased);
          const y0 = this.point.y + .55 + i * .62, y1 = this.feet.y + .60 + i * .55;
          band.position.set(x, THREE.MathUtils.lerp(y0, y1, eased) + Math.sin(k * Math.PI) * .30, z);
          const radius = THREE.MathUtils.lerp(.74 + i * .13, .52, THREE.MathUtils.smoothstep(k, .55, 1));
          band.scale.set(radius, 1, radius);
          band.rotation.y += .16 * (i % 2 ? -1 : 1);
          band.rotation.x = Math.sin(k * Math.PI) * .22;
        }
        band.material.uniforms.sewn.value = 1.1;
        band.material.uniforms.alpha.value = 1;
      });
      this.point.copy(this.bands[0].position);
      if (this.every(24, time)) this.spray(this.point, 2, .4, .5, .045, .4, .6, time);
      return;
    }
    this.head.visible = true;
    this.route(t, this.head.position);
    this.route(Math.min(1, t + .03), this.ahead);
    if (this.orb) {
      this.orb.scale.set(.185, .185, .185);
      this.velocity.copy(this.ahead).sub(this.head.position);
      if (this.velocity.lengthSq() > 1e-8) {
        this.head.lookAt(this.ahead);
        this.orb.scale.set(.165, .165, .235);
      }
      if (this.every(16, time)) this.spray(this.head.position, 2, .35, .4, .040, .45, 3.5, time);
      return;
    }
    if (this.ahead.distanceToSquared(this.head.position) > 1e-8) this.head.lookAt(this.ahead);
    this.head.rotateZ(Math.sin(Math.PI * 2 * t) * -.55);
    this.head.scale.setScalar(THREE.MathUtils.lerp(.26, .82, THREE.MathUtils.smoothstep(t, 0, .30)));
    // Three strong beats to climb, then folded wings for the stoop.
    const fold = THREE.MathUtils.smoothstep(t, .66, .86);
    this.flap(THREE.MathUtils.lerp(.12 + .72 * Math.sin(t * 34), .82, fold));
    this.skin!.uniforms.alpha.value = 1;
    this.plumage!.uniforms.alpha.value = 1;
    if (this.every(22, time)) this.spray(this.head.position, 1, .30, .15, .13, .75, .9, time);
  }

  private strike(time: number) {
    this.head.visible = false;
    this.shock.visible = true;
    this.shock.position.copy(this.feet).setY(this.feet.y + .07);
    if (this.puddle) {
      this.puddle.visible = true;
      this.spray(this.target, 58, 2.3, 3.6, .062, .95, 8.5, time);
    } else if (this.spell === 'Mockingjay') this.spray(this.target, 46, 1.9, 2.3, .19, .95, 2.2, time);
    else {
      const levels = this.spell === 'Escalation' ? 3 : 1;
      for (let i = 0; i < levels; i++) {
        this.point.copy(this.target);
        if (levels > 1) this.point.y = this.feet.y + .60 + i * .55;
        this.spray(this.point, levels > 1 ? 20 : 18, 2.3, 1.7, .070, .75, 3, time);
      }
    }
  }

  private fade(t: number) {
    const out = 1 - Math.pow(1 - t, 3);
    this.shock.scale.setScalar(.25 + out * (this.spell === 'Attack' ? .7 : 1.25));
    this.shock.material.uniforms.alpha.value = Math.pow(1 - t, 1.7);
    if (this.puddle) {
      this.puddle.material.uniforms.spread.value = Math.min(1, .25 + 1.1 * (1 - Math.pow(1 - Math.min(1, t * 2.2), 3)));
      this.puddle.material.uniforms.alpha.value = 1 - THREE.MathUtils.smoothstep(t, .55, 1);
    }
    this.bands.forEach((band, i) => {
      // The tightened verse snaps outward and unravels.
      const k = THREE.MathUtils.clamp(t * 1.9 - i * .10, 0, 1);
      band.visible = k < 1;
      const radius = (this.spell === 'Attack' ? .30 : .52) * (1 + .95 * k);
      band.scale.set(radius, this.spell === 'Attack' ? radius : 1 - .5 * k, radius);
      band.material.uniforms.alpha.value = Math.pow(1 - k, 1.6) * 1.5;
    });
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

/** Retained instances of every spell keep their programs compiled between casts. */
export function kazkaSpellWarmupRoots(): THREE.Object3D[] {
  const stage = new THREE.Scene(), origin = new THREE.Vector3();
  return (Object.keys(FLIGHT_MS) as KazkaCast[]).map(spell => {
    const visual = new KazkaSpellVisual(stage, spell, stage, origin, 0, { seconds: () => 0, palm: out => out.copy(origin) }, () => {});
    visual.root.traverse(child => { child.visible = true; });
    visual.root.removeFromParent();
    return visual.root;
  });
}

function featherGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -1); shape.quadraticCurveTo(.30, -.1, .12, .75); shape.quadraticCurveTo(0, 1.05, -.10, .75); shape.quadraticCurveTo(-.26, -.1, 0, -1);
  return new THREE.ShapeGeometry(shape, 5).rotateX(Math.PI / 2);
}

function stitchGeometry() {
  const shape = new THREE.Shape();
  const w = .22;
  const points = [[-1, -1 + w], [-1 + w, -1], [0, -w], [1 - w, -1], [1, -1 + w], [w, 0], [1, 1 - w], [1 - w, 1], [0, w], [-1 + w, 1], [-1, 1 - w], [-w, 0]];
  points.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

/** Breast, crested head and beak as one surface of revolution along +Z. */
function birdBody() {
  const profile: [number, number][] = [[0, -.30], [.035, -.26], [.075, -.14], [.100, .00], [.092, .12], [.062, .20], [.070, .26], [.060, .32], [.022, .36], [.012, .42], [0, .47]];
  return new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 16).rotateX(Math.PI / 2);
}
