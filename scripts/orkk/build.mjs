// Rebuild Da Orkk as a wizard without touching his skeleton or skin binding, so he plays the classic model's clips.
//   node scripts/orkk/build.mjs OUTPUT.glb [scholar|professor|archmage|stargazer|runebinder]
// Tools are the ones installed by scripts/optimize-runtime-assets.mjs; set BLENDER if it is not in the default folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const [output, draft = 'scholar'] = process.argv.slice(2);
const source = path.join(here, '../../public/models/da-orkh-optimized-skill03.glb');
if (!output) throw new Error('Usage: node scripts/orkk/build.mjs OUTPUT.glb [DRAFT]');
const tools = path.resolve('output/performance-tools/node_modules');
const requireTool = createRequire(path.join(tools, '..', 'package.json'));
const load = file => import(pathToFileURL(path.join(tools, file)));
const { default: sharp } = await import(pathToFileURL(requireTool.resolve('sharp')));
const { MeshoptDecoder, MeshoptEncoder } = await import(pathToFileURL(requireTool.resolve('meshoptimizer')));
const { NodeIO } = await load('@gltf-transform/core/dist/index.js');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions/dist/index.js');
const { prune, dedup, reorder } = await load('@gltf-transform/functions/dist/index.js');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const document = await io.read(source);
const root = document.getRoot();
const node = name => root.listNodes().find(item => item.getName() === name);
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'orkk-'));
process.on('exit', () => fs.rmSync(work, { recursive: true, force: true }));

const bodyNode = node('Da_Orkh');
const [primitive] = bodyNode.getMesh().listPrimitives();
for (const name of ['POSITION', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']) {
  const attribute = primitive.getAttribute(name), size = attribute.getElementSize();
  const values = new Float32Array(attribute.getCount() * size);
  for (let i = 0; i < attribute.getCount(); i++) values.set(attribute.getElement(i, []), i * size);
  fs.writeFileSync(path.join(work, `${name}.f32`), Buffer.from(values.buffer));
}
fs.writeFileSync(path.join(work, 'index.u32'), Buffer.from(new Uint32Array(primitive.getIndices().getArray()).buffer));
fs.writeFileSync(path.join(work, 'joints.json'), JSON.stringify(bodyNode.getSkin().listJoints().map(joint => joint.getName())));
await sharp(primitive.getMaterial().getBaseColorTexture().getImage()).png().toFile(path.join(work, 'body.png'));

const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
const run = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', path.join(here, 'build.py'), '--', work, draft], { encoding: 'utf8' });
if (run.status !== 0) throw new Error(`${run.stdout}\n${run.stderr}`);
console.log(run.stdout.split('\n').filter(line => line.startsWith('ORKK')).join('\n'));

const buffer = root.listBuffers()[0];
const floats = (name, key) => new Float32Array(new Uint8Array(fs.readFileSync(path.join(work, `${name}.${key}.bin`))).buffer);
const integers = (name, key) => new Uint32Array(new Uint8Array(fs.readFileSync(path.join(work, `${name}.${key}.bin`))).buffer);
const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
// Whole numbers pack far better than floats; the ranges below match three.js's normalised reads.
const pack = (type, values, Kind, limit) => accessor(type, Kind.from(values, value => Math.round(Math.max(Kind === Int16Array ? -1 : 0, Math.min(1, value)) * limit))).setNormalized(true);
const withPadding = values => { const out = new Float32Array(values.length / 3 * 4); for (let i = 0; i < values.length / 3; i++) out.set([values[i * 3], values[i * 3 + 1], values[i * 3 + 2], 1], i * 4); return out; };
const indices = (name, vertices) => { const all = integers(name, 'f'); return accessor('SCALAR', vertices < 65536 ? new Uint16Array(all) : all); };
const texture = async (name, quality, size) => {
  let image = sharp(path.join(work, `${name}.png`)).removeAlpha();
  if (size) image = image.resize(size, size);
  return document.createTexture(name).setImage(await image.webp({ quality, smartSubsample: true, effort: 6 }).toBuffer()).setMimeType('image/webp');
};

// Body: same mesh node, same skin.
const vertices = floats('body', 'p').length / 3;
primitive.setAttribute('POSITION', accessor('VEC3', floats('body', 'p')))
  .setAttribute('NORMAL', pack('VEC3', floats('body', 'n'), Int16Array, 32767))
  .setAttribute('TEXCOORD_0', accessor('VEC2', floats('body', 'uv')))
  .setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(integers('body', 'j'))))
  .setAttribute('WEIGHTS_0', accessor('VEC4', floats('body', 'w')))
  .setIndices(indices('body', vertices));
const skin = document.createMaterial('Da Orkk').setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(1)
  .setBaseColorTexture(await texture('body-colour', 90)).setMetallicRoughnessTexture(await texture('body-rough', 80, 1024))
  .setNormalTexture(await texture('body-relief', 84, 1024)).setNormalScale(.8)
  .setEmissiveTexture(await texture('body-glow', 84, 1024)).setEmissiveFactor([1, 1, 1]);
primitive.setMaterial(skin);

const materials = {
  matte: document.createMaterial('Orkk wood, hide and paper').setRoughnessFactor(.72).setMetallicFactor(0),
  gold: document.createMaterial('Orkk brass').setRoughnessFactor(.34).setMetallicFactor(.45),
  gem: document.createMaterial('Orkk Rage core').setRoughnessFactor(.12).setMetallicFactor(0).setBaseColorFactor([.60, .010, .008, 1]).setEmissiveFactor([.20, .004, .002]),
  glass: document.createMaterial('Orkk lenses').setRoughnessFactor(.05).setMetallicFactor(0).setBaseColorFactor([.75, .92, 1, .07]).setAlphaMode('BLEND').setDoubleSided(true),
  crystal: document.createMaterial('Orkk crystal').setRoughnessFactor(.16).setMetallicFactor(0).setBaseColorFactor([.26, .12, .80, 1]).setEmissiveFactor([.10, .05, .42]),
  light: document.createMaterial('Orkk spell light').setRoughnessFactor(.6).setMetallicFactor(0).setBaseColorFactor([.25, .70, .85, 1]).setEmissiveFactor([.16, .72, .95]),
  tint: document.createMaterial('Orkk enchanted lenses').setRoughnessFactor(.05).setMetallicFactor(0).setBaseColorFactor([.20, .80, 1, .34]).setEmissiveFactor([.02, .22, .30]).setAlphaMode('BLEND').setDoubleSided(true),
  glare: document.createMaterial('Orkk lens glare').setRoughnessFactor(.3).setMetallicFactor(0).setBaseColorFactor([1, 1, 1, .42]).setEmissiveFactor([.25, .28, .30]).setAlphaMode('BLEND').setDoubleSided(true),
};
const { parts, props } = JSON.parse(fs.readFileSync(path.join(work, 'parts.json'), 'utf8'));
const build = prop => {
  const mesh = document.createMesh(`Orkk ${prop}`);
  for (const name of parts.filter(part => part.startsWith(`${prop}.`))) {
    const count = floats(name, 'p').length / 3;
    const item = document.createPrimitive();
    if (fs.existsSync(path.join(work, `${name}.j.bin`))) item.setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(integers(name, 'j')))).setAttribute('WEIGHTS_0', accessor('VEC4', floats(name, 'w')));
    mesh.addPrimitive(item.setMaterial(materials[name.split('.')[1]]).setIndices(indices(name, count))
      .setAttribute('POSITION', accessor('VEC3', floats(name, 'p')))
      .setAttribute('NORMAL', pack('VEC3', floats(name, 'n'), Int16Array, 32767))
      .setAttribute('COLOR_0', pack('VEC4', withPadding(floats(name, 'c')), Uint8Array, 255)));
  }
  return mesh;
};

// The wand takes the scepter's node, so the grip, the clips and the Rage core socket all still fit.
node('Bloodcore_Scepter').setMesh(build('wand'));

// Head and belt pieces are drawn in his bind pose; undo the bone's bind matrix to hang them from it.
const binding = bodyNode.getSkin();
for (const [prop, bone, bends] of props) {
  if (prop === 'wand') continue;
  const child = document.createNode(`Orkk_${prop[0].toUpperCase()}${prop.slice(1)}`).setMesh(build(prop));
  if (bends) { bodyNode.getParentNode().addChild(child.setSkin(binding)); continue; }
  const index = binding.listJoints().findIndex(joint => joint.getName() === bone);
  node(bone).addChild(child.setMatrix(binding.getInverseBindMatrices().getElement(index, [])));
}

// The shield keeps its shape; only its two PNG textures are repacked.
for (const image of root.listTextures()) {
  if (image.getMimeType() !== 'image/png') continue;
  image.setImage(await sharp(image.getImage()).webp({ quality: 88, smartSubsample: true, effort: 6 }).toBuffer()).setMimeType('image/webp');
}
// The game plays the classic file's clips on every look, so a second copy here would only go stale.
root.listAnimations().forEach(animation => animation.dispose());
await document.transform(prune({ keepAttributes: false, keepLeaves: true }), dedup(), reorder({ encoder: MeshoptEncoder }));
// QUANTIZE is meshopt's lossless mode: every keyframe is written back bit for bit.
document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(output, document);
console.log(output, fs.statSync(output).size, 'bytes;', root.listMeshes().map(mesh => `${mesh.getName()} ${mesh.listPrimitives().reduce((sum, item) => sum + item.getIndices().getCount() / 3, 0)}`).join(', '));
