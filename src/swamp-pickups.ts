import * as THREE from 'three';
import type { Cell, ObjectPushAnimation, SwampPickup, SwampReward } from '../shared/game.ts';

// A double-sided card back with a bright rim and a four-point star.
export function rewardCard(reward: SwampReward) {
  const trap = reward === 'trap';
  const special = reward === 'special';
  const rim = new THREE.Color(trap ? 0xff303c : special ? 0xc075ff : 0xffdb83);
  const face = new THREE.Color(trap ? 0x620913 : special ? 0x58228e : 0x185155);
  const vertices: number[] = [], colors: number[] = [];
  function panel(w: number, h: number, depth: number, color: THREE.Color, y = 0) {
    vertices.push(-w,y-h,depth, w,y-h,depth, w,y+h,depth, -w,y-h,depth, w,y+h,depth, -w,y+h,depth);
    for (let i=0;i<6;i++) colors.push(color.r,color.g,color.b);
  }
  panel(.35,.5,0,rim);
  panel(.29,.44,.004,face);
  if (trap) {
    const ink = new THREE.Color(0xffddd0);
    panel(.048,.155,.009,ink,.11);
    panel(.052,.052,.009,ink,-.21);
  } else for (const x of [-1,1]) for (const y of [-1,1]) {
    vertices.push(x*.21,0,.009, x*.072,y*.084,.009, 0,0,.009,
      0,0,.009, x*.072,y*.084,.009, 0,y*.33,.009);
    for (let i=0;i<6;i++) colors.push(rim.r,rim.g,rim.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const mesh = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide, vertexColors: true, toneMapped: false,
  }));
  mesh.name = 'SwampRewardCard';
  return mesh;
}

export class SwampPickups {
  private readonly cards = new Map<string, ReturnType<typeof rewardCard>>();
  private readonly pending = new Map<string, { boxId: string; queuedAt: number }>();
  private readonly bursts: { mesh: THREE.Points; startedAt: number }[] = [];
  private time = 0;

  sync(scene: THREE.Scene, drops: SwampPickup[], world: (cell: Cell) => THREE.Vector3, events: readonly ObjectPushAnimation[] = []) {
    const crushedBy = new Map<string, string>();
    for (const event of events) for (const id of event.swampCardCrushIds ?? []) crushedBy.set(id, event.objectId);
    for (const [id, card] of this.cards) {
      if (drops.some(drop => drop.id === id && drop.reward === card.userData.reward)) {
        this.pending.delete(id);
        continue;
      }
      const boxId = crushedBy.get(id);
      if (boxId && !this.pending.has(id)) this.pending.set(id, { boxId, queuedAt: this.time });
      if (!boxId) this.removeCard(id, card);
    }
    for (const drop of drops) {
      let card = this.cards.get(drop.id);
      if (!card) {
        card = rewardCard(drop.reward);
        card.userData.reward = drop.reward;
        this.cards.set(drop.id,card);
        scene.add(card);
      }
      card.position.copy(world(drop.position));
      card.userData.ground = card.position.y;
      card.position.y += .55;
    }
  }

  private removeCard(id: string, card: ReturnType<typeof rewardCard>) {
    card.removeFromParent();
    card.geometry.dispose();
    card.material.dispose();
    this.cards.delete(id);
    this.pending.delete(id);
  }

  update(t: number, boxes?: ReadonlyMap<string, THREE.Group>, moving?: ReadonlyMap<string, { parachute?: boolean }>) {
    this.time = t;
    for (const [id, card] of this.cards) {
      card.position.y = card.userData.ground + .55 + .09*Math.sin(t*2.7);
      card.rotation.set(-1.04,0,t*.65);
      const crush = this.pending.get(id);
      if (!crush || !boxes) continue;
      const box = boxes.get(crush.boxId);
      const animation = moving?.get(crush.boxId);
      const near = box && Math.hypot(box.position.x - card.position.x, box.position.z - card.position.z) < .7;
      const landed = !animation?.parachute || (box && box.position.y < card.userData.ground + .18);
      if (!(near && landed) && (animation || t - crush.queuedAt < .25) && t - crush.queuedAt < 5) continue;

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3));
      const color = new THREE.Color().fromBufferAttribute(card.geometry.attributes.color, 0);
      const mesh = new THREE.Points(geometry, new THREE.PointsMaterial({
        color, size: .13, transparent: true, depthWrite: false, toneMapped: false,
      }));
      mesh.name = 'SwampCardFragments';
      mesh.frustumCulled = false;
      mesh.position.copy(card.position);
      card.parent?.add(mesh);
      this.bursts.push({ mesh, startedAt: t });
      this.removeCard(id, card);
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const { mesh, startedAt } = this.bursts[i];
      const age = (t - startedAt) / .32;
      const material = mesh.material as THREE.PointsMaterial;
      if (age >= 1) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        material.dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      const points = mesh.geometry.attributes.position;
      for (let j = 0; j < points.count; j++) {
        const angle = j * 2.4;
        const radius = (.14 + age * .66) * (1 - (j % 3) * .14);
        points.setXYZ(j, Math.cos(angle) * radius, age * (.7 - age) * (.8 + (j % 3) * .25), Math.sin(angle) * radius);
      }
      points.needsUpdate = true;
      material.opacity = 1 - age;
    }
  }
}
