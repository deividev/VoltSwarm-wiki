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

function assertFact(entry, key, source) {
  const matches = entry.facts.filter((fact) => fact.key === key);
  if (matches.length !== 1) fail(`${entry.id}: expected exactly one '${key}' fact.`);
  const [fact] = matches;
  if (source && (fact.source?.file !== source.file || fact.source?.symbol !== source.symbol)) {
    fail(`${entry.id}:${key}: incorrect provenance; expected ${source.file} ${source.symbol}.`);
  }
  return fact;
}

function isCopyValue(value) {
  return Boolean(value)
    && typeof value === 'object'
    && typeof value.copyId === 'string';
}

function numericTokens(value) {
  return value.match(/\d+(?:[.,]\d+)?/g) ?? [];
}

function validateAssetSource(variant, entry, asset) {
  const source = asset.source;
  if (!source?.file || !source?.symbol) fail(`${variant}:${entry.id}: asset inventory provenance is missing.`);
  if (entry.category === 'weapons') {
    const weaponId = entry.id.replace(/^weapon\./, '');
    if (source.file !== 'src/hud.ts' || source.symbol !== `WEAPON_ICON_IMAGES.${weaponId}`) {
      fail(`${variant}:${entry.id}: weapon art must be declared by WEAPON_ICON_IMAGES in src/hud.ts.`);
    }
  } else if (entry.category === 'cores') {
    const coreId = entry.id.replace(/^core\./, '');
    const statIcon = /^STAT_ICON_IMAGES\.[A-Za-z][A-Za-z0-9]*$/.test(source.symbol);
    const dedicatedCardIcon = source.symbol === `CARD_ICON_IMAGES.${coreId}`;
    if (source.file !== 'src/hud.ts' || (!statIcon && !dedicatedCardIcon)) {
      fail(`${variant}:${entry.id}: core art must resolve through src/hud.ts CARD_STAT_KEYS → STAT_ICON_IMAGES or its declared CARD_ICON_IMAGES fallback.`);
    }
  } else if (entry.category === 'mods') {
    const modId = entry.id.replace(/^mod\./, '');
    if (source.file !== 'src/mods.ts' || source.symbol !== `MOD_REGISTRY.${modId}.image`) {
      fail(`${variant}:${entry.id}: mod art must be declared by its MOD_REGISTRY image field.`);
    }
  } else if (entry.category === 'characters') {
    const characterId = entry.id.replace(/^character\./, '');
    if (source.file !== 'src/characters.ts' || source.symbol !== `CHARACTER_REGISTRY.${characterId}.portrait`) {
      fail(`${variant}:${entry.id}: character art must be declared by its CHARACTER_REGISTRY portrait field.`);
    }
  } else if (entry.category === 'enemies' || entry.category === 'bosses') {
    const modelKey = assertFact(entry, 'modelKey');
    if (
      typeof modelKey.value !== 'string'
      || !/^[a-z0-9-]+$/.test(modelKey.value)
      || modelKey.source?.file !== 'src/config.ts'
      || !/^ENEMY_TYPES\[\d+\]\.modelKey$/.test(modelKey.source?.symbol ?? '')
    ) {
      fail(`${variant}:${entry.id}: enemy/boss art requires an explicit ENEMY_TYPES[index].modelKey fact; inferred name mappings are forbidden.`);
    }
    if (source.file !== 'src/models/registry.ts' || source.symbol !== `VOXEL_MODELS.${modelKey.value}.ref`) {
      fail(`${variant}:${entry.id}: enemy/boss asset must be the ref declared by its explicit model key.`);
    }
    const relationships = asset.usageSources?.filter((usage) => usage.entryId === entry.id) ?? [];
    if (
      relationships.length !== 1
      || relationships[0].source?.file !== modelKey.source.file
      || relationships[0].source?.symbol !== modelKey.source.symbol
    ) {
      fail(`${variant}:${entry.id}: enemy/boss asset must record the exact ENEMY_TYPES[index].modelKey relationship that authorizes it.`);
    }
  } else if (entry.category === 'maps') {
    if (source.file !== 'src/config.ts' || source.symbol !== 'VISUAL.ground.aiTextureUrl') {
      fail(`${variant}:${entry.id}: map art must be declared by VISUAL.ground.aiTextureUrl.`);
    }
  } else {
    fail(`${variant}:${entry.id}: ${entry.category} cannot publish an approved raster asset.`);
  }
}

function validateCharacterFacts(entry, manifest, spanish) {
  if (entry.category !== 'characters') return;
  const characterId = entry.id.replace(/^character\./, '');
  const source = (field) => ({ file: 'src/characters.ts', symbol: `CHARACTER_REGISTRY.${characterId}.${field}` });
  for (const field of ['maxHp', 'moveSpeed', 'modelKey', 'stats', 'signatureName', 'signatureDescription', 'signatureBadge', 'tradeoff', 'recommendedWeapon', 'unlock']) {
    const sourceField = {
      signatureName: 'signature.name',
      signatureDescription: 'signature.description',
      signatureBadge: 'signature.badge',
    }[field] ?? field;
    assertFact(entry, field, source(sourceField));
  }
  if (typeof assertFact(entry, 'stats').value !== 'object' || Array.isArray(assertFact(entry, 'stats').value)) {
    fail(`${entry.id}: character stats must remain the canonical structured registry value.`);
  }
  if (typeof assertFact(entry, 'unlock').value !== 'object' || Array.isArray(assertFact(entry, 'unlock').value)) {
    fail(`${entry.id}: character unlock must remain the canonical structured registry value.`);
  }
  for (const field of ['signatureName', 'signatureDescription', 'signatureBadge', 'tradeoff', 'recommendedWeapon']) {
    const value = assertFact(entry, field).value;
    if (!isCopyValue(value)) fail(`${entry.id}:${field}: localized character text must use a stable copy ID, not a rendered source string.`);
    const copyId = value.copyId;
    const expectedCopyId = field === 'recommendedWeapon'
      ? /^weapons\.weapon\.[a-z0-9-]+\.name$/
      : `characters.${entry.id}.${field}`;
    if (typeof expectedCopyId === 'string' ? copyId !== expectedCopyId : !expectedCopyId.test(copyId)) {
      fail(`${entry.id}:${field}: copy ID does not identify the canonical bilingual source value.`);
    }
    const english = manifest.copy?.en?.[copyId];
    const spanishValue = spanish.copy?.[copyId];
    if (typeof english !== 'string' || typeof spanishValue !== 'string' || spanishValue.trim() === '') {
      fail(`${entry.id}:${field}: copy ID '${copyId}' is unresolved in an active locale catalog.`);
    }
    if (english.trim() === spanishValue.trim()) {
      fail(`${entry.id}:${field}: Spanish character facts must not render the English source string verbatim.`);
    }
    if (JSON.stringify(numericTokens(english)) !== JSON.stringify(numericTokens(spanishValue))) {
      fail(`${entry.id}:${field}: localized character copy must preserve all source numbers exactly.`);
    }
  }
}

function validateCombatFacts(entry) {
  if (entry.category === 'enemies') {
    const contact = assertFact(entry, 'rawContactDamage', { file: 'src/config.ts', symbol: 'PLAYER.contactDamage' });
    const eliteMultiplier = assertFact(entry, 'eliteContactDamageMultiplier', { file: 'src/config.ts', symbol: 'ELITES.scaleMultiplier' });
    const eliteContact = assertFact(entry, 'eliteRawContactDamage', { file: 'src/game.ts', symbol: 'Game.resolvePlayerContact' });
    if (![contact.value, eliteMultiplier.value, eliteContact.value].every((value) => typeof value === 'number') || eliteContact.value !== contact.value * eliteMultiplier.value) {
      fail(`${entry.id}: elite raw contact damage must exactly derive from PLAYER.contactDamage × ELITES.scaleMultiplier.`);
    }
    if (entry.id === 'enemy.gunner') {
      assertFact(entry, 'rawProjectileDamage', { file: 'src/config.ts', symbol: 'GUNNER.projectileDamage' });
    }
  }
  if (entry.category === 'bosses') {
    if (entry.id === 'boss.hazard-marshal') {
      assertFact(entry, 'rawContactDamage', { file: 'src/config.ts', symbol: 'PLAYER.contactDamage' });
      assertFact(entry, 'rawBurstProjectileDamage', { file: 'src/config.ts', symbol: 'FINAL_BOSS_PROVISIONAL.projectileDamage' });
    } else {
      assertFact(entry, 'rawContactDamage', { file: 'src/config.ts', symbol: 'BOSS.contactDamage' });
    }
    if (entry.id === 'boss.tesla-titan') {
      assertFact(entry, 'rawBurstProjectileDamage', { file: 'src/config.ts', symbol: 'BOSS.tesla.projectileDamage' });
    }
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
  const inventory = new Map();
  for (const asset of manifest.assetInventory ?? []) {
    if (!asset.sourceRef?.startsWith('assets/2d/') || !asset.outputRef?.startsWith(`assets/${variant}/assets/2d/`) || !/^[0-9a-f]{64}$/.test(asset.sha256 ?? '')) fail(`${variant}: invalid, untracked, or cross-variant asset inventory record.`);
    if (!asset.source?.file || !asset.source?.symbol || !Array.isArray(asset.usedBy) || asset.usedBy.length === 0 || new Set(asset.usedBy).size !== asset.usedBy.length) {
      fail(`${variant}: asset inventory needs explicit source provenance and non-duplicated entry usage.`);
    }
    if (inventory.has(asset.outputRef)) fail(`${variant}: duplicate generated asset inventory path ${asset.outputRef}.`);
    const immutableOrigin = `git:${manifest.sourceRef}:public/${asset.sourceRef}`;
    const workingTreeOrigin = `game-worktree:public/${asset.sourceRef}`;
    if (asset.sourceOrigin !== immutableOrigin && asset.sourceOrigin !== workingTreeOrigin) {
      fail(`${variant}: asset source origin is not the selected ref or its matching read-only worktree path: ${asset.outputRef}.`);
    }
    inventory.set(asset.outputRef, asset);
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
      const asset = inventory.get(ref);
      if (!ref.startsWith(`assets/${variant}/`) || !asset) fail(`${variant}:${entry.id}: asset is absent, untracked, or crosses a variant boundary: ${ref}.`);
      if (!asset.usedBy.includes(entry.id)) fail(`${variant}:${entry.id}: inventory does not declare this entry as an approved asset user: ${ref}.`);
      validateAssetSource(variant, entry, asset);
    }
    validateCharacterFacts(entry, manifest, spanish);
    validateCombatFacts(entry);
  }
  for (const asset of inventory.values()) {
    for (const entryId of asset.usedBy) {
      const entry = (manifest.entries ?? []).find((candidate) => candidate.id === entryId);
      if (!entry || !entry.visual?.assetRefs?.includes(asset.outputRef)) {
        fail(`${variant}: asset inventory usage is not reflected by a same-variant entry: ${asset.outputRef} -> ${entryId}.`);
      }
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
