import * as THREE from 'three';

// Half the visible palm envelope, measured in units of the flame mesh's scale.
export const handFlameRadius = 1.2;

const flamePalette = /* glsl */ `
  vec3 flameColor(float density, float heat) {
    vec3 color = mix(vec3(1., .08, .004), vec3(1., .53, .045), density);
    return mix(color, vec3(1., .92, .48), heat);
  }`;

/** A continuous sheet of flame curling upward from the palm. */
export function createHandFlameMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { seconds: { value: 0 } },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec2 flameUv;
      varying float phase;
      void main() {
        flameUv = uv;
        phase = dot(modelMatrix[3].xz, vec2(1.7, 2.3));
        float radius = length(modelViewMatrix[0].xyz);
        vec4 palm = modelViewMatrix[3];
        palm.xy += vec2(position.x * 3.6, uv.y * 3.8 - 1.15) * radius;
        // Keep the translucent front of the envelope visible over the knuckles.
        palm.z += radius * .4;
        gl_Position = projectionMatrix * palm;
      }`,
    fragmentShader: `
      ${flamePalette}
      uniform float seconds;
      varying vec2 flameUv;
      varying float phase;
      void main() {
        vec2 p = vec2(flameUv.x * 2. - 1., flameUv.y * 2.2 - .66);
        float t = seconds * 4.8 + phase;
        float height = 1.28 + .11 * sin(t * .82);
        float rise = clamp((p.y + .5) / (height + .5), 0., 1.);
        float curl = rise * rise * (.29 * sin(t - rise * 4.) + .13 * sin(t * .71 - rise * 7.));
        float x = p.x - curl;
        float width = .77 * sqrt(max(0., 1. - pow(1. - rise, 6.))) * (1. - rise * rise);
        float fold = sin(p.y * 7. - t + 1.5 * sin(x * 5. + t * .6));
        float edge = min(width - abs(x) + .09 * rise * fold, min(p.y + .5, height - p.y));
        float softness = max(.09, fwidth(edge));
        float alpha = .9 * smoothstep(-softness, softness, edge);
        float density = smoothstep(-.06, .42, edge + .06 * fold);
        float heat = density * (1. - smoothstep(.02, .94, p.y + .11 * fold));
        gl_FragColor = vec4(flameColor(density, heat), alpha);
        #include <colorspace_fragment>
      }`,
  });
}

/** Expand each pair of path vertices in camera space, like the palm billboards. */
export function createHandTrailMaterial(seconds: THREE.IUniform<number>) {
  const material = new THREE.ShaderMaterial({
    uniforms: { seconds },
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 pathDirection;
      attribute vec3 profile;
      varying vec3 vProfile;
      void main() {
        vec4 center = modelViewMatrix * vec4(position, 1.);
        vec2 axis = (modelViewMatrix * vec4(pathDirection, 0.)).xy;
        vec2 normal = vec2(-axis.y, axis.x) / max(length(axis), .00001);
        float radius = profile.x * length(modelViewMatrix[0].xyz);
        center.xy += normal * radius * 1.24;
        center.z += abs(radius) * .3;
        vProfile = vec3(sign(profile.x), profile.yz);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      ${flamePalette}
      uniform float seconds;
      varying vec3 vProfile;
      void main() {
        float age = vProfile.y;
        float t = seconds * 4.8;
        float curl = sin(age * 8. - t) + .45 * sin(age * 14. - t * .71);
        float x = vProfile.x - .14 * age * curl;
        float edge = .79 - abs(x) + .08 * age * sin(11. * age + 3. * x - t);
        float softness = max(.17 + .14 * age, fwidth(edge));
        float density = smoothstep(-.06, .52, edge) * (1. - age * .75);
        float heat = density * (1. - smoothstep(0., .62, age));
        float alpha = .88 * vProfile.z * smoothstep(-softness, softness, edge);
        gl_FragColor = vec4(flameColor(density, heat), alpha);
        #include <colorspace_fragment>
      }`,
  });
  material.forceSinglePass = true;
  return material;
}
