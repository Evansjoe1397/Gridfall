import * as THREE from 'three';

/** A continuous band of fire around the defender, with a pulse travelling away from the hit. */
export class FireShieldVisual {
  private readonly root = new THREE.Group();
  private readonly radius: number;
  private readonly geometry = new THREE.CylinderGeometry(1, 1, 1, 96, 4, true);
  private readonly material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { age: { value: 0 }, impactAge: { value: -1 }, opacity: { value: 0 } },
    vertexShader: `
      varying vec2 band;
      uniform float age;
      void main() {
        band = uv;
        float angle = uv.x * 6.2831853;
        float ripple = 0.026 * sin(7.0 * angle - 7.0 * age)
                     + 0.018 * sin(13.0 * angle + 4.0 * age);
        vec3 p = position;
        p.xz *= 1.0 + ripple + 0.06 * (uv.y - 0.3);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      varying vec2 band;
      uniform float age, impactAge, opacity;
      void main() {
        float angle = band.x * 6.2831853;
        float curl = sin(11.0 * angle - 7.0 * age + 2.8 * band.y);
        float tongues = 0.5 + 0.5 * sin(17.0 * angle - 11.0 * age + 1.8 * curl);
        float spine = 0.29 + 0.065 * curl;
        float distanceFromHit = min(band.x, 1.0 - band.x);
        float pulse = step(0.0, impactAge)
          * exp(-24.0 * abs(distanceFromHit - 1.45 * impactAge))
          * (1.0 - smoothstep(0.22, 0.4, impactAge));
        float tip = spine + 0.23 + 0.30 * tongues + 0.14 * pulse;
        float flame = smoothstep(0.07, spine, band.y)
          * (1.0 - smoothstep(spine, tip, band.y));
        float core = exp(-24.0 * abs(band.y - spine));
        float edgeFade = 1.0 - smoothstep(0.87, 1.0, band.y);
        vec3 color = mix(vec3(1.0, 0.18, 0.015), vec3(1.0, 0.86, 0.44),
          clamp(core + 0.7 * pulse, 0.0, 1.0));
        float alpha = (0.62 * flame + 0.52 * core) * (1.0 + pulse) * edgeFade * opacity;
        gl_FragColor = vec4(color, min(alpha, 1.0));
      }`,
  });
  private readonly ring = new THREE.Mesh(this.geometry, this.material);
  private readonly embers = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({
      color: 0xffaa42, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false,
    }),
    32,
  );
  private readonly emberPose = new THREE.Object3D();
  private readonly center = new THREE.Vector3();
  private impactAt: number | null = null;

  constructor(scene: THREE.Scene, position: THREE.Vector3, attacker: THREE.Vector3,
    private readonly startedAt: number, private readonly height: number,
    private readonly chest?: THREE.Object3D) {
    this.radius = THREE.MathUtils.clamp(height * 0.34, 0.73, 1.03);
    this.root.name = 'Fire Shield';
    this.root.rotation.y = Math.atan2(attacker.x - position.x, attacker.z - position.z);
    this.ring.position.y = 0.13;
    this.ring.raycast = () => {};
    this.embers.raycast = () => {};
    this.embers.frustumCulled = false;
    this.embers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.ring, this.embers);
    this.update(startedAt, position);
    scene.add(this.root);
  }

  impact(time: number) { this.impactAt ??= time; }

  update(time: number, position?: THREE.Vector3) {
    const age = Math.max(0, time - this.startedAt) / 1000;
    const hit = this.impactAt === null ? -1 : Math.max(0, time - this.impactAt) / 1000;
    if (hit >= 0.8 || age >= 15) { this.dispose(); return false; }
    if (this.chest) {
      this.root.position.copy(this.chest.getWorldPosition(this.center));
    } else if (position) {
      this.root.position.copy(position);
      this.root.position.y += this.height * 0.56;
    }
    const rise = hit >= 0 ? 1 : THREE.MathUtils.smoothstep(age, 0, 0.24);
    const fade = THREE.MathUtils.smoothstep(hit, 0.13, 0.64);
    const recoil = hit < 0 ? 0 : 0.18 * Math.sin(17 * hit) * Math.exp(-5 * hit);
    const radius = this.radius * (0.64 + 0.36 * rise + recoil + 0.18 * fade);
    this.ring.scale.set(radius, 0.58, radius);
    this.material.uniforms.age.value = age;
    this.material.uniforms.impactAge.value = hit;
    this.material.uniforms.opacity.value = rise * (1 - fade);

    this.embers.visible = hit >= 0;
    if (this.embers.visible) this.updateEmbers(hit);
    return true;
  }

  private updateEmbers(hit: number) {
    for (let i = 0; i < this.embers.count; i++) {
      const turn = i / this.embers.count;
      const delay = Math.min(turn, 1 - turn) / 1.45;
      const flight = Math.max(0, hit - delay);
      const angle = 2 * Math.PI * turn + 0.18 * Math.sin(i * 19) + flight * 1.4;
      const distance = this.radius + (0.7 + 0.08 * (i % 7)) * flight;
      const lift = (0.8 + 0.25 * (i % 5)) * flight - 0.72 * flight ** 2;
      const size = hit < delay ? 0 : (0.022 + 0.006 * (i % 4)) * (1 - THREE.MathUtils.smoothstep(flight, 0.08, 0.42));
      this.emberPose.position.set(Math.sin(angle) * distance, lift, Math.cos(angle) * distance);
      this.emberPose.rotation.y = angle;
      this.emberPose.scale.set(size, size * 2.7, size);
      this.emberPose.updateMatrix();
      this.embers.setMatrixAt(i, this.emberPose.matrix);
    }
    this.embers.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.embers.dispose();
    this.embers.geometry.dispose();
    this.embers.material.dispose();
  }
}
