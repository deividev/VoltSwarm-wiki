import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const productionOrigin = 'https://voltswarm-content-wiki.pages.dev';
const expectedRefs = {
  'steam-demo': process.env.VOLTSWARM_STEAM_DEMO_REF,
  'full-game': process.env.VOLTSWARM_FULL_GAME_REF,
};

for (const [variant, ref] of Object.entries(expectedRefs)) {
  if (!/^[0-9a-f]{40}$/.test(ref ?? '')) {
    throw new Error(`${variant}: a full lowercase source commit SHA is required for deployment verification.`);
  }
}

const checks = [
  { endpoint: '/', local: join(root, 'dist', 'client', 'index.html') },
  { endpoint: '/content/steam-demo.json', local: join(root, 'dist', 'client', 'content', 'steam-demo.json'), variant: 'steam-demo' },
  { endpoint: '/content/full-game.json', local: join(root, 'dist', 'client', 'content', 'full-game.json'), variant: 'full-game' },
];

const delay = (milliseconds) => new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));

async function verify(check) {
  const expected = readFileSync(check.local, 'utf8');
  let lastError;
  for (let attempt = 1; attempt <= 18; attempt += 1) {
    try {
      const url = new URL(check.endpoint, productionOrigin);
      url.searchParams.set('__deploy_check', `${Date.now()}-${attempt}`);
      const response = await fetch(url, {
        headers: { 'cache-control': 'no-cache' },
        redirect: 'error',
      });
      if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
      const actual = await response.text();
      if (actual !== expected) throw new Error('response bytes do not match the validated local build');
      if (check.variant) {
        const manifest = JSON.parse(actual);
        if (manifest.sourceRef !== expectedRefs[check.variant]
          || manifest.sourceBuildVersion !== `git:${expectedRefs[check.variant]}`) {
          throw new Error(`sourceRef does not match the requested ${check.variant} commit`);
        }
      }
      console.log(`Verified ${url.origin}${check.endpoint} (HTTP 200, exact local bytes).`);
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 18) await delay(10_000);
    }
  }
  throw new Error(`${check.endpoint}: production verification failed after propagation retries: ${lastError?.message ?? lastError}`);
}

for (const check of checks) await verify(check);

