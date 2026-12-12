import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const iron = 0x384043;
const brass = 0xd79c50;
const recess = 0x171b1e;

// Batch the fixed metalwork separately from moving parts and indicator lights.
function casting() {
  const parts: THREE.BufferGeometry[] = [];
  function add(shape: THREE.BufferGeometry, color: number, y: number, x = 0, z = 0) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    const colors = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
    const tint = new THREE.Color(color);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    geometry.setAttribute('color', colors);
    parts.push(geometry.translate(x, y, z));
  }
  function disk(radius: number, height: number, y: number, color: number, sides = 32) {
    add(new THREE.CylinderGeometry(radius, radius, height, sides), color, y);
  }
  function ring(radius: number, thickness: number, y: number, color: number) {
    add(new THREE.TorusGeometry(radius, thickness, 8, 40).rotateX(-Math.PI / 2), color, y);
  }
  function finish() {
    const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: .48, metalness: .38,
    }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { add, disk, ring, finish };
}

export function createPipeValve() {
  const body = casting();
  body.disk(.35, .36, .44, iron, 12);
  body.disk(.39, .09, .6, brass, 12);
  body.disk(.24, .12, .7, recess);
  body.disk(.105, .31, .87, brass, 8);
  const base = body.finish();
  const rim = casting();
  rim.ring(.68, .082, 0, 0xb64c2c);
  for (let i = 0; i < 3; i++) {
    rim.add(new THREE.BoxGeometry(1.33, .08, .095).rotateY(i * Math.PI / 3), 0x92391f, 0);
  }
  rim.disk(.19, .16, 0, iron);
  rim.disk(.115, .09, .1, brass, 6);
  rim.add(new THREE.CylinderGeometry(.076, .055, .23, 10), brass, .14, .68);
  const wheel = rim.finish();
  // Local coordinates keep exposed metal and oxidation fixed to the turning rim.
  wheel.material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 rimPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n rimPoint = position;');
    shader.fragmentShader = `
      varying vec3 rimPoint;
      float patina(vec3 p) {
        return sin(p.x + sin(p.y * 1.7)) * sin(p.z + cos(p.x * .7)) + .4 * cos(p.y + p.z * 1.4);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float fleck = patina(rimPoint * 18.) + .48 * patina(rimPoint * 49.);
      float worn = smoothstep(.49, .85, fleck + .32 * smoothstep(.67, .76, length(rimPoint.xz)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24,.215,.17), worn);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.135,.035,.009), smoothstep(.47, 1.1, -fleck));
    `);
  };
  wheel.position.y = 1.03;
  base.add(wheel);
  return { base, wheel };
}

export function createPipeButton() {
  const root = new THREE.Group();
  root.name = 'Flood Button';
  const base = casting();
  base.disk(.7, .12, .06, recess, 12);
  base.disk(.64, .18, .19, iron, 12);
  base.disk(.68, .075, .29, brass, 12);
  base.disk(.64, .07, .35, iron, 12);
  base.disk(.47, .04, .39, recess);
  base.ring(.47, .026, .407, brass);
  for (let i = 0; i < 8; i++) {
    const angle = (i + .5) * Math.PI / 4;
    base.add(new THREE.CylinderGeometry(.05, .055, .055, 6), brass, .406,
      .559 * Math.cos(angle), .559 * Math.sin(angle));
  }
  const cap = casting();
  cap.disk(.409, .145, .477, 0xa42021);
  cap.ring(.368, .04, .544, 0xfa4933);
  cap.disk(.37, .05, .56, 0xe43426);
  const drop = new THREE.Shape();
  drop.moveTo(0, .246);
  drop.bezierCurveTo(.046, .14, .16, .055, .16, -.053);
  drop.bezierCurveTo(.16, -.267, -.16, -.267, -.16, -.053);
  drop.bezierCurveTo(-.16, .055, -.046, .14, 0, .246);
  cap.add(new THREE.ShapeGeometry(drop).rotateX(-Math.PI / 2), 0xffedbf, .59);
  const plunger = cap.finish();
  plunger.name = 'FloodPlunger';
  root.add(base.finish(), plunger);
  for (const zone of [1, 2]) {
    const arc = new THREE.TorusGeometry(.557, .038, 8, 16, .54);
    arc.rotateZ((zone === 1 ? -1 : 1) * Math.PI / 2 - .27).rotateX(-Math.PI / 2);
    const light = new THREE.Mesh(arc, new THREE.MeshBasicMaterial({ color: 0x173537 }));
    light.position.y = .397;
    light.name = 'WaterLevel' + zone;
    root.add(light);
  }
  return root;
}
