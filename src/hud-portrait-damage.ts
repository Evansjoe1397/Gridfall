import type { HotseatCharacterId } from '../shared/game.ts';

export type PortraitCharacter = HotseatCharacterId | 'dummy';
type Point = readonly [x: number, y: number];
type FadeRange = readonly [start: number, full: number];
type Stain = readonly [x: number, y: number, width: number, height: number, angle: number];
type Mark = { width: number; path: readonly Point[]; surface?: 'cloth' | 'armor' | 'glass' | 'ember' };
type Fragment = readonly [x: number, y: number, size: number, angle: number];
type Material = 'skin' | 'orc' | 'spectral' | 'bone' | 'metal';
export type PortraitDamageLayer = 'wear' | 'injury' | 'critical';

type DamageStage = {
  fade: FadeRange;
  stains?: readonly Stain[];
  soaks?: readonly Stain[];
  marks?: readonly Mark[];
  fragments?: readonly Fragment[];
  flow?: Mark;
};

type PortraitDamage = {
  facesLeft: boolean;
  material: Material;
} & Record<PortraitDamageLayer, DamageStage>;

// Measurements are percentages of the uncropped profile artwork, in its original orientation.
export const hudPortraitDamage: Record<PortraitCharacter, PortraitDamage> = {
  orkk: {
    facesLeft: true, material: 'orc',
    // Bruise the forehead and outer cheek. The open cut runs down the temple outside the tusk.
    wear: { fade: [.02, .24], stains: [[51.5, 28, 9, 5.6, -30], [57.5, 38, 5.2, 5.9, -23]] },
    injury: { fade: [.25, .57], soaks: [[24.7, 62.1, 5.5, 8, -29]], marks: [
      { width: 2.1, path: [[54.3, 23.4], [52.8, 25.7], [53.8, 27.6], [51.3, 30.2], [49.8, 31.6]] },
      { width: 1.45, path: [[58.8, 35], [56.7, 36.9], [58, 38.2], [56.8, 40.3]] },
      { surface: 'cloth', width: 3.3, path: [[20, 53], [23.6, 57], [22.9, 60], [26.9, 64.2], [26, 67.4], [29, 71]] },
    ] },
    critical: { fade: [.51, .85], soaks: [[28.3, 69, 6.2, 10.4, -32], [21.2, 60, 3.3, 6.1, 13]], marks: [
      { width: 1.7, path: [[41.8, 25.5], [40.6, 28], [41.2, 29.7], [39.7, 31.7]] },
      { surface: 'cloth', width: 2.3, path: [[26.9, 64.2], [29.8, 64.8], [30.4, 68.5], [34.1, 71.8]] },
    ], flow: { width: 2.25, path: [[57.7, 37.9], [58.6, 40.1], [58, 42.4], [59.1, 44.7], [59.4, 47]] } },
  },
  shinobi: {
    facesLeft: true, material: 'skin',
    // The hood and layered armor take the first hits. Blood reaches the light inner collar.
    wear: { fade: [.03, .30], marks: [
      { surface: 'armor', width: 1.65, path: [[14, 56], [21, 55], [27, 57], [30, 56]] },
      { surface: 'armor', width: .8, path: [[14, 61], [21, 60], [25, 61]] },
    ] },
    injury: { fade: [.20, .52], soaks: [[61, 57.2, 4.4, 8, 8]], marks: [
      { surface: 'cloth', width: 3.15, path: [[62, 16], [65, 22], [63.8, 27], [69, 33], [72, 36]] },
      { width: 1.8, path: [[57.3, 32.4], [56.7, 35.4], [58.5, 37.5], [58, 41]] },
    ] },
    critical: { fade: [.48, .84], soaks: [[64.7, 65.7, 7, 12.2, -29], [53.1, 73, 3.7, 10, -22]], marks: [
      { surface: 'armor', width: 3.25, path: [[29, 49], [27, 55], [28.5, 58], [22, 64], [21, 69]] },
      { surface: 'armor', width: 1.1, path: [[28.5, 58], [34, 60], [36, 63]] },
      { surface: 'cloth', width: 4.7, path: [[72, 56], [70.1, 61], [65.5, 63.5], [66.2, 67.8], [60.5, 71.6], [55.8, 73]] },
    ], flow: { width: 2.65, path: [[58, 40], [59, 43], [59.5, 48], [61.7, 52], [62, 58]] } },
  },
  magician: {
    facesLeft: false, material: 'skin',
    wear: { fade: [.04, .31], stains: [[60, 55, 7, 7.5, -25]], marks: [
      { surface: 'cloth', width: 1, path: [[49, 37], [53, 35], [55.8, 35]] },
    ] },
    injury: { fade: [.21, .55], soaks: [[83.1, 83.1, 5.2, 8.2, -24]], marks: [
      { width: 2.35, path: [[56.8, 50.6], [58.6, 53.8], [61.5, 55], [62.4, 58.5]] },
      { surface: 'cloth', width: 2.35, path: [[51, 18], [53, 23], [50.7, 27], [53, 31], [51, 36]] },
    ] },
    critical: { fade: [.49, .85], stains: [[57.5, 68, 4.4, 6.5, 24]],
      soaks: [[84, 88, 8.8, 10, -24], [56.3, 84, 4.1, 8.8, -17]], marks: [
      { surface: 'cloth', width: 4.7, path: [[81, 75], [86, 78], [82.5, 83], [85.3, 86.2], [85, 92]] },
      { surface: 'cloth', width: 2.15, path: [[57.9, 83], [56, 87.1], [58.2, 89], [57.3, 92.6]] },
      { width: 1.5, path: [[56.1, 55.7], [54.9, 60], [56.6, 62.7]] },
    ], flow: { width: 2.45, path: [[60.8, 55], [60, 59.2], [60.2, 62.5], [58.2, 66.4], [58.8, 70.7]] } },
  },
  'john-christ': {
    facesLeft: false, material: 'skin',
    wear: { fade: [.03, .29], stains: [[51, 46, 6.3, 6.2, 20], [52, 24, 8, 4, -28]] },
    injury: { fade: [.21, .53], soaks: [[49.7, 69.7, 5.1, 6.2, -29]], marks: [
      { width: 2.35, path: [[49, 41.8], [51.9, 44.7], [51.4, 47.2], [55.5, 49.7]] },
      { surface: 'cloth', width: 2.9, path: [[47, 19], [53, 21], [52.5, 25], [57, 27], [60, 32]] },
    ] },
    critical: { fade: [.49, .85], soaks: [[52.6, 74, 7, 11, -31], [61.4, 77, 6.6, 7.8, 22]], marks: [
      { surface: 'cloth', width: 4.5, path: [[46, 67], [52, 69.7], [54, 73], [58.9, 72.7], [63, 77], [66, 79.4]] },
    ], flow: { width: 2.9, path: [[52.5, 47.9], [53.4, 50.7], [52.8, 54.5], [54.1, 58.9], [52.7, 64]] } },
  },
  spectre: {
    facesLeft: false, material: 'spectral',
    // Dark tears interrupt the violet silhouette. Blue essence pools beneath them.
    wear: { fade: [.03, .27], marks: [
      { width: 2, path: [[59, 32], [60.5, 35.3], [64.3, 36.6], [65.2, 40]] },
    ], fragments: [[57, 34, .8, 30], [64, 43, 1.05, -10], [67, 42, .7, 20]] },
    injury: { fade: [.18, .51], stains: [[57, 62, 9.8, 9, -16]], soaks: [[40.4, 69.4, 5, 7.9, -10]], marks: [
      { width: 4.65, path: [[61, 49], [56, 55], [59.5, 59.3], [52.2, 64], [54.5, 69], [50, 74]] },
      { width: 1.6, path: [[59.5, 59.3], [65, 59], [68, 63.7]] },
    ], fragments: [[54, 51, 1.7, 25], [48.5, 66, 1.6, -29], [62, 66.5, 1.2, 35]] },
    critical: { fade: [.46, .82], soaks: [[31.8, 75, 6.2, 11, -30], [70.4, 81.4, 7.7, 9.5, -32]], marks: [
      { width: 3.4, path: [[34, 57], [29, 64.5], [34, 68], [27.4, 74], [32, 80], [29, 84]] },
      { width: 2.3, path: [[49, 23], [53, 29], [59, 32], [58, 38], [61, 42]] },
      { width: 1.5, path: [[53, 29], [55.5, 27.5], [58, 29.5]] },
      { surface: 'cloth', width: 4.35, path: [[81.7, 72.2], [77.2, 75.1], [76.5, 78.7], [71.4, 79.8], [67, 85.3], [61, 87.9]] },
    ], flow: { width: 3.15, path: [[53.6, 67], [55.8, 70], [58.2, 74], [62, 77.4], [63.1, 81], [67.8, 85]] },
      fragments: [[31, 59, 1.3, 25], [38, 64, 2, -38], [31, 73, 1.1, -10], [64, 77, 1.6, 20], [70, 89, 1.3, -14], [57, 77, 2, -35], [46, 27, 1.3, 50]] },
  },
  wreckna: {
    facesLeft: false, material: 'bone',
    // The fracture climbs through the crown and brow. The lower split follows the jaw hinge.
    wear: { fade: [.03, .28], marks: [
      { surface: 'armor', width: 2.5, path: [[55, 14], [55.7, 18], [53.4, 20], [56.4, 22], [53, 26]] },
      { width: 1.5, path: [[60, 31.6], [61.8, 33.4], [60, 36.2]] },
    ] },
    injury: { fade: [.19, .51], stains: [[60, 30, 6, 5, -26]], soaks: [[44.1, 46.2, 4.3, 8.4, 19]], marks: [
      { width: 4.05, path: [[64, 22], [61, 26.6], [63, 29.5], [58.2, 32], [59, 36.8], [57, 39]] },
      { width: 1.4, path: [[58.2, 32], [55.6, 30.8], [52.5, 32.8]] },
      { width: 1.25, path: [[63, 29.5], [66, 29.8], [68, 32.5]] },
      { surface: 'cloth', width: 2.8, path: [[45.2, 39], [45.1, 42.3], [42.4, 46], [43.5, 49.9], [42.8, 54.1]] },
    ], fragments: [[61.5, 32.3, 1.4, 26], [64.3, 25.5, 1.05, 53], [55.2, 35.6, 1.15, 6]] },
    critical: { fade: [.47, .82], soaks: [[43, 51, 6.4, 10.2, 20], [73.5, 55, 5.4, 10, -34]], marks: [
      { width: 3.65, path: [[51, 39], [49.5, 42.8], [52.4, 44.7], [50.7, 47.8], [54.6, 51.7]] },
      { width: 1.2, path: [[52.4, 44.7], [55, 43.8], [56.2, 44.5]] },
      { surface: 'armor', width: 3.5, path: [[83, 62], [79, 65.4], [82.2, 68], [77, 72.5], [78, 76.6], [73.5, 79]] },
      { surface: 'armor', width: 1.55, path: [[82.2, 68], [86, 68.5], [89.5, 73]] },
      { surface: 'cloth', width: 4.1, path: [[68.5, 49.8], [73, 51.2], [71.5, 55.1], [75.6, 58.1], [77.8, 62]] },
    ], fragments: [[48.2, 45.8, 2.2, 35], [53, 50.4, 1.5, -10], [46.8, 51.5, 1.2, 40], [84.2, 72.8, 1.3, -15], [75.1, 75.7, 1.4, 45]] },
  },
  merylin: {
    facesLeft: true, material: 'skin',
    // Outer cheek, away from the mouth, then a second nick above the jaw.
    wear: { fade: [.03, .28], stains: [[54, 47, 6.8, 5.8, 14], [58, 60, 3.5, 5.6, -27]] },
    injury: { fade: [.20, .53], soaks: [[29.5, 83.5, 5.3, 7.3, 24]], marks: [
      { width: 2.3, path: [[55.8, 41.4], [54.7, 45.5], [52.4, 46.9], [53.3, 50.1]] },
      { surface: 'armor', width: 2.6, path: [[80, 79], [84, 82], [83, 86], [90, 89]] },
    ] },
    critical: { fade: [.48, .83], soaks: [[27.5, 88, 6.8, 9.8, 21], [44, 92, 4.3, 5.7, -23]], marks: [
      { width: 1.6, path: [[56.4, 48.6], [55.4, 52.6], [56.8, 55]] },
      { surface: 'cloth', width: 3.45, path: [[72, 19], [70, 24], [72.9, 27], [69.8, 30.7], [72.5, 35]] },
      { surface: 'cloth', width: 4.45, path: [[34, 76], [31, 81.3], [27, 83.4], [28.2, 86.7], [22, 90], [20, 94]] },
    ], flow: { width: 2.5, path: [[53.3, 49.2], [54.6, 52.5], [54.7, 55.7], [56.4, 58.3], [57.3, 63.7]] } },
  },
  fyrebanks: {
    facesLeft: true, material: 'skin',
    // The lens cracks at the impact point and the damaged fabric smolders along its seams.
    wear: { fade: [.03, .28], stains: [[62.8, 46, 7, 6, 16]], marks: [
      { surface: 'glass', width: 1.2, path: [[33, 35.2], [35.5, 36.8], [36, 40.9], [39.6, 42.1]] },
      { surface: 'ember', width: 2.75, path: [[75, 63], [77, 64], [80.2, 65.3], [81, 67]] },
    ] },
    injury: { fade: [.18, .52], soaks: [[82, 77, 6, 9.8, 23]], marks: [
      { surface: 'glass', width: 1.35, path: [[32.8, 40.2], [36, 39.5], [37.6, 37], [40.7, 36.6]] },
      { surface: 'glass', width: .9, path: [[36, 39.5], [35.5, 43.8]] },
      { surface: 'ember', width: 4.9, path: [[73, 61], [77, 64], [81, 66.3], [80, 68.4], [82.5, 71.5], [85.5, 73], [91, 73.8]] },
      { width: 2.25, path: [[60.5, 39], [60, 42], [62.8, 44.5], [61.2, 48.6]] },
    ] },
    critical: { fade: [.47, .83], soaks: [[77.1, 85, 8, 11.5, -31], [29.2, 77.1, 5.4, 8.7, -26]], marks: [
      { surface: 'ember', width: 4.5, path: [[50, 10.6], [55, 12.3], [58.3, 16.8], [60.3, 17.4], [65.2, 19], [69.4, 19.7]] },
      { surface: 'ember', width: 1.6, path: [[60.3, 17.4], [61.2, 20.2], [64.7, 23.1]] },
      { surface: 'glass', width: .95, path: [[34.5, 33.8], [36.2, 35.5], [35.5, 36.8], [38, 39.5], [41.1, 40]] },
      { surface: 'cloth', width: 4.7, path: [[24, 67], [27.5, 72], [30.6, 72.8], [30, 76.6], [33.7, 78.4], [35.8, 82]] },
    ], flow: { width: 1.95, path: [[62.8, 44.5], [63.7, 47.5], [62.1, 50.2], [62.8, 54.4], [60.3, 57.1]] },
      fragments: [[74, 66.4, 1.2, 28], [83.5, 71, 1.1, 50], [87, 76, .85, -20], [65.8, 16.1, 1.25, 30], [59, 21.8, .95, -15]] },
  },
  kazka: {
    facesLeft: true, material: 'skin',
    wear: { fade: [.03, .29], stains: [[39.4, 40.9, 4.4, 4, -20], [58.2, 40.6, 3.3, 3.5, 18]] },
    injury: { fade: [.20, .53], marks: [
      { width: 1.65, path: [[58.5, 37.5], [57.4, 40], [56.7, 42.1], [55, 44.1]] },
    ] },
    critical: { fade: [.48, .84], soaks: [[25, 78, 5, 6, -21]], marks: [
      { width: 1.2, path: [[34.8, 38], [35.5, 41.2], [37, 44.3]] },
    ], flow: { width: 1.9, path: [[56.7, 42.1], [56.3, 45.3], [55.8, 48.5], [54.6, 51.8], [53.6, 53.4]] } },
  },
  vesper: {
    facesLeft: false, material: 'metal',
    wear: { fade: [.1, .52], stains: [[35, 38, 6, 3, -20], [58, 60, 4, 5, 25]] },
    injury: { fade: [.3, .65], marks: [{ width: 1.5, path: [[41, 32], [38, 40], [40, 43], [37, 49]] }] },
    critical: { fade: [.57, .93], marks: [
      { width: 1.6, path: [[68, 32], [64, 40], [67, 45], [61, 50]] },
      { width: 1.2, path: [[56, 70], [49, 77], [50, 80], [44, 86]] },
    ] },
  },
  tsuru: {
    facesLeft: false, material: 'metal',
    wear: { fade: [.08, .48], stains: [[44, 34, 4, 3, -20], [57, 47, 3, 4, 25]] },
    injury: { fade: [.28, .62], marks: [{ width: 1.4, path: [[58, 25], [55, 31], [58, 35], [54, 41]] }] },
    critical: { fade: [.55, .92], marks: [
      { width: 1.5, path: [[40, 36], [45, 40], [43, 45], [48, 49]] },
      { width: 1.1, path: [[56, 53], [53, 57], [55, 60], [51, 64]] },
    ] },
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

type Palette = { shadow: string; shade: string; rim: string; core: string; shine: string };

const palettes: Record<Material, Palette> = {
  skin: { shadow: '#301124', shade: '#94392c', rim: '#a04b43', core: '#5f0e24', shine: '#d57063' },
  orc: { shadow: '#380d24', shade: '#a34243', rim: '#de9976', core: '#7a1226', shine: '#ffa784' },
  spectral: { shadow: '#061432', shade: '#006fd7', rim: '#31a7ff', core: '#030f25', shine: '#a2f8ff' },
  bone: { shadow: '#241a24', shade: '#715246', rim: '#71bcde', core: '#231419', shine: '#fff0c7' },
  metal: { shadow: '#11151c', shade: '#313d4d', rim: '#92a7b5', core: '#101520', shine: '#d9edf4' },
};

const cloth: Palette = { shadow: '#1c101b', shade: '#523940', rim: '#a78c7f', core: '#1b111d', shine: '#ebd1af' };
const graveCloth: Palette = { shadow: '#121025', shade: '#454286', rim: '#6886cf', core: '#100f24', shine: '#b8c8ef' };
const glass: Palette = { shadow: '#362020', shade: '#7d5d44', rim: '#ffe2a5', core: '#452b24', shine: '#fff5d4' };
const ember: Palette = { shadow: '#140b10', shade: '#57231c', rim: '#ff6e38', core: '#1c0e14', shine: '#ffe191' };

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

function paintFabricSoak(ctx: CanvasRenderingContext2D, [x, y, width, height, angle]: Stain, palette: Palette) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle * Math.PI / 180);
  ctx.scale(width, height);

  const soak = ctx.createRadialGradient(-.19, -.19, .06, 0, 0, 1.14);
  soak.addColorStop(0, palette.core + 'e8');
  soak.addColorStop(.44, palette.shade + 'c7');
  soak.addColorStop(.73, palette.rim + '74');
  soak.addColorStop(1, palette.shade + '00');

  // The stain wicks further along some folds than others.
  ctx.beginPath();
  ctx.moveTo(-.32, -.98);
  ctx.quadraticCurveTo(.03, -.96, .21, -.58);
  ctx.quadraticCurveTo(.41, -.7, .58, -.34);
  ctx.quadraticCurveTo(.84, -.22, .71, .16);
  ctx.quadraticCurveTo(.88, .43, .54, .6);
  ctx.quadraticCurveTo(.49, .94, .23, 1.02);
  ctx.quadraticCurveTo(-.02, .66, -.28, .77);
  ctx.quadraticCurveTo(-.49, .58, -.52, .19);
  ctx.quadraticCurveTo(-.94, .07, -.82, -.31);
  ctx.quadraticCurveTo(-.63, -.38, -.63, -.64);
  ctx.closePath();
  ctx.fillStyle = soak;
  ctx.fill();

  ctx.fillStyle = palette.shade + '92';
  for (const [dropX, dropY, size] of [[.83, .47, .105], [-.58, .64, .085]]) {
    ctx.beginPath();
    ctx.ellipse(dropX, dropY, size, size * 1.5, -.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function paintWound(ctx: CanvasRenderingContext2D, mark: Mark, palette: Palette, fluid: boolean) {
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
    ctx.strokeStyle = palette.shine + '92';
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

function strokePath(ctx: CanvasRenderingContext2D, path: readonly Point[], width: number, color: string) {
  moveAlong(ctx, path);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function paintEssenceLeak(ctx: CanvasRenderingContext2D, { path, width }: Mark) {
  const palette = palettes.spectral;
  ctx.beginPath();
  ctx.moveTo(...path[0]);
  for (let i = 1; i < path.length - 1; i++) {
    const [x, y] = path[i];
    const [nextX, nextY] = path[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
  }
  const [x, y] = path[path.length - 1];
  ctx.lineTo(x, y);
  ctx.lineWidth = width * 3.6;
  ctx.strokeStyle = palette.shade + '44';
  ctx.stroke();
  ctx.lineWidth = width * 1.8;
  ctx.strokeStyle = palette.rim + '75';
  ctx.stroke();
  ctx.lineWidth = width * .72;
  ctx.strokeStyle = palette.shine + 'db';
  ctx.stroke();
  paintFragment(ctx, [x + 1.35, y + 2.6, width * .44, -24], palette);
}

function paintSplit(ctx: CanvasRenderingContext2D, { path, width, surface }: Mark, palette: Palette) {
  const near: Point[] = [];
  const far: Point[] = [];
  for (let i = 0; i < path.length; i++) {
    const [x, y] = path[i];
    const [prevX, prevY] = path[Math.max(0, i - 1)];
    const [nextX, nextY] = path[Math.min(path.length - 1, i + 1)];
    const length = Math.hypot(nextX - prevX, nextY - prevY);
    if (!length) continue;
    const offset = width * (i === 0 || i === path.length - 1 ? .13 : .43 + (i % 3) * .09);
    const dx = (prevY - nextY) / length * offset;
    const dy = (nextX - prevX) / length * offset;
    near.push([x + dx, y + dy]);
    const jag = i % 2 ? .62 : 1.27;
    far.push([x - dx * jag, y - dy * jag]);
  }

  // The two broken edges catch different light, leaving a dark gap between them.
  if (surface === 'ember') {
    for (const [x, y] of path.slice(1, -1)) {
      paintStain(ctx, [x, y, width * 1.8, width * 1.15, 23], palette.shade, palette.shadow);
    }
    strokePath(ctx, path, width * 1.65, palette.shadow + 'b5');
  } else {
    strokePath(ctx, path, width * 2.4, palette.shade + '68');
  }
  moveAlong(ctx, [...near, ...far.slice().reverse()]);
  ctx.closePath();
  ctx.fillStyle = palette.core;
  ctx.fill();
  strokePath(ctx, far, Math.max(.36, width * .20), palette.rim + (surface === 'ember' ? '50' : '88'));
  for (let i = 1; i < near.length; i++) {
    const glint = i % 3 === 2;
    const [x, y] = near[i - 1];
    const [nextX, nextY] = near[i];
    const tip: Point = glint ? [nextX, nextY] : [(x + nextX) / 2, (y + nextY) / 2];
    strokePath(ctx, [[x, y], tip], Math.max(.40, width * (glint ? .23 : .12)), palette.shine + (glint ? 'dd' : '83'));
  }

  if (surface === 'cloth' && near.length > 2) {
    // A fold of cloth lifts from the rip and loose threads snag at the edges.
    const fold = Math.floor(near.length / 2);
    const [x, y] = near[fold];
    const [alongX, alongY] = near[fold + 1];
    const [centerX, centerY] = path[fold];
    moveAlong(ctx, [[x, y], [(x + alongX) / 2, (y + alongY) / 2],
      [centerX + (centerX - x) * .5, centerY + (centerY - y) * .5]]);
    ctx.closePath();
    ctx.fillStyle = palette.rim + 'b5';
    ctx.fill();
    for (let i = 1; i < near.length - 1; i++) {
      const [edgeX, edgeY] = i % 2 ? near[i] : far[i];
      const [insideX, insideY] = path[i];
      const tip: Point = [edgeX + (edgeX - insideX) * 1.12 - .35, edgeY + (edgeY - insideY) * 1.12 + .85];
      strokePath(ctx, [[edgeX, edgeY], tip], .53, palette.shine + 'cb');
    }
  }
}

function paintFragment(ctx: CanvasRenderingContext2D, [x, y, size, angle]: Fragment, palette: Palette) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle * Math.PI / 180);
  ctx.scale(size, size);
  moveAlong(ctx, [[-.75, -.36], [.51, -.64], [.81, -.08], [.17, .92], [-.48, .35]]);
  ctx.closePath();
  ctx.fillStyle = palette.rim;
  ctx.fill();
  moveAlong(ctx, [[-.75, -.36], [.51, -.64], [.15, -.08], [.17, .92], [-.48, .35]]);
  ctx.closePath();
  ctx.fillStyle = palette.shine;
  ctx.fill();
  ctx.restore();
}

// Da Orkk's scholarly looks hide his brow behind a hat or circlet and spectacles. Their lenses crack
// and the open cut moves to the cheek below them; his collar tears in the same place.
const spectacledOrkk: PortraitDamage = {
  ...hudPortraitDamage.orkk,
  wear: { ...hudPortraitDamage.orkk.wear, stains: [[60.4, 44.6, 4.6, 4.2, -23]], marks: [
    { surface: 'glass', width: .8, path: [[57.6, 31.8], [56, 33.4], [56.3, 35], [54.2, 36.4]] },
  ] },
  injury: { ...hudPortraitDamage.orkk.injury, marks: [
    { surface: 'glass', width: 1, path: [[51.4, 32.2], [53.4, 34], [54.2, 36.4], [57.2, 38.4]] },
    { width: 1.7, path: [[61.8, 42.6], [60.2, 44.4], [61.2, 45.8], [59.6, 48.2]] },
    ...hudPortraitDamage.orkk.injury.marks!.filter(mark => mark.surface === 'cloth'),
  ] },
  critical: { ...hudPortraitDamage.orkk.critical, marks: [
    { surface: 'glass', width: 1, path: [[39.8, 32], [41.8, 33.8], [41.4, 35.6], [44.6, 37.6]] },
    { surface: 'glass', width: .7, path: [[41.8, 33.8], [44.4, 32.6]] },
    ...hudPortraitDamage.orkk.critical.marks!.filter(mark => mark.surface === 'cloth'),
  ], flow: { width: 1.9, path: [[60.4, 46], [61.2, 48.2], [60.6, 50.4], [61.6, 52.6], [61.8, 55]] } },
};

export function portraitDamageDesign(character: PortraitCharacter, look?: string): PortraitDamage {
  return character === 'orkk' && look && look !== 'classic' ? spectacledOrkk : hudPortraitDamage[character];
}

export function paintHudPortraitDamage(ctx: CanvasRenderingContext2D, character: PortraitCharacter, layer: PortraitDamageLayer, look?: string) {
  const design = portraitDamageDesign(character, look);
  const palette = palettes[design.material];
  const fabric = design.material === 'spectral' ? palette : design.material === 'bone' ? graveCloth : cloth;
  const stage = design[layer];
  ctx.save();
  ctx.scale(ctx.canvas.width / 100, ctx.canvas.height / 100);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const stain of stage.stains ?? []) paintStain(ctx, stain, palette.shade, palette.shadow);
  for (const soak of stage.soaks ?? []) paintFabricSoak(ctx, soak, design.material === 'bone' ? graveCloth : palette);
  for (const mark of stage.marks ?? []) {
    switch (mark.surface) {
      case 'cloth': paintSplit(ctx, mark, fabric); break;
      case 'armor': paintSplit(ctx, mark, palettes.metal); break;
      case 'glass': paintSplit(ctx, mark, glass); break;
      case 'ember': paintSplit(ctx, mark, ember); break;
      default:
        if (design.material === 'skin' || design.material === 'orc') paintWound(ctx, mark, palette, false);
        else paintSplit(ctx, mark, palette);
    }
  }
  if (stage.flow) {
    if (design.material === 'spectral') paintEssenceLeak(ctx, stage.flow);
    else paintWound(ctx, stage.flow, palette, true);
  }
  for (const fragment of stage.fragments ?? []) paintFragment(ctx, fragment, character === 'fyrebanks' ? ember : palette);
  ctx.restore();
}
