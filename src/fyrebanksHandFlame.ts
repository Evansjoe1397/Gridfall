import * as THREE from 'three';

// Half the visible palm envelope, measured in units of the flame mesh's scale.
export const handFlameRadius = 1.2;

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
        vec3 color = mix(vec3(1., .08, .004), vec3(1., .53, .045), density);
        gl_FragColor = vec4(mix(color, vec3(1., .92, .48), heat), alpha);
        #include <colorspace_fragment>
      }`,
  });
}
