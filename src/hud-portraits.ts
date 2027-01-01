import { hudPortraitDamage, paintHudPortraitDamage, type PortraitCharacter, type PortraitDamageLayer } from './hud-portrait-damage.ts';

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const damageLayers: readonly PortraitDamageLayer[] = ['wear', 'injury', 'critical'];

export function hudPortraitCondition(character: PortraitCharacter, hp: number, maxHp: number) {
  const remaining = maxHp > 0 ? clamp(hp / maxHp) : 0;
  const lost = 1 - remaining;
  const design = hudPortraitDamage[character];
  const fade = ([start, full]: readonly [number, number]) => {
    const progress = clamp((lost - start) / (full - start));
    return progress * progress * (3 - 2 * progress);
  };
  const living = design.material === 'skin' || design.material === 'orc';
  return {
    defeated: remaining === 0,
    wear: fade(design.wear.fade),
    injury: fade(design.injury.fade),
    critical: fade(design.critical.fade),
    breathSeconds: living ? 3.8 - lost * 2.35 : 4.4 - lost * .95,
    breathRise: living ? .75 + lost * 3.75 : .4 + lost * 1.1,
    breathScale: living ? 1.01 + lost * .045 : 1.005 + lost * .012,
  };
}

export function hudPortraitFlip(character: PortraitCharacter, side: 'left' | 'right') {
  return hudPortraitDamage[character].facesLeft === (side === 'left');
}

type PortraitSlot = {
  key: string;
  hp: number;
  maxHp: number;
  body: HTMLElement;
  reaction?: Animation;
};

const slots = new WeakMap<HTMLElement, PortraitSlot>();

function buildPortraitArtwork(breath: HTMLElement, character: PortraitCharacter, imageUrl?: string, look?: string) {
  if (!imageUrl) {
    const dummy = document.createElement('div');
    dummy.className = 'hud-portrait-dummy';
    breath.append(dummy);
  }
  const image = imageUrl ? new Image() : undefined;
  if (image) {
    image.className = 'hud-portrait-art';
    image.alt = '';
    image.draggable = false;
    breath.append(image);
  }
  const paintLayers = () => {
    for (const layer of damageLayers) {
      const canvas = document.createElement('canvas');
      canvas.className = `hud-portrait-damage hud-portrait-damage-${layer}`;
      canvas.width = 240;
      canvas.height = image ? Math.round(canvas.width * image.naturalHeight / image.naturalWidth) : canvas.width;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      paintHudPortraitDamage(ctx, character, layer, look);
      if (image) {
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      } else {
        canvas.classList.add('hud-portrait-damage-dummy');
      }
      breath.append(canvas);
    }
  };
  if (image && imageUrl) {
    image.addEventListener('load', paintLayers, { once: true });
    image.src = imageUrl;
  } else {
    paintLayers();
  }
}

export function renderHudPortrait(root: HTMLElement, player: { character: PortraitCharacter; hp: number; maxHp: number }, options: {
  imageUrl?: string; color: string; side: 'left' | 'right'; active: boolean; identity: string; updateHealth: boolean; look?: string;
}) {
  root.classList.toggle('is-active', options.active);
  let slot = slots.get(root);
  const key = `${options.identity}:${options.look ?? ''}`;
  if (slot?.key !== key) {
    slot?.reaction?.cancel();
    root.dataset.character = player.character;
    root.dataset.look = options.look ?? 'classic';
    root.classList.toggle('is-mirrored', hudPortraitFlip(player.character, options.side));
    root.classList.toggle('is-spectral', hudPortraitDamage[player.character].material === 'spectral');
    root.style.setProperty('--portrait-color', options.color);

    const body = document.createElement('div');
    body.className = 'hud-portrait-reaction';
    const breath = document.createElement('div');
    breath.className = 'hud-portrait-breath';
    buildPortraitArtwork(breath, player.character, options.imageUrl, options.look);
    body.append(breath);
    root.replaceChildren(body);
    root.hidden = false;
    slot = { key, body, hp: player.hp, maxHp: player.maxHp };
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
      filter: 'brightness(1.28) saturate(1.27)', offset: .25 },
    { transform: 'none', filter: 'none' },
  ] : [
    { filter: 'none' },
    { filter: 'brightness(1.2) drop-shadow(0 0 5px #91dab6)', offset: .3 },
    { filter: 'none' },
  ], { duration: hpChange < 0 ? 350 : 640, easing: 'ease-out' });

  function applyHealth() {
    const condition = hudPortraitCondition(player.character, player.hp, player.maxHp);
    root.classList.toggle('is-defeated', condition.defeated);
    root.classList.toggle('is-critically-damaged', condition.critical > 0 && !condition.defeated);
    for (const layer of damageLayers) root.style.setProperty(`--portrait-${layer}`, String(condition[layer]));
    root.style.setProperty('--breath-period', `${condition.breathSeconds}s`);
    root.style.setProperty('--breath-rise', `-${condition.breathRise}px`);
    root.style.setProperty('--breath-scale', String(condition.breathScale));
  }
}
