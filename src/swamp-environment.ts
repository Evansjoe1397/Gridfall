import * as THREE from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const waterLevel = -.83;
const noise = new ImprovedNoise();
const sample = (x: number, z: number) => noise.noise(x, 7.31, z);
const { smoothstep, lerp } = THREE.MathUtils;

function floodWater(time: { value: number }) {
  // Use the scene's fog and output transform, but keep the sky reflection
  // independent of the bright directional light used to read the board.
  const material = new THREE.MeshBasicMaterial();
  material.onBeforeCompile = shader => {
    shader.uniforms.marshTime = time;
    shader.vertexShader = 'varying vec2 lake;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n lake = position.xz;');
    shader.fragmentShader = `
      varying vec2 lake;
      uniform float marshTime;
      float hashLake(vec2 p) {
        vec3 a = fract(p.xyx * vec3(.1031,.1030,.0973));
        a += dot(a, a.yzx + 33.33);
        return fract((a.x + a.y) * a.z);
      }
      float swell(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(hashLake(i), hashLake(i+vec2(1,0)), f.x),
                   mix(hashLake(i+vec2(0,1)), hashLake(i+1.), f.x), f.y);
      }
      float drops(vec2 p, float t) {
        vec2 cell = floor(p);
        float seed = hashLake(cell);
        float age = fract(t + seed);
        vec2 center = .5 + .32*(vec2(hashLake(cell+floor(t+seed)), seed)-.5);
        float d = length(fract(p)-center) - .29*age;
        float width = max(.009, fwidth(d));
        return (1.-smoothstep(.0,width,abs(d))) * (1.-age) * .009/width;
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      float t = marshTime;
      vec2 wind = vec2(.848,.53);
      vec2 p = vec2(dot(lake,wind),dot(lake,vec2(-wind.y,wind.x)));
      float cloud = swell(p*.17 - vec2(.039*t,0.));
      float ripple = swell(p*vec2(5.,1.3) - vec2(.8*t,0.) + 3.*cloud);
      float glitter = swell(p*vec2(13.,2.7) - vec2(1.6*t,.2*t) + ripple);
      float rings = drops(lake*.71,t*1.17) + drops(p*1.05+7.,t*.82);
      float nearBank = 1.-smoothstep(24.,62.,length(lake));
      float shine = smoothstep(.56,.94,.46*ripple+.54*glitter);
      vec3 deep = vec3(.006,.016,.023);
      vec3 sky = vec3(.055,.105,.142);
      diffuseColor.rgb = mix(deep, sky, cloud*(.27+.45*ripple))
        + nearBank * (shine*cloud*.42 + rings*.86)*vec3(.11,.18,.22);
      float veil = smoothstep(13.,48.,length(lake))*swell(p*.11-vec2(.09*t,0.));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.075,.106,.13),veil);
    `);
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(640, 640).rotateX(-Math.PI / 2), material);
  water.position.y = waterLevel;
  water.name = 'MarshWater';
  return water;
}

export function createSwampEnvironment(boardHalf: number, time: { value: number }) {
  const group = new THREE.Group();
  group.name = 'SwampEnvironment';
  const half = boardHalf + 1.95;
  let seed = 937;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  // The flat bed supports the tiles directly. Only sculpt the banks outside the board.
  function grade(x: number, z: number) {
    const edge = Math.max(Math.abs(x), Math.abs(z)) - half;
    if (edge <= -1.95) return -.12;
    const d = Math.hypot(Math.max(0, Math.abs(x)-half+3), Math.max(0, Math.abs(z)-half+3))-3;
    const drift = sample(.21*x, .21*z);
    const rough = sample(x*.74, z*.74)*.15 + sample(2*x, 2*z)*.055;
    const bank = -.13 + drift*.38 + rough - .98*smoothstep(d + drift*3, 1.4, 6);
    const islands = -1.14 + 1.45*sample(x*.092,z*.092) + drift*.43 + rough;
    const land = lerp(bank, islands, smoothstep(d, 6, 11));
    const road = (1-smoothstep(Math.abs(x), .96, 1.95)) * (1-smoothstep(Math.abs(z)-half, 9, 15));
    return lerp(-.12, lerp(land, -.19 - .046*Math.max(0,edge) + rough*.45, road),
      smoothstep(edge,-1.95,-.48));
  }

  const terrain = new THREE.PlaneGeometry(2, 2, 180, 180).rotateX(-Math.PI/2);
  const position = terrain.attributes.position;
  const colors = new THREE.BufferAttribute(new Float32Array(position.count*3), 3);
  const mud = new THREE.Color(0x51483e), moss = new THREE.Color(0x535636), tint = new THREE.Color();
  const coordinate = (u: number) => u*18 + Math.sign(u)*64*Math.max(0,(Math.abs(u)-.74)/.26)**2;
  for (let i=0; i<position.count; i++) {
    const x = coordinate(position.getX(i)), z = coordinate(position.getZ(i)), y = grade(x,z);
    position.setXYZ(i,x,y,z);
    const cover = smoothstep(sample(x*.48,z*.48)+sample(x*2,z*2)*.38,-.2,.35);
    tint.copy(mud).lerp(moss,cover).multiplyScalar((.54+.54*random())*(.38+.62*smoothstep(y,waterLevel,-.26)));
    colors.setXYZ(i,tint.r,tint.g,tint.b);
  }
  terrain.setAttribute('color', colors);
  terrain.computeVertexNormals();
  const land = new THREE.Mesh(terrain,new THREE.MeshStandardMaterial({vertexColors:true, roughness:.88}));
  land.name = 'MarshBanks';
  land.receiveShadow = true;
  group.add(land, floodWater(time));

  addCemetery(group, half, grade, random, time);
  return group;
}

function addCemetery(group: THREE.Group, half: number, grade: (x:number,z:number)=>number,
  random: ()=>number, time: { value:number }) {
  // One draw per family. Keep each replaceable independently of the terrain.
  const transform = new THREE.Object3D();
  const batches: (()=>void)[] = [];
  function batch(name: string, geometry: THREE.BufferGeometry, material = new THREE.MeshStandardMaterial()) {
    const matrices: THREE.Matrix4[] = [], colors: THREE.Color[] = [];
    batches.push(() => {
      const mesh = new THREE.InstancedMesh(geometry,material,matrices.length);
      mesh.name = name;
      matrices.forEach((matrix,i) => {
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,colors[i]);
      });
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    return (color:number) => {
      transform.updateMatrix();
      matrices.push(transform.matrix.clone());
      colors.push(new THREE.Color(color).multiplyScalar(.69+.45*random()));
    };
  }
  const paving = batch('MarshCauseways',new RoundedBoxGeometry(1,1,1,1,.09));
  for (const sign of [-1,1]) for (let i=0;i<15;i++) for (const lane of [-1,1]) {
    const z = sign*(half-1.42+i*1.03);
    const x = lane*.54 + .12*Math.sin(i*.72) + .11*(random()-.5);
    transform.position.set(x,grade(x,z)-.045,z);
    transform.scale.set(.98+random()*.08,.22,.91+random()*.09);
    transform.rotation.set(.16*(random()-.5),.17*(random()-.5),.12*(random()-.5));
    paving(0x717676);
  }

  const rock = batch('MarshRocks',new THREE.DodecahedronGeometry(.5));
  const stone = batch('MarshGraves',new RoundedBoxGeometry(1,1,1,1,.085));
  const grass = new THREE.MeshStandardMaterial({side:THREE.DoubleSide});
  grass.onBeforeCompile = shader => {
    shader.uniforms.marshTime = time;
    shader.vertexShader = 'uniform float marshTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
      #include <begin_vertex>
      vec2 root = instanceMatrix[3].xz;
      float gust = sin(dot(root,vec2(.848,.53))*1.6-marshTime*3.1);
      transformed.x += position.y*position.y*(.24+.19*gust);
    `);
  };
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,.24,1,0],3));
  blade.computeVertexNormals();
  const reed = batch('MarshReeds',blade,grass);
  for (let i=0;i<2900;i++) {
    const angle = random()*Math.PI*2;
    const distance = half + 1 + random()**1.65*37;
    const x = distance*Math.cos(angle), z = distance*Math.sin(angle);
    const y = grade(x,z);
    if (Math.max(Math.abs(x),Math.abs(z)) < half+.88 || Math.abs(x)<1.55 || y<waterLevel-.17) continue;
    if (i%9===0 && y>waterLevel+.07) {
      const yaw = random()*.85-.42 + (x<0 ? .8 : -.8);
      const h = .84+random()*1.04;
      const tilt = random()*.38-.19;
      function slab(offset:number, width:number, height:number, depth:number) {
        transform.rotation.set(.04,yaw,tilt);
        transform.position.set(0,offset,0).applyQuaternion(transform.quaternion);
        transform.position.add(new THREE.Vector3(x,y-.22,z));
        transform.scale.set(width,height,depth);
        stone(0x626568);
      }
      slab(.16,.91,.36,.51);
      slab(h*.5,.62,h,.25);
      if (random()<.47) {
        slab(h+.21,.16,.66,.15);
        slab(h+.27,.53,.14,.15);
      } else slab(h,.49,.17,.24);
    } else if (i%4===0) {
      const r = .22+random()*.82;
      transform.position.set(x,y,z);
      transform.scale.set(r*1.5,r*.84,r);
      transform.rotation.set(random(),random()*3,random()*.5);
      rock(random()<.36 ? 0x464d35 : 0x414849);
    } else if (y<-.34 || i%5===0) {
      const h = .27+random()*.6;
      for(let j=0;j<11;j++) {
        transform.position.set(x+random()*.42-.21,y-.12,z+random()*.42-.21);
        transform.scale.set(.065+random()*.07,h*(.6+random()*.67),.1);
        transform.rotation.set(random()*.6-.3,random()*Math.PI,random()*1.2-.6);
        reed(random()<.5 ? 0x867548 : 0x646138);
      }
    }
  }

  // Lower foreground trees at grazing angles, regardless of camera azimuth.
  const bark = new THREE.MeshStandardMaterial({flatShading:true});
  bark.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 treeRoot;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `
      vec3 eye = cameraPosition - modelMatrix[3].xyz;
      float front = smoothstep(.5,.88,dot(normalize(eye.xz), normalize(treeRoot)));
      float hide = front*(1.-smoothstep(.24,.62,normalize(eye).y));
      transformed -= inverse(mat3(instanceMatrix)) * vec3(0.,hide*9.,0.);
      #include <project_vertex>
    `);
  };
  const wood = new THREE.CylinderGeometry(.76,1,1,6);
  const roots: number[] = [];
  const limb = batch('MarshTrees',wood,bark);
  const up = new THREE.Vector3(0,1,0);
  for (let i=0;i<45;i++) {
    const a = i*2.4+.42, r = i===0 ? half+4 : 20+random()*34;
    const x = Math.cos(a)*r, z = Math.sin(a)*r, y = grade(x,z);
    if (Math.abs(x)<3 || y<waterLevel-.28) continue;
    const base = new THREE.Vector3(x,y-.28,z);
    function branch(start:THREE.Vector3, angle:number, rise:number, length:number, thickness:number, depth:number) {
      const direction = new THREE.Vector3(Math.cos(angle),rise,Math.sin(angle)).normalize();
      const end = start.clone().addScaledVector(direction,length);
      transform.position.lerpVectors(start,end,.5);
      transform.quaternion.setFromUnitVectors(up,direction);
      transform.scale.set(thickness,length+thickness*.7,thickness);
      roots.push(x,z);
      limb(0x38332e);
      if (depth>0) {
        branch(end,angle+random()*1.9-.95,rise*.71+.19,length*.78,thickness*.71,depth-1);
        branch(end,angle+1.4+random()*2.9,.18+random()*1.25,length*.68,thickness*.56,depth-1);
      }
    }
    branch(base,a,3.8,1.63+random()*.79,.39,5);
    for(let j=0;j<5;j++) branch(base.clone().addScaledVector(up,.58),j*1.26,-.46,1.22,.19,0);
  }
  wood.setAttribute('treeRoot',new THREE.InstancedBufferAttribute(new Float32Array(roots),2));
  batches.forEach(build=>build());
}
