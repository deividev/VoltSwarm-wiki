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
const expectedDemoContracts = [
  ['arsenal-1', 'Deal at least 50,000 lifetime damage with 1 weapon.', { type: 'weapons-mastered', n: 1 }, { kind: 'next-weapon' }],
  ['arsenal-2', 'Deal at least 50,000 lifetime damage with each of 2 different weapons.', { type: 'weapons-mastered', n: 2 }, { kind: 'next-weapon' }],
  ['arsenal-3', 'Deal at least 50,000 lifetime damage with each of 3 different weapons.', { type: 'weapons-mastered', n: 3 }, { kind: 'next-weapon' }],
  ['arsenal-4', 'Deal at least 50,000 lifetime damage with each of 4 different weapons.', { type: 'weapons-mastered', n: 4 }, { kind: 'next-weapon' }],
  ['arsenal-5', 'Deal at least 50,000 lifetime damage with each of 5 different weapons.', { type: 'weapons-mastered', n: 5 }, { kind: 'next-weapon' }],
  ['ascension-1', 'Reach level 10 in a single run.', { type: 'reach-level', n: 10 }, { kind: 'next-core' }],
  ['ascension-2', 'Reach level 15 in a single run.', { type: 'reach-level', n: 15 }, { kind: 'next-core' }],
  ['ascension-3', 'Reach level 20 in a single run.', { type: 'reach-level', n: 20 }, { kind: 'next-core' }],
  ['boss-hunter', 'Defeat all 2 distinct boss types: Crusher King, Tesla Titan across your career.', { type: 'defeat-boss-types', requiredTypes: ['Crusher King', 'Tesla Titan'] }, { kind: 'socket', slot: 'weapon', index: 3 }],
  ['endurance-1', 'Survive 2 minutes in a single run.', { type: 'survive', seconds: 120 }, { kind: 'next-mod' }],
  ['endurance-2', 'Survive 4 minutes in a single run.', { type: 'survive', seconds: 240 }, { kind: 'next-mod' }],
  ['endurance-3', 'Survive 6 minutes in a single run.', { type: 'survive', seconds: 360 }, { kind: 'next-mod' }],
  ['first-blood', 'Defeat 1 boss across your career.', { type: 'defeat-bosses', n: 1 }, { kind: 'weapon', id: 'ricochet' }],
  ['foreman', 'Defeat all 2 distinct boss types: Crusher King, Tesla Titan across your career.', { type: 'defeat-all-boss-types', requiredTypes: ['Crusher King', 'Tesla Titan'] }, { kind: 'mod', id: 'magnetron-heart' }],
  ['full-loadout', 'Reach level 25 in a single run.', { type: 'reach-level', n: 25 }, { kind: 'socket', slot: 'core', index: 4 }],
  ['overkill', 'Destroy 800 machines in a single run.', { type: 'kills-in-run', n: 800 }, { kind: 'mod', id: 'overload-trigger' }],
  ['purist', 'Clear the Demo 1 time by defeating a Map 1 boss while carrying exactly 1 positive-level weapon and 0 Mods; clock-only survival and defeat do not count.', { type: 'minimal-complete-runs', n: 1 }, { kind: 'mod', id: 'phase-chassis' }],
  ['scrap-quota-1', 'Destroy 300 machines across your career.', { type: 'lifetime-kills', n: 300 }, { kind: 'next-core' }],
  ['scrap-quota-2', 'Destroy 1,500 machines across your career.', { type: 'lifetime-kills', n: 1500 }, { kind: 'next-core' }],
  ['scrap-quota-3', 'Destroy 5,000 machines across your career.', { type: 'lifetime-kills', n: 5000 }, { kind: 'next-core' }],
  ['scrap-quota-4', 'Destroy 12,000 machines across your career.', { type: 'lifetime-kills', n: 12000 }, { kind: 'next-core' }],
  ['second-wind', 'Clear the Demo 1 time by defeating a Map 1 boss; clock-only survival and defeat do not count.', { type: 'complete-runs', n: 1 }, { kind: 'socket', slot: 'core', index: 3 }],
  ['untouchable', 'Survive 5 minutes in a single run while taking exactly 0 damage.', { type: 'flawless-run', seconds: 300 }, { kind: 'discards', n: 1 }],
  ['veteran-1', 'Finish 3 runs to a recorded end; victories and Demo clears, clock-only survivals, and defeats all count, but quitting early does not.', { type: 'finish-runs', n: 3 }, { kind: 'next-core' }],
  ['veteran-2', 'Finish 8 runs to a recorded end; victories and Demo clears, clock-only survivals, and defeats all count, but quitting early does not.', { type: 'finish-runs', n: 8 }, { kind: 'next-core' }],
  ['veteran-3', 'Finish 15 runs to a recorded end; victories and Demo clears, clock-only survivals, and defeats all count, but quitting early does not.', { type: 'finish-runs', n: 15 }, { kind: 'next-core' }],
  ['veteran-4', 'Finish 25 runs to a recorded end; victories and Demo clears, clock-only survivals, and defeats all count, but quitting early does not.', { type: 'finish-runs', n: 25 }, { kind: 'next-core' }],
];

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

function validateCharacterVisual(variant, entry, field, visual, expected, inventory) {
  const outputRef = `assets/${variant}/${expected.file}`;
  if (!visual || visual.assetRef !== outputRef || visual.relationship !== expected.relationship
    || visual.source?.file !== expected.source.file || visual.source?.symbol !== expected.source.symbol) {
    fail(`${variant}:${entry.id}:${field}: Character visual must preserve the exact file, relationship, and selected-ref provenance.`);
  }
  const asset = inventory.get(outputRef);
  if (!asset || !asset.usedBy.includes(entry.id)) fail(`${variant}:${entry.id}:${field}: Character visual is absent from the same-variant inventory or its usedBy set.`);
  const relationships = asset.usageSources?.filter((usage) => usage.entryId === entry.id
    && usage.source?.file === expected.source.file && usage.source?.symbol === expected.source.symbol) ?? [];
  if (relationships.length !== 1) fail(`${variant}:${entry.id}:${field}: Character visual requires exactly one matching nested usage provenance record.`);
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
  if (coreId === 'regen') return String((magnitude * 60) / 10);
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
    if (coreId === 'regen') {
      const tickSeconds = 10;
      const expected = [String(tier.magnitude), String(tickSeconds), String((tier.magnitude * 60) / tickSeconds)];
      if (!tier.available || JSON.stringify(numericTokens(english)) !== JSON.stringify(expected)) {
        fail(`${variant}:${entry.id}:${tier.tier}: Nanobot Swarm must display both canonical HP per ${tickSeconds}-second tick and derived HP/min.`);
      }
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
  if (variant === 'steam-demo' && coreId === 'regen') {
    const expected = [1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6];
    if (core.tiers.some((tier, index) => tier.magnitude !== expected[index])) fail(`${variant}:${entry.id}: Regen magnitudes must remain the canonical per-tick sixths.`);
    const formula = manifest.copy.en[core.formula?.copy?.copyId] ?? '';
    if (formula !== 'A tick occurs every 10 seconds; HP/min = HP per tick × 60 ÷ 10.') fail(`${variant}:${entry.id}: Regen formula must preserve the exact 10-second tick conversion.`);
  }
  if (variant === 'steam-demo' && coreId === 'lifesteal') {
    const expected = [0.1, 0.5, 1, 1.5, 2];
    if (core.tiers.some((tier, index) => tier.magnitude !== expected[index])) fail(`${variant}:${entry.id}: Lifesteal tiers must remain exact percentage-point values.`);
  }
  if (variant === 'steam-demo' && coreId === 'max-hp') {
    const edge = manifest.copy.en[core.edgeNotes[0]?.copy?.copyId] ?? '';
    if (edge !== 'Max HP (Hull Plates) Core upgrades do not trigger Field Engineer repair; all other successful Core installs and upgrades do.') fail(`${variant}:${entry.id}: Hull Plates must remain explicitly excluded from Field Repair.`);
  }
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
    const derived = {
      'enemy.furnace-mite': { slot: 0, modelKey: 'furnace-mite', assetModels: ['furnace-mite'] },
      'enemy.axle-runner': { slot: 1, modelKey: 'axle-runner', assetModels: ['axle-runner'] },
      'enemy.slagcaster': { slot: 4, modelKey: 'slagcaster', assetModels: ['slagcaster', 'slagcaster-closed'] },
    }[entry.id];
    const relationshipSource = derived
      ? { file: 'src/config.ts', symbol: `ENEMY_TYPES[${derived.slot}].mapModelKeys.megafactory` }
      : modelKey.source;
    if (
      typeof modelKey.value !== 'string'
      || !/^[a-z0-9-]+$/.test(modelKey.value)
      || modelKey.source?.file !== 'src/config.ts'
      || (derived
        ? modelKey.value !== derived.modelKey || modelKey.source?.symbol !== relationshipSource.symbol
        : !/^ENEMY_TYPES\[\d+\]\.modelKey$/.test(modelKey.source?.symbol ?? ''))
    ) {
      fail(`${variant}:${entry.id}: enemy/boss art requires an exact ENEMY_TYPES model relationship; inferred name mappings are forbidden.`);
    }
    const assetModels = derived?.assetModels ?? [modelKey.value];
    const allowedSymbols = assetModels.flatMap((assetModel) => [
      `VOXEL_MODELS.${assetModel}.ref`,
      `VOXEL_MODELS.${assetModel}.sideProfileRef`,
      `VOXEL_MODELS.${assetModel}.backPaintRef`,
      `VOXEL_MODELS.${assetModel}.topPaintRef`,
    ]);
    if (source.file !== 'src/models/registry.ts' || !allowedSymbols.includes(source.symbol)) {
      fail(`${variant}:${entry.id}: enemy/boss asset must be a declared visual ref of its explicit model key.`);
    }
    const relationships = asset.usageSources?.filter((usage) => usage.entryId === entry.id) ?? [];
    if (
      relationships.length !== 1
      || relationships[0].source?.file !== relationshipSource.file
      || relationships[0].source?.symbol !== relationshipSource.symbol
    ) {
      fail(`${variant}:${entry.id}: enemy/boss asset must record the exact ENEMY_TYPES[index].modelKey relationship that authorizes it.`);
    }
  } else if (entry.category === 'maps') {
    const expectedSources = {
      'map.scrapyard': [
        { symbol: 'VISUAL.ground.aiTextureUrl', sourceRef: 'assets/2d/ground-factory-floor.png' },
        { file: 'src/models/registry.ts', symbol: 'VOXEL_MODELS.arena-wall-scrapyard.ref', sourceRef: 'assets/2d/prop-arena-wall-front-v1.png' },
      ],
      'map.megafactory': { symbol: 'MEGAFACTORY_MAP.aiTextureUrl', sourceRef: 'assets/2d/ground-megafactory-floor-v14.png' },
    };
    const candidates = Array.isArray(expectedSources[entry.id]) ? expectedSources[entry.id] : [expectedSources[entry.id]];
    const expected = candidates.find((candidate) => candidate && asset.sourceRef === candidate.sourceRef);
    if (!expected || source.file !== (expected.file ?? 'src/config.ts') || source.symbol !== expected.symbol) {
      fail(`${variant}:${entry.id}: map art must preserve its exact src/config.ts texture declaration and canonical asset path.`);
    }
  } else {
    fail(`${variant}:${entry.id}: ${entry.category} cannot publish an approved raster asset.`);
  }
}

function validateCharacterFacts(entry, manifest, spanish, inventory) {
  if (entry.category !== 'characters') return;
  const characterId = entry.id.replace(/^character\./, '');
  if (characterId !== 'field-engineer') fail(`${entry.id}: active Character set must be exactly field-engineer.`);
  if (entry.facts.length !== 1) fail(`${entry.id}: dense legacy stats/unlock facts must not duplicate typed Character details.`);
  assertFact(entry, 'modelKey', { file: 'src/characters.ts', symbol: 'CHARACTER_REGISTRY.field-engineer.modelKey' });
  const detail = entry.character;
  if (!detail || detail.identity?.registryId !== characterId || detail.identity?.modelKey !== 'field-engineer') fail(`${entry.id}: missing canonical typed identity/model projection.`);
  if (!hasSources(detail.identity.registrySources) || !hasSources(detail.identity.modelSources)) fail(`${entry.id}: identity and model claims require source arrays.`);
  if (detail.availability?.registryActive !== true || detail.availability?.unlockKind !== 'default' || detail.availability?.startingProfile !== true) fail(`${entry.id}: registry activity, default unlock kind, and starting-profile membership must remain distinct and exact.`);
  if (Object.prototype.hasOwnProperty.call(detail.availability, 'visual')) fail(`${entry.id}: availability has no honest dedicated icon and must remain text-only.`);
  for (const [field, sources] of [['registrySources', detail.availability.registrySources], ['unlockSources', detail.availability.unlockSources], ['profileSources', detail.availability.profileSources]]) {
    if (!hasSources(sources)) fail(`${entry.id}:availability.${field}: missing exact source array.`);
  }
  validateSourcedCopy(manifest.variant, entry, 'availability.summary', detail.availability.summary, manifest, spanish);

  const statVisual = (key, file) => ({ file: `assets/2d/${file}`, relationship: 'exact-stat', source: { file: 'src/hud.ts', symbol: `STAT_ICON_IMAGES.${key}` } });
  const physicalVisual = (id, file) => ({ file: `assets/2d/${file}`, relationship: 'exact-physical-stat', source: { file: 'src/characters.ts', symbol: `characterStatRows.${id}.icon` } });
  const expectedRows = [
    ['physical-max-hp', 110, 100, 'flat', 'HP', physicalVisual('max-hp', 'icon-card-max-hp.png')],
    ['damage', .95, 1, 'multiplier', 'x', statVisual('damage', 'icon-stat-damage.png')], ['attack-speed', 1, 1, 'multiplier', 'x', statVisual('attackSpeed', 'icon-stat-attack-speed.png')],
    ['crit-chance', .05, .05, 'chance-fraction', '%', statVisual('critChance', 'icon-stat-crit.png')], ['crit-damage', .5, .5, 'fraction-percent', '% bonus', statVisual('critDamage', 'icon-stat-crit-damage.png')],
    ['move-speed', 1, 1, 'multiplier', 'x', statVisual('moveSpeed', 'icon-stat-move-speed.png')], ['attack-range', 1, 1, 'multiplier', 'x', statVisual('attackRange', 'icon-stat-range.png')],
    ['pickup-range', 4.5, 4.5, 'world-units', 'world units', statVisual('pickupRange', 'icon-stat-pickup.png')], ['projectile-count', 0, 0, 'flat', 'projectiles', statVisual('projectileCount', 'icon-stat-projectiles-v2.png')],
    ['projectile-speed', 1, 1, 'multiplier', 'x', statVisual('projectileSpeed', 'icon-stat-proj-speed.png')], ['area', 1, 1, 'multiplier', 'x', statVisual('area', 'icon-stat-area.png')],
    ['armor', .05, 0, 'rating', 'rating', statVisual('armor', 'icon-stat-armor-v2.png')], ['regen', 0, 0, 'hp-per-tick', 'HP / 10 s tick', statVisual('regen', 'icon-stat-regen.png')],
    ['luck', 0, 0, 'rating', 'rarity-weight rating', statVisual('luck', 'icon-stat-luck.png')], ['cursed-difficulty', 0, 0, 'fraction-percent', '%', statVisual('cursedDifficulty', 'icon-stat-cursed.png')],
    ['xp-gain', 1, 1, 'multiplier', 'x', statVisual('xpGain', 'icon-stat-xp-gain-v2.png')], ['evasion', 0, 0, 'rating', 'points', statVisual('evasion', 'icon-stat-evasion.png')],
    ['thorns', 0, 0, 'flat', 'contact damage', statVisual('thorns', 'icon-stat-thorns.png')], ['lifesteal', 0, 0, 'percentage-points', '%', statVisual('lifesteal', 'icon-stat-lifesteal.png')],
    ['duration', 1, 1, 'multiplier', 'x', statVisual('duration', 'icon-stat-duration.png')], ['physical-move-speed', 11, 11, 'world-units', 'world units / s', physicalVisual('move-speed', 'icon-stat-move-speed.png')],
  ];
  if (!Array.isArray(detail.stats) || detail.stats.length !== expectedRows.length || detail.stats.map((row) => row.id).join('|') !== expectedRows.map(([id]) => id).join('|')) {
    fail(`${entry.id}: Character comparison rows must preserve the exact physical/defaultStats order (${expectedRows.length} rows).`);
  }
  const sourceFiles = new Set(['src/characters.ts', 'src/config.ts', 'src/stats.ts', 'src/player.ts', 'src/upgrades.ts']);
  detail.stats.forEach((row, index) => {
    const [id, value, baseline, kind, unit, expectedVisual] = expectedRows[index];
    if (row.id !== id || row.value !== value || row.baseline !== baseline || Math.abs(row.delta - (row.value - row.baseline)) > 1e-12 || !Number.isFinite(row.value) || !Number.isFinite(row.baseline) || !Number.isFinite(row.delta)) fail(`${entry.id}:${id}: invalid value, baseline, or delta arithmetic.`);
    if (row.display?.kind !== kind || row.display?.unit !== unit) fail(`${entry.id}:${id}: incorrect semantic kind or unit.`);
    if (!isCopyValue(row.label) || !hasSources(row.valueSources) || !hasSources(row.baselineSources)) fail(`${entry.id}:${id}: stat label and value/baseline source arrays are required.`);
    validateCharacterVisual(manifest.variant, entry, `stats.${id}.visual`, row.visual, expectedVisual, inventory);
    for (const source of [...row.valueSources, ...row.baselineSources]) if (!sourceFiles.has(source.file)) fail(`${entry.id}:${id}: source '${source.file}' is outside the Character stat allowlist.`);
    if (row.meaning) validateSourcedCopy(manifest.variant, entry, `stats.${id}.meaning`, row.meaning, manifest, spanish);
    if (row.formula) validateSourcedCopy(manifest.variant, entry, `stats.${id}.formula`, row.formula, manifest, spanish);
  });
  const xpVisual = detail.stats.find((row) => row.id === 'xp-gain')?.visual;
  const cursedVisual = detail.stats.find((row) => row.id === 'cursed-difficulty')?.visual;
  if (xpVisual?.assetRef.endsWith('/icon-stat-cursed.png') || xpVisual?.source?.symbol === 'STAT_ICON_IMAGES.cursedDifficulty'
    || cursedVisual?.assetRef.endsWith('/icon-stat-xp-gain-v2.png') || cursedVisual?.source?.symbol === 'STAT_ICON_IMAGES.xpGain') {
    fail(`${entry.id}: XP Gain and Cursed Difficulty visual substitution is explicitly forbidden.`);
  }
  const armor = detail.stats.find((row) => row.id === 'armor');
  if (!armor?.meaning || !armor?.formula || /5% damage reduction/i.test(manifest.copy.en[armor.meaning.copy.copyId] ?? '')) fail(`${entry.id}: armor .05 must remain a rating with its diminishing-returns formula, never a 5% reduction claim.`);
  if (!detail.stats.find((row) => row.id === 'move-speed')?.meaning || !detail.stats.find((row) => row.id === 'physical-move-speed')?.meaning) fail(`${entry.id}: stats.moveSpeed multiplier and physical move speed require explicit distinct meanings.`);

  const signature = detail.signature;
  const expectedRepairFraction = .01;
  if (!isCopyValue(signature?.name) || !isCopyValue(signature?.badge) || signature.repairFraction !== expectedRepairFraction || signature.timing !== 'post-upgrade' || signature.cap !== 'max-hp' || signature.rounding !== 'none' || !hasSources(signature.sources)) fail(`${entry.id}: Field Repair fraction/order/cap/rounding projection is invalid.`);
  if (manifest.variant === 'steam-demo') {
    const exactCopy = new Map([
      [entry.copy.descriptionId, 'A forgiving chassis that turns Core upgrades into small repairs.'],
      [signature.name.copyId, 'Field Repair'],
      [signature.badge.copyId, '1% MAX HP / CORE UPGRADE'],
      [signature.effect.copy.copyId, 'Installing or upgrading a Core restores 1% of maximum HP, except Hull Plates.'],
      [signature.formula.copy.copyId, 'new HP = min(post-upgrade max HP, old HP + post-upgrade max HP × 0.01)'],
      [detail.tradeoff.copy.copyId, 'More durability and minor repair access, but 5% less damage.'],
    ]);
    for (const [copyId, expected] of exactCopy) if (manifest.copy.en[copyId] !== expected) fail(`${entry.id}:${copyId}: canonical Field Engineer copy drifted.`);
    if (!hasSources(signature.nameSources) || signature.nameSources[0].symbol !== 'CHARACTER_REGISTRY.field-engineer.signature.name'
      || !hasSources(signature.badgeSources) || signature.badgeSources[0].symbol !== 'CHARACTER_REGISTRY.field-engineer.signature.badge'
      || !signature.effect.sources.some((source) => source.file === 'src/characters.ts' && source.symbol === 'CHARACTER_REGISTRY.field-engineer.signature.description')) fail(`${entry.id}: signature name, badge, and description provenance is incomplete.`);
    for (const expected of [
      ['src/game.ts', 'Game.applyUpgrade'], ['src/characters.ts', 'fieldRepairHp'], ['src/config.ts', 'CHARACTER_BALANCE.fieldEngineer.fieldRepairFraction'],
    ]) if (!signature.sources.some((source) => source.file === expected[0] && source.symbol === expected[1])) fail(`${entry.id}: Field Repair provenance is incomplete.`);
  }
  validateSourcedCopy(manifest.variant, entry, 'signature.trigger', signature.trigger, manifest, spanish);
  validateSourcedCopy(manifest.variant, entry, 'signature.effect', signature.effect, manifest, spanish);
  validateSourcedCopy(manifest.variant, entry, 'signature.formula', signature.formula, manifest, spanish);
  if (!Array.isArray(signature.conditions) || signature.conditions.length !== 4 || !Array.isArray(signature.edgeNotes) || signature.edgeNotes.length !== 3) fail(`${entry.id}: Field Repair must publish the recognized trigger conditions and runtime edges.`);
  signature.conditions.forEach((item, index) => validateSourcedCopy(manifest.variant, entry, `signature.conditions[${index}]`, item, manifest, spanish));
  signature.edgeNotes.forEach((item, index) => validateSourcedCopy(manifest.variant, entry, `signature.edgeNotes[${index}]`, item, manifest, spanish));
  const signatureText = [signature.trigger, signature.effect, signature.formula, ...signature.conditions, ...signature.edgeNotes].map((item) => manifest.copy.en[item.copy.copyId]).join(' ');
  const expectedSignatureFragments = manifest.variant === 'steam-demo'
    ? ['increases its own recorded Core level', 'first install', 'except Max HP', 'Hull Plates', 'Chaos', 'recording-forced', 'Max HP (Hull Plates), weapons, weapon branches, Mods, fallback', 'post-upgrade max HP', 'explicitly excluded', 'no rounding, minimum heal, or overheal', 'Boss Lab']
    : ['increases its own recorded Core level', 'first install', 'except Max HP', 'Chaos', 'recording-forced', 'Max HP, weapons, weapon branches, Mods, fallback', 'post-upgrade maximum HP', 'explicitly excluded', 'no rounding, minimum heal, or overheal', 'Boss Lab'];
  for (const fragment of expectedSignatureFragments) if (!signatureText.includes(fragment)) fail(`${entry.id}: Field Repair runtime copy is missing recognized edge '${fragment}'.`);
  validateCharacterVisual(manifest.variant, entry, 'signature.visual', signature.visual, { file: 'assets/2d/icon-item-repair.png', relationship: 'signature', source: { file: 'src/hud.ts', symbol: 'Hud.renderCharacterRoster.signature.icon' } }, inventory);

  validateSourcedCopy(manifest.variant, entry, 'tradeoff', detail.tradeoff, manifest, spanish);
  validateCharacterVisual(manifest.variant, entry, 'tradeoff.visual', detail.tradeoff.visual, { file: 'assets/2d/icon-stat-damage.png', relationship: 'tradeoff', source: { file: 'src/hud.ts', symbol: 'Hud.renderCharacterRoster.tradeoff.icon' } }, inventory);
  const recommendation = detail.recommendation;
  if (recommendation?.weaponId !== 'bolt' || recommendation?.weaponName?.copyId !== 'weapons.weapon.bolt.name' || recommendation?.labelOnly !== true || recommendation?.altersDraftPool !== false || !hasSources(recommendation.sources)) fail(`${entry.id}: recommended weapon must be active Bolt Cannon with label-only semantics.`);
  validateSourcedCopy(manifest.variant, entry, 'recommendation.guidance', recommendation.guidance, manifest, spanish);
  const recommendationText = manifest.copy.en[recommendation.guidance.copy.copyId];
  if (!recommendationText.includes('label-only') || !recommendationText.includes('not a full loadout') || !recommendationText.includes('does not add, remove, reorder, or reweight')) fail(`${entry.id}: recommendation scope must explicitly exclude draft-pool and full-loadout semantics.`);
  validateCharacterVisual(manifest.variant, entry, 'recommendation.visual', recommendation.visual, { file: 'assets/2d/icon-weapon-bolt.png', relationship: 'recommendedWeapon', source: { file: 'src/hud.ts', symbol: 'WEAPON_ICON_IMAGES.bolt' } }, inventory);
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
      const discharge = assertFact(entry, 'dischargeDamageMaxHpFraction', { file: 'src/config.ts', symbol: 'FINAL_BOSS.discharge.projectileDamagePct' });
      if (discharge.value !== 0.2 || entry.provisional === true || entry.facts.some((fact) => fact.source?.symbol?.includes('FINAL_BOSS_PROVISIONAL'))) {
        fail(`${entry.id}: Hazard Marshal must publish the canonical 20% max-HP discharge and must not remain provisional.`);
      }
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

function entryAssetRefs(entry) {
  const refs = [...(entry.visual?.assetRefs ?? [])];
  if (entry.character) {
    refs.push(...entry.character.stats.map((row) => row.visual?.assetRef).filter(Boolean));
    for (const visual of [entry.character.signature?.visual, entry.character.tradeoff?.visual, entry.character.recommendation?.visual]) {
      if (visual?.assetRef) refs.push(visual.assetRef);
    }
  }
  return refs;
}

function validateEnemyVisualVariants(variant, entry, manifest, inventory) {
  if (Object.hasOwn(entry, 'enemyVisualVariants')) fail(`${variant}:${entry.id}: nested enemyVisualVariants are forbidden; map enemies are independent identities.`);
}

function validateFullGameEnemySnapshot(variant, entry, manifest, spanish, inventory) {
  if (variant === 'steam-demo' && entry.category === 'enemies') {
    const expectedViews = {
      'enemy.voltling': [['ref-voltling-front.png', 'ca89f17e81145f0523c108ed3950509e6714160806b2c4f6d4e0a5356370dc95'], ['ref-voltling-side-v1.png', 'a2aebd1dd5d3f85025cdfeb82ade30866574fd02389536133542d57a7d27f8e5'], ['ref-voltling-back-v1.png', '4e7aec18f7dafffae1c6899ddac1201819f23decb7935227c878e86089968ebf']],
      'enemy.sparkrunner': [['ref-sparkrunner-front-v6.png', 'be0b366f29ae27996878f629722c326da84692754e4d32a8e63695d24a7fe6af'], ['ref-sparkrunner-side-v6.png', 'f548c8de214735de73c5738c8306f94e1786f1b1a18bc82e835952e72cdcb513'], ['ref-sparkrunner-back-v6.png', 'a2c5aeb926711df5df67ae9fa2b8f4f68f437e9cb165f42b8426b849553f8b34']],
      'enemy.rustbrute': [['ref-rustbrute-front-v2.png', 'dd8d947e73e2c645114f8ff31bae214f089c06a2dda7b31463ae2cdedd4bc7d6'], ['ref-rustbrute-side-v2.png', 'b2a71a9a7ea7b6524b90ca9ee7180d129c4a33ed70456b4267dacd993df66903'], ['ref-rustbrute-back-v1.png', '8b5b9d261fb71d8f8655bf098cffc517f91d6f522388007757b2be9f7269819b']],
      'enemy.roller': [['ref-roller-front.png', '58498441d454c1e6daca8c7e59915363b58a9d286a5c7e01b01149ae77d870bd'], ['ref-roller-side-v1.png', 'dd298e7323077f777d69a9a1a6481c96395951fbd83d5e8aa37c76d5d62b7654'], ['ref-roller-back-v1.png', '58498441d454c1e6daca8c7e59915363b58a9d286a5c7e01b01149ae77d870bd']],
      'enemy.gunner': [['ref-gunner-front.png', '74ddbb67880ec44262ab3df86cd1eddf508da17c3e96996c1609509c5fea4bb7'], ['ref-gunner-side-v1.png', '6361fc1148105ccf489c83153ea3e0604bad1bedb2f32a8bcc6771fceb0f0404'], ['ref-gunner-back-v1.png', '56b084ff6de46431db18a7d147ff0e23e279f507b6f526eae444050f4e5d649a']],
      'enemy.drone': [['ref-drone-front-v2.png', '81085eb2b0d79ba090f18df78d20c3e53f46a3aa9ab8f71474b71f6011010402'], ['ref-drone-side-v2.png', '0d1f0e7fb77e67b13d5a953d468d297926f7acfc92f838818622fbd70b6c7ffa'], ['ref-drone-back-v2.png', '9e89b496c1bea2cd3ace9ae803aadad22fe27da117c97e8dadeb74b8d737508c']],
    }[entry.id];
    if (!expectedViews) fail(`${variant}:${entry.id}: unexpected active enemy identity.`);
    const expectedRefs = expectedViews.map(([file]) => `assets/${variant}/assets/2d/${file}`);
    if (entry.visual?.assetRefs?.join('|') !== expectedRefs.join('|')) fail(`${variant}:${entry.id}: every active enemy requires exact canonical front/side/back views.`);
    expectedRefs.forEach((ref, index) => {
      const asset = inventory.get(ref);
      if (!asset || asset.sourceOrigin !== `git:${manifest.sourceRef}:public/${asset.sourceRef}` || asset.sha256 !== expectedViews[index][1]) fail(`${variant}:${entry.id}: canonical view lacks immutable Git provenance or exact hash: ${ref}.`);
    });
  }
  if (entry.id === 'enemy.drone') {
    const expected = ['front-v2', 'side-v2', 'back-v2'].map((view) => `assets/${variant}/assets/2d/ref-drone-${view}.png`);
    const expectedHashes = ['81085eb2b0d79ba090f18df78d20c3e53f46a3aa9ab8f71474b71f6011010402', '0d1f0e7fb77e67b13d5a953d468d297926f7acfc92f838818622fbd70b6c7ffa', '9e89b496c1bea2cd3ace9ae803aadad22fe27da117c97e8dadeb74b8d737508c'];
    if (entry.visual?.assetRefs?.join('|') !== expected.join('|')) fail(`${variant}:${entry.id}: Drone must use its exact canonical v2 front/side/back views.`);
    for (const [index, ref] of expected.entries()) {
      const asset = inventory.get(ref);
      if (!asset || asset.sourceOrigin !== `git:${manifest.sourceRef}:public/${asset.sourceRef}` || asset.sha256 !== expectedHashes[index]) fail(`${variant}:${entry.id}: Drone v2 asset must come from the immutable Git snapshot with its exact hash: ${ref}.`);
    }
    if (entry.visual.assetRefs.some((ref) => /ref-drone-front\.png$/.test(ref))) fail(`${variant}:${entry.id}: legacy unversioned Drone art is forbidden.`);
  }
  if (variant !== 'full-game') return;
  if (/(?:arc[- ]courier|forge[- ]dart)/i.test(JSON.stringify(entry))) fail(`${variant}:${entry.id}: preproduction-only enemy content must not be published.`);
  const derived = {
    'enemy.furnace-mite': { slot: 0, baseId: 'enemy.voltling', name: 'Furnace Mite', gameplayIdentity: 'Voltling', modelKey: 'furnace-mite', views: ['front-v1', 'side-v1', 'back-v1', 'top-v1'] },
    'enemy.axle-runner': { slot: 1, baseId: 'enemy.sparkrunner', name: 'Axle Runner', gameplayIdentity: 'Sparkrunner', modelKey: 'axle-runner', views: ['front-v1', 'side-v1', 'back-v1'] },
    'enemy.slagcaster': { slot: 4, baseId: 'enemy.gunner', name: 'Slagcaster', gameplayIdentity: 'Gunner', modelKey: 'slagcaster', views: ['deployed-front-v1', 'deployed-side-v1', 'deployed-back-v1', 'closed-front-v1', 'closed-side-v1', 'closed-back-v1'], provisional: true },
  }[entry.id];
  if (derived) {
    const relationship = { file: 'src/config.ts', symbol: `ENEMY_TYPES[${derived.slot}].mapModelKeys.megafactory` };
    if (manifest.copy.en[entry.copy.nameId] !== derived.name || entry.provisional !== derived.provisional) fail(`${variant}:${entry.id}: independent map identity name/provisional state drifted.`);
    const localized = {
      gameplayIdentity: { copyId: `enemies.${derived.baseId}.name`, en: derived.gameplayIdentity, es: derived.gameplayIdentity === 'Sparkrunner' ? 'Correcorriente' : derived.gameplayIdentity === 'Gunner' ? 'Artillero' : 'Voltling', source: { file: 'src/config.ts', symbol: `ENEMY_TYPES[${derived.slot}].name` } },
      mapName: { copyId: 'maps.map.megafactory.name', en: 'Swarm Foundry', es: 'Fundición del Enjambre', source: { file: 'src/config.ts', symbol: 'MAPS[1].title' } },
    };
    for (const [key, expected] of Object.entries(localized)) {
      const value = assertFact(entry, key, expected.source).value;
      if (!isCopyValue(value) || value.copyId !== expected.copyId || manifest.copy.en[value.copyId] !== expected.en || spanish.copy[value.copyId] !== expected.es) fail(`${variant}:${entry.id}:${key}: translated identity metadata or canonical provenance drifted.`);
    }
    const statKeys = ['behavior', 'hp', 'speed', 'scale', 'radius', 'xp', 'color', 'unlockAtS', 'weight', 'gold', 'capacity'];
    const baseEntry = manifest.entries.find((candidate) => candidate.id === derived.baseId);
    for (const key of statKeys) {
      const fact = assertFact(entry, key, { file: 'src/config.ts', symbol: `ENEMY_TYPES[${derived.slot}].${key}` });
      if (JSON.stringify(fact.value) !== JSON.stringify(assertFact(baseEntry, key).value)) fail(`${variant}:${entry.id}:${key}: derived gameplay stat must exactly copy ${derived.baseId}.`);
    }
    const combatKeys = ['rawContactDamage', 'eliteContactDamageMultiplier', 'eliteRawContactDamage', ...(entry.id === 'enemy.slagcaster' ? ['rawProjectileDamage'] : [])];
    for (const key of combatKeys) {
      if (JSON.stringify(assertFact(entry, key).value) !== JSON.stringify(assertFact(baseEntry, key).value)) fail(`${variant}:${entry.id}:${key}: derived combat fact must exactly copy ${derived.baseId}.`);
    }
    const expectedRefs = derived.views.map((view) => {
      return `assets/full-game/assets/2d/ref-${derived.modelKey}-${view}.png`;
    });
    if (entry.visual?.assetRefs?.join('|') !== expectedRefs.join('|')) fail(`${variant}:${entry.id}: exact versioned runtime asset order drifted.`);
    for (const ref of expectedRefs) {
      const asset = inventory.get(ref);
      if (!asset || asset.sourceOrigin !== `git:${manifest.sourceRef}:public/${asset.sourceRef}`) fail(`${variant}:${entry.id}: asset must come from the immutable Git snapshot: ${ref}.`);
    }
    if (entry.id === 'enemy.slagcaster') {
      const expectedBehavior = { preferredDist: 14, deployDurationS: 0.72, retractDurationS: 0.48, fullyDeployedProgress: 0.999, firstShotDelayS: 0.2, rollingRadius: 0.61 };
      for (const [key, value] of Object.entries(expectedBehavior)) {
        if (assertFact(entry, `slagcaster.${key}`, { file: 'src/config.ts', symbol: `SLAGCASTER.${key}` }).value !== value) fail(`${variant}:${entry.id}: SLAGCASTER.${key} drifted.`);
      }
      for (const key of ['projectile', 'transform']) assertFact(entry, `slagcaster.${key}`, { file: 'src/config.ts', symbol: `SLAGCASTER.${key}` });
    }
    const allowedFacts = new Set(['gameplayIdentity', 'mapName', 'modelKey', ...statKeys, ...combatKeys]);
    if (entry.id === 'enemy.slagcaster') for (const key of ['preferredDist', 'deployDurationS', 'retractDurationS', 'fullyDeployedProgress', 'firstShotDelayS', 'rollingRadius', 'projectile', 'transform']) allowedFacts.add(`slagcaster.${key}`);
    if (entry.facts.some((fact) => !allowedFacts.has(fact.key)) || entry.facts.length !== allowedFacts.size) fail(`${variant}:${entry.id}: derived identity contains invented or duplicate gameplay facts.`);
  }
  if (entry.id === 'boss.hazard-marshal') {
    const exact = { hp: 100000, speed: 4.8, contactRadius: 2.2 };
    for (const [key, value] of Object.entries(exact)) {
      const fact = assertFact(entry, key, { file: 'src/config.ts', symbol: `ENEMY_TYPES[8].${key}` });
      if (fact.value !== value) fail(`${variant}:${entry.id}: canonical ${key} drifted from ${value}.`);
    }
  }
}

function validateDemoContracts(manifest, spanish) {
  if (manifest.variant !== 'steam-demo') return;
  const entries = manifest.entries.filter((entry) => entry.category === 'contracts');
  const expectedIds = expectedDemoContracts.map(([id]) => `contract.${id}`);
  if (entries.length !== 27 || entries.map((entry) => entry.id).join('|') !== expectedIds.join('|')) fail('steam-demo: publish exactly the 27 canonical active contracts in stable order.');
  if (/(?:two-of-a-kind|proving-ground)/i.test(JSON.stringify(entries))) fail('steam-demo: latent contracts must not reach the public snapshot.');
  for (const [id, description, objective, reward] of expectedDemoContracts) {
    const entry = entries.find((candidate) => candidate.id === `contract.${id}`);
    if (!entry || entry.source?.file !== 'src/contracts.ts' || entry.source?.symbol !== `ACTIVE_CONTRACTS.${id}`) fail(`steam-demo:contract.${id}: canonical ACTIVE_CONTRACTS provenance drifted.`);
    if (manifest.copy.en[entry.copy.descriptionId] !== description || !spanish.copy[entry.copy.descriptionId]?.trim()) fail(`steam-demo:contract.${id}: describeObjective copy or Spanish translation drifted.`);
    if (id === 'full-loadout' && manifest.copy.en[entry.copy.nameId] !== 'Level Milestone') fail('steam-demo:contract.full-loadout: canonical Level Milestone name drifted.');
    if (JSON.stringify(assertFact(entry, 'objective', { file: 'src/contracts.ts', symbol: `ACTIVE_CONTRACTS.${id}.objective` }).value) !== JSON.stringify(objective)) fail(`steam-demo:contract.${id}: objective drifted.`);
    if (JSON.stringify(assertFact(entry, 'reward', { file: 'src/contracts.ts', symbol: `ACTIVE_CONTRACTS.${id}.reward` }).value) !== JSON.stringify(reward)) fail(`steam-demo:contract.${id}: reward or socket index drifted.`);
  }
}

function validateDemoScrapyard(manifest, inventory) {
  if (manifest.variant !== 'steam-demo') return;
  const entry = manifest.entries.find((candidate) => candidate.id === 'map.scrapyard');
  const expectedFacts = {
    arenaHalfSize: [90, 'src/config.ts', 'ARENA_HALF_SIZE'], arenaWallInset: [1, 'src/config.ts', 'ARENA_WALL_INSET'], playHalfSize: [89, 'src/config.ts', 'PLAY_HALF_SIZE'],
    arenaWallModelKey: ['arena-wall-scrapyard', 'src/models/registry.ts', 'VOXEL_MODELS.arena-wall-scrapyard'], skyEnabled: [true, 'src/config.ts', 'VISUAL.sky.enabled'],
    skyTopColor: [0x080a0f, 'src/config.ts', 'VISUAL.sky.topColor'], skyHorizonColor: [0x24384a, 'src/config.ts', 'VISUAL.sky.horizonColor'],
    arenaWallFadeOpacity: [0.32, 'src/config.ts', 'VISUAL.arenaWallFade.opacity'], arenaWallFadeStartInside: [7, 'src/config.ts', 'VISUAL.arenaWallFade.startInside'], arenaWallFadeFullOutside: [3, 'src/config.ts', 'VISUAL.arenaWallFade.fullOutside'],
  };
  for (const [key, [value, file, symbol]] of Object.entries(expectedFacts)) if (assertFact(entry, key, { file, symbol }).value !== value) fail(`steam-demo:map.scrapyard:${key}: canonical runtime map fact drifted.`);
  const expectedRefs = ['assets/steam-demo/assets/2d/ground-factory-floor.png', 'assets/steam-demo/assets/2d/prop-arena-wall-front-v1.png'];
  if (entry.visual?.assetRefs?.join('|') !== expectedRefs.join('|')) fail('steam-demo:map.scrapyard: ground and arena wall assets must remain in canonical order.');
  const wall = inventory.get(expectedRefs[1]);
  if (!wall || wall.sourceOrigin !== `git:${manifest.sourceRef}:public/assets/2d/prop-arena-wall-front-v1.png` || wall.sha256 !== 'd6a25f2f254e9a06bb7e4d539b2dd1c02bc1294e8373766dbcaf1c186a60ac21') fail('steam-demo:map.scrapyard: arena wall must come from the immutable target with its exact hash.');
}

function validateVariant(variant) {
  const manifest = readJson(join(root, 'public', 'content', `${variant}.json`));
  const spanish = readJson(join(root, 'public', 'content', `${variant}.es.json`));
  for (const [copyId, value] of Object.entries(spanish.copy ?? {})) {
    if (typeof value !== 'string' || value.includes('?')) fail(`${variant}:${copyId}: Spanish copy contains a literal '?' corruption marker; write valid Unicode accents instead.`);
  }
  if (manifest.schemaVersion !== 1 || manifest.variant !== variant
    || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.gameVersion)
    || manifest.gameVersionSource?.file !== 'package.json' || manifest.gameVersionSource?.symbol !== 'version'
    || !/^git:[0-9a-f]{40}$/.test(manifest.sourceBuildVersion)) {
    fail(`${variant}: invalid manifest identity, canonical game version, or exact source build.`);
  }
  const expectedIdentity = variant === 'full-game'
    ? { sourceRef: '39b36ddcd61b5252b1c9dff1ba7880edcedb48c9', gameVersion: '0.25.0' }
    : { sourceRef: '640790ea83e4c290ba4da1fb754074b672806be6', gameVersion: '0.13.41-demo' };
  if (manifest.sourceRef !== expectedIdentity.sourceRef || manifest.sourceBuildVersion !== `git:${expectedIdentity.sourceRef}` || manifest.gameVersion !== expectedIdentity.gameVersion) {
    fail(`${variant}: snapshot identity must match its audited immutable game ref and version.`);
  }
  if (variant === 'full-game') {
    const serialized = JSON.stringify(manifest);
    if (/(?:arc[- ]courier|forge[- ]dart)/i.test(serialized)) fail(`${variant}: preproduction-only enemy content reached the public manifest.`);
    if (/enemyVisualVariants/.test(serialized)) fail(`${variant}: nested enemy visual variants reached the public manifest.`);
    const enemyIds = manifest.entries.filter((entry) => entry.category === 'enemies').map((entry) => entry.id);
    const expectedEnemyIds = ['enemy.voltling', 'enemy.drone', 'enemy.roller', 'enemy.sparkrunner', 'enemy.gunner', 'enemy.rustbrute', 'enemy.furnace-mite', 'enemy.axle-runner', 'enemy.slagcaster'];
    if (enemyIds.join('|') !== expectedEnemyIds.join('|')) fail(`${variant}: publish the nine audited independent enemy identities in canonical unlock/map-slot order.`);
  }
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
    const declaredLegacyOrigin = `game-worktree:public/${asset.sourceRef}`;
    if (asset.sourceOrigin !== immutableOrigin && asset.sourceOrigin !== declaredLegacyOrigin) {
      fail(`${variant}: asset source origin is not the selected immutable ref or its exact ref-declared legacy path: ${asset.outputRef}.`);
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
    if (variant === 'full-game' && entry.id === 'map.megafactory') {
      const expectedRef = 'assets/full-game/assets/2d/ground-megafactory-floor-v14.png';
      if (entry.visual?.treatment !== 'approved-asset' || refs.length !== 1 || refs[0] !== expectedRef) {
        fail(`${variant}:${entry.id}: Swarm Foundry must use the canonical MEGAFACTORY_MAP.aiTextureUrl asset.`);
      }
    }
    for (const ref of refs) {
      const asset = inventory.get(ref);
      if (!ref.startsWith(`assets/${variant}/`) || !asset) fail(`${variant}:${entry.id}: asset is absent, untracked, or crosses a variant boundary: ${ref}.`);
      if (!asset.usedBy.includes(entry.id)) fail(`${variant}:${entry.id}: inventory does not declare this entry as an approved asset user: ${ref}.`);
      validateAssetSource(variant, entry, asset);
    }
    validateCharacterFacts(entry, manifest, spanish, inventory);
    validateEnemyVisualVariants(variant, entry, manifest, inventory);
    validateFullGameEnemySnapshot(variant, entry, manifest, spanish, inventory);
    validateCombatFacts(entry);
    validateCoreEntry(variant, entry, manifest, spanish);
  }
  for (const asset of inventory.values()) {
    for (const entryId of asset.usedBy) {
      const entry = (manifest.entries ?? []).find((candidate) => candidate.id === entryId);
      if (!entry || !entryAssetRefs(entry).includes(asset.outputRef)) {
        fail(`${variant}: asset inventory usage is not reflected by a same-variant entry: ${asset.outputRef} -> ${entryId}.`);
      }
    }
  }
  validateDemoContracts(manifest, spanish);
  validateDemoScrapyard(manifest, inventory);
  for (const category of categories) if (!seenCategories.has(category)) fail(`${variant}: no active ${category} entries were projected.`);
  const actualCoreIds = (manifest.entries ?? []).filter((entry) => entry.category === 'cores').map((entry) => entry.id.replace(/^core\./, '')).sort();
  if (actualCoreIds.length !== 20 || actualCoreIds.join('|') !== [...coreIds].sort().join('|')) {
    fail(`${variant}: active Core set must be exactly the 20 ids in PROFILE.unlockedCores ∪ CORE_QUEUE.`);
  }
  const actualCharacterIds = (manifest.entries ?? []).filter((entry) => entry.category === 'characters').map((entry) => entry.id.replace(/^character\./, ''));
  if (actualCharacterIds.join('|') !== 'field-engineer') fail(`${variant}: active Character set must be exactly field-engineer.`);
  return manifest;
}

try {
  const manifests = variants.map(validateVariant);
  if (manifests[0].sourceBuildVersion === manifests[1].sourceBuildVersion) fail('Variant source build versions must remain independent.');
  if (manifests[0].gameVersion === manifests[1].gameVersion) fail('Variant game versions must remain independently source-projected.');
  console.log(`Validated ${manifests.map((manifest) => `${manifest.variant} (${manifest.entries.length} entries)`).join(' and ')}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
