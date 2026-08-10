import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const workerPath = resolve(root, 'dist', 'server', 'index.js');

const workerSource = `export default {
  async fetch(request, env) {
    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) return assetResponse;

    if (request.method !== 'GET' && request.method !== 'HEAD') return assetResponse;

    const fallbackUrl = new URL(request.url);
    const lastPathSegment = fallbackUrl.pathname.split('/').at(-1) ?? '';
    if (lastPathSegment.includes('.')) return assetResponse;

    fallbackUrl.pathname = '/index.html';
    fallbackUrl.search = '';
    return env.ASSETS.fetch(new Request(fallbackUrl, request));
  },
};
`;

await mkdir(dirname(workerPath), { recursive: true });
await writeFile(workerPath, workerSource, 'utf8');
