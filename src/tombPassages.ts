import * as THREE from 'three';
import { glowMaterial, Motes, noise, shockMaterial } from './kazkaSpells.ts';
import { ghostMaterial } from './wrecknaSpells.ts';
import type { WrecknaFigure } from './wrecknaModel.ts';
import { finishTombEmergence, setTombGate, tombFront, tombSoulGeometry } from './wreckna-tomb.ts';

const SOUL = 0x4cbcff;
const CAST_WAIT_MS = 1200;
const { smoothstep, clamp, lerp } = THREE.MathUtils;
/** Lid: 0 shut, 1 wide open. It creaks open and falls shut with its full weight. */
const gate = (age: number, open: number, shut: number) =>
  smoothstep(age, open, open + 300) * (1 - clamp((age - shut) / 170, 0, 1) ** 3);

export type TombPassageRequest = {
  playerId: string;
  character: THREE.Group;
  figure?: WrecknaFigure;
  /** Coffin he leaves and coffin he enters; either may be missing. */
  from?: THREE.Group;
  to?: THREE.Group;
  /** Final resting position of the character root. */
  target: THREE.Vector3;
  /** Squares walked after leaving a coffin, ending on the target. */
  route?: THREE.Vector3[];
  startedAt: number;
};

/** The spectral wake left by a travelling soul; `head` and `tail` run along the tube. */
function wakeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, head: { value: 0 }, tail: { value: 0 }, alpha: { value: 0 }, tint: { value: new THREE.Color(SOUL) } },
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float time, head, tail; varying vec2 vUv; varying vec3 vN, vV;
      void main() { vUv = uv; float along = clamp((uv.x - tail) / max(head - tail, 0.001), 0.0, 1.0);
        vec3 p = position + normal * (0.15 * along * along - 0.10 + 0.05 * sin(uv.x * 60.0 - time * 18.0 + uv.y * 12.566));
        vec4 v = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float time, head, tail, alpha; uniform vec3 tint; varying vec2 vUv; varying vec3 vN, vV; ${noise}
      void main() { float along = (vUv.x - tail) / max(head - tail, 0.001);
        if (along < 0.0 || along > 1.0) discard;
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float smoke = noise(vec2(vUv.x * 34.0 - time * 7.0, sin(vUv.y * 6.2831853) * 1.6)) * 0.6 + noise(vec2(vUv.x * 80.0 - time * 12.0, cos(vUv.y * 6.2831853) * 3.0)) * 0.4;
        float body = facing * smoothstep(1.05 - along, 1.55 - along, smoke + 0.55) * (1.0 - smoothstep(0.96, 1.0, along));
        gl_FragColor = vec4(tint * (0.5 + smoke) + vec3(0.45, 0.60, 0.65) * along * along * facing, body * alpha); }`,
  });
}

class TombPassage {
  readonly root = new THREE.Group();
  private readonly owned: { dispose(): void }[] = [];
  private readonly motes: Motes;
  private readonly shocks: THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial>[] = [];
  private readonly soul = new THREE.Group();
  private readonly skull: THREE.ShaderMaterial;
  private readonly eyes: THREE.ShaderMaterial;
  private readonly wake?: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>;
  private readonly curve: THREE.CatmullRomCurve3;
  private readonly walks: boolean;
  private readonly slams: { at: number; tomb: THREE.Group; done?: number }[] = [];
  private readonly duration: number;
  private readonly flight: { start: number; end: number };
  private readonly startYaw: number;
  private readonly endYaw: number;
  private clock?: number;
  private emittedAt = 0;
  private done = false;
  private readonly point = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, readonly request: TombPassageRequest, near: boolean, private readonly random: () => number = Math.random) {
    const { character, figure, from, to, target } = request;
    this.root.name = 'TombPassage';
    this.root.userData.characterEffect = true;
    this.walks = near || !to;
    for (const tomb of [from, to]) if (tomb) finishTombEmergence(tomb);
    const seat = (tomb: THREE.Group, out: number, height: number) => tombFront(tomb, new THREE.Vector3()).multiplyScalar(out).add(tomb.position).add(new THREE.Vector3(0, height, 0));
    const yaw = (tomb: THREE.Group) => { const front = tombFront(tomb, new THREE.Vector3()); return Math.atan2(front.x, front.z); };
    this.startYaw = from ? yaw(from) : character.rotation.y;
    this.endYaw = to ? yaw(to) : this.startYaw;
    let points: THREE.Vector3[];
    if (this.walks && to) {
      // He drifts to the front of the coffin, turns his back on it and sinks in.
      points = [character.position.clone(), character.position.clone().lerp(seat(to, .95, 0), .55), seat(to, .95, .06), seat(to, .45, .10), seat(to, .06, .06)];
      this.flight = { start: 80, end: 1080 };
      this.slams.push({ at: 1080, tomb: to });
      this.duration = 1750;
      figure?.perform('Entomb');
    } else if (this.walks) {
      const route = request.route?.length ? request.route : [target];
      points = [seat(from!, .06, .06), seat(from!, .50, .10), seat(from!, .95, .06), ...route.map(cell => cell.clone())];
      this.flight = { start: 240, end: 1100 + route.length * 170 };
      this.slams.push({ at: 860, tomb: from! });
      this.duration = Math.max(1500, this.flight.end + 60);
    } else {
      // Only the soul travels. It leaves a coffin, or his body, in one long arc.
      const out = from ? [seat(from, .15, 1.45), seat(from, .95, 1.65)] : [character.position.clone().add(new THREE.Vector3(0, 1.6, 0)), character.position.clone().add(new THREE.Vector3(0, 2.7, 0))];
      const near = seat(to!, .95, 1.75), middle = out[1].clone().lerp(near, .5);
      const distance = out[1].distanceTo(near);
      middle.y += .9 + distance * .16;
      points = [...out, middle, near, seat(to!, .10, 1.40)];
      const start = from ? 230 : 330;
      this.flight = { start, end: start + 620 + Math.min(700, distance * 85) };
      if (from) this.slams.push({ at: 640, tomb: from });
      this.slams.push({ at: this.flight.end + 40, tomb: to! });
      this.duration = this.flight.end + 760;
      if (!from) figure?.perform('Entomb');
    }
    this.curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');

    this.motes = new Motes(new THREE.SphereGeometry(1, 8, 6), glowMaterial(SOUL, 1, new THREE.Color(.75, .95, 1)), 110);
    this.owned.push(this.motes);
    this.root.add(this.motes.mesh);
    const mesh = <G extends THREE.BufferGeometry>(geometry: G, material: THREE.ShaderMaterial, parent: THREE.Object3D) => {
      const made = new THREE.Mesh(geometry, material);
      made.raycast = () => {};
      made.frustumCulled = false;
      this.owned.push(geometry, material);
      parent.add(made);
      return made;
    };
    for (const { tomb } of this.slams) {
      const ring = mesh(new THREE.RingGeometry(.42, 1, 64), shockMaterial(SOUL), this.root);
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(tomb.position).y += .07;
      ring.visible = false;
      this.shocks.push(ring);
    }
    this.skull = ghostMaterial(SOUL, .30);
    this.eyes = glowMaterial(0xbdf2ff, 0, new THREE.Color(1, 1, 1));
    if (!this.walks) {
      this.wake = mesh(new THREE.TubeGeometry(this.curve, 90, .16, 12), wakeMaterial(), this.root);
      mesh(tombSoulGeometry(), this.skull, this.soul);
      for (const side of [-1, 1]) mesh(new THREE.SphereGeometry(.026, 8, 6), this.eyes, this.soul).position.set(side * .0675, .0165, .112);
    } else this.owned.push(this.skull, this.eyes);
    this.soul.visible = false;
    this.root.add(this.soul);
    scene.add(this.root);
    if (!to) figure?.perform('Emerge');
    this.apply(0, request.startedAt);
  }

  /** The body is drawn while he walks, or until his soul has left it. */
  get showsBody() { return !this.done && (this.walks || !this.request.from); }

  private spray(origin: THREE.Vector3, count: number, speed: number, lift: number, size: number, life: number, gravity: number, time: number) {
    for (let i = 0; i < count; i++) {
      const angle = this.random() * Math.PI * 2, out = speed * (.3 + .7 * this.random());
      this.motes.emit({ origin: origin.clone(), velocity: new THREE.Vector3(Math.cos(angle) * out, lift * (.3 + .7 * this.random()), Math.sin(angle) * out),
        born: time, life: life * (.6 + .4 * this.random()), size: size * (.5 + .5 * this.random()), spin: 0, gravity });
    }
  }

  /** Souls stream between the open coffin and the air in front of it. */
  private breathe(tomb: THREE.Group, inward: boolean, time: number) {
    const front = tombFront(tomb, new THREE.Vector3()), heart = tomb.position.clone().addScaledVector(front, .1).add(new THREE.Vector3(0, 1.35, 0));
    for (let i = 0; i < 2; i++) {
      const far = heart.clone().addScaledVector(front, .9 + .5 * this.random()).add(new THREE.Vector3((this.random() - .5) * 1.3, (this.random() - .5) * 1.7, (this.random() - .5) * 1.3));
      const life = .42;
      this.motes.emit({ origin: inward ? far : heart.clone(), velocity: (inward ? heart.clone().sub(far) : far.clone().sub(heart)).divideScalar(life), born: time, life, size: .030 + .025 * this.random(), spin: 0, gravity: 0 });
    }
  }

  update(time: number) {
    if (this.done) return false;
    const { character, from, to, figure, startedAt } = this.request;
    if ([character, from, to].some(part => part && !part.parent)) { this.finish(); return false; }
    // Let the Necronomicon answer before it swallows him.
    const casting = !this.walks && !from && figure?.castTime('Necronomicon') !== undefined && time < startedAt + CAST_WAIT_MS;
    if (this.clock === undefined && !casting) {
      this.clock = startedAt === time || this.walks || from ? startedAt : time;
      if (!this.walks && !from) figure?.perform('Entomb');
    }
    const age = this.clock === undefined ? 0 : time - this.clock;
    if (age >= this.duration) { this.finish(); return false; }
    this.apply(age, time);
    this.motes.update(time);
    return true;
  }

  private apply(age: number, time: number) {
    const { character, figure, from, to } = this.request;
    const t = clamp((age - this.flight.start) / (this.flight.end - this.flight.start), 0, 1);
    const emit = time - this.emittedAt >= 26;
    if (emit) this.emittedAt = time;

    // Coffin lids, and the blow as each one falls shut.
    this.slams.forEach((slam, i) => {
      const opens = slam.tomb === from ? 0 : this.walks ? 0 : Math.max(0, this.flight.end - 480);
      if (age >= slam.at + 170 && slam.done === undefined) {
        slam.done = time;
        this.spray(slam.tomb.position.clone().add(new THREE.Vector3(0, .15, 0)), 26, 1.7, 1.3, .040, .7, 3.5, time);
      }
      const since = slam.done === undefined ? Infinity : time - slam.done, open = gate(age, opens, slam.at);
      const jolt = Number.isFinite(since) ? Math.exp(-since / 95) : 0;
      setTombGate(slam.tomb, open, jolt, Math.max(open, jolt));
      const ring = this.shocks[i], wave = clamp(since / 520, 0, 1);
      ring.visible = Number.isFinite(since) && wave < 1;
      ring.scale.setScalar(.3 + .85 * (1 - (1 - wave) ** 3));
      ring.material.uniforms.alpha.value = (1 - wave) ** 1.6;
      if (emit && open > .35) this.breathe(slam.tomb, slam.tomb === to, time);
    });

    if (this.walks) {
      const inward = Boolean(to), eased = t * t * (3 - 2 * t);
      this.curve.getPoint(eased, character.position);
      // Depth inside the coffin: 0 in the open, 1 lying in it.
      const depth = inward ? smoothstep(t, .66, 1) : 1 - smoothstep(t, 0, .30);
      const turn = inward ? smoothstep(t, .22, .62) : 1;
      if (inward) {
        const swing = Math.atan2(Math.sin(this.endYaw - this.startYaw), Math.cos(this.endYaw - this.startYaw));
        character.rotation.y = this.startYaw + swing * turn;
      } else {
        // Out of the coffin first, then toward wherever he is going.
        this.curve.getTangent(clamp(eased, .001, .999), this.ahead);
        const heading = Math.atan2(this.ahead.x, this.ahead.z), swing = Math.atan2(Math.sin(heading - this.startYaw), Math.cos(heading - this.startYaw));
        character.rotation.y = this.startYaw + swing * smoothstep(t, .42, .72);
      }
      character.scale.set(lerp(1, .56, depth), lerp(1, .84, depth), lerp(1, .42, depth));
      figure?.setPresence(1 - smoothstep(depth, .55, 1));
      return;
    }

    if (!from) {
      const gone = smoothstep(age, 60, 460);
      figure?.setPresence(1 - gone);
      character.scale.set(lerp(1, .55, gone), lerp(1, 1.18, gone), lerp(1, .55, gone));
      if (emit && gone > .05 && gone < 1) this.spray(this.point.copy(character.position).setY(character.position.y + .5 + 1.4 * this.random()), 3, .5, 1.6, .045, .6, -.8, time);
    }
    // The soul itself: slow out of the grave, fast across, dragged in at the end.
    const eased = t < .5 ? 2.6 * t * t * (1 - .46 * t) : 1 - 2 * (1 - t) ** 2;
    const along = clamp(eased, 0, 1), alive = smoothstep(age, this.flight.start - 60, this.flight.start + 80) * (1 - smoothstep(age, this.flight.end - 30, this.flight.end + 60));
    this.soul.visible = alive > 0;
    this.curve.getPoint(along, this.soul.position);
    this.curve.getPoint(Math.min(1, along + .02), this.ahead);
    if (along < .98 && this.ahead.distanceToSquared(this.soul.position) > 1e-8) this.soul.lookAt(this.ahead);
    this.soul.scale.setScalar(lerp(.8, 1.75, Math.sin(Math.PI * clamp(t, .08, .92))) * Math.max(.001, alive));
    this.skull.uniforms.time.value = age / 1000;
    this.skull.uniforms.alpha.value = this.eyes.uniforms.alpha.value = alive;
    const wake = this.wake!.material.uniforms;
    wake.time.value = age / 1000;
    wake.head.value = along;
    wake.tail.value = clamp(smoothstep(age, this.flight.start + 180, this.flight.end + 330) * 1.02, 0, along);
    wake.alpha.value = smoothstep(age, this.flight.start, this.flight.start + 120) * (1 - smoothstep(age, this.flight.end + 120, this.flight.end + 420));
    this.wake!.visible = wake.alpha.value > 0;
    if (emit && alive > .5) this.spray(this.soul.position, 3, .55, .25, .050, .75, .4, time);
  }

  /** Leaves everyone exactly where the rules already put them. */
  finish() {
    if (this.done) return;
    this.done = true;
    const { character, figure, target } = this.request;
    for (const { tomb } of this.slams) setTombGate(tomb, 0, 0, 0);
    character.position.copy(target);
    character.scale.setScalar(1);
    figure?.setPresence(1);
    this.scene.remove(this.root);
    for (const resource of this.owned) resource.dispose();
  }
}

/** Client-side scenes for entering, leaving and travelling between Tombs. The rules never wait for them. */
export class TombPassages {
  private readonly active = new Map<string, TombPassage>();

  constructor(private readonly scene: THREE.Scene, private readonly settled: (playerId: string) => void) {}

  get size() { return this.active.size; }
  has(playerId: string) { return this.active.has(playerId); }
  showsBody(playerId: string) { return this.active.get(playerId)?.showsBody ?? false; }

  /** `near` means he walks in himself; otherwise only his soul travels. */
  start(request: TombPassageRequest, near: boolean) {
    this.finish(request.playerId);
    if (!request.from && !request.to) return;
    this.active.set(request.playerId, new TombPassage(this.scene, request, near));
  }

  finish(playerId: string) {
    const passage = this.active.get(playerId);
    if (!passage) return;
    this.active.delete(playerId);
    passage.finish();
    this.settled(playerId);
  }

  update(time: number) {
    for (const [playerId, passage] of this.active) if (!passage.update(time)) {
      this.active.delete(playerId);
      this.settled(playerId);
    }
  }

  clear() { for (const playerId of [...this.active.keys()]) this.finish(playerId); }
}

/** One flying soul covers every program these scenes use. */
export function tombPassageWarmupRoots(from: THREE.Group, to: THREE.Group): THREE.Object3D[] {
  const scene = new THREE.Scene();
  const passage = new TombPassage(scene, { playerId: 'warmup', character: new THREE.Group(), from, to, target: new THREE.Vector3(), startedAt: 0 }, false);
  scene.remove(passage.root);
  passage.root.traverse(child => { child.visible = true; });
  return [passage.root];
}
