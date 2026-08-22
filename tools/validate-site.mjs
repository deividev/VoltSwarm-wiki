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
  for (const fragment of [
    '${concise}${enemyVisualVariantStrip(content, route.locale, entry)}',
    '${badge(entry, route.locale)}${enemyVisualVariantStrip(content, route.locale, entry)}</td>',
    "const variants = enemyVisualVariantLabel(content, route.locale, entry);",
    "category === 'enemies' && route.variant === 'full-game'",
    "${category === 'enemies' ? searchMarkup(route) : ''}${body}",
    "'enemy.playableIdentities'",
    "'enemy.foundryVisualVariants'",
  ]) {
    if (!uiSource.includes(fragment)) fail(`Enemy catalogue UI no longer exposes its required card/table/search/summary projection: ${fragment}`);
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
    if (variant === 'full-game' && /(?:arc[- ]courier|forge[- ]dart|slagcaster|enemy\.axle-runner)/i.test(JSON.stringify(manifest))) {
      fail('full-game: preproduction content or an independent Axle Runner identity reached the static bundle.');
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
