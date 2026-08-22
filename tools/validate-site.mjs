import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = join(root, 'dist');

function fail(message) { throw new Error(message); }

function allFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    return entry.isDirectory() ? allFiles(file) : [file];
  });
}

try {
  if (!existsSync(join(dist, 'index.html'))) fail('Static build is missing dist/index.html.');
  const uiSource = readFileSync(join(root, 'src', 'main.ts'), 'utf8');
  const cssSource = readFileSync(join(root, 'src', 'style.css'), 'utf8');
  for (const fragment of [
    "${category === 'enemies' ? searchMarkup(route) : ''}${body}",
    'entries.map((entry) => entryCard',
    'entries.map((entry) => catalogueRow',
    'matches.map((entry) =>',
  ]) {
    if (!uiSource.includes(fragment)) fail(`Enemy catalogue UI no longer exposes independent entries in card/table/search projection: ${fragment}`);
  }
  if (/enemyVisualVariants|enemyVisualVariant/.test(uiSource)) fail('Enemy catalogue UI still contains a nested enemy visual variant projection.');
  for (const fragment of ["content.manifest.variant === 'full-game' && entry.category === 'enemies'", 'catalogue-entry-link--enemy', 'catalogue-entry-thumbnail--enemy', 'alt="" aria-hidden="true"']) {
    if (!uiSource.includes(fragment)) fail(`Comparison table thumbnail semantics drifted: ${fragment}`);
  }
  for (const fragment of ['.catalogue-entry-link--enemy { width: max-content; max-width: 100%; flex-direction: column-reverse;', '.catalogue-entry-thumbnail--enemy { width: clamp(7rem, 10vw, 10rem); height: clamp(7rem, 10vw, 10rem); object-fit: contain;']) {
    if (!cssSource.includes(fragment)) fail(`Comparison table responsive thumbnail styling drifted: ${fragment}`);
  }
  for (const file of ['steam-demo.json', 'full-game.json', 'steam-demo.es.json', 'full-game.es.json']) {
    if (!existsSync(join(dist, 'content', file))) fail(`Static build is missing generated content/${file}.`);
  }
  for (const variant of ['steam-demo', 'full-game']) {
    const manifest = JSON.parse(readFileSync(join(dist, 'content', `${variant}.json`), 'utf8'));
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.gameVersion)
      || manifest.gameVersionSource?.file !== 'package.json'
      || manifest.gameVersionSource?.symbol !== 'version') {
      fail(`${variant}: static bundle does not contain a canonical source-projected game version.`);
    }
    for (const asset of manifest.assetInventory ?? []) {
      const file = join(dist, asset.outputRef);
      if (!existsSync(file) || createHash('sha256').update(readFileSync(file)).digest('hex') !== asset.sha256) {
        fail(`${variant}: static bundle asset is missing or differs from its synchronized hash: ${asset.outputRef}.`);
      }
    }
    if (variant === 'steam-demo') {
      if (manifest.gameVersion !== '0.13.41-demo' || manifest.sourceRef !== '640790ea83e4c290ba4da1fb754074b672806be6') fail('steam-demo: static bundle identity drifted from the immutable 0.13.41-demo source.');
      const byId = (id) => manifest.entries.find((entry) => entry.id === id);
      if (byId('core.regen')?.core?.tiers?.map((tier) => tier.magnitude).join('|') !== [1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6].join('|')) fail('steam-demo: static Regen tiers drifted.');
      if (byId('core.lifesteal')?.core?.tiers?.map((tier) => tier.magnitude).join('|') !== '0.1|0.5|1|1.5|2') fail('steam-demo: static Lifesteal tiers drifted.');
      if (byId('character.field-engineer')?.character?.signature?.repairFraction !== 0.01) fail('steam-demo: static Field Repair fraction drifted.');
      const droneRefs = ['front-v2', 'side-v2', 'back-v2'].map((view) => `assets/steam-demo/assets/2d/ref-drone-${view}.png`);
      if (byId('enemy.drone')?.visual?.assetRefs?.join('|') !== droneRefs.join('|') || /ref-drone-front\.png/.test(JSON.stringify(manifest))) fail('steam-demo: static Drone must use only the canonical v2 views.');
      const demoEnemies = manifest.entries.filter((entry) => entry.category === 'enemies');
      if (demoEnemies.length !== 6 || demoEnemies.some((entry) => entry.visual?.assetRefs?.length !== 3)) fail('steam-demo: all six active enemies require canonical front/side/back views.');
      const scrapyard = byId('map.scrapyard');
      if (scrapyard?.visual?.assetRefs?.[1] !== 'assets/steam-demo/assets/2d/prop-arena-wall-front-v1.png' || scrapyard.facts?.find((fact) => fact.key === 'playHalfSize')?.value !== 89) fail('steam-demo: static Scrapyard wall or playable boundary drifted.');
      const contracts = manifest.entries.filter((entry) => entry.category === 'contracts');
      if (contracts.length !== 27 || /(?:two-of-a-kind|proving-ground)/i.test(JSON.stringify(contracts)) || manifest.copy.en['contracts.contract.full-loadout.name'] !== 'Level Milestone') fail('steam-demo: static contract catalog drifted from the 27 active identities.');
    }
    if (variant === 'full-game') {
      const serialized = JSON.stringify(manifest);
      if (/(?:arc[- ]courier|forge[- ]dart|enemyVisualVariants)/i.test(serialized)) fail('full-game: forbidden preproduction or nested enemy content reached the static bundle.');
      const enemies = manifest.entries.filter((entry) => entry.category === 'enemies');
      const ids = enemies.map((entry) => entry.id);
      const expected = ['enemy.voltling', 'enemy.drone', 'enemy.roller', 'enemy.sparkrunner', 'enemy.gunner', 'enemy.rustbrute', 'enemy.furnace-mite', 'enemy.axle-runner', 'enemy.slagcaster'];
      if (ids.join('|') !== expected.join('|')) fail('full-game: static bundle enemy order must be the canonical Map1 unlock then Map2 slot sequence.');
      if (enemies.length !== 9 || enemies.some((entry) => entry.visual?.assetRefs?.length < 1)) fail('full-game: comparison table requires nine source-backed thumbnails.');
      if (manifest.entries.find((entry) => entry.id === 'enemy.slagcaster')?.provisional !== true) fail('full-game: Slagcaster must remain explicitly provisional.');
    }
  }
  const forbidden = /(?:from\s*['"][^'"]*(?:src\/weapons|src\/config|Megabonk_3d)|Megabonk_3d)/;
  for (const file of allFiles(join(dist, 'assets')).filter((candidate) => candidate.endsWith('.js'))) {
    if (forbidden.test(readFileSync(file, 'utf8'))) fail(`Browser bundle contains a prohibited game-runtime reference: ${file}.`);
  }
  console.log('Validated static bundle boundaries and generated snapshot inclusion.');
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
