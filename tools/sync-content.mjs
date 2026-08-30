import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import sharp from 'sharp';
import ts from 'typescript';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const defaultGameRepository = 'C:\\Users\\david\\Desktop\\Agent Games Web\\Megabonk_3d';
const sourceRepository = resolve(process.env.VOLTSWARM_GAME_REPO ?? defaultGameRepository);

function immutableRef(environmentName, fallback) {
  const value = process.env[environmentName] ?? fallback;
  if (!/^[0-9a-f]{40}$/.test(value)) {
    throw new Error(`${environmentName} must be a full lowercase 40-character Git commit SHA.`);
  }
  return value;
}

const variants = {
  'steam-demo': {
    ref: immutableRef('VOLTSWARM_STEAM_DEMO_REF', 'd55e2499d8071574629346472c02c3d7b6782566'),
    label: 'Steam Demo',
  },
  'full-game': {
    ref: immutableRef('VOLTSWARM_FULL_GAME_REF', '604f3fc0fa0dc7ac43812a58393a29a50c8d9977'),
    label: 'Full Game',
  },
};
const categories = new Set([
  'weapons', 'cores', 'mods', 'characters', 'enemies', 'bosses', 'maps', 'contracts', 'achievements',
]);
const fullGameEnemyOrder = ['enemy.voltling', 'enemy.drone', 'enemy.roller', 'enemy.sparkrunner', 'enemy.gunner', 'enemy.rustbrute', 'enemy.furnace-mite', 'enemy.axle-runner', 'enemy.slagcaster'];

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

function selectedAsset(ref, sourceRelative, variant) {
  const repositoryPath = sourceRelative.startsWith('art/') ? sourceRelative : `public/${sourceRelative}`;
  const gitPath = `${ref}:${repositoryPath}`;
  try {
    const buffer = execFileSync('git', ['-C', sourceRepository, 'show', gitPath], {
      encoding: 'buffer',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return {
      buffer,
      origin: `git:${gitPath}`,
      sha256: createHash('sha256').update(buffer).digest('hex'),
    };
  } catch {
    // Preserve already-published legacy assets from the Wiki's committed HEAD.
    // Never capture mutable game-worktree bytes for an immutable source sync.
    const outputRef = `assets/${variant}/${sourceRelative}`;
    try {
      const previousManifest = JSON.parse(execFileSync('git', ['-C', projectRoot, 'show', `HEAD:public/content/${variant}.json`], { encoding: 'utf8' }));
      const previous = previousManifest.assetInventory?.find((asset) => asset.sourceRef === sourceRelative && asset.outputRef === outputRef);
      if (!previous || previous.sourceOrigin !== `game-worktree:public/${sourceRelative}`) throw new Error('no committed legacy inventory record exists');
      const buffer = execFileSync('git', ['-C', projectRoot, 'show', `HEAD:public/${outputRef}`], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
      const sha256 = createHash('sha256').update(buffer).digest('hex');
      if (sha256 !== previous.sha256) throw new Error('committed legacy asset hash differs from its inventory record');
      return {
        buffer,
        origin: previous.sourceOrigin,
        sha256,
      };
    } catch (error) {
      fail(`Unable to resolve selected-variant asset '${sourceRelative}' from immutable Git ${gitPath} or a byte-verified committed Wiki legacy snapshot: ${error.message}`);
    }
  }
}

function sourceBuildVersion(ref) {
  return `git:${git(['rev-parse', `${ref}^{commit}`]).trim()}`;
}

function sourceGameVersion(ref) {
  let packageManifest;
  try {
    packageManifest = JSON.parse(sourceText(ref, 'package.json'));
  } catch (error) {
    fail(`Unable to read the canonical game version from ${ref}:package.json: ${error.message}`);
  }
  if (typeof packageManifest.version !== 'string'
    || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(packageManifest.version)) {
    fail(`REF=${ref} SOURCE=package.json:version ACTION=Declare a canonical semantic game version.`);
  }
  return packageManifest.version;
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

  assertSymbolFragments(file, symbol, fragments) {
    const record = this.module(file);
    const declaration = record.declarations.get(symbol);
    if (!declaration) fail(`Unsupported or missing source symbol ${file}:${symbol}.`);
    const text = declaration.getText(record.source).replaceAll(/\s+/g, ' ').trim();
    for (const fragment of fragments) {
      const normalized = fragment.replaceAll(/\s+/g, ' ').trim();
      if (!text.includes(normalized)) {
        fail(`SOURCE=${file}:${symbol} ACTION=The recognized Core projection shape drifted near '${normalized}'. Update the bounded projector before publishing.`);
      }
    }
  }

  assertModuleFragments(file, symbol, fragments) {
    const record = this.module(file);
    const text = record.source.getText().replaceAll(/\s+/g, ' ').trim();
    for (const fragment of fragments) {
      const normalized = fragment.replaceAll(/\s+/g, ' ').trim();
      if (!text.includes(normalized)) {
        fail(`SOURCE=${file}:${symbol} ACTION=The recognized Core runtime shape drifted near '${normalized}'. Update the bounded projector before publishing.`);
      }
    }
  }

  assertArrayRecordFragments(file, symbol, recordId, fragments) {
    const record = this.module(file);
    const declaration = record.declarations.get(symbol);
    if (!declaration || !ts.isVariableDeclaration(declaration)) fail(`Unsupported or missing source array ${file}:${symbol}.`);
    let node = declaration.initializer;
    while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node))) node = node.expression;
    if (!node || !ts.isArrayLiteralExpression(node)) fail(`Unsupported source array shape ${file}:${symbol}.`);
    const item = node.elements.find((element) => {
      if (!ts.isObjectLiteralExpression(element)) return false;
      const id = element.properties.find((property) => ts.isPropertyAssignment(property) && keyText(property.name) === 'id');
      return Boolean(id && ts.isPropertyAssignment(id) && ts.isStringLiteral(id.initializer) && id.initializer.text === recordId);
    });
    if (!item || !ts.isObjectLiteralExpression(item)) fail(`Missing recognized source record ${file}:${symbol}.${recordId}.`);
    const text = item.getText(record.source).replaceAll(/\s+/g, ' ').trim();
    for (const fragment of fragments) {
      const normalized = fragment.replaceAll(/\s+/g, ' ').trim();
      if (!text.includes(normalized)) {
        fail(`SOURCE=${file}:${symbol}.${recordId} ACTION=The recognized Core record drifted near '${normalized}'. Update the bounded projector before publishing.`);
      }
    }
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
        case ts.SyntaxKind.PercentToken: return left % right;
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
    if (target === Math && ['round', 'min', 'max', 'ceil', 'floor'].includes(method)) return Math[method](...args);
    if (target === Object && method === 'keys') return Object.keys(args[0]);
    if (target === Object && method === 'values') return Object.values(args[0]);
    if (target instanceof Set && method === 'has') return target.has(args[0]);
    if (Array.isArray(target) && method === 'map') return target.map((item, index) => this.callStaticFunction(args[0], [item, index, target]));
    if (Array.isArray(target) && method === 'filter') return target.filter((item, index) => this.callStaticFunction(args[0], [item, index, target]));
    if (Array.isArray(target) && method === 'includes') return target.includes(args[0]);
    if (Array.isArray(target) && method === 'join') return target.join(args[0]);
    if (Array.isArray(target) && method === 'push') return target.push(...args);
    if (typeof target === 'number' && method === 'toLocaleString') return target.toLocaleString(...args);
    fail(`Unsupported source method ${method} in ${record.file}.`);
  }

  callStaticFunction(fn, args) {
    if (!fn?.__staticFunction) fail('Static projector refused to call a non-source function.');
    const callLocals = new Map(fn.locals);
    fn.node.parameters.forEach((parameter, index) => {
      if (!ts.isIdentifier(parameter.name)) fail(`Unsupported non-identifier parameter in ${fn.record.file}.`);
      const value = args[index] === undefined && parameter.initializer
        ? this.expression(parameter.initializer, fn.record, callLocals)
        : args[index];
      callLocals.set(parameter.name.text, value);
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
      if (ts.isExpressionStatement(statement)) {
        this.expression(statement.expression, record, locals);
        continue;
      }
      if (ts.isIfStatement(statement)) {
        if (this.expression(statement.expression, record, locals)) {
          if (ts.isReturnStatement(statement.thenStatement)) return this.expression(statement.thenStatement.expression, record, locals);
          if (ts.isBlock(statement.thenStatement)) return this.block(statement.thenStatement, record, locals);
          if (ts.isExpressionStatement(statement.thenStatement)) {
            this.expression(statement.thenStatement.expression, record, locals);
            continue;
          }
          fail(`Unsupported conditional statement in ${record.file}.`);
        }
        continue;
      }
      if (ts.isSwitchStatement(statement)) {
        const discriminant = this.expression(statement.expression, record, locals);
        for (const clause of statement.caseBlock.clauses) {
          const matches = ts.isDefaultClause(clause)
            || discriminant === this.expression(clause.expression, record, locals);
          if (!matches) continue;
          for (const caseStatement of clause.statements) {
            if (ts.isReturnStatement(caseStatement)) return this.expression(caseStatement.expression, record, locals);
            if (ts.isBreakStatement(caseStatement)) break;
            fail(`Unsupported switch case statement in ${record.file}: ${caseStatement.getText()}`);
          }
          break;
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

function normalizePublicFactValue(key, value, path = key) {
  if (typeof value === 'number') {
    if (Number.isFinite(value)) return value;
    if (key === 'unlockAtS' && value === Infinity) return 'not-time-gated';
    fail(`FACT=${path} ACTION=Resolve the non-finite source number explicitly before publishing; JSON null coercion is forbidden.`);
  }
  if (value === null) fail(`FACT=${path} ACTION=Omit or explicitly model the null source value before publishing.`);
  if (Array.isArray(value)) return value.map((nested, index) => normalizePublicFactValue(key, nested, `${path}[${index}]`));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([nestedKey, nested]) => [nestedKey, normalizePublicFactValue(key, nested, `${path}.${nestedKey}`)]));
  return value;
}

function fact(key, value, source) {
  return { key, value: normalizePublicFactValue(key, value), source };
}

function assertNoNonFiniteNumbers(value, path = 'manifest') {
  if (typeof value === 'number' && !Number.isFinite(value)) fail(`PATH=${path} ACTION=Resolve non-finite public manifest data before JSON serialization.`);
  if (Array.isArray(value)) return value.forEach((nested, index) => assertNoNonFiniteNumbers(nested, `${path}[${index}]`));
  if (value && typeof value === 'object') for (const [key, nested] of Object.entries(value)) assertNoNonFiniteNumbers(nested, `${path}.${key}`);
}

const CORE_TIER_ORDER = ['gray', 'green', 'blue', 'purple', 'gold'];
const MOD_TIER_ORDER = [...CORE_TIER_ORDER];
const EXPECTED_MOD_TIER_COLORS = {
  gray: '#8a94a2',
  green: '#5fd068',
  blue: '#3fa9f5',
  purple: '#b069ff',
  gold: '#f2b632',
};
const EXPECTED_MOD_TIER_COLOR_VALUES = Object.fromEntries(
  Object.entries(EXPECTED_MOD_TIER_COLORS).map(([tier, color]) => [tier, Number.parseInt(color.slice(1), 16)]),
);
const EXPECTED_MOD_TIER_DISTRIBUTION = { gray: 5, green: 4, blue: 3, purple: 4, gold: 1 };
const ACTIVE_CORE_ORDER = [
  'damage', 'attack-speed', 'crit-chance', 'crit-damage', 'move-speed',
  'attack-range', 'pickup-range', 'projectile-speed', 'area', 'armor',
  'regen', 'max-hp', 'evasion', 'thorns', 'lifesteal', 'duration',
  'luck', 'cursed', 'projectile-count', 'chaos',
];
const CORE_BEHAVIOR_KINDS = new Set([
  'additive-multiplier', 'additive-final-chance', 'multiplicative-current-value',
  'additive-rating', 'additive-flat', 'additive-points',
  'capped-percentage-points', 'rarity-weight-shift',
  'dual-additive-multiplier', 'build-gated-quantity', 'random-eligible-stat',
]);

function projectModTierManifest(variant, mods, tierColors) {
  if (!mods || typeof mods !== 'object' || Array.isArray(mods) || Object.keys(mods).length !== 17) {
    fail(`VARIANT=${variant} SOURCE=src/mods.ts:MOD_REGISTRY ACTION=Keep the exact 17-entry canonical Mod registry.`);
  }
  const colorKeys = tierColors && typeof tierColors === 'object' && !Array.isArray(tierColors)
    ? Object.keys(tierColors)
    : [];
  if (colorKeys.join('|') !== MOD_TIER_ORDER.join('|')) {
    fail(`VARIANT=${variant} SOURCE=src/mods.ts:TIER_COLORS ACTION=Declare exactly gray, green, blue, purple, gold in canonical order.`);
  }
  const palette = MOD_TIER_ORDER.map((tier) => {
    const sourceColor = tierColors[tier];
    if (!Number.isInteger(sourceColor) || sourceColor < 0 || sourceColor > 0xffffff || sourceColor !== EXPECTED_MOD_TIER_COLOR_VALUES[tier]) {
      fail(`VARIANT=${variant} SOURCE=src/mods.ts:TIER_COLORS.${tier} ACTION=Restore the canonical RGB integer ${EXPECTED_MOD_TIER_COLORS[tier].replace('#', '0x')}.`);
    }
    const color = `#${sourceColor.toString(16).padStart(6, '0')}`;
    return { tier, color, source: sourceRef('src/mods.ts', `TIER_COLORS.${tier}`) };
  });
  const distribution = Object.fromEntries(MOD_TIER_ORDER.map((tier) => [tier, 0]));
  const entries = Object.entries(mods).map(([id, mod]) => {
    if (!mod || typeof mod !== 'object' || Array.isArray(mod) || !MOD_TIER_ORDER.includes(mod.tier)) {
      fail(`VARIANT=${variant} SOURCE=src/mods.ts:MOD_REGISTRY.${id}.tier ACTION=Assign exactly one canonical Mod tier.`);
    }
    distribution[mod.tier] += 1;
    return { id, tier: mod.tier, source: sourceRef('src/mods.ts', `MOD_REGISTRY.${id}.tier`) };
  });
  if (MOD_TIER_ORDER.some((tier) => distribution[tier] !== EXPECTED_MOD_TIER_DISTRIBUTION[tier])) {
    fail(`VARIANT=${variant} SOURCE=src/mods.ts:MOD_REGISTRY ACTION=Restore the canonical Mod tier distribution gray=5, green=4, blue=3, purple=4, gold=1.`);
  }
  return {
    registrySource: sourceRef('src/mods.ts', 'MOD_REGISTRY'),
    entries,
    palette,
  };
}

const ref = (file, symbol) => sourceRef(file, symbol);
const claim = (text, ...sources) => ({ text, sources });
const universalEligibility = claim(
  'Ordinary drafts can offer this Core when it is unlocked and the Core socket rules allow a new install or upgrade.',
  ref('src/upgrades.ts', 'rollUpgradeChoices.coreOffered'),
  ref('src/config.ts', 'PROFILE.unlockedCores'),
);
const buildEligibility = (systems) => claim(
  `Ordinary drafts require at least one affected installed system: ${systems}. Unlock and Core socket rules still apply.`,
  ref('src/upgrades.ts', 'BUILD_DEPENDENT_CORE_EFFECTS'),
  ref('src/upgrades.ts', 'coreBenefitsBuild'),
  ref('src/upgrades.ts', 'rollUpgradeChoices.coreOffered'),
);

const CORE_DETAIL_SPECS = {
  damage: {
    kind: 'additive-multiplier',
    behavior: claim('Adds the rolled fraction to the global damage multiplier used by every hit.', ref('src/upgrades.ts', 'STAT_CARDS.damage.apply'), ref('src/stats.ts', 'rollHit')),
    stacking: claim('Stacks additively on the damage multiplier; it is not multiplied once per Core.', ref('src/upgrades.ts', 'STAT_CARDS.damage.apply'), ref('src/stats.ts', 'rollHit')),
    eligibility: universalEligibility,
    consumers: claim('All weapon damage that enters the shared hit roll.', ref('src/stats.ts', 'rollHit'), ref('src/game.ts', 'Game.dealDamage')),
    formula: claim('Final non-Frenzy hit = base damage × damage multiplier × (1 + crit damage when the hit crits).', ref('src/stats.ts', 'rollHit')),
    edges: [],
  },
  'attack-speed': {
    kind: 'additive-multiplier',
    behavior: claim('Adds the rolled fraction to the attack-speed divider; 1.20 means attacks cycle 20% faster than the base rate.', ref('src/upgrades.ts', 'STAT_CARDS.attack-speed.apply'), ref('src/stats.ts', 'PlayerStats.attackSpeed')),
    stacking: claim('Stacks additively on the shared attack-speed value.', ref('src/upgrades.ts', 'STAT_CARDS.attack-speed.apply')),
    eligibility: universalEligibility,
    consumers: claim('Weapon cooldown and cycle systems that divide their base timing by attack speed.', ref('src/stats.ts', 'PlayerStats.attackSpeed')),
    edges: [],
  },
  'crit-chance': {
    kind: 'additive-final-chance',
    behavior: claim('Adds percentage points to the final critical-hit chance.', ref('src/upgrades.ts', 'STAT_CARDS.crit-chance.apply'), ref('src/stats.ts', 'rollHit')),
    stacking: claim('Stacks additively and clamps at 100% final crit chance.', ref('src/upgrades.ts', 'STAT_CARDS.crit-chance.apply'), ref('src/config.ts', 'CORE_BALANCE.probabilityCaps.critChance')),
    eligibility: claim('Ordinary drafts require the Core to be unlocked, socket-legal, and still below the 100% cap.', ref('src/upgrades.ts', 'STAT_CARDS.crit-chance.hasMarginalValue'), ref('src/upgrades.ts', 'rollUpgradeChoices')),
    consumers: claim('The shared hit roll for all weapon damage.', ref('src/stats.ts', 'rollHit')),
    formula: claim('Final crit chance = min(1, current crit chance + rolled magnitude).', ref('src/upgrades.ts', 'STAT_CARDS.crit-chance.apply')),
    edges: [claim('At the cap it has no marginal value, so direct drafts and Chaos exclude it.', ref('src/upgrades.ts', 'STAT_CARDS.crit-chance.hasMarginalValue'), ref('src/upgrades.ts', 'makeChaosCard'))],
  },
  'crit-damage': {
    kind: 'additive-multiplier',
    behavior: claim('Adds the rolled fraction to the extra damage multiplier applied only on critical hits.', ref('src/upgrades.ts', 'STAT_CARDS.crit-damage.apply'), ref('src/stats.ts', 'rollHit')),
    stacking: claim('Stacks additively on extra crit damage.', ref('src/upgrades.ts', 'STAT_CARDS.crit-damage.apply')),
    eligibility: universalEligibility,
    consumers: claim('Critical hits produced by the shared hit roll.', ref('src/stats.ts', 'rollHit')),
    formula: claim('Critical hit damage = base × damage multiplier × (1 + crit damage).', ref('src/stats.ts', 'rollHit')),
    edges: [],
  },
  'move-speed': {
    kind: 'additive-multiplier',
    behavior: claim('Adds the rolled fraction to the player movement-speed multiplier.', ref('src/upgrades.ts', 'STAT_CARDS.move-speed.apply'), ref('src/stats.ts', 'PlayerStats.moveSpeed')),
    stacking: claim('Stacks additively on the movement multiplier.', ref('src/upgrades.ts', 'STAT_CARDS.move-speed.apply')),
    eligibility: universalEligibility,
    consumers: claim('Player movement speed.', ref('src/stats.ts', 'PlayerStats.moveSpeed')),
    edges: [],
  },
  'attack-range': {
    kind: 'additive-multiplier',
    behavior: claim('Adds the rolled fraction to the shared weapon-range multiplier.', ref('src/upgrades.ts', 'STAT_CARDS.attack-range.apply'), ref('src/stats.ts', 'PlayerStats.attackRange')),
    stacking: claim('Stacks additively on attack range.', ref('src/upgrades.ts', 'STAT_CARDS.attack-range.apply')),
    eligibility: buildEligibility('Bolt Cannon, Welding Laser, Hydraulic Press, Acid Lobber, Scrap Ricochet, or Dismantler'),
    consumers: claim('Range-aware attacks from Bolt Cannon, Welding Laser, Hydraulic Press, Acid Lobber, Scrap Ricochet, and Dismantler.', ref('src/upgrades.ts', 'BUILD_DEPENDENT_CORE_EFFECTS.attack-range'), ref('src/stats.ts', 'PlayerStats.attackRange')),
    edges: [],
  },
  'pickup-range': {
    kind: 'multiplicative-current-value',
    behavior: claim('Multiplies the current pickup radius by 1 + the rolled fraction.', ref('src/upgrades.ts', 'STAT_CARDS.pickup-range.apply'), ref('src/game.ts', 'Game.update')),
    stacking: claim('Compounds multiplicatively with prior Pickup Range Cores.', ref('src/upgrades.ts', 'STAT_CARDS.pickup-range.apply')),
    eligibility: universalEligibility,
    consumers: claim('XP-orb and gold pickup attraction systems.', ref('src/game.ts', 'Game.update')),
    formula: claim('New pickup range = current pickup range × (1 + magnitude).', ref('src/upgrades.ts', 'STAT_CARDS.pickup-range.apply')),
    edges: [],
  },
  'projectile-speed': {
    kind: 'additive-multiplier',
    behavior: claim('Adds the rolled fraction to the shared projectile-speed multiplier.', ref('src/upgrades.ts', 'STAT_CARDS.projectile-speed.apply'), ref('src/stats.ts', 'PlayerStats.projectileSpeed')),
    stacking: claim('Stacks additively on projectile speed.', ref('src/upgrades.ts', 'STAT_CARDS.projectile-speed.apply')),
    eligibility: buildEligibility('Bolt Cannon, Scrap Tire, Scrap Turbine, or Scrap Ricochet'),
    consumers: claim('Projectile travel from Bolt Cannon, Scrap Tire, Scrap Turbine, and Scrap Ricochet.', ref('src/upgrades.ts', 'BUILD_DEPENDENT_CORE_EFFECTS.projectile-speed'), ref('src/stats.ts', 'PlayerStats.projectileSpeed')),
    edges: [],
  },
  area: {
    kind: 'additive-multiplier',
    behavior: claim('Adds the rolled fraction to the size multiplier used by areas, projectiles, and blades.', ref('src/upgrades.ts', 'STAT_CARDS.area.apply'), ref('src/stats.ts', 'PlayerStats.area')),
    stacking: claim('Stacks additively on the shared area multiplier.', ref('src/upgrades.ts', 'STAT_CARDS.area.apply')),
    eligibility: buildEligibility('Bolt Cannon, Pulse Emitter, Orbiting Blades, Hydraulic Press, Scrap Tire, Oil Sprayer, Acid Lobber, Scrap Turbine, Detonator Rig, or Piston Stompers'),
    consumers: claim('Affected weapon sizes and the Detonator Rig and Piston Stompers Mods.', ref('src/upgrades.ts', 'BUILD_DEPENDENT_CORE_EFFECTS.area'), ref('src/stats.ts', 'PlayerStats.area')),
    edges: [],
  },
  armor: {
    kind: 'additive-rating',
    behavior: claim('Adds a fractional Armor rating; the displayed percentage is rating, not direct damage reduction.', ref('src/upgrades.ts', 'STAT_CARDS.armor.apply'), ref('src/stats.ts', 'applyArmor')),
    stacking: claim('Armor rating stacks additively, while damage reduction has diminishing returns.', ref('src/upgrades.ts', 'STAT_CARDS.armor.apply'), ref('src/stats.ts', 'applyArmor')),
    eligibility: universalEligibility,
    consumers: claim('The player incoming-damage funnel after evasion and shield checks.', ref('src/game.ts', 'Game.damagePlayer'), ref('src/stats.ts', 'applyArmor')),
    formula: claim('Reduction = armor ÷ (armor + 1); incoming damage is rounded and cannot fall below 1.', ref('src/stats.ts', 'applyArmor'), ref('src/config.ts', 'STAT_RATING_UNITS.armorFullScale')),
    edges: [],
  },
  regen: {
    kind: 'additive-flat',
    behavior: claim('Adds HP healed per passive regeneration tick; the UI converts it to HP per minute.', ref('src/upgrades.ts', 'STAT_CARDS.regen.apply'), ref('src/game.ts', 'Game.update')),
    stacking: claim('HP per tick stacks additively.', ref('src/upgrades.ts', 'STAT_CARDS.regen.apply')),
    eligibility: universalEligibility,
    consumers: claim('Passive player regeneration.', ref('src/game.ts', 'Game.update')),
    formula: claim('A tick occurs every 10 seconds; HP/min = HP per tick × 60 ÷ 10.', ref('src/config.ts', 'PLAYER.regenTickS'), ref('src/upgrades.ts', 'regenHpPerMinute'), ref('src/game.ts', 'Game.update')),
    edges: [claim('Each tick is capped by current maximum HP.', ref('src/game.ts', 'Game.update'))],
  },
  'max-hp': {
    kind: 'additive-flat',
    behavior: claim('Adds the rolled flat amount to maximum HP; the Core itself does not directly restore current HP.', ref('src/upgrades.ts', 'STAT_CARDS.max-hp.apply')),
    stacking: claim('Maximum HP stacks additively.', ref('src/upgrades.ts', 'STAT_CARDS.max-hp.apply')),
    eligibility: universalEligibility,
    consumers: claim('The player maximum-health pool.', ref('src/upgrades.ts', 'STAT_CARDS.max-hp.apply')),
    edges: [claim('A successful applicable Core install or upgrade then triggers Field Engineer repair when that character is active, restoring 1% of maximum HP up to the cap.', ref('src/game.ts', 'Game.applyUpgrade'), ref('src/characters.ts', 'fieldRepairHp'), ref('src/config.ts', 'CHARACTER_BALANCE.fieldEngineer.fieldRepairFraction'))],
  },
  evasion: {
    kind: 'additive-points',
    behavior: claim('Adds Evasion points; points are converted to final dodge chance with diminishing returns.', ref('src/upgrades.ts', 'STAT_CARDS.evasion.apply'), ref('src/stats.ts', 'dodgeChance')),
    stacking: claim('Evasion points stack additively.', ref('src/upgrades.ts', 'STAT_CARDS.evasion.apply')),
    eligibility: universalEligibility,
    consumers: claim('The first roll in the player incoming-damage funnel.', ref('src/game.ts', 'Game.damagePlayer'), ref('src/stats.ts', 'dodgeChance')),
    formula: claim('Dodge chance = evasion ÷ (evasion + 100).', ref('src/stats.ts', 'dodgeChance')),
    edges: [claim('A successful dodge applies the contact grace window and prevents damage from that hit.', ref('src/game.ts', 'Game.damagePlayer'))],
  },
  thorns: {
    kind: 'additive-flat',
    behavior: claim('Adds flat reflected damage when an enemy contacts the player.', ref('src/upgrades.ts', 'STAT_CARDS.thorns.apply'), ref('src/game.ts', 'Game.damagePlayer')),
    stacking: claim('Thorns damage stacks additively.', ref('src/upgrades.ts', 'STAT_CARDS.thorns.apply')),
    eligibility: universalEligibility,
    consumers: claim('Enemy contact hits, including contacts blocked by a shield charge.', ref('src/game.ts', 'Game.damagePlayer')),
    edges: [claim('Projectile damage does not trigger the contact-only reflection path.', ref('src/game.ts', 'Game.damagePlayer'))],
  },
  lifesteal: {
    kind: 'capped-percentage-points',
    behavior: claim('Adds percentage points to the chance for a weapon hit to heal exactly 1 HP.', ref('src/upgrades.ts', 'STAT_CARDS.lifesteal.apply'), ref('src/game.ts', 'Game.dealDamage')),
    stacking: claim('Stacks additively and clamps at 100% final heal chance.', ref('src/upgrades.ts', 'STAT_CARDS.lifesteal.apply'), ref('src/config.ts', 'CORE_BALANCE.probabilityCaps.lifestealPercent')),
    eligibility: claim('Ordinary drafts require the Core to be unlocked, socket-legal, and still below the 100% cap.', ref('src/upgrades.ts', 'STAT_CARDS.lifesteal.hasMarginalValue'), ref('src/upgrades.ts', 'rollUpgradeChoices')),
    consumers: claim('Weapon hits processed by the shared damage funnel.', ref('src/game.ts', 'Game.dealDamage')),
    formula: claim('Heal roll = lifesteal ÷ 100; a success heals 1 HP and starts a 1-second global cooldown.', ref('src/game.ts', 'Game.dealDamage'), ref('src/config.ts', 'PLAYER.lifestealCooldownS')),
    edges: [claim('At 100% it has no marginal value, so direct drafts and Chaos exclude it; healing cannot exceed maximum HP.', ref('src/upgrades.ts', 'STAT_CARDS.lifesteal.hasMarginalValue'), ref('src/upgrades.ts', 'makeChaosCard'), ref('src/game.ts', 'Game.dealDamage'))],
  },
  duration: {
    kind: 'additive-multiplier',
    behavior: claim('Adds the rolled fraction to the shared buff and status-effect duration multiplier.', ref('src/upgrades.ts', 'STAT_CARDS.duration.apply'), ref('src/stats.ts', 'PlayerStats.duration')),
    stacking: claim('Stacks additively on duration.', ref('src/upgrades.ts', 'STAT_CARDS.duration.apply')),
    eligibility: buildEligibility('Oil Sprayer, Acid Lobber, Scrap Turbine, Stun Bumper, or Coolant Burst'),
    consumers: claim('Timed effects from those installed weapons and Mods.', ref('src/upgrades.ts', 'BUILD_DEPENDENT_CORE_EFFECTS.duration'), ref('src/stats.ts', 'PlayerStats.duration')),
    edges: [],
  },
  luck: {
    kind: 'rarity-weight-shift',
    behavior: claim('Adds a fractional Luck rating that shifts rarity weights; it is not a direct chance bonus.', ref('src/upgrades.ts', 'STAT_CARDS.luck.apply'), ref('src/upgrades.ts', 'rollRarity')),
    stacking: claim('Luck rating stacks additively before rarity weights are calculated.', ref('src/upgrades.ts', 'STAT_CARDS.luck.apply'), ref('src/upgrades.ts', 'rollRarity')),
    eligibility: universalEligibility,
    consumers: claim('The shared rarity roll used by level-up cards, chest rewards, and merchant stock.', ref('src/upgrades.ts', 'rollRarity')),
    formula: claim('Each tier weight = base tier weight + luck × that tier’s configured luck shift; the roll is normalized across the resulting weights.', ref('src/upgrades.ts', 'rollRarity'), ref('src/config.ts', 'TIERS')),
    edges: [],
  },
  cursed: {
    kind: 'dual-additive-multiplier',
    behavior: claim('Adds the rolled fraction to difficulty and adds 1.6 times that fraction to the XP-gain multiplier.', ref('src/upgrades.ts', 'STAT_CARDS.cursed.apply'), ref('src/config.ts', 'CORE_BALANCE.cursedXpGainMultiplier')),
    stacking: claim('Difficulty and XP-gain additions both stack additively.', ref('src/upgrades.ts', 'STAT_CARDS.cursed.apply')),
    eligibility: universalEligibility,
    consumers: claim('Runtime difficulty scaling and earned XP.', ref('src/game.ts', 'Game.update')),
    formula: claim('For magnitude v: +v difficulty and +1.6v XP gain.', ref('src/upgrades.ts', 'STAT_CARDS.cursed.apply'), ref('src/config.ts', 'CORE_BALANCE.cursedXpGainMultiplier')),
    edges: [],
  },
  'projectile-count': {
    kind: 'build-gated-quantity',
    behavior: claim('Adds exactly 1 countable unit to supported volley weapons.', ref('src/upgrades.ts', 'PROJECTILE_CARD.apply'), ref('src/stats.ts', 'PlayerStats.projectileCount')),
    stacking: claim('Each successful pick adds one more shared projectile-count unit.', ref('src/upgrades.ts', 'PROJECTILE_CARD.apply')),
    eligibility: claim('Ordinary drafts offer Ammo Feeder only at Purple or Gold, only when unlocked and socket-legal, and only with Bolt Cannon, Orbiting Blades, Scrap Tire, or Scrap Turbine installed.', ref('src/upgrades.ts', 'rollUpgradeChoices.projectileTier'), ref('src/upgrades.ts', 'BUILD_DEPENDENT_CORE_EFFECTS.projectile-count')),
    consumers: claim('Bolt Cannon projectiles, Orbiting Blades blades, Scrap Tire tires, and Scrap Turbine vortices.', ref('src/upgrades.ts', 'BUILD_DEPENDENT_CORE_EFFECTS.projectile-count'), ref('src/config.ts', 'WEAPON_QUANTITY_UNIT')),
    edges: [claim('Recording capture mode can deliberately bypass the ordinary Purple/Gold rarity gate; this is not normal draft legality.', ref('src/upgrades.ts', 'rollUpgradeChoices.RECORDING'))],
  },
  chaos: {
    kind: 'random-eligible-stat',
    behavior: claim('At the rolled rarity, uniformly selects one marginally useful stat card that benefits the installed build and applies that stat card’s magnitude for the same rarity.', ref('src/upgrades.ts', 'makeChaosCard'), ref('src/upgrades.ts', 'STAT_CARDS'), ref('src/upgrades.ts', 'coreBenefitsBuild')),
    stacking: claim('The chosen stat changes immediately, but the recorded Core level increments Chaos rather than the chosen stat.', ref('src/upgrades.ts', 'makeChaosCard')),
    eligibility: claim('Chaos itself follows unlock and Core socket rules; its internal candidate pool uses marginal-value and build-benefit gates.', ref('src/upgrades.ts', 'rollUpgradeChoices.coreOffered'), ref('src/upgrades.ts', 'makeChaosCard')),
    consumers: claim('Whichever eligible stat card is selected; all eligible candidates are sampled with equal array-index probability.', ref('src/upgrades.ts', 'makeChaosCard')),
    formula: claim('Selected magnitude = chosen stat card magnitudes[rolled rarity index].', ref('src/upgrades.ts', 'makeChaosCard'), ref('src/upgrades.ts', 'RARITY_INDEX')),
    edges: [claim('The internal Chaos selection does not filter candidates by profile unlock state; do not treat this as a locked-profile filter.', ref('src/upgrades.ts', 'makeChaosCard'))],
  },
};

function makeEntry({ id, category, name, description, facts, visual, provisional = false, core, character, source }) {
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
      ...(core ? { core } : {}),
      ...(character ? { character } : {}),
      source,
    },
    english,
  };
}

function approvedAsset(variant, sourceAsset, entryId) {
  if (typeof sourceAsset !== 'string' || !/^(?:assets\/2d|art\/concept\/achievements)\/[A-Za-z0-9._/-]+$/.test(sourceAsset) || sourceAsset.includes('..')) {
    fail(`VARIANT=${variant} ENTRY=${entryId} ASSET=${String(sourceAsset)} ACTION=Use a selected-variant approved runtime or achievement-art reference.`);
  }
  return `assets/${variant}/${sourceAsset}`;
}

function visualFor(variant, entryId, assetRefs, assetRoles = []) {
  if (assetRefs.length === 0) return { treatment: 'industrial-voxel-ui', assetRefs: [] };
  if (assetRefs.length > 1 && (assetRoles.length !== assetRefs.length || assetRoles.some((role) => typeof role !== 'string' || !role))) {
    fail(`VARIANT=${variant} ENTRY=${entryId} ACTION=Inventory one explicit source-backed visual role for every gallery asset.`);
  }
  return {
    treatment: 'approved-asset',
    assetRefs: assetRefs.map((asset) => approvedAsset(variant, asset, entryId)),
    ...(assetRefs.length > 1 ? { assetRoles } : {}),
  };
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

function addEnglishCopy(english, id, value, variant) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`VARIANT=${variant} COPY_ID=${id} ACTION=Project non-empty canonical Core copy.`);
  }
  if (english[id] !== undefined && english[id] !== value) {
    fail(`VARIANT=${variant} COPY_ID=${id} ACTION=Keep one canonical English value for each public copy ID.`);
  }
  english[id] = value;
  return { copyId: id };
}

function sourcedCoreCopy(english, variant, coreId, field, item) {
  if (!item || !Array.isArray(item.sources) || item.sources.length === 0) {
    fail(`VARIANT=${variant} CORE=${coreId} FIELD=${field} ACTION=Every synthesized Core claim needs one or more selected-source references.`);
  }
  return {
    copy: addEnglishCopy(english, `cores.core.${coreId}.${field}`, item.text, variant),
    sources: item.sources,
  };
}

function assertCoreSourceShapes(source, activeCoreIds) {
  const statApplyShapes = {
    damage: ['s.damage += v'],
    'attack-speed': ['s.attackSpeed += v'],
    'crit-chance': ['s.critChance = Math.min(CORE_BALANCE.probabilityCaps.critChance, s.critChance + v)', 's.critChance < CORE_BALANCE.probabilityCaps.critChance'],
    'crit-damage': ['s.critDamage += v'],
    'move-speed': ['s.moveSpeed += v'],
    'attack-range': ['s.attackRange += v'],
    'pickup-range': ['s.pickupRange *= 1 + v'],
    'projectile-speed': ['s.projectileSpeed += v'],
    area: ['s.area += v'],
    armor: ['s.armor += v'],
    regen: ['s.regen += v'],
    'max-hp': ['p.maxHp += v'],
    evasion: ['s.evasion += v'],
    thorns: ['s.thorns += v'],
    lifesteal: ['s.lifesteal = Math.min(', 'CORE_BALANCE.probabilityCaps.lifestealPercent', 's.lifesteal + v', 's.lifesteal < CORE_BALANCE.probabilityCaps.lifestealPercent'],
    duration: ['s.duration += v'],
    luck: ['s.luck += v'],
    cursed: ['s.cursedDifficulty += v', 's.xpGain += v * CORE_BALANCE.cursedXpGainMultiplier'],
  };
  for (const [coreId, fragments] of Object.entries(statApplyShapes)) {
    source.assertArrayRecordFragments('src/upgrades.ts', 'STAT_CARDS', coreId, fragments);
  }
  source.assertSymbolFragments('src/upgrades.ts', 'makeChaosCard', [
    "const index = RARITY_INDEX[rarity]",
    "const eligible = STAT_CARDS.filter",
    "(!def.hasMarginalValue || def.hasMarginalValue(stats))",
    "coreBenefitsBuild(def.id, weapons, mods)",
    "const def = eligible[Math.floor(Math.random() * eligible.length)]",
    "def?.apply(stats, player, def.magnitudes[index])",
    "cores['chaos'] = (cores['chaos'] ?? 0) + 1",
  ]);
  source.assertSymbolFragments('src/upgrades.ts', 'PROJECTILE_CARD', [
    "id: 'projectile-count'", "title: 'Ammo Feeder'",
    "magnitudes: CORE_TIER_MAGNITUDES['projectile-count']",
    "s.projectileCount += v",
  ]);
  source.assertSymbolFragments('src/upgrades.ts', 'rollUpgradeChoices', [
    "PROFILE.unlockedCores.includes(id)",
    "coreBenefitsBuild(id, weapons, mods)",
    "projectileTier === 'purple' || projectileTier === 'gold'",
    "coreOffered(PROJECTILE_CARD.id)",
    "if (coreId === PROJECTILE_CARD.id)",
    "forced.push(makeStatCard(PROJECTILE_CARD, RECORDING.levelUpDraft.coreRarity))",
  ]);
  source.assertSymbolFragments('src/upgrades.ts', 'rollRarity', [
    'TIERS.weights[tier] + luck * TIERS.luckShift[tier]',
  ]);
  source.assertSymbolFragments('src/upgrades.ts', 'coreBenefitsBuild', [
    'effect.weapons?.some((id) => weapons[id] > 0)',
    "effect.mods?.some((id) => (mods[id] ?? 0) > 0)",
  ]);
  source.assertSymbolFragments('src/stats.ts', 'dodgeChance', ['evasion / (evasion + 100)']);
  source.assertSymbolFragments('src/stats.ts', 'applyArmor', [
    'armor / (armor + STAT_RATING_UNITS.armorFullScale)',
    'Math.max(1, Math.round(damage * (1 - reduction)))',
  ]);
  source.assertSymbolFragments('src/stats.ts', 'rollHit', [
    'Math.random() < stats.critChance',
    'baseDamage * stats.damage * (crit ? 1 + stats.critDamage : 1)',
  ]);
  source.assertModuleFragments('src/game.ts', 'Core runtime consumers', [
    'this.stats.pickupRange',
    'this.regenTimer >= PLAYER.regenTickS',
    'this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.stats.regen)',
    'Math.random() < this.stats.lifesteal / 100',
    'this.lifestealCooldown = PLAYER.lifestealCooldownS',
    'if (Math.random() < dodgeChance(this.stats.evasion))',
    source.ref === variants['full-game'].ref
      ? 'const amount = applyArmor(sourceAdjustedDamage, this.stats.armor)'
      : 'const amount = applyArmor(rawDamage, this.stats.armor)',
    "if (attackerIndex >= 0 && this.stats.thorns > 0)",
    'const coreLevelBefore = card.draftKind === \'core\'',
    'this.player.hp = fieldRepairHp(',
  ]);
  const player = source.export('src/config.ts', 'PLAYER');
  if (player.lifestealHealHp !== undefined && player.lifestealHealHp !== 1) {
    fail('SOURCE=src/config.ts:PLAYER.lifestealHealHp ACTION=Lifesteal Core detail recognizes exactly 1 HP per successful heal.');
  }
  source.assertModuleFragments('src/game.ts', 'Game.dealDamage.lifestealHeal', [
    player.lifestealHealHp === 1
      ? 'this.player.hp = Math.min(this.player.maxHp, this.player.hp + PLAYER.lifestealHealHp)'
      : 'this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1)',
  ]);
  source.assertSymbolFragments('src/characters.ts', 'fieldRepairHp', [
    "characterId !== DEFAULT_CHARACTER_ID", "context !== 'gameplay'",
    'Math.min(maxHp, hp + maxHp * CHARACTER_BALANCE.fieldEngineer.fieldRepairFraction)',
  ]);
  if (activeCoreIds.length !== 20 || [...activeCoreIds].sort().join('|') !== [...ACTIVE_CORE_ORDER].sort().join('|')) {
    fail(`CATEGORY=cores ACTION=The active PROFILE.unlockedCores ∪ CORE_QUEUE set must be exactly ${ACTIVE_CORE_ORDER.join(', ')}.`);
  }
}

function projectCoreDetails(source, variant, english) {
  const statCards = source.export('src/upgrades.ts', 'STAT_CARDS');
  const projectileCard = source.export('src/upgrades.ts', 'PROJECTILE_CARD');
  const chaosCard = source.callStaticFunction(source.export('src/upgrades.ts', 'makeChaosCard'), ['gray']);
  const magnitudes = source.export('src/config.ts', 'CORE_TIER_MAGNITUDES');
  const profile = source.export('src/config.ts', 'PROFILE');
  const queue = source.export('src/contracts.ts', 'CORE_QUEUE');
  const buildEffects = source.export('src/upgrades.ts', 'BUILD_DEPENDENT_CORE_EFFECTS');
  const expectedBuildEffects = {
    'attack-range': { weapons: ['bolt', 'welder', 'press', 'acid', 'ricochet', 'dismantler'] },
    'projectile-speed': { weapons: ['bolt', 'tire', 'turbine', 'ricochet'] },
    area: { weapons: ['bolt', 'pulse', 'blades', 'press', 'tire', 'oil', 'acid', 'turbine'], mods: ['detonator-rig', 'piston-stompers'] },
    duration: { weapons: ['oil', 'acid', 'turbine'], mods: ['stun-bumper', 'coolant-burst'] },
    'projectile-count': { weapons: ['bolt', 'blades', 'tire', 'turbine'] },
  };
  if (JSON.stringify(buildEffects) !== JSON.stringify(expectedBuildEffects)) {
    fail(`VARIANT=${variant} CATEGORY=cores ACTION=The recognized BUILD_DEPENDENT_CORE_EFFECTS map drifted; update eligibility and affected-system copy before publishing.`);
  }
  const coreBalance = source.export('src/config.ts', 'CORE_BALANCE');
  const player = source.export('src/config.ts', 'PLAYER');
  const ratingUnits = source.export('src/config.ts', 'STAT_RATING_UNITS');
  const characterBalance = source.export('src/config.ts', 'CHARACTER_BALANCE');
  const expectedRegenTickS = 10;
  const expectedFieldRepairFraction = 0.01;
  if (
    coreBalance.cursedXpGainMultiplier !== 1.6
    || coreBalance.probabilityCaps?.critChance !== 1
    || coreBalance.probabilityCaps?.lifestealPercent !== 100
    || player.regenTickS !== expectedRegenTickS
    || player.lifestealCooldownS !== 1
    || ratingUnits.armorFullScale !== 1
    || characterBalance.fieldEngineer?.fieldRepairFraction !== expectedFieldRepairFraction
  ) {
    fail(`VARIANT=${variant} CATEGORY=cores ACTION=A recognized Core cap, conversion, or Field Engineer repair constant drifted; update sourced Core mechanics before publishing.`);
  }
  const activeCoreIds = [...profile.unlockedCores, ...queue.filter((id) => !profile.unlockedCores.includes(id))];
  assertCoreSourceShapes(source, activeCoreIds);
  const statIds = statCards.map((card) => card.id);
  const expectedStatIds = ACTIVE_CORE_ORDER.slice(0, 18);
  if (statIds.join('|') !== expectedStatIds.join('|')) {
    fail(`VARIANT=${variant} CATEGORY=cores ACTION=STAT_CARDS must contain the recognized 18 stat cards in canonical order.`);
  }
  if (projectileCard.id !== 'projectile-count' || projectileCard.title !== 'Ammo Feeder' || chaosCard.id !== 'chaos' || chaosCard.title !== 'Chaos Module') {
    fail(`VARIANT=${variant} CATEGORY=cores ACTION=Recognize the exact Ammo Feeder and Chaos Module AST records before projecting them.`);
  }
  for (const tier of CORE_TIER_ORDER) addEnglishCopy(english, `cores.tier.${tier}.name`, tier[0].toUpperCase() + tier.slice(1), variant);

  return ACTIVE_CORE_ORDER.map((coreId) => {
    let spec = CORE_DETAIL_SPECS[coreId];
    if (!spec || !CORE_BEHAVIOR_KINDS.has(spec.kind)) fail(`VARIANT=${variant} CORE=${coreId} ACTION=Use one recognized Core behavior kind.`);
    if (coreId === 'regen') {
      spec = {
        ...spec,
        formula: claim(`A tick occurs every ${player.regenTickS} seconds; HP/min = HP per tick × 60 ÷ ${player.regenTickS}.`, ref('src/config.ts', 'PLAYER.regenTickS'), ref('src/upgrades.ts', 'regenHpPerMinute'), ref('src/game.ts', 'Game.update')),
      };
    } else if (coreId === 'max-hp') {
      const repairPercent = characterBalance.fieldEngineer.fieldRepairFraction * 100;
      spec = {
        ...spec,
        edges: [claim(
          'Max HP (Hull Plates) Core upgrades do not trigger Field Engineer repair; all other successful Core installs and upgrades do.',
          ref('src/game.ts', 'Game.applyUpgrade'), ref('src/characters.ts', 'fieldRepairHp'), ref('src/config.ts', 'CHARACTER_BALANCE.fieldEngineer.fieldRepairFraction'),
        )],
      };
    }
    const statCard = statCards.find((card) => card.id === coreId);
    const card = coreId === 'projectile-count' ? projectileCard : coreId === 'chaos' ? chaosCard : statCard;
    const rawMagnitudes = coreId === 'chaos' ? null : magnitudes[coreId];
    if (!card || (coreId !== 'chaos' && (!Array.isArray(rawMagnitudes) || rawMagnitudes.length !== 5 || card.magnitudes.join('|') !== rawMagnitudes.join('|')))) {
      fail(`VARIANT=${variant} CORE=${coreId} ACTION=Resolve exactly five canonical magnitudes through CORE_TIER_MAGNITUDES and the recognized card declaration.`);
    }
    const tiers = CORE_TIER_ORDER.map((tier, index) => {
      const available = coreId !== 'projectile-count' || tier === 'purple' || tier === 'gold';
      const magnitude = coreId === 'chaos' ? null : rawMagnitudes[index];
      let effectText;
      if (coreId === 'chaos') {
        effectText = `Uses the selected eligible stat card’s ${tier[0].toUpperCase() + tier.slice(1)} magnitude.`;
      } else if (!available) {
        effectText = 'Not offered in ordinary drafts.';
      } else if (coreId === 'regen') {
        const hpPerMinute = (magnitude * 60) / player.regenTickS;
        effectText = `+${magnitude} HP per ${player.regenTickS} s tick (+${hpPerMinute} HP/min)`;
      } else {
        effectText = source.callStaticFunction(card.describe, [magnitude]);
      }
      const tierSource = coreId === 'chaos'
        ? [ref('src/upgrades.ts', 'makeChaosCard'), ref('src/upgrades.ts', 'RARITY_INDEX'), ref('src/upgrades.ts', 'STAT_CARDS')]
        : [ref('src/config.ts', `CORE_TIER_MAGNITUDES.${coreId}`), ref('src/upgrades.ts', coreId === 'projectile-count' ? 'PROJECTILE_CARD.magnitudes' : `STAT_CARDS.${coreId}.magnitudes`)];
      return {
        tier,
        name: { copyId: `cores.tier.${tier}.name` },
        available,
        magnitude,
        effect: addEnglishCopy(english, `cores.core.${coreId}.tier.${tier}.effect`, effectText, variant),
        magnitudeSources: tierSource,
        availabilitySources: coreId === 'projectile-count'
          ? [ref('src/upgrades.ts', 'rollUpgradeChoices.projectileTier'), ref('src/upgrades.ts', 'PROJECTILE_CARD')]
          : [ref('src/upgrades.ts', coreId === 'chaos' ? 'makeChaosCard' : `STAT_CARDS.${coreId}`)],
      };
    });
    const fields = {};
    for (const field of ['behavior', 'stacking', 'eligibility', 'consumers', 'formula']) {
      if (spec[field]) fields[field] = sourcedCoreCopy(english, variant, coreId, field, spec[field]);
    }
    fields.edgeNotes = spec.edges.map((edge, index) => sourcedCoreCopy(english, variant, coreId, `edge.${index + 1}`, edge));
    return {
      id: coreId,
      title: card.title,
      description: coreId === 'chaos' ? chaosCard.description : spec.behavior.text,
      detail: {
        behaviorKind: spec.kind,
        behaviorKindSources: spec.behavior.sources,
        tiers,
        ...fields,
      },
    };
  });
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

function configuredModelVisualAssets(source, modelKey) {
  if (!modelKey) return [];
  const fields = ['ref', 'sideProfileRef', 'backPaintRef', 'topPaintRef'];
  const roles = { ref: 'front', sideProfileRef: 'side', backPaintRef: 'back', topPaintRef: 'top' };
  return fields.flatMap((field) => {
    const asset = source.objectMember('src/models/registry.ts', 'VOXEL_MODELS', modelKey, field);
    return typeof asset === 'string'
      ? [{ asset, role: roles[field], source: sourceRef('src/models/registry.ts', `VOXEL_MODELS.${modelKey}.${field}`) }]
      : [];
  });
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
    if (catalog[id].includes('?')) {
      fail(`VARIANT=${variant} COPY_ID=${id} ACTION=Replace literal '?' corruption with valid Unicode Spanish copy.`);
    }
  }
  return Object.fromEntries(requiredCopyIds.map((id) => [id, catalog[id]]));
}

function collectCopyIds(value, output = new Set()) {
  if (!value || typeof value !== 'object') return output;
  if (!Array.isArray(value) && typeof value.copyId === 'string') output.add(value.copyId);
  for (const nested of Array.isArray(value) ? value : Object.values(value)) collectCopyIds(nested, output);
  return output;
}

const CHARACTER_STAT_PRESENTATION = {
  damage: ['Damage', 'multiplier', 'x'],
  attackSpeed: ['Attack speed', 'multiplier', 'x'],
  critChance: ['Critical chance', 'chance-fraction', '%'],
  critDamage: ['Critical damage bonus', 'fraction-percent', '% bonus'],
  moveSpeed: ['Move speed multiplier', 'multiplier', 'x'],
  attackRange: ['Attack range', 'multiplier', 'x'],
  pickupRange: ['Pickup range', 'world-units', 'world units'],
  projectileCount: ['Projectile count', 'flat', 'projectiles'],
  projectileSpeed: ['Projectile speed', 'multiplier', 'x'],
  area: ['Area size', 'multiplier', 'x'],
  armor: ['Armor', 'rating', 'rating'],
  regen: ['Regeneration', 'hp-per-tick', 'HP / 10 s tick'],
  luck: ['Luck', 'rating', 'rarity-weight rating'],
  cursedDifficulty: ['Cursed difficulty', 'fraction-percent', '%'],
  xpGain: ['XP gain', 'multiplier', 'x'],
  evasion: ['Evasion', 'rating', 'points'],
  thorns: ['Thorns', 'flat', 'contact damage'],
  lifesteal: ['Lifesteal chance', 'percentage-points', '%'],
  duration: ['Effect duration', 'multiplier', 'x'],
};

function playerStatKeys(source) {
  const record = source.module('src/stats.ts');
  const declaration = record.source.statements.find((statement) =>
    ts.isInterfaceDeclaration(statement) && statement.name.text === 'PlayerStats',
  );
  if (!declaration) fail('SOURCE=src/stats.ts:PlayerStats ACTION=Restore the canonical PlayerStats interface before syncing Characters.');
  const keys = declaration.members.map((member) => {
    if (!ts.isPropertySignature(member) || !member.name) fail('SOURCE=src/stats.ts:PlayerStats ACTION=Use required static property signatures for every comparison stat.');
    return keyText(member.name);
  });
  if (new Set(keys).size !== keys.length || keys.some((key) => !CHARACTER_STAT_PRESENTATION[key])) {
    fail(`SOURCE=src/stats.ts:PlayerStats ACTION=Define display semantics for the exact canonical stat keys (${keys.join(', ')}).`);
  }
  return keys;
}

function unwrapStaticExpression(node) {
  let current = node;
  while (current && (
    ts.isParenthesizedExpression(current)
    || ts.isAsExpression(current)
    || ts.isTypeAssertionExpression(current)
    || ts.isSatisfiesExpression(current)
    || ts.isNonNullExpression(current)
  )) current = current.expression;
  return current;
}

function literalObjectField(object, field, context) {
  const matches = object.properties.filter((property) =>
    ts.isPropertyAssignment(property) && keyText(property.name) === field,
  );
  if (matches.length !== 1) fail(`${context} ACTION=Declare exactly one literal '${field}' field.`);
  const value = unwrapStaticExpression(matches[0].initializer);
  if (!ts.isStringLiteral(value)) fail(`${context} ACTION=Use a string literal '${field}' field; computed visual declarations are unsupported.`);
  return value.text;
}

function characterStatIconDeclarations(source, variant) {
  source.assertSymbolFragments('src/characters.ts', 'characterStatRows', [
    "id: 'max-hp'", "icon: 'assets/2d/icon-card-max-hp.png'",
    "id: 'move-speed'", "icon: 'assets/2d/icon-stat-move-speed.png'",
  ]);
  return new Map([
    ['max-hp', 'assets/2d/icon-card-max-hp.png'],
    ['move-speed', 'assets/2d/icon-stat-move-speed.png'],
  ]);
}

function characterModuleIconDeclarations(source, variant, weaponIconImages) {
  const record = source.module('src/hud.ts');
  let method;
  const visitMethod = (node) => {
    if (ts.isMethodDeclaration(node) && node.name
      && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))
      && node.name.text === 'renderCharacterRoster') {
      if (method) fail(`VARIANT=${variant} SOURCE=src/hud.ts:renderCharacterRoster ACTION=Keep exactly one HUD Character roster method.`);
      method = node;
    }
    ts.forEachChild(node, visitMethod);
  };
  visitMethod(record.source);
  if (!method?.body) fail(`VARIANT=${variant} SOURCE=src/hud.ts:renderCharacterRoster ACTION=Restore the HUD Character roster method.`);
  const calls = [];
  const visitCall = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'rigTileHtml') {
      const object = unwrapStaticExpression(node.arguments[0]);
      if (object && ts.isObjectLiteralExpression(object)) {
        const cls = object.properties.find((property) => ts.isPropertyAssignment(property) && keyText(property.name) === 'cls');
        const clsValue = cls && unwrapStaticExpression(cls.initializer);
        if (clsValue && ts.isStringLiteral(clsValue) && clsValue.text === 'character-module-tile') calls.push(object);
      }
    }
    ts.forEachChild(node, visitCall);
  };
  visitCall(method.body);
  if (calls.length !== 3) fail(`VARIANT=${variant} SOURCE=src/hud.ts:renderCharacterRoster ACTION=Declare exactly signature, recommendation, and tradeoff Character module tiles.`);
  const sourceValue = (object, expectedLiteral, relationship) => {
    if (!object) fail(`VARIANT=${variant} MODULE=${relationship} ACTION=Declare one exact HUD module tile.`);
    const property = object.properties.find((item) => ts.isPropertyAssignment(item) && keyText(item.name) === 'src');
    if (!property) fail(`VARIANT=${variant} MODULE=${relationship} ACTION=Declare one exact HUD module src.`);
    const value = unwrapStaticExpression(property.initializer);
    if (!ts.isStringLiteral(value) || value.text !== expectedLiteral) fail(`VARIANT=${variant} MODULE=${relationship} ACTION=Keep the exact literal HUD Character module icon declaration.`);
    return value.text;
  };
  const sourceInitializer = (object) => {
    const property = object.properties.find((item) => ts.isPropertyAssignment(item) && keyText(item.name) === 'src');
    return property && unwrapStaticExpression(property.initializer);
  };
  const signatureCall = calls.find((object) => {
    const value = sourceInitializer(object);
    return value && ts.isStringLiteral(value) && value.text === 'assets/2d/icon-item-repair.png';
  });
  const recommendedCall = calls.find((object) => {
    const value = sourceInitializer(object);
    return value && ts.isIdentifier(value) && value.text === 'recommendedWeaponIcon';
  });
  const tradeoffCall = calls.find((object) => {
    const value = sourceInitializer(object);
    return value && ts.isStringLiteral(value) && value.text === 'assets/2d/icon-stat-damage.png';
  });
  const signature = sourceValue(signatureCall, 'assets/2d/icon-item-repair.png', 'signature');
  const recommendedProperty = recommendedCall?.properties.find((item) => ts.isPropertyAssignment(item) && keyText(item.name) === 'src');
  const recommendedValue = recommendedProperty && unwrapStaticExpression(recommendedProperty.initializer);
  if (!recommendedValue || !ts.isIdentifier(recommendedValue) || recommendedValue.text !== 'recommendedWeaponIcon') {
    fail(`VARIANT=${variant} MODULE=recommendedWeapon ACTION=Resolve the HUD module through recommendedWeaponIcon.`);
  }
  // The declaration is local to the roster method, so require its exact selected-ref source shape textually as well as the AST-bound tile identifier.
  const methodText = method.getText(record.source).replaceAll(/\s+/g, ' ');
  if (!methodText.includes('const recommendedWeaponIcon = WEAPON_ICON_IMAGES[selected.recommendedWeapon]')) {
    fail(`VARIANT=${variant} MODULE=recommendedWeapon ACTION=Keep the exact HUD WEAPON_ICON_IMAGES[selected.recommendedWeapon] declaration.`);
  }
  const recommendation = weaponIconImages.bolt;
  if (typeof recommendation !== 'string') fail(`VARIANT=${variant} MODULE=recommendedWeapon ACTION=Declare WEAPON_ICON_IMAGES.bolt.`);
  const tradeoff = sourceValue(tradeoffCall, 'assets/2d/icon-stat-damage.png', 'tradeoff');
  return {
    signature: {
      asset: signature,
      source: sourceRef('src/hud.ts', 'renderCharacterRoster.signature.rigTileHtml.src'),
    },
    recommendation,
    tradeoff: {
      asset: tradeoff,
      source: sourceRef('src/hud.ts', 'renderCharacterRoster.tradeoff.rigTileHtml.src'),
    },
  };
}

function projectCharacterDetails(source, variant, characters, weapons, weaponInfo, statIconImages, weaponIconImages, english) {
  const profile = source.export('src/config.ts', 'PROFILE');
  const player = source.export('src/config.ts', 'PLAYER');
  const balance = source.export('src/config.ts', 'CHARACTER_BALANCE');
  const defaultId = source.export('src/characters.ts', 'DEFAULT_CHARACTER_ID');
  const defaults = source.callStaticFunction(source.export('src/stats.ts', 'defaultStats'), []);
  const statKeys = playerStatKeys(source);
  const physicalIcons = characterStatIconDeclarations(source, variant);
  const legacyModuleIcons = variant === 'steam-demo'
    ? characterModuleIconDeclarations(source, variant, weaponIconImages)
    : null;
  const characterIds = Object.keys(characters);
  const expectedIds = variant === 'full-game'
    ? ['field-engineer', 'rack-hauler', 'overclocker']
    : ['field-engineer'];
  if (defaultId !== 'field-engineer' || characterIds.join('|') !== expectedIds.join('|')) {
    fail(`VARIANT=${variant} CATEGORY=characters ACTION=Publish the exact active Character registry order (${expectedIds.join(', ')}).`);
  }
  if (Object.keys(defaults).join('|') !== statKeys.join('|')) {
    fail(`VARIANT=${variant} CATEGORY=characters ACTION=defaultStats must resolve every PlayerStats key once and in canonical interface order.`);
  }
  const addCopy = (id, value) => { addEnglishCopy(english, id, value, variant); return { copyId: id }; };
  const sourced = (id, value, ...sources) => ({ copy: addCopy(id, value), sources });
  const registrySource = sourceRef('src/characters.ts', 'CHARACTER_REGISTRY');
  const profileSource = sourceRef('src/config.ts', 'PROFILE.unlockedCharacters');
  const result = new Map();
  for (const [id, character] of Object.entries(characters)) {
    if (character.id !== id || character.modelKey !== id || typeof character.portrait !== 'string') {
      fail(`VARIANT=${variant} CHARACTER=${id} ACTION=Resolve the exact registry identity, model key, and portrait.`);
    }
    if (!['default', 'contract'].includes(character.unlock?.kind)) fail(`VARIANT=${variant} CHARACTER=${id} ACTION=Resolve a supported unlock kind.`);
    if (character.unlock.kind === 'contract' && typeof character.unlock.contractId !== 'string') fail(`VARIANT=${variant} CHARACTER=${id} ACTION=Resolve the unlock contract.`);
    if (!weapons[character.recommendedWeapon]) fail(`VARIANT=${variant} CHARACTER=${id} ACTION=Recommended weapon must be active.`);
    if (Object.keys(character.stats).join('|') !== statKeys.join('|')) fail(`VARIANT=${variant} CHARACTER=${id} ACTION=Resolve every PlayerStats key in canonical order.`);
    const balanceKey = id.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    const characterBalance = balance[balanceKey];
    if (!characterBalance) fail(`VARIANT=${variant} CHARACTER=${id} ACTION=Resolve CHARACTER_BALANCE.${balanceKey}.`);
    const rows = [];
    const visual = (sourceAsset, relationship, source) => ({ assetRef: approvedAsset(variant, sourceAsset, `character.${id}`), relationship, source });
    const row = (rowId, label, value, baseline, kind, unit, icon, valueSources, baselineSources) => {
      if (!Number.isFinite(value) || !Number.isFinite(baseline)) fail(`VARIANT=${variant} CHARACTER=${id} STAT=${rowId} ACTION=Resolve finite comparison values.`);
      rows.push({ id: rowId, label: addCopy(`characters.${id}.stat.${rowId}.label`, label), value, baseline, delta: Number((value - baseline).toPrecision(12)), display: { kind, ...(unit ? { unit } : {}) }, visual: icon, valueSources, baselineSources });
    };
    row('physical-max-hp', 'Max HP', character.maxHp, player.maxHp, 'flat', 'HP', visual(physicalIcons.get('max-hp'), 'exact-physical-stat', sourceRef('src/characters.ts', 'characterStatRows.max-hp.icon')), [sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.maxHp`), sourceRef('src/config.ts', `CHARACTER_BALANCE.${balanceKey}.maxHp`)], [sourceRef('src/config.ts', 'PLAYER.maxHp')]);
    for (const key of statKeys) {
      const [label, kind, presentationUnit] = CHARACTER_STAT_PRESENTATION[key];
      const icon = statIconImages[key];
      if (typeof icon !== 'string') fail(`VARIANT=${variant} CHARACTER=${id} STAT=${key} ACTION=Resolve STAT_ICON_IMAGES.${key}.`);
      row(key.replaceAll(/([a-z])([A-Z])/g, '$1-$2').toLowerCase(), label, character.stats[key], defaults[key], kind, key === 'regen' ? `HP / ${player.regenTickS} s tick` : presentationUnit, visual(icon, 'exact-stat', sourceRef('src/hud.ts', `STAT_ICON_IMAGES.${key}`)), [sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.stats.${key}`), sourceRef(Object.prototype.hasOwnProperty.call(characterBalance, key) ? 'src/config.ts' : 'src/stats.ts', Object.prototype.hasOwnProperty.call(characterBalance, key) ? `CHARACTER_BALANCE.${balanceKey}.${key}` : `defaultStats.${key}`)], [sourceRef('src/stats.ts', `defaultStats.${key}`)]);
    }
    row('physical-move-speed', 'Physical move speed', character.moveSpeed, player.moveSpeed, 'world-units', 'world units / s', visual(physicalIcons.get('move-speed'), 'exact-physical-stat', sourceRef('src/characters.ts', 'characterStatRows.move-speed.icon')), [sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.moveSpeed`), sourceRef('src/config.ts', `CHARACTER_BALANCE.${balanceKey}.moveSpeed`)], [sourceRef('src/config.ts', 'PLAYER.moveSpeed')]);
    const signatureSource = sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.signature`);
    const tradeoffSource = sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.tradeoff`);
    const recommendedSource = sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.recommendedWeapon`);
    const recommendationTitleSource = sourceRef('src/config.ts', `WEAPON_INFO.${character.recommendedWeapon}.title`);
    const recommendationLabelSource = sourceRef('src/characters.ts', 'labelWeaponOptions');
    const signatureAsset = character.signature.icon ?? legacyModuleIcons?.signature.asset;
    const signatureVisualSource = character.signature.icon
      ? sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.signature.icon`)
      : legacyModuleIcons?.signature.source;
    const tradeoffAsset = character.tradeoffIcon ?? legacyModuleIcons?.tradeoff.asset;
    const tradeoffVisualSource = character.tradeoffIcon
      ? sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.tradeoffIcon`)
      : legacyModuleIcons?.tradeoff.source;
    const recommendationAsset = weaponIconImages[character.recommendedWeapon];
    const startingProfile = profile.unlockedCharacters.includes(id);
    const unlockText = character.unlock.kind === 'default'
      ? 'Available from the start.'
      : `Unlocked by completing the ${character.unlock.contractId} Contract.`;
    result.set(id, {
      identity: { registryId: id, modelKey: character.modelKey, registrySources: [registrySource, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.id`)], modelSources: [sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.modelKey`), sourceRef('src/models/registry.ts', `VOXEL_MODELS.${character.modelKey}`)] },
      availability: { registryActive: true, unlockKind: character.unlock.kind, startingProfile, summary: sourced(`characters.character.${id}.availability`, unlockText, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.unlock`), profileSource), registrySources: [registrySource], unlockSources: [sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.unlock`)], profileSources: [profileSource] },
      stats: rows,
      signature: {
        name: addCopy(`characters.character.${id}.signatureName`, character.signature.name),
        badge: addCopy(`characters.character.${id}.signatureBadge`, character.signature.badge),
        description: sourced(`characters.character.${id}.signatureDescription`, character.signature.description, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.signature.description`)),
        nameSources: [sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.signature.name`)],
        badgeSources: [sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.signature.badge`)],
        sources: [signatureSource, sourceRef('src/config.ts', `CHARACTER_BALANCE.${balanceKey}`)],
        visual: visual(signatureAsset, 'signature', signatureVisualSource),
      },
      tradeoff: { ...sourced(`characters.character.${id}.tradeoff`, character.tradeoff, tradeoffSource), visual: visual(tradeoffAsset, 'tradeoff', tradeoffVisualSource) },
      recommendation: { weaponId: character.recommendedWeapon, weaponName: { copyId: copyId('weapons', `weapon.${character.recommendedWeapon}`, 'name') }, guidance: sourced(`characters.character.${id}.recommendation`, `${weaponInfo[character.recommendedWeapon].title} is source-declared guidance and does not alter the draft pool.`, recommendationTitleSource, recommendedSource, recommendationLabelSource), labelOnly: true, altersDraftPool: false, sources: [recommendationTitleSource, recommendedSource, recommendationLabelSource], visual: visual(recommendationAsset, 'recommendedWeapon', sourceRef('src/hud.ts', `WEAPON_ICON_IMAGES.${character.recommendedWeapon}`)) },
    });
  }
  return result;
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
  const mods = source.export('src/mods.ts', 'MOD_REGISTRY');
  const modTierColors = source.export('src/mods.ts', 'TIER_COLORS');
  const characters = source.export('src/characters.ts', 'CHARACTER_REGISTRY');
  const fieldEngineerReferenceDeclaration = sourceText(definition.ref, 'docs/PROMPTS_IMAGENES.md');
  if (!/\*\*Refs runtime que deben viajar juntas:\*\*[^\n]*`ref-field-engineer-front-v1\.png`, `ref-field-engineer-side-v1\.png`,/u.test(fieldEngineerReferenceDeclaration)) {
    fail(`VARIANT=${variant} ASSET=assets/2d/ref-field-engineer-side-v1.png ACTION=Keep the exact selected-ref Field Engineer runtime-reference declaration in docs/PROMPTS_IMAGENES.md.`);
  }
  const enemyTypes = source.export(config, 'ENEMY_TYPES');
  const bossIndexes = new Set(source.export(config, 'BOSS_TYPE_INDEXES'));
  const player = source.export(config, 'PLAYER');
  const elites = source.export(config, 'ELITES');
  const gunner = source.export(config, 'GUNNER');
  const slagcaster = (() => {
    try { return source.export(config, 'SLAGCASTER'); } catch { return null; }
  })();
  const boss = source.export(config, 'BOSS');
  const maps = (() => {
    try {
      return source.export(config, 'MAPS');
    } catch (error) {
      if (!(error instanceof SyncError) || !error.message.includes('MAPS')) throw error;
      return [source.export('src/game.ts', 'SCRAPYARD_MAP')];
    }
  })();
  const megafactoryMap = maps.some((map) => map.id === 'megafactory')
    ? source.export(config, 'MEGAFACTORY_MAP')
    : null;
  const contracts = source.export('src/contracts.ts', 'ACTIVE_CONTRACTS');
  const achievements = variant === 'full-game'
    ? source.export('src/achievements.ts', 'ACHIEVEMENT_REGISTRY')
    : [];
  const finalBossIndex = (() => {
    try { return source.export(config, 'FINAL_BOSS_TYPE_INDEX'); } catch { return null; }
  })();
  const finalBoss = (() => {
    try { return source.export(config, 'FINAL_BOSS'); } catch { return null; }
  })();
  const visual = source.export(config, 'VISUAL');
  const scrapyardRuntime = variant === 'steam-demo'
    ? {
        arenaHalfSize: source.export(config, 'ARENA_HALF_SIZE'),
        arenaWallInset: source.export(config, 'ARENA_WALL_INSET'),
        playHalfSize: source.export(config, 'PLAY_HALF_SIZE'),
        wallModelKey: 'arena-wall-scrapyard',
        wallAsset: configuredModelRef(source, 'arena-wall-scrapyard'),
        sky: visual.sky,
        fade: visual.arenaWallFade,
      }
    : null;
  if (scrapyardRuntime && (
    scrapyardRuntime.arenaHalfSize !== 90
    || scrapyardRuntime.arenaWallInset !== 1
    || scrapyardRuntime.playHalfSize !== 89
    || scrapyardRuntime.wallAsset !== 'assets/2d/prop-arena-wall-front-v1.png'
    || scrapyardRuntime.sky?.enabled !== true
    || scrapyardRuntime.sky?.topColor !== 0x080a0f
    || scrapyardRuntime.sky?.horizonColor !== 0x24384a
    || scrapyardRuntime.fade?.opacity !== 0.32
    || scrapyardRuntime.fade?.startInside !== 7
    || scrapyardRuntime.fade?.fullOutside !== 3
  )) fail('VARIANT=steam-demo ENTRY=map.scrapyard ACTION=Scrapyard boundary, wall, sky, or fade constants drifted; update the sourced map projection deliberately.');
  const entries = [];
  const english = {};
  const cores = projectCoreDetails(source, variant, english);
  const characterDetails = projectCharacterDetails(source, variant, characters, weapons, weaponInfo, statIconImages, weaponIconImages, english);
  const modTiers = projectModTierManifest(variant, mods, modTierColors);
  const assetInventory = new Map();
  const add = (item) => {
    entries.push(item.entry);
    Object.assign(english, item.english);
  };
  const registerAsset = (entryId, sourceAsset, source, relationshipSource) => {
    const outputRef = approvedAsset(variant, sourceAsset, entryId);
    const current = assetInventory.get(sourceAsset) ?? { sourceRef: sourceAsset, outputRef, usedBy: [], source };
    if (!current.usedBy.includes(entryId)) current.usedBy.push(entryId);
    if (relationshipSource) {
      current.usageSources ??= [];
      const duplicate = current.usageSources.some((usage) => usage.entryId === entryId
        && usage.source.file === relationshipSource.file && usage.source.symbol === relationshipSource.symbol);
      if (!duplicate) current.usageSources.push({ entryId, source: relationshipSource });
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
    const id = `core.${core.id}`;
    const resolvedVisual = resolveCoreAsset(core.id, cardStatKeys, statIconImages, cardIconImages);
    const assets = resolvedVisual ? [resolvedVisual.asset] : [];
    if (resolvedVisual) registerAsset(id, resolvedVisual.asset, resolvedVisual.source);
    add(makeEntry({
      id,
      category: 'cores',
      name: core.title,
      description: core.description,
      facts: [fact('tierCount', CORE_TIER_ORDER.length, sourceRef('src/config.ts', 'CoreTierMagnitudes'))],
      core: core.detail,
      visual: visualFor(variant, id, assets),
      source: sourceRef('src/upgrades.ts', core.id === 'projectile-count' ? 'PROJECTILE_CARD' : core.id === 'chaos' ? 'makeChaosCard' : `STAT_CARDS.${core.id}`),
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
    const modelAssets = configuredModelVisualAssets(source, character.modelKey);
    const additionalViews = id === 'field-engineer'
      ? [{ asset: 'assets/2d/ref-field-engineer-side-v1.png', source: sourceRef('docs/PROMPTS_IMAGENES.md', 'Refs runtime que deben viajar juntas'), role: 'side' }]
      : [];
    const orderedModelAssets = id === 'field-engineer'
      ? [
          ...modelAssets.filter((item) => item.source.symbol.endsWith('.ref')),
          ...additionalViews,
          ...modelAssets.filter((item) => item.source.symbol.endsWith('.backPaintRef')),
          ...modelAssets.filter((item) => item.source.symbol.endsWith('.sideProfileRef')),
        ]
      : modelAssets;
    if (id === 'field-engineer') {
      const technical = orderedModelAssets.find((item) => item.source.symbol.endsWith('.sideProfileRef'));
      if (technical) technical.role = 'technical-side';
    }
    const assets = [...new Set([character.portrait, ...orderedModelAssets.map((item) => item.asset)].filter(Boolean))];
    const assetRoles = assets.map((asset) => orderedModelAssets.find((item) => item.asset === asset)?.role ?? 'portrait');
    for (const asset of assets) {
      const modelAsset = orderedModelAssets.find((item) => item.asset === asset);
      registerAsset(entryId, asset, modelAsset?.source ?? sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.portrait`));
    }
    const detail = characterDetails.get(id);
    if (!detail) fail(`VARIANT=${variant} ENTRY=${entryId} ACTION=Project typed Character comparison details.`);
    const nestedVisuals = [
      ...detail.stats.map((row) => row.visual),
      detail.signature.visual,
      detail.tradeoff.visual,
      detail.recommendation.visual,
    ].filter(Boolean);
    for (const nested of nestedVisuals) {
      const sourceAsset = nested.assetRef.replace(`assets/${variant}/`, '');
      registerAsset(entryId, sourceAsset, nested.source, nested.source);
    }
    add(makeEntry({
      id: entryId,
      category: 'characters',
      name: character.name,
      description: character.shortDescription,
      facts: [
        fact('modelKey', character.modelKey, sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}.modelKey`)),
        fact('visualReferences', orderedModelAssets.map((item) => ({
          asset: item.asset,
          role: item.role,
        })), sourceRef('src/models/registry.ts', `VOXEL_MODELS.${character.modelKey}`)),
      ],
      character: detail,
      visual: visualFor(variant, entryId, assets, assetRoles),
      source: sourceRef('src/characters.ts', `CHARACTER_REGISTRY.${id}`),
    }));
  }

  enemyTypes.forEach((enemy, index) => {
    const isBoss = enemy.isBoss === true || bossIndexes.has(index) || finalBossIndex === index;
    const runtimeBoss = bossIndexes.has(index);
    const category = isBoss ? 'bosses' : 'enemies';
    const entryId = `${isBoss ? 'boss' : 'enemy'}.${String(enemy.name).toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`;
    if (entries.some((entry) => entry.id === entryId)) return;
    const modelKey = explicitModelKey(enemy);
    const modelVisualAssets = (variant === 'steam-demo' && !isBoss) || enemy.name === 'Drone'
      ? configuredModelVisualAssets(source, modelKey)
      : (() => {
          const asset = configuredModelRef(source, modelKey);
          return asset ? [{ asset, source: sourceRef('src/models/registry.ts', `VOXEL_MODELS.${modelKey}.ref`) }] : [];
        })();
    const assets = modelVisualAssets.map((item) => item.asset);
    const modelKeySource = modelKey ? sourceRef(config, `ENEMY_TYPES[${index}].modelKey`) : null;
    for (const item of modelVisualAssets) registerAsset(entryId, item.asset, item.source, modelKeySource);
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
      if (finalBoss?.discharge?.projectileDamagePct === undefined) {
        fail(`VARIANT=${variant} ENTRY=${entryId} ACTION=Provide FINAL_BOSS.discharge.projectileDamagePct for the configured final boss.`);
      }
      combatFacts.push(fact('dischargeDamageMaxHpFraction', finalBoss.discharge.projectileDamagePct, sourceRef(config, 'FINAL_BOSS.discharge.projectileDamagePct')));
      const assemblyPhases = finalBoss.assembly?.typeIndexesByPhase;
      if (!Array.isArray(assemblyPhases) || assemblyPhases.length !== 3) {
        fail(`VARIANT=${variant} ENTRY=${entryId} ACTION=Resolve the Hazard Marshal progressive assembly roster.`);
      }
      const roster = assemblyPhases.map((phase) => [...new Set(phase.map((typeIndex) => {
        const type = enemyTypes[typeIndex];
        const model = type?.mapModelKeys?.megafactory;
        return model ? model.split('-').map((part) => part[0].toUpperCase() + part.slice(1)).join(' ') : type?.name;
      }).filter(Boolean))]);
      combatFacts.push(fact('progressiveAssemblyRoster', roster, sourceRef(config, 'FINAL_BOSS.assembly.typeIndexesByPhase')));
    }
    add(makeEntry({
      id: entryId,
      category,
      name: enemy.name,
      facts: [
        ...Object.entries(enemy)
          .filter(([key]) => !['isBoss', 'mapModelKeys'].includes(key))
          .map(([key, value]) => fact(key, value, sourceRef(config, `ENEMY_TYPES[${index}].${key}`))),
        ...combatFacts,
      ],
      visual: visualFor(variant, entryId, assets, modelVisualAssets.map((item) => item.role)),
      source: sourceRef(config, `ENEMY_TYPES[${index}]`),
    }));

    if (!isBoss && variant === 'full-game') {
      for (const [mapId, variantModelKey] of Object.entries(enemy.mapModelKeys ?? {})) {
        if (typeof variantModelKey !== 'string' || !/^[a-z0-9-]+$/.test(variantModelKey)) {
          fail(`VARIANT=${variant} ENTRY=${entryId} MAP=${mapId} ACTION=Declare a valid map-specific enemy model key.`);
        }
        const map = maps.find((candidate) => candidate.id === mapId);
        if (!map) fail(`VARIANT=${variant} ENTRY=${entryId} MAP=${mapId} ACTION=Map-specific enemy must target an active canonical map.`);
        const derivedEntryId = `enemy.${variantModelKey}`;
        const derivedName = variantModelKey.split('-').map((part) => part[0].toUpperCase() + part.slice(1)).join(' ');
        const relationshipSource = sourceRef(config, `ENEMY_TYPES[${index}].mapModelKeys.${mapId}`);
        const variantAssets = [
          ...configuredModelVisualAssets(source, variantModelKey).map((item) => variantModelKey === 'slagcaster' ? { ...item, role: `deployed-${item.role}` } : item),
          ...(variantModelKey === 'slagcaster' ? configuredModelVisualAssets(source, 'slagcaster-closed').map((item) => ({ ...item, role: `closed-${item.role}` })) : []),
        ];
        if (variantAssets.length === 0 || variantAssets[0].source.symbol !== `VOXEL_MODELS.${variantModelKey}.ref`) {
          fail(`VARIANT=${variant} ENTRY=${derivedEntryId} ACTION=Map-specific enemy must declare a canonical front ref.`);
        }
        if (variantModelKey === 'slagcaster' && (!slagcaster || variantAssets.length !== 6)) {
          fail(`VARIANT=${variant} ENTRY=${derivedEntryId} ACTION=Slagcaster requires SLAGCASTER behavior and six committed runtime views.`);
        }
        for (const item of variantAssets) registerAsset(derivedEntryId, item.asset, item.source, relationshipSource);
        const derivedCombatFacts = combatFacts.map((item) => ({ ...item }));
        const mapNameCopy = addEnglishCopy(english, copyId('maps', `map.${mapId}`, 'name'), map.title, variant);
        const derivedFacts = [
          fact('gameplayIdentity', addEnglishCopy(english, copyId('enemies', entryId, 'name'), enemy.name, variant), sourceRef(config, `ENEMY_TYPES[${index}].name`)),
          fact('mapName', mapNameCopy, sourceRef(config, 'MAPS[1].title')),
          fact('modelKey', variantModelKey, relationshipSource),
          ...Object.entries(enemy)
            .filter(([key]) => !['name', 'modelKey', 'mapModelKeys', 'isBoss'].includes(key))
            .map(([key, value]) => fact(key, value, sourceRef(config, `ENEMY_TYPES[${index}].${key}`))),
          ...derivedCombatFacts,
          ...(variantModelKey === 'slagcaster'
            ? Object.entries(slagcaster)
                .filter(([key]) => !['muzzle', 'cannonGeometry', 'transform'].includes(key))
                .map(([key, value]) => fact(`slagcaster.${key}`, value, sourceRef(config, `SLAGCASTER.${key}`)))
            : []),
        ];
        add(makeEntry({
          id: derivedEntryId,
          category: 'enemies',
          name: derivedName,
          facts: derivedFacts,
          visual: visualFor(variant, derivedEntryId, variantAssets.map((item) => item.asset), variantAssets.map((item) => item.role)),
          provisional: false,
          source: relationshipSource,
        }));
      }
    }
  });

  for (const map of maps) {
    const entryId = `map.${map.id}`;
    const resolvedVisual = map.id === 'scrapyard' && visual?.ground?.aiTextureUrl
      ? { asset: visual.ground.aiTextureUrl, source: sourceRef(config, 'VISUAL.ground.aiTextureUrl') }
      : map.id === 'megafactory' && megafactoryMap?.aiTextureUrl
        ? { asset: megafactoryMap.aiTextureUrl, source: sourceRef(config, 'MEGAFACTORY_MAP.aiTextureUrl') }
        : null;
    const wallVisual = map.id === 'scrapyard' && scrapyardRuntime
      ? { asset: scrapyardRuntime.wallAsset, source: sourceRef('src/models/registry.ts', 'VOXEL_MODELS.arena-wall-scrapyard.ref') }
      : null;
    const assets = [resolvedVisual?.asset, wallVisual?.asset].filter(Boolean);
    if (resolvedVisual) registerAsset(entryId, resolvedVisual.asset, resolvedVisual.source);
    if (wallVisual) registerAsset(entryId, wallVisual.asset, wallVisual.source);
    const scrapyardFacts = map.id === 'scrapyard' && scrapyardRuntime
      ? [
          fact('arenaHalfSize', scrapyardRuntime.arenaHalfSize, sourceRef(config, 'ARENA_HALF_SIZE')),
          fact('arenaWallInset', scrapyardRuntime.arenaWallInset, sourceRef(config, 'ARENA_WALL_INSET')),
          fact('playHalfSize', scrapyardRuntime.playHalfSize, sourceRef(config, 'PLAY_HALF_SIZE')),
          fact('arenaWallModelKey', scrapyardRuntime.wallModelKey, sourceRef('src/models/registry.ts', 'VOXEL_MODELS.arena-wall-scrapyard')),
          fact('skyEnabled', scrapyardRuntime.sky.enabled, sourceRef(config, 'VISUAL.sky.enabled')),
          fact('skyTopColor', scrapyardRuntime.sky.topColor, sourceRef(config, 'VISUAL.sky.topColor')),
          fact('skyHorizonColor', scrapyardRuntime.sky.horizonColor, sourceRef(config, 'VISUAL.sky.horizonColor')),
          fact('arenaWallFadeOpacity', scrapyardRuntime.fade.opacity, sourceRef(config, 'VISUAL.arenaWallFade.opacity')),
          fact('arenaWallFadeStartInside', scrapyardRuntime.fade.startInside, sourceRef(config, 'VISUAL.arenaWallFade.startInside')),
          fact('arenaWallFadeFullOutside', scrapyardRuntime.fade.fullOutside, sourceRef(config, 'VISUAL.arenaWallFade.fullOutside')),
        ]
      : [];
    add(makeEntry({
      id: entryId,
      category: 'maps',
      name: map.title,
      facts: [...Object.entries(map)
        .filter(([key]) => !['id', 'title'].includes(key))
        .map(([key, value]) => fact(key, value, sourceRef(map.id === 'scrapyard' && maps.length === 1 ? 'src/game.ts' : config, `${map.id}.${key}`))), ...scrapyardFacts],
      visual: visualFor(variant, entryId, assets, [resolvedVisual && 'ground-texture', wallVisual && 'arena-wall'].filter(Boolean)),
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

  for (const achievement of achievements) {
    const entryId = `achievement.${achievement.id.replace(/^ach_/, '').replaceAll('_', '-')}`;
    const iconRefs = [achievement.iconRefs.achieved, achievement.iconRefs.locked];
    registerAsset(entryId, iconRefs[0], sourceRef('src/achievements.ts', `ACHIEVEMENT_REGISTRY.${achievement.id}.iconRefs.achieved`));
    registerAsset(entryId, iconRefs[1], sourceRef('src/achievements.ts', `ACHIEVEMENT_REGISTRY.${achievement.id}.iconRefs.locked`));
    const thumbnailRef = `assets/${variant}/thumbnails/achievements/${achievement.id.replace(/^ach_/, '').replaceAll('_', '-')}.webp`;
    const thumbnailSource = sourceRef('src/achievements.ts', `ACHIEVEMENT_REGISTRY.${achievement.id}.iconRefs.achieved`);
    assetInventory.set(`thumbnail:${iconRefs[0]}`, {
      sourceRef: iconRefs[0],
      outputRef: thumbnailRef,
      usedBy: [entryId],
      source: thumbnailSource,
      derivative: {
        sourceOutputRef: approvedAsset(variant, iconRefs[0], entryId),
        width: 320,
        height: 320,
        format: 'webp',
        quality: 82,
        effort: 6,
      },
    });
    const projected = makeEntry({
      id: entryId,
      category: 'achievements',
      name: achievement.displayName,
      description: achievement.steamDescription,
      facts: [
        fact('steamApiName', achievement.steamApiName, sourceRef('src/achievements.ts', `ACHIEVEMENT_REGISTRY.${achievement.id}.steamApiName`)),
        fact('hidden', achievement.hidden, sourceRef('src/achievements.ts', `ACHIEVEMENT_REGISTRY.${achievement.id}.hidden`)),
        fact('iconStates', { achieved: achievement.iconRefs.achieved, locked: achievement.iconRefs.locked }, sourceRef('src/achievements.ts', `ACHIEVEMENT_REGISTRY.${achievement.id}.iconRefs`)),
      ],
      visual: visualFor(variant, entryId, iconRefs, ['achieved', 'locked']),
      source: sourceRef('src/achievements.ts', `ACHIEVEMENT_REGISTRY.${achievement.id}`),
    });
    projected.entry.visual.thumbnailRef = thumbnailRef;
    add(projected);
  }

  entries.sort((left, right) => {
    const categoryOrder = left.category.localeCompare(right.category);
    if (categoryOrder) return categoryOrder;
    if (variant === 'full-game' && left.category === 'enemies') return fullGameEnemyOrder.indexOf(left.id) - fullGameEnemyOrder.indexOf(right.id);
    if (left.category === 'characters') {
      const order = ['character.field-engineer', 'character.rack-hauler', 'character.overclocker'];
      return order.indexOf(left.id) - order.indexOf(right.id);
    }
    return left.id.localeCompare(right.id);
  });
  const requiredCopyIds = Object.keys(english).sort();
  const spanish = includeTranslations
    ? importTranslations(variant, requiredCopyIds)
    : Object.fromEntries(requiredCopyIds.map((id) => [id, ''])) ;
  return {
    manifest: {
      schemaVersion: 1,
      variant,
      variantLabel: definition.label,
      gameVersion: sourceGameVersion(definition.ref),
      gameVersionSource: sourceRef('package.json', 'version'),
      sourceBuildVersion: sourceBuildVersion(definition.ref),
      sourceRef: definition.ref,
      entries,
      modTiers,
      copy: { en: english },
      assetInventory: [...assetInventory.values()].sort((left, right) => left.sourceRef.localeCompare(right.sourceRef) || left.outputRef.localeCompare(right.outputRef)),
    },
    spanish: { schemaVersion: 1, variant, locale: 'es', copy: spanish },
  };
}

function validateProjectedVariant(variant, manifest, spanish) {
  if (manifest.schemaVersion !== 1 || manifest.variant !== variant
    || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.gameVersion)
    || manifest.gameVersionSource?.file !== 'package.json' || manifest.gameVersionSource?.symbol !== 'version'
    || !/^git:[0-9a-f]{40}$/.test(manifest.sourceBuildVersion)) {
    fail(`VARIANT=${variant} ACTION=Repair required manifest identity, canonical game version, and exact git source build version.`);
  }
  if (
    manifest.modTiers?.registrySource?.file !== 'src/mods.ts'
    || manifest.modTiers.registrySource.symbol !== 'MOD_REGISTRY'
    || !Array.isArray(manifest.modTiers.entries)
    || manifest.modTiers.entries.length !== 17
    || !Array.isArray(manifest.modTiers.palette)
    || manifest.modTiers.palette.length !== MOD_TIER_ORDER.length
  ) {
    fail(`VARIANT=${variant} ACTION=Publish the exact source-projected Mod registry and tier palette metadata.`);
  }
  manifest.modTiers.palette.forEach((item, index) => {
    const tier = MOD_TIER_ORDER[index];
    if (
      item?.tier !== tier
      || item.color !== EXPECTED_MOD_TIER_COLORS[tier]
      || !/^#[0-9a-f]{6}$/.test(item.color ?? '')
      || item.source?.file !== 'src/mods.ts'
      || item.source?.symbol !== `TIER_COLORS.${tier}`
    ) {
      fail(`VARIANT=${variant} TIER=${tier} ACTION=Keep the canonical ordered Mod tier color and exact TIER_COLORS provenance.`);
    }
  });
  const projectedMods = new Map();
  const projectedDistribution = Object.fromEntries(MOD_TIER_ORDER.map((tier) => [tier, 0]));
  for (const item of manifest.modTiers.entries) {
    if (
      typeof item?.id !== 'string'
      || projectedMods.has(item.id)
      || !MOD_TIER_ORDER.includes(item.tier)
      || item.source?.file !== 'src/mods.ts'
      || item.source?.symbol !== `MOD_REGISTRY.${item.id}.tier`
    ) {
      fail(`VARIANT=${variant} MOD=${item?.id} ACTION=Keep one valid source-projected Mod tier registry record.`);
    }
    projectedMods.set(item.id, item.tier);
    projectedDistribution[item.tier] += 1;
  }
  if (MOD_TIER_ORDER.some((tier) => projectedDistribution[tier] !== EXPECTED_MOD_TIER_DISTRIBUTION[tier])) {
    fail(`VARIANT=${variant} ACTION=Keep the canonical source-projected Mod tier distribution.`);
  }
  const manifestMods = manifest.entries.filter((entry) => entry.category === 'mods');
  if (manifestMods.length !== projectedMods.size) fail(`VARIANT=${variant} ACTION=Publish exactly the source-projected Mod set.`);
  for (const entry of manifestMods) {
    const modId = entry.id.replace(/^mod\./, '');
    const tierFacts = entry.facts.filter((item) => item.key === 'tier');
    if (
      !projectedMods.has(modId)
      || tierFacts.length !== 1
      || tierFacts[0].value !== projectedMods.get(modId)
      || tierFacts[0].source?.file !== 'src/mods.ts'
      || tierFacts[0].source?.symbol !== `MOD_REGISTRY.${modId}.tier`
    ) {
      fail(`VARIANT=${variant} ENTRY=${entry.id} ACTION=Publish exactly one canonical source-projected Mod tier fact.`);
    }
  }
  const ids = new Set();
  const copyIds = new Set();
  const requiredCategories = new Set(categories);
  if (variant === 'steam-demo') requiredCategories.delete('achievements');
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
    for (const id of collectCopyIds(entry)) {
      if (typeof manifest.copy.en[id] !== 'string' || typeof spanish.copy[id] !== 'string' || spanish.copy[id].trim() === '') {
        fail(`VARIANT=${variant} COPY_ID=${id} ACTION=Resolve every nested public copy value in English and Spanish.`);
      }
    }
  }
  const coreEntries = manifest.entries.filter((entry) => entry.category === 'cores');
  if (coreEntries.length !== 20 || coreEntries.map((entry) => entry.id.replace(/^core\./, '')).sort().join('|') !== [...ACTIVE_CORE_ORDER].sort().join('|')) {
    fail(`VARIANT=${variant} CATEGORY=cores ACTION=Publish exactly the 20 active Cores from PROFILE.unlockedCores ∪ CORE_QUEUE.`);
  }
  if (requiredCategories.size > 0) fail(`VARIANT=${variant} CATEGORY=${[...requiredCategories].join(',')} ACTION=Project every v1 active-content category before publishing.`);
  const outputRefs = new Set(manifest.assetInventory.map((asset) => asset.outputRef));
  for (const entry of manifest.entries) for (const asset of entry.visual.assetRefs) {
    if (!outputRefs.has(asset)) fail(`VARIANT=${variant} ENTRY=${entry.id} ASSET=${asset} ACTION=Include the approved asset in this selected variant inventory.`);
  }
  for (const entry of manifest.entries.filter((item) => item.category === 'achievements')) {
    if (!entry.visual.thumbnailRef || !outputRefs.has(entry.visual.thumbnailRef)) {
      fail(`VARIANT=${variant} ENTRY=${entry.id} ACTION=Inventory its deterministic achieved-state catalogue thumbnail.`);
    }
  }
}

async function stageOutputs(variant, manifest, spanish) {
  const stage = join(projectRoot, '.sync-stage', variant);
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(join(stage, 'content'), { recursive: true });
  for (const asset of manifest.assetInventory.filter((item) => !item.derivative)) {
    const sourceRelative = asset.sourceRef;
    const destination = join(stage, asset.outputRef);
    try {
      const resolved = selectedAsset(variants[variant].ref, sourceRelative, variant);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, resolved.buffer);
      asset.sourceOrigin = resolved.origin;
      asset.sha256 = resolved.sha256;
    } catch (error) {
      rmSync(stage, { recursive: true, force: true });
      fail(`VARIANT=${variant} ENTRY=${asset.usedBy[0]} ASSET=${sourceRelative} ACTION=Provide the exact selected-variant game asset at this declared public path, fix its source reference/path, or remove the stale reference from canonical active content. Details: ${error.message}`);
    }
  }
  for (const asset of manifest.assetInventory.filter((item) => item.derivative)) {
    const source = join(stage, asset.derivative.sourceOutputRef);
    const destination = join(stage, asset.outputRef);
    if (!existsSync(source)) fail(`VARIANT=${variant} ASSET=${asset.outputRef} ACTION=Generate derivatives only from an inventoried staged source asset.`);
    const output = await sharp(source, { failOn: 'error' })
      .resize(asset.derivative.width, asset.derivative.height, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        withoutEnlargement: true,
      })
      .webp({ quality: asset.derivative.quality, effort: asset.derivative.effort, smartSubsample: false })
      .toBuffer({ resolveWithObject: true });
    if (output.info.format !== asset.derivative.format || output.info.width !== asset.derivative.width || output.info.height !== asset.derivative.height) {
      fail(`VARIANT=${variant} ASSET=${asset.outputRef} ACTION=Keep deterministic ${asset.derivative.width}x${asset.derivative.height} ${asset.derivative.format} thumbnail output.`);
    }
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, output.data);
    const sourceAsset = manifest.assetInventory.find((item) => item.outputRef === asset.derivative.sourceOutputRef && !item.derivative);
    asset.sourceOrigin = `derived:sharp:${sharp.versions.sharp}:${asset.derivative.width}x${asset.derivative.height}:${sourceAsset?.sourceOrigin}`;
    asset.sha256 = createHash('sha256').update(output.data).digest('hex');
  }
  assertNoNonFiniteNumbers(manifest);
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

function filesBelow(directory, prefix = '') {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    const absolute = join(directory, entry.name);
    return entry.isDirectory() ? filesBelow(absolute, relative) : [relative];
  }).sort();
}

function verifyStage(variant, stage) {
  const publicRoot = join(projectRoot, 'public');
  for (const file of [`${variant}.json`, `${variant}.es.json`]) {
    const staged = readFileSync(join(stage, 'content', file));
    const published = join(publicRoot, 'content', file);
    if (!existsSync(published) || !staged.equals(readFileSync(published))) {
      fail(`VARIANT=${variant} FILE=public/content/${file} ACTION=Run npm run sync; the published snapshot differs from the exact source projection.`);
    }
  }
  const stagedRoot = join(stage, 'assets', variant);
  const publishedRoot = join(publicRoot, 'assets', variant);
  const stagedFiles = filesBelow(stagedRoot);
  const publishedFiles = filesBelow(publishedRoot);
  if (stagedFiles.join('|') !== publishedFiles.join('|')) {
    fail(`VARIANT=${variant} ACTION=Run npm run sync; generated assets contain missing, stale, or uninventoried files.`);
  }
  for (const file of stagedFiles) {
    const staged = readFileSync(join(stagedRoot, file));
    const published = join(publishedRoot, file);
    if (!statSync(published).isFile() || !staged.equals(readFileSync(published))) {
      fail(`VARIANT=${variant} ASSET=${file} ACTION=Run npm run sync; generated asset bytes differ from the exact immutable source projection.`);
    }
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

async function main() {
  const selected = selectedVariants();
  if (!existsSync(join(sourceRepository, '.git'))) fail(`The source repository is unavailable: ${sourceRepository}`);
  const printed = process.argv.includes('--print-copy-ids');
  const checking = process.argv.includes('--check');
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
    assertNoNonFiniteNumbers(result.manifest);
    validateProjectedVariant(variant, result.manifest, result.spanish);
    results.push([variant, result]);
  }
  if (printed) return;
  if (checking) {
    for (const [variant, result] of results) verifyStage(variant, await stageOutputs(variant, result.manifest, result.spanish));
    console.log(`Verified ${results.map(([variant]) => variant).join(' and ')} against exact immutable source projections.`);
    return;
  }
  for (const [variant, result] of results) publishStage(variant, await stageOutputs(variant, result.manifest, result.spanish));
  for (const [variant, result] of results) {
    console.log(`Synced ${variant}: ${result.manifest.entries.length} active entries, ${result.manifest.assetInventory.length} approved assets, game ${result.manifest.gameVersion}, ${result.manifest.sourceBuildVersion}.`);
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
