import * as THREE from 'three';

// These two flat brick courses were sampled on pipe-perimeter.glb in arena units.
const ledges = [
  { x: -2.69, z: -8.31, run: .28, skin: 0x94a447, period: 9.3, phase: 1.1 },
  { x: 4.77, z: 8.29, run: .41, skin: 0x59866a, period: 11.7, phase: 7.3 },
];

export function createWallLizards() {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshStandardMaterial({ roughness: .82 }), 64);
  mesh.name = 'PipeWallLizards';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.3, 0), 11);
  mesh.castShadow = mesh.receiveShadow = true;
  const pose = new THREE.Object3D();
  const part = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  const tint = new THREE.Color();
  let index = 0;
  let initialized = false;
  function oval(color: number, x: number, y: number, z: number, length: number, height: number, width: number, yaw = 0) {
    part.position.set(x, y, z);
    part.scale.set(length, height, width);
    part.rotation.y = yaw;
    part.updateMatrix();
    mesh.setMatrixAt(index, matrix.multiplyMatrices(pose.matrix, part.matrix));
    if (!initialized) mesh.setColorAt(index, tint.setHex(color));
    index++;
  }

  function update(seconds: number) {
    index = 0;
    for (const ledge of ledges) {
      const t = seconds + ledge.phase;
      const lap = Math.floor(t / ledge.period);
      const age = t % ledge.period;
      const dir = lap % 2 ? -1 : 1;
      const turn = THREE.MathUtils.smoothstep(age, .05, .48);
      const progress = THREE.MathUtils.smoothstep(age, .22, 1.18);
      const moving = Math.sin(progress * Math.PI);
      const step = progress * 6 * Math.PI;
      const sway = .026 * moving * Math.sin(step);
      pose.position.set(ledge.x + dir * ledge.run * (2 * progress - 1), 1.197, ledge.z + sway);
      pose.scale.setScalar(.85);
      pose.rotation.y = (lap + turn - 1) * Math.PI + 4 * sway;
      pose.updateMatrix();
      const breathe = .005 * Math.sin(t * 3);
      const lift = .034 * Math.max(0, Math.sin(t * 1.36)) ** 6;
      oval(ledge.skin, 0, .079, 0, .21, .075 + breathe, .096);
      oval(ledge.skin, .206, .10 + lift, -sway, .124, .069, .092);
      oval(0xdac778, .27, .075 + lift, -sway, .072, .031, .07);
      for (const side of [-1, 1]) {
        oval(0x16190f, .241, .14 + lift, side * .071 - sway, .021, .021, .018);
        oval(0xe4c76d, 0, .127 + breathe, side * .057, .157, .012, .012);
        for (const end of [-1, 1]) {
          const stride = side * end * moving * Math.sin(step);
          const foot = .04 * Math.max(0, stride);
          oval(ledge.skin, end * .135, .062 + foot / 2, side * .104, .084, .028, .032, -side * end * .84);
          oval(ledge.skin, end * .155 + .03 * stride, .037 + foot, side * .17, .068, .02, .024, side * end * .63);
          oval(0xd1ae62, end * .128 + .055 * stride, .018 + foot, side * .197, .041, .014, .029);
        }
      }
      let x = -.15, z = 0;
      for (let i = 0; i < 11; i++) {
        const yaw = .55 * Math.sin(t * 1.6 - i * .32) + .42 * moving * Math.sin(step - i * .48);
        const r = .059 - i * .005;
        const dx = -.038 * Math.cos(yaw), dz = .038 * Math.sin(yaw);
        oval(i === 3 || i === 6 ? 0x454728 : ledge.skin, x + dx / 2, r + .014, z + dz / 2, .043, r, r, yaw);
        x += dx;
        z += dz;
      }
    }
    mesh.count = index;
    mesh.instanceMatrix.needsUpdate = true;
    initialized = true;
  }
  update(0);
  return { mesh, update };
}
