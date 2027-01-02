// Pack the raw model: WebP textures, meshopt geometry, cut-out hair. With --game the clothes, hands and jewellery
// lose the triangles nobody sees on the board; his face, eyes and hair keep all of theirs.
// GLTF_TOOLS names a node_modules folder with sharp, meshoptimizer and @gltf-transform (core, extensions, functions).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const [input, output] = process.argv.slice(2).filter(a => !a.startsWith('--')), game = process.argv.includes('--game');
if (!input || !output) throw new Error('Usage: node scripts/logan/pack.mjs RAW.glb OUTPUT.glb [--game]');
const tools = path.resolve(process.env.GLTF_TOOLS ?? 'output/performance-tools/node_modules');
const requireTool = createRequire(path.join(tools, '..', 'package.json'));
const load = file => import(pathToFileURL(path.join(tools, file)));
const { default: sharp } = await import(pathToFileURL(requireTool.resolve('sharp')));
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await import(pathToFileURL(requireTool.resolve('meshoptimizer')));
const { NodeIO } = await load('@gltf-transform/core/dist/index.js');
const { ALL_EXTENSIONS, EXTTextureWebP } = await load('@gltf-transform/extensions/dist/index.js');
const { dedup, prune, resample, weld, meshopt, simplifyPrimitive } = await load('@gltf-transform/functions/dist/index.js');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const document = await io.read(input);
document.createExtension(EXTTextureWebP).setRequired(true);
const root = document.getRoot();
const hair = root.listMaterials().find(m => /hair/i.test(m.getName()));
if (!hair) throw new Error('The model has no hair material');
hair.setAlphaMode('MASK').setAlphaCutoff(.42).setDoubleSided(true);  // Strands are cut out, so they need no sorting.
for (const texture of root.listTextures()) {
  const relief = texture.getName().endsWith('relief');
  const bytes = await sharp(texture.getImage()).webp({ quality: relief ? 78 : 88, alphaQuality: 95, smartSubsample: true, effort: 6 }).toBuffer();
  console.log(texture.getName(), texture.getSize().join('x'), bytes.length);
  texture.setImage(bytes).setMimeType('image/webp');
}
const keep = { 'Logan hands and feet': .62, 'Logan cloth': .66, 'Logan leather': .66, 'Logan metal': .68, 'Logan robe': .85 };
for (const name of ['John', 'Obi Wan', 'Spirit']) Object.assign(keep, { [`${name} hands`]: .62, [`${name} leather`]: .55, [`${name} wool`]: .66, [`${name} steel`]: .75, [`${name} cloth`]: .72, [`${name} robe`]: .85, [`${name} gold`]: .72, [`${name} gold brocade`]: .75 });
let triangles = 0;
function thin() {
  for (const mesh of root.listMeshes()) for (const primitive of mesh.listPrimitives()) {
    const ratio = keep[primitive.getMaterial().getName()];
    if (game && ratio) simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio, error: .0006, lockBorder: true });
    triangles += primitive.getIndices().getCount() / 3;
  }
}
// Materials stay separate even when they look alike: the game finds and drives them by name.
await document.transform(dedup({ propertyTypes: ['Accessor', 'Mesh', 'Texture', 'Skin'] }), weld(), thin, resample({ tolerance: 1e-4 }), prune({ keepAttributes: true, keepLeaves: true }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(output, document);
console.log(output, (fs.statSync(output).size / 1048576).toFixed(2), 'MiB;', root.listAnimations().length, 'clips;', triangles, 'triangles; joints', root.listSkins()[0]?.listJoints().length ?? 0,
  '; alpha', hair.getAlphaMode(), hair.getAlphaCutoff());
