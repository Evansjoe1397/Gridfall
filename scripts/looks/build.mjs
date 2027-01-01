// Build an alternative look for a character without touching the skeleton or clips of the original model.
//   node scripts/looks/build.mjs fyrebanks|john-christ|shinobi|shinobi-meditation|magician [OUTPUT.glb]
// Needs Blender (set BLENDER if it is not in the default folder) and the tools installed by
// scripts/optimize-runtime-assets.mjs (set GLTF_TOOLS to their node_modules to use another copy).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { drawArt } from './art.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), models = path.join(here, '../../public/models');
const LOOKS = {
  fyrebanks: { source: 'crimson-archmage', body: 'Mesh_0', script: 'fyrebanks.py', output: 'fyrebanks-imperial', drop: ['Golden Monocle'] },
  'john-christ': { source: 'john-christ', body: 'char1', script: 'john_christ.py', output: 'john-christ-pontiff', drop: [] },
  shinobi: { source: 'obi-wan-optimized', body: 'char1', script: 'obi_wan.py', output: 'shinobi-keeper', drop: [] },
  // A single still figure without a skeleton.
  'shinobi-meditation': { source: 'obi-wan-meditation', body: 'Meditation', script: 'obi_wan_meditation.py', output: 'shinobi-keeper-meditation', drop: [] },
  magician: { source: 'celestial-archmage', body: 'Archmage_Game_Body', script: 'logan.py', output: 'magician-comet', drop: [] },
};
const [character, output = LOOKS[character] && path.join(models, `${LOOKS[character].output}.glb`)] = process.argv.slice(2);
const look = LOOKS[character];
if (!look) throw new Error(`Usage: node scripts/looks/build.mjs ${Object.keys(LOOKS).join('|')} [OUTPUT.glb]`);

const tools = path.resolve(process.env.GLTF_TOOLS ?? 'output/performance-tools/node_modules');
const requireTool = createRequire(path.join(tools, '..', 'package.json'));
const load = file => import(pathToFileURL(path.join(tools, file)));
const { default: sharp } = await import(pathToFileURL(requireTool.resolve('sharp')));
const { MeshoptDecoder, MeshoptEncoder } = await import(pathToFileURL(requireTool.resolve('meshoptimizer')));
const { NodeIO } = await load('@gltf-transform/core/dist/index.js');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions/dist/index.js');
const { prune, dedup, reorder } = await load('@gltf-transform/functions/dist/index.js');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const document = await io.read(path.join(models, `${look.source}.glb`));
const root = document.getRoot();
const node = name => root.listNodes().find(item => item.getName() === name);
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'look-'));
process.on('exit', () => fs.rmSync(work, { recursive: true, force: true }));

// Unpack the game body for Blender.
const bodyNode = node(look.body), skin = bodyNode.getSkin();
const [primitive] = bodyNode.getMesh().listPrimitives();
for (const name of ['POSITION', 'NORMAL', 'TEXCOORD_0', ...skin ? ['JOINTS_0', 'WEIGHTS_0'] : []]) {
  const attribute = primitive.getAttribute(name), size = attribute.getElementSize();
  const values = new Float32Array(attribute.getCount() * size);
  for (let i = 0; i < attribute.getCount(); i++) values.set(attribute.getElement(i, []), i * size);
  fs.writeFileSync(path.join(work, `${name}.f32`), Buffer.from(values.buffer));
}
fs.writeFileSync(path.join(work, 'index.u32'), Buffer.from(new Uint32Array(primitive.getIndices().getArray()).buffer));
const boneName = joint => joint.getName().replace(/^mixamorig:?/, '');
fs.writeFileSync(path.join(work, 'joints.json'), JSON.stringify(skin?.listJoints().map(boneName) ?? []));
for (const [name, texture] of [['colour', primitive.getMaterial().getBaseColorTexture()], ['normal', primitive.getMaterial().getNormalTexture()]]) {
  if (texture) await sharp(texture.getImage()).removeAlpha().png().toFile(path.join(work, `${name}.png`));
}
await drawArt(sharp, character, work);

const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
const run = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', path.join(here, look.script), '--', work], { encoding: 'utf8' });
if (run.status !== 0) throw new Error(`${run.stdout}\n${run.stderr}`);

const buffer = root.listBuffers()[0];
const floats = (name, key) => new Float32Array(new Uint8Array(fs.readFileSync(path.join(work, `${name}.${key}.bin`))).buffer);
const integers = (name, key) => new Uint32Array(new Uint8Array(fs.readFileSync(path.join(work, `${name}.${key}.bin`))).buffer);
const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
// Whole numbers pack far better than floats; the ranges match three.js's normalised reads.
const pack = (type, values, Kind, limit) => accessor(type, Kind.from(values, value => Math.round(Math.max(Kind === Int16Array ? -1 : 0, Math.min(1, value)) * limit))).setNormalized(true);
const withAlpha = values => { const out = new Float32Array(values.length / 3 * 4); for (let i = 0; i < values.length / 3; i++) out.set([values[i * 3], values[i * 3 + 1], values[i * 3 + 2], 1], i * 4); return out; };
const indices = (name, vertices) => { const all = integers(name, 'f'); return accessor('SCALAR', vertices < 65536 ? new Uint16Array(all) : all); };
const texture = async (name, quality, size) => document.createTexture(name)
  .setImage(await sharp(path.join(work, `${name}.png`)).removeAlpha().resize(size, size).webp({ quality, smartSubsample: true, effort: 6 }).toBuffer()).setMimeType('image/webp');

// Same mesh node and same skeleton: only the surface changes.
primitive.setAttribute('POSITION', accessor('VEC3', floats('body', 'p')))
  .setAttribute('NORMAL', pack('VEC3', floats('body', 'n'), Int16Array, 32767))
  .setAttribute('TEXCOORD_0', accessor('VEC2', floats('body', 'uv')))
  .setIndices(indices('body', floats('body', 'p').length / 3));
if (fs.existsSync(path.join(work, 'body.w.bin'))) {
  primitive.setAttribute('JOINTS_0', accessor('VEC4', Uint8Array.from(integers('body', 'j'))))
    .setAttribute('WEIGHTS_0', pack('VEC4', floats('body', 'w'), Uint16Array, 65535));
}
for (const extra of ['TANGENT', 'TEXCOORD_1', 'COLOR_0']) primitive.setAttribute(extra, null);
primitive.setMaterial(document.createMaterial(`${look.output} body`).setDoubleSided(true).setMetallicFactor(1).setRoughnessFactor(1)
  .setBaseColorTexture(await texture('body-colour', 90, 2048)).setMetallicRoughnessTexture(await texture('body-orm', 82, 1024))
  .setNormalTexture(await texture('body-relief', 86, 1024)));

const { parts, materials } = JSON.parse(fs.readFileSync(path.join(work, 'parts.json'), 'utf8'));
const made = Object.fromEntries(Object.entries(materials).map(([name, m]) => [name, document.createMaterial(`${look.output} ${name}`)
  .setRoughnessFactor(m.rough ?? .6).setMetallicFactor(m.metal ?? 0).setBaseColorFactor([...(m.color ?? [1, 1, 1]), m.alpha ?? 1])
  .setEmissiveFactor(m.emit ?? [0, 0, 0]).setAlphaMode(m.alpha ? 'BLEND' : 'OPAQUE').setDoubleSided(true)]));
// Props are modelled in the bind pose; undo the bone's bind matrix to hang them from it.
for (const [prop, bone, surfaces] of parts) {
  const mesh = document.createMesh(`${look.output} ${prop}`);
  for (const surface of surfaces) {
    const name = `${prop}.${surface}`;
    mesh.addPrimitive(document.createPrimitive().setMaterial(made[surface]).setIndices(indices(name, floats(name, 'p').length / 3))
      .setAttribute('POSITION', accessor('VEC3', floats(name, 'p')))
      .setAttribute('NORMAL', pack('VEC3', floats(name, 'n'), Int16Array, 32767))
      .setAttribute('COLOR_0', pack('VEC4', withAlpha(floats(name, 'c')), Uint8Array, 255)));
  }
  const prepared = document.createNode(`Look_${prop}`).setMesh(mesh);
  if (!skin) { bodyNode.addChild(prepared); continue; }
  const index = skin.listJoints().findIndex(joint => boneName(joint) === bone);
  if (index < 0) throw new Error(`No bone called ${bone}`);
  skin.listJoints()[index].addChild(prepared.setMatrix(skin.getInverseBindMatrices().getElement(index, [])));
}
// Groomed hair, a new head and a cowl are further surfaces on the same skeleton. Only the cowl has no painting of its own.
for (const [name, rough, cutout] of [['hair', .56, true], ['face', .58, false], ['cowl', .72, false]]) {
  if (!fs.existsSync(path.join(work, `${name}.p.bin`))) continue;
  const image = async (kind, quality, alpha) => document.createTexture(`${name}-${kind}`)
    .setImage(await sharp(path.join(work, `${name}-${kind}.png`))[alpha ? 'ensureAlpha' : 'removeAlpha']().webp({ quality, smartSubsample: true, effort: 6 }).toBuffer()).setMimeType('image/webp');
  const painted = fs.existsSync(path.join(work, `${name}-colour.png`));
  const material = document.createMaterial(`${look.output} ${name}`).setDoubleSided(cutout || !painted).setMetallicFactor(0).setRoughnessFactor(rough)
    .setAlphaMode(cutout ? 'MASK' : 'OPAQUE').setAlphaCutoff(cutout ? .4 : .5);
  const surface = document.createPrimitive().setMaterial(material).setIndices(indices(name, floats(name, 'p').length / 3))
    .setAttribute('POSITION', accessor('VEC3', floats(name, 'p')))
    .setAttribute('NORMAL', pack('VEC3', floats(name, 'n'), Int16Array, 32767))
    .setAttribute('COLOR_0', pack('VEC4', withAlpha(floats(name, 'c')), Uint8Array, 255))
    .setAttribute('JOINTS_0', accessor('VEC4', Uint8Array.from(integers(name, 'j'))))
    .setAttribute('WEIGHTS_0', pack('VEC4', floats(name, 'w'), Uint16Array, 65535));
  if (painted) {
    surface.setAttribute('TEXCOORD_0', pack('VEC2', floats(name, 'uv'), Uint16Array, 65535));
    material.setBaseColorTexture(await image('colour', 88, cutout)).setNormalTexture(await image('relief', 84, false));
  }
  const beside = document.createNode(`Look_${name}`).setMesh(document.createMesh(`${look.output} ${name}`).addPrimitive(surface)).setSkin(skin).setMatrix(bodyNode.getMatrix());
  (bodyNode.getParentNode() ?? root.listScenes()[0]).addChild(beside);
}
for (const name of look.drop) node(name).setMesh(null);

// The game plays the original file's clips on every look, so a second copy here would only go stale.
root.listAnimations().forEach(animation => animation.dispose());
await document.transform(prune({ keepAttributes: false, keepLeaves: true }), dedup(), reorder({ encoder: MeshoptEncoder }));
document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(path.resolve(output), document);
console.log(output, fs.statSync(output).size, 'bytes;', root.listMeshes().map(mesh => `${mesh.getName()} ${mesh.listPrimitives().reduce((sum, item) => sum + item.getIndices().getCount() / 3, 0)}`).join(', '));
