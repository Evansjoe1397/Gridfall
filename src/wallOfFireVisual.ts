import * as THREE from 'three';

export class WallOfFireVisual {
  private readonly mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private impactAt?: number;

  constructor(scene: THREE.Scene, position: THREE.Vector3, yaw: number,
    private readonly startedAt: number, height: number) {
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { age: { value: 0 }, opacity: { value: 1 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform float age, opacity;
        void main() {
          float angle = 6.2831853 * vUv.x, y = vUv.y;
          float curl = sin(5. * angle + 5. * y - 4. * age);
          float tongue = .5 + .5 * sin(12. * angle + 2. * curl + 6. * age);
          float tip = .68 + .26 * tongue + .05 * curl;
          float body = 1. - smoothstep(tip - .28, tip, y);
          float heat = clamp(1. - y / tip + .18 * curl, 0., 1.);
          vec3 color = mix(vec3(1., .09, .012), vec3(1., .88, .33), heat * heat);
          gl_FragColor = vec4(color, body * opacity * (.52 + .42 * heat));
        }`,
    });
    const geometry = new THREE.CylinderGeometry(.82, 1, height, 48, 1, true);
    geometry.scale(.95, 1, .34);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'Wall of Fire';
    this.mesh.position.copy(position);
    this.mesh.rotation.y = yaw;
    this.mesh.translateZ(.95);
    this.mesh.position.y += height / 2;
    this.mesh.raycast = () => {};
    scene.add(this.mesh);
  }

  impact(time: number) { this.impactAt ??= time; }

  update(time: number) {
    const age = Math.max(0, time - this.startedAt) / 1000;
    const fade = this.impactAt === undefined ? 0 : THREE.MathUtils.smoothstep(time - this.impactAt, 100, 550);
    if (fade === 1 || age >= 15) { this.dispose(); return false; }
    this.mesh.material.uniforms.age.value = age;
    this.mesh.material.uniforms.opacity.value = 1 - fade;
    return true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
