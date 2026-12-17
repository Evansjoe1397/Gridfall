import * as THREE from 'three';

export type LoganSpell = 'arcane-bolt' | 'mana-blast' | 'mana-barrage' | 'grimoire-cleanse' | 'snowball-effect';
export function isLoganSpell(cardId?: string): cardId is LoganSpell {
  return cardId === 'arcane-bolt' || cardId === 'mana-blast' || cardId === 'mana-barrage' || cardId === 'grimoire-cleanse' || cardId === 'snowball-effect';
}

const barrageIntervalMs = 300;

/** Schedule the whole volley on one clock. Only real combat events release damage. */
export function startLoganBoltSequence(spell: LoganSpell, bonusHit: boolean,
  spawn: (hit: () => void, shot: number) => void, impact: (index: number, last: boolean) => void) {
  const count = spell === 'mana-barrage' && bonusHit ? 2 : 1;
  const arrived = new Array<boolean>(count).fill(false);
  let next = 0;
  for (let shot = 0; shot < count; shot++) {
    spawn(() => {
      // The visual list updates backwards, so a skipped frame can report the last shot first.
      arrived[shot] = true;
      while (arrived[next]) {
        const index = next++;
        impact(index, index === count - 1);
      }
    }, shot);
  }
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
  private charge = 0;
  private shot = 0;
  private readonly previous = new THREE.Vector3();
  private readonly segment = new THREE.Vector3();
  private readonly forward = new THREE.Vector3(0, 0, 1);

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
    startedAt: number, onImpact: () => void, shot = 0) {
    this.spell = spell;
    this.shot = shot;
    this.startedAt = startedAt + shot * barrageIntervalMs;
    this.onImpact = onImpact;
    this.impacted = false;
    this.from.copy(from);
    this.to.copy(to);
    this.charge = spell === 'mana-blast' ? 145 : spell === 'mana-barrage' ? 55 : 75;
    this.flight = spell === 'mana-blast' ? 245 : spell === 'mana-barrage' ? 285 : 195;
    this.size = (spell === 'mana-blast' ? 0.36 : spell === 'mana-barrage' ? 0.24 : 0.21) * (consume ? 1.3 : 1);
    this.axis.subVectors(to, from).normalize();
    if (this.axis.lengthSq() < 0.001) this.axis.set(0, 0, 1);
    this.side.crossVectors(this.axis, new THREE.Vector3(0, 1, 0));
    if (this.side.lengthSq() < 0.001) this.side.set(1, 0, 0);
    this.side.normalize();
    this.up.crossVectors(this.side, this.axis).normalize();
    const color = spell === 'arcane-bolt' ? 0xc34bff : spell === 'mana-barrage' ? 0x7853ff : 0x16caff;
    const pale = spell === 'arcane-bolt' ? 0xf2caff : 0xbaffff;
    this.energy.uniforms.tint.value.setHex(color);
    this.shell.scale.setScalar(this.size * 1.9);
    this.core.scale.setScalar(this.size * 0.6);
    this.core.material.color.setHex(pale);
    this.motes.material.color.setHex(pale);
    this.head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.axis);
    this.seal.position.copy(from);
    this.seal.visible = spell !== 'arcane-bolt';
    this.seal.material.color.setHex(color);
    this.rings.forEach((ring, i) => {
      ring.material.color.setHex(spell === 'mana-barrage' && i === 1 ? 0xd5baff : color);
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
    this.root.visible = time >= this.startedAt;
    if (!this.root.visible) return true;
    const age = time - this.startedAt;
    const progress = THREE.MathUtils.clamp((age - this.charge) / this.flight, 0, 1);
    const burst = Math.max(0, age - this.charge - this.flight) / 1000;
    const hit = age >= this.charge + this.flight;
    if (burst >= (this.spell === 'mana-barrage' ? 0.42 : 0.85)) {
      if (!this.impacted) { this.impacted = true; this.onImpact?.(); }
      this.stop(); return false;
    }
    const bolt = this.spell === 'arcane-bolt';
    const blast = this.spell === 'mana-blast';
    const barrage = this.spell === 'mana-barrage';
    const charge = Math.min(1, age / this.charge);
    const pulse = Math.min(1, burst / (barrage ? 0.30 : 0.44));
    this.energy.uniforms.time.value = age / 1000;
    this.energy.uniforms.alpha.value = hit ? (1 - pulse) ** 2 : charge;
    this.head.position.lerpVectors(this.from, this.to, progress);
    this.core.visible = !hit;
    this.core.material.opacity = charge;
    if (barrage) {
      // Alternate shallow arcs, converging at the target.
      const bend = Math.sin(progress * Math.PI) * Math.min(0.42, this.from.distanceTo(this.to) * 0.18);
      this.head.position.addScaledVector(this.side, this.shot === 0 ? bend : -bend)
        .addScaledVector(this.up, bend * 0.35);
      const radius = hit ? (1 - pulse) * 1.65 : charge * (0.78 + 0.14 * Math.sin(progress * Math.PI));
      this.head.scale.set(radius, radius, radius * (hit ? 1 : 1.25));
    } else if (blast) {
      // A widening pressure front, thin along the direction of travel.
      const radius = hit ? 1.25 + pulse * 1.8 : charge * (0.42 + progress * 0.83);
      this.head.scale.set(radius, radius, hit ? radius * 0.65 : charge * 0.34);
    } else {
      this.head.scale.set(0.56 * charge, 0.56 * charge, hit ? 0.6 : 1.1 * charge);
    }
    this.seal.scale.setScalar(this.size * (blast ? 2.4 - charge : 0.6 + charge + progress * 1.6));
    this.seal.quaternion.copy(this.head.quaternion);
    this.seal.rotateZ(age * 0.009);
    this.seal.material.opacity = Math.max(0, 1 - progress * 3) * charge * 0.85;
    this.impactRoot.visible = hit || blast;
    this.impactRoot.position.copy(this.head.position);
    this.rings.forEach((ring, i) => {
      ring.visible = !bolt;
      if (blast) {
        ring.quaternion.copy(this.head.quaternion);
        if (hit && i === 0) ring.rotation.set(-Math.PI / 2, 0, 0);
        ring.position.copy(this.axis).multiplyScalar(-i * 0.13 * charge);
        ring.scale.setScalar(this.size * charge * (0.8 + progress * 1.55 - i * 0.36 + pulse * 4));
        ring.material.opacity = (1 - pulse) ** 2 * (0.85 - i * 0.2);
      } else {
        ring.position.setScalar(0);
        ring.scale.setScalar(this.size * (4 - i * 0.65) * (1 - pulse) ** 1.5);
        ring.material.opacity = 1 - pulse;
      }
    });
    this.motes.visible = hit || !blast;
    if (!hit && bolt) this.drawArc(progress, age);
    else if (this.motes.visible) this.drawSparks(hit, barrage, blast, burst, charge, age);
    this.motes.instanceMatrix.needsUpdate = true;
    // Run after placing the flash so damage and destruction share its hit frame.
    if (hit && !this.impacted) { this.impacted = true; this.onImpact?.(); }
    return true;
  }

  // Two flickering paths made of overlapping, tapered segments.
  private drawArc(progress: number, age: number) {
    const steps = this.motes.count / 2;
    const length = Math.min(progress * this.from.distanceTo(this.to), 2.4);
    for (let i = 0; i < this.motes.count; i++) {
      if (i % steps === 0) this.previous.copy(this.head.position);
      const t = (i % steps + 1) / steps;
      const jitter = Math.sin(t * Math.PI) * Math.min(this.size, length * 0.13) * (i < steps ? 0.36 : 0.85);
      const phase = i * 1.65 + Math.floor(age / 42);
      this.point.copy(this.head.position).addScaledVector(this.axis, -length * t)
        .addScaledVector(this.side, Math.sin(phase) * jitter)
        .addScaledVector(this.up, Math.cos(phase * 0.74) * jitter);
      this.segment.subVectors(this.point, this.previous);
      const width = this.size * (1 - t * 0.85) * (i < steps ? 0.14 : 0.06);
      this.dummy.position.lerpVectors(this.previous, this.point, 0.5);
      this.dummy.scale.set(width, width, this.segment.length() * 0.85);
      this.dummy.quaternion.setFromUnitVectors(this.forward, this.segment.normalize());
      this.dummy.updateMatrix();
      this.motes.setMatrixAt(i, this.dummy.matrix);
      this.previous.copy(this.point);
    }
  }

  private drawSparks(hit: boolean, barrage: boolean, blast: boolean, burst: number, charge: number, age: number) {
    const t = Math.min(1, burst / (barrage ? 0.42 : 0.85));
    for (let i = 0; i < this.motes.count; i++) {
      const y = 1 - 2 * (i + 0.5) / this.motes.count;
      const radius = Math.sqrt(1 - y * y);
      const angle = i * 2.399963 + (barrage ? age * 0.008 : 0);
      this.segment.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      const scatter = 0.55 + (i % 7) * 0.12;
      if (barrage) {
        // A tight puff in flight, then an inward snap and rising wisps.
        const collapse = Math.max(0, 1 - t * 2.4);
        const spread = hit ? scatter * (0.12 + collapse ** 2 * 0.72) : this.size * charge * scatter;
        this.dummy.position.copy(this.head.position).addScaledVector(this.segment, spread);
        this.dummy.position.y += t * t * scatter * 1.45;
        this.segment.y += t * 3;
      } else {
        const spread = this.size + (1 - (1 - t) ** 4) * scatter * (blast ? 1.55 : 0.85);
        this.dummy.position.copy(this.to).addScaledVector(this.segment, spread);
        this.dummy.position.y -= t * t * 0.45;
      }
      const size = (0.013 + (i % 3) * 0.008) * (1 - t) * charge;
      this.dummy.quaternion.setFromUnitVectors(this.forward, this.segment.normalize());
      this.dummy.scale.set(size, size, size * (hit ? (blast ? 3 : 7) : 1.5));
      this.dummy.updateMatrix();
      this.motes.setMatrixAt(i, this.dummy.matrix);
    }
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
