import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import ts from 'typescript';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const defaultGameRepository = 'C:\\Users\\david\\Desktop\\Agent Games Web\\Megabonk_3d';
const sourceRepository = resolve(process.env.VOLTSWARM_GAME_REPO ?? defaultGameRepository);
const variants = {
  'steam-demo': { ref: 'codex/demo-map1', label: 'Steam Demo' },
  'full-game': { ref: 'codex/map-2', label: 'Full Game' },
};
const categories = new Set([
  'weapons', 'cores', 'mods', 'characters', 'enemies', 'bosses', 'maps', 'contracts',
]);

class SyncError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SyncError';
  }
}

function fail(message) {
  throw new SyncError(message);
}

function git(args, options = {}) {
  try {
    return execFileSync('git', ['-C', sourceRepository, ...args], {
      encoding: options.encoding ?? 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const details = error.stderr?.toString().trim() || error.message;
    fail(`Unable to read the read-only game source with git ${args.join(' ')}: ${details}`);
  }
}

function sourceText(ref, file) {
  return git(['show', `${ref}:${file}`]);
}

function selectedAsset(ref, sourceRelative) {
  const gitPath = `${ref}:public/${sourceRelative}`;
  try {
    const buffer = execFileSync('git', ['-C', sourceRepository, 'show', gitPath], {
      encoding: 'buffer',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return {
      buffer,
      origin: `git:${gitPath}`,
      sha256: createHash('sha256').update(buffer).digest('hex'),
    };
  } catch {
    // The actual local game asset is an allowed manual-sync source only when
    // its exact public path is declared by the selected immutable code ref.
    // It is copied, fingerprinted, and committed with the wiki snapshot; the
    // game repository itself remains untouched.
    const workingTreePath = join(sourceRepository, 'public', sourceRelative);
    try {
      const buffer = readFileSync(workingTreePath);
      return {
        buffer,
        origin: `game-worktree:public/${sourceRelative}`,
        sha256: createHash('sha256').update(buffer).digest('hex'),
      };
    } catch (error) {
      fail(`Unable to resolve selected-variant asset '${sourceRelative}' from ${gitPath} or the read-only game working tree: ${error.message}`);
    }
  }
}

function sourceBuildVersion(ref) {
  return `git:${git(['rev-parse', `${ref}^{commit}`]).trim()}`;
}

function sourcePathFromSpecifier(fromFile, specifier) {
  if (!specifier.startsWith('.')) fail(`Unsupported non-local source import '${specifier}' from ${fromFile}.`);
  const candidate = normalize(join(dirname(fromFile), specifier)).replaceAll('\\', '/');
  return candidate.endsWith('.ts') ? candidate : `${candidate}.ts`;
}

function keyText(node) {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isNumericLiteral(node)) return node.text;
  fail(`Unsupported object key in static source projection: ${node.getText()}`);
}

/**
 * Evaluates a deliberately small, pure subset of TypeScript AST.  It never
 * transpiles, imports, or executes game runtime modules; unsupported syntax is
 * a blocking sync error rather than an opportunity to guess public content.
 */
class StaticSourceProjector {
  constructor(ref) {
    this.ref = ref;
    this.modules = new Map();
  }

  module(file) {
    if (this.modules.has(file)) return this.modules.get(file);
    const source = ts.createSourceFile(file, sourceText(this.ref, file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const record = { file, source, declarations: new Map(), imports: new Map(), cache: new Map(), resolving: new Set() };
    this.modules.set(file, record);
    for (const statement of source.statements) {
      if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
        if (!statement.moduleSpecifier.text.startsWith('.')) continue;
        const bindings = statement.importClause?.namedBindings;
        if (bindings && ts.isNamedImports(bindings)) {
          for (const element of bindings.elements) {
            if (element.isTypeOnly || statement.importClause?.isTypeOnly) continue;
            record.imports.set(element.name.text, {
              file: sourcePathFromSpecifier(file, statement.moduleSpecifier.text),
              imported: element.propertyName?.text ?? element.name.text,
            });
          }
        }
      }
      if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations) {
          if (ts.isIdentifier(declaration.name)) record.declarations.set(declaration.name.text, declaration);
        }
      }
      if (ts.isFunctionDeclaration(statement) && statement.name) record.declarations.set(statement.name.text, statement);
    }
    return record;
  }

  export(file, name) {
    return this.value(this.module(file), name);
  }

  objectMember(file, objectName, memberName, fieldName) {
    const record = this.module(file);
    const declaration = record.declarations.get(objectName);
    if (!declaration || !ts.isVariableDeclaration(declaration)) {
      fail(`Unsupported or missing source record ${file}:${objectName}.`);
    }
    let objectNode = declaration.initializer;
    while (
      ts.isParenthesizedExpression(objectNode)
      || ts.isAsExpression(objectNode)
      || ts.isTypeAssertionExpression(objectNode)
      || ts.isSatisfiesExpression(objectNode)
      || ts.isNonNullExpression(objectNode)
    ) objectNode = objectNode.expression;
    if (!ts.isObjectLiteralExpression(objectNode)) {
      fail(`Unsupported static record syntax in ${file}:${objectName}.`);
    }
    const member = objectNode.properties.find((property) =>
      ts.isPropertyAssignment(property) && keyText(property.name) === memberName,
    );
    if (!member) return undefined;
    let memberNode = member.initializer;
    while (
      ts.isParenthesizedExpression(memberNode)
      || ts.isAsExpression(memberNode)
      || ts.isTypeAssertionExpression(memberNode)
      || ts.isSatisfiesExpression(memberNode)
      || ts.isNonNullExpression(memberNode)
    ) memberNode = memberNode.expression;
    if (!ts.isObjectLiteralExpression(memberNode)) {
      fail(`Unsupported configured record syntax in ${file}:${objectName}.${memberName}.`);
    }
    const field = memberNode.properties.find((property) =>
      ts.isPropertyAssignment(property) && keyText(property.name) === fieldName,
    );
    if (!field) return undefined;
    return this.expression(field.initializer, record, new Map());
  }

  value(record, name) {
    if (name === 'Infinity') return Infinity;
    if (name === 'Math') return Math;
    if (name === 'String') return String;
    if (name === 'Object') return Object;
    if (record.cache.has(name)) return record.cache.get(name);
    if (record.resolving.has(name)) fail(`Circular static projection while resolving ${record.file}:${name}.`);
    const imported = record.imports.get(name);
    if (imported) return this.export(imported.file, imported.imported);
    const declaration = record.declarations.get(name);
    if (!declaration) fail(`Unsupported or missing source symbol ${record.file}:${name}.`);
    record.resolving.add(name);
    try {
      const value = ts.isFunctionDeclaration(declaration)
        ? this.functionValue(declaration, record, new Map())
        : this.expression(declaration.initializer, record, new Map());
      record.cache.set(name, value);
      return value;
    } finally {
      record.resolving.delete(name);
    }
  }

  functionValue(node, record, locals) {
    return { __staticFunction: true, node, record, locals: new Map(locals) };
  }

  expression(node, record, locals) {
    if (!node) fail(`Missing expression in ${record.file}.`);
    while (
      ts.isParenthesizedExpression(node)
      || ts.isAsExpression(node)
      || ts.isTypeAssertionExpression(node)
      || ts.isSatisfiesExpression(node)
      || ts.isNonNullExpression(node)
    ) node = node.expression;

    if (ts.isNumericLiteral(node)) return Number(node.text.replaceAll('_', ''));
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.NullKeyword) return null;
    if (ts.isIdentifier(node)) return locals.has(node.text) ? locals.get(node.text) : this.value(record, node.text);
    if (ts.isTemplateExpression(node)) {
      let value = node.head.text;
      for (const span of node.templateSpans) value += String(this.expression(span.expression, record, locals)) + span.literal.text;
      return value;
    }
    if (ts.isArrayLiteralExpression(node)) {
      const output = [];
      for (const element of node.elements) {
        if (ts.isSpreadElement(element)) {
          const spread = this.expression(element.expression, record, locals);
          if (!spread || typeof spread[Symbol.iterator] !== 'function') fail(`Cannot spread non-iterable source value in ${record.file}.`);
          output.push(...spread);
        } else {
          output.push(this.expression(element, record, locals));
        }
      }
      return output;
    }
    if (ts.isObjectLiteralExpression(node)) {
      const output = {};
      for (const property of node.properties) {
        if (ts.isPropertyAssignment(property)) {
          const key = ts.isComputedPropertyName(property.name)
            ? String(this.expression(property.name.expression, record, locals))
            : keyText(property.name);
          output[key] = this.expression(property.initializer, record, locals);
        } else if (ts.isShorthandPropertyAssignment(property)) {
          output[property.name.text] = locals.has(property.name.text)
            ? locals.get(property.name.text)
            : this.value(record, property.name.text);
        } else if (ts.isSpreadAssignment(property)) {
          const spread = this.expression(property.expression, record, locals);
          if (!spread || typeof spread !== 'object') fail(`Cannot spread a non-object source value in ${record.file}.`);
          Object.assign(output, spread);
        } else {
          fail(`Unsupported object member in ${record.file}: ${property.getText()}`);
        }
      }
      return output;
    }
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return this.functionValue(node, record, locals);
    if (ts.isPropertyAccessExpression(node)) {
      const target = this.expression(node.expression, record, locals);
      if (target === null || target === undefined) fail(`Cannot read property ${node.name.text} while projecting ${record.file}.`);
      return target[node.name.text];
    }
    if (ts.isElementAccessExpression(node)) {
      const target = this.expression(node.expression, record, locals);
      const index = this.expression(node.argumentExpression, record, locals);
      if (target === null || target === undefined) fail(`Cannot read indexed source value '${index}' while projecting ${record.file}.`);
      return target[index];
    }
    if (ts.isPrefixUnaryExpression(node)) {
      const value = this.expression(node.operand, record, locals);
      if (node.operator === ts.SyntaxKind.ExclamationToken) return !value;
      if (node.operator === ts.SyntaxKind.MinusToken) return -value;
      if (node.operator === ts.SyntaxKind.PlusToken) return +value;
      fail(`Unsupported unary operation in ${record.file}.`);
    }
    if (ts.isConditionalExpression(node)) {
      return this.expression(node.condition, record, locals)
        ? this.expression(node.whenTrue, record, locals)
        : this.expression(node.whenFalse, record, locals);
    }
    if (ts.isBinaryExpression(node)) {
      const left = this.expression(node.left, record, locals);
      if (node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken && left !== null && left !== undefined) return left;
      const right = this.expression(node.right, record, locals);
      switch (node.operatorToken.kind) {
        case ts.SyntaxKind.PlusToken: return left + right;
        case ts.SyntaxKind.MinusToken: return left - right;
        case ts.SyntaxKind.AsteriskToken: return left * right;
        case ts.SyntaxKind.SlashToken: return left / right;
        case ts.SyntaxKind.EqualsEqualsEqualsToken: return left === right;
        case ts.SyntaxKind.ExclamationEqualsEqualsToken: return left !== right;
        case ts.SyntaxKind.LessThanToken: return left < right;
        case ts.SyntaxKind.LessThanEqualsToken: return left <= right;
        case ts.SyntaxKind.GreaterThanToken: return left > right;
        case ts.SyntaxKind.GreaterThanEqualsToken: return left >= right;
        case ts.SyntaxKind.AmpersandAmpersandToken: return left && right;
        case ts.SyntaxKind.BarBarToken: return left || right;
        case ts.SyntaxKind.QuestionQuestionToken: return right;
        default: fail(`Unsupported binary operation '${node.operatorToken.getText()}' in ${record.file}.`);
      }
    }
    if (ts.isNewExpression(node)) {
      if (ts.isIdentifier(node.expression) && node.expression.text === 'Set') {
        return new Set((node.arguments?.length ?? 0) === 0 ? [] : this.expression(node.arguments[0], record, locals));
      }
      fail(`Unsupported constructor in static projection: ${node.getText()}`);
    }
    if (ts.isCallExpression(node)) return this.call(node, record, locals);
    fail(`Unsupported static source syntax in ${record.file}: ${node.getText()}`);
  }

  call(node, record, locals) {
    const args = [...node.arguments].map((argument) => this.expression(argument, record, locals));
    if (ts.isIdentifier(node.expression)) {
      const callable = locals.has(node.expression.text) ? locals.get(node.expression.text) : this.value(record, node.expression.text);
      if (node.expression.text === 'String') return String(args[0]);
      return this.callStaticFunction(callable, args);
    }
    if (!ts.isPropertyAccessExpression(node.expression)) fail(`Unsupported call syntax in ${record.file}: ${node.getText()}`);
    const target = this.expression(node.expression.expression, record, locals);
    const method = node.expression.name.text;
    if (target === Math && ['round', 'min', 'max', 'ceil'].includes(method)) return Math[method](...args);
    if (target === Object && method === 'keys') return Object.keys(args[0]);
    if (target === Object && method === 'values') return Object.values(args[0]);
    if (target instanceof Set && method === 'has') return target.has(args[0]);
    if (Array.isArray(target) && method === 'map') return target.map((item, index) => this.callStaticFunction(args[0], [item, index, target]));
    if (Array.isArray(target) && method === 'filter') return target.filter((item, index) => this.callStaticFunction(args[0], [item, index, target]));
    if (Array.isArray(target) && method === 'includes') return target.includes(args[0]);
    if (typeof target === 'number' && method === 'toLocaleString') return target.toLocaleString(...args);
    fail(`Unsupported source method ${method} in ${record.file}.`);
  }

  callStaticFunction(fn, args) {
    if (!fn?.__staticFunction) fail('Static projector refused to call a non-source function.');
    const callLocals = new Map(fn.locals);
    fn.node.parameters.forEach((parameter, index) => {
      if (!ts.isIdentifier(parameter.name)) fail(`Unsupported non-identifier parameter in ${fn.record.file}.`);
      callLocals.set(parameter.name.text, args[index]);
    });
    const body = fn.node.body;
    if (ts.isBlock(body)) return this.block(body, fn.record, callLocals);
    return this.expression(body, fn.record, callLocals);
  }

  block(block, record, locals) {
    for (const statement of block.statements) {
      if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations) {
          if (!ts.isIdentifier(declaration.name)) fail(`Unsupported local binding in ${record.file}.`);
          locals.set(declaration.name.text, this.expression(declaration.initializer, record, locals));
        }
        continue;
      }
      if (ts.isReturnStatement(statement)) return this.expression(statement.expression, record, locals);
      if (ts.isIfStatement(statement)) {
        if (this.expression(statement.expression, record, locals)) {
          if (ts.isReturnStatement(statement.thenStatement)) return this.expression(statement.thenStatement.expression, record, locals);
          if (ts.isBlock(statement.thenStatement)) return this.block(statement.thenStatement, record, locals);
          fail(`Unsupported conditional statement in ${record.file}.`);
        }
        continue;
      }
      fail(`Unsupported function statement in ${record.file}: ${statement.getText()}`);
    }
    fail(`Static source function ended without a return in ${record.file}.`);
  }
}

function copyId(category, entryId, field) {
  return `${category}.${entryId}.${field}`;
}

function sourceRef(file, symbol) {
  return { file, symbol };
}

function fact(key, value, source) {
  return { key, value, source };
}

function makeEntry({ id, category, name, description, facts, visual, provisional = false, source }) {
  const copy = { nameId: copyId(category, id, 'name') };
  const english = { [copy.nameId]: name };
  if (description) {
    copy.descriptionId = copyId(category, id, 'description');
    english[copy.descriptionId] = description;
  }
  return {
    entry: {
      id,
      category,
      availability: 'active',
      ...(provisional ? { provisional: true } : {}),
      copy,
      visual,
      facts,
      source,
    },
    english,
  };
}

function approvedAsset(variant, sourceAsset, entryId) {
  if (typeof sourceAsset !== 'string' || !/^assets\/2d\/[A-Za-z0-9._/-]+$/.test(sourceAsset) || sourceAsset.includes('..')) {
    fail(`VARIANT=${variant} ENTRY=${entryId} ASSET=${String(sourceAsset)} ACTION=Use a selected-variant approved assets/2d reference or remove the stale canonical reference.`);
  }
  return `assets/${variant}/${sourceAsset}`;
}

function visualFor(variant, entryId, assetRefs) {
  if (assetRefs.length === 0) return { treatment: 'industrial-voxel-ui', assetRefs: [] };
  return { treatment: 'approved-asset', assetRefs: assetRefs.map((asset) => approvedAsset(variant, asset, entryId)) };
}

/**
 * Resolves core art exactly as the selected game's HUD does: the card id first
 * selects a stat key, then that stat's declared icon.  Dedicated card art is
 * an explicit fallback only when CARD_ICON_IMAGES declares the card id.  A
 * missing declaration deliberately returns null so the caller retains the
 * industrial fallback instead of substituting guessed or generic art.
 */
function resolveCoreAsset(cardId, cardStatKeys, statIconImages, cardIconImages) {
  const statKey = cardStatKeys[cardId];
  const statAsset = typeof statKey === 'string' ? statIconImages[statKey] : undefined;
  if (typeof statAsset === 'string') {
    return { asset: statAsset, source: sourceRef('src/hud.ts', `STAT_ICON_IMAGES.${statKey}`) };
  }
  const cardAsset = cardIconImages[cardId];
  if (typeof cardAsset === 'string') {
    return { asset: cardAsset, source: sourceRef('src/hud.ts', `CARD_ICON_IMAGES.${cardId}`) };
  }
  return null;
}

function explicitModelKey(enemy) {
  // Enemy/boss art has no name-based fallback. A selected ref must declare the
  // model key on this exact ENEMY_TYPES record or the wiki deliberately keeps
  // the industrial marker with no raster asset.
  return typeof enemy.modelKey === 'string' && /^[a-z0-9-]+$/.test(enemy.modelKey)
    ? enemy.modelKey
    : null;
}

function configuredModelRef(source, modelKey) {
  if (!modelKey) return null;
  const ref = source.objectMember('src/models/registry.ts', 'VOXEL_MODELS', modelKey, 'ref');
  return typeof ref === 'string' ? ref : null;
}

function importTranslations(variant, requiredCopyIds) {
  const file = join(projectRoot, 'content', 'translations', 'es', `${variant}.json`);
  if (!existsSync(file)) fail(`VARIANT=${variant} TRANSLATIONS=${file} ACTION=Create the Spanish catalog from the copy IDs printed by 'npm run sync -- --print-copy-ids'.`);
  let catalog;
  try {
    catalog = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`VARIANT=${variant} TRANSLATIONS=${file} ACTION=Repair invalid Spanish catalog JSON: ${error.message}`);
  }
  if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) fail(`VARIANT=${variant} TRANSLATIONS=${file} ACTION=Use an object keyed by stable copy ID.`);
  for (const id of requiredCopyIds) {
    if (typeof catalog[id] !== 'string' || catalog[id].trim() === '') {
      fail(`VARIANT=${variant} COPY_ID=${id} ACTION=Provide a concise, faithful Spanish translation for this active public copy item.`);
    }
  }
  return Object.fromEntries(requiredCopyIds.map((id) => [id, catalog[id]]));
}

function projectVariant(variant, includeTranslations = true) {
  const definition = variants[variant];
  if (!definition) fail(`Unknown variant '${variant}'.`);
  const source = new StaticSourceProjector(definition.ref);
  const config = 'src/config.ts';
  const weapons = source.export(config, 'WEAPONS');
  const weaponInfo = source.export(config, 'WEAPON_INFO');
  const disabledWeapons = source.export(config, 'DISABLED_WEAPONS');
  const weaponIconImages = source.export('src/hud.ts', 'WEAPON_ICON_IMAGES');
  const cardStatKeys = source.export('src/hud.ts', 'CARD_STAT_KEYS');
  const statIconImages = source.export('src/hud.ts', 'STAT_ICON_IMAGES');
  const cardIconImages = source.export('src/hud.ts', 'CARD_ICON_IMAGES');
  const cores = source.export('src/upgrades.ts', 'STAT_CARDS');
  const mods = source.export('src/mods.ts', 'MOD_REGISTRY');
  const characters = source.export('src/characters.ts', 'CHARACTER_REGISTRY');
  const enemyTypes = source.export(config, 'ENEMY_TYPES');
  const bossIndexes = new Set(source.export(config, 'BOSS_TYPE_INDEXES'));
  const player = source.export(config, 'PLAYER');
  const elites = source.export(config, 'ELITES');
  const gunner = source.export(config, 'GUNNER');
  const boss = source.export(config, 'BOSS');
  const maps = (() => {
    try {
      return source.export(config, 'MAPS');
    } catch (error) {
      if (!(error instanceof SyncError) || !error.message.includes('MAPS')) throw error;
      return [source.export('src/game.ts', 'SCRAPYARD_MAP')];
    }
  })();
  const contracts = source.export('src/contracts.ts', 'ACTIVE_CONTRACTS');
  const finalBossIndex = (() => {
    try { return source.export(config, 'FINAL_BOSS_TYPE_INDEX'); } catch { return null; }
  })();
  const finalBossProvisional = (() => {
    try { return source.export(config, 'FINAL_BOSS_PROVISIONAL'); } catch { return null; }
  })();
  const visual = source.export(config, 'VISUAL');
  const entries = [];
  const english = {};
  const assetInventory = new Map();
  const add = (item) => {
    entries.push(item.entry);
    Object.assign(english, item.english);
  };
  const registerAsset = (entryId, sourceAsset, source, relationshipSource) => {
    const outputRef = approvedAsset(variant, sourceAsset, entryId);
    const current = assetInventory.get(sourceAsset) ?? { sourceRef: sourceAsset, outputRef, usedBy: [], source };
    current.usedBy.push(entryId);
    if (relationshipSource) {
      current.usageSources ??= [];
      if (current.usageSources.some((usage) => usage.entryId === entryId)) {
        fail(`VARIANT=${variant} ENTRY=${entryId} ACTION=Declare each canonical asset relationship exactly once.`);
      }
      current.usageSources.push({ entryId, source: relationshipSource });
    }
    assetInventory.set(sourceAsset, current);
  };

  for (const [id, info] of Object.entries(weaponInfo)) {
    if (disabledWeapons.has(id)) continue;
    const tuning = weapons[id];
    if (!tuning) fail(`VARIANT=${variant} ENTRY=weapon.${id} ACTION=Restore the matching WEAPONS source projection or remove the stale active weapon info.`);
    const entryId = `weapon.${id}`;
    const icon = weaponIconImages[id];
    const assets = typeof icon === 'string' ? [icon] : [];
    for (const asset of assets) registerAsset(entryId, asset, sourceRef('src/hud.ts', `WEAPON_ICON_IMAGES.${id}`));
    add(makeEntry({
      id: entryId,
      category: 'weapons',
      name: info.title,
      description: info.description,
      facts: Object.entries(tuning).map(([key, value]) => fact(key, value, sourceRef(config, `WEAPONS.${id}.${key}`))),
      visual: visualFor(variant, entryId, assets),
      source: sourceRef(config, `WEAPON_INFO.${id}`),
    }));
  }

  for (const core of cores) {
    if (!core?.id || !core?.title || !Array.isArray(core.magnitudes)) {
      fail(`VARIANT=${variant} CATEGORY=cores ACTION=STAT_CARDS must expose id, title, and tier magnitudes for every active core.`);
    }
    const id = `core.${core.id}`;
    const resolvedVisual = resolveCoreAsset(core.id, cardStatKeys, statIconImages, cardIconImages);
    const assets = resolvedVisual ? [resolvedVisual.asset] : [];
    if (resolvedVisual) registerAsset(id, resolvedVisual.asset, resolvedVisual.source);
    add(makeEntry({
      id,
      category: 'cores',
      name: core.title,
      facts: [fact('tierMagnitudes', core.magnitudes, sourceRef('src/upgrades.ts', `STAT_CARDS.${core.id}.magnitudes`))],
      visual: visualFor(variant, id, assets),
      source: sourceRef('src/upgrades.ts', `STAT_CARDS.${core.id}`),
    }));
  }

  for (const [id, mod] of Object.entries(mods)) {
    const entryId = `mod.${id}`;
    const assets = mod.image ? [mod.image] : [];
    for (const asset of assets) registerAsset(entryId, asset, sourceRef('src/mods.ts', `MOD_REGISTRY.${id}.image`));
    add(makeEntry({
      id: entryId,
      category: 'mods',
      name: mod.label,
      description: mod.description,
      facts: [
        fact('tier', mod.tier, sourceRef('src/mods.ts', `MOD_REGISTRY.${id}.tier`)),
        fact('kind', mod.kind, sourceRef('src/mods.ts', `MOD_REGISTRY.${id}.kind`)),
      ],
      visual: visualFor(variant, entryId, assets),
      source: sourceRef('src/mods.ts', `MOD_REGISTRY.${id}`),
    }));
  }

  for (const [id, character] of Object.entries(characters)) {
    const entryId = `character.${id}`;
    const assets = character.portrait ? [character.portrait] : [];
    for (const asset of assets) registerAsset(entryId, asset, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.portrait`));
    const characterCopyFact = (field, value, source, existingCopyId) => {
      if (typeof value !== 'string' || value.trim() === '') {
        fail(`VARIANT=${variant} ENTRY=${entryId} FACT=${field} ACTION=Provide a source string before projecting bilingual character copy.`);
      }
      const valueCopyId = existingCopyId ?? copyId('characters', entryId, field);
      if (existingCopyId) {
        if (typeof english[valueCopyId] !== 'string') {
          fail(`VARIANT=${variant} COPY_ID=${valueCopyId} ACTION=Resolve the recommended weapon through the selected active weapon catalog.`);
        }
      } else {
        if (english[valueCopyId] && english[valueCopyId] !== value) {
          fail(`VARIANT=${variant} COPY_ID=${valueCopyId} ACTION=Keep one canonical English value for each public copy ID.`);
        }
        english[valueCopyId] = value;
      }
      return fact(field, { copyId: valueCopyId }, source);
    };
    const recommendedWeaponCopyId = copyId('weapons', `weapon.${character.recommendedWeapon}`, 'name');
    if (typeof english[recommendedWeaponCopyId] !== 'string') {
      fail(`VARIANT=${variant} ENTRY=${entryId} ACTION=Project the recommended weapon from the selected active weapon catalog before projecting character facts.`);
    }
    add(makeEntry({
      id: entryId,
      category: 'characters',
      name: character.name,
      description: character.shortDescription,
      facts: [
        fact('maxHp', character.maxHp, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.maxHp`)),
        fact('moveSpeed', character.moveSpeed, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.moveSpeed`)),
        fact('modelKey', character.modelKey, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.modelKey`)),
        fact('stats', character.stats, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.stats`)),
        characterCopyFact('signatureName', character.signature?.name, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.signature.name`)),
        characterCopyFact('signatureDescription', character.signature?.description, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.signature.description`)),
        characterCopyFact('signatureBadge', character.signature?.badge, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.signature.badge`)),
        characterCopyFact('tradeoff', character.tradeoff, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.tradeoff`)),
        characterCopyFact('recommendedWeapon', character.recommendedWeapon, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.recommendedWeapon`), recommendedWeaponCopyId),
        fact('unlock', character.unlock, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.unlock`)),
      ],
      visual: visualFor(variant, entryId, assets),
      source: sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}`),
    }));
  }

  enemyTypes.forEach((enemy, index) => {
    const isBoss = enemy.isBoss === true || bossIndexes.has(index) || finalBossIndex === index;
    const runtimeBoss = bossIndexes.has(index);
    const category = isBoss ? 'bosses' : 'enemies';
    const entryId = `${isBoss ? 'boss' : 'enemy'}.${String(enemy.name).toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`;
    const modelKey = explicitModelKey(enemy);
    const modelRef = configuredModelRef(source, modelKey);
    const assets = modelRef ? [modelRef] : [];
    const modelKeySource = modelKey ? sourceRef(config, `ENEMY_TYPES[${index}].modelKey`) : null;
    for (const asset of assets) registerAsset(
      entryId,
      asset,
      sourceRef('src/models/registry.ts', `VOXEL_MODELS.${modelKey}.ref`),
      modelKeySource,
    );
    const combatFacts = [
      fact(
        'rawContactDamage',
        runtimeBoss ? boss.contactDamage : player.contactDamage,
        sourceRef(config, runtimeBoss ? 'BOSS.contactDamage' : 'PLAYER.contactDamage'),
      ),
    ];
    if (!isBoss) {
      combatFacts.push(
        fact('eliteContactDamageMultiplier', elites.scaleMultiplier, sourceRef(config, 'ELITES.scaleMultiplier')),
        fact(
          'eliteRawContactDamage',
          player.contactDamage * elites.scaleMultiplier,
          sourceRef('src/game.ts', 'Game.resolvePlayerContact'),
        ),
      );
    }
    if (enemy.name === 'Gunner') {
      combatFacts.push(fact('rawProjectileDamage', gunner.projectileDamage, sourceRef(config, 'GUNNER.projectileDamage')));
    }
    if (enemy.name === 'Tesla Titan') {
      combatFacts.push(fact('rawBurstProjectileDamage', boss.tesla?.projectileDamage, sourceRef(config, 'BOSS.tesla.projectileDamage')));
    }
    if (finalBossIndex === index) {
      if (finalBossProvisional?.projectileDamage === undefined) {
        fail(`VARIANT=${variant} ENTRY=${entryId} ACTION=Provide FINAL_BOSS_PROVISIONAL.projectileDamage for the configured final boss.`);
      }
      combatFacts.push(fact('rawBurstProjectileDamage', finalBossProvisional.projectileDamage, sourceRef(config, 'FINAL_BOSS_PROVISIONAL.projectileDamage')));
    }
    add(makeEntry({
      id: entryId,
      category,
      name: enemy.name,
      facts: [
        ...Object.entries(enemy)
          .filter(([key]) => key !== 'isBoss')
          .map(([key, value]) => fact(key, value, sourceRef(config, `ENEMY_TYPES[${index}].${key}`))),
        ...combatFacts,
      ],
      visual: visualFor(variant, entryId, assets),
      provisional: isBoss && finalBossIndex === index,
      source: sourceRef(config, `ENEMY_TYPES[${index}]`),
    }));
  });

  for (const map of maps) {
    const entryId = `map.${map.id}`;
    const assets = map.id === 'scrapyard' && visual?.ground?.aiTextureUrl ? [visual.ground.aiTextureUrl] : [];
    for (const asset of assets) registerAsset(entryId, asset, sourceRef(config, 'VISUAL.ground.aiTextureUrl'));
    add(makeEntry({
      id: entryId,
      category: 'maps',
      name: map.title,
      facts: Object.entries(map)
        .filter(([key]) => !['id', 'title'].includes(key))
        .map(([key, value]) => fact(key, value, sourceRef(map.id === 'scrapyard' && maps.length === 1 ? 'src/game.ts' : config, `${map.id}.${key}`))),
      visual: visualFor(variant, entryId, assets),
      source: sourceRef(map.id === 'scrapyard' && maps.length === 1 ? 'src/game.ts' : config, map.id),
    }));
  }

  for (const contract of contracts) {
    if (contract.latent) continue;
    if (!contract.id || !contract.title || !contract.description || !contract.objective || !contract.reward) {
      fail(`VARIANT=${variant} CATEGORY=contracts ACTION=Every active contract needs id, title, description, objective, and reward.`);
    }
    const entryId = `contract.${contract.id}`;
    add(makeEntry({
      id: entryId,
      category: 'contracts',
      name: contract.title,
      description: contract.description,
      facts: [
        fact('objective', contract.objective, sourceRef('src/contracts.ts', `ACTIVE_CONTRACTS.${contract.id}.objective`)),
        fact('reward', contract.reward, sourceRef('src/contracts.ts', `ACTIVE_CONTRACTS.${contract.id}.reward`)),
      ],
      visual: visualFor(variant, entryId, []),
      source: sourceRef('src/contracts.ts', `ACTIVE_CONTRACTS.${contract.id}`),
    }));
  }

  entries.sort((left, right) => left.category.localeCompare(right.category) || left.id.localeCompare(right.id));
  const requiredCopyIds = Object.keys(english).sort();
  const spanish = includeTranslations
    ? importTranslations(variant, requiredCopyIds)
    : Object.fromEntries(requiredCopyIds.map((id) => [id, ''])) ;
  return {
    manifest: {
      schemaVersion: 1,
      variant,
      variantLabel: definition.label,
      sourceBuildVersion: sourceBuildVersion(definition.ref),
      sourceRef: definition.ref,
      entries,
      copy: { en: english },
      assetInventory: [...assetInventory.values()].sort((left, right) => left.sourceRef.localeCompare(right.sourceRef)),
    },
    spanish: { schemaVersion: 1, variant, locale: 'es', copy: spanish },
  };
}

function validateProjectedVariant(variant, manifest, spanish) {
  if (manifest.schemaVersion !== 1 || manifest.variant !== variant || !/^git:[0-9a-f]{40}$/.test(manifest.sourceBuildVersion)) {
    fail(`VARIANT=${variant} ACTION=Repair required manifest identity and exact git source build version.`);
  }
  const ids = new Set();
  const copyIds = new Set();
  const requiredCategories = new Set(categories);
  for (const entry of manifest.entries) {
    if (!entry.id || ids.has(entry.id)) fail(`VARIANT=${variant} ENTRY=${entry.id} ACTION=Provide a unique stable entry ID.`);
    ids.add(entry.id);
    if (!categories.has(entry.category)) fail(`VARIANT=${variant} ENTRY=${entry.id} ACTION=Use one in-scope category.`);
    requiredCategories.delete(entry.category);
    if (entry.availability !== 'active') fail(`VARIANT=${variant} ENTRY=${entry.id} ACTION=Exclude unavailable content before publishing.`);
    if (!entry.copy?.nameId || typeof manifest.copy.en[entry.copy.nameId] !== 'string') fail(`VARIANT=${variant} ENTRY=${entry.id} ACTION=Resolve canonical English name copy.`);
    for (const id of [entry.copy.nameId, entry.copy.descriptionId].filter(Boolean)) {
      if (copyIds.has(id)) fail(`VARIANT=${variant} COPY_ID=${id} ACTION=Use stable copy IDs exactly once.`);
      copyIds.add(id);
      if (typeof spanish.copy[id] !== 'string') fail(`VARIANT=${variant} COPY_ID=${id} ACTION=Resolve Spanish public copy.`);
    }
    if (!Array.isArray(entry.facts) || entry.facts.length === 0 || entry.facts.some((item) => !item.key || !item.source?.file || !item.source?.symbol)) {
      fail(`VARIANT=${variant} ENTRY=${entry.id} ACTION=Provide traceable category facts; omit only fields that cannot be sourced.`);
    }
    if (!entry.visual || !['approved-asset', 'industrial-voxel-ui'].includes(entry.visual.treatment)) {
      fail(`VARIANT=${variant} ENTRY=${entry.id} ACTION=Use an approved asset treatment or industrial-voxel-ui.`);
    }
    if (entry.visual.treatment === 'industrial-voxel-ui' && entry.visual.assetRefs.length !== 0) {
      fail(`VARIANT=${variant} ENTRY=${entry.id} ACTION=Remove art from industrial-voxel-ui entries.`);
    }
    if (entry.visual.treatment === 'approved-asset' && entry.visual.assetRefs.length === 0) {
      fail(`VARIANT=${variant} ENTRY=${entry.id} ACTION=Provide every selected-variant approved visual asset.`);
    }
  }
  if (requiredCategories.size > 0) fail(`VARIANT=${variant} CATEGORY=${[...requiredCategories].join(',')} ACTION=Project every v1 active-content category before publishing.`);
  const outputRefs = new Set(manifest.assetInventory.map((asset) => asset.outputRef));
  for (const entry of manifest.entries) for (const asset of entry.visual.assetRefs) {
    if (!outputRefs.has(asset)) fail(`VARIANT=${variant} ENTRY=${entry.id} ASSET=${asset} ACTION=Include the approved asset in this selected variant inventory.`);
  }
}

function stageOutputs(variant, manifest, spanish) {
  const stage = join(projectRoot, '.sync-stage', variant);
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(join(stage, 'content'), { recursive: true });
  for (const asset of manifest.assetInventory) {
    const sourceRelative = asset.sourceRef;
    const destination = join(stage, asset.outputRef);
    try {
      const resolved = selectedAsset(variants[variant].ref, sourceRelative);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, resolved.buffer);
      asset.sourceOrigin = resolved.origin;
      asset.sha256 = resolved.sha256;
    } catch (error) {
      rmSync(stage, { recursive: true, force: true });
      fail(`VARIANT=${variant} ENTRY=${asset.usedBy[0]} ASSET=${sourceRelative} ACTION=Provide the exact selected-variant game asset at this declared public path, fix its source reference/path, or remove the stale reference from canonical active content. Details: ${error.message}`);
    }
  }
  writeFileSync(join(stage, 'content', `${variant}.json`), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(stage, 'content', `${variant}.es.json`), `${JSON.stringify(spanish, null, 2)}\n`);
  return stage;
}

function publishStage(variant, stage) {
  const publicRoot = join(projectRoot, 'public');
  mkdirSync(join(publicRoot, 'content'), { recursive: true });
  for (const file of [`${variant}.json`, `${variant}.es.json`]) renameSync(join(stage, 'content', file), join(publicRoot, 'content', file));
  const variantAssetRoot = join(publicRoot, 'assets', variant);
  rmSync(variantAssetRoot, { recursive: true, force: true });
  const stagedAssets = join(stage, 'assets', variant);
  if (existsSync(stagedAssets)) {
    // Vite may have a live watcher on public/assets on Windows. Copying the
    // finalized snapshot files into a freshly removed variant directory keeps
    // that dev server available without relaxing the staged-output boundary.
    mkdirSync(variantAssetRoot, { recursive: true });
    cpSync(stagedAssets, variantAssetRoot, { recursive: true, force: true });
  }
  rmSync(stage, { recursive: true, force: true });
}

function selectedVariants() {
  const index = process.argv.indexOf('--variant');
  const requested = index === -1 ? 'all' : process.argv[index + 1];
  if (requested === 'all') return Object.keys(variants);
  if (requested in variants) return [requested];
  fail(`Unknown --variant '${requested}'. Use steam-demo, full-game, or all.`);
}

function main() {
  const selected = selectedVariants();
  if (!existsSync(join(sourceRepository, '.git'))) fail(`The source repository is unavailable: ${sourceRepository}`);
  const printed = process.argv.includes('--print-copy-ids');
  const results = [];
  for (const variant of selected) {
    let result;
    try {
      result = projectVariant(variant, !printed);
    } catch (error) {
      if (printed && error instanceof SyncError && error.message.includes('TRANSLATIONS=')) {
        // Copy IDs still need to be derived without treating an incomplete catalog as publishable.
        fail(`${error.message}\nRun after adding the catalog; no snapshot is emitted while translations are unresolved.`);
      }
      throw error;
    }
    if (printed) {
      console.log(JSON.stringify({ variant, copy: result.manifest.copy.en }, null, 2));
      continue;
    }
    validateProjectedVariant(variant, result.manifest, result.spanish);
    results.push([variant, result]);
  }
  if (printed) return;
  for (const [variant, result] of results) publishStage(variant, stageOutputs(variant, result.manifest, result.spanish));
  for (const [variant, result] of results) {
    console.log(`Synced ${variant}: ${result.manifest.entries.length} active entries, ${result.manifest.assetInventory.length} approved assets, ${result.manifest.sourceBuildVersion}.`);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
