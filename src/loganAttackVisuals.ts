import * as THREE from 'three';

export type LoganSpell = 'arcane-bolt' | 'mana-blast' | 'mana-barrage' | 'grimoire-cleanse' | 'snowball-effect';
export function isLoganSpell(cardId?: string): cardId is LoganSpell {
  return cardId === 'arcane-bolt' || cardId === 'mana-blast' || cardId === 'mana-barrage' || cardId === 'grimoire-cleanse' || cardId === 'snowball-effect';
}

/** Spawn the next bolt only after the previous bolt has visibly hit. */
export function startLoganBoltSequence(secondBolt: boolean, spawn: (hit: () => void) => void,
  impact: (index: number, last: boolean) => void) {
  const launch = (index: number) => {
    let hit = false;
    spawn(() => {
      if (hit) return;
      hit = true;
      const last = index === 1 || !secondBolt;
      impact(index, last);
      if (!last) launch(1);
    });
  };
  launch(0);
}

/** One bounded cast: gathering light, flight, impact, then a dissipating wake. */
export class LoganAttackVisual {
  readonly root = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly impactRoot = new THREE.Group();
  private readonly rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly motes: THREE.InstancedMesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>;
  private readonly dummy = new THREE.Object3D();
  private readonly axis = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly energy: THREE.ShaderMaterial;
  private readonly shell: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly core: THREE.Mesh<THREE.IcosahedronGeometry, THREE.MeshBasicMaterial>;
  private readonly seal: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private flight = 0;
  private size = 0;
  private startedAt = 0;
  private spell: LoganSpell = 'arcane-bolt';
  private onImpact?: () => void;
  private impacted = false;
  private disposed = false;
  private readonly charge = 180;

  constructor(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3,
    spell: LoganSpell, consume: boolean,
    startedAt: number, onImpact: () => void, private readonly reusable = false) {
    this.energy = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, alpha: { value: 1 }, tint: { value: new THREE.Color() } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: `varying vec3 vNormal, vView, vLocal;
        void main() {
          vLocal = position;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal); vView = -p.xyz;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `uniform float time, alpha; uniform vec3 tint;
        varying vec3 vNormal, vView, vLocal;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.0);
          float flow = sin(vLocal.y * 15.0 - time * 8.0 + sin(vLocal.x * 12.0 + time * 5.0) + vLocal.z * 9.0);
          float filament = pow(max(0.0, flow), 7.0);
          gl_FragColor = vec4(tint * (0.65 + rim) + vec3(0.55) * filament,
            (0.06 + rim * 0.65 + filament * 0.35) * alpha);
        }`,
    });
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), this.energy);
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2),
      new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.head.add(this.shell, this.core);
    const ringMaterial = () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.seal = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 64, 1, 0, Math.PI * 1.8), ringMaterial());
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 72), ringMaterial());
      this.rings.push(ring);
      this.impactRoot.add(ring);
    }
    this.motes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 72);
    this.motes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.motes.frustumCulled = false;
    this.root.add(this.head, this.seal, this.impactRoot, this.motes);
    this.root.traverse(part => { part.raycast = () => {}; });
    this.start(scene, from, to, spell, consume, startedAt, onImpact);
  }

  start(scene: THREE.Scene, from: THREE.Vector3, to: THREE.Vector3, spell: LoganSpell, consume: boolean,
    startedAt: number, onImpact: () => void) {
    this.spell = spell;
    this.startedAt = startedAt;
    this.onImpact = onImpact;
    this.impacted = false;
    this.from.copy(from);
    this.to.copy(to);
    this.flight = spell === 'mana-blast' ? 540 : 420;
    this.size = (spell === 'mana-blast' ? 0.36 : 0.21) * (consume ? 1.3 : 1);
    this.axis.subVectors(to, from).normalize();
    if (this.axis.lengthSq() < 0.001) this.axis.set(0, 0, 1);
    this.side.crossVectors(this.axis, new THREE.Vector3(0, 1, 0));
    if (this.side.lengthSq() < 0.001) this.side.set(1, 0, 0);
    this.side.normalize();
    this.up.crossVectors(this.side, this.axis).normalize();
    const color = spell === 'arcane-bolt' ? 0x9854ff : spell === 'mana-barrage' ? 0x696bff : 0x26bfff;
    const pale = spell === 'arcane-bolt' ? 0xf2caff : 0xbaffff;
    this.energy.uniforms.tint.value.setHex(color);
    this.shell.scale.setScalar(this.size * 1.9);
    this.core.scale.setScalar(this.size * 0.6);
    this.core.material.color.setHex(pale);
    this.motes.material.color.setHex(pale);
    this.head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.axis);
    this.seal.position.copy(from);
    this.seal.material.color.setHex(color);
    this.rings.forEach((ring, i) => {
      ring.material.color.setHex(color);
      if (i === 0) ring.rotation.set(-Math.PI / 2, 0, 0);
      else { ring.quaternion.copy(this.head.quaternion); ring.rotateY((i - 1) * 0.7); }
    });
    this.impactRoot.position.copy(to);
    this.root.name = spell === 'arcane-bolt' ? 'ArcaneBoltCast' : spell === 'mana-barrage' ? 'ManaBarrageCast' : 'ManaBlastCast';
    scene.add(this.root);
    this.update(startedAt);
  }

  update(time: number): boolean {
    if (this.disposed || !this.root.parent) return false;
    const age = Math.max(0, time - this.startedAt);
    const progress = THREE.MathUtils.clamp((age - this.charge) / this.flight, 0, 1);
    const burst = Math.max(0, age - this.charge - this.flight) / 1000;
    const hit = age >= this.charge + this.flight;
    if (burst >= 0.85) {
      if (!this.impacted) { this.impacted = true; this.onImpact?.(); }
      this.stop(); return false;
    }
    this.energy.uniforms.time.value = age / 1000;
    this.energy.uniforms.alpha.value = hit ? Math.max(0, 1 - burst * 7) : Math.min(1, age / this.charge);
    this.head.position.lerpVectors(this.from, this.to, progress);
    this.head.scale.setScalar(hit ? 1 + burst * 9 : 0.35 + Math.min(1, age / this.charge) * 0.65);
    if (this.spell !== 'mana-blast') this.head.scale.z *= hit ? 1 : 1.8;
    this.core.visible = !hit;
    this.core.rotation.set(age * 0.006, age * 0.009, 0);
    this.seal.scale.setScalar(this.size * (1.7 + Math.min(1, age / this.charge) * 1.4));
    this.seal.quaternion.copy(this.head.quaternion);
    this.seal.rotateZ(age * 0.004);
    this.seal.material.opacity = Math.max(0, 1 - Math.max(0, age - this.charge) / 240) * Math.min(1, age / 100) * 0.7;
    this.impactRoot.visible = hit;
    this.rings.forEach((ring, i) => {
      const t = Math.max(0, burst - i * 0.065);
      ring.scale.setScalar(this.size + t * (this.spell === 'mana-blast' ? 3.8 : 2.7));
      ring.material.opacity = burst < i * 0.065 ? 0 : Math.max(0, 1 - t / 0.65) ** 2 * 0.8;
    });
    for (let i = 0; i < this.motes.count; i++) {
      const f = i / this.motes.count;
      let scale: number;
      if (hit) {
        const y = 1 - 2 * (i + 0.5) / this.motes.count;
        const r = Math.sqrt(1 - y * y);
        const angle = i * 2.399963;
        const spread = this.size + burst * (1.5 + (i % 7) * 0.28);
        this.point.set(Math.cos(angle) * r, y, Math.sin(angle) * r).multiplyScalar(spread).add(this.to);
        this.point.y -= burst * burst * 0.7;
        scale = (0.025 + (i % 3) * 0.009) * Math.max(0, 1 - burst / 0.85);
      } else {
        const tail = Math.max(0, progress - f * 0.48);
        this.point.lerpVectors(this.from, this.to, tail);
        const angle = f * Math.PI * 8 - age * 0.014 + (i % 2) * Math.PI;
        const radius = this.size * (this.spell === 'mana-blast' ? 1.3 : 0.75) * (1 - f * 0.6);
        this.point.addScaledVector(this.side, Math.cos(angle) * radius).addScaledVector(this.up, Math.sin(angle) * radius);
        scale = (0.02 + 0.028 * (1 - f)) * Math.min(1, age / this.charge);
      }
      this.dummy.position.copy(this.point);
      this.dummy.rotation.set(i + age * 0.003, i * 2, age * 0.005);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.motes.setMatrixAt(i, this.dummy.matrix);
    }
    this.motes.instanceMatrix.needsUpdate = true;
    // Run after placing the flash so damage and destruction share its hit frame.
    if (hit && !this.impacted) { this.impacted = true; this.onImpact?.(); }
    return true;
  }

  stop() {
    this.root.removeFromParent();
    this.onImpact = undefined;
    if (!this.reusable) this.dispose();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.onImpact = undefined;
    this.root.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      part.geometry.dispose();
      (Array.isArray(part.material) ? part.material : [part.material]).forEach(material => material.dispose());
    });
    this.motes.dispose();
  }
}
