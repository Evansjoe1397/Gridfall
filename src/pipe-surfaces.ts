import * as THREE from 'three';
import { THE_PIPE_ARENA } from '../shared/arenas.ts';
import type { GameState } from '../shared/game.ts';
import { loadGameTexture } from './game-assets.ts';
import { createPipeValve } from './pipe-hardware.ts';
import { createPipeJet } from './pipe-jet.ts';
import { createPipeSandEffects } from './pipe-sand-effects.ts';
import { createPipeRelics } from './pipe-relics.ts';
import { applyBirdShadow, birdShader, birdUniforms, updateBirdShadow } from './pipe-bird-shadow.ts';

const textures = new Map<string, Promise<THREE.Texture>>();
export const PIPE_BASIN_DEPTH = .39;
export const PIPE_IRON = 0x262725;
const fullWaterHeight = .012;
const waveHeight = new THREE.Vector2(.011, .007);
const highWaterHeight = fullWaterHeight + waveHeight.x + waveHeight.y;
const pitch = 1.92;
const wetBanks = { value: new THREE.Vector2() };

// Each rectangular reservoir and its sand banks use the same arena bounds.
const reservoirs = ([1, 2] as const).map(zone => {
  const labels = THE_PIPE_ARENA.waterZones![zone];
  const bounds = (cells: number[], count: number) => ({
    center: (Math.min(...cells) + Math.max(...cells) + 1 - count) * pitch / 2,
    half: (Math.max(...cells) - Math.min(...cells) + 1) * pitch / 2,
  });
  const x = bounds(labels.map(label => label.charCodeAt(0) - 65), THE_PIPE_ARENA.width);
  const z = bounds(labels.map(label => Number(label.slice(1)) - 1), THE_PIPE_ARENA.height);
  return { zone, x, z };
});

const reflectionLevels = { value: new THREE.Vector2() };
const reflectionTime = { value: 0 };
const basinCenters = { value: reservoirs.map(b => new THREE.Vector2(b.x.center, b.z.center)) };
const basinHalf = { value: new THREE.Vector2(reservoirs[0].x.half, reservoirs[0].z.half) };

// Only the walls and column receive bounced light. Damp sand stays matte.
export const applyPipeReflections: THREE.MeshStandardMaterial['onBeforeCompile'] = shader => {
  Object.assign(shader.uniforms, { reflectionLevels, reflectionTime, basinCenters, basinHalf });
  shader.vertexShader = 'varying vec3 reflectionPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n reflectionPoint = (modelMatrix * vec4(transformed, 1.)).xyz;');
  shader.fragmentShader = `
    varying vec3 reflectionPoint;
    uniform vec2 reflectionLevels, basinCenters[2], basinHalf;
    uniform float reflectionTime;
  ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
    for (int pool = 0; pool < 2; pool++) {
      float level = reflectionLevels[pool];
      if (level <= 0.) continue;
      vec2 gap = max(abs(reflectionPoint.xz - basinCenters[pool]) - basinHalf, vec2(0.));
      float reach = 1. - smoothstep(.08, 1.42, length(gap));
      if (reach <= 0.) continue;
      float h = reflectionPoint.y - mix(-${PIPE_BASIN_DEPTH}, ${fullWaterHeight}, level);
      float power = reach * smoothstep(.08, .85, level) * (1. - smoothstep(.08, 1.32, h));
      vec2 q = reflectionPoint.xz * 4.8 + h * vec2(4.3, -5.8);
      float t = reflectionTime;
      q += .54 * sin(q.yx * 1.4 + vec2(t * .93, -t * 1.17));
      float bands = sin(q.x + t) + cos(q.y - 1.3*t) + .64 * sin(q.x + q.y + .7*t);
      float glimmer = smoothstep(-1.4, 2.4, bands);
      outgoingLight += vec3(.021, .055, .048) * power * (.13 + .87 * glimmer);
    }
    #include <opaque_fragment>`);
};

const raisedRunStart = 2.32;
const segmentPitch = 2.42;
const collarOffset = 1.17;
const filledLight = new THREE.Color(0x68fff4);

function pipeRun(grounded: boolean, mouth: number, wall: number) {
  const start = grounded ? mouth + .72 : wall + raisedRunStart;
  return { start, axisY: grounded ? .32 : 1.23 };
}

// Two staggered jets from the upper edges of a single flange.
function createSteamBurst() {
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.attributes.position);
  const seeds = [];
  for (let i = 0; i < 32; i++) {
    seeds.push(i % 2 ? 1 : -1, Math.floor(i / 2) / 16, (i * .618034) % 1);
  }
  geometry.instanceCount = seeds.length / 3;
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.6);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { age: { value: 0 } },
    vertexShader: `
      uniform float age;
      attribute vec3 seed;
      varying vec2 offset;
      varying float opacity;
      void main() {
        float delay = .06 + .38 * seed.y + .07 * seed.x;
        float t = clamp((age - delay) / .86, 0., 1.);
        float spread = t * (.45 + seed.z * .48);
        vec3 p = vec3(seed.x * (.32 + spread * (2. - t)),
                      .43 + t * (.65 + seed.z * .32) + .58 * t * t,
                      sin(seed.z * 31.) * t * .32);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        mv.xy += position.xy * (.18 + t * (.85 + .48 * seed.z));
        gl_Position = projectionMatrix * mv;
        offset = position.xy;
        opacity = .34 * smoothstep(0., .08, t) * (1. - smoothstep(.18, 1., t));
      }`,
    fragmentShader: `
      varying vec2 offset;
      varying float opacity;
      void main() {
        float mist = 1. - smoothstep(.0, .5, length(offset));
        gl_FragColor = vec4(.82, .88, .85, opacity * mist);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const steam = new THREE.Mesh(geometry, material);
  steam.visible = false;
  return steam;
}

export function createPipeWater(wallSpan: number) {
  const group = new THREE.Group();
  group.name = 'PipeReservoirs';
  const pools = reservoirs.map(({ zone, x, z }) => {
    const geometry = new THREE.PlaneGeometry(x.half * 2, z.half * 2, 32, 32).rotateX(-Math.PI / 2);
    const side = Math.sign(z.center);
    const mouthZ = z.center + side * z.half;
    const { base, wheel } = createPipeValve();
    const { start, axisY } = pipeRun(zone === 1, Math.abs(mouthZ), wallSpan / 2);
    const valveZ = start + (zone === 1 ? 1.5 : .5) * segmentPitch;
    base.position.set(x.center, axisY, side * valveZ);
    const steam = createSteamBurst();
    steam.name = 'PipeSteam' + zone;
    steam.position.set(x.center, axisY, side * (valveZ + collarOffset));
    const contacts = Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -100, 0));
    const directions = Array.from({ length: 12 }, () => new THREE.Vector2());
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...birdUniforms, seconds: { value: 0 }, fill: { value: 0 },
        inlet: { value: new THREE.Vector2(x.center, mouthZ) }, surgeAge: { value: 10 },
        drain: { value: 0 }, drainCenter: { value: new THREE.Vector2(x.center, z.center) },
        hydrantImpact: { value: new THREE.Vector2(1000, 1000) }, hitAge: { value: -1 },
        contacts: { value: contacts }, directions: { value: directions } },
      vertexShader: `
        uniform float seconds;
        varying vec3 surface;
        void main() {
          vec4 p = modelMatrix * vec4(position, 1.);
          p.y += ${waveHeight.x} * sin(dot(p.xz, vec2(3.1, 1.7)) - seconds * 1.5)
               + ${waveHeight.y} * sin(dot(p.xz, vec2(-2.2, 4.3)) + seconds);
          surface = p.xyz;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `
        uniform float seconds;
        uniform float fill;
        uniform float surgeAge;
        uniform float hitAge;
        uniform float drain;
        uniform vec2 drainCenter;
        uniform vec2 inlet, hydrantImpact, directions[12];
        uniform vec4 contacts[12];
        varying vec3 surface;
        ${birdShader}
        void main() {
          vec2 p = surface.xz;
          vec2 bend = sin(p.yx * 1.7 + vec2(.57, -.74) * seconds);
          vec2 q = p + .22 * bend;
          float swell = sin(dot(q, vec2(3.1, 1.7)) - seconds * 1.5);
          float ripple = sin(dot(q, vec2(-2.2, 4.3)) + seconds);
          float crossWave = cos(dot(q, vec2(5.3, -3.1)) + swell - seconds * 1.4);
          vec3 n = normalize(vec3(.045 * crossWave + .03 * swell, 1., .052 * ripple - .02 * swell));
          vec3 viewDir = normalize(cameraPosition - surface);
          float fresnel = pow(1. - clamp(dot(viewDir, n), 0., 1.), 2.);
          float glint = pow(max(dot(n, normalize(viewDir + normalize(vec3(-.5, 1., -.45)))), 0.), 90.);
          vec3 water = mix(vec3(.018,.16,.17), vec3(.29,.49,.5), fresnel);
          water += glint * vec3(.44,.38,.28);
          vec2 offsetInlet = p - inlet;
          float dist = length(offsetInlet * vec2(.68, 1.)) + .045 * (ripple + swell);
          float surge = smoothstep(0., .09, surgeAge) * exp(-6. * abs(dist - surgeAge * 3.8))
            * exp(-surgeAge * 1.8);
          float foam = (1. - smoothstep(.05, .58, dist)) * (.73 + .18 * ripple + .09 * crossWave)
            * smoothstep(0., .09, surgeAge) * (1. - smoothstep(.96, 1.48, surgeAge));
          float splash = distance(p, hydrantImpact);
          float churn = smoothstep(0., .09, hitAge) * (1. - smoothstep(1.03, 1.65, hitAge));
          float brokenRing = splash + .045 * (ripple + crossWave);
          foam += churn * (1. - smoothstep(.08, .68, brokenRing)) * (.96 + .24 * ripple);
          foam += churn * exp(-2. * splash) * (.34 + .33 * sin(24. * brokenRing - seconds * 17.));
          if (drain > 0.) {
            vec2 delta = p - drainCenter;
            float radius = length(delta);
            if (radius < .94) {
              float angle = atan(delta.y, delta.x + .00001);
              float spiral = sin(2. * angle + radius * 10. - seconds * 7. + .45 * swell);
              float fade = drain * (1. - smoothstep(.16, .91, radius));
              water *= 1. - fade * (.46 * exp(-radius * 6.) + .12 * spiral);
              foam += .27 * fade * smoothstep(.65, 1., spiral) * smoothstep(.05, .28, radius);
              for (int b = 0; b < 10; b++) {
                float phase = float(b) * 2.4;
                float life = fract(seconds * 1.65 + phase * .27);
                float a = phase + 2.7 * life;
                vec2 bubble = vec2(cos(a), sin(a)) * (.56 - .41 * life);
                float rim = abs(distance(delta, bubble) - (.025 + .04 * life));
                foam += .72 * fade * sin(life * 3.14159) * (1. - smoothstep(.004, .022, rim));
              }
            }
          }
          for (int i = 0; i < 12; i++) {
            float age = seconds - contacts[i].z;
            if (age < 0.0 || age > 1.15) continue;
            vec2 offset = p - contacts[i].xy;
            float ring = abs(length(offset) - (.07 + age * .93));
            vec2 dir = directions[i];
            float behind = -dot(offset, dir);
            float lateral = abs(dot(offset, vec2(-dir.y, dir.x)));
            float wake = abs(lateral - behind * .48 - age * .21);
            float crest = contacts[i].w > .5
              ? exp(-wake * 16.0) * smoothstep(-.08, .08, behind) * (1.0 - smoothstep(.28, 1.15, behind))
              : exp(-ring * 21.0);
            foam += crest * (1.0 - age / 1.15);
          }
          water = mix(water, vec3(.71,.86,.78), clamp(foam * .78 + surge * .48, 0., .83));
          gl_FragColor = vec4(water * pipeBirdShade(p), smoothstep(0., .3, fill) * (.50 + .31 * fresnel + .12 * glint));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x.center, -PIPE_BASIN_DEPTH, z.center);
    mesh.visible = false;
    group.add(mesh);
    const iron = new THREE.MeshStandardMaterial({ color: PIPE_IRON, side: THREE.DoubleSide, metalness: .48, roughness: .55 });
    const mouth = new THREE.Mesh(new THREE.CylinderGeometry(.42, .48, .82, 16, 1, true), iron);
    mouth.rotation.x = Math.PI / 2;
    mouth.position.set(x.center, .32, mouthZ + side * .34);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(.42, .075, 8, 24), iron);
    lip.position.set(x.center, .32, mouthZ - side * .07);
    const throat = new THREE.Mesh(new THREE.CircleGeometry(.405, 20),
      new THREE.MeshStandardMaterial({ color: 0x0d0e0e, side: THREE.DoubleSide }));
    throat.position.set(x.center, .32, mouthZ + side * .11);
    const stream = createPipeJet('outlet');
    stream.root.position.set(x.center, .27, mouthZ + side * .045);
    stream.root.rotation.y = side > 0 ? Math.PI : 0;
    const jet = createPipeJet('column');
    const fittings = new THREE.Group();
    fittings.add(mouth, lip, throat, stream.root, base, steam);
    group.add(fittings, jet.root);
    return { zone, x, z, side, mesh, stream, jet, fittings, wheel, steam, contacts, directions, cursor: 0, level: 0, target: 0, began: -100, wet: 0 };
  });
  const presses = new Map<string, { count: number; began: number }>();
  function update(state: GameState, seconds: number, dt: number, columns: ReadonlyMap<string, THREE.Group>) {
    updateBirdShadow(seconds);
    reflectionTime.value = seconds;
    for (const object of state.objects) {
      if (object.kind !== 'pipe-button') continue;
      const count = object.pipePressCount ?? 0;
      const press = presses.get(object.id) ?? { count, began: -100 };
      if (count !== press.count) press.began = count > press.count ? seconds : -100;
      press.count = count;
      presses.set(object.id, press);
      const cap = columns.get(object.id)?.getObjectByName('FloodPlunger');
      const t = seconds - press.began;
      if (cap) cap.position.y = -.133 * THREE.MathUtils.smoothstep(t, 0, .105)
        * (1 - THREE.MathUtils.smoothstep(t, 1.35, 1.66));
    }
    for (const pool of pools) {
      const target = Number((state.pipeFloodUntil?.[pool.zone] ?? 0) > (state.pipeTurnIndex ?? 0));
      if (target && !pool.target) pool.began = seconds;
      pool.target = target;
      pool.level += THREE.MathUtils.clamp(target - pool.level, -dt * .85, dt * .85);
      const { mesh, level } = pool;
      reflectionLevels.value.setComponent(pool.zone - 1, level);
      pool.wheel.rotation.y = -Math.PI * 1.5 * THREE.MathUtils.smoothstep(level, 0, 1);
      for (const id of ['pipe-button-1', 'pipe-button-2']) {
        const lamp = columns.get(id)?.getObjectByName('WaterLevel' + pool.zone);
        if (lamp instanceof THREE.Mesh) lamp.material.color.setHex(0x173537).lerp(filledLight, level);
      }
      mesh.visible = level > 0;
      mesh.position.y = THREE.MathUtils.lerp(-PIPE_BASIN_DEPTH, fullWaterHeight, level);
      mesh.material.uniforms.seconds.value = seconds;
      mesh.material.uniforms.fill.value = level;
      mesh.material.uniforms.drain.value = target ? 0 : THREE.MathUtils.smoothstep(level, .12, .42)
        * (1 - THREE.MathUtils.smoothstep(level, .86, 1));
      const age = seconds - pool.began;
      pool.fittings.position.x = target && age < 1.25
        ? .034 * Math.sin(age * 56) * Math.sin(Math.PI * age / 1.25) : 0;
      pool.stream.root.visible = !!target && age >= 0 && age < 1.95;
      mesh.material.uniforms.surgeAge.value = pool.stream.root.visible
        ? pool.stream.update(age, mesh.position.y, mesh.material.uniforms.inlet.value) : -1;
      pool.steam.visible = !!target && age >= 0 && age < 1.35;
      pool.steam.material.uniforms.age.value = age;
      const column = columns.get(`pipe-column-${pool.zone}`);
      const nozzle = pool.jet.root;
      nozzle.visible = !!column && !!target && age >= 0 && age < 2.6;
      mesh.material.uniforms.hitAge.value = -1;
      if (column && nozzle.visible) {
        // The GLB lip is at (−.002, .248, .335) before the model is grounded and scaled.
        const imported = column.getObjectByName('PipeColumnImportedModel');
        if (imported) imported.localToWorld(nozzle.position.set(-.002, .248, .335));
        else column.localToWorld(nozzle.position.set(0, 2.42, 1.42));
        nozzle.rotation.y = pool.side > 0 ? 0 : Math.PI;
        mesh.material.uniforms.hitAge.value = pool.jet.update(age, mesh.position.y, mesh.material.uniforms.hydrantImpact.value);
      }
      pool.wet = Math.max(level, pool.wet - dt * .20);
      wetBanks.value.setComponent(pool.zone - 1, pool.wet);
    }
  }
  function contact(point: THREE.Vector3, direction: THREE.Vector3, seconds: number, sliding: boolean) {
    for (const pool of pools) {
      if (!pool.target || !pool.mesh.visible || point.y > pool.mesh.position.y + .12 ||
          Math.abs(point.x - pool.x.center) > pool.x.half || Math.abs(point.z - pool.z.center) > pool.z.half) continue;
      const i = pool.cursor;
      pool.contacts[i].set(point.x, point.z, seconds, Number(sliding));
      pool.directions[i].set(direction.x, direction.z).normalize();
      pool.cursor = (i + 1) % pool.contacts.length;
      return true;
    }
    return false;
  }
  function reset() {
    presses.clear();
    birdUniforms.birdStrength.value = 0;
    for (const pool of pools) {
      pool.wet = pool.level = pool.target = 0;
      pool.wheel.rotation.y = 0;
      pool.fittings.position.x = 0;
      pool.mesh.material.uniforms.drain.value = 0;
      pool.began = -100;
      pool.mesh.visible = pool.stream.root.visible = pool.jet.root.visible = pool.steam.visible = false;
      pool.mesh.material.uniforms.hydrantImpact.value.set(1000, 1000);
      pool.contacts.forEach(mark => { mark.z = -100; });
    }
    wetBanks.value.set(0, 0);
    reflectionLevels.value.set(0, 0);
  }
  return { group, update, contact, reset, fittings: pools.map(pool => pool.fittings) };
}

function pipeTexture(name: string, anisotropy: number) {
  let promise = textures.get(name);
  if (!promise) {
    promise = loadGameTexture(`${import.meta.env.BASE_URL}textures/pipe/${name}.webp`).then(texture => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, anisotropy);
      if (name === 'sand') texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      return texture;
    }).catch(error => {
      textures.delete(name);
      throw error;
    });
    textures.set(name, promise);
  }
  return promise;
}

// A bank spilling over the west wall, opposite the scoured approach to the waterworks.
function wallDrift(x: number, z: number, wallSpan: number) {
  const across = (x + wallSpan * .49) / 2.15;
  const along = (z - .6 - .32 * across) / 2.8;
  return 2.22 * Math.exp(-across * across - along * along);
}

function duneHeight(x: number, z: number, wallSpan: number) {
  const clearance = Math.max(Math.abs(x), Math.abs(z)) - wallSpan / 2;
  const rise = THREE.MathUtils.smoothstep(clearance, 0, 7);
  const along = x * .84 + z * .54;
  const across = z * .84 - x * .54;
  const bend = 1.4 * Math.sin(along * .085) + .8 * Math.sin(along * .17 + across * .06);
  const phase = across * .29 + bend;
  const ridge = (1 + Math.cos(phase + .55 * Math.cos(phase))) * .5;
  const amplitude = 1.2 + 5 * THREE.MathUtils.smoothstep(Math.hypot(x, z), 12, 85);
  const height = ridge ** 2 * amplitude * (.72 + .28 * Math.sin(along * .11 + across * .07));
  // Only the raised north line crosses a scoured channel.
  const channel = Math.exp(-((x - reservoirs[1].x.center) ** 2) / 2) *
    THREE.MathUtils.smoothstep(-z, 9, 12) * (1 - THREE.MathUtils.smoothstep(-z, 20, 24));
  const scour = .24 * Math.exp(-((x - wallSpan * .5) ** 2) / 2.4 - z * z / 16);
  const natural = -scour - .45 - PIPE_BASIN_DEPTH + (.31 + PIPE_BASIN_DEPTH) * THREE.MathUtils.smoothstep(clearance, -3, 0)
    + rise * height + wallDrift(x, z, wallSpan) - channel * (height + .65);
  const south = reservoirs[0];
  const mouth = south.z.center + south.z.half;
  const end = mouth + .72 + 3 * segmentPitch;
  const bed = Math.exp(-((x - south.x.center) ** 2) / 1.8) *
    THREE.MathUtils.smoothstep(z, mouth, mouth + .7) * (1 - THREE.MathUtils.smoothstep(z, end + .5, end + 3));
  return THREE.MathUtils.lerp(natural, .10 + .86 * THREE.MathUtils.smoothstep(z, end - 2, end - .2), bed);
}

function createCrestGust(span: number, time: { value: number }) {
  const geometry = new THREE.BufferGeometry();
  const seeds = new Float32Array(180 * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = THREE.MathUtils.euclideanModulo(Math.sin(i * 78.233) * 43758.5453, 1);
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time;
      varying float opacity;
      void main() {
        float life = clamp((mod(time, 13.0) - position.x * 2.2) / 2.8, 0.0, 1.0);
        float spread = .25 + life * .75;
        vec3 p = vec3(life * 5.0 - .75,
          2.13 - smoothstep(.18, .92, life) * 1.85 + position.y * spread * .42,
          .6 + life * .55 + (position.z - .5) * .32 +
          sign(position.z - .5) * .92 * exp(-pow((life - .66) / .20, 2.0)));
        opacity = sin(3.14159 * life) * (.27 + .35 * position.z);
        vec4 mv = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(38.0 / max(1.0,-mv.z), 1.0, 3.5);
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        gl_FragColor = vec4(.79,.57,.32, opacity * (1.0 - smoothstep(.1,.5,length(gl_PointCoord-.5))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const plume = new THREE.Points(geometry, material);
  plume.position.x = -span * .49;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(1.4, 1.2, 1), 4);
  return plume;
}

function createPipeLeak(sand: THREE.Mesh, collar: THREE.Mesh, side: number, period: number) {
  const origin = collar.position.clone().add(new THREE.Vector3(side * .51, -.18, 0));
  // Sample the triangulated dune once, before the waterworks are attached.
  const [hit] = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0)).intersectObject(sand, false);
  if (!hit?.face || hit.distance < .15) return;

  const drop = new THREE.Mesh(new THREE.SphereGeometry(.062, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x93d8d6, emissive: 0x285254, roughness: .12 }));
  drop.name = 'PipeDrip';
  drop.position.copy(origin);
  const stain = new THREE.CircleGeometry(1, 16);
  const colors = new THREE.BufferAttribute(new Float32Array(stain.attributes.position.count * 4), 4);
  for (let i = 0; i < colors.count; i++) colors.setXYZW(i, 1, 1, 1, i === 0 ? 1 : 0);
  stain.setAttribute('color', colors);
  const wet = new THREE.Mesh(stain, new THREE.MeshBasicMaterial({
    color: 0x412b1a, vertexColors: true, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  wet.name = 'PipeDripMark';
  wet.position.copy(hit.point).addScaledVector(hit.face.normal, .008);
  wet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), hit.face.normal);
  sand.add(drop, wet);

  const fall = Math.sqrt(2 * hit.distance / 9.81);
  return (seconds: number) => {
    const age = (seconds + (side > 0 ? 2.3 : 0)) % period;
    const t = Math.max(0, age - .48);
    drop.visible = t < fall;
    if (drop.visible) {
      const size = THREE.MathUtils.smoothstep(age, 0, .48);
      drop.scale.set(size, size * (1.25 + .65 * t / fall), size);
      drop.position.y = origin.y - 4.905 * t * t;
    }
    const sinceImpact = t - fall;
    wet.visible = sinceImpact >= 0 && sinceImpact < 2.8;
    if (wet.visible) {
      const radius = .09 + .24 * THREE.MathUtils.smoothstep(sinceImpact, 0, .42);
      wet.scale.set(radius, radius * .78, 1);
      wet.material.opacity = .76 * (1 - THREE.MathUtils.smoothstep(sinceImpact, .4, 2.8));
    }
  };
}

function createWaterworks(span: number, anisotropy: number, sand: THREE.Mesh, fittings: THREE.Group[]) {
  const works = new THREE.Group();
  const leaks: Array<(seconds: number) => void> = [];
  works.name = 'PipeExteriorWaterworks';
  const blocks: THREE.Matrix4[] = [];
  const stamp = new THREE.Object3D();
  function block(x: number, y: number, z: number, width: number, height: number, depth: number, angle = 0) {
    stamp.position.set(x, y, z);
    stamp.rotation.y = angle;
    stamp.scale.set(width, height, depth);
    stamp.updateMatrix();
    blocks.push(stamp.matrix.clone());
  }
  const conduitX = reservoirs[1].x.center;
  const wall = span / 2;
  // Broken two-abreast service road. Set adjacent stones on one grade so dunes can bury them.
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < 2; col++) {
      if ((row * 3 + col) % 7 === 5) continue;
      const z = -wall - .5 - row * 1.42;
      const x = conduitX + 1.58 + col * 1.24 + Math.sin(row * .5) * .24;
      block(x, .05 + row * .026, z, 1.18, .38, 1.36, Math.sin(row * 2 + col) * .075);
    }
  }
  // South and west lanes follow the same street grid as the buildings.
  for (const [cx, cz, angle, count] of [[3, wall + 8, 0, 7], [-wall - 8, 4, Math.PI / 2, 5]]) {
    for (let i = 0; i < count; i++) {
      for (let lane = 0; lane < 2; lane++) {
        if ((i + lane * 3) % 5 === 2) continue;
        const along = (i - count / 2) * 1.18;
        const x = cx + along * Math.cos(angle) - lane * Math.sin(angle);
        const z = cz + along * Math.sin(angle) + lane * Math.cos(angle);
        block(x, duneHeight(x, z, span) - .10 + .07 * Math.cos(i), z, 1.14, .29, .96, -angle + .04 * Math.sin(i));
      }
    }
  }
  // Exposed lower course on the scoured east side.
  for (let i = -3; i <= 3; i++) block(wall - .08, -.16, i * .98, .86, .65, .95);
  // Digits give surviving courses, dots are flagstones, gaps let the dune through.
  function ruin(cx: number, cz: number, angle: number, plan: string[]) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const grade = duneHeight(cx, cz, span) + .16;
    for (const [row, line] of plan.entries()) {
      for (let col = 0; col < line.length; col++) {
        const mark = line[col];
        if (mark === ' ') continue;
        const u = (col - (line.length - 1) / 2) * 1.23;
        const v = (row - (plan.length - 1) / 2) * 1.23;
        const x = cx + u * cos + v * sin, z = cz - u * sin + v * cos;
        const ground = duneHeight(x, z, span);
        const top = Math.max(grade, ground + .11);
        const bottom = Math.min(grade - .38, ground - .38);
        block(x, (top + bottom) / 2, z, 1.20, top - bottom, 1.20, angle);
        for (let course = 0; course < Number(mark); course++) {
          // Bond each course across the joint of the pair beneath it.
          const across = course % 2 === 0;
          for (const offset of [-.30, .30]) {
            const dx = across ? offset * cos : offset * sin;
            const dz = across ? -offset * sin : offset * cos;
            block(x + dx, top + .23 + course * .46, z + dz,
              across ? .58 : 1.18, .45, across ? 1.18 : .58, angle);
          }
        }
      }
    }
  }
  ruin(-wall - 12, -6, 0, [
    '6554321', '5.... .', '4..... ', '3.. .. ', '1. .   ',
  ]);
  ruin(5, wall + 13, Math.PI, [
    '123  43', '2..  .4', '3.....4', '2 ....3', '  ..  1',
  ]);
  ruin(wall + 11, 5, Math.PI / 2, [
    ' ...2', '....3', '.. .3', ' . 12',
  ]);
  // Low loading apron beside the old service road.
  ruin(conduitX + 8, -wall - 11, 0, ['321..', '2....', ' .. .']);
  ruin(-13, -wall - 15, 0, ['4321  123', '3...  ..2', '1 .   ...']);
  ruin(wall + 17, -10, Math.PI / 2, ['52  24', '4.  .3', '3.....', '21  ..']);
  ruin(-wall - 15, 13, Math.PI, ['432..', '3... ', '1 .  ']);
  ruin(-12, wall + 19, 0, ['12345', '....3', ' .. 1']);
  const runs = reservoirs.map(({ x, z, zone }) => ({
    x: x.center, side: Math.sign(z.center), mouth: Math.abs(z.center) + z.half,
    grounded: zone === 1, segments: zone === 1 ? 3 : 7,
  }));
  for (const run of runs) {
    if (run.grounded) continue;
    for (const distance of [3, 8]) {
      const z = run.side * (wall + distance);
      const bottom = Math.min(.38, duneHeight(run.x, z, span) - .35);
      block(run.x, (bottom + .62) / 2, z, 1.26, .62 - bottom, .86);
      block(run.x, .68, z, 1.54, .24, 1.02);
    }
  }
  const masonry = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), blocks.length);
  texturePipeTile(masonry, 1, 2, 0, anisotropy);
  blocks.forEach((matrix, i) => {
    masonry.setMatrixAt(i, matrix);
    masonry.setColorAt(i, new THREE.Color().setRGB(.79 + .1 * Math.sin(i), .72 + .08 * Math.sin(i), .62));
  });
  masonry.castShadow = masonry.receiveShadow = true;
  works.add(masonry);

  const iron = new THREE.MeshStandardMaterial({ color: PIPE_IRON, roughness: .55, metalness: .48 });
  const joint = new THREE.MeshStandardMaterial({ color: PIPE_IRON, roughness: .43, metalness: .48 });
  const segmentGeometry = new THREE.CylinderGeometry(.46, .5, 2.45, 20);
  const jointGeometry = new THREE.CylinderGeometry(.54, .54, .17, 20);
  for (const [index, run] of runs.entries()) {
    const line = fittings[index];
    const point = (distance: number, y: number) => new THREE.Vector3(run.x, y, run.side * distance);
    const bend = (points: THREE.Vector3[]) => {
      const curve = new THREE.CatmullRomCurve3(points);
      const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .46, 20, false), iron);
      pipe.castShadow = true;
      line.add(pipe);
    };
    // Only the straight low section passes through the masonry. Keep the elbow outside.
    if (!run.grounded) bend([point(run.mouth + .72, .32), point(wall + .36, .32),
      point(wall + .68, .32), point(wall + 1.04, .44), point(wall + 1.65, 1.11),
      point(wall + 2, 1.23), point(wall + raisedRunStart, 1.23)]);
    const { start, axisY } = pipeRun(run.grounded, run.mouth, wall);
    for (let i = 0; i < run.segments; i++) {
      const center = start + (i + .5) * segmentPitch;
      const pipe = new THREE.Mesh(segmentGeometry, iron);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.copy(point(center, axisY));
      const collar = new THREE.Mesh(jointGeometry, joint);
      collar.rotation.copy(pipe.rotation);
      collar.position.copy(point(center + collarOffset, axisY));
      pipe.castShadow = collar.castShadow = true;
      line.add(pipe, collar);
      if (!run.grounded && (i === 0 || i === 2)) {
        const leak = createPipeLeak(sand, collar, i === 0 ? -1 : 1, i === 0 ? 5.3 : 7.7);
        if (leak) leaks.push(leak);
      }
    }
    if (run.grounded) continue;
    const end = start + run.segments * segmentPitch;
    const ground = duneHeight(run.x, run.side * (end + 1.12), span);
    bend([point(end, 1.23), point(end + .65, 1.12), point(end + 1, .7),
      point(end + 1.12, Math.min(-1, ground - .55))]);
  }
  return { works, updateLeaks(seconds: number) {
    for (const leak of leaks) leak(seconds);
  } };
}

/** One continuous sand bed. Its ridges rise in the joints and lap over a few paver edges. */
export function createPipeSand(width: number, height: number, wallSpan: number, anisotropy: number, time: { value: number }, fittings: THREE.Group[]) {
  // A single indexed surface shares normals, texture coordinates and shading across the wall.
  const innerSteps = Math.ceil(wallSpan * .5 / .12);
  const outerSteps = 64;
  const halfSteps = innerSteps + outerSteps;
  const geometry = new THREE.PlaneGeometry(2, 2, halfSteps * 2, halfSteps * 2).rotateX(-Math.PI / 2);
  function coordinate(t: number) {
    const step = Math.round(Math.abs(t) * halfSteps);
    const outer = Math.max(0, step - innerSteps) / outerSteps;
    return Math.sign(t) * (step * .12 + 366 * outer ** 3);
  }
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const x = coordinate(position.getX(i));
    const z = coordinate(position.getZ(i));
    const column = x / pitch + width / 2;
    const row = z / pitch + height / 2;
    const jointX = Math.abs(column - Math.round(column)) * pitch;
    const jointZ = Math.abs(row - Math.round(row)) * pitch;
    const drift = (Math.sin(x * 1.7 + z * 0.7) + Math.cos(z * 2.3 - x * 0.58) + 2) * 0.25;
    const edge = Math.max(Math.abs(x) - width * pitch / 2, Math.abs(z) - height * pitch / 2);
    const joint = 1 - THREE.MathUtils.smoothstep(Math.min(jointX, jointZ), 0.035, 0.22 + 0.14 * drift);
    const foot = THREE.MathUtils.smoothstep(edge, -0.3, 0.22);
    const ripple = Math.sin(z * 13 + x * 4 + Math.sin(x * 1.2)) * 0.017;
    const rise = Math.max(joint * (0.04 + 0.25 * drift), foot * (0.15 + 0.20 * drift + ripple));
    const inland = Math.max(...reservoirs.map(basin =>
      Math.min(basin.x.half - Math.abs(x - basin.x.center), basin.z.half - Math.abs(z - basin.z.center))));
    const recess = THREE.MathUtils.smoothstep(inland, .04, .23);
    const bank = 1 - THREE.MathUtils.smoothstep(Math.abs(inland), .06, .20);
    const dryHeight = Math.max(-0.155 + rise, -.155 + bank * (.19 + .025 * drift))
      + wallDrift(x, z, wallSpan) * THREE.MathUtils.smoothstep(edge, -.05, .65);
    const courtyard = THREE.MathUtils.lerp(dryHeight, -PIPE_BASIN_DEPTH + Math.min(rise, .12), recess);
    const transition = THREE.MathUtils.smoothstep(edge, .35, 2.2);
    position.setXYZ(i, x, THREE.MathUtils.lerp(courtyard, duneHeight(x, z, wallSpan), transition), z);
    uv.setXY(i, x / 5.2, z / 5.2);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0xd5ad7f, roughness: 1 });
  const effects = createPipeSandEffects();
  material.onBeforeCompile = (shader, renderer) => {
    applyBirdShadow(shader, renderer);
    shader.uniforms.wetBanks = wetBanks;
    shader.uniforms.basinCenters = basinCenters;
    shader.uniforms.basinHalf = basinHalf;
    shader.uniforms.heatTime = time;
    shader.vertexShader = 'varying vec3 bankPos; uniform float heatTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      bankPos = position;
      // Only the distant sand shimmers. Leave the play area and nearby ruins fixed.
      float heat = smoothstep(32., 67., length(position.xz));
      if (heat > 0.) {
        float haze = sin(position.x * .91 + position.z * .37 + heatTime * 2.8)
                   + .53 * sin(position.z * 1.14 - heatTime * 4.1 + position.x * .44);
        transformed.y += .068 * heat * haze;
        #ifdef USE_MAP
          vMapUv += vec2(.007, .003) * heat * haze;
        #endif
      }`);
    shader.fragmentShader = 'varying vec3 bankPos; uniform vec2 wetBanks, basinCenters[2], basinHalf;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float dampness = 0.0;
        float grain = .5;
        #ifdef USE_MAP
          vec3 sediment = texture2D(map, vMapUv.yx * 2.7).rgb;
          float patches = texture2D(map, vMapUv * .43).r;
          grain = smoothstep(.40, .56, mix(patches, sediment.r, .3));
        #endif
        for (int i = 0; i < 2; i++) {
          vec2 offset = abs(bankPos.xz - basinCenters[i]) - basinHalf;
          float edge = max(offset.x, offset.y);
          if (edge > 3.0) continue;
          // Moisture wicks above the highest crest and fades across the bank.
          float reach = 1.0 - smoothstep(.0, .18 + .22 * grain, edge);
          float stain = reach * (1.0 - smoothstep(${highWaterHeight}, .075 + .09 * grain, bankPos.y));
          float waterY = mix(-${PIPE_BASIN_DEPTH}, ${highWaterHeight}, wetBanks[i]);
          float wet = stain * (1.0 - smoothstep(waterY, waterY + .12, bankPos.y)) * smoothstep(.0, .25, wetBanks[i]);
          float moisture = .36 * stain + .64 * wet;
          dampness = max(dampness, moisture);
          #ifdef USE_MAP
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * sediment, .42 * stain);
          #endif
          diffuseColor.rgb *= mix(vec3(1.), vec3(.38,.47,.54), moisture);
          float scoured = exp(-length(bankPos.xz - vec2(basinCenters[i].x, basinCenters[i].y + sign(basinCenters[i].y) * basinHalf.y)) * 1.8);
          diffuseColor.rgb *= 1.0 - scoured * .18;
        }`).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor *= 1.0 - .58 * dampness;`);
    effects.shade(shader, renderer);
  };
  void pipeTexture('sand', anisotropy).then(texture => {
    material.map = texture;
    material.needsUpdate = true;
  }).catch(error => console.error('Failed to load The Pipe sand grain.', error));
  const sand = new THREE.Mesh(geometry, material);
  sand.name = 'PipeSandBed';
  const { works, updateLeaks } = createWaterworks(wallSpan, anisotropy, sand, fittings);
  sand.add(works, createCrestGust(wallSpan, time), ...effects.particles,
    createPipeRelics((x, z) => duneHeight(x, z, wallSpan), time));
  sand.receiveShadow = true;
  return Object.assign(sand, { updateLeaks, effects });
}

// Linear multipliers for the warm paver atlas, from pale limestone to muddy brown.
const pipeTerrainTones = {
  high: new THREE.Color(1.31, 1.44, 1.58),
  low: new THREE.Color(1, 0.81, 0.67),
  trench: new THREE.Color(0.46, 0.32, 0.21),
};

/** The four atlas patches come from the courtyard exterior brick projection. */
export function texturePipeTile(
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>,
  x: number, y: number, tint: number, anisotropy: number,
  terrain?: keyof typeof pipeTerrainTones,
) {
  const variant = (x * 3 + y + Math.floor(x / 2) + Math.floor(y / 3)) % 4;
  const uv = mesh.geometry.attributes.uv;
  const position = mesh.geometry.attributes.position;
  const normal = mesh.geometry.attributes.normal;
  const projected = !uv;
  const coords = uv ?? new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
  for (let i = 0; i < coords.count; i++) {
    const u = projected ? THREE.MathUtils.clamp(position.getX(i) / 1.72 + 0.5, 0, 1) : uv.getX(i);
    let v = projected ? THREE.MathUtils.clamp(0.5 - position.getZ(i) / 1.72, 0, 1) : uv.getY(i);
    if (mesh.geometry instanceof THREE.BoxGeometry && Math.abs(normal.getY(i)) < 0.5) v = 0.15 + v * mesh.geometry.parameters.height / 1.72;
    coords.setXY(i, (variant % 2 + 0.015 + 0.97 * u) / 2, (Math.floor(variant / 2) + 0.015 + 0.97 * v) / 2);
  }
  mesh.geometry.setAttribute('uv', coords);
  const material = mesh.material;
  material.onBeforeCompile = applyBirdShadow;
  const stone = (x + y) % 2 ? 0.94 : 0.88;
  const peak = Math.max(material.color.r, material.color.g, material.color.b);
  if (peak > 0) material.color.multiplyScalar(1 / peak);
  material.color.r = THREE.MathUtils.lerp(stone, material.color.r, tint);
  material.color.g = THREE.MathUtils.lerp(stone, material.color.g, tint);
  material.color.b = THREE.MathUtils.lerp(stone, material.color.b, tint);
  // Special squares keep their own tint and the waterworks keep neutral stone.
  if (terrain && tint === 0) material.color.multiply(pipeTerrainTones[terrain]);
  material.emissiveIntensity *= 0.3;
  let disposed = false;
  material.addEventListener('dispose', () => { disposed = true; });
  void pipeTexture('wall-pavers', anisotropy).then(texture => {
    if (disposed) return;
    material.map = texture;
    material.bumpMap = texture;
    material.bumpScale = 0.025;
    material.roughness = 0.93;
    material.metalness = 0;
    material.needsUpdate = true;
  }).catch(error => console.error('Failed to load The Pipe wall pavers.', error));
}

