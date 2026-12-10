import type { HotseatCharacterId } from '../shared/game.ts';

export type PortraitCharacter = HotseatCharacterId | 'dummy';
type Point = readonly [x: number, y: number];
type FadeRange = readonly [start: number, full: number];
type Stain = readonly [x: number, y: number, width: number, height: number, angle: number];
type Mark = { width: number; path: readonly Point[] };
type Material = 'skin' | 'orc' | 'spectral' | 'bone' | 'metal';
export type PortraitDamageLayer = 'wear' | 'injury' | 'critical';

type PortraitDamage = {
  facesLeft: boolean;
  material: Material;
  wear: { fade: FadeRange; stains: readonly Stain[] };
  injury: { fade: FadeRange; marks: readonly Mark[] };
  critical: { fade: FadeRange; marks: readonly Mark[]; flow?: Mark };
};

// Measurements are percentages of the uncropped profile artwork, in its original orientation.
export const hudPortraitDamage: Record<PortraitCharacter, PortraitDamage> = {
  orkk: {
    facesLeft: true, material: 'orc',
    // Bruise the forehead and outer cheek. The open cut runs down the temple outside the tusk.
    wear: { fade: [.02, .24], stains: [[51.5, 28, 9, 5.6, -30], [57.5, 38, 5.2, 5.9, -23]] },
    injury: { fade: [.25, .57], marks: [
      { width: 2.1, path: [[54.3, 23.4], [52.8, 25.7], [53.8, 27.6], [51.3, 30.2], [49.8, 31.6]] },
      { width: 1.45, path: [[58.8, 35], [56.7, 36.9], [58, 38.2], [56.8, 40.3]] },
    ] },
    critical: { fade: [.51, .85], marks: [
      { width: 1.7, path: [[41.8, 25.5], [40.6, 28], [41.2, 29.7], [39.7, 31.7]] },
    ], flow: { width: 2.25, path: [[57.7, 37.9], [58.6, 40.1], [58, 42.4], [59.1, 44.7], [59.4, 47]] } },
  },
  shinobi: {
    facesLeft: true, material: 'skin',
    // Most of the head is covered. Blood runs into the collar along the exposed cheek.
    wear: { fade: [.12, .60], stains: [[57.7, 37, 3.5, 4.6, -25], [26, 59, 5.7, 4, 20]] },
    injury: { fade: [.42, .73], marks: [{ width: 1.15, path: [[57.3, 32.4], [56.7, 35.4], [58.5, 37.5], [58, 41]] }] },
    critical: { fade: [.66, .97], marks: [{ width: .9, path: [[60, 41.5], [61.5, 44.5], [62, 47]] }],
      flow: { width: 1.35, path: [[58, 40], [59, 42.5], [59.3, 45.5], [60.6, 49], [61, 52]] } },
  },
  magician: {
    facesLeft: false, material: 'skin',
    // Exposed cheek below the hat brim, clear of the glowing eye.
    wear: { fade: [.09, .50], stains: [[59, 55, 5.3, 5.1, -25], [58, 73, 3.4, 5.2, 24]] },
    injury: { fade: [.31, .65], marks: [{ width: 1.35, path: [[56.8, 50.6], [58.6, 53.8], [61.5, 55], [62.4, 58.5]] }] },
    critical: { fade: [.57, .94], marks: [{ width: .85, path: [[56.1, 57.8], [54.9, 60], [56.6, 62.7]] }],
      flow: { width: 1.4, path: [[60.8, 55], [60, 59.2], [60.2, 62.5], [58.2, 66.4], [58.8, 70.7]] } },
  },
  'john-christ': {
    facesLeft: false, material: 'skin',
    // The cheek between the ear and eye, above the white beard.
    wear: { fade: [.14, .59], stains: [[51, 46, 4.4, 4.6, 20], [75, 78, 6, 3.8, -25]] },
    injury: { fade: [.38, .71], marks: [{ width: 1.25, path: [[50, 41.8], [51.9, 44.7], [51.4, 47.2], [54.5, 49.7]] }] },
    critical: { fade: [.62, .96], marks: [{ width: .8, path: [[49, 48.4], [49.6, 50.4], [51, 52.7]] }],
      flow: { width: 1.3, path: [[52.5, 47.9], [53.4, 50.7], [52.8, 53.5], [54.1, 56.5]] } },
  },
  spectre: {
    facesLeft: false, material: 'spectral',
    // The dark chest and upper arm let the blue tears read against the violet body.
    wear: { fade: [.11, .54], stains: [[69, 61, 5, 6.5, -18], [34, 74, 4, 6, 25]] },
    injury: { fade: [.29, .62], marks: [{ width: 1.55, path: [[66, 50], [64.5, 55], [68.5, 58], [66.5, 62.5], [71.3, 66]] }] },
    critical: { fade: [.53, .94], marks: [
      { width: 1.1, path: [[34, 67], [32, 72], [35.5, 74.5], [33.5, 79], [39, 83]] },
      { width: .7, path: [[67, 62], [63.7, 65.4], [62.9, 69.5]] },
    ], flow: { width: 1.75, path: [[70.8, 65.2], [71.9, 69.8], [74.3, 73.4], [74.6, 77.1], [77.7, 81]] } },
  },
  wreckna: {
    facesLeft: false, material: 'bone',
    // Fissures follow the forehead and cheekbone. The teeth are separate from the fractures.
    wear: { fade: [.15, .58], stains: [[61.5, 30.3, 4.4, 4.4, 20], [67, 43, 3, 3.3, -18]] },
    injury: { fade: [.37, .72], marks: [
      { width: 1.1, path: [[62, 26.4], [63.3, 29.3], [60.8, 31.1], [62.2, 33.9]] },
      { width: .55, path: [[63, 29.4], [65.7, 29.3], [67.6, 31.3]] },
    ] },
    critical: { fade: [.62, .97], marks: [
      { width: 1.15, path: [[67.6, 40.8], [65.5, 43.2], [66.8, 45.3], [65, 48.7]] },
      { width: .85, path: [[76, 71], [74, 75.2], [77.6, 77.1], [76.2, 80.8]] },
    ] },
  },
  merylin: {
    facesLeft: true, material: 'skin',
    // Outer cheek, away from the mouth, then a second nick above the jaw.
    wear: { fade: [.08, .49], stains: [[54, 47, 5.2, 4.6, 14], [58, 60, 3.1, 4.7, -27]] },
    injury: { fade: [.32, .63], marks: [{ width: 1.25, path: [[55, 42.7], [54.7, 45.5], [52.4, 46.9], [53.3, 50.1]] }] },
    critical: { fade: [.57, .94], marks: [{ width: .8, path: [[56, 49.6], [55.4, 52.6], [56.8, 55]] }],
      flow: { width: 1.3, path: [[53.3, 49.2], [54.6, 52.5], [54.7, 55.7], [56.4, 58.3], [57.3, 61.7]] } },
  },
  fyrebanks: {
    facesLeft: true, material: 'skin',
    // Stay clear of the monocle and follow the edge of the exposed cheek toward the beard.
    wear: { fade: [.09, .55], stains: [[63.8, 44, 4.3, 4.8, 16], [76, 69, 7, 3.4, -30]] },
    injury: { fade: [.34, .69], marks: [{ width: 1.35, path: [[65.2, 39.9], [63.8, 43], [65.8, 45.7], [64.4, 48.7]] }] },
    critical: { fade: [.60, .95], marks: [{ width: .85, path: [[68.3, 43.8], [67.1, 46.3], [67.9, 49]] }],
      flow: { width: 1.25, path: [[65.5, 46.7], [66.2, 49], [66.1, 52.1], [65.2, 55.5], [65.7, 58]] } },
  },
  kazka: {
    facesLeft: false, material: 'skin',
    wear: { fade: [.13, .56], stains: [[60, 41.5, 3.9, 3.3, -20], [35.5, 57, 3.2, 4.4, 18]] },
    injury: { fade: [.39, .71], marks: [{ width: 1.05, path: [[60.5, 38.4], [59.7, 41], [61.3, 43.2], [59.6, 45.3]] }] },
    critical: { fade: [.65, .96], marks: [{ width: .8, path: [[38.5, 41.3], [40.3, 43.6], [39.6, 45.2]] }],
      flow: { width: 1.15, path: [[60.2, 43.8], [60.8, 46.5], [59.2, 49.9], [57.6, 52.9]] } },
  },
  dummy: {
    facesLeft: false, material: 'metal',
    wear: { fade: [.11, .56], stains: [[58, 52, 10, 7, -25], [52, 26, 5, 4, 12]] },
    injury: { fade: [.35, .70], marks: [{ width: 1.9, path: [[68, 47], [61, 49], [57, 54], [52, 57]] }] },
    critical: { fade: [.61, .96], marks: [
      { width: 1.4, path: [[58, 22], [55, 26], [57, 29], [53, 33]] },
      { width: 1.3, path: [[65, 57], [60, 61], [59, 64], [54, 69]] },
    ] },
  },
};

const palettes: Record<Material, { shadow: string; shade: string; rim: string; core: string; shine: string }> = {
  skin: { shadow: '#301124', shade: '#94392c', rim: '#a04b43', core: '#5f0e24', shine: '#d57063' },
  orc: { shadow: '#380d24', shade: '#a34243', rim: '#de9976', core: '#7a1226', shine: '#ffa784' },
  spectral: { shadow: '#0c1541', shade: '#10458c', rim: '#258afa', core: '#1689e5', shine: '#b4f3ff' },
  bone: { shadow: '#292137', shade: '#54415d', rim: '#b8a1c2', core: '#261b32', shine: '#91ccef' },
  metal: { shadow: '#11151c', shade: '#313d4d', rim: '#677b91', core: '#151e2a', shine: '#b2d6e9' },
};

function moveAlong(ctx: CanvasRenderingContext2D, path: readonly Point[], xOffset = 0, yOffset = 0) {
  ctx.beginPath();
  ctx.moveTo(path[0][0] + xOffset, path[0][1] + yOffset);
  for (const [x, y] of path.slice(1)) ctx.lineTo(x + xOffset, y + yOffset);
}

function paintStain(ctx: CanvasRenderingContext2D, [x, y, width, height, angle]: Stain, shade: string, shadow: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle * Math.PI / 180);
  ctx.scale(width, height);
  const stain = ctx.createRadialGradient(-.18, .09, .06, 0, 0, 1);
  stain.addColorStop(0, shadow + 'b8');
  stain.addColorStop(.44, shade + '87');
  stain.addColorStop(.76, shade + '40');
  stain.addColorStop(1, shade + '00');
  ctx.fillStyle = stain;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function paintMark(ctx: CanvasRenderingContext2D, mark: Mark, palette: typeof palettes.skin, fluid: boolean, lit: boolean) {
  if (lit) {
    moveAlong(ctx, mark.path);
    ctx.lineWidth = mark.width * 2.6;
    ctx.strokeStyle = palette.rim + '60';
    ctx.stroke();
  }

  const { path, width } = mark;
  for (let i = 1; i < path.length; i++) {
    // A cut loses its width at either end. Runoff narrows as it leaves the cut.
    const segment = [path[i - 1], path[i]];
    const thickness = fluid ? width * (1 - (i - 1) / path.length * .54)
      : width * (i === 1 || i === path.length - 1 ? .72 : 1);
    moveAlong(ctx, segment, .24, .28);
    ctx.lineWidth = thickness * 1.25;
    ctx.strokeStyle = palette.rim + '96';
    ctx.stroke();
    moveAlong(ctx, segment);
    ctx.lineWidth = thickness;
    ctx.strokeStyle = palette.core;
    ctx.stroke();
    moveAlong(ctx, segment, -.2, -.22);
    ctx.lineWidth = thickness * (fluid ? .42 : .33);
    ctx.strokeStyle = palette.shine + (lit ? 'df' : '92');
    ctx.stroke();
  }

  if (fluid) {
    const [x, y] = path[path.length - 1];
    ctx.beginPath();
    ctx.ellipse(x, y, width * .56, width * .86, -.25, 0, Math.PI * 2);
    ctx.fillStyle = palette.core;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - width * .16, y - width * .2, width * .16, width * .34, -.25, 0, Math.PI * 2);
    ctx.fillStyle = palette.shine + 'ca';
    ctx.fill();
  }
}

export function paintHudPortraitDamage(ctx: CanvasRenderingContext2D, character: PortraitCharacter, layer: PortraitDamageLayer) {
  const design = hudPortraitDamage[character];
  const palette = palettes[design.material];
  ctx.save();
  ctx.scale(ctx.canvas.width / 100, ctx.canvas.height / 100);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (layer === 'wear') {
    for (const stain of design.wear.stains) paintStain(ctx, stain, palette.shade, palette.shadow);
  } else {
    // A spectral tear emits light from its edges. Bone and metal retain hard edges.
    const lit = design.material === 'spectral';
    for (const mark of design[layer].marks) paintMark(ctx, mark, palette, false, lit);
    if (layer === 'critical' && design.critical.flow) paintMark(ctx, design.critical.flow, palette, true, lit);
  }
  ctx.restore();
}
