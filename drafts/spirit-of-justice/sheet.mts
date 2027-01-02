// Pictures of Spirit Form as the game draws it, without a browser:
//   GL_HOME=folder-with-gl-and-sharp npx tsx drafts/spirit-of-justice/sheet.mts OUT.png MODEL.glb --shots=view:Clip@seconds[+eyes],... [--size=480x480] [--cols=4] [--john=yes] [--veil=no]
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs'; import { resolveObjectURL } from 'node:buffer';
import * as THREE from 'three'; import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SPIRIT_SCALE, SpiritRig } from '../../src/spiritOfJustice.ts'; import { POPE_SCALE } from '../../src/popeAnimation.ts';
const need = createRequire(process.env.GL_HOME + '/x.cjs'), createGL = need('gl'), sharp = need('sharp');
const arg = (name: string, other: string) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? other;
const [W, H] = arg('size', '480x480').split('x').map(Number), SS = 2, [out, file] = process.argv.slice(2);
(globalThis as any).self = globalThis;
async function load(path: string) {
  const bytes = readFileSync(path), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder as any);
  loader.register((parser: any) => { parser.textureLoader = { load(url: string, ok: (t: THREE.Texture) => void, _: unknown, bad: (e: unknown) => void) { resolveObjectURL(url)!.arrayBuffer().then(b => sharp(Buffer.from(b)).resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).then(({ data, info }: any) => { const t = new THREE.DataTexture(new Uint8Array(data), info.width, info.height); t.generateMipmaps = true; t.needsUpdate = true; ok(t); }).catch(bad); } }; return { name: 'node-textures' }; });
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
}
const canvas = { width: W * SS, height: H * SS, addEventListener() {}, removeEventListener() {}, style: {} } as any;
const gl = createGL(W * SS, H * SS, { antialias: false, alpha: false, preserveDrawingBuffer: true }, { contextType: 'webgl2' });
const renderer = new THREE.WebGLRenderer({ canvas, context: gl }); renderer.shadowMap.enabled = true;
if (arg('tone', 'board') === 'archive') { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; }
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x12161c);
const key = new THREE.DirectionalLight(0xffffff, 2.8); key.position.set(4, 9, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = .02;
scene.add(new THREE.HemisphereLight(0xbde8dc, 0x07100e, 1.6), key);
for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
  const tile = new THREE.Mesh(new THREE.BoxGeometry(1.86, .1, 1.86), new THREE.MeshStandardMaterial({ color: (x + z) & 1 ? 0x2b4a42 : 0x35574d, roughness: .75 }));
  tile.position.set(x * 1.92, -.05, z * 1.92); tile.receiveShadow = true; scene.add(tile);
}
const wall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, .5), new THREE.MeshStandardMaterial({ color: 0x8a5a3a })); wall.position.set(.3, 1.1, -1.92); scene.add(wall);
const asset = await load(file);
const model = asset.scene; model.scale.setScalar(SPIRIT_SCALE);
model.traverse(part => { if (part instanceof THREE.Mesh) { part.castShadow = true; part.frustumCulled = false; } });
scene.add(model);
if (arg('john', 'no') === 'yes') {
  const john = await load('public/models/john-christ-pope.glb'); john.scene.scale.setScalar(POPE_SCALE); john.scene.position.x = 1.92; scene.add(john.scene);
  const mixer = new THREE.AnimationMixer(john.scene); mixer.clipAction(john.animations.find(c => c.name === 'Idle')!).play(); mixer.update(.5);
}
const mixer = new THREE.AnimationMixer(model), rig = new SpiritRig(model, mixer, asset.animations), dead = mixer.clipAction(asset.animations.find(c => c.name === 'Dead')!);
if (arg('veil', 'yes') === 'yes') rig.dress();
const VIEWS: Record<string, [number[], number[]]> = {
  front: [[0, 1.8, 6.6], [0, 1.6, 0]], three: [[3.6, 2.5, 5.2], [0, 1.55, 0]], side: [[6.4, 2, .4], [0, 1.6, 0]], back: [[-2.4, 2.4, -6], [0, 1.6, 0]],
  board: [[5.5, 8.2, 8.6], [0, 1.1, 0]], face: [[.3, 2.66, 2.2], [0, 2.62, 0]], low: [[1.2, .8, 5.6], [0, 1.7, 0]], near: [[.25, 2.72, 1.35], [0, 2.66, 0]], far: [[4.5, 12, 14], [0, 1, 0]], hem: [[1.2, 1.3, 2.8], [0, .7, 0]],
};
const camera = new THREE.PerspectiveCamera(34, W / H, .05, 90), shots = arg('shots', 'front:Idle@1').split(','), cols = Number(arg('cols', String(shots.length))), tiles: any[] = [];
for (const [i, shot] of shots.entries()) {
  const [, view, clip, at, eyes] = /^(\w+):(\w+)@([\d.]+)(\+eyes)?$/.exec(shot)!;
  mixer.stopAllAction(); (rig as any).since = eyes || clip === 'Zeal' ? eyes ? .9 : 0 : Infinity;
  const action = (clip === 'Dead' ? dead : rig.clips[clip]).reset().play(); action.time = Number(at); mixer.update(0);
  rig.show(1); rig.update(clip === 'Zeal' ? Number(at) : 0, clip === 'Dead' ? Number(at) : undefined);
  const [eye, aim] = VIEWS[view]; camera.position.fromArray(eye); camera.lookAt(aim[0], aim[1], aim[2]); renderer.render(scene, camera);
  const px = new Uint8Array(W * SS * H * SS * 4); gl.readPixels(0, 0, W * SS, H * SS, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const label = Buffer.from(`<svg width="${W}" height="24"><text x="8" y="17" font-family="Arial" font-size="14" fill="#fff">${clip.replace('_', ' ')} ${at}s</text></svg>`);
  tiles.push({ input: await sharp(await sharp(Buffer.from(px.buffer), { raw: { width: W * SS, height: H * SS, channels: 4 } }).flip().removeAlpha().png().toBuffer()).resize(W, H).composite([{ input: label, left: 0, top: 0 }]).png().toBuffer(), left: i % cols * W, top: Math.floor(i / cols) * H });
}
await sharp({ create: { width: W * Math.min(cols, tiles.length), height: H * Math.ceil(tiles.length / cols), channels: 3, background: '#000' } }).composite(tiles)[/\.jpg$/.test(out) ? 'jpeg' : 'png']({ quality: 88 }).toFile(out);
console.log(out, tiles.length, 'pictures, gl error', gl.getError()); process.exit(0);
