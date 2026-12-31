// Pack the Blender export for the game: WebP textures and meshopt geometry.
// Tools are the ones installed by scripts/optimize-runtime-assets.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error('Usage: node scripts/kazka/compress.mjs RAW.glb OUTPUT.glb');
const tools = path.resolve('output/performance-tools/node_modules');
const requireTool = createRequire(path.join(tools, '..', 'package.json'));
const load = file => import(pathToFileURL(path.join(tools, file)));
const { default: sharp } = await import(pathToFileURL(requireTool.resolve('sharp')));
const { MeshoptDecoder, MeshoptEncoder } = await import(pathToFileURL(requireTool.resolve('meshoptimizer')));
const { NodeIO } = await load('@gltf-transform/core/dist/index.js');
const { ALL_EXTENSIONS, EXTTextureWebP } = await load('@gltf-transform/extensions/dist/index.js');
const { dedup, prune, resample, weld, meshopt } = await load('@gltf-transform/functions/dist/index.js');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const document = await io.read(input);
document.createExtension(EXTTextureWebP).setRequired(true);
for (const texture of document.getRoot().listTextures()) {
  const relief = texture.getName().endsWith('relief');
  // Counted stitches need crisp edges; relief tolerates stronger compression.
  const bytes = await sharp(texture.getImage()).webp({ quality: relief ? 78 : 88, smartSubsample: true, effort: 6 }).toBuffer();
  console.log(texture.getName(), texture.getSize().join('x'), bytes.length);
  texture.setImage(bytes).setMimeType('image/webp');
}
// Materials stay separate even when they look alike: the game finds and drives them by name.
await document.transform(dedup({ propertyTypes: ['Accessor', 'Mesh', 'Texture', 'Skin'] }), weld(), resample({ tolerance: 1e-4 }), prune({ keepAttributes: true, keepLeaves: true }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(output, document);
const root = document.getRoot();
console.log(output, fs.statSync(output).size, 'bytes;', root.listAnimations().map(a => a.getName()).join(', '),
  '; joints', root.listSkins()[0]?.listJoints().length ?? 0);
