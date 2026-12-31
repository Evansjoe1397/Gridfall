// Writes the painted looks into the game: node scripts/orkk/portraits/export.mjs PAINTED_DIR
import path from 'node:path';
import sharp from 'sharp';

const painted = process.argv[2];
if (!painted) throw new Error('Usage: node scripts/orkk/portraits/export.mjs PAINTED_DIR');
const assets = path.resolve(import.meta.dirname, '../../../src/assets');
await Promise.all(['professor', 'stargazer', 'runebinder'].flatMap(look => [
  // The combat screen shows portraits in a 3:4 frame.
  ...['attack', 'attack.shield', 'defend', 'defend.shield'].map(name => sharp(path.join(painted, `${look}.${name}.png`))
    .resize(768, 1024, { fit: 'contain', background: '#0000' }).webp({ quality: 86, alphaQuality: 90, effort: 6 })
    .toFile(path.join(assets, 'combat-portraits', `orkk-${look}.${name}.webp`))),
  sharp(path.join(painted, `${look}.profile.png`)).resize(640, 640).webp({ quality: 88, alphaQuality: 90, effort: 6 })
    .toFile(path.join(assets, 'character-profiles', `orkk-${look}.webp`)),
]));
