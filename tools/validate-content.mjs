import { existsSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const variants = ['steam-demo', 'full-game'];
const categories = new Set(['weapons', 'cores', 'mods', 'characters', 'enemies', 'bosses', 'maps', 'contracts']);
const coreIds = [
  'damage', 'attack-speed', 'crit-chance', 'crit-damage', 'move-speed',
  'attack-range', 'pickup-range', 'projectile-speed', 'area', 'armor',
  'regen', 'max-hp', 'evasion', 'thorns', 'lifesteal', 'duration',
  'luck', 'cursed', 'projectile-count', 'chaos',
];
const tierIds = ['gray', 'green', 'blue', 'purple', 'gold'];
const expectedModTierColors = {
  gray: '#8a94a2',
  green: '#5fd068',
  blue: '#3fa9f5',
  purple: '#b069ff',
  gold: '#f2b632',
};
const expectedModTierDistribution = { gray: 5, green: 4, blue: 3, purple: 4, gold: 1 };
const behaviorKinds = new Set([
  'additive-multiplier', 'additive-final-chance', 'multiplicative-current-value',
  'additive-rating', 'additive-flat', 'additive-points',
  'capped-percentage-points', 'rarity-weight-shift',
  'dual-additive-multiplier', 'build-gated-quantity', 'random-eligible-stat',
]);
const expectedBehaviorKinds = {
  damage: 'additive-multiplier', 'attack-speed': 'additive-multiplier',
  'crit-chance': 'additive-final-chance', 'crit-damage': 'additive-multiplier',
  'move-speed': 'additive-multiplier', 'attack-range': 'additive-multiplier',
  'pickup-range': 'multiplicative-current-value', 'projectile-speed': 'additive-multiplier',
  area: 'additive-multiplier', armor: 'additive-rating', regen: 'additive-flat',
  'max-hp': 'additive-flat', evasion: 'additive-points', thorns: 'additive-flat',
  lifesteal: 'capped-percentage-points', duration: 'additive-multiplier',
  luck: 'rarity-weight-shift', cursed: 'dual-additive-multiplier',
  'projectile-count': 'build-gated-quantity', chaos: 'random-eligible-stat',
};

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

function collectCopyIds(value, output = new Set()) {
  if (!value || typeof value !== 'object') return output;
  if (!Array.isArray(value) && typeof value.copyId === 'string') output.add(value.copyId);
  for (const nested of Array.isArray(value) ? value : Object.values(value)) collectCopyIds(nested, output);
  return output;
}

function hasSources(value) {
  return Array.isArray(value) && value.length > 0
    && value.every((source) => typeof source?.file === 'string' && typeof source?.symbol === 'string');
}

function validateSourcedCopy(variant, entry, field, value, manifest, spanish) {
  if (!isCopyValue(value?.copy) || !hasSources(value?.sources)) {
    fail(`${variant}:${entry.id}:${field}: synthesized Core copy requires a copy ID and one or more source references.`);
  }
  const copyId = value.copy.copyId;
  if (!manifest.copy?.en?.[copyId] || !spanish.copy?.[copyId]) {
    fail(`${variant}:${entry.id}:${field}: nested Core copy '${copyId}' is unresolved.`);
  }
}

function expectedMagnitudeToken(coreId, magnitude) {
  if (['damage', 'attack-speed', 'crit-chance', 'crit-damage', 'move-speed', 'attack-range', 'pickup-range', 'projectile-speed', 'area', 'armor', 'duration', 'luck'].includes(coreId)) {
    return String(Math.round(magnitude * 100));
  }
  if (coreId === 'regen') return String((magnitude * 60) / 5);
  if (coreId === 'cursed') return String(Math.round(magnitude * 100));
  return String(magnitude);
}

function validateCoreEntry(variant, entry, manifest, spanish) {
  if (entry.category !== 'cores') return;
  const coreId = entry.id.replace(/^core\./, '');
  if (!coreIds.includes(coreId)) fail(`${variant}:${entry.id}: Core is outside the exact active unlock union.`);
  if (entry.facts.some((item) => item.key === 'tierMagnitudes' || Array.isArray(item.value))) {
    fail(`${variant}:${entry.id}: raw unlabeled magnitude arrays are forbidden; publish ordered structured tier rows.`);
  }
  const core = entry.core;
  if (!core || !behaviorKinds.has(core.behaviorKind) || core.behaviorKind !== expectedBehaviorKinds[coreId] || !hasSources(core.behaviorKindSources)) {
    fail(`${variant}:${entry.id}: Core behavior kind is missing, unsupported, or incorrectly sourced.`);
  }
  for (const field of ['behavior', 'stacking', 'eligibility', 'consumers']) {
    validateSourcedCopy(variant, entry, field, core[field], manifest, spanish);
  }
  if (core.formula) validateSourcedCopy(variant, entry, 'formula', core.formula, manifest, spanish);
  if (!Array.isArray(core.edgeNotes)) fail(`${variant}:${entry.id}: Core edge notes must be an ordered sourced list.`);
  core.edgeNotes.forEach((note, index) => validateSourcedCopy(variant, entry, `edgeNotes[${index}]`, note, manifest, spanish));
  if (!Array.isArray(core.tiers) || core.tiers.length !== 5 || core.tiers.map((tier) => tier.tier).join('|') !== tierIds.join('|')) {
    fail(`${variant}:${entry.id}: Core tiers must be exactly Gray, Green, Blue, Purple, Gold in order.`);
  }
  core.tiers.forEach((tier) => {
    if (tier.name?.copyId !== `cores.tier.${tier.tier}.name` || !isCopyValue(tier.effect) || !hasSources(tier.magnitudeSources) || !hasSources(tier.availabilitySources)) {
      fail(`${variant}:${entry.id}:${tier.tier}: tier name, effect, or per-field provenance is incomplete.`);
    }
    const english = manifest.copy?.en?.[tier.effect.copyId];
    const translated = spanish.copy?.[tier.effect.copyId];
    if (typeof english !== 'string' || typeof translated !== 'string' || translated.trim() === '') {
      fail(`${variant}:${entry.id}:${tier.tier}: tier effect copy is unresolved.`);
    }
    if (JSON.stringify(numericTokens(english)) !== JSON.stringify(numericTokens(translated))) {
      fail(`${variant}:${entry.id}:${tier.tier}: localized tier effect must preserve every numeric display token.`);
    }
    if (coreId === 'chaos') {
      if (tier.magnitude !== null || !tier.available || numericTokens(english).length !== 0) {
        fail(`${variant}:${entry.id}:${tier.tier}: Chaos must use the selected stat's same-tier magnitude rather than publish a fabricated number.`);
      }
      return;
    }
    if (typeof tier.magnitude !== 'number' || !Number.isFinite(tier.magnitude)) {
      fail(`${variant}:${entry.id}:${tier.tier}: canonical numeric magnitude is missing.`);
    }
    const ammoAvailable = tier.tier === 'purple' || tier.tier === 'gold';
    if (coreId === 'projectile-count') {
      if (tier.magnitude !== 1 || tier.available !== ammoAvailable) {
        fail(`${variant}:${entry.id}:${tier.tier}: Ammo Feeder must be +1 and ordinary-draft legal only at Purple/Gold.`);
      }
      if (tier.available && numericTokens(english)[0] !== '1') fail(`${variant}:${entry.id}:${tier.tier}: Ammo Feeder display must show +1 projectile.`);
      if (!tier.available && numericTokens(english).length !== 0) fail(`${variant}:${entry.id}:${tier.tier}: unavailable Ammo Feeder tiers must not display a usable magnitude.`);
      return;
    }
    if (!tier.available || numericTokens(english)[0] !== expectedMagnitudeToken(coreId, tier.magnitude)) {
      fail(`${variant}:${entry.id}:${tier.tier}: magnitude and localized display are not numerically equivalent.`);
    }
    if (coreId === 'cursed') {
      const tokens = numericTokens(english);
      if (tokens[1] !== String(Math.round(tier.magnitude * 1.6 * 100))) {
        fail(`${variant}:${entry.id}:${tier.tier}: Cursed XP gain must be exactly 1.6 times its difficulty magnitude.`);
      }
    }
  });
  if (coreId === 'chaos') {
    const combined = ['behavior', 'stacking', 'eligibility', 'consumers', 'formula']
      .map((field) => manifest.copy.en[core[field].copy.copyId]).join(' ');
    if (!/uniformly/i.test(combined) || !/marginally useful/i.test(combined) || !/benefits the installed build/i.test(combined) || !/recorded Core level increments Chaos/i.test(combined) || /profile unlock state filters/i.test(combined)) {
      fail(`${variant}:${entry.id}: Chaos behavior invariants are incomplete or incorrectly claim profile filtering.`);
    }
  }
  if (coreId === 'projectile-count') {
    const combined = `${manifest.copy.en[core.eligibility.copy.copyId]} ${manifest.copy.en[core.consumers.copy.copyId]}`;
    for (const name of ['Bolt Cannon', 'Orbiting Blades', 'Scrap Tire', 'Scrap Turbine']) if (!combined.includes(name)) {
      fail(`${variant}:${entry.id}: Ammo Feeder build gate must name exactly its four supported weapon systems.`);
    }
  }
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

function validateModTierData(variant, manifest) {
  const modTiers = manifest.modTiers;
  if (
    modTiers?.registrySource?.file !== 'src/mods.ts'
    || modTiers.registrySource.symbol !== 'MOD_REGISTRY'
    || !Array.isArray(modTiers.entries)
    || modTiers.entries.length !== 17
    || !Array.isArray(modTiers.palette)
    || modTiers.palette.length !== tierIds.length
  ) {
    fail(`${variant}: missing or malformed source-projected Mod registry/tier metadata.`);
  }
  modTiers.palette.forEach((item, index) => {
    const tier = tierIds[index];
    if (
      item?.tier !== tier
      || typeof item.color !== 'string'
      || !/^#[0-9a-f]{6}$/.test(item.color)
      || item.color !== expectedModTierColors[tier]
      || item.source?.file !== 'src/mods.ts'
      || item.source?.symbol !== `TIER_COLORS.${tier}`
    ) {
      fail(`${variant}:${tier}: Mod tier palette must use the exact ordered selected-ref TIER_COLORS value and provenance.`);
    }
  });
  const projected = new Map();
  const distribution = Object.fromEntries(tierIds.map((tier) => [tier, 0]));
  for (const item of modTiers.entries) {
    if (
      typeof item?.id !== 'string'
      || projected.has(item.id)
      || !tierIds.includes(item.tier)
      || item.source?.file !== 'src/mods.ts'
      || item.source?.symbol !== `MOD_REGISTRY.${item.id}.tier`
    ) {
      fail(`${variant}:${item?.id}: source-projected Mod registry entries require a unique ID, allowlisted tier, and exact tier provenance.`);
    }
    projected.set(item.id, item.tier);
    distribution[item.tier] += 1;
  }
  if (tierIds.some((tier) => distribution[tier] !== expectedModTierDistribution[tier])) {
    fail(`${variant}: Mod tier distribution must be exactly gray=5, green=4, blue=3, purple=4, gold=1.`);
  }
  const entries = (manifest.entries ?? []).filter((entry) => entry.category === 'mods');
  if (entries.length !== projected.size) fail(`${variant}: published Mods must exactly match the source-projected 17-Mod registry set.`);
  for (const entry of entries) {
    const id = entry.id.replace(/^mod\./, '');
    const tier = assertFact(entry, 'tier', { file: 'src/mods.ts', symbol: `MOD_REGISTRY.${id}.tier` });
    if (!projected.has(id) || !tierIds.includes(tier.value) || tier.value !== projected.get(id)) {
      fail(`${variant}:${entry.id}: tier must be the one allowlisted singular value projected from its canonical MOD_REGISTRY record.`);
    }
  }
}

function validateVariant(variant) {
  const manifest = readJson(join(root, 'public', 'content', `${variant}.json`));
  const spanish = readJson(join(root, 'public', 'content', `${variant}.es.json`));
  if (manifest.schemaVersion !== 1 || manifest.variant !== variant || !/^git:[0-9a-f]{40}$/.test(manifest.sourceBuildVersion)) fail(`${variant}: invalid manifest identity or exact source version.`);
  if (spanish.schemaVersion !== 1 || spanish.variant !== variant || spanish.locale !== 'es') fail(`${variant}: invalid Spanish catalog identity.`);
  validateModTierData(variant, manifest);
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
    for (const copyId of collectCopyIds(entry)) {
      if (typeof manifest.copy?.en?.[copyId] !== 'string' || typeof spanish.copy?.[copyId] !== 'string' || spanish.copy[copyId].trim() === '') {
        fail(`${variant}:${entry.id}: recursively discovered copy ID '${copyId}' is unresolved in English or Spanish.`);
      }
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
    validateCoreEntry(variant, entry, manifest, spanish);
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
  const actualCoreIds = (manifest.entries ?? []).filter((entry) => entry.category === 'cores').map((entry) => entry.id.replace(/^core\./, '')).sort();
  if (actualCoreIds.length !== 20 || actualCoreIds.join('|') !== [...coreIds].sort().join('|')) {
    fail(`${variant}: active Core set must be exactly the 20 ids in PROFILE.unlockedCores ∪ CORE_QUEUE.`);
  }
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
