// Embroidery stitched onto the alternative looks. Everything is drawn here, so nothing depends on outside artwork.
import path from 'node:path';
import { curve, dragon, flame, GOLDEN, lock, taper } from './dragon.mjs';

const TAU = Math.PI * 2;
const f = n => n.toFixed(2);
const shape = (d, fill = 'none', stroke = 'none', width = 0) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
const circle = (x, y, r, fill = 'none', stroke = 'none', width = 0) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const polar = (r, a, x = 500, y = 500) => [x + r * Math.sin(a), y - r * Math.cos(a)];
const at = point => point.map(f).join(' ');

/** A flowering vine that repeats from left to right. */
function vine() {
  const stem = '#e6b04a';
  let s = '';
  for (let i = 0; i < 6; i++) {
    const x = i * 100;
    s += shape(`M${x} 50C${x + 25} 10 ${x + 25} 10 ${x + 50} 50S${x + 75} 90 ${x + 100} 50`, 'none', stem, 5);
    for (const [a, b, k] of [[22, 24, -1], [50, 50, 1], [76, 78, 1], [98, 48, -1]]) {
      s += shape(lock([[x + a, b], [x + a + 10, b - 16 * k], [x + a + 26, b - 20 * k]], 8), '#f4d078');
      s += shape(lock([[x + a, b], [x + a - 3, b + 16 * k], [x + a + 9, b + 28 * k]], 7), '#c98d2e');
    }
    s += circle(x + 25, 46, 6, '#fff0c4') + circle(x + 75, 54, 6, '#fff0c4');
  }
  return s + shape('M0 4H600M0 96H600', 'none', stem, 5);
}

/** A jewelled cross in front of a burst of rays. */
function cross() {
  const gold = '#f0c260', shade = '#b27a20', edge = '#6e430c';
  let s = '';
  for (let i = 0; i < 32; i++) {
    if (i % 4 === 0) continue;
    const a = i / 32 * TAU;
    s += shape(`M${at(polar(190, a - .05))}L${at(polar(i % 2 ? 340 : 410, a))}L${at(polar(190, a + .05))}Z`, i % 2 ? shade : gold);
  }
  for (const [angle, wide, long] of [[0, 1, 1], [90, .86, .86], [180, 1.05, 1.25], [270, .86, .86]]) {
    s += `<g transform="translate(500 500) rotate(${angle}) scale(${wide} ${long})">`
      + shape('M0 -60C-22 -170 -62 -250 -84 -330C-50 -318 -26 -330 0 -372C26 -330 50 -318 84 -330C62 -250 22 -170 0 -60Z', gold, edge, 7)
      + shape('M0 -110C-10 -190 -34 -250 -46 -290C-24 -284 -10 -296 0 -318C10 -296 24 -284 46 -290C34 -250 10 -190 0 -110Z', '#8a1420', shade, 4)
      + `${circle(0, -344, 13, '#fff1c6', shade, 4)}</g>`;
  }
  s += circle(500, 500, 190, 'none', gold, 14) + circle(500, 500, 166, 'none', shade, 4)
    + circle(500, 500, 74, '#a51728', edge, 8) + circle(500, 500, 50, '#e2485a') + shape('M470 480A36 36 0 0 1 505 462', 'none', '#ffd9d9', 10);
  for (let i = 0; i < 4; i++) for (const k of [-1, 1]) {
    const a = (i + .5) / 4 * TAU;
    s += shape(lock([polar(110, a), polar(270, a + k * .12), polar(330, a + k * .34)], 20), gold, shade, 3)
      + shape(lock([polar(240, a + k * .05), polar(300, a + k * .02), polar(390, a + k * .10)], 14), shade);
  }
  return s;
}

/** Repeatable random numbers, so a rebuild draws the same thing. */
function numbers(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

/** A faceted star: one half of every ray is light, the other dark. */
function star(x, y, size, rays, inner, light, dark, line = 'none', width = 0, short = 1) {
  let s = '';
  for (let k = 0; k < rays; k++) {
    const a = k / rays * TAU, tip = polar(k % 2 ? size * short : size, a, x, y);
    for (const [side, tone] of [[-1, light], [1, dark]]) {
      s += shape(`M${at([x, y])}L${at(polar(size * inner, a + side * Math.PI / rays, x, y))}L${at(tip)}Z`, tone, line, width);
    }
  }
  return s;
}

/** Invented letters: bowls, hooks and dots, unlike any real script. */
function rune(random, x, y, size, tone, width, turn = 0) {
  const pick = list => list[Math.floor(random() * list.length)];
  const main = pick(['M0 9C-8 6 -8 -6 0 -9C5 -6 4 -1 0 0', 'M-5 -8C6 -9 7 2 -1 2C-7 2 -5 10 5 8', 'M-6 6C-6 -10 6 -10 6 6', 'M6 -8C-8 -8 -8 8 6 8',
    'M-6 -7C-6 4 6 4 6 -7M0 1V9', 'M0 -9V3C0 10 8 9 7 3', 'M-6 8C0 8 0 -8 6 -8']);
  const extra = pick(['', 'M-4 0C-1 -3 2 3 5 0', 'M-3 -2A3 3 0 1 0 3 -2A3 3 0 1 0 -3 -2', '']);
  const dot = pick([[0, -3], [5, 0], [-5, 3], [0, 5]]);
  return `<g transform="translate(${at([x, y])}) rotate(${f(turn)}) scale(${f(size / 20)})">${shape(main, 'none', tone, width)}`
    + `${extra && shape(extra, 'none', tone, width * .8)}${circle(...dot, width * .62, tone)}</g>`;
}

/** A line of runes between two cords that repeats from left to right. */
function runes(tone) {
  const random = numbers(7);
  let s = shape('M0 5H600M0 55H600', 'none', tone, 2.6);
  for (let i = 0; i < 12; i++) s += rune(random, 50 * i + 25, 30, 30, tone, 2.6) + circle(50 * i + 50, 30, 2.4, tone);
  return s + circle(0, 30, 2.4, tone);
}

/** A kyber crystal inside a ring of runes. */
function seal() {
  const silver = '#dfe4eb', shade = '#9ca0a5', random = numbers(11);
  let s = circle(500, 500, 470, 'none', silver, 12) + circle(500, 500, 392, 'none', silver, 7);
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; s += rune(random, ...polar(431, a), 46, silver, 2.6, a * 180 / Math.PI); }
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU;
    s += shape(`M${at(polar(392, a))}L${at(polar(392, a + TAU * 3 / 8))}`, 'none', i % 2 ? silver : shade, 7);
  }
  s += shape('M500 210L590 330V640L500 800L410 640V330Z', '#3fb6e6', '#14394d', 8) + shape('M500 210L500 800L410 640V330Z', '#8fe9ff')
    + shape('M500 210L590 330L500 380L410 330Z', '#dffbff') + shape('M500 380V700', 'none', '#e9fdff', 6);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU + .13;
    s += shape(`M${at(polar(300, a))}L${at(polar(350, a))}`, 'none', '#8fe9ff', 7);
  }
  return s;
}

/** Stars joined by dashed lines. */
function constellations() {
  const gold = '#f0b552', shade = '#b9792a', random = numbers(7), points = [];
  for (let tries = 0; tries < 4000 && points.length < 40; tries++) {
    const point = [30 + random() * 740, 30 + random() * 540];
    if (points.every(other => Math.hypot(other[0] - point[0], other[1] - point[1]) > 70)) points.push(point);
  }
  let s = '';
  points.forEach((point, i) => {
    const near = points.slice(i + 1).map(other => [Math.hypot(other[0] - point[0], other[1] - point[1]), other])
      .filter(([length]) => length < 133).sort((a, b) => a[0] - b[0]).slice(0, i % 3 ? 1 : 2);
    for (const [, other] of near) s += `<path d="M${at(point)}L${at(other)}" stroke="${shade}" stroke-width="2.2" stroke-dasharray="7 5"/>`;
  });
  points.forEach((point, i) => { s += i % 3 ? circle(...point, 3.8, gold) : star(...point, i % 2 ? 13.5 : 19, i % 2 ? 4 : 8, .3, gold, shade, 'none', 0, .55); });
  return s;
}

/** A comet crossing an astrolabe. */
function comet() {
  const gold = '#f0bc56', shade = '#b06e28';
  let s = circle(500, 560, 400, 'none', gold, 10) + circle(500, 560, 372, 'none', shade, 4)
    + `<g transform="rotate(-28 500 560)" fill="none"><ellipse cx="500" cy="560" rx="395" ry="150" stroke="${gold}" stroke-width="9"/>`
    + `<ellipse cx="500" cy="560" rx="150" ry="395" stroke="${shade}" stroke-width="7"/></g>`;
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * TAU;
    s += shape(`M${at(polar(400, a, 500, 560))}L${at(polar(i % 3 ? 416 : 432, a, 500, 560))}`, 'none', gold, 5);
  }
  for (const [a, width, tone] of [[0, 34, gold], [-.22, 22, shade], [.22, 22, shade], [-.42, 13, gold], [.42, 13, gold]]) {
    const end = [500 - Math.sin(a - .55) * 520, 560 - Math.cos(a - .55) * 520];
    s += shape(taper(curve([[500, 560], [(500 + end[0]) / 2 + 70, (560 + end[1]) / 2 - 50], end], 24), t => width * (1 - t) + 1), tone);
  }
  s += star(500, 560, 190, 8, .34, '#ffe57f', gold, '#5a300d', 4, .6) + circle(500, 560, 44, '#fff89c', shade, 6);
  for (const [x, y, r] of [[240, 420, 20], [300, 800, 26], [760, 720, 22], [700, 860, 14], [180, 620, 14]]) s += circle(x, y, r, gold, shade, 5);
  return s;
}

const archive = { runes: [600, 60, 1600, () => runes('#d9dde4')], 'runes-dark': [600, 60, 1600, () => runes('#575452')], seal: [1000, 1000, 1600, seal] };
const drawings = {
  fyrebanks: {
    // Rises from the coat tails to the shoulder blades.
    back: [440, 800, 2200, () => dragon({
      spine: [[255, 150], [185, 118], [140, 170], [190, 235], [290, 290], [345, 385], [290, 470], [165, 500], [88, 590], [150, 690], [285, 690], [352, 610], [372, 560]],
      R: 33, tone: GOLDEN, belly: -1, headScale: 1.35,
      legs: [{ at: .19, size: 1 }, { at: .25, size: .9, behind: true }, { at: .53, size: 1 }, { at: .59, size: .9, behind: true }],
    }) + flame(70, 330, 34, GOLDEN) + flame(395, 270, 30, GOLDEN, -1) + flame(60, 740, 30, GOLDEN) + flame(395, 760, 34, GOLDEN, -1)],
    front: [200, 560, 1500, () => dragon({
      spine: [[120, 112], [82, 90], [56, 130], [92, 190], [146, 240], [140, 310], [76, 350], [58, 420], [104, 470], [146, 520]],
      R: 18, tone: GOLDEN, belly: -1, headScale: 1.5, stroke: .16, legs: [{ at: .2, size: 1.15 }, { at: .56, size: 1.1 }],
    })],
    sleeve: [640, 260, 1600, () => dragon({
      spine: [[520, 140], [455, 95], [390, 120], [345, 185], [275, 190], [225, 125], [160, 80], [100, 120], [70, 185], [30, 200]],
      R: 23, tone: GOLDEN, belly: -1, headScale: 1.2, legs: [{ at: .25, size: 1 }, { at: .6, size: .95 }],
    })],
  },
  'john-christ': { vine: [600, 100, 1600, vine], cross: [1000, 1060, 1600, cross] },
  shinobi: archive,
  'shinobi-meditation': archive,
  magician: { stars: [800, 600, 1600, constellations], comet: [1000, 1100, 1600, comet] },
};

export async function drawArt(sharp, character, folder) {
  await Promise.all(Object.entries(drawings[character]).map(([name, [width, height, pixels, draw]]) => {
    const k = pixels / Math.max(width, height);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${Math.round(width * k)}" height="${Math.round(height * k)}">${draw()}</svg>`;
    return sharp(Buffer.from(svg)).png().toFile(path.join(folder, `${name}.png`));
  }));
}
