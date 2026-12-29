import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { artworkForCharacters, assetsForScene } from './game-asset-catalog.ts';
import { retryAssetLoad } from './retry-asset-load.ts';
import { registerModelTemplate } from './model-resources.ts';
import { prepareCrateFractures } from './crate-fracture.ts';

const models = new Map<string, Promise<GLTF>>();
const textures = new Map<string, Promise<THREE.Texture>>();
const artworkImages = new Map<string, Promise<HTMLImageElement>>();

function prepareArtwork(url: string) {
  let promise = artworkImages.get(url);
  if (!promise) {
    promise = retryAssetLoad(url, value => new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => image.decode().then(() => resolve(image), reject);
      image.onerror = () => reject(new Error(`Could not load image ${value}`));
      image.src = value;
    })).catch(error => { artworkImages.delete(url); throw error; });
    artworkImages.set(url, promise);
  }
  return promise;
}

/** Reuse the decoded startup image for in-world UI such as the Lich's tomb. */
export async function loadGameArtworkTexture(url: string) {
  const texture = new THREE.Texture(await prepareArtwork(url));
  texture.needsUpdate = true;
  return texture;
}
type AssetActivity = { pending: number; blocking: number; error?: unknown; progress?: AssetProgress; status?: string };
let activity: AssetActivity = { pending: 0, blocking: 0 };
const preparations = new Set<Promise<unknown>>();
let activityListener: ((activity: AssetActivity) => void) | undefined;

export function onGameAssetActivity(listener: (activity: AssetActivity) => void) {
  activityListener = listener;
  listener(activity);
}

export function setAssetPreparationStatus(status?: string) {
  activity = { ...activity, status };
  activityListener?.(activity);
}

export function trackGameAssetPreparation<T>(promise: Promise<T>, blocking = false): Promise<T> {
  preparations.add(promise);
  activity = { ...activity, pending: activity.pending + 1, blocking: activity.blocking + Number(blocking) };
  activityListener?.(activity);
  return promise.then(value => {
    preparations.delete(promise);
    activity = { ...activity, pending: activity.pending - 1, blocking: activity.blocking - Number(blocking) };
    activityListener?.(activity);
    return value;
  }, error => {
    preparations.delete(promise);
    activity = { pending: activity.pending - 1, blocking: activity.blocking - Number(blocking), error };
    activityListener?.(activity);
    throw error;
  });
}

/** Include nested attachments (weapons/forms) created by the previous batch. */
export async function settleGameAssetPreparations() {
  while (preparations.size) await Promise.all([...preparations]);
}

function assetKey(url: string) {
  const path = url.split('?')[0];
  return path.startsWith(import.meta.env.BASE_URL) ? path.slice(import.meta.env.BASE_URL.length) : path;
}

function assetUrl(key: string) {
  return `${import.meta.env.BASE_URL}${__GRIDFALL_ASSETS__[key]?.url ?? key}`;
}

/** Share parsed templates, not just downloaded bytes, with all scene builders. */
export function loadGameModel(url: string): Promise<GLTF> {
  const key = assetKey(url);
  let promise = models.get(key);
  if (!promise) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    promise = trackGameAssetPreparation(retryAssetLoad(assetUrl(key), value => loader.loadAsync(value)).then(async asset => {
      registerModelTemplate(asset.scene);
      if (key === 'models/arena-crate-square.glb') await prepareCrateFractures(asset.scene);
      return asset;
    })).catch(error => {
      models.delete(key);
      throw error;
    });
    models.set(key, promise);
  }
  return promise;
}

function loadTextureSource(key: string) {
  let promise = textures.get(key);
  if (!promise) {
    promise = trackGameAssetPreparation(retryAssetLoad(assetUrl(key), value => new THREE.TextureLoader().loadAsync(value))).catch(error => {
      textures.delete(key);
      throw error;
    });
    textures.set(key, promise);
  }
  return promise;
}

/** Each owner may change wrapping/filtering without mutating another material. */
export async function loadGameTexture(url: string): Promise<THREE.Texture> {
  return (await loadTextureSource(assetKey(url))).clone();
}

export type AssetProgress = { completed: number; total: number; loadedBytes: number; totalBytes: number; path: string };

const preparedScenes = new Map<string, Promise<void>>();

export function prepareGameResources(arena: string | undefined, characters: readonly string[]) {
  const roster = [...new Set(characters)].sort();
  const key = `${arena ?? 'archive'}:${roster.join(',')}`;
  let promise = preparedScenes.get(key);
  if (!promise) {
    promise = trackGameAssetPreparation(prepareResources(arena, roster).then(() => {
      // Constructors request their own character; startup already completed those
      // exact resources. Avoid restarting progress/attachment batches on hover.
      if (!arena) for (const character of roster) preparedScenes.set(`archive:${character}`, Promise.resolve());
    })).catch(error => {
      preparedScenes.delete(key);
      throw error;
    });
    preparedScenes.set(key, promise);
  }
  return promise;
}

async function prepareResources(arena: string | undefined, characters: readonly string[]) {
  setAssetPreparationStatus();
  const artwork = import.meta.glob<string>([
    './assets/combat-portraits/*.{avif,png,webp}',
    './assets/character-profiles/*.{avif,png,webp,svg}',
    './assets/icons/*.{png,svg}',
  ], { eager: true, query: '?url', import: 'default' });
  const entries = [
    ...assetsForScene(arena, characters).map(path => ({
      path, url: assetUrl(path),
      // Vite can hot-reload the catalog before regenerating its startup manifest.
      bytes: __GRIDFALL_ASSETS__[path]?.bytes ?? 0,
    })),
    ...Object.entries(artwork).filter(([path]) => artworkForCharacters(path, characters))
      .map(([path, url]) => ({ path, url, bytes: __GRIDFALL_ARTWORK_BYTES__[path] })),
  ];
  const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  let next = 0, completed = 0, loadedBytes = 0;
  const report = (path: string) => {
    activity = { ...activity, progress: { completed, total: entries.length, loadedBytes, totalBytes, path } };
    activityListener?.(activity);
  };
  report('');
  // Startup passes the complete visible roster; only arena resources wait for a match.
  const results = await Promise.allSettled(Array.from({ length: 3 }, async () => {
    while (next < entries.length) {
      const { path, url, bytes } = entries[next++];
      if (path.endsWith('.glb')) await loadGameModel(`${import.meta.env.BASE_URL}${path}`);
      else if (path.startsWith('textures/')) await loadTextureSource(path);
      else await prepareArtwork(url);
      completed++;
      loadedBytes += bytes;
      report(path);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }));
  const failure = results.find(result => result.status === 'rejected');
  if (failure?.status === 'rejected') throw failure.reason;
}
