// Gives Da Orkk a new animation in all of his looks: npm run orkk:add-animation -- FILE.glb --as Taunt
// docs/orkk-animations.md explains the whole workflow.
import { copyFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ORKK_ANIMATIONS } from '../../src/orkkAnimations.ts';
import { clipNames, mergeAnimation } from './merge-animation.ts';

const usage = `Usage: npm run orkk:add-animation -- FILE.glb [options]
  --clip NAME    which animation to take, if the file has several
  --name NAME    call it something else inside Da Orkk's file
  --as NAME      register it in src/orkkAnimations.ts under this name, for example Taunt
  --loop         repeats (by default it plays once and returns to idle)
  --speed N      playback speed, for example 1.2
  --in-place     removes forward travel, for moves the board performs itself
  --replace      overwrite a clip that has the same name
  --dry-run      check the file and report, but change nothing
  --list         only list the animations in FILE.glb`;
const root = path.resolve(import.meta.dirname, '../..');
const model = path.join(root, 'public/models/da-orkh-optimized-skill03.glb'), table = path.join(root, 'src/orkkAnimations.ts');

function save(file: string, content: string | Buffer) {
  writeFileSync(`${file}.new`, content);
  renameSync(`${file}.new`, file);
}

try {
  const { positionals: [file, ...rest], values: options } = parseArgs({ allowPositionals: true, options: {
    clip: { type: 'string' }, name: { type: 'string' }, as: { type: 'string' }, speed: { type: 'string' }, loop: { type: 'boolean' },
    'in-place': { type: 'boolean' }, replace: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, list: { type: 'boolean' },
  } });
  if (!file || rest.length) throw new Error(usage);
  const source = readFileSync(path.resolve(file));
  if (options.list) { console.log(clipNames(source).join('\n')); process.exit(); }

  const as = options.as, speed = options.speed === undefined ? 1 : Number(options.speed);
  if (!as && (options.loop || options.speed || options['in-place'])) throw new Error('--loop, --speed and --in-place describe the row in src/orkkAnimations.ts, so they need --as NAME.');
  if (as && !/^[A-Z][A-Za-z0-9]*$/.test(as)) throw new Error('Give --as a name like Taunt or VictoryDance: letters and digits, starting with a capital.');
  if (as && as in ORKK_ANIMATIONS) throw new Error(`"${as}" is already in src/orkkAnimations.ts. To swap its clip, leave out --as and use --name with --replace, or edit that row.`);
  if (!(speed > 0)) throw new Error('--speed must be a number above 0.');

  const result = await mergeAnimation(readFileSync(model), source, options);
  let code = '';
  if (as) {
    const text = readFileSync(table, 'utf8'), marker = text.match(/^ *\/\/ npm run orkk:add-animation adds new rows above this line\./m);
    if (!marker) throw new Error('src/orkkAnimations.ts no longer has the line that marks where new rows go.');
    const row = [`clip: ${result.name.includes("'") ? JSON.stringify(result.name) : `'${result.name}'`}`, !options.loop && 'once: true', options['in-place'] && 'inPlace: true', speed !== 1 && `speed: ${speed}`].filter(Boolean).join(', ');
    code = `${text.slice(0, marker.index)}  ${as}: { ${row} },${text.includes('\r\n') ? '\r\n' : '\n'}${text.slice(marker.index)}`;
  }
  console.log(`${result.name}: ${result.duration.toFixed(2)} s, ${result.addedBytes >= 0 ? 'adds' : 'saves'} ${Math.abs(result.addedBytes / 1024).toFixed(0)} KB.`);
  for (const note of result.notes) console.log(`- ${note}`);
  if (options['dry-run']) console.log('This animation fits. Nothing was changed.');
  else {
    const backups = path.join(root, 'output/orkk-animations');
    mkdirSync(backups, { recursive: true });
    const backup = path.join(backups, `before-${result.name.replace(/\W+/g, '-')}-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}.glb`);
    copyFileSync(model, backup);
    save(model, result.file);
    if (as) save(table, code);
    console.log(`Added to every look. Previous file: ${path.relative(root, backup)}`);
    console.log(as ? `Try it now in the dev game: Character Archive > Da Orkk. In a match, play it with ${options.loop ? `playOrkkAnimation(group, '${as}')` : `playOrkkOneShot(playerId, '${as}')`}.`
      : 'It is not used yet: add a row for it to src/orkkAnimations.ts.');
    console.log('Then run: npm run check:orkk-animations');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
