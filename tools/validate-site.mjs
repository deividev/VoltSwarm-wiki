import { existsSync, readFileSync, readdirSync } from 'node:fs';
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
  for (const file of ['steam-demo.json', 'full-game.json', 'steam-demo.es.json', 'full-game.es.json']) {
    if (!existsSync(join(dist, 'content', file))) fail(`Static build is missing generated content/${file}.`);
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
