import * as THREE from 'three';

type Reveal = { guardianReveal: { value: number }; guardianBase: { value: number } };
type GuardianState = { age: number; materials: Map<THREE.Material, number>; reveal: Reveal };

const { smoothstep } = THREE.MathUtils;
const overshoot = (value: number) => { const t = value - 1; return 1 + 2.4 * t ** 3 + 1.4 * t ** 2; };
const noRaycast = () => {};

/** Golden rim light plus a burning edge that climbs through the figure while it materialises. */
export function spiritSurface(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  // Board highlighting overwrites emissive values and restores these afterwards.
  material.userData.restEmissive = { color: material.emissive.getHex(), intensity: material.emissiveIntensity };
  const reveal: Reveal = { guardianReveal: { value: 9 }, guardianBase: { value: 0 } };
  material.userData.guardianReveal = reveal;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, reveal);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGuardianWorld;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGuardianWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGuardianWorld;\nuniform float guardianReveal, guardianBase;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float guardianEdge = guardianReveal - (vGuardianWorld.y - guardianBase)
          + sin(vGuardianWorld.x * 17.0 + vGuardianWorld.y * 9.0) * sin(vGuardianWorld.z * 15.0 - vGuardianWorld.y * 13.0) * 0.09;
        if (guardianEdge < 0.0) discard;
        totalEmissiveRadiance += vec3(2.6, 1.5, 0.45) * exp(-guardianEdge * 13.0);
        totalEmissiveRadiance += vec3(1.0, 0.62, 0.2) * pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 3.0) * 0.55;`);
  };
  material.customProgramCacheKey = () => 'spirit-guardian';
  return material;
}

function sealGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => { for (const p of [a, b, c, b, d, c]) positions.push(p[0], p[1], 0); };
  const line = (x1: number, y1: number, x2: number, y2: number, width: number) => {
    const length = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / length * width, ny = (x2 - x1) / length * width;
    quad([x1 - nx, y1 - ny], [x2 - nx, y2 - ny], [x1 + nx, y1 + ny], [x2 + nx, y2 + ny]);
  };
  const circle = (radius: number, width: number) => {
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2, b = (i + 1) / 72 * Math.PI * 2, r = radius + width;
      quad([Math.cos(a) * radius, Math.sin(a) * radius], [Math.cos(a) * r, Math.sin(a) * r], [Math.cos(b) * radius, Math.sin(b) * radius], [Math.cos(b) * r, Math.sin(b) * r]);
    }
  };
  circle(0.7, 0.022); circle(0.57, 0.01); circle(0.3, 0.012);
  // Two interlocked squares form an eight-pointed star between the rings.
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, b = a + Math.PI / 2;
    line(Math.cos(a) * 0.57, Math.sin(a) * 0.57, Math.cos(b) * 0.57, Math.sin(b) * 0.57, 0.006);
  }
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, inner = i % 3 ? 0.625 : 0.592;
    line(Math.cos(a) * inner, Math.sin(a) * inner, Math.cos(a) * 0.685, Math.sin(a) * 0.685, i % 3 ? 0.006 : 0.014);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function fallingFeather(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.1); shape.quadraticCurveTo(0.045, -0.02, 0.03, 0.06); shape.quadraticCurveTo(0.015, 0.1, 0, 0.115);
  shape.quadraticCurveTo(-0.025, 0.07, -0.03, 0.02); shape.quadraticCurveTo(-0.03, -0.05, 0, -0.1);
  return new THREE.ShapeGeometry(shape, 5);
}

/** Adds the descent from a shaft of light and a quiet, persistent aura to the guardian model. */
export function addSpiritGuardianVisuals(root: THREE.Group): void {
  const body = new THREE.Group(); body.name = 'GuardianBody';
  for (const child of [...root.children]) body.add(child);
  root.add(body);
  const materials = new Map<THREE.Material, number>();
  const reveal: Reveal = { guardianReveal: { value: 0 }, guardianBase: { value: 0 } };
  body.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.raycast = noRaycast;
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
      if (material.userData.guardianReveal) Object.assign(material.userData.guardianReveal, reveal);
      else materials.set(material, material.opacity);
    }
  });
  root.userData.guardianVisual = { age: 0, materials, reveal } satisfies GuardianState;

  const aura = new THREE.Group(); aura.name = 'GuardianAura'; root.add(aura);
  const glow = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const seal = new THREE.Mesh(sealGeometry(), glow(0xffc765));
  seal.name = 'GuardianSeal'; seal.rotation.x = -Math.PI / 2; seal.position.y = 0.07; aura.add(seal);
  for (let index = 0; index < 2; index++) {
    const arrival = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.74, 64), glow(index ? 0xfff0c0 : 0xffb84a));
    arrival.name = 'GuardianArrival'; arrival.userData.index = index;
    arrival.rotation.x = -Math.PI / 2; arrival.position.y = 0.09; aura.add(arrival);
  }
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.72, 2.5, 40, 8, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, strength: { value: 0 } },
    vertexShader: `
      varying vec2 veilUv;
      uniform float time;
      void main() {
        veilUv = uv;
        vec3 p = position;
        p.xz *= 1.0 + sin(uv.y * 9.0 - time * 1.5 + uv.x * 18.84956) * 0.06;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
      }`,
    fragmentShader: `
      varying vec2 veilUv;
      uniform float time, strength;
      void main() {
        float strands = pow(0.5 + 0.5 * sin(veilUv.x * 50.26548 + sin(veilUv.y * 9.0 - time * 1.8)), 6.0);
        float ends = smoothstep(0.0,0.14,veilUv.y) * (1.0 - smoothstep(0.35,1.0,veilUv.y));
        float drift = 0.7 + 0.3 * sin(veilUv.y * 12.0 - time * 2.2);
        gl_FragColor = vec4(mix(vec3(0.7,0.38,0.12),vec3(1.0,0.88,0.57),strands), ends * strands * drift * strength * 0.13);
      }`,
  }));
  mantle.name = 'GuardianMantle'; mantle.position.y = 1.1; aura.add(mantle);
  // Unit height, standing on the seal, so the shaft can drop from the sky by scaling.
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 1, 40, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, strength: { value: 0 } },
    vertexShader: `
      varying vec2 beamUv; varying vec3 beamNormal, beamView;
      void main() {
        beamUv = uv; beamNormal = normalMatrix * normal;
        vec4 p = modelViewMatrix * vec4(position,1.0); beamView = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 beamUv; varying vec3 beamNormal, beamView;
      uniform float time, strength;
      void main() {
        float core = pow(abs(dot(normalize(beamNormal), normalize(beamView))), 1.6);
        float rays = 0.62 + 0.38 * sin(beamUv.x * 75.39822 + time * 1.3) * sin(beamUv.x * 31.41593 - time * 2.1);
        float fade = 1.0 - smoothstep(0.35, 1.0, beamUv.y);
        gl_FragColor = vec4(mix(vec3(1.0,0.6,0.2),vec3(1.0,0.93,0.72),core), core * rays * fade * strength);
      }`,
  }));
  beam.name = 'GuardianBeam'; beam.position.y = 0.05; beam.renderOrder = 6; aura.add(beam);
  const moteGeometry = new THREE.OctahedronGeometry(0.034);
  for (let index = 0; index < 18; index++) {
    const mote = new THREE.Mesh(moteGeometry, glow(index % 3 ? 0xffd181 : 0xfff5d8));
    mote.name = 'GuardianMote'; mote.userData.index = index; aura.add(mote);
  }
  const featherGeometry = fallingFeather();
  for (let index = 0; index < 9; index++) {
    const plume = new THREE.Mesh(featherGeometry, glow(0xffe2a4));
    plume.name = 'GuardianFeather'; plume.userData.index = index; aura.add(plume);
  }
  aura.traverse((child) => { child.raycast = noRaycast; });
  updateSpiritGuardianVisuals(root, 0);
}

const worldPosition = new THREE.Vector3();

/**
 * Summon beats: the seal is drawn and a shaft of light falls (0–0.45 s), the figure descends
 * while burning into view from the ground up (0.3–1.2 s), the wings snap open with a
 * shockwave (1.0–1.6 s), then loose feathers drift down as the light fades.
 */
export function updateSpiritGuardianVisuals(root: THREE.Group, delta: number): void {
  const state = root.userData.guardianVisual as GuardianState | undefined;
  if (!state) return;
  const time = state.age += delta;
  const descend = smoothstep(time, 0.3, 1.25), unfold = overshoot(THREE.MathUtils.clamp((time - 1) / 0.6, 0, 1));
  const ignite = smoothstep(time, 0.95, 1.3), flash = Math.exp(-((time - 1.15) ** 2) * 22);
  const body = root.getObjectByName('GuardianBody')!;
  body.position.y = (1 - descend) * 0.75 + Math.sin(time * 1.8) * 0.035 * descend;
  root.getWorldPosition(worldPosition);
  state.reveal.guardianBase.value = worldPosition.y;
  // Past the summon the edge sits far above the tallest feather and costs nothing visible.
  state.reveal.guardianReveal.value = time < 0.3 ? -1 : time < 1.6 ? (0.3 + smoothstep(time, 0.3, 1.6) * 4.2) * root.scale.y : 99;
  state.materials.forEach((opacity, material) => { material.opacity = opacity * ignite; });
  body.children.forEach((child) => {
    if (child.name.startsWith('GuardianWing')) {
      const side = Number(child.userData.side), lower = Boolean(child.userData.lower);
      const beat = Math.sin(time * 1.7 - (lower ? 0.7 : 0));
      // Folded wings hang behind the back, then sweep out past their resting pose.
      child.rotation.y = side * (1.4 - unfold * 0.88 + beat * 0.07);
      child.rotation.z = side * ((1 - unfold) * -0.75 + (lower ? -0.62 : 0) + beat * 0.035);
      child.scale.setScalar(0.72 + unfold * 0.28);
    } else if (child.name === 'GuardianHalo') {
      child.rotation.z = time * 0.16 + (1 - smoothstep(time, 0.95, 2)) * 4;
      child.scale.setScalar(Math.max(0.001, ignite * (1 + flash * 0.45)));
    }
    if (child instanceof THREE.PointLight) child.intensity = smoothstep(time, 0.05, 0.6) * (2.6 + Math.sin(time * 2.1) * 0.3) + flash * 5;
  });
  root.getObjectByName('GuardianAura')!.children.forEach((child) => {
    const mesh = child as THREE.Mesh, index = Number(child.userData.index);
    if (mesh.material instanceof THREE.ShaderMaterial) {
      mesh.material.uniforms.time.value = time;
      if (child.name === 'GuardianBeam') {
        const width = 0.25 + smoothstep(time, 0.05, 0.5) * 0.85 - smoothstep(time, 1.2, 1.9) * 0.6;
        child.visible = time < 1.9;
        child.scale.set(width, 7, width);
        child.position.y = 0.05 + (1 - smoothstep(time, 0, 0.32)) * 6;
        mesh.material.uniforms.strength.value = smoothstep(time, 0, 0.25) * (1 - smoothstep(time, 1.1, 1.9)) * 0.42;
      } else mesh.material.uniforms.strength.value = smoothstep(time, 0.9, 1.8);
      return;
    }
    const material = mesh.material as THREE.MeshBasicMaterial;
    if (child.name === 'GuardianSeal') {
      const drawn = smoothstep(time, 0, 0.55);
      child.scale.setScalar(0.2 + drawn * 0.8);
      child.rotation.z = time * 0.1 + (1 - drawn) * 2.6;
      material.opacity = drawn * (0.34 + Math.sin(time * 2) * 0.05) + smoothstep(time, 0.1, 0.5) * (1 - smoothstep(time, 1.2, 2.2)) * 0.5;
    } else if (child.name === 'GuardianArrival') {
      const pulse = THREE.MathUtils.clamp((time - 1.05 - index * 0.16) / 0.75, 0, 1);
      child.visible = pulse > 0 && pulse < 1;
      child.scale.setScalar(0.35 + (1 - (1 - pulse) ** 3) * (1.5 - index * 0.35));
      material.opacity = (1 - pulse) ** 1.5 * 0.8;
    } else if (child.name === 'GuardianMote') {
      const orbit = time * (index % 2 ? 0.22 : -0.28) + index * 2.39996, cycle = (time * 0.2 + index * 0.618) % 1;
      // Sparks spiral inwards along the shaft before settling into a slow rise.
      const gather = 1 - smoothstep(time, 0.2, 1.1), radius = 0.5 + cycle * 0.25 + gather * 0.75;
      child.position.set(Math.cos(orbit + gather * 3) * radius, 0.15 + cycle * 2.1, Math.sin(orbit + gather * 3) * radius);
      child.scale.setScalar((index % 3 ? 0.5 : 0.85) * (1 + flash * 0.8));
      child.rotation.y = orbit * 3;
      material.opacity = smoothstep(time, 0.1, 0.5) * Math.sin(cycle * Math.PI) * 0.75;
    } else if (child.name === 'GuardianFeather') {
      const fall = THREE.MathUtils.clamp((time - 1.1 - index * 0.05) / (1.5 + index % 3 * 0.35), 0, 1), angle = index * 2.39996;
      child.visible = fall > 0 && fall < 1;
      const spread = 0.35 + (1 - (1 - fall) ** 3) * 0.55, sway = Math.sin(fall * 9 + index);
      child.position.set(Math.cos(angle) * spread + sway * 0.07, 2.15 - fall * 1.95 + index % 4 * 0.08, Math.sin(angle) * spread);
      child.rotation.set(0.9 + sway * 0.5, angle + fall * 2.5, sway * 0.7);
      material.opacity = Math.sin(Math.min(1, fall * 1.15) * Math.PI) * 0.85;
    }
  });
}

export function disposeSpiritGuardianVisuals(root: THREE.Group): void {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    geometries.add(child.geometry);
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) materials.add(material);
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}
