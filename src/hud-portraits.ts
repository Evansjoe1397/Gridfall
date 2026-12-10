import type { HotseatCharacterId, PlayerId } from '../shared/game.ts';

type PortraitCharacter = HotseatCharacterId | 'dummy';

const portraitArt: Record<PortraitCharacter, { facesLeft: boolean; wound: [number, number]; magic?: boolean }> = {
  orkk: { facesLeft: true, wound: [53, 39] },
  shinobi: { facesLeft: true, wound: [60, 34] },
  magician: { facesLeft: false, wound: [61, 54] },
  'john-christ': { facesLeft: false, wound: [66, 53] },
  spectre: { facesLeft: false, wound: [56, 43], magic: true },
  wreckna: { facesLeft: false, wound: [64, 39], magic: true },
  merylin: { facesLeft: true, wound: [51, 47] },
  fyrebanks: { facesLeft: true, wound: [55, 45] },
  kazka: { facesLeft: false, wound: [55, 41], magic: true },
  dummy: { facesLeft: false, wound: [54, 33], magic: true },
};

const clamp = (value: number) => Math.max(0, Math.min(1, value));

export function hudPortraitCondition(hp: number, maxHp: number) {
  const remaining = maxHp > 0 ? clamp(hp / maxHp) : 0;
  const lost = 1 - remaining;
  return {
    defeated: remaining === 0,
    bruising: clamp((lost - .06) / .48),
    bleeding: clamp((lost - .4) / .44),
    breathSeconds: 3.8 - lost * 2.5,
    breathRise: 1 + lost * 4,
    breathScale: 1.01 + lost * .05,
  };
}

export function hudPortraitFlip(character: PortraitCharacter, side: 'left' | 'right') {
  return portraitArt[character].facesLeft === (side === 'left');
}

type PortraitSlot = {
  key: string;
  hp: number;
  maxHp: number;
  body: HTMLElement;
  reaction?: Animation;
};

const slots = new WeakMap<HTMLElement, PortraitSlot>();

export function renderHudPortrait(root: HTMLElement, player: {
  id: PlayerId; character: PortraitCharacter; hp: number; maxHp: number;
}, options: {
  imageUrl?: string; color: string; side: 'left' | 'right'; active: boolean; identity: string; updateHealth: boolean;
}) {
  root.classList.toggle('is-active', options.active);
  let slot = slots.get(root);
  if (slot?.key !== options.identity) {
    slot?.reaction?.cancel();
    const art = portraitArt[player.character];
    root.classList.toggle('is-mirrored', hudPortraitFlip(player.character, options.side));
    root.classList.toggle('is-magical', Boolean(art.magic));
    root.style.setProperty('--portrait-color', options.color);
    root.style.setProperty('--wound-x', `${art.wound[0]}%`);
    root.style.setProperty('--wound-y', `${art.wound[1]}%`);

    const body = document.createElement('div');
    body.className = 'hud-portrait-reaction';
    const breath = document.createElement('div');
    breath.className = 'hud-portrait-breath';
    if (options.imageUrl) {
      const image = new Image();
      image.className = 'hud-portrait-art';
      image.alt = '';
      image.src = options.imageUrl;
      image.draggable = false;
      breath.append(image);
    } else {
      const dummy = document.createElement('div');
      dummy.className = 'hud-portrait-dummy';
      breath.append(dummy);
    }
    breath.insertAdjacentHTML('beforeend', '<i class="hud-portrait-bruises"></i><i class="hud-portrait-cuts"></i><i class="hud-portrait-bleed"></i>');
    body.append(breath);
    root.replaceChildren(body);
    root.hidden = false;
    slot = { key: options.identity, body, hp: player.hp, maxHp: player.maxHp };
    slots.set(root, slot);
    applyHealth();
    return;
  }
  if (!options.updateHealth || (slot.hp === player.hp && slot.maxHp === player.maxHp)) return;
  const hpChange = player.hp - slot.hp;
  slot.hp = player.hp;
  slot.maxHp = player.maxHp;
  applyHealth();
  if (!hpChange || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  slot.reaction?.cancel();
  const flinch = options.side === 'left' ? -1 : 1;
  const hit = Math.min(7, 2 + Math.abs(hpChange) * .55);
  slot.reaction = slot.body.animate(hpChange < 0 ? [
    { transform: 'none', filter: 'none' },
    { transform: `translateX(${hit * flinch}px) rotate(${hit * flinch * .55}deg)`,
      filter: 'brightness(1.35) saturate(1.5) sepia(.18)', offset: .25 },
    { transform: 'none', filter: 'none' },
  ] : [
    { filter: 'none' },
    { filter: 'brightness(1.2) drop-shadow(0 0 5px #91dab6)', offset: .3 },
    { filter: 'none' },
  ], { duration: hpChange < 0 ? 350 : 640, easing: 'ease-out' });

  function applyHealth() {
    const condition = hudPortraitCondition(player.hp, player.maxHp);
    root.classList.toggle('is-defeated', condition.defeated);
    root.classList.toggle('is-bleeding', condition.bleeding > 0 && !condition.defeated);
    root.style.setProperty('--portrait-bruising', String(condition.bruising));
    root.style.setProperty('--portrait-bleeding', String(condition.bleeding));
    root.style.setProperty('--breath-period', `${condition.breathSeconds}s`);
    root.style.setProperty('--breath-rise', `-${condition.breathRise}px`);
    root.style.setProperty('--breath-scale', String(condition.breathScale));
  }
}
