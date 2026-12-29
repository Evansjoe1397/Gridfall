import * as THREE from 'three';

export class CombatVisualPool<T> {
  private readonly visuals: T[] = [];

  constructor(private readonly create: () => T, private readonly root: (visual: T) => THREE.Object3D,
    private readonly capacity = Infinity) {}

  acquire(): T {
    return this.visuals.find(visual => !this.root(visual).parent) ?? this.add();
  }

  reserve(count: number) {
    while (this.visuals.length < Math.min(count, this.capacity)) this.add();
    return this.visuals.map(this.root).filter(root => !root.parent);
  }

  /** Excess overlapping casts still run, but the caller must dispose them on release. */
  retains(visual: T) { return this.visuals.includes(visual); }

  private add(): T {
    const visual = this.create();
    if (this.visuals.length < this.capacity) this.visuals.push(visual);
    return visual;
  }
}

/** Mount the actual cast resources for one hidden draw, without advancing timelines or adding lights. */
export async function withCombatVisualsForWarmup(scene: THREE.Scene, roots: THREE.Object3D[], warm: () => Promise<void>) {
  const restore: Array<() => void> = [];
  try {
    for (const root of roots) {
      if (root.parent) continue;
      root.traverse(part => {
        const { visible, frustumCulled } = part;
        restore.push(() => { part.visible = visible; part.frustumCulled = frustumCulled; });
        part.visible = !(part instanceof THREE.Light);
        part.frustumCulled = false;
      });
      scene.add(root);
      restore.push(() => root.removeFromParent());
    }
    await warm();
  } finally {
    for (const reset of restore.reverse()) reset();
  }
}
