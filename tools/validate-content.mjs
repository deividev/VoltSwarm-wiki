import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { inflateSync } from 'node:zlib';
import sharp from 'sharp';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const factLocalization = JSON.parse(readFileSync(join(root, 'content', 'ui-fact-localization.json'), 'utf8'));
const canonicalNumericFormats = JSON.parse(readFileSync(join(root, 'content', 'numeric-format-contract.json'), 'utf8'));
const variants = ['steam-demo', 'full-game'];
const categories = new Set(['weapons', 'cores', 'mods', 'characters', 'enemies', 'bosses', 'maps', 'contracts', 'achievements']);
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

function numericFormatIssues(numericKeys, numericFormats) {
  const issues = [];
  const formats = numericFormats && typeof numericFormats === 'object' && !Array.isArray(numericFormats) ? numericFormats : {};
  const expected = [...numericKeys].sort();
  const declared = Object.keys(formats).sort();
  for (const key of expected) if (!formats[key]) issues.push(`Missing numeric display semantics for fact key '${key}'.`);
  for (const key of declared) if (!numericKeys.has(key)) issues.push(`Numeric display semantics declare a non-emitted fact key '${key}'.`);
  for (const key of declared) {
    const format = formats[key];
    if (!format || typeof format !== 'object' || Array.isArray(format)) { issues.push(`Invalid numeric display descriptor for '${key}'.`); continue; }
    if (!['number', 'unit', 'percent', 'multiplier', 'color'].includes(format.style)) issues.push(`Unsupported numeric display style for '${key}'.`);
    if (format.signDisplay !== undefined && !['auto', 'always'].includes(format.signDisplay)) issues.push(`Invalid numeric sign display for '${key}'.`);
    if (format.scale !== undefined && (!Number.isFinite(format.scale) || format.scale <= 0)) issues.push(`Invalid numeric scale for '${key}'.`);
    if (format.style === 'percent' && format.scale !== 100) issues.push(`Percentage fact '${key}' must explicitly scale its fractional source value by 100.`);
    if (format.style === 'unit' && !['en', 'es'].every((locale) => format.unit?.[locale]?.trim())) issues.push(`Unit fact '${key}' requires explicit English and Spanish units.`);
    if (format.suffix !== undefined && !['en', 'es'].every((locale) => format.suffix?.[locale]?.trim())) issues.push(`Suffixed fact '${key}' requires explicit English and Spanish suffixes.`);
  }
  return issues;
}

function assertCanonicalNumericFormats(numericFormats) {
  const expectedKeys = Object.keys(canonicalNumericFormats).sort();
  const actualKeys = Object.keys(numericFormats ?? {}).sort();
  if (expectedKeys.length !== 90) fail(`Canonical numeric semantic contract must inventory exactly 90 keys; received ${expectedKeys.length}.`);
  if (JSON.stringify(actualKeys) !== JSON.stringify(expectedKeys)) fail('Numeric semantic contract key inventory drifted by addition or removal.');
  for (const key of expectedKeys) {
    if (JSON.stringify(numericFormats[key]) !== JSON.stringify(canonicalNumericFormats[key])) {
      fail(`Numeric display semantics drifted from the explicit canonical contract for '${key}'.`);
    }
  }
}

function assertPublicFactValue(value, path) {
  if (value === null) fail(`${path}: unexpected null public fact value; possible non-finite JSON coercion.`);
  if (typeof value === 'number' && !Number.isFinite(value)) fail(`${path}: non-finite public fact number is forbidden.`);
  if (Array.isArray(value)) return value.forEach((nested, index) => assertPublicFactValue(nested, `${path}[${index}]`));
  if (value && typeof value === 'object') for (const [key, nested] of Object.entries(value)) assertPublicFactValue(nested, `${path}.${key}`);
}

function formatNumericExample(key, value, locale, numericFormats) {
  const format = numericFormats[key];
  if (!format) throw new Error(`Missing numeric display semantics for fact key '${key}'.`);
  const number = new Intl.NumberFormat(locale === 'es' ? 'es-ES' : 'en-US', {
    maximumFractionDigits: 3,
    signDisplay: format.signDisplay ?? 'auto',
  }).format(value * (format.scale ?? 1));
  if (format.style === 'number') return number;
  if (format.style === 'multiplier') return `×${number}`;
  if (format.style === 'unit') return `${number} ${format.unit[locale]}`;
  if (format.style === 'percent') return `${number}%${format.suffix?.[locale] ? ` ${format.suffix[locale]}` : ''}`;
  if (format.style === 'color') return `#${value.toString(16).padStart(6, '0')}`;
  throw new Error(`Unsupported numeric display style for fact key '${key}'.`);
}

function validateDisplayedFactLocalization(manifests) {
  const hidden = new Set(factLocalization.hiddenFactKeys ?? []);
  if (hidden.size !== 2 || !hidden.has('visualReferences') || !hidden.has('iconStates')) {
    fail('Public-fact hiding must remain limited to internal visualReferences and iconStates metadata.');
  }
  const keys = new Set();
  const numericKeys = new Set();
  const values = new Set();
  const units = new Set();
  const visit = (value, key) => {
    if (typeof value === 'number') { numericKeys.add(key); return; }
    if (Array.isArray(value)) return value.forEach((nested) => visit(nested, key));
    if (value && typeof value === 'object') {
      if (typeof value.copyId === 'string') return;
      for (const [key, nested] of Object.entries(value)) {
        keys.add(key);
        visit(nested, key);
      }
    } else if (typeof value === 'string' && !/^#[0-9a-f]{6}$/i.test(value)) values.add(value);
  };
  for (const manifest of manifests) for (const entry of manifest.entries ?? []) {
    for (const fact of entry.facts ?? []) {
      if (hidden.has(fact.key)) continue;
      keys.add(fact.key);
      visit(fact.value, fact.key);
    }
    for (const row of entry.character?.stats ?? []) if (row.display?.unit) units.add(row.display.unit);
  }
  for (const locale of ['en', 'es']) {
    for (const key of keys) if (!factLocalization.labels?.[locale]?.[key]?.trim()) fail(`Missing explicit ${locale} display label for fact key '${key}'.`);
    for (const value of values) if (!factLocalization.values?.[locale]?.[value]?.trim()) fail(`Missing explicit ${locale} localization for displayed fact token '${value}'.`);
    for (const unit of units) if (!factLocalization.units?.[locale]?.[unit]?.trim()) fail(`Missing explicit ${locale} localization for Character stat unit '${unit}'.`);
  }
  const issues = numericFormatIssues(numericKeys, factLocalization.numericFormats);
  if (issues.length) fail(issues.join('\n'));
  assertCanonicalNumericFormats(factLocalization.numericFormats);
  const examples = [
    ['cooldownS', 3.5, 'en', '3.5 s'], ['cooldownS', 3.5, 'es', '3,5 s'],
    ['damagePctPerLevel', 0.1, 'en', '+10%'], ['damagePctPerLevel', 0.1, 'es', '+10%'],
    ['executeThreshold', 0.15, 'en', '15%'], ['contactDamageMult', 1.5, 'en', '×1.5'],
  ];
  for (const [key, value, locale, expected] of examples) {
    const actual = formatNumericExample(key, value, locale, factLocalization.numericFormats);
    if (actual !== expected) fail(`Numeric display example drifted for ${locale}:${key}; expected '${expected}', received '${actual}'.`);
  }
  const missingCooldown = structuredClone(factLocalization.numericFormats);
  delete missingCooldown.cooldownS;
  if (!numericFormatIssues(numericKeys, missingCooldown).includes("Missing numeric display semantics for fact key 'cooldownS'.")) {
    fail('Numeric display validation no longer fails closed when an emitted numeric fact lacks metadata.');
  }
  console.log(`Validated explicit numeric display semantics for ${numericKeys.size} emitted fact keys: ${[...numericKeys].sort().join(', ')}.`);
}

function rgbaPngAlphaBounds(file) {
  const png = readFileSync(file);
  if (!png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) fail(`Invalid PNG signature: ${file}.`);
  let offset = 8;
  let width;
  let height;
  const idat = [];
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString('ascii', offset + 4, offset + 8);
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) fail(`Rack Hauler framing guard requires non-interlaced 8-bit RGBA PNG: ${file}.`);
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    offset += length + 12;
  }
  if (!width || !height || idat.length === 0) fail(`Incomplete PNG framing metadata: ${file}.`);
  const packed = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const rows = Buffer.alloc(stride * height);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  let sourceOffset = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = packed[sourceOffset++];
    for (let x = 0; x < stride; x += 1) {
      const raw = packed[sourceOffset++];
      const left = x >= 4 ? rows[y * stride + x - 4] : 0;
      const up = y > 0 ? rows[(y - 1) * stride + x] : 0;
      const upperLeft = y > 0 && x >= 4 ? rows[(y - 1) * stride + x - 4] : 0;
      const predictor = filter === 0 ? 0 : filter === 1 ? left : filter === 2 ? up : filter === 3 ? Math.floor((left + up) / 2) : filter === 4 ? paeth(left, up, upperLeft) : NaN;
      if (!Number.isFinite(predictor)) fail(`Unsupported PNG filter ${filter}: ${file}.`);
      rows[y * stride + x] = (raw + predictor) & 255;
    }
  }
  let minX = width; let minY = height; let maxX = -1; let maxY = -1;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    if (rows[y * stride + x * 4 + 3] === 0) continue;
    minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  return { width, height, margins: [minX, minY, width - maxX - 1, height - maxY - 1] };
}

function readJson(file) {
  if (!existsSync(file)) fail(`Missing generated public snapshot: ${file}. Run npm run sync; do not create a hand-authored substitute.`);
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`Invalid JSON at ${file}: ${error.message}`);
  }
}

function committedLegacyAsset(variant, asset) {
  let manifest;
  try {
    manifest = JSON.parse(execFileSync('git', ['-C', root, 'show', `HEAD:public/content/${variant}.json`], { encoding: 'utf8' }));
  } catch (error) {
    fail(`${variant}: committed Wiki HEAD manifest is required to verify legacy provenance: ${error.message}`);
  }
  const previous = manifest.assetInventory?.find((item) => item.outputRef === asset.outputRef && item.sourceRef === asset.sourceRef);
  if (!previous || previous.sourceOrigin !== asset.sourceOrigin || previous.sha256 !== asset.sha256) {
    fail(`${variant}: legacy asset is not declared with the exact origin and hash in committed Wiki HEAD: ${asset.outputRef}.`);
  }
  let bytes;
  try {
    bytes = execFileSync('git', ['-C', root, 'show', `HEAD:public/${asset.outputRef}`], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
  } catch (error) {
    fail(`${variant}: committed Wiki HEAD lacks legacy asset bytes for ${asset.outputRef}: ${error.message}`);
  }
  if (createHash('sha256').update(bytes).digest('hex') !== asset.sha256) fail(`${variant}: committed legacy asset hash is inconsistent: ${asset.outputRef}.`);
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

function normalizeNumberToken(token) {
  const normalizedSign = token.replaceAll('−', '-');
  const sign = normalizedSign.startsWith('+') ? '+' : normalizedSign.startsWith('-') ? '-' : '';
  const unsigned = sign ? normalizedSign.slice(1) : normalizedSign;
  const separators = [...unsigned.matchAll(/[.,]/g)].map((match) => match.index);
  let canonical = unsigned;
  if (separators.length > 0) {
    const groups = unsigned.split(/[.,]/);
    const thousandsOnly = groups[0] !== '0' && groups.slice(1).every((group) => group.length === 3);
    canonical = thousandsOnly
      ? groups.join('')
      : `${groups.slice(0, -1).join('')}.${groups.at(-1)}`;
  }
  const numeric = Number(canonical);
  return `${sign}${Number.isFinite(numeric) ? String(numeric) : canonical}`;
}

function numericTokens(value) {
  const normalized = value.normalize('NFKC').replaceAll('−', '-');
  const pattern = /[+\-]?\d+(?:[.,]\d+)*/g;
  return [...normalized.matchAll(pattern)].map((match) => {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const before = normalized.slice(Math.max(0, start - 18), start).toLocaleLowerCase('es');
    const after = normalized.slice(end, Math.min(normalized.length, end + 18)).toLocaleLowerCase('es');
    const unit = /^\s*%/.test(after) ? 'percent'
      : /^\s*(?:[-‑]\s*)?(?:seconds?|segundos?|s)\b/i.test(after) ? 'seconds'
        : /^\s*(?:[-‑]\s*)?(?:minutes?|minutos?|min)\b/i.test(after) ? 'minutes'
          : /^\s*(?:(?:max(?:imum)?\s+)?hp|pv\b)/i.test(after) || /(?:\bhp\s*(?:per|por|\/)?\s*)$/i.test(before) ? 'hp'
            : /(?:\b(?:level|nivel)\s*)$/i.test(before) ? 'level'
              : /(?:\bx\s*)$/i.test(before) || /^\s*x\b/i.test(after) ? 'multiplier'
                : 'count';
    return `${normalizeNumberToken(match[0])}|${unit}`;
  });
}

function assertNumericTokenContract() {
  const equal = (left, right) => JSON.stringify(numericTokens(left)) === JSON.stringify(numericTokens(right));
  for (const [english, spanish] of [
    ['Deal 50,000 damage.', 'Inflige 50.000 de daño.'],
    ['Gain +1 projectile.', 'Obtén +1 proyectil.'],
    ['Restore 1.5 HP every 10 seconds.', 'Restaura 1,5 HP cada 10 segundos.'],
    ['Gain +10%.', 'Obtén +10%.'],
    ['Lose -1 HP.', 'Pierde −1 HP.'],
  ]) if (!equal(english, spanish)) fail(`Numeric-token validator rejected an equivalent localization: ${english} / ${spanish}`);
  for (const [left, right] of [
    ['Gain +1 projectile.', 'Obtén -1 proyectil.'],
    ['Gain +1 projectile.', 'Obtén −1 proyectil.'],
    ['Gain +10%.', 'Obtén +10.'],
    ['Wait 10 seconds.', 'Espera 10 minutos.'],
    ['Deal 50,000 damage.', 'Inflige 5.000 de daño.'],
  ]) if (equal(left, right)) fail(`Numeric-token validator accepted semantic drift: ${left} / ${right}`);
  if (numericTokens('+8% Area')[0] !== expectedMagnitudeToken('area', 0.08)) {
    fail('Numeric-token validator rejected signed percentage display +8% for canonical magnitude 0.08.');
  }
}

assertNumericTokenContract();

function validateSpanishCanonicalEntities(variant, spanish) {
  const exactNames = {
    'characters.character.field-engineer.name': 'Ingeniero de campo',
    'bosses.boss.crusher-king.name': 'Rey Aplastador',
    ...(variant === 'full-game' ? {
      'characters.character.rack-hauler.name': 'Rack Hauler',
      'bosses.boss.hazard-marshal.name': 'Mariscal de riesgos',
    } : {}),
  };
  for (const [copyId, expected] of Object.entries(exactNames)) {
    if (spanish.copy?.[copyId] !== expected) fail(`${variant}:${copyId}: canonical Spanish entity name drifted from '${expected}'.`);
  }
  const canonicalMentions = [
    [/Rey (?:Aplastador|Triturador)/giu, 'Rey Aplastador'],
    [/Mariscal de riesgos/giu, 'Mariscal de riesgos'],
    [/Ingeniero de campo/giu, 'Ingeniero de campo'],
    [/(?:Rack Hauler|Portabastidores)/giu, 'Rack Hauler'],
  ];
  for (const [copyId, value] of Object.entries(spanish.copy ?? {})) {
    if (typeof value !== 'string') continue;
    for (const [pattern, canonical] of canonicalMentions) {
      for (const match of value.matchAll(pattern)) if (match[0] !== canonical) {
        fail(`${variant}:${copyId}: cross-category Spanish entity name '${match[0]}' drifted from '${canonical}'.`);
      }
    }
    if (/\b(?:1500|5000|12000|1,500|5,000|12,000)\b/u.test(value)) {
      fail(`${variant}:${copyId}: Spanish thousands must use locale grouping (1.500, 5.000, 12.000).`);
    }
  }
  if (variant === 'full-game') {
    if (spanish.copy?.['contracts.contract.two-of-a-kind.name'] !== 'Dos iguales'
      || spanish.copy?.['characters.character.overclocker.availability'] !== 'Se desbloquea al completar el contrato Dos iguales.') {
      fail("full-game: Overclocker unlock and Contract title must use the canonical Spanish name 'Dos iguales'.");
    }
  }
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

function hasExactSources(value, expected) {
  return Array.isArray(value)
    && value.length === expected.length
    && value.every((source, index) => source?.file === expected[index].file && source?.symbol === expected[index].symbol);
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
    return `+${Math.round(magnitude * 100)}|percent`;
  }
  if (coreId === 'cursed') return `+${Math.round(magnitude * 100)}|percent`;
  if (coreId === 'lifesteal') return `+${magnitude}|percent`;
  if (coreId === 'max-hp') return `+${magnitude}|hp`;
  return `+${magnitude}|count`;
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
      if (tier.available && numericTokens(english)[0] !== '+1|count') fail(`${variant}:${entry.id}:${tier.tier}: Ammo Feeder display must show +1 projectile.`);
      if (!tier.available && numericTokens(english).length !== 0) fail(`${variant}:${entry.id}:${tier.tier}: unavailable Ammo Feeder tiers must not display a usable magnitude.`);
      return;
    }
    if (coreId === 'regen') {
      const tickSeconds = 10;
      const expected = [`+${tier.magnitude}|hp`, `${tickSeconds}|seconds`, `+${(tier.magnitude * 60) / tickSeconds}|hp`];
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
      if (tokens[1] !== `+${Math.round(tier.magnitude * 1.6 * 100)}|percent`) {
        fail(`${variant}:${entry.id}:${tier.tier}: Cursed XP gain must be exactly 1.6 times its difficulty magnitude.`);
      }
    }
  });
  if (variant === 'steam-demo' && coreId === 'regen') {
    const expected = [2 / 6, 4 / 6, 6 / 6, 8 / 6, 10 / 6];
    if (core.tiers.some((tier, index) => tier.magnitude !== expected[index])) fail(`${variant}:${entry.id}: Regen magnitudes must remain the canonical per-tick sixths.`);
    const formula = manifest.copy.en[core.formula?.copy?.copyId] ?? '';
    if (formula !== 'A tick occurs every 10 seconds; HP/min = HP per tick × 60 ÷ 10.') fail(`${variant}:${entry.id}: Regen formula must preserve the exact 10-second tick conversion.`);
  }
  if (variant === 'steam-demo' && coreId === 'lifesteal') {
    const expected = [0.25, 0.5, 1, 1.5, 2];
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
    const portrait = source.file === 'src/characters.ts' && source.symbol === `CHARACTER_REGISTRY.${characterId}.portrait`;
    const modelReference = source.file === 'src/models/registry.ts'
      && source.symbol.startsWith(`VOXEL_MODELS.${characterId}.`);
    const approvedSupplement = characterId === 'field-engineer'
      && source.file === 'docs/PROMPTS_IMAGENES.md'
      && source.symbol === 'Refs runtime que deben viajar juntas';
    if (!portrait && !modelReference && !approvedSupplement) {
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
  } else if (entry.category === 'achievements') {
    const achievementId = `ach_${entry.id.replace(/^achievement\./, '').replaceAll('-', '_')}`;
    if (source.file !== 'src/achievements.ts'
      || ![`ACHIEVEMENT_REGISTRY.${achievementId}.iconRefs.achieved`, `ACHIEVEMENT_REGISTRY.${achievementId}.iconRefs.locked`].includes(source.symbol)
      || !asset.sourceRef.startsWith('art/concept/achievements/')) {
      fail(`${variant}:${entry.id}: achievement art must preserve exact registry state and concept-art provenance.`);
    }
  } else {
    fail(`${variant}:${entry.id}: ${entry.category} cannot publish an approved raster asset.`);
  }
}

function validateCharacterFacts(entry, manifest, spanish, inventory) {
  if (entry.category !== 'characters') return;
  const characterId = entry.id.replace(/^character\./, '');
  const expectedIds = manifest.variant === 'full-game'
    ? ['field-engineer', 'rack-hauler', 'overclocker']
    : ['field-engineer'];
  if (!expectedIds.includes(characterId)) fail(manifest.variant + ':' + entry.id + ': character is outside the exact active registry.');

  const factKeys = entry.facts.map((fact) => fact.key);
  if (factKeys.join('|') !== 'modelKey|visualReferences') fail(manifest.variant + ':' + entry.id + ': Character facts must be exactly modelKey and visualReferences.');
  if (assertFact(entry, 'modelKey', { file: 'src/characters.ts', symbol: 'CHARACTER_REGISTRY.' + characterId + '.modelKey' }).value !== characterId) {
    fail(manifest.variant + ':' + entry.id + ': registry/model identity drifted.');
  }
  const references = assertFact(entry, 'visualReferences', { file: 'src/models/registry.ts', symbol: 'VOXEL_MODELS.' + characterId }).value;
  const expectedRoles = characterId === 'field-engineer'
    ? ['front', 'side', 'back', 'technical-side']
    : ['front', 'side', 'back', 'top'];
  if (!Array.isArray(references) || references.length !== 4 || references.map((item) => item.role).join('|') !== expectedRoles.join('|')) {
    fail(manifest.variant + ':' + entry.id + ': exact ordered visual-reference roles drifted.');
  }
  if (entry.visual?.assetRefs?.length !== 4 || entry.visual?.assetRoles?.join('|') !== expectedRoles.join('|') || references.some((item) => !entry.visual.assetRefs.includes('assets/' + manifest.variant + '/' + item.asset))) {
    fail(manifest.variant + ':' + entry.id + ': visual references and gallery assets are not exactly bound.');
  }

  const detail = entry.character;
  if (!detail || detail.identity?.registryId !== characterId || detail.identity?.modelKey !== characterId
    || !hasSources(detail.identity.registrySources) || !hasSources(detail.identity.modelSources)) {
    fail(manifest.variant + ':' + entry.id + ': typed Character identity/model schema drifted.');
  }
  const unlockKind = characterId === 'field-engineer' ? 'default' : 'contract';
  if (detail.availability?.registryActive !== true || detail.availability?.unlockKind !== unlockKind
    || detail.availability?.startingProfile !== (characterId === 'field-engineer')
    || Object.prototype.hasOwnProperty.call(detail.availability, 'visual')) {
    fail(manifest.variant + ':' + entry.id + ': activity, unlock, and starting-profile semantics drifted.');
  }
  validateSourcedCopy(manifest.variant, entry, 'availability.summary', detail.availability.summary, manifest, spanish);
  for (const sources of [detail.availability.registrySources, detail.availability.unlockSources, detail.availability.profileSources]) {
    if (!hasSources(sources)) fail(manifest.variant + ':' + entry.id + ': availability provenance is incomplete.');
  }

  const rowIds = ['physical-max-hp','damage','attack-speed','crit-chance','crit-damage','move-speed','attack-range','pickup-range','projectile-count','projectile-speed','area','armor','regen','luck','cursed-difficulty','xp-gain','evasion','thorns','lifesteal','duration','physical-move-speed'];
  if (!Array.isArray(detail.stats) || detail.stats.map((row) => row.id).join('|') !== rowIds.join('|')) {
    fail(manifest.variant + ':' + entry.id + ': complete Character stat schema/order drifted.');
  }
  for (const row of detail.stats) {
    if (!Number.isFinite(row.value) || !Number.isFinite(row.baseline) || !Number.isFinite(row.delta)
      || Math.abs(row.delta - (row.value - row.baseline)) > 1e-12
      || !isCopyValue(row.label) || !row.display?.kind || !hasSources(row.valueSources) || !hasSources(row.baselineSources)
      || !row.visual?.assetRef || !inventory.get(row.visual.assetRef)?.usedBy.includes(entry.id)) {
      fail(manifest.variant + ':' + entry.id + ':' + row.id + ': stat value, semantics, provenance, or visual binding drifted.');
    }
    if (row.id === 'regen' && row.display.unit !== 'HP / 10 s tick') fail(manifest.variant + ':' + entry.id + ': regeneration tick must be exactly 10 seconds.');
    if (row.meaning) validateSourcedCopy(manifest.variant, entry, 'stats.' + row.id + '.meaning', row.meaning, manifest, spanish);
    if (row.formula) validateSourcedCopy(manifest.variant, entry, 'stats.' + row.id + '.formula', row.formula, manifest, spanish);
  }

  const signature = detail.signature;
  const signatureKeys = Object.keys(signature ?? {}).sort();
  const expectedSignatureKeys = ['badge','badgeSources','description','name','nameSources','sources','visual'].sort();
  if (signatureKeys.join('|') !== expectedSignatureKeys.join('|')
    || !isCopyValue(signature.name) || !isCopyValue(signature.badge)
    || !hasSources(signature.nameSources) || !hasSources(signature.badgeSources) || !hasSources(signature.sources)) {
    fail(manifest.variant + ':' + entry.id + ': signature must expose only exact source-backed name, badge, description, sources, and visual.');
  }
  validateSourcedCopy(manifest.variant, entry, 'signature.description', signature.description, manifest, spanish);
  if (signature.description.sources.length !== 1
    || signature.description.sources[0].file !== 'src/characters.ts'
    || signature.description.sources[0].symbol !== 'CHARACTER_REGISTRY.' + characterId + '.signature.description') {
    fail(manifest.variant + ':' + entry.id + ': signature description provenance drifted.');
  }
  for (const forbidden of ['trigger','effect','conditions','formula','edgeNotes','repairFraction','timing','cap','rounding']) {
    if (Object.prototype.hasOwnProperty.call(signature, forbidden)) fail(manifest.variant + ':' + entry.id + ': invented signature field is forbidden: ' + forbidden + '.');
  }
  for (const field of ['visual']) {
    const visual = signature[field];
    if (!visual?.assetRef || visual.relationship !== 'signature' || !inventory.get(visual.assetRef)?.usedBy.includes(entry.id)) {
      fail(manifest.variant + ':' + entry.id + ': signature visual binding drifted.');
    }
  }
  const expectedSignatureVisualSource = manifest.variant === 'steam-demo'
    ? { file: 'src/hud.ts', symbol: 'renderCharacterRoster.signature.rigTileHtml.src' }
    : { file: 'src/characters.ts', symbol: 'CHARACTER_REGISTRY.' + characterId + '.signature.icon' };
  if (signature.visual.source?.file !== expectedSignatureVisualSource.file
    || signature.visual.source?.symbol !== expectedSignatureVisualSource.symbol) {
    fail(manifest.variant + ':' + entry.id + ': signature visual must cite the exact declaration that supplied its icon.');
  }

  validateSourcedCopy(manifest.variant, entry, 'tradeoff', detail.tradeoff, manifest, spanish);
  if (!detail.tradeoff.visual?.assetRef || detail.tradeoff.visual.relationship !== 'tradeoff'
    || !inventory.get(detail.tradeoff.visual.assetRef)?.usedBy.includes(entry.id)) {
    fail(manifest.variant + ':' + entry.id + ': tradeoff visual binding drifted.');
  }
  const expectedTradeoffVisualSource = manifest.variant === 'steam-demo'
    ? { file: 'src/hud.ts', symbol: 'renderCharacterRoster.tradeoff.rigTileHtml.src' }
    : { file: 'src/characters.ts', symbol: 'CHARACTER_REGISTRY.' + characterId + '.tradeoffIcon' };
  if (detail.tradeoff.visual.source?.file !== expectedTradeoffVisualSource.file
    || detail.tradeoff.visual.source?.symbol !== expectedTradeoffVisualSource.symbol) {
    fail(manifest.variant + ':' + entry.id + ': tradeoff visual must cite the exact declaration that supplied its icon.');
  }
  const recommended = { 'field-engineer': 'bolt', 'rack-hauler': 'blades', overclocker: 'pulse' }[characterId];
  const recommendation = detail.recommendation;
  const recommendationSources = [
    { file: 'src/config.ts', symbol: 'WEAPON_INFO.' + recommended + '.title' },
    { file: 'src/characters.ts', symbol: 'CHARACTER_REGISTRY.' + characterId + '.recommendedWeapon' },
    { file: 'src/characters.ts', symbol: 'labelWeaponOptions' },
  ];
  if (recommendation?.weaponId !== recommended || recommendation.weaponName?.copyId !== 'weapons.weapon.' + recommended + '.name'
    || recommendation.labelOnly !== true || recommendation.altersDraftPool !== false
    || !hasExactSources(recommendation.sources, recommendationSources)) {
    fail(manifest.variant + ':' + entry.id + ': recommendation identity or label-only contract drifted.');
  }
  validateSourcedCopy(manifest.variant, entry, 'recommendation.guidance', recommendation.guidance, manifest, spanish);
  if (!hasExactSources(recommendation.guidance.sources, recommendationSources)) {
    fail(manifest.variant + ':' + entry.id + ': recommendation guidance must cite exactly the weapon title, registry recommendation, and labelWeaponOptions semantics.');
  }
  const recommendedWeaponNameId = 'weapons.weapon.' + recommended + '.name';
  const expectedEnglishGuidance = `${manifest.copy.en[recommendedWeaponNameId]} is source-declared guidance and does not alter the draft pool.`;
  const expectedSpanishGuidance = {
    bolt: 'El Cañón de pernos es una recomendación declarada por la fuente y no altera el conjunto de selección.',
    blades: 'Las Cuchillas orbitales son una recomendación declarada por la fuente y no alteran el conjunto de selección.',
    pulse: 'Pulso de voltaje es una recomendación declarada por la fuente y no altera el conjunto de selección.',
  }[recommended];
  if (manifest.copy.en[recommendation.guidance.copy.copyId] !== expectedEnglishGuidance
    || spanish.copy[recommendation.guidance.copy.copyId] !== expectedSpanishGuidance) {
    fail(manifest.variant + ':' + entry.id + ': localized recommendation must faithfully preserve only the source-declared, label-only claim.');
  }
  if (!recommendation.visual?.assetRef || recommendation.visual.relationship !== 'recommendedWeapon'
    || !inventory.get(recommendation.visual.assetRef)?.usedBy.includes(entry.id)) {
    fail(manifest.variant + ':' + entry.id + ': recommendation visual binding drifted.');
  }

  for (const copyId of collectCopyIds(entry)) {
    const english = manifest.copy.en[copyId];
    const translated = spanish.copy[copyId];
    if (JSON.stringify(numericTokens(english)) !== JSON.stringify(numericTokens(translated))) {
      fail(manifest.variant + ':' + entry.id + ':' + copyId + ': English/Spanish numeric semantics drifted.');
    }
  }
  if (characterId === 'field-engineer') {
    if (manifest.copy.en[signature.description.copy.copyId] !== 'Installing or upgrading a Core restores 1% of maximum HP, except Hull Plates.'
      || !manifest.copy.en[signature.badge.copyId].startsWith('1%')) {
      fail(manifest.variant + ':' + entry.id + ': Field Repair must remain 1% per applicable Core upgrade.');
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

function validateAchievement(entry, manifest, inventory) {
  if (entry.category !== 'achievements') return;
  if (manifest.variant !== 'full-game') fail(`${manifest.variant}:${entry.id}: achievements are unavailable in the Demo snapshot.`);
  const registryId = `ach_${entry.id.replace(/^achievement\./, '').replaceAll('-', '_')}`;
  if (entry.source?.file !== 'src/achievements.ts' || entry.source.symbol !== `ACHIEVEMENT_REGISTRY.${registryId}`) fail(`${entry.id}: registry identity mapping drifted.`);
  if (entry.facts.map((fact) => fact.key).join('|') !== 'steamApiName|hidden|iconStates') fail(`${entry.id}: achievement facts must be exactly steamApiName, hidden, and iconStates.`);
  const api = assertFact(entry, 'steamApiName', { file: 'src/achievements.ts', symbol: `ACHIEVEMENT_REGISTRY.${registryId}.steamApiName` });
  const hidden = assertFact(entry, 'hidden', { file: 'src/achievements.ts', symbol: `ACHIEVEMENT_REGISTRY.${registryId}.hidden` });
  const states = assertFact(entry, 'iconStates', { file: 'src/achievements.ts', symbol: `ACHIEVEMENT_REGISTRY.${registryId}.iconRefs` });
  if (api.value !== registryId.toUpperCase() || typeof hidden.value !== 'boolean'
    || !states.value || Object.keys(states.value).join('|') !== 'achieved|locked') fail(`${entry.id}: achievement API, hidden, or state schema drifted.`);
  const expectedRefs = ['achieved', 'locked'].map((state) => `assets/${manifest.variant}/${states.value[state]}`);
  if (entry.visual?.assetRefs?.join('|') !== expectedRefs.join('|')) fail(`${entry.id}: achieved/locked icon order or file mapping drifted.`);
  if (entry.visual?.assetRoles?.join('|') !== 'achieved|locked') fail(`${entry.id}: achieved/locked icon role mapping drifted.`);
  const expectedThumbnail = `assets/${manifest.variant}/thumbnails/achievements/${entry.id.replace(/^achievement\./, '')}.webp`;
  if (entry.visual?.thumbnailRef !== expectedThumbnail) fail(`${entry.id}: deterministic achieved-state thumbnail mapping drifted.`);
  for (const [index, state] of ['achieved', 'locked'].entries()) {
    const asset = inventory.get(expectedRefs[index]);
    if (!asset || asset.sourceRef !== states.value[state] || !asset.usedBy.includes(entry.id)
      || asset.source?.file !== 'src/achievements.ts'
      || asset.source.symbol !== `ACHIEVEMENT_REGISTRY.${registryId}.iconRefs.${state}`) fail(`${entry.id}: ${state} icon provenance or reverse binding drifted.`);
  }
  const thumbnail = inventory.get(expectedThumbnail);
  const expectedDerivative = { sourceOutputRef: expectedRefs[0], width: 320, height: 320, format: 'webp', quality: 82, effort: 6 };
  if (!thumbnail || thumbnail.sourceRef !== states.value.achieved || !thumbnail.usedBy.includes(entry.id)
    || thumbnail.source?.file !== 'src/achievements.ts'
    || thumbnail.source.symbol !== `ACHIEVEMENT_REGISTRY.${registryId}.iconRefs.achieved`
    || JSON.stringify(thumbnail.derivative) !== JSON.stringify(expectedDerivative)) {
    fail(`${entry.id}: thumbnail must be a deterministic 320px WebP derived from its immutable achieved-state art.`);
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
  const refs = [...(entry.visual?.assetRefs ?? []), ...(entry.visual?.thumbnailRef ? [entry.visual.thumbnailRef] : [])];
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
    if (entry.visual?.assetRoles?.join('|') !== 'front|side|back') fail(`${variant}:${entry.id}: canonical front/side/back visual roles drifted.`);
    expectedRefs.forEach((ref, index) => {
      const asset = inventory.get(ref);
      if (!asset || asset.sourceOrigin !== `git:${manifest.sourceRef}:public/${asset.sourceRef}` || asset.sha256 !== expectedViews[index][1]) fail(`${variant}:${entry.id}: canonical view lacks immutable Git provenance or exact hash: ${ref}.`);
    });
  }
  if (entry.id === 'enemy.drone') {
    const expected = ['front-v2', 'side-v2', 'back-v2'].map((view) => `assets/${variant}/assets/2d/ref-drone-${view}.png`);
    const expectedHashes = ['81085eb2b0d79ba090f18df78d20c3e53f46a3aa9ab8f71474b71f6011010402', '0d1f0e7fb77e67b13d5a953d468d297926f7acfc92f838818622fbd70b6c7ffa', '9e89b496c1bea2cd3ace9ae803aadad22fe27da117c97e8dadeb74b8d737508c'];
    if (entry.visual?.assetRefs?.join('|') !== expected.join('|')) fail(`${variant}:${entry.id}: Drone must use its exact canonical v2 front/side/back views.`);
    if (entry.visual?.assetRoles?.join('|') !== 'front|side|back') fail(`${variant}:${entry.id}: Drone visual roles must remain front/side/back.`);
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
    'enemy.slagcaster': { slot: 4, baseId: 'enemy.gunner', name: 'Slagcaster', gameplayIdentity: 'Gunner', modelKey: 'slagcaster', views: ['deployed-front-v3', 'deployed-side-v3', 'deployed-back-v3', 'closed-front-v1', 'closed-side-v1', 'closed-back-v1'], provisional: undefined },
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
    const expectedRoles = entry.id === 'enemy.slagcaster' ? ['deployed-front', 'deployed-side', 'deployed-back', 'closed-front', 'closed-side', 'closed-back'] : derived.views.map((view) => view.startsWith('front') ? 'front' : view.startsWith('side') ? 'side' : view.startsWith('back') ? 'back' : 'top');
    if (entry.visual?.assetRoles?.join('|') !== expectedRoles.join('|')) fail(`${variant}:${entry.id}: canonical gallery visual roles drifted.`);
    for (const ref of expectedRefs) {
      const asset = inventory.get(ref);
      if (!asset || asset.sourceOrigin !== `git:${manifest.sourceRef}:public/${asset.sourceRef}`) fail(`${variant}:${entry.id}: asset must come from the immutable Git snapshot: ${ref}.`);
    }
    if (entry.id === 'enemy.slagcaster') {
      const expectedBehavior = { preferredDist: 14, deployDurationS: 0.72, retractDurationS: 0.48, fullyDeployedProgress: 0.999, firstShotDelayS: 0.2, rollingRadius: 0.61 };
      for (const [key, value] of Object.entries(expectedBehavior)) {
        if (assertFact(entry, `slagcaster.${key}`, { file: 'src/config.ts', symbol: `SLAGCASTER.${key}` }).value !== value) fail(`${variant}:${entry.id}: SLAGCASTER.${key} drifted.`);
      }
      assertFact(entry, 'slagcaster.projectile', { file: 'src/config.ts', symbol: 'SLAGCASTER.projectile' });
    }
    const allowedFacts = new Set(['gameplayIdentity', 'mapName', 'modelKey', ...statKeys, ...combatKeys]);
    if (entry.id === 'enemy.slagcaster') for (const key of ['preferredDist', 'deployDurationS', 'retractDurationS', 'fullyDeployedProgress', 'firstShotDelayS', 'rollingRadius', 'projectile']) allowedFacts.add(`slagcaster.${key}`);
    if (entry.facts.some((fact) => !allowedFacts.has(fact.key)) || entry.facts.length !== allowedFacts.size) fail(`${variant}:${entry.id}: derived identity contains invented or duplicate gameplay facts.`);
  }
  const untimedBossIndexes = { 'boss.crusher-king': 6, 'boss.tesla-titan': 7, 'boss.hazard-marshal': 8 };
  const bossIndex = untimedBossIndexes[entry.id];
  if (bossIndex !== undefined) {
    const unlock = assertFact(entry, 'unlockAtS', { file: 'src/config.ts', symbol: `ENEMY_TYPES[${bossIndex}].unlockAtS` });
    if (unlock.value !== 'not-time-gated') fail(`${variant}:${entry.id}: Infinity unlockAtS must project exactly as 'not-time-gated'.`);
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
  if (entry.visual?.assetRoles?.join('|') !== 'ground-texture|arena-wall') fail('steam-demo:map.scrapyard: ground texture and arena wall require distinct canonical visual roles.');
  const wall = inventory.get(expectedRefs[1]);
  if (!wall || wall.sourceOrigin !== `git:${manifest.sourceRef}:public/assets/2d/prop-arena-wall-front-v1.png` || wall.sha256 !== 'd6a25f2f254e9a06bb7e4d539b2dd1c02bc1294e8373766dbcaf1c186a60ac21') fail('steam-demo:map.scrapyard: arena wall must come from the immutable target with its exact hash.');
}

async function validateVariant(variant) {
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
    ? { sourceRef: '604f3fc0fa0dc7ac43812a58393a29a50c8d9977', gameVersion: '0.30.17', entries: 113, assets: 147 }
    : { sourceRef: 'd55e2499d8071574629346472c02c3d7b6782566', gameVersion: '0.13.50-demo', entries: 84, assets: 74 };
  if (manifest.sourceRef !== expectedIdentity.sourceRef || manifest.sourceBuildVersion !== `git:${expectedIdentity.sourceRef}` || manifest.gameVersion !== expectedIdentity.gameVersion) {
    fail(`${variant}: snapshot identity must match its audited immutable game ref and version.`);
  }
  if (manifest.entries.length !== expectedIdentity.entries || manifest.assetInventory.length !== expectedIdentity.assets) fail(`${variant}: exact entry or asset count drifted.`);
  if (variant === 'full-game') {
    const serialized = JSON.stringify(manifest);
    if (/(?:arc[- ]courier|forge[- ]dart)/i.test(serialized)) fail(`${variant}: preproduction-only enemy content reached the public manifest.`);
    if (/enemyVisualVariants/.test(serialized)) fail(`${variant}: nested enemy visual variants reached the public manifest.`);
    const enemyIds = manifest.entries.filter((entry) => entry.category === 'enemies').map((entry) => entry.id);
    const expectedEnemyIds = ['enemy.voltling', 'enemy.drone', 'enemy.roller', 'enemy.sparkrunner', 'enemy.gunner', 'enemy.rustbrute', 'enemy.furnace-mite', 'enemy.axle-runner', 'enemy.slagcaster'];
    if (enemyIds.join('|') !== expectedEnemyIds.join('|')) fail(`${variant}: publish the nine audited independent enemy identities in canonical unlock/map-slot order.`);
    const rackHauler = manifest.entries.find((entry) => entry.id === 'character.rack-hauler');
    const rackHaulerRefs = ['front', 'side', 'back', 'top'].map((view) => `assets/full-game/assets/2d/ref-rack-hauler-${view}-v4-seafoam.png`);
    if (rackHauler?.visual?.assetRefs?.join('|') !== rackHaulerRefs.join('|')
      || /ref-rack-hauler-(?:front|side|back|top)-v3-seafoam\.png/.test(serialized)) {
      fail(`${variant}: Rack Hauler must publish only the four canonical v4 framed views in front/side/back/top order.`);
    }
    for (const ref of rackHaulerRefs) {
      const bounds = rgbaPngAlphaBounds(join(root, 'public', ref));
      if (bounds.margins.join('|') !== '24|24|24|24') fail(`${variant}: ${ref} must retain exactly 24 transparent pixels on every edge.`);
    }
  }
  if (spanish.schemaVersion !== 1 || spanish.variant !== variant || spanish.locale !== 'es') fail(`${variant}: invalid Spanish catalog identity.`);
  validateSpanishCanonicalEntities(variant, spanish);
  validateModTierData(variant, manifest);
  const seenEntries = new Set();
  const seenCopyIds = new Set();
  const seenCategories = new Set();
  const inventory = new Map();
  for (const asset of manifest.assetInventory ?? []) {
    if (!/^(?:assets\/2d\/|art\/concept\/achievements\/)/.test(asset.sourceRef ?? '') || !asset.outputRef?.startsWith(`assets/${variant}/`) || !/^[0-9a-f]{64}$/.test(asset.sha256 ?? '')) fail(`${variant}: invalid, untracked, or cross-variant asset inventory record.`);
    if (!asset.source?.file || !asset.source?.symbol || !Array.isArray(asset.usedBy) || asset.usedBy.length === 0 || new Set(asset.usedBy).size !== asset.usedBy.length) {
      fail(`${variant}: asset inventory needs explicit source provenance and non-duplicated entry usage.`);
    }
    if (inventory.has(asset.outputRef)) fail(`${variant}: duplicate generated asset inventory path ${asset.outputRef}.`);
    const immutableOrigin = `git:${manifest.sourceRef}:${asset.sourceRef.startsWith('art/') ? asset.sourceRef : `public/${asset.sourceRef}`}`;
    const declaredLegacyOrigin = `game-worktree:public/${asset.sourceRef}`;
    const derivativeSource = asset.derivative
      ? manifest.assetInventory.find((item) => item.outputRef === asset.derivative.sourceOutputRef && !item.derivative)
      : null;
    const derivativeOrigin = asset.derivative && derivativeSource
      ? `derived:sharp:${sharp.versions.sharp}:${asset.derivative.width}x${asset.derivative.height}:${derivativeSource.sourceOrigin}`
      : null;
    if (asset.sourceOrigin !== immutableOrigin && asset.sourceOrigin !== declaredLegacyOrigin && asset.sourceOrigin !== derivativeOrigin) {
      fail(`${variant}: asset source origin is not the selected immutable ref or its exact ref-declared legacy path: ${asset.outputRef}.`);
    }
    if (asset.sourceOrigin === declaredLegacyOrigin) committedLegacyAsset(variant, asset);
    inventory.set(asset.outputRef, asset);
    const file = join(root, 'public', asset.outputRef);
    if (!existsSync(file) || !statSync(file).isFile()) fail(`${variant}: copied asset missing from generated output: ${asset.outputRef}.`);
    if (createHash('sha256').update(readFileSync(file)).digest('hex') !== asset.sha256) fail(`${variant}: asset fingerprint does not match the generated snapshot: ${asset.outputRef}.`);
    if (asset.derivative) {
      const metadata = await sharp(file).metadata();
      if (metadata.format !== asset.derivative.format || metadata.width !== asset.derivative.width || metadata.height !== asset.derivative.height) {
        fail(`${variant}: generated thumbnail dimensions or format drifted: ${asset.outputRef}.`);
      }
    }
  }
  for (const entry of manifest.entries ?? []) {
    if (!entry.id || seenEntries.has(entry.id)) fail(`${variant}: duplicate or missing stable entry ID.`);
    seenEntries.add(entry.id);
    if (entry.availability !== 'active' || !categories.has(entry.category)) fail(`${variant}:${entry.id}: inactive or unsupported category reached the public snapshot.`);
    seenCategories.add(entry.category);
    if (!Array.isArray(entry.facts) || entry.facts.length === 0 || entry.facts.some((fact) => !fact.key || !fact.source?.file || !fact.source?.symbol)) fail(`${variant}:${entry.id}: every displayed fact must have source provenance.`);
    for (const fact of entry.facts) assertPublicFactValue(fact.value, `${variant}:${entry.id}:${fact.key}`);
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
      if (JSON.stringify(numericTokens(manifest.copy.en[copyId])) !== JSON.stringify(numericTokens(spanish.copy[copyId]))) {
        fail(`${variant}:${entry.id}:${copyId}: English/Spanish numeric semantics drifted.`);
      }
    }
    const refs = entry.visual?.assetRefs ?? [];
    if (entry.visual?.treatment === 'industrial-voxel-ui' && refs.length !== 0) fail(`${variant}:${entry.id}: industrial treatment cannot use visual assets.`);
    if (entry.visual?.treatment === 'approved-asset' && refs.length === 0) fail(`${variant}:${entry.id}: approved-asset treatment needs a synchronized source asset.`);
    if (refs.length > 1) {
      const allowedRoles = new Set(['portrait', 'front', 'side', 'back', 'top', 'technical-side', 'deployed-front', 'deployed-side', 'deployed-back', 'closed-front', 'closed-side', 'closed-back', 'ground-texture', 'arena-wall', 'achieved', 'locked']);
      if (!Array.isArray(entry.visual.assetRoles) || entry.visual.assetRoles.length !== refs.length || entry.visual.assetRoles.some((role) => !allowedRoles.has(role))) {
        fail(`${variant}:${entry.id}: every gallery asset requires one recognized source-backed visual role.`);
      }
    } else if (entry.visual?.assetRoles !== undefined) fail(`${variant}:${entry.id}: assetRoles are reserved for multiasset galleries.`);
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
    validateAchievement(entry, manifest, inventory);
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
  for (const category of categories) if (!(variant === 'steam-demo' && category === 'achievements') && !seenCategories.has(category)) fail(`${variant}: no active ${category} entries were projected.`);
  const actualCoreIds = (manifest.entries ?? []).filter((entry) => entry.category === 'cores').map((entry) => entry.id.replace(/^core\./, '')).sort();
  if (actualCoreIds.length !== 20 || actualCoreIds.join('|') !== [...coreIds].sort().join('|')) {
    fail(`${variant}: active Core set must be exactly the 20 ids in PROFILE.unlockedCores ∪ CORE_QUEUE.`);
  }
  const actualCharacterIds = (manifest.entries ?? []).filter((entry) => entry.category === 'characters').map((entry) => entry.id.replace(/^character\./, ''));
  const expectedCharacterIds = variant === 'full-game' ? 'field-engineer|rack-hauler|overclocker' : 'field-engineer';
  if (actualCharacterIds.join('|') !== expectedCharacterIds) fail(`${variant}: active Character registry order drifted.`);
  const expectedCategoryCounts = variant === 'full-game'
    ? { achievements: 20, bosses: 3, characters: 3, contracts: 29, cores: 20, enemies: 9, maps: 2, mods: 17, weapons: 10 }
    : { bosses: 2, characters: 1, contracts: 27, cores: 20, enemies: 6, maps: 1, mods: 17, weapons: 10, achievements: 0 };
  for (const [category, count] of Object.entries(expectedCategoryCounts)) {
    if ((manifest.entries ?? []).filter((entry) => entry.category === category).length !== count) fail(`${variant}: exact ${category} count drifted.`);
  }
  const expectedAchievementIds = ['cache-opened','field-engineer-clear','first-boss-down','first-contract','first-shift','five-mod-rig','foundry-bound','four-core-array','full-capacity','full-circuit','hazard-contained','overclocker-clear','overkill','purist','rack-hauler-clear','scrapyard-command','systems-online','untouchable','weapon-level-20','weapon-mastery'].map((id) => `achievement.${id}`);
  const achievementIds = (manifest.entries ?? []).filter((entry) => entry.category === 'achievements').map((entry) => entry.id);
  if (achievementIds.join('|') !== (variant === 'full-game' ? expectedAchievementIds.join('|') : '')) fail(`${variant}: exact achievement identities/order drifted.`);
  if (variant === 'full-game') {
    const contracts = (manifest.entries ?? []).filter((entry) => entry.category === 'contracts');
    const contractCopyIds = contracts.flatMap((entry) => [entry.copy.nameId, entry.copy.descriptionId]);
    if (contracts.length !== 29 || contractCopyIds.length !== 58 || new Set(contractCopyIds).size !== 58) {
      fail('full-game: all 29 Contracts require unique title and description copy.');
    }
    const contractText = contractCopyIds.map((copyId) => spanish.copy[copyId]).join('\n');
    if (/(?:Crusher King|Tesla Titan|Hazard Marshal|Scrapyard|Swarm Foundry)|\b(?:50|1|5|12),000\b/.test(contractText)) {
      fail('full-game: Spanish Contract copy contains an English canonical name or non-Spanish thousands punctuation.');
    }
    const exactSpanishContracts = {
      'contracts.contract.second-wind.description': 'Completa 1 partida despejando los 2 sectores actuales en orden: Mapa 1: Desguace y Mapa 2: Fundición del Enjambre; un despeje parcial o una derrota no cuentan.',
      'contracts.contract.boss-hunter.description': 'Derrota a los 2 tipos de jefe distintos, Rey Aplastador y Titán Tesla, a lo largo de tu carrera.',
      'contracts.contract.purist.description': 'Despeja los 2 sectores actuales en una sola partida —Mapa 1: Desguace y Mapa 2: Fundición del Enjambre— llevando exactamente 1 arma jugable con nivel positivo y 0 Mods permanentes instalados; los consumibles instantáneos no ocupan ranuras de Mod, y un despeje parcial o una derrota no cuentan.',
      'contracts.contract.foreman.description': 'Derrota a los 3 tipos de jefe distintos, Rey Aplastador, Titán Tesla y Mariscal de riesgos, a lo largo de tu carrera.',
      'contracts.contract.two-of-a-kind.name': 'Dos iguales',
      'contracts.contract.arsenal-1.description': 'Inflige al menos 50.000 de daño acumulado con 1 arma.',
      'contracts.contract.scrap-quota-2.description': 'Destruye 1.500 máquinas a lo largo de tu carrera.',
      'contracts.contract.scrap-quota-3.description': 'Destruye 5.000 máquinas a lo largo de tu carrera.',
      'contracts.contract.scrap-quota-4.description': 'Destruye 12.000 máquinas a lo largo de tu carrera.',
    };
    for (const [copyId, value] of Object.entries(exactSpanishContracts)) if (spanish.copy[copyId] !== value) fail(`full-game:${copyId}: reviewed neutral Spanish Contract translation drifted.`);
  }
  return manifest;
}

try {
  const manifests = await Promise.all(variants.map(validateVariant));
  validateDisplayedFactLocalization(manifests);
  if (manifests[0].sourceBuildVersion === manifests[1].sourceBuildVersion) fail('Variant source build versions must remain independent.');
  if (manifests[0].gameVersion === manifests[1].gameVersion) fail('Variant game versions must remain independently source-projected.');
  execFileSync(process.execPath, [join(root, 'tools', 'sync-content.mjs'), '--variant', 'all', '--check'], { cwd: root, stdio: 'inherit' });
  console.log(`Validated ${manifests.map((manifest) => `${manifest.variant} (${manifest.entries.length} entries)`).join(' and ')} against exact source projections.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
