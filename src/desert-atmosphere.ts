import * as THREE from 'three';
import { createWindParticles } from './wind-particles.ts';

// Face the starting azimuth of The Pipe, just above the distant dunes.
const sunset = { value: new THREE.Vector3(-.5, .079, -1).normalize() };

// Slow, backlit grains between the faster gusts. Each point carries its own
// starting position and phase, so the entire perimeter costs one draw call.
function createSunlitDust(time: { value: number }) {
  const starts: number[] = [];
  const phases: number[] = [];
  for (let i = 0; i < 240; i++) {
    const along = ((i * .618034) % 1 - .5) * 23;
    const across = (i % 4 < 2 ? 1 : -1) * (7.2 + (i * .414214) % 1 * 4.4);
    const height = .55 + (i * .732051) % 1 * 2.85;
    starts.push(i % 2 ? along : across, height, i % 2 ? across : along);
    phases.push((i * .645751) % 1, (i * .316625) % 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(starts, 3));
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 2));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 20);
  const material = new THREE.ShaderMaterial({
    uniforms: { time, sunset }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time;
      uniform vec3 sunset;
      attribute vec2 phase;
      varying float opacity;
      void main() {
        float life = fract(phase.x + time / mix(9., 16., phase.y));
        float eddy = time * (.52 + .31 * phase.y) + phase.x * 31.;
        vec3 p = position;
        p.xz += vec2(.848, .53) * (life - .5) * 4.8;
        p.xz += vec2(-.53, .848) * .34 * sin(eddy);
        p.y += .32 * sin(eddy * 1.4) + .55 * life;
        vec4 world = modelMatrix * vec4(p, 1.);
        vec4 view = viewMatrix * world;
        vec3 ray = normalize(world.xyz - cameraPosition);
        float sun = max(0., dot(ray, sunset));
        float rim = smoothstep(6.7, 8.6, max(abs(p.x), abs(p.z)));
        float fade = smoothstep(0., .2, life) * (1. - smoothstep(.72, 1., life));
        float glint = pow(.5 + .5 * cos(eddy * 2.3), 5.);
        opacity = rim * fade * (.24 + .34 * glint + .31 * sun * sun);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp((58. + 55. * phase.y + 28. * glint) / max(1., -view.z), 1., 6.);
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        float r = length(gl_PointCoord - .5);
        float core = 1. - smoothstep(.04, .29, r);
        float halo = 1. - smoothstep(.08, .5, r);
        gl_FragColor = vec4(mix(vec3(1., .48, .1), vec3(1., .86, .51), core),
                            opacity * (.64 * core + .36 * halo));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const motes = new THREE.Points(geometry, material);
  motes.name = 'PipeSunlitDust';
  return motes;
}

// Desert dusk. Fixed procedural fields, animated only by slow wind advection.
// Direction-space sampling avoids a longitude seam and also dresses the lower
// hemisphere, which fills most of the view from the tactical camera.
export function createDesertAtmosphere(time: { value: number }) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1500, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: { time, sunset },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 skyDirection;
        void main() {
          skyDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float time;
        uniform vec3 sunset;
        varying vec3 skyDirection;

        float hash(vec3 p) {
          p = fract(p * .1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        float noise(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        float folds(vec3 p) {
          float n = noise(p) * .57;
          p = p * 2.03 + vec3(7.1, 3.4, 1.7);
          n += noise(p) * .28;
          n += noise(p * 2.01 + 4.7) * .15;
          return n;
        }
        void main() {
          vec3 d = normalize(skyDirection);
          vec3 sun = sunset;
          float facing = max(dot(d, sun), 0.0);
          float horizon = exp(-abs(d.y - .015) * 4.8);
          // Bleached ochre near the sun; graphite and umber in the deep sky.
          vec3 color = mix(vec3(.048, .037, .027), vec3(.245, .145, .066),
            smoothstep(-.95, -.02, d.y));
          color = mix(color, vec3(.058, .054, .045), smoothstep(.02, .85, d.y));
          color += vec3(.24, .14, .055) * pow(facing, 5.0);
          // Cool reflected light opposite the sunset gives the sand depth
          // as the camera orbits, instead of making every direction orange.
          float leeward = pow(max(dot(d, normalize(vec3(.72, -.18, .66))), 0.0), 2.0);
          color = mix(color, vec3(.062, .069, .071), leeward * .28);

          vec3 wind = vec3(time * .009, 0.0, time * .003);
          vec3 p = d * vec3(3.2, 7.0, 3.2) + wind;
          float billow = folds(p);
          // Broad asymmetric bends break up the horizontal dust strata.
          float bend = .075 * sin(d.x * 3.5 + d.z * 2.0) + (billow - .5) * .16;
          float strata = folds(d * vec3(2.8, 23.0, 2.8) + wind * 1.4 + vec3(0, bend * 18.0, 0));
          float veil = smoothstep(.33, .76, strata) * (1.0 - smoothstep(.25, .85, d.y));
          vec3 sand = mix(vec3(.115, .079, .063), vec3(.36, .195, .083), pow(facing, 2.0));
          color = mix(color, sand, veil * .55);
          float shadow = smoothstep(.5, .8, billow) * exp(-pow((d.y - bend - .18) * 3.2, 2.0));
          color = mix(color, vec3(.034, .041, .049), shadow * .5);
          float silk = smoothstep(.49, .68, strata) * (1.0 - smoothstep(.68, .84, strata));
          color += vec3(.085, .05, .025) * silk * (.25 + .75 * facing) * exp(-abs(d.y + .15) * 1.7);

          // Keep the solar limb legible through the dust along the horizon.
          float sunDistance = length(d - sun);
          float sunVeil = 1.0 - veil * .32 - shadow * .14;
          float disc = 1.0 - smoothstep(.086, .095, sunDistance);
          float limb = 1.0 - .2 * smoothstep(.045, .095, sunDistance);
          color += vec3(.30, .175, .065) * exp(-sunDistance * sunDistance * 9.0) * sunVeil;
          color += vec3(.22, .125, .045) * exp(-sunDistance * sunDistance * 48.0) * sunVeil;
          vec3 sunlight = vec3(1.48, 1.04, .48) * limb * sunVeil;
          color = mix(color, vec3(.27, .167, .098), horizon * .16);
          // Airborne sand merges the distant dune silhouettes into the sky.
          float dustBank = 1.0 - smoothstep(.012, .12 + .07 * billow, abs(d.y));
          color = mix(color, vec3(.451, .296, .168), dustBank);
          color = mix(color, sunlight, disc * (.97 - .22 * dustBank));
          float sector = smoothstep(.70, .97, dot(d.xz, vec2(.94, -.34)));
          float stormTop = .045 + .13 * billow + .025 * strata;
          float distantFront = smoothstep(-.02, .035, d.y) * (1.0 - smoothstep(stormTop - .028, stormTop, d.y));
          color = mix(color, mix(vec3(.25,.16,.12), vec3(.54,.34,.19), strata), sector * distantFront * .85);

          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  sky.name = 'DesertSiroccoSky';
  sky.renderOrder = -1000;
  sky.visible = false;

  const dust = createWindParticles(time, 'sand');
  dust.add(createSunlitDust(time));
  return { sky, dust };
}
