import { Matrix4, Quaternion, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/* Copies one animation between GLB files that share Da Orkk's skeleton. Works on the raw container, so
 * the model, its textures and every existing clip keep their exact bytes. */

type Gltf = {
  nodes: { name?: string; children?: number[]; mesh?: number; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[];
  skins?: { joints: number[]; inverseBindMatrices: number }[];
  meshes: { primitives: { attributes: Record<string, number>; indices?: number; targets?: Record<string, number>[] }[] }[];
  animations?: { name?: string; channels: { sampler: number; target: { node?: number; path: string } }[]; samplers: { input: number; output: number; interpolation?: string }[] }[];
  accessors: { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean; sparse?: unknown; min?: number[]; max?: number[] }[];
  bufferViews: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number; extensions?: Record<string, any> }[];
  buffers: { byteLength: number; uri?: string }[];
  images?: { bufferView?: number }[];
};
type Glb = { json: Gltf; bin: Buffer };
export type MergeOptions = { clip?: string; name?: string; replace?: boolean };

const SIZES: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as const;
const pad = (data: Buffer, byte = 0) => Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4, byte)]);

function parse(data: Buffer): Glb {
  if (data.length < 20 || data.toString('latin1', 0, 4) !== 'glTF' || data.readUInt32LE(4) !== 2) throw new Error('Not a GLB (glTF 2.0) file.');
  let json: Gltf | undefined, bin = Buffer.alloc(0);
  for (let at = 12; at + 8 <= data.length;) {
    const length = data.readUInt32LE(at), type = data.readUInt32LE(at + 4), chunk = data.subarray(at + 8, at + 8 + length);
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8'));
    else if (type === 0x004e4942) bin = Buffer.from(chunk);
    at += 8 + length;
  }
  if (!json) throw new Error('The GLB has no scene data.');
  return { json, bin };
}

function serialize({ json, bin }: Glb) {
  const text = pad(Buffer.from(JSON.stringify(json)), 0x20), body = pad(bin);
  const header = Buffer.alloc(20), binHeader = Buffer.alloc(8);
  header.write('glTF', 'latin1');
  header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + text.length + body.length, 8);
  header.writeUInt32LE(text.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
  binHeader.writeUInt32LE(body.length); binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, text, binHeader, body]);
}

function read({ json, bin }: Glb, index: number): Float32Array {
  const accessor = json.accessors[index], size = SIZES[accessor.type];
  const Kind = ARRAYS[accessor.componentType as keyof typeof ARRAYS];
  if (accessor.sparse || accessor.bufferView === undefined || !size || !Kind) throw new Error('The GLB stores animation data in an unsupported way; export it again from Blender.');
  const view = json.bufferViews[accessor.bufferView], packed = view.extensions?.EXT_meshopt_compression ?? view.extensions?.KHR_meshopt_compression;
  let bytes: Uint8Array;
  if (packed) {
    bytes = new Uint8Array(packed.count * packed.byteStride);
    MeshoptDecoder.decodeGltfBuffer(bytes, packed.count, packed.byteStride, bin.subarray(packed.byteOffset ?? 0, (packed.byteOffset ?? 0) + packed.byteLength), packed.mode, packed.filter);
  } else {
    if (json.buffers[view.buffer].uri) throw new Error('The GLB refers to an external file; export it as a single .glb.');
    bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
  }
  const stride = packed?.byteStride ?? view.byteStride ?? size * Kind.BYTES_PER_ELEMENT;
  const out = new Float32Array(accessor.count * size), limit = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[accessor.componentType];
  for (let i = 0; i < accessor.count; i++) {
    const from = (accessor.byteOffset ?? 0) + i * stride;
    // Buffer.slice shares memory, so copy the bytes to get an aligned view of just this element.
    const row = new Kind(Uint8Array.from(bytes.subarray(from, from + size * Kind.BYTES_PER_ELEMENT)).buffer);
    for (let k = 0; k < size; k++) out[i * size + k] = accessor.normalized && limit ? Math.max(row[k] / limit, -1) : row[k];
  }
  return out;
}

/** Bones by name, each with its bind pose relative to its parent bone. */
function rig(glb: Glb) {
  const { json } = glb;
  const skin = json.skins?.toSorted((a, b) => b.joints.length - a.joints.length)[0];
  if (!skin) throw new Error('The GLB has no skinned character. Export the mesh together with its armature.');
  const parents = new Map<number, number>();
  json.nodes.forEach((node, i) => node.children?.forEach(child => parents.set(child, i)));
  const values = read(glb, skin.inverseBindMatrices);
  const inverse = new Map(skin.joints.map((joint, i) => [joint, new Matrix4().fromArray(values, i * 16)]));
  const world = (index: number | undefined): Matrix4 => {
    if (index === undefined) return new Matrix4();
    const { matrix, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] } = json.nodes[index];
    const local = matrix ? new Matrix4().fromArray(matrix)
      : new Matrix4().compose(new Vector3().fromArray(translation), new Quaternion().fromArray(rotation), new Vector3().fromArray(scale));
    return world(parents.get(index)).multiply(local);
  };
  // Blender numbers a second copy of a rig (Hips.001); the bone is still the same.
  const name = (index: number) => (json.nodes[index].name ?? `node ${index}`).replace(/\.\d{3}$/, '');
  const bones = new Map(skin.joints.map(joint => {
    const parent = parents.get(joint), isRoot = parent === undefined || !inverse.has(parent);
    const bind = inverse.get(joint)!.clone().invert();
    if (!isRoot) bind.premultiply(inverse.get(parent)!);
    const position = new Vector3(), rotation = new Quaternion();
    bind.decompose(position, rotation, new Vector3());
    return [name(joint), { index: joint, parent: isRoot ? undefined : name(parent), above: isRoot ? world(parent) : undefined, position, rotation }] as const;
  }));
  return { bones, name };
}

/** Throws with the reasons if the source skeleton would deform him wrongly. */
function compare(source: ReturnType<typeof rig>, target: ReturnType<typeof rig>) {
  const problems: string[] = [], notes: string[] = [], ratios: number[] = [];
  const parentNames = new Set([...target.bones.values()].map(bone => bone.parent));
  const absent = [...target.bones.keys()].filter(name => !source.bones.has(name));
  if (absent.some(name => parentNames.has(name))) problems.push(`missing bones: ${absent.join(', ')}`);
  else if (absent.length) notes.push(`These end bones are not in the source and will hold still: ${absent.join(', ')}.`);
  const extra = [...source.bones.keys()].filter(name => !target.bones.has(name));
  if (extra.length) notes.push(`Ignored bones Da Orkk does not have: ${extra.join(', ')}.`);
  for (const [name, bone] of target.bones) {
    const other = source.bones.get(name);
    if (other && bone.parent && bone.position.length() > 1e-6) ratios.push(bone.position.length() / Math.max(other.position.length(), 1e-9));
  }
  // The same rig may have been exported in other units.
  const unit = ratios.sort((a, b) => a - b)[ratios.length >> 1] ?? 1;
  const reach = Math.max(...[...target.bones.values()].filter(bone => bone.parent).map(bone => bone.position.length()));
  for (const [name, bone] of target.bones) {
    const other = source.bones.get(name);
    if (!other) continue;
    if (bone.parent !== other.parent) { problems.push(`${name} hangs from ${other.parent ?? 'nothing'} instead of ${bone.parent ?? 'nothing'}`); continue; }
    if (!bone.parent) continue;
    const angle = bone.rotation.angleTo(other.rotation) * 180 / Math.PI, shift = other.position.clone().multiplyScalar(unit).distanceTo(bone.position) / reach;
    if (angle > 2) problems.push(`${name} rests ${angle.toFixed(0)} degrees differently`);
    else if (shift > .03) problems.push(`${name} has a different length or offset`);
  }
  if (problems.length) {
    throw new Error(`This animation is for a different skeleton:\n  - ${problems.slice(0, 12).join('\n  - ')}${problems.length > 12 ? `\n  - and ${problems.length - 12} more` : ''}\nRetarget it onto Da Orkk's rig in Blender first, then export that rig with its mesh.`);
  }
  return { unit: Math.abs(unit - 1) < .01 ? 1 : unit, notes };
}

/** Drops unused data left behind by a replaced clip. */
function compact(glb: Glb) {
  const { json, bin } = glb, accessors = new Set<number>();
  for (const { primitives } of json.meshes) for (const { attributes, indices, targets } of primitives) {
    for (const set of [attributes, ...targets ?? []]) Object.values(set).forEach(i => accessors.add(i));
    if (indices !== undefined) accessors.add(indices);
  }
  json.skins?.forEach(skin => accessors.add(skin.inverseBindMatrices));
  json.animations?.forEach(({ samplers }) => samplers.forEach(({ input, output }) => { accessors.add(input); accessors.add(output); }));
  const keptAccessors = json.accessors.map((_, i) => i).filter(i => accessors.has(i)), accessorAt = new Map(keptAccessors.map((from, to) => [from, to]));
  const views = new Set([...keptAccessors.map(i => json.accessors[i].bufferView), ...json.images?.map(image => image.bufferView) ?? []]);
  const keptViews = json.bufferViews.map((_, i) => i).filter(i => views.has(i)), viewAt = new Map(keptViews.map((from, to) => [from, to]));
  const chunks: Buffer[] = [];
  let length = 0;
  for (const index of keptViews) {
    const view = json.bufferViews[index], packed = view.extensions?.EXT_meshopt_compression ?? view.extensions?.KHR_meshopt_compression;
    const stored = packed ?? view, chunk = pad(bin.subarray(stored.byteOffset ?? 0, (stored.byteOffset ?? 0) + stored.byteLength));
    stored.byteOffset = length;
    chunks.push(chunk);
    length += chunk.length;
  }
  const at = (index: number) => accessorAt.get(index)!;
  for (const { primitives } of json.meshes) for (const primitive of primitives) {
    for (const set of [primitive.attributes, ...primitive.targets ?? []]) for (const key in set) set[key] = at(set[key]);
    if (primitive.indices !== undefined) primitive.indices = at(primitive.indices);
  }
  json.skins?.forEach(skin => { skin.inverseBindMatrices = at(skin.inverseBindMatrices); });
  json.animations?.forEach(({ samplers }) => samplers.forEach(sampler => { sampler.input = at(sampler.input); sampler.output = at(sampler.output); }));
  json.accessors = keptAccessors.map(i => json.accessors[i]);
  for (const item of [...json.accessors, ...json.images ?? []]) if (item.bufferView !== undefined) item.bufferView = viewAt.get(item.bufferView);
  json.bufferViews = keptViews.map(i => json.bufferViews[i]);
  glb.bin = Buffer.concat(chunks);
  json.buffers[0].byteLength = length;
}

/** A look only needs its figure: the game plays the classic file's clips on it. */
export function withoutAnimations(file: Buffer) {
  const glb = parse(file);
  delete glb.json.animations;
  compact(glb);
  return serialize(glb);
}

export function clipNames(file: Buffer) {
  return (parse(file).json.animations ?? []).map((clip, i) => clip.name || `clip ${i + 1}`);
}

/** Returns the target file with the source clip added. Neither input is changed. */
export async function mergeAnimation(targetFile: Buffer, sourceFile: Buffer, options: MergeOptions = {}) {
  await MeshoptDecoder.ready;
  const target = parse(targetFile), source = parse(sourceFile);
  const names = clipNames(sourceFile);
  if (!names.length) throw new Error('The GLB contains no animations.');
  if (!options.clip && names.length > 1) throw new Error(`The GLB contains several animations. Choose one with --clip:\n  - ${names.join('\n  - ')}`);
  const index = options.clip ? names.indexOf(options.clip) : 0;
  if (index < 0) throw new Error(`There is no "${options.clip}" in this GLB. It contains:\n  - ${names.join('\n  - ')}`);
  const name = options.name ?? names[index];
  const animations = target.json.animations ??= [], existing = animations.findIndex(clip => clip.name === name);
  if (existing >= 0 && !options.replace) throw new Error(`Da Orkk already has a clip called "${name}". Pass --replace to overwrite it or --name to keep both.`);

  const from = rig(source), to = rig(target), { unit, notes } = compare(from, to);
  if (unit !== 1) notes.push(`Converted from other units (scale ${+unit.toPrecision(4)}).`);
  const clip = source.json.animations![index];
  const tracks: { node: number; path: string; interpolation: string; times: Float32Array; values: Float32Array }[] = [];
  const outside = new Set<string>();
  for (const { sampler, target: { node, path } } of clip.channels) {
    if (node === undefined || !['translation', 'rotation', 'scale'].includes(path)) continue;
    const bone = to.bones.get(from.name(node)), sourceBone = from.bones.get(from.name(node));
    const { input, output, interpolation = 'LINEAR' } = clip.samplers[sampler];
    const values = read(source, output);
    if (!bone || sourceBone?.index !== node) {
      const size = path === 'rotation' ? 4 : 3;
      if (!sourceBone && values.some((value, i) => Math.abs(value - values[i % size]) > 1e-4)) outside.add(from.name(node));
      continue;
    }
    // Only the root bone sees what the armature object does, such as its scale or a Z-up turn.
    const lift = sourceBone.above && bone.above!.clone().invert().multiply(sourceBone.above).setPosition(0, 0, 0);
    if (path === 'translation') {
      const v = new Vector3();
      for (let i = 0; i < values.length; i += 3) {
        v.fromArray(values, i);
        (lift ? v.applyMatrix4(lift) : v.multiplyScalar(unit)).toArray(values, i);
      }
    } else if (path === 'rotation' && lift) {
      const turn = new Quaternion(), q = new Quaternion();
      lift.decompose(new Vector3(), turn, new Vector3());
      if (turn.angleTo(new Quaternion()) > 1e-5) for (let i = 0; i < values.length; i += 4) q.fromArray(values, i).premultiply(turn).toArray(values, i);
    }
    tracks.push({ node: bone.index, path, interpolation, times: read(source, input), values });
  }
  if (outside.size) throw new Error(`The clip also moves ${[...outside].join(', ')}, which Da Orkk does not have. Bake that motion into the bones in Blender, then export again.`);
  if (!tracks.some(track => track.path === 'rotation' && track.times.length > 1)) throw new Error('The clip does not move any of his bones.');

  const start = Math.min(...tracks.map(track => track.times[0])), duration = Math.max(...tracks.map(track => track.times.at(-1)!)) - start;
  if (start > 0) notes.push(`Removed ${start.toFixed(2)} s of empty time at the start.`);
  const root = [...to.bones.values()].find(bone => !bone.parent)!, travel = tracks.find(track => track.node === root.index && track.path === 'translation');
  if (travel && travel.interpolation !== 'CUBICSPLINE') {
    const metres = new Vector3().setFromMatrixScale(root.above!).x, v = travel.values, end = v.length - 3;
    const walked = Math.hypot(v[end] - v[0], v[end + 2] - v[2]) * metres;
    if (walked > .25) notes.push(`He ends ${walked.toFixed(2)} m from where he starts. If the board moves him during this clip, add --in-place.`);
  }

  const chunks = [pad(target.bin)], inputs = new Map<string, number>();
  let length = chunks[0].length;
  const store = (values: Float32Array, type: string, bounds: boolean) => {
    const bytes = Buffer.from(values.buffer, values.byteOffset, values.byteLength);
    target.json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length });
    chunks.push(bytes);
    length += bytes.length;
    return target.json.accessors.push({ bufferView: target.json.bufferViews.length - 1, componentType: 5126, count: values.length / SIZES[type], type,
      ...bounds ? { min: [values[0]], max: [values.at(-1)!] } : {} }) - 1;
  };
  const added: NonNullable<Gltf['animations']>[number] = { name, channels: [], samplers: [] };
  for (const track of tracks) {
    const size = track.path === 'rotation' ? 4 : 3;
    let times = track.times.map(time => time - start), { values, interpolation } = track;
    if (interpolation !== 'CUBICSPLINE' && values.every((value, i) => value === values[i % size])) { // One key is enough for a still bone.
      times = new Float32Array([0]); values = values.slice(0, size); interpolation = 'STEP';
    }
    const key = times.join();
    if (!inputs.has(key)) inputs.set(key, store(times, 'SCALAR', true));
    added.channels.push({ sampler: added.samplers.length, target: { node: track.node, path: track.path } });
    added.samplers.push({ input: inputs.get(key)!, output: store(values, size === 4 ? 'VEC4' : 'VEC3', false), interpolation });
  }
  target.bin = Buffer.concat(chunks);
  target.json.buffers[0].byteLength = target.bin.length;
  if (existing >= 0) { animations[existing] = added; compact(target); } else animations.push(added);
  const file = serialize(target);
  return { file, name, duration, notes, addedBytes: file.length - targetFile.length };
}
