import { access, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { replaceDirectoryAtomically } from './atomic-replace-directory.mjs';
import { sitesWorkerSource } from './sites-worker-source.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = resolve(root, 'dist');
const clientPath = join(dist, 'client');
const workerPath = join(dist, 'server', 'index.js');
const reservedRootEntries = new Set(['client', 'server', '.openai']);

await mkdir(dirname(workerPath), { recursive: true });
await writeFile(workerPath, sitesWorkerSource, 'utf8');

const rootEntries = await readdir(dist, { withFileTypes: true });
const staticEntries = rootEntries.filter((entry) => !reservedRootEntries.has(entry.name));
if (!staticEntries.some((entry) => entry.isFile() && entry.name === 'index.html')) {
  throw new Error('Vite output is missing dist/index.html; refusing to replace dist/client.');
}

const stagingPath = resolve(root, `.dist-client-stage-${process.pid}-${Date.now()}`);
const backupPath = resolve(root, `.dist-client-backup-${process.pid}-${Date.now()}`);
await mkdir(stagingPath);

try {
  for (const entry of staticEntries) {
    await rename(join(dist, entry.name), join(stagingPath, entry.name));
  }
  await access(join(stagingPath, 'index.html'));

  await replaceDirectoryAtomically({ stagedPath: stagingPath, targetPath: clientPath, backupPath });
} catch (error) {
  const restorationErrors = [];
  for (const entry of staticEntries) {
    const stagedEntry = join(stagingPath, entry.name);
    try {
      await access(stagedEntry);
    } catch (accessError) {
      if (accessError?.code === 'ENOENT') continue;
      restorationErrors.push(accessError);
      continue;
    }
    try {
      await rename(stagedEntry, join(dist, entry.name));
    } catch (restorationError) {
      restorationErrors.push(restorationError);
    }
  }
  if (restorationErrors.length) {
    throw new AggregateError(
      [error, ...restorationErrors],
      `Client replacement failed and ${restorationErrors.length} staged static entry restoration(s) also failed.`,
    );
  }
  await rm(stagingPath, { recursive: true, force: true });
  throw error;
}
