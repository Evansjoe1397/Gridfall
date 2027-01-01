import type * as THREE from 'three';
import { loadGameModel } from './game-assets.ts';
import type { CharacterLook, LookCharacter } from '../shared/character-look.ts';

/** The figure for a look, or undefined for the classic model. A look that cannot load also falls back to it. */
export async function loadCharacterLook(character: LookCharacter, look: CharacterLook): Promise<THREE.Group | undefined> {
  if (look === 'classic') return undefined;
  try {
    const figure = (await loadGameModel(`models/${character}-${look}.glb`)).scene;
    // Lunges and falls carry hair, head and cowl out of their small bind-pose bounds while the figure is still in view.
    for (const name of ['Look_hair', 'Look_face', 'Look_cowl']) {
      const part = figure.getObjectByName(name);
      if (part) part.frustumCulled = false;
    }
    return figure;
  } catch (error) {
    console.warn(`Failed to load ${character}'s ${look} model; showing the classic one.`, error);
    return undefined;
  }
}
