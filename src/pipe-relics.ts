import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Ground = (x: number, z: number) => number;
const wood = 0x714931;
const iron = 0x44332b;
const rust = 0x85482c;
const bone = 0xd8bf91;

// Bake the stationary pieces together in arena coordinates.
function batch() {
  const parts: THREE.BufferGeometry[] = [];
  const frame = new THREE.Matrix4();
  const color = new THREE.Color();
  function place(x: number, y: number, z: number, yaw: number, lean = 0) {
    frame.makeRotationFromEuler(new THREE.Euler(lean, yaw, 0, 'YXZ')).setPosition(x, y, z);
  }
  function add(shape: THREE.BufferGeometry, tint: number, x: number, y: number, z: number) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.deleteAttribute('uv');
    g.translate(x, y, z).applyMatrix4(frame);
    const colors = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    color.setHex(tint);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, color.r, color.g, color.b);
    g.setAttribute('color', colors);
    parts.push(g);
  }
  function finish() {
    const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: .88, side: THREE.DoubleSide,
    }));
    mesh.name = 'AbandonedWaterworks';
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { place, add, finish };
}

type Batch = ReturnType<typeof batch>;
function brokenWheel({ place, add }: Batch, ground: Ground) {
  const y = ground(-5.4, -13.6) + 1.49;
  place(-5.4, y, -13.6, .54, -.17);
  for (const z of [-.49, .49]) {
    for (let i = 0; i < 20; i++) {
      if (i >= 2 && i <= 4) continue;
      const a = i * Math.PI / 10;
      const c = Math.cos(a), s = Math.sin(a);
      add(new THREE.BoxGeometry(.21, .684, .17).rotateZ(a), i % 3 ? wood : 0x916343, 2.12*c, 2.12*s, z);
      add(new THREE.CylinderGeometry(.049,.049,.21,6).rotateX(Math.PI/2), iron, 2.12*c, 2.12*s, z);
      if (i % 2 === 0) add(new THREE.BoxGeometry(1.95,.15,.13).rotateZ(a), wood, 1.1*c, 1.1*s, z);
      if (z > 0 && i !== 7 && i !== 19) {
        add(new THREE.BoxGeometry(.43,.11,1.31).rotateZ(a + .1), i % 2 ? 0x875738 : wood, 2.24*c, 2.24*s, 0);
      }
    }
    add(new THREE.CylinderGeometry(.41,.41,.26,12).rotateX(Math.PI/2), wood, 0, 0, z);
    add(new THREE.TorusGeometry(.36,.055,6,16), rust, 0, 0, z * 1.26);
  }
  add(new THREE.CylinderGeometry(.18,.21,3.55,12).rotateX(Math.PI/2), iron, 0, 0, 0);
  for (const side of [-1,1]) {
    add(new THREE.BoxGeometry(.32,3.1,.38).rotateZ(.27 * side), wood, side * .4, -1.23, -1.1);
  }
  // Splintered ends and a dislodged paddle beside the half-buried rim.
  add(new THREE.BoxGeometry(.82,.14,.12).rotateZ(.77), 0x996c49, .49,.48,.48);
  place(-3.1, ground(-3.1,-13.1) + .04, -13.1, .9);
  add(new THREE.BoxGeometry(1.29,.17,.42), wood, 0,0,0);
}

function abandonedLine({ place, add }: Batch, ground: Ground, x: number, z: number, yaw: number) {
  const height = ground(x,z);
  place(x, height + .33, z, yaw, -.19);
  // The cut end faces local +Z, the far end disappears into the dune.
  for (let i = 0; i < 3; i++) {
    add(new THREE.CylinderGeometry(.44,.45,2.1,20,1,true).rotateX(Math.PI/2), i === 1 ? iron : 0x643e2a, 0,0,-1.05 - 2.1*i);
    add(new THREE.TorusGeometry(.47,.077,7,20), rust, 0,0,-2.1*i);
  }
  add(new THREE.CircleGeometry(.443,20), 0x170f0b, 0,0,-.38);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    add(new THREE.CylinderGeometry(.045,.045,.09,6).rotateX(Math.PI/2), iron, .47*Math.cos(a),.47*Math.sin(a),.067);
  }
}

function remains({ place, add }: Batch, ground: Ground, x: number, z: number, yaw: number) {
  const oval = (a: number,b: number,c: number) => new THREE.SphereGeometry(1,12,8).scale(a,b,c);
  place(x, ground(x,z) + .12, z, yaw, .13);
  add(oval(.35,.25,.36), bone, 0,.048,0);
  add(new THREE.CylinderGeometry(.24,.125,.56,8).rotateX(-Math.PI/2), bone, 0,.02,.4);
  for (const s of [-1,1]) {
    add(oval(.108,.083,.105), 0x423223, s*.244,.173,.162);
    add(oval(.037,.022,.11), 0x6a523b, s*.057,.144,.51);
    // Curved, tapering horns.
    const path = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s*.23,.08,-.08),
      new THREE.Vector3(s*.85,.14,-.12), new THREE.Vector3(s*.91,.42,-.57));
    for (let i=0; i<8; i++) {
      const a = path.getPoint(i/8), b = path.getPoint((i+1)/8);
      const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), b.clone().sub(a).normalize());
      const horn = new THREE.CylinderGeometry((8-i)*.014,(9-i)*.014,a.distanceTo(b)+.01,8);
      a.lerp(b,.5);
      add(horn.applyQuaternion(turn), i<3 ? 0x8c704a : 0xb69b6b, a.x,a.y,a.z);
    }
  }
  for (let i=0; i<3; i++) {
    const bx = x + 1.25 + .46*i, bz = z + Math.sin(i*3.4) + .4*i;
    place(bx,ground(bx,bz)+.037,bz,yaw + i*1.7);
    add(new THREE.CylinderGeometry(.042,.057,.69,7).rotateX(Math.PI/2), bone,0,0,0);
    for (const end of [-1,1]) for (const s of [-1,1]) add(oval(.056,.076,.083),bone,s*.042,0,end*.33);
  }
}

function banner({ place, add }: Batch, ground: Ground, time: { value: number }, x: number, z: number, yaw: number, color: number) {
  const top = ground(x,z) + 3.47;
  place(x,top,z,yaw);
  add(new THREE.CylinderGeometry(.063,.105,4.2,8),wood,-.86,-1.75,0);
  add(new THREE.CylinderGeometry(.053,.06,2.24,8).rotateZ(Math.PI/2),wood,0,0,0);
  add(new THREE.CylinderGeometry(.093,.093,.25,8),iron,-.86,0,0);
  const g = new THREE.PlaneGeometry(1.44,2.15,32,18);
  const pos = g.attributes.position;
  for (let i=0; i<pos.count; i++) {
    const u = g.attributes.uv.getX(i), drop = 1 - g.attributes.uv.getY(i);
    const tear = .13 * Math.sin(17*u) + .23 * Math.abs(Math.sin(46*u)) + (u>.68 && u<.74 ? .52 : 0);
    pos.setXYZ(i,pos.getX(i),-2.15*drop + tear*drop**5,.045*Math.sin(u*19));
  }
  g.computeVertexNormals();
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
  cloth.onBeforeCompile = shader => {
    shader.uniforms.windTime = time;
    shader.vertexShader = 'uniform float windTime; varying vec2 weave;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      weave = uv;
      float hanging = 1. - uv.y;
      float wave = windTime * 2.7 + 4.1 * uv.y + 2. * uv.x + modelMatrix[3].x;
      transformed.x += hanging * (.34 + .14 * sin(wave));
      transformed.z += hanging * (.33 * sin(wave) + .11 * sin(2.4 * wave + 7. * uv.x));
      transformed.y += hanging * .092 * sin(wave + 1.57);
    `);
    shader.fragmentShader = 'varying vec2 weave;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float hem = 1. - smoothstep(.01,.021,abs(weave.y-.22));
      float diamond = abs(abs(weave.x-.5) + 1.4*abs(weave.y-.62) - .245);
      float dye = max(hem, 1. - smoothstep(.02,.038,diamond));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.69,.46,.24),.56*dye);
      diffuseColor.rgb += vec3(.11,.077,.046) * (1.-weave.y);
    `);
  };
  const mesh = new THREE.Mesh(g,cloth);
  mesh.name = 'FadedBanner';
  mesh.position.set(x,top,z);
  mesh.rotation.y = yaw;
  mesh.receiveShadow = true;
  return mesh;
}

export function createPipeRelics(ground: Ground, time: { value: number }) {
  const pieces = batch();
  brokenWheel(pieces,ground);
  abandonedLine(pieces,ground,12.1,-3.3,-2.57);
  abandonedLine(pieces,ground,-12.7,7.3,1.97);
  remains(pieces,ground,9.7,10.6,-.6);
  remains(pieces,ground,-12.3,-3.6,1.2);
  const group = new THREE.Group();
  group.name = 'PipeRelics';
  group.add(banner(pieces,ground,time,-11.2,-9.6,.64,0x96432e),
    banner(pieces,ground,time,12.4,4.3,-.95,0x42645c), pieces.finish());
  return group;
}
