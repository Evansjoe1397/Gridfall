import * as THREE from 'three';

const gravity = 9.81;
const duration = 1.15;
const sides = 14;
const smooth = THREE.MathUtils.smoothstep;

// Time since emission, rather than distance along a fixed curve, drives the flow.
function speed(emitted: number) {
  return 2.46 + .08 * Math.sin(emitted * 16) - .52 * smooth(emitted, .83, duration);
}

export function createPipeJet(source: 'column' | 'outlet') {
  const outlet = source === 'outlet';
  const rings = outlet ? 22 : 40;
  const root = new THREE.Group();
  root.name = outlet ? 'PipeOutletJet' : 'PipeColumnJet';
  root.visible = false;
  const geometry = new THREE.PlaneGeometry(1, 1, sides, rings);
  const position = geometry.attributes.position;
  if (position instanceof THREE.BufferAttribute) position.setUsage(THREE.DynamicDrawUsage);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -1.5, 1), 3);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { emission: { value: new THREE.Vector2() } },
    vertexShader: `
      uniform vec2 emission;
      varying vec2 flow;
      varying vec3 eye;
      void main() {
        float a = uv.x * 6.2831853;
        float t = mix(emission.x, emission.y, 1. - uv.y);
        flow = vec2(a, t);
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        eye = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec2 flow;
      varying vec3 eye;
      void main() {
        float a = flow.x, t = flow.y;
        float ripple = sin(5.*a + 26.*t + sin(3.*a - 17.*t));
        float lace = sin(9.*a - 41.*t + 1.7*ripple);
        vec3 radial = normalize(cross(dFdx(eye), dFdy(eye)));
        float rim = 1. - abs(dot(normalize(eye), radial));
        float glint = smoothstep(.57, 1., .55*lace + .45*ripple);
        float air = .14 + .45*rim*rim + .36*glint;
        gl_FragColor = vec4(mix(vec3(.035,.29,.32), vec3(.78,.97,.94), air), .49 + .42*air);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const stream = new THREE.Mesh(geometry, material);
  stream.name = 'FallingWater';
  const sprayGeometry = new THREE.BufferGeometry();
  const drops = new THREE.BufferAttribute(new Float32Array(84 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  sprayGeometry.setAttribute('position', drops);
  sprayGeometry.boundingSphere = geometry.boundingSphere;
  const spray = new THREE.Points(sprayGeometry, new THREE.PointsMaterial({
    color: 0xc5f6ef, size: .062, transparent: true, opacity: .8, depthWrite: false,
  }));
  spray.name = 'ImpactSpray';
  spray.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      diffuseColor.a *= 1. - smoothstep(.2, .5, length(gl_PointCoord - .5));
      #include <opaque_fragment>`);
  };
  root.add(stream, spray);

  function update(age: number, waterY: number, impact: THREE.Vector2) {
    const height = Math.max(.01, root.position.y - waterY);
    const flight = Math.sqrt(2 * height / gravity);
    const start = Math.max(0, age - duration);
    const end = Math.min(age, flight);
    stream.visible = start < end;
    if (stream.visible) {
      material.uniforms.emission.value.set(age - start, age - end);
      for (let i = 0; i <= rings; i++) {
        const t = THREE.MathUtils.lerp(start, end, i / rings);
        const emitted = age - t;
        const vz = speed(emitted);
        const vy = gravity * t;
        const velocity = Math.hypot(vz, vy);
        // Conserve volume as the falling water accelerates. Taper both free ends.
        const pressure = smooth(emitted, 0, .08) * (1 - smooth(emitted, .91, duration));
        const radius = (outlet ? .252 : .152) * Math.sqrt(pressure * vz / velocity);
        // Water from the broad wall opening fans out into a shallow sheet.
        const width = outlet ? 1.16 + .58 * t / flight : 1;
        const wobble = t * (.026 * Math.sin(23 * emitted) + .014 * Math.sin(47 * emitted));
        for (let j = 0; j <= sides; j++) {
          const a = j * Math.PI * 2 / sides;
          const r = radius * (1 + (.045 + .11 * t) * Math.sin(3 * a + 27 * emitted)
            + .064 * Math.cos(5 * a - 42 * emitted));
          const cross = r * Math.sin(a) / (velocity * width);
          position.setXYZ(i * (sides + 1) + j, wobble + width * r * Math.cos(a),
            -.5 * gravity * t * t + cross * vz, vz * t + cross * vy);
        }
      }
      position.needsUpdate = true;
    }
    const sinceHit = age - flight;
    const reach = speed(THREE.MathUtils.clamp(sinceHit, 0, duration)) * flight;
    impact.set(root.position.x, root.position.z + Math.cos(root.rotation.y) * reach);
    let count = 0;
    for (let i = 0; i < drops.count; i++) {
      const born = i * duration / drops.count;
      const t = sinceHit - born;
      const lift = (outlet ? .68 : 1) * (.7 + 1.26 * ((i * .414214) % 1));
      const y = t * (lift - .5 * gravity * t);
      if (t <= 0 || y <= 0) continue;
      const angle = i * 2.39996;
      const spread = (.09 + t * (1.1 + .65 * Math.cos(i * 13)));
      drops.setXYZ(count++, (spread + (outlet ? .24 : 0)) * Math.cos(angle), y - height,
        speed(born) * flight + spread * Math.sin(angle) + .4 * t);
    }
    spray.visible = count > 0;
    sprayGeometry.setDrawRange(0, count);
    if (count) drops.needsUpdate = true;
    root.visible = stream.visible || spray.visible;
    return sinceHit;
  }
  return { root, update };
}
