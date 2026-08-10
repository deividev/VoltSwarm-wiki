import { existsSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const variants = ['steam-demo', 'full-game'];
const categories = new Set(['weapons', 'cores', 'mods', 'characters', 'enemies', 'bosses', 'maps', 'contracts']);

function fail(message) {
  throw new Error(message);
}

function readJson(file) {
  if (!existsSync(file)) fail(`Missing generated public snapshot: ${file}. Run npm run sync; do not create a hand-authored substitute.`);
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`Invalid JSON at ${file}: ${error.message}`);
  }
}

function validateVariant(variant) {
  const manifest = readJson(join(root, 'public', 'content', `${variant}.json`));
  const spanish = readJson(join(root, 'public', 'content', `${variant}.es.json`));
  if (manifest.schemaVersion !== 1 || manifest.variant !== variant || !/^git:[0-9a-f]{40}$/.test(manifest.sourceBuildVersion)) fail(`${variant}: invalid manifest identity or exact source version.`);
  if (spanish.schemaVersion !== 1 || spanish.variant !== variant || spanish.locale !== 'es') fail(`${variant}: invalid Spanish catalog identity.`);
  const seenEntries = new Set();
  const seenCopyIds = new Set();
  const seenCategories = new Set();
  const inventory = new Set();
  for (const asset of manifest.assetInventory ?? []) {
    if (!asset.sourceRef?.startsWith('assets/2d/') || !asset.outputRef?.startsWith(`assets/${variant}/assets/2d/`) || !/^[0-9a-f]{64}$/.test(asset.sha256 ?? '')) fail(`${variant}: invalid, untracked, or cross-variant asset inventory record.`);
    inventory.add(asset.outputRef);
    const file = join(root, 'public', asset.outputRef);
    if (!existsSync(file) || !statSync(file).isFile()) fail(`${variant}: copied asset missing from generated output: ${asset.outputRef}.`);
    if (createHash('sha256').update(readFileSync(file)).digest('hex') !== asset.sha256) fail(`${variant}: asset fingerprint does not match the generated snapshot: ${asset.outputRef}.`);
  }
  for (const entry of manifest.entries ?? []) {
    if (!entry.id || seenEntries.has(entry.id)) fail(`${variant}: duplicate or missing stable entry ID.`);
    seenEntries.add(entry.id);
    if (entry.availability !== 'active' || !categories.has(entry.category)) fail(`${variant}:${entry.id}: inactive or unsupported category reached the public snapshot.`);
    seenCategories.add(entry.category);
    if (!Array.isArray(entry.facts) || entry.facts.length === 0 || entry.facts.some((fact) => !fact.key || !fact.source?.file || !fact.source?.symbol)) fail(`${variant}:${entry.id}: every displayed fact must have source provenance.`);
    if (!entry.copy?.nameId || !manifest.copy?.en?.[entry.copy.nameId] || !spanish.copy?.[entry.copy.nameId]) fail(`${variant}:${entry.id}: unresolved bilingual name copy.`);
    for (const copyId of [entry.copy.nameId, entry.copy.descriptionId].filter(Boolean)) {
      if (seenCopyIds.has(copyId)) fail(`${variant}: duplicate public copy ID ${copyId}.`);
      seenCopyIds.add(copyId);
      if (!manifest.copy.en[copyId] || !spanish.copy[copyId]) fail(`${variant}: unresolved English or Spanish copy ID ${copyId}.`);
    }
    const refs = entry.visual?.assetRefs ?? [];
    if (entry.visual?.treatment === 'industrial-voxel-ui' && refs.length !== 0) fail(`${variant}:${entry.id}: industrial treatment cannot use visual assets.`);
    if (entry.visual?.treatment === 'approved-asset' && refs.length === 0) fail(`${variant}:${entry.id}: approved-asset treatment needs a synchronized source asset.`);
    for (const ref of refs) {
      if (!ref.startsWith(`assets/${variant}/`) || !inventory.has(ref)) fail(`${variant}:${entry.id}: asset is absent, untracked, or crosses a variant boundary: ${ref}.`);
    }
  }
  for (const category of categories) if (!seenCategories.has(category)) fail(`${variant}: no active ${category} entries were projected.`);
  return manifest;
}

try {
  const manifests = variants.map(validateVariant);
  if (manifests[0].sourceBuildVersion === manifests[1].sourceBuildVersion) fail('Variant source build versions must remain independent.');
  console.log(`Validated ${manifests.map((manifest) => `${manifest.variant} (${manifest.entries.length} entries)`).join(' and ')}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
