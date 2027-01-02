// Contact sheets of the spell effects, without a browser:
//   npx tsx scripts/spell-effects/sheet.mts OUT.png logan|john|obi/spell-id [--n=6] [--cols=6] [--at=.4,.8] [--size=560x400] [--eye=x,y,z] [--aim=x,y,z]
// GL_HOME = a folder whose node_modules has gl and sharp. The figures are the ones the game loads.
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs'; import { resolveObjectURL } from 'node:buffer';
import * as THREE from 'three'; import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SPELLS, Theatre, type Model, type Who } from './theatre.ts'
import { FREMEN_CUES, LOGAN_CUES, POPE_CUES } from '../../src/spellEffects/cues.ts';
const need = createRequire(process.env.GL_HOME + '/x.cjs'), createGL = need('gl'), sharp = need('sharp');
const arg = (name: string, other: string): string => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? other;
const [W, H] = arg('size', '560x400').split('x').map(Number) as [number, number], SS = 2;
const FILES: Record<Who, readonly [string, Model['cues']]> = { logan: ['long-hat-logan-comet', LOGAN_CUES], john: ['john-christ-pope', POPE_CUES], spirit: ['john-christ-justice', POPE_CUES], obi: ['shinobi-fremen', FREMEN_CUES] };
(globalThis as any).self = globalThis;
async function load(who: Who): Promise<Model> {
  const file = readFileSync(`public/models/${FILES[who][0]}.glb`), loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder as any);
  loader.register((parser: any) => { parser.textureLoader = { load(url: string, ok: (t: THREE.Texture) => void, _: unknown, bad: (e: unknown) => void) { resolveObjectURL(url)!.arrayBuffer().then((b) => sharp(Buffer.from(b)).resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).then(({ data, info }: any) => { const t = new THREE.DataTexture(new Uint8Array(data), info.width, info.height); t.generateMipmaps = true; t.needsUpdate = true; ok(t); }).catch(bad); } }; return { name: 'node-textures' }; });
  const gltf = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, ''); gltf.scene.traverse((o) => { o.frustumCulled = false; });
  return { root: gltf.scene, clips: gltf.animations, cues: FILES[who][1] };
}
const gl = createGL(W * SS, H * SS, { antialias: false, alpha: false, preserveDrawingBuffer: true }, { contextType: 'webgl2' });
const renderer = new THREE.WebGLRenderer({ canvas: { width: W * SS, height: H * SS, addEventListener() {}, removeEventListener() {}, style: {} } as any, context: gl });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const wanted = process.argv.slice(3).filter((a) => !a.startsWith('--')), out = process.argv[2]!, form = arg('form', 'john') as 'john' | 'spirit';
const list = wanted.flatMap((w) => { const [who, id] = w.split('/'); return SPELLS.filter((s) => s.who === who && (!id || s.id === id)); }), models: Partial<Record<Who, Model>> = {};
const cast = new Set<Who>(list.flatMap((s) => s.who === 'logan' ? ['logan', 'obi'] as Who[] : s.who === 'obi' ? ['obi', 'john'] : ['john', 'logan', ...(form === 'spirit' || /justice|peace/.test(s.id) ? ['spirit'] as Who[] : [])]));
await Promise.all([...cast].map(async (who) => { models[who] = await load(who); }));
const theatre = new Theatre(models); theatre.form = form;
const camera = new THREE.PerspectiveCamera(Number(arg('fov', '38')), W / H, .05, 60), eye = arg('eye', '-5.3,2.6,3.5').split(',').map(Number) as [number, number, number], aim = arg('aim', '0,1.0,1.85').split(',').map(Number) as [number, number, number]; camera.position.set(...eye); camera.lookAt(...aim);
const count = Number(arg('n', '6')), cols = Number(arg('cols', String(count))), times = arg('at', '');
for (const spell of list) {
  theatre.play(spell); const end = theatre.effect!.end, at = times ? times.split(',').map(Number) : Array.from({ length: count }, (_, i) => .1 + (end - .2) * i / (count - 1)), tiles: { input: Buffer; left: number; top: number }[] = [], spent: number[] = [];
  for (const [i, t] of at.entries()) {
    const began = performance.now(); theatre.seek(t); spent.push(performance.now() - began); renderer.render(theatre.scene, camera);
    const b = new Uint8Array(W * SS * H * SS * 4); gl.readPixels(0, 0, W * SS, H * SS, gl.RGBA, gl.UNSIGNED_BYTE, b);
    const label = Buffer.from(`<svg width="${W}" height="20"><text x="6" y="15" font-family="Arial" font-size="13" fill="#fff">${i ? '' : spell.name + '  '}${t.toFixed(2)}</text></svg>`);
    tiles.push({ input: await sharp(await sharp(Buffer.from(b.buffer), { raw: { width: W * SS, height: H * SS, channels: 4 } }).flip().removeAlpha().png().toBuffer()).resize(W, H).composite([{ input: label, left: 0, top: 0 }]).png().toBuffer(), left: i % cols * W, top: Math.floor(i / cols) * H });
  }
  const file = list.length > 1 ? out.replace('.png', `-${spell.id}.png`) : out;
  await sharp({ create: { width: W * Math.min(cols, at.length), height: H * Math.ceil(at.length / cols), channels: 3, background: '#000' } }).composite(tiles).png().toFile(file);
  const info = renderer.info.render; console.log(spell.id, 'end', end.toFixed(2), 'hits', theatre.effect!.hits.map((h) => h.toFixed(2)).join(), 'effect ms', Math.max(...spent).toFixed(1), 'calls', info.calls, 'err', gl.getError());
}
process.exit(0);
