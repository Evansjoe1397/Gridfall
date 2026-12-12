import * as THREE from 'three';
import { THE_PIPE_ARENA } from '../shared/arenas.ts';
import type { GameState } from '../shared/game.ts';
import { loadGameTexture } from './game-assets.ts';
import { createPipeValve } from './pipe-hardware.ts';

const textures = new Map<string, Promise<THREE.Texture>>();
export const PIPE_BASIN_DEPTH = .39;
export const PIPE_IRON = 0x262725;
const fullWaterHeight = .012;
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

const raisedRunStart = 2.32;
const filledLight = new THREE.Color(0x68fff4);

export function createPipeWater(wallSpan: number) {
  const group = new THREE.Group();
  group.name = 'PipeReservoirs';
  const pools = reservoirs.map(({ zone, x, z }) => {
    const geometry = new THREE.PlaneGeometry(x.half * 2, z.half * 2, 32, 32).rotateX(-Math.PI / 2);
    const side = Math.sign(z.center);
    const mouthZ = z.center + side * z.half;
    const { base, wheel } = createPipeValve();
    const valveZ = zone === 1 ? Math.abs(mouthZ) + .72 + 1.5 * 2.42 : wallSpan / 2 + raisedRunStart + 1.21;
    base.position.set(x.center, zone === 1 ? .32 : 1.23, side * valveZ);
    group.add(base);
    const contacts = Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -100, 0));
    const directions = Array.from({ length: 12 }, () => new THREE.Vector2());
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { seconds: { value: 0 }, fill: { value: 0 },
        inlet: { value: new THREE.Vector2(x.center, mouthZ) }, surgeAge: { value: 10 },
        hydrantImpact: { value: new THREE.Vector2(1000, 1000) },
        contacts: { value: contacts }, directions: { value: directions } },
      vertexShader: `
        uniform float seconds;
        varying vec3 surface;
        void main() {
          vec4 p = modelMatrix * vec4(position, 1.);
          p.y += .011 * sin(dot(p.xz, vec2(3.1, 1.7)) - seconds * 1.5)
               + .007 * sin(dot(p.xz, vec2(-2.2, 4.3)) + seconds);
          surface = p.xyz;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `
        uniform float seconds;
        uniform float fill;
        uniform float surgeAge;
        uniform vec2 inlet, hydrantImpact, directions[12];
        uniform vec4 contacts[12];
        varying vec3 surface;
        void main() {
          vec2 p = surface.xz;
          float swell = sin(p.x * 2.4 + p.y * 1.8 - seconds);
          float ripple = sin(p.y * 8. + p.x * 3. + swell * 1.6 + seconds * 1.9);
          float crossWave = cos(p.x * 6. - p.y * 4. + swell - seconds * 1.4);
          vec3 n = normalize(vec3(.12 * crossWave + .05 * swell, 1., .16 * ripple));
          vec3 viewDir = normalize(cameraPosition - surface);
          float fresnel = pow(1. - clamp(dot(viewDir, n), 0., 1.), 2.);
          float glint = pow(max(dot(n, normalize(viewDir + normalize(vec3(-.5, 1., -.45)))), 0.), 90.);
          float lace = 1. - smoothstep(.015, .14, abs(ripple + .65 * crossWave));
          vec3 water = mix(vec3(.016,.20,.21), vec3(.32,.68,.72), fresnel);
          water += .065 * lace * vec3(.52, 1., .86) + glint * vec3(.9,.76,.53);
          float dist = distance(p, inlet);
          float surge = exp(-8.0 * abs(dist - surgeAge * 3.8)) * exp(-surgeAge * .65);
          float foam = exp(-dist * 2.4) * (1.0 - smoothstep(.9, 2.0, surgeAge))
            * (.65 + .35 * sin(dist * 27.0 - seconds * 14.0));
          float splash = distance(p, hydrantImpact);
          foam += exp(-splash * 2.7) * (.8 + .35 * sin(24.0 * splash - seconds * 13.0))
            * smoothstep(.17,.32,surgeAge) * (1.0 - smoothstep(1.35,1.8,surgeAge));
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
          gl_FragColor = vec4(water, smoothstep(0., .3, fill) * (.50 + .31 * fresnel + .12 * glint));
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
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(.16, .23, 1, 12),
      new THREE.MeshStandardMaterial({ color: 0x89c6bd, transparent: true, opacity: .73, depthWrite: false }));
    stream.position.set(x.center, 0, mouthZ - side * .18);
    stream.visible = false;
    // Unit arc along +Z. Scale it from the live nozzle to the moving waterline.
    const arc = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      return new THREE.Vector3(0, -t * t, t);
    }));
    const jet = new THREE.Mesh(new THREE.TubeGeometry(arc, 24, .085, 10, false), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { age: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){
        vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `varying vec2 vUv; uniform float age; void main(){
        float travel = age - vUv.x * .26;
        if (travel < 0.0 || travel > 1.15) discard;
        float streak = .5 + .5 * sin(6.283 * (vUv.y * 3.0 + vUv.x * 2.0 - age * 5.0));
        gl_FragColor = vec4(mix(vec3(.08,.38,.42), vec3(.77,.91,.85), streak * streak),
          .78 * smoothstep(0.,.04,travel) * (1. - smoothstep(.96,1.15,travel)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    jet.visible = false;
    group.add(mouth, lip, throat, stream, jet);
    return { zone, x, z, side, mesh, stream, jet, wheel, contacts, directions, cursor: 0, level: 0, target: 0, began: -100, wet: 0 };
  });
  function update(state: GameState, seconds: number, dt: number, columns: ReadonlyMap<string, THREE.Group>) {
    for (const pool of pools) {
      const target = Number((state.pipeFloodUntil?.[pool.zone] ?? 0) > (state.pipeTurnIndex ?? 0));
      if (target && !pool.target) pool.began = seconds;
      pool.target = target;
      pool.level += THREE.MathUtils.clamp(target - pool.level, -dt * .85, dt * .85);
      const { mesh, level } = pool;
      pool.wheel.rotation.y = -Math.PI * 1.5 * THREE.MathUtils.smoothstep(level, 0, 1);
      for (const id of ['pipe-button-1', 'pipe-button-2']) {
        const lamp = columns.get(id)?.getObjectByName('WaterLevel' + pool.zone);
        if (lamp instanceof THREE.Mesh) lamp.material.color.setHex(0x173537).lerp(filledLight, level);
      }
      mesh.visible = level > 0;
      mesh.position.y = THREE.MathUtils.lerp(-PIPE_BASIN_DEPTH, fullWaterHeight, level);
      mesh.material.uniforms.seconds.value = seconds;
      mesh.material.uniforms.fill.value = level;
      mesh.material.uniforms.surgeAge.value = seconds - pool.began;
      const age = seconds - pool.began;
      const column = columns.get(`pipe-column-${pool.zone}`);
      pool.jet.visible = !!column && !!target && age < 1.42;
      if (column && pool.jet.visible) {
        // The GLB lip is at (−.002, .248, .335) before the model is grounded and scaled.
        const imported = column.getObjectByName('PipeColumnImportedModel');
        if (imported) imported.localToWorld(pool.jet.position.set(-.002, .248, .335));
        else column.localToWorld(pool.jet.position.set(0, 2.42, 1.42));
        pool.jet.rotation.y = pool.side > 0 ? 0 : Math.PI;
        pool.jet.scale.set(1.45, pool.jet.position.y - mesh.position.y, 1.68);
        pool.jet.material.uniforms.age.value = age;
        mesh.material.uniforms.hydrantImpact.value.set(pool.jet.position.x, pool.jet.position.z + pool.side * 1.68);
      }
      pool.stream.visible = !!target && seconds - pool.began < 1.35;
      pool.stream.scale.y = .32 - mesh.position.y;
      pool.stream.position.y = (.32 + mesh.position.y) / 2;
      pool.stream.scale.x = pool.stream.scale.z = THREE.MathUtils.clamp((1.35 - seconds + pool.began) * 4, 0, 1);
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
    }
  }
  function reset() {
    for (const pool of pools) {
      pool.wet = pool.level = pool.target = 0;
      pool.wheel.rotation.y = 0;
      pool.began = -100;
      pool.mesh.visible = pool.stream.visible = pool.jet.visible = false;
      pool.mesh.material.uniforms.hydrantImpact.value.set(1000, 1000);
      pool.contacts.forEach(mark => { mark.z = -100; });
    }
    wetBanks.value.set(0, 0);
  }
  return { group, update, contact, reset };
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
  const end = mouth + .72 + 3 * 2.42;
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

function createWaterworks(span: number, anisotropy: number) {
  const works = new THREE.Group();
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
  for (const run of runs) {
    const point = (distance: number, y: number) => new THREE.Vector3(run.x, y, run.side * distance);
    const bend = (points: THREE.Vector3[]) => {
      const curve = new THREE.CatmullRomCurve3(points);
      const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .46, 20, false), iron);
      pipe.castShadow = true;
      works.add(pipe);
    };
    // Only the straight low section passes through the masonry. Keep the elbow outside.
    if (!run.grounded) bend([point(run.mouth + .72, .32), point(wall + .36, .32),
      point(wall + .68, .32), point(wall + 1.04, .44), point(wall + 1.65, 1.11),
      point(wall + 2, 1.23), point(wall + raisedRunStart, 1.23)]);
    const start = run.grounded ? run.mouth + .72 : wall + raisedRunStart;
    const axisY = run.grounded ? .32 : 1.23;
    for (let i = 0; i < run.segments; i++) {
      const center = start + (i + .5) * 2.42;
      const pipe = new THREE.Mesh(segmentGeometry, iron);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.copy(point(center, axisY));
      const collar = new THREE.Mesh(jointGeometry, joint);
      collar.rotation.copy(pipe.rotation);
      collar.position.copy(point(center + 1.17, axisY));
      pipe.castShadow = collar.castShadow = true;
      works.add(pipe, collar);
    }
    if (run.grounded) continue;
    const end = start + run.segments * 2.42;
    const ground = duneHeight(run.x, run.side * (end + 1.12), span);
    bend([point(end, 1.23), point(end + .65, 1.12), point(end + 1, .7),
      point(end + 1.12, Math.min(-1, ground - .55))]);
  }
  return works;
}

function createBasinLining(anisotropy: number, time: { value: number }) {
  const group = new THREE.Group();
  for (const basin of reservoirs) {
    const stones: THREE.Matrix4[] = [];
    const stamp = new THREE.Object3D();
    for (const side of [-1, 1]) {
      for (const alongX of [true, false]) {
        const half = alongX ? basin.x.half : basin.z.half;
        const length = 2 * half - (alongX ? .30 : .60);
        const count = Math.ceil(length / .85);
        for (let i = 0; i < count; i++) {
          const along = ((i + .5) / count - .5) * length;
          stamp.position.set(basin.x.center + (alongX ? along : side * (basin.x.half - .22)),
            -.15 + .014 * Math.sin(i * 3.2), basin.z.center + (alongX ? side * (basin.z.half - .22) : along));
          stamp.scale.set(length / count - .014, .44, .145);
          stamp.rotation.y = alongX ? 0 : Math.PI / 2;
          stamp.updateMatrix();
          stones.push(stamp.matrix.clone());
        }
      }
    }
    const stone = new THREE.MeshStandardMaterial();
    const lining = new THREE.InstancedMesh(new THREE.BoxGeometry(), stone, stones.length);
    texturePipeTile(lining, 1, 1, 0, anisotropy);
    stones.forEach((m, i) => lining.setMatrixAt(i, m));
    stone.onBeforeCompile = shader => {
      shader.uniforms.wetBanks = wetBanks;
      shader.uniforms.bankTime = time;
      shader.uniforms.outlet = { value: new THREE.Vector2(basin.x.center, basin.z.center + Math.sign(basin.z.center) * basin.z.half) };
      shader.vertexShader = 'varying vec3 stonePos;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n stonePos = (instanceMatrix * vec4(position,1.)).xyz;');
      shader.fragmentShader = 'varying vec3 stonePos; uniform vec2 wetBanks, outlet; uniform float bankTime;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          float grain = .009 * sin(dot(stonePos.xz,vec2(16.0,12.0)));
          float salt = exp(-85.0 * abs(stonePos.y + .075 + grain)) + .6 * exp(-95.0 * abs(stonePos.y + .21 + grain));
          float scrub = exp(-2.2 * distance(stonePos.xz,outlet));
          float wet = wetBanks[${basin.zone - 1}] * (1.0 - smoothstep(-.05,.055,stonePos.y));
          diffuseColor.rgb *= (1.0 - .48 * wet) * (.79 + .21 * scrub);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.69,.61,.49),salt * .45 * (1.0 - scrub));
          diffuseColor.rgb += vec3(.022,.085,.07) * wet * pow(.5+.5*sin(bankTime*2.7 + dot(stonePos.xz,vec2(11.,8.))),4.);
        `);
    };
    stone.customProgramCacheKey = () => `PipeBasinLining${basin.zone}`;
    lining.receiveShadow = true;
    group.add(lining);
  }
  return group;
}

/** One continuous sand bed. Its ridges rise in the joints and lap over a few paver edges. */
export function createPipeSand(width: number, height: number, wallSpan: number, anisotropy: number, time: { value: number }) {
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
  material.onBeforeCompile = shader => {
    shader.uniforms.wetBanks = wetBanks;
    shader.uniforms.bankTime = time;
    shader.uniforms.basinCenters = { value: reservoirs.map(b => new THREE.Vector2(b.x.center, b.z.center)) };
    shader.uniforms.basinHalf = { value: new THREE.Vector2(reservoirs[0].x.half, reservoirs[0].z.half) };
    shader.vertexShader = 'varying vec3 bankPos;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n bankPos = position;');
    shader.fragmentShader = 'varying vec3 bankPos; uniform vec2 wetBanks, basinCenters[2], basinHalf; uniform float bankTime;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        for (int i = 0; i < 2; i++) {
          vec2 offset = abs(bankPos.xz - basinCenters[i]) - basinHalf;
          float edge = max(offset.x, offset.y);
          float grit = sin(bankPos.x * 17.0 + sin(bankPos.z * 22.0));
          float salt = exp(-abs(edge + .15 + grit * .018) * 28.0);
          float wet = wetBanks[i] * exp(-abs(edge + .11) * 4.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.76,.67,.52), salt * .65);
          float scoured = exp(-length(bankPos.xz - vec2(basinCenters[i].x, basinCenters[i].y + sign(basinCenters[i].y) * basinHalf.y)) * 1.8);
          diffuseColor.rgb *= 1.0 - wet * .52 - scoured * .18;
          float light = pow(.5 + .5 * sin(bankPos.z * 11.0 + bankTime * 2.4 + sin(bankPos.x * 9.0 - bankTime)), 5.0);
          diffuseColor.rgb += vec3(.04,.18,.16) * light * wet * smoothstep(-.4,.4,bankPos.x - basinCenters[i].x);
        }`);
  };
  void pipeTexture('sand', anisotropy).then(texture => {
    material.map = texture;
    material.needsUpdate = true;
  }).catch(error => console.error('Failed to load The Pipe sand grain.', error));
  const sand = new THREE.Mesh(geometry, material);
  sand.name = 'PipeSandBed';
  sand.add(createWaterworks(wallSpan, anisotropy), createCrestGust(wallSpan, time), createBasinLining(anisotropy, time));
  sand.receiveShadow = true;
  return sand;
}

/** The four atlas patches come from the courtyard exterior brick projection. */
export function texturePipeTile(
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>,
  x: number, y: number, tint: number, anisotropy: number,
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
  const stone = (x + y) % 2 ? 0.94 : 0.88;
  const peak = Math.max(material.color.r, material.color.g, material.color.b);
  if (peak > 0) material.color.multiplyScalar(1 / peak);
  material.color.r = THREE.MathUtils.lerp(stone, material.color.r, tint);
  material.color.g = THREE.MathUtils.lerp(stone, material.color.g, tint);
  material.color.b = THREE.MathUtils.lerp(stone, material.color.b, tint);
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

