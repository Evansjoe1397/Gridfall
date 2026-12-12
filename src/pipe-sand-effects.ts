import * as THREE from 'three';

export function createPipeSandEffects() {
  const marks = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, 0, -100));
  const now = { value: 0 };
  const lastStep = { value: -100 };
  let cursor = 0;
  function step(point: THREE.Vector3, direction: THREE.Vector3, seconds: number, left: boolean) {
    const angle = Math.atan2(direction.z, direction.x);
    const offset = left ? -.115 : .115;
    marks[cursor].set(point.x - offset * Math.sin(angle), point.z + offset * Math.cos(angle), angle, seconds);
    cursor = (cursor + 1) % marks.length;
    lastStep.value = seconds;
  }
  const shade: THREE.MeshStandardMaterial['onBeforeCompile'] = shader => {
    Object.assign(shader.uniforms, { steps: { value: marks }, sandTime: now, lastStep });
    shader.fragmentShader = `
      uniform vec4 steps[16];
      uniform float sandTime, lastStep;
    ` + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      if (sandTime - lastStep < 7. && max(abs(bankPos.x), abs(bankPos.z)) < 7.7) {
        for (int i = 0; i < 16; i++) {
          vec2 d = bankPos.xz - steps[i].xy;
          float age = sandTime - steps[i].w;
          if (age < 0. || age >= 7. || dot(d,d) > .073) continue;
          vec2 axis = vec2(cos(steps[i].z), sin(steps[i].z));
          vec2 p = vec2(dot(d, axis), dot(d, vec2(-axis.y, axis.x)));
          float toe = length((p - vec2(.078,0.)) / vec2(.146,.105));
          float heel = length((p + vec2(.125,0.)) / vec2(.075,.085));
          float sole = 1. - smoothstep(.7, 1.08, min(toe, heel));
          diffuseColor.rgb *= 1. - .56 * sole * (1. - smoothstep(1.2, 7., age));
        }
      }`);
  };

  // Reuse two small particle bursts for simultaneous hits on opposite walls.
  const falls = [0, 1].map(() => {
    const seeds = new Float32Array(96 * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = THREE.MathUtils.euclideanModulo(Math.sin(i * 43.27) * 9845.23, 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -.7, .3), 2);
    const material = new THREE.ShaderMaterial({
      uniforms: { age: { value: 0 } }, transparent: true, depthWrite: false,
      vertexShader: `
        uniform float age;
        varying float alpha;
        void main() {
          float t = max(0., age - position.x * .32);
          vec3 grain = vec3((position.y - .5) * (1.45 + .65*t), .16*position.z - 4.905*t*t,
                            (.35 + position.z) * t);
          vec4 view = modelViewMatrix * vec4(grain, 1.);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp((58. + 68.*position.z) / max(1., -view.z), 1., 6.);
          alpha = .78 * smoothstep(0., .05, t) * (1. - smoothstep(.34, .54, t));
        }`,
      fragmentShader: `
        varying float alpha;
        void main() {
          gl_FragColor = vec4(.76,.49,.21,alpha * (1. - smoothstep(.18,.5,length(gl_PointCoord-.5))));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const dust = new THREE.Points(geometry, material);
    dust.name = 'WallSandFall';
    dust.visible = false;
    return { dust, start: -100 };
  });
  let next = 0;
  function impact(point: THREE.Vector3, seconds: number) {
    const fall = falls[next];
    next = 1 - next;
    const xWall = Math.abs(point.x) > Math.abs(point.z);
    const side = (xWall ? point.x : point.z) < 0 ? -1 : 1;
    const edge = 7.69 * side;
    fall.dust.position.set(xWall ? edge : point.x, 1.15, xWall ? point.z : edge);
    fall.dust.rotation.y = xWall ? -side * Math.PI / 2 : side > 0 ? Math.PI : 0;
    fall.start = seconds;
  }
  function update(seconds: number) {
    now.value = seconds;
    for (const { dust, start } of falls) {
      const age = seconds - start;
      dust.visible = age >= 0 && age < .87;
      dust.material.uniforms.age.value = age;
    }
  }
  function reset() {
    lastStep.value = -100;
    for (const mark of marks) mark.w = -100;
    for (const fall of falls) {
      fall.start = -100;
      fall.dust.visible = false;
    }
  }
  return { step, shade, impact, update, reset, particles: falls.map(f => f.dust) };
}
