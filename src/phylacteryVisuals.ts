import * as THREE from 'three';

export type PhylacteryKind = 'might' | 'wisdom' | 'ritual';
/** The same colours as the regalia each Phylactery grants. */
export const PHYLACTERY_COLORS: Record<PhylacteryKind, number> = { might: 0xff3a2c, wisdom: 0x3fa9ff, ritual: 0xffb53c };
const KINDS: PhylacteryKind[] = ['might', 'wisdom', 'ritual'];
const KINDLE_MS = 900;

const shared = `uniform float time, kindle; uniform vec3 tint;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  // One angular grave-rune per numbered cell; q spans -0.5..0.5.
  float rune(vec2 q, float id) {
    float h1 = hash(vec2(id, 2.0)), h2 = hash(vec2(id, 5.0)), h3 = hash(vec2(id, 9.0));
    float stem = abs(q.x - (h1 < 0.4 ? -0.16 : h1 < 0.7 ? 0.0 : 0.16));
    float arm = abs(q.y - 0.22 + 0.16 * h2 - (h3 - 0.5) * 2.6 * q.x);
    float foot = h2 < 0.35 ? 1.0 : abs(q.y + 0.10 + 0.16 * h1 + (h2 - 0.6) * 2.8 * abs(q.x));
    float twin = h3 < 0.62 ? 1.0 : abs(q.x + (h1 < 0.4 ? -0.16 : 0.16));
    return (1.0 - smoothstep(0.035, 0.085, min(min(stem, arm), min(foot, twin)))) * step(abs(q.x), 0.24) * step(abs(q.y), 0.40);
  }`;
const flat = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

function material(uniforms: Record<string, THREE.IUniform>, vertexShader: string, body: string, extra: THREE.ShaderMaterialParameters = {}) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: `${shared}\n${body}`, transparent: true, depthWrite: false,
    toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...extra });
}

type Visual = { bornAt?: number; time: THREE.IUniform<number>; kindle: THREE.IUniform<number>; bands: THREE.Mesh[]; crest: THREE.Mesh; crestY: number };
const visuals = new WeakMap<THREE.Object3D, Visual>();

/** A soul bound into an Object: a seal beneath it, two rune shackles, rising soulfire
 * and the emblem of the regalia it feeds. `height` is the top of the Object. */
export function createPhylacteryVisual(kind: PhylacteryKind, height: number, radius = .86) {
  const root = new THREE.Group();
  root.name = 'PhylacteryAura';
  root.userData.phylacteryType = kind;
  root.userData.characterEffect = true;
  const time = { value: 0 }, kindle = { value: 0 }, tint = { value: new THREE.Color(PHYLACTERY_COLORS[kind]) };
  const add = (geometry: THREE.BufferGeometry, paint: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, paint);
    mesh.raycast = () => {};
    root.add(mesh);
    return mesh;
  };

  // Dark ground under the lines keeps the seal legible on pale arenas.
  const seal = add(new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2), material({ time, kindle, tint }, flat, `varying vec2 vUv;
    float line(float d, float w) { return (1.0 - smoothstep(w, w * 2.0, abs(d))) + 0.28 * (1.0 - smoothstep(w, w * 8.0, abs(d))); }
    void main() { vec2 p = vUv * 2.0 - 1.0; float r = length(p) / (0.25 + 0.75 * kindle), a = atan(p.y, p.x);
      float ink = line(r - 0.93, 0.013) + line(r - 0.71, 0.008);
      float cell = (a / 6.2831853 + time * 0.022) * 16.0;
      ink += 1.15 * rune(vec2(fract(cell) - 0.5, (r - 0.82) * 5.6), mod(floor(cell), 16.0));
      for (int k = 0; k < 2; k++) {
        float s = mod((k == 0 ? a : -a) + time * 0.16 + 0.5235988, 1.0471976) - 0.5235988;
        ink += 0.55 * line(r * cos(s) - 0.60, 0.007) * step(r, 0.71);
      }
      float pulse = 0.5 + 0.5 * sin(time * 2.2 - r * 7.0);
      float haze = (1.0 - smoothstep(0.35, 1.0, r)) * (0.22 + 0.20 * pulse) + 0.25 * exp(-pow((r - 0.82) * 6.0, 2.0));
      float inside = 1.0 - smoothstep(0.95, 1.0, r);
      vec3 c = tint * (ink * 1.25 + haze * 1.1) + vec3(0.30) * ink * ink * pulse;
      gl_FragColor = vec4(c, clamp(ink + haze + 0.26, 0.0, 1.0) * inside * kindle); }`, {
    blending: THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  seal.position.y = .055;

  // Soulfire seeps out around the base and thins as it climbs.
  const veilHeight = Math.max(.9, height * .72);
  const veil = add(new THREE.CylinderGeometry(radius * .92, radius, veilHeight, 40, 1, true), material({ time, kindle, tint }, flat, `varying vec2 vUv;
    void main() { float lick = noise(vec2(vUv.x * 22.0, vUv.y * 2.6 - time * 1.1)) * 0.6 + noise(vec2(vUv.x * 55.0, vUv.y * 6.0 - time * 2.0)) * 0.4;
      float wrap = smoothstep(0.0, 0.03, vUv.x) * (1.0 - smoothstep(0.97, 1.0, vUv.x));
      float body = smoothstep(0.34, 0.82, lick + 0.32 - vUv.y * 0.95) * (1.0 - vUv.y) * (0.35 + 0.65 * wrap);
      gl_FragColor = vec4(tint * (0.7 + lick), body * 0.62 * kindle); }`));
  veil.position.y = .05 + veilHeight / 2;

  const shackle = material({ time, kindle, tint }, flat, `varying vec2 vUv;
    void main() { float cell = vUv.x * 26.0, id = mod(floor(cell), 26.0);
      float letters = rune(vec2(fract(cell) - 0.5, (vUv.y - 0.5) * 1.25), id);
      float rail = 1.0 - smoothstep(0.04, 0.10, min(abs(vUv.y - 0.06), abs(vUv.y - 0.94)));
      float wave = pow(0.5 + 0.5 * sin(vUv.x * 12.566 - time * 1.8), 3.0);
      float forged = smoothstep(vUv.x - 0.05, vUv.x, kindle * 1.05);
      gl_FragColor = vec4(tint * (1.0 + 0.9 * wave) + vec3(0.35) * wave * letters, (letters * 0.95 + rail * 0.75 + 0.10) * forged); }`);
  const bands = [-1, 1].map(side => {
    const band = add(new THREE.CylinderGeometry(radius, radius, .15, 56, 1, true), shackle);
    band.rotation.set(side * .30, 0, side * .20);
    band.position.y = Math.min(height, 2.3) * .5;
    return band;
  });

  // The crest always faces the camera: a sword, a crown or a sun for the regalia it feeds.
  const crest = add(new THREE.PlaneGeometry(.78, .78), material({ time, kindle, tint, emblem: { value: KINDS.indexOf(kind) } }, `varying vec2 vUv; void main() { vUv = uv;
      vec4 centre = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float size = length(modelMatrix[0].xyz);
      gl_Position = projectionMatrix * (centre + vec4(position.xy * size, 0.0, 0.0)); }`, `uniform float emblem; varying vec2 vUv;
    float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
    float sword(vec2 p) { float blade = max(abs(p.x) - 0.075, max(-p.y - 0.10, p.y + abs(p.x) * 1.5 - 0.56));
      return min(min(blade, box(p - vec2(0.0, -0.15), vec2(0.21, 0.045))), min(box(p - vec2(0.0, -0.31), vec2(0.04, 0.13)), length(p - vec2(0.0, -0.47)) - 0.07)); }
    float crown(vec2 p) { float x = abs(p.x); float band = box(p - vec2(0.0, -0.27), vec2(0.36, 0.055));
      float middle = max(x * 2.6 + p.y - 0.46, -p.y - 0.20), side = max(abs(x - 0.27) * 2.6 + p.y - 0.24, -p.y - 0.20);
      return min(band, min(middle * 0.38, max(side * 0.38, x - 0.37))); }
    float sun(vec2 p) { float r = length(p), a = atan(p.y, p.x), s = abs(mod(a + 0.3926991, 0.7853982) - 0.3926991);
      return min(abs(r - 0.21) - 0.045, min(r - 0.09, max(abs(r - 0.40) - 0.105, r * s - 0.055 * (0.52 - r) * 5.0))); }
    void main() { vec2 p = (vUv * 2.0 - 1.0) * 1.0; float r = length(p);
      vec2 q = p * 1.12;
      float d = emblem < 0.5 ? sword(q) : emblem < 1.5 ? crown(q) : sun(q);
      float ink = 1.0 - smoothstep(-0.012, 0.018, d), glow = exp(-max(d, 0.0) * 9.0);
      float ring = 1.0 - smoothstep(0.022, 0.05, abs(max(abs(p.x) + abs(p.y) * 0.72, abs(p.y) + abs(p.x) * 0.72) - 0.80));
      float flame = noise(vec2(p.x * 3.4, p.y * 2.4 - time * 1.7)) * (1.0 - smoothstep(0.30, 0.92, r));
      float beat = 0.86 + 0.14 * sin(time * 2.6);
      vec3 c = tint * (0.18 + flame * 0.45 + glow * 0.75 * beat + ring * 1.1) + (tint * 0.45 + 0.62) * ink;
      float cover = max(max(ink, ring), max(glow * 0.62, (1.0 - smoothstep(0.55, 0.84, r)) * 0.55));
      gl_FragColor = vec4(c, cover * kindle); }`, { blending: THREE.NormalBlending }));
  crest.frustumCulled = false;
  crest.renderOrder = 6;
  const crestY = height + .52;
  crest.position.y = crestY;
  visuals.set(root, { time, kindle, bands, crest, crestY });
  return root;
}

/** `lift` raises the crest above anything else that floats over the Object. */
export function updatePhylacteryVisual(root: THREE.Object3D, now: number, lift = 0) {
  const visual = visuals.get(root);
  if (!visual) return;
  visual.bornAt ??= now;
  const t = THREE.MathUtils.clamp((now - visual.bornAt) / KINDLE_MS, 0, 1), eased = 1 - (1 - t) ** 3;
  visual.time.value = now / 1000 % 1000;
  visual.kindle.value = eased;
  visual.bands.forEach((band, i) => {
    band.rotation.y = now * (i ? -.00055 : .00055);
    band.scale.setScalar(1 + (1 - eased) * .7);
  });
  visual.crest.position.y = visual.crestY + lift + Math.sin(now * .0021) * .055 - (1 - eased) * .5;
  // A brief flare as the soul settles in.
  visual.crest.scale.setScalar(Math.max(.001, eased * (1 + .45 * Math.sin(Math.PI * t))));
}

export function phylacteryWarmupRoots(): THREE.Object3D[] { return [createPhylacteryVisual('might', 1.4)]; }
