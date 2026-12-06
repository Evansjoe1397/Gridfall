import * as THREE from 'three';
import { BOARD_SIZE, isBurningSquare, type Cell, type GameState } from '../shared/game.ts';

// One ember bed beneath seven tongues. Three of the tongues double as smoke billows.
const QUADS_PER_PATCH = 8;
const SMOKE_SECONDS = 1.8;
type Patch = { center: THREE.Vector3; litAt: number; outAt: number; seen: boolean };

export class PatchOfFlamesVisuals {
  readonly group = new THREE.Group();
  private readonly geometry = new THREE.PlaneGeometry(1, 1);
  private readonly material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      varying float part;
      varying float phase;
      varying float heat;
      varying float ignition;
      varying float smokeAge;
      void main() {
        vUv = uv;
        vec3 origin = instanceMatrix[3].xyz;
        part = float(gl_InstanceID % ${QUADS_PER_PATCH});
        float age = max(0., time - instanceMatrix[0].y);
        float outAt = instanceMatrix[0].z;
        smokeAge = outAt < 0. ? -1. : clamp((time - outAt) / ${SMOKE_SECONDS}, 0., 1.);
        float growth = smoothstep(0., .33, age);
        ignition = growth * (1. - smoothstep(.16, .55, age));
        heat = growth * (1. - smoothstep(0., .29, smokeAge));
        float seed = dot(origin.xz, vec2(3.71, 5.29));
        phase = seed + part * 2.4;
        vec4 center;
        if (part < .5) {
          center = modelViewMatrix * vec4(origin + vec3(position.x * 1.75, .012, -position.y * 1.75) * mix(.35, 1., growth), 1.);
        } else {
          float angle = seed + part * 1.0472;
          float ring = step(1.5, part);
          origin.xz += ring * vec2(cos(angle), sin(angle)) * (.52 + .07 * sin(phase));
          center = modelViewMatrix * vec4(origin + vec3(0., .035, 0.), 1.);
          float height = .79 - .20 * ring + .10 * sin(time * 3.4 + phase);
          // Reuse the center and two opposite tongues for the smoke.
          float plume = (part == 1. || part == 2. || part == 5.) ? max(0., smokeAge) : 0.;
          height *= mix(.18, 1., heat) + .25 * ignition;
          center.xy += vec2(position.x * (.69 + plume * .95), uv.y * (height + plume * 1.38));
          center.xy += plume * vec2(.24 * sin(phase + plume * 3.), .56 + .12 * sin(phase));
        }
        gl_Position = projectionMatrix * center;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      varying float part;
      varying float phase;
      varying float heat;
      varying float ignition;
      varying float smokeAge;
      void main() {
        vec2 p = vUv * 2. - 1.;
        vec3 color;
        float alpha;
        if (part < .5) {
          float radius = dot(p, p);
          float seams = sin(p.x * 17. + phase + 2.4 * sin(p.y * 8.))
                      + sin(p.y * 14. - p.x * 6. - phase);
          float coals = smoothstep(.85, 1.65, seams + .22 * sin(time * 2. + p.x * 5.));
          color = mix(vec3(.64, .055, .004), vec3(1., .32, .025), coals);
          alpha = (1. - smoothstep(.15, .95, radius)) * (.36 + .58 * coals);
        } else {
          float y = vUv.y;
          float wave = sin(phase + y * 8. - time * 4.);
          float bend = y * (.37 * wave + .19 * sin(phase - y * 13. + time * 5.3));
          float width = (.20 + .56 * smoothstep(0., .19, y)) * (1. - y);
          float edge = width - abs(p.x - bend);
          float body = smoothstep(-.07, .08, edge);
          float core = smoothstep(.02, .38, edge - y * .21);
          color = mix(vec3(1., .085, .006), vec3(1., .72, .16), core);
          alpha = body * smoothstep(0., .09, y) * (1. - smoothstep(.78, .97, y));
          // A cinder lifts away from each tongue and fades before looping.
          float lift = fract(time * .57 + phase);
          vec2 offset = (vUv - vec2(.5 + .18 * wave, .44 + .51 * lift)) * vec2(28., 24.);
          float spark = (1. - smoothstep(.25, 1., dot(offset, offset))) * lift * (1. - lift) * 3.;
          alpha = max(alpha, spark);
          color += vec3(0., .48, .09) * spark;
        }
        alpha *= heat;
        color = mix(color, vec3(1., .86, .32), ignition * .6);
        if (smokeAge >= 0. && (part == 1. || part == 2. || part == 5.)) {
          vec2 puff = vec2(p.x * 1.35, (vUv.y - .48) * 2.45);
          puff.x += .23 * sin(phase + vUv.y * 7. - smokeAge * 4.);
          float billow = dot(puff, puff) + .13 * sin(p.x * 9. + vUv.y * 8. + phase);
          float smoke = (1. - smoothstep(.17, .94, billow)) * smoothstep(0., .18, smokeAge)
                      * (1. - smoothstep(.47, 1., smokeAge)) * .76;
          vec3 ash = mix(vec3(.085, .072, .065), vec3(.48, .45, .41), vUv.y);
          color = mix(color, ash, smoke / max(.001, smoke + alpha));
          alpha = min(1., alpha + smoke);
        }
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  private batch = this.createBatch(BOARD_SIZE * BOARD_SIZE * QUADS_PER_PATCH);
  private readonly translation = new THREE.Matrix4();

  private readonly patches = new Map<string, Patch>();
  private matchStartedAt?: number;

  constructor() {
    this.group.name = 'PatchOfFlames';
    this.group.add(this.batch);
  }

  private createBatch(capacity: number) {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    return mesh;
  }

  private nextTrailId = 0;

  igniteTrail(center: THREE.Vector3, time: number): void {
    const litAt = time / 1000;
    this.patches.set(`trail:${this.nextTrailId++}`, { center, litAt, outAt: litAt + .65, seen: false });
  }

  /** Brief dying flames and rising smoke at a character's removal position. */
  extinguish(id: string, center: THREE.Vector3, time: number): void {
    const now = time / 1000;
    this.patches.set(`character:${id}`, { center: center.clone(), litAt: now - 1, outAt: now, seen: false });
  }

  update(state: GameState, time: number, position: (cell: Cell) => THREE.Vector3, visible = true, hidden?: ReadonlySet<string>): void {
    if (!visible || this.matchStartedAt !== state.matchStartedAt) this.clear();
    this.matchStartedAt = state.matchStartedAt;
    if (!visible) return;
    const now = time / 1000;
    this.material.uniforms.time.value = now;
    let count = 0;
    let dirty = false;
    for (const label in state.squareModifications) {
      const cell = { x: label.charCodeAt(0) - 64, y: Number(label.slice(1)) - 1 };
      if (hidden?.has(label) || !isBurningSquare(state, cell)) continue;
      const center = position(cell);
      const patch = this.patches.get(label);
      if (patch) {
        patch.center.copy(center);
        patch.seen = true;
        if (patch.outAt >= 0) { patch.litAt = now; patch.outAt = -1; }
      } else {
        this.patches.set(label, { center: center.clone(), litAt: now, outAt: -1, seen: true });
      }
    }
    for (const [label, patch] of this.patches) {
      if (!patch.seen && patch.outAt < 0) patch.outAt = now;
      if (hidden?.has(label) || (patch.outAt >= 0 && now - patch.outAt >= SMOKE_SECONDS)) {
        this.patches.delete(label);
        continue;
      }
      patch.seen = false;
      if (count === this.batch.instanceMatrix.count) {
        const previous = this.batch;
        this.batch = this.createBatch(count * 2);
        this.batch.instanceMatrix.array.set(previous.instanceMatrix.array);
        previous.removeFromParent();
        previous.dispose();
        this.group.add(this.batch);
        dirty = true;
      }
      const { center, litAt, outAt } = patch;
      const offsets = this.batch.instanceMatrix.array;
      const base = count * 16;
      if (count >= this.batch.count || offsets[base + 1] !== Math.fround(litAt)
          || offsets[base + 2] !== Math.fround(outAt) || offsets[base + 12] !== Math.fround(center.x)
          || offsets[base + 13] !== Math.fround(center.y) || offsets[base + 14] !== Math.fround(center.z)) {
        this.translation.makeTranslation(center.x, center.y, center.z);
        // Only translation is needed for placement, leaving two entries for transition times.
        this.translation.elements[1] = litAt;
        this.translation.elements[2] = outAt;
        for (let i = 0; i < QUADS_PER_PATCH; i++) this.batch.setMatrixAt(count + i, this.translation);
        dirty = true;
      }
      count += QUADS_PER_PATCH;
    }
    this.batch.count = count;
    this.batch.visible = count > 0;
    if (dirty) this.batch.instanceMatrix.needsUpdate = true;
  }

  clear(): void { this.patches.clear(); this.batch.count = 0; this.batch.visible = false; }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
    this.group.clear();
    this.batch.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
