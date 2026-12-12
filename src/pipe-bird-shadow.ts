import * as THREE from 'three';

// Project one silhouette onto all arena surfaces. The direction vector's
// length encodes the projected half-span during a wingbeat.
const birdFlight = { value: new THREE.Vector4() };
const birdStrength = { value: 0 };
export const birdUniforms = { birdFlight, birdStrength };

export function updateBirdShadow(seconds: number) {
  const pass = Math.floor(seconds / 31);
  const age = seconds % 31 - 6 - 4 * Math.sin(pass * 3.8);
  if (age < 0 || age >= 6) {
    birdStrength.value = 0;
    return;
  }
  const angle = .62 + pass * 2.4;
  const dx = Math.cos(angle), dz = Math.sin(angle);
  const along = (age - 3) * 6;
  const across = 4.2 * Math.sin(pass * 1.7 + .4) + .55 * Math.sin(age);
  const flap = Math.max(0, Math.sin(age * 2.6)) * Math.sin(age * 9.5) ** 2;
  const span = 1.28 - .44 * flap;
  birdFlight.value.set(dx * along - dz * across, dz * along + dx * across, dx * span, dz * span);
  birdStrength.value = .32 * THREE.MathUtils.smoothstep(Math.min(age, 6 - age), 0, 1);
}

export const birdShader = `
  uniform vec4 birdFlight;
  uniform float birdStrength;
  float pipeBirdShade(vec2 world) {
    if (birdStrength <= 0.) return 1.;
    vec2 p = world - birdFlight.xy;
    if (dot(p,p) > 2.56) return 1.;
    vec2 axis = birdFlight.zw;
    float span = length(axis);
    float fwd = dot(p, axis) / span;
    float side = abs(dot(p, vec2(-axis.y, axis.x))) / (span * span);
    // Swept wings, rounded breast and a short fan tail.
    float sweep = .12 - .65 * abs(side - .38);
    float wing = max(abs(fwd - sweep) - .22 * (1. - side * side), side - 1.);
    float body = length(vec2(fwd * .33, side * span)) - .135;
    float tail = max(abs(fwd + .39) - .17, side * span - .13 + .22 * (fwd + .39));
    float edge = min(wing, min(body, tail));
    return 1. - birdStrength * (1. - smoothstep(-.06, .105, edge));
  }
`;

export const applyBirdShadow: THREE.MeshStandardMaterial['onBeforeCompile'] = shader => {
  Object.assign(shader.uniforms, birdUniforms);
  shader.vertexShader = 'varying vec2 pipeWorldXZ;\n' + shader.vertexShader.replace('#include <project_vertex>', `
    #include <project_vertex>
    vec4 pipePoint = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      pipePoint = instanceMatrix * pipePoint;
    #endif
    pipeWorldXZ = (modelMatrix * pipePoint).xz;
  `);
  shader.fragmentShader = 'varying vec2 pipeWorldXZ;\n' + birdShader +
    shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight *= pipeBirdShade(pipeWorldXZ);
      #include <opaque_fragment>
    `);
};
