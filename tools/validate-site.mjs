import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import sharp from 'sharp';
import ts from 'typescript';
import { sitesWorkerSource } from './sites-worker-source.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const expectedSourceRefs = {
  'steam-demo': process.env.VOLTSWARM_STEAM_DEMO_REF ?? 'd55e2499d8071574629346472c02c3d7b6782566',
  'full-game': process.env.VOLTSWARM_FULL_GAME_REF ?? '604f3fc0fa0dc7ac43812a58393a29a50c8d9977',
};
for (const [variant, ref] of Object.entries(expectedSourceRefs)) {
  if (!/^[0-9a-f]{40}$/.test(ref)) fail(`${variant}: expected source ref must be a full lowercase 40-character Git commit SHA.`);
}
const dist = join(root, 'dist');
const staticDist = join(dist, 'client');
const workerPath = join(dist, 'server', 'index.js');
const canonicalNumericFormats = JSON.parse(readFileSync(join(root, 'content', 'numeric-format-contract.json'), 'utf8'));

function fail(message) { throw new Error(message); }

function validateRoutingControlFileAbsence() {
  const forbiddenNames = new Set(['_redirects', '_routes.json', '_worker.js']);
  const locations = [
    { directory: root, recursive: false },
    { directory: join(root, 'public'), recursive: true },
    { directory: dist, recursive: true },
  ];
  const forbiddenFiles = locations.flatMap(({ directory, recursive }) => {
    if (!existsSync(directory)) return [];
    const files = recursive ? allFiles(directory) : readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(directory, entry.name));
    return files.filter((file) => forbiddenNames.has(file.split(/[\\/]/).at(-1)));
  });
  if (forbiddenFiles.length) {
    const displayPaths = [...new Set(forbiddenFiles.map((file) => relative(root, file).replaceAll('\\', '/')))];
    fail(`Conflicting static routing control files must be absent from source and the Sites build: ${displayPaths.join(', ')}.`);
  }
}

async function validateCanonicalRoutingModel(routingSource) {
  const compiled = ts.transpileModule(routingSource, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  }).outputText;
  const routing = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
  const canonicalDetail = '/?route=%2Ffull-game%2Fcharacters%2Fcharacter.rack-hauler&lang=es&view=table&q=rack+hauler';
  const detailRoute = {
    variant: 'full-game', locale: 'es', category: 'characters', entryId: 'character.rack-hauler', view: 'table', query: 'rack hauler',
  };
  if (routing.canonicalWikiHref(detailRoute) !== canonicalDetail) {
    fail('Canonical Wiki URLs must request root and order route, lang, view, and q deterministically.');
  }
  const preferred = routing.parseRouteLocation('/steam-demo/maps', `?route=%2Ffull-game%2Fcharacters%2Fcharacter.rack-hauler&lang=es&view=table&q=rack+hauler`);
  if (routing.canonicalWikiHref(preferred.route) !== canonicalDetail || preferred.source !== 'query') {
    fail('Validated route query state must take precedence over the physical pathname.');
  }
  const legacy = routing.parseRouteLocation('/steam-demo/achievements', '?lang=es');
  if (legacy.source !== 'pathname' || routing.canonicalWikiHref(legacy.route) !== '/?route=%2Fsteam-demo%2Fachievements&lang=es') {
    fail('A valid legacy physical route must normalize to the root-query reload model.');
  }
  const invalidOnLegacyPath = routing.parseRouteLocation('/steam-demo/maps', '?route=https%3A%2F%2Fattacker.example%2F&lang=es');
  if (invalidOnLegacyPath.source !== 'default' || routing.canonicalWikiHref(invalidOnLegacyPath.route) !== '/?route=%2Ffull-game&lang=es') {
    fail('An explicitly invalid route query must fail safely to the default instead of trusting the physical pathname.');
  }
  const unsafeRoutes = [
    '//attacker.example/', 'https://attacker.example/', '/full-game//characters', '/full-game/characters/entry/extra',
    '/full-game/unknown', '/full-game/characters/../maps', '/full-game/characters/bad\\id', '/full-game/characters/bad?view=table',
    '/full-game/characters/%2F%2Fattacker.example', `/full-game/characters/bad${String.fromCharCode(0)}id`,
  ];
  for (const unsafeRoute of unsafeRoutes) {
    if (routing.parseLogicalRoute(unsafeRoute) !== null) fail(`Unsafe logical route was accepted: ${JSON.stringify(unsafeRoute)}.`);
  }
  const normalized = routing.parseRouteLocation('/', '?route=%2Ffull-game%2Fcharacters%2Fcharacter.rack-hauler%2F&lang=es&lang=en&view=table&view=cards&q=%20rack%20');
  if (routing.canonicalWikiHref(normalized.route) !== '/?route=%2Ffull-game%2Fcharacters%2Fcharacter.rack-hauler&lang=es&view=table&q=rack') {
    fail('Duplicate and non-canonical query state must collapse deterministically.');
  }
  const knownEntries = [
    { id: 'character.rack-hauler', category: 'characters' },
    { id: 'map.scrapyard', category: 'maps' },
  ];
  const unknownEntryCases = [
    {
      input: '/?route=%2Ffull-game%2Fcharacters%2Fcharacter.not-published',
      expected: '/?route=%2Ffull-game%2Fcharacters',
    },
    {
      input: '/?route=%2Fsteam-demo%2Fmaps%2Fmap.not-published&lang=es&view=table&q=mapa',
      expected: '/?route=%2Fsteam-demo%2Fmaps&lang=es&view=table&q=mapa',
    },
  ];
  for (const { input, expected } of unknownEntryCases) {
    const inputUrl = new URL(input, 'https://wiki.example');
    const unresolved = routing.parseRouteLocation(inputUrl.pathname, inputUrl.search).route;
    const resolved = routing.normalizeResolvedRoute(unresolved, knownEntries);
    if (resolved.entryId !== undefined || routing.canonicalWikiHref(resolved) !== expected) {
      fail(`A well-formed unknown entry ID must normalize to its selected category catalogue: ${input}.`);
    }
  }
  const knownDetail = routing.parseRouteLocation('/', '?route=%2Ffull-game%2Fcharacters%2Fcharacter.rack-hauler').route;
  if (routing.normalizeResolvedRoute(knownDetail, knownEntries) !== knownDetail) {
    fail('Manifest resolution must preserve a known detail route exactly.');
  }
}

async function validateAchievementPresentationModel(presentationSource) {
  const compiled = ts.transpileModule(presentationSource, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  }).outputText;
  const presentation = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
  const requirement = 'SENTINEL unlock requirement';
  const achievement = presentation.achievementPresentation('achievements', requirement);
  const expected = {
    cardDescription: requirement,
    tableRequirement: requirement,
    detailRequirement: requirement,
    showDetailSummary: false,
  };
  if (JSON.stringify(achievement) !== JSON.stringify(expected)) {
    fail('Achievement presentation must project the canonical unlock requirement once to every public surface and suppress internal detail metadata.');
  }
  if (presentation.achievementPresentation('weapons', '') !== null) {
    fail('Achievement presentation rules must not affect non-achievement categories.');
  }
  let rejectedEmptyRequirement = false;
  try { presentation.achievementPresentation('achievements', '   '); } catch { rejectedEmptyRequirement = true; }
  if (!rejectedEmptyRequirement) fail('Achievement presentation must reject an empty unlock requirement.');
  for (const internalRequirement of [
    'achievement.full-capacity',
    'achievements.achievement.full-capacity.description',
    'steamApiName',
    'ACH_FULL_CAPACITY',
    'src/achievements.ts · ACHIEVEMENT_REGISTRY.full_capacity',
    'https://internal.example/achievement/full-capacity',
  ]) {
    let rejected = false;
    try { presentation.achievementPresentation('achievements', internalRequirement); } catch { rejected = true; }
    if (!rejected) fail(`Achievement presentation accepted internal identifier or source location: ${internalRequirement}.`);
  }
  const facts = [{ key: 'steamApiName' }, { key: 'hidden' }, { key: 'publicValue' }];
  if (presentation.publicFactsForCategory('achievements', facts, new Set()).length !== 0) {
    fail('Achievement presentation must suppress every internal fact regardless of localization state.');
  }
  const publicWeaponFacts = presentation.publicFactsForCategory('weapons', facts, new Set(['hidden']));
  if (publicWeaponFacts.map((fact) => fact.key).join('|') !== 'steamApiName|publicValue') {
    fail('Non-achievement fact filtering must preserve its existing hidden-key behavior.');
  }
}

async function validateSitesWorkerBehavior(workerSource) {
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(workerSource).toString('base64')}`;
  const worker = (await import(moduleUrl)).default;

  const exercise = async ({ method = 'GET', pathname, search = '', responses }) => {
    const requests = [];
    const queuedResponses = [...responses];
    const request = new Request(`https://wiki.example${pathname}${search}`, { method });
    const response = await worker.fetch(request, {
      ASSETS: {
        async fetch(assetRequest) {
          requests.push(assetRequest);
          const nextResponse = queuedResponses.shift();
          if (!nextResponse) fail(`Sites Worker made an unexpected ASSETS request for ${pathname}.`);
          return nextResponse;
        },
      },
    });
    if (queuedResponses.length) fail(`Sites Worker skipped ${queuedResponses.length} expected ASSETS request(s) for ${pathname}.`);
    return { request, requests, response };
  };

  const existingAsset = await exercise({
    pathname: '/assets/app.js', search: '?v=7', responses: [new Response('asset', { status: 200 })],
  });
  if (existingAsset.response.status !== 200 || await existingAsset.response.text() !== 'asset' || existingAsset.requests.length !== 1) {
    fail('Sites Worker must preserve successful static asset responses.');
  }

  const redirectedRoute = await exercise({
    pathname: '/full-game/characters', search: '?locale=es', responses: [
      new Response(null, { status: 307, headers: { location: '/' } }),
      new Response('wiki shell', { status: 200, headers: { 'content-type': 'text/html' } }),
    ],
  });
  const redirectedFallbackUrl = new URL(redirectedRoute.requests[1].url);
  if (redirectedRoute.response.status !== 200 || await redirectedRoute.response.text() !== 'wiki shell'
    || redirectedRoute.request.url !== 'https://wiki.example/full-game/characters?locale=es'
    || redirectedFallbackUrl.pathname !== '/index.html' || redirectedFallbackUrl.search !== '') {
    fail('Sites Worker must serve the SPA shell for deep-route ASSETS redirects without changing the browser URL.');
  }

  const dottedRoute = await exercise({
    pathname: '/full-game/characters/character.rack-hauler', responses: [
      new Response('missing', { status: 404 }), new Response('rack shell', { status: 200 }),
    ],
  });
  if (dottedRoute.response.status !== 200 || await dottedRoute.response.text() !== 'rack shell' || dottedRoute.requests.length !== 2) {
    fail('Sites Worker must treat dotted Wiki entity IDs as SPA routes rather than file requests.');
  }

  for (const pathname of ['/assets/missing.png', '/content/missing.json', '/missing.png', '/missing.json']) {
    const missingAsset = await exercise({ pathname, responses: [new Response('missing asset', { status: 404 })] });
    if (missingAsset.response.status !== 404 || missingAsset.requests.length !== 1) {
      fail(`Sites Worker must preserve missing real asset responses: ${pathname}.`);
    }
  }

  const redirectedAsset = await exercise({
    pathname: '/assets/renamed.png', responses: [new Response(null, { status: 307, headers: { location: '/assets/current.png' } })],
  });
  if (redirectedAsset.response.status !== 307 || redirectedAsset.response.headers.get('location') !== '/assets/current.png' || redirectedAsset.requests.length !== 1) {
    fail('Sites Worker must preserve redirect responses for classified static assets.');
  }

  const headRoute = await exercise({
    method: 'HEAD', pathname: '/full-game/characters/character.rack-hauler', responses: [
      new Response(null, { status: 404 }), new Response(null, { status: 200, headers: { 'content-type': 'text/html' } }),
    ],
  });
  if (headRoute.response.status !== 200 || headRoute.requests.length !== 2 || headRoute.requests[1].method !== 'HEAD') {
    fail('Sites Worker must apply SPA fallback to HEAD while preserving the request method.');
  }

  const postRoute = await exercise({
    method: 'POST', pathname: '/full-game/characters', responses: [new Response('not found', { status: 404 })],
  });
  if (postRoute.response.status !== 404 || postRoute.requests.length !== 1) {
    fail('Sites Worker must never apply SPA fallback to non-GET/HEAD requests.');
  }

  const externalRedirectRoute = await exercise({
    pathname: '/full-game/characters', responses: [
      new Response(null, { status: 302, headers: { location: 'https://attacker.example/' } }),
      new Response('safe shell', { status: 200 }),
    ],
  });
  if (externalRedirectRoute.response.status !== 200 || externalRedirectRoute.requests.length !== 2) {
    fail('Sites Worker must not propagate ASSETS redirects for Wiki SPA routes.');
  }
}

function validateHostingDocumentation(documents) {
  const requiredFragments = ['Cloudflare Pages', 'https://voltswarm-content-wiki.pages.dev/', 'dist/client'];
  const legacyContradictions = [
    /\bOpenAI Sites\b/iu,
    /\.chatgpt\.site\b/iu,
  ];
  for (const [documentName, documentSource] of documents) {
    for (const fragment of requiredFragments) {
      if (!documentSource.includes(fragment)) fail(`${documentName} must document the canonical Cloudflare Pages deployment contract: ${fragment}.`);
    }
    const currentClaims = documentSource.split(/\r?\n/u)
      .filter((line) => !/^>\s*(?:historical|source[- ]history|formerly|legacy record)\b/iu.test(line));
    for (const pattern of legacyContradictions) {
      const contradictoryLine = currentClaims.find((line) => pattern.test(line));
      if (contradictoryLine) fail(`${documentName} contains contradictory legacy hosting guidance: ${contradictoryLine.trim()}`);
    }
  }
}

function cssDeclarations(source, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = source.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  if (!match) fail(`Required CSS rule is missing: ${selector}`);
  return new Map(match[1].split(';').map((declaration) => declaration.trim()).filter(Boolean).map((declaration) => {
    const separator = declaration.indexOf(':');
    return [declaration.slice(0, separator).trim(), declaration.slice(separator + 1).trim()];
  }));
}

function allFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    return entry.isDirectory() ? allFiles(file) : [file];
  });
}

function numericFormatIssues(numericKeys, numericFormats) {
  const issues = [];
  const formats = numericFormats && typeof numericFormats === 'object' && !Array.isArray(numericFormats) ? numericFormats : {};
  for (const key of numericKeys) if (!formats[key]) issues.push(`Static numeric fact formatter is unresolved: ${key}.`);
  for (const key of Object.keys(formats)) if (!numericKeys.has(key)) issues.push(`Static numeric formatter is declared for a non-emitted key: ${key}.`);
  for (const [key, format] of Object.entries(formats)) {
    if (!format || typeof format !== 'object' || Array.isArray(format) || !['number', 'unit', 'percent', 'multiplier', 'color'].includes(format.style)) issues.push(`Static numeric fact formatter is invalid: ${key}.`);
    if (format?.style === 'percent' && format.scale !== 100) issues.push(`Static percentage formatter lacks explicit fractional scaling: ${key}.`);
    if (format?.style === 'unit' && !['en', 'es'].every((locale) => format.unit?.[locale]?.trim())) issues.push(`Static numeric unit is unresolved: ${key}.`);
    if (format?.suffix !== undefined && !['en', 'es'].every((locale) => format.suffix?.[locale]?.trim())) issues.push(`Static numeric suffix is unresolved: ${key}.`);
  }
  return issues;
}

function validateBundledFactLocalization(manifests, localization) {
  const hidden = new Set(localization.hiddenFactKeys ?? []);
  const keys = new Set(); const numericKeys = new Set(); const values = new Set(); const units = new Set();
  const visit = (value, key) => {
    if (typeof value === 'number') { numericKeys.add(key); return; }
    if (Array.isArray(value)) return value.forEach((nested) => visit(nested, key));
    if (value && typeof value === 'object') {
      if (typeof value.copyId === 'string') return;
      for (const [nestedKey, nested] of Object.entries(value)) { keys.add(nestedKey); visit(nested, nestedKey); }
    } else if (typeof value === 'string' && !/^#[0-9a-f]{6}$/i.test(value)) values.add(value);
  };
  for (const manifest of manifests) for (const entry of manifest.entries ?? []) {
    for (const fact of entry.facts ?? []) if (!hidden.has(fact.key)) { keys.add(fact.key); visit(fact.value, fact.key); }
    for (const row of entry.character?.stats ?? []) if (row.display?.unit) units.add(row.display.unit);
  }
  for (const locale of ['en', 'es']) {
    for (const key of keys) if (!localization.labels?.[locale]?.[key]?.trim()) fail(`Static ${locale} fact label is unresolved: ${key}.`);
    for (const value of values) if (!localization.values?.[locale]?.[value]?.trim()) fail(`Static ${locale} fact token is unresolved: ${value}.`);
    for (const unit of units) if (!localization.units?.[locale]?.[unit]?.trim()) fail(`Static ${locale} Character unit is unresolved: ${unit}.`);
  }
  const issues = numericFormatIssues(numericKeys, localization.numericFormats);
  if (issues.length) fail(issues.join('\n'));
  const canonicalKeys = Object.keys(canonicalNumericFormats).sort();
  const actualKeys = Object.keys(localization.numericFormats ?? {}).sort();
  if (canonicalKeys.length !== 90 || JSON.stringify(actualKeys) !== JSON.stringify(canonicalKeys)) fail('Static numeric semantic contract key inventory drifted.');
  for (const key of canonicalKeys) if (JSON.stringify(localization.numericFormats[key]) !== JSON.stringify(canonicalNumericFormats[key])) fail(`Static numeric semantics drifted from canonical contract: ${key}.`);
  const missingCooldown = structuredClone(localization.numericFormats);
  delete missingCooldown.cooldownS;
  if (!numericFormatIssues(numericKeys, missingCooldown).includes('Static numeric fact formatter is unresolved: cooldownS.')) {
    fail('Static numeric formatter inventory no longer fails closed for missing emitted keys.');
  }
  const expected = {
    cooldownS: { style: 'unit', unit: { en: 's', es: 's' }, scale: 1, signDisplay: 'auto' },
    damagePctPerLevel: { style: 'percent', scale: 100, signDisplay: 'always' },
    executeThreshold: { style: 'percent', scale: 100, signDisplay: 'auto' },
    contactDamageMult: { style: 'multiplier', scale: 1, signDisplay: 'auto' },
  };
  for (const [key, format] of Object.entries(expected)) if (JSON.stringify(localization.numericFormats[key]) !== JSON.stringify(format)) fail(`Static representative numeric semantics drifted: ${key}.`);
}

function assertBundledPublicFacts(manifest) {
  const visit = (value, path) => {
    if (value === null) fail(`${path}: unexpected null public fact value in static bundle.`);
    if (typeof value === 'number' && !Number.isFinite(value)) fail(`${path}: non-finite public fact number in static bundle.`);
    if (Array.isArray(value)) return value.forEach((nested, index) => visit(nested, `${path}[${index}]`));
    if (value && typeof value === 'object') for (const [key, nested] of Object.entries(value)) visit(nested, `${path}.${key}`);
  };
  for (const entry of manifest.entries ?? []) {
    for (const fact of entry.facts ?? []) visit(fact.value, `${manifest.variant}:${entry.id}:${fact.key}`);
    if ((entry.visual?.assetRefs?.length ?? 0) > 1 && entry.visual.assetRoles?.length !== entry.visual.assetRefs.length) fail(`${manifest.variant}:${entry.id}: static gallery role inventory is incomplete.`);
  }
}

try {
  if (!existsSync(join(staticDist, 'index.html'))) fail('Sites static build is missing dist/client/index.html.');
  if (!existsSync(workerPath)) fail('Sites Worker build is missing dist/server/index.js.');
  validateRoutingControlFileAbsence();
  const allowedDistEntries = new Set(['client', 'server', '.openai']);
  const forbiddenRootEntries = readdirSync(dist, { withFileTypes: true })
    .map((entry) => entry.name)
    .filter((name) => !allowedDistEntries.has(name));
  if (forbiddenRootEntries.length) {
    fail(`Static build files must live under dist/client; forbidden dist root entries: ${forbiddenRootEntries.join(', ')}.`);
  }
  const serverFiles = allFiles(join(dist, 'server')).map((file) => relative(join(dist, 'server'), file).replaceAll('\\', '/'));
  if (serverFiles.length !== 1 || serverFiles[0] !== 'index.js') fail('dist/server must contain only the Sites Worker entrypoint index.js.');
  const workerSource = readFileSync(workerPath, 'utf8');
  if (workerSource !== sitesWorkerSource) fail('Sites Worker entrypoint differs from the deterministic expected source.');
  await validateSitesWorkerBehavior(workerSource);
  const uiSource = readFileSync(join(root, 'src', 'main.ts'), 'utf8');
  const routingSource = readFileSync(join(root, 'src', 'routing.ts'), 'utf8');
  await validateCanonicalRoutingModel(routingSource);
  const achievementPresentationSource = readFileSync(join(root, 'src', 'achievement-presentation.ts'), 'utf8');
  await validateAchievementPresentationModel(achievementPresentationSource);
  const cssSource = readFileSync(join(root, 'src', 'style.css'), 'utf8');
  const syncSource = readFileSync(join(root, 'tools', 'sync-content.mjs'), 'utf8');
  const contentValidationSource = readFileSync(join(root, 'tools', 'validate-content.mjs'), 'utf8');
  const indexSource = readFileSync(join(root, 'index.html'), 'utf8');
  const readmeSource = readFileSync(join(root, 'README.md'), 'utf8');
  const prdSource = readFileSync(join(root, 'docs', 'PRD.md'), 'utf8');
  const proposalSource = readFileSync(join(root, 'docs', 'PROPOSAL.md'), 'utf8');
  validateHostingDocumentation([['README', readmeSource], ['PRD', prdSource], ['Proposal', proposalSource]]);
  const factLocalization = JSON.parse(readFileSync(join(root, 'content', 'ui-fact-localization.json'), 'utf8'));
  for (const fragment of [
    '${searchMarkup(route)}${body}',
    'entries.map((entry) => entryCard',
    'entries.map((entry) => catalogueRow',
    'matches.map((entry) =>',
  ]) {
    if (!uiSource.includes(fragment)) fail(`Enemy catalogue UI no longer exposes independent entries in card/table/search projection: ${fragment}`);
  }
  for (const fragment of [
    "'nav.categories': 'Wiki categories'", "'nav.categories': 'Categorías de la wiki'",
    "'skip.content': 'Skip to content'", "'skip.content': 'Saltar al contenido'",
    "'empty.achievements.demo'", 'entries.length === 0 ? `<p class="empty-state" role="status"',
    "'achievement.requirement': 'Unlock requirement'", "'achievement.requirement': 'Requisito de desbloqueo'",
    "'ground-texture': 'Scrapyard ground texture'", "'arena-wall': 'Scrapyard arena wall'",
    "'ground-texture': 'Textura del suelo del Desguace'", "'arena-wall': 'Muro de la arena del Desguace'",
    "Missing gallery visual-role inventory", "activeEntryCount(route.locale, entries.length)",
    'document.title =', 'main#main-content', 'focusMainAfterRender', 'function currentState(',
    'data-route-status', 'data-search-status', 'aria-live="polite"', "link.classList.contains('skip-link')", 'localizeSkipLink(route.locale)',
    "'search.result.one': 'search result'", "'search.result.many': 'search results'",
    "'search.result.one': 'resultado de búsqueda'", "'search.result.many': 'resultados de búsqueda'",
    "link.classList.contains('skip-link') || link.hash", 'activateMainContent()',
    "main.scrollIntoView({ block: 'start' })", "main.focus({ preventScroll: true })",
    "'loading.status': 'Loading selected content'", "'loading.status': 'Cargando el contenido seleccionado'",
    "variant === 'steam-demo' ? 'variant.demo' : 'variant.full'", '`${pageName} · ${variantLabel(route)} · Voltswarm Wiki`',
    "import factLocalization from '../content/ui-fact-localization.json'", 'publicFacts(entry)', 'entry.visual.thumbnailRef',
    'function formatNumericFactValue(', "Missing numeric display semantics for fact key", "return `×${number}`", "return `${number}%${suffix ? ` ${suffix}` : ''}`",
  ]) if (!uiSource.includes(fragment)) fail(`Static UI/accessibility contract drifted: ${fragment}`);
  for (const fragment of [
    "import { achievementPresentation, publicFactsForCategory } from './achievement-presentation'",
    'return publicFactsForCategory(entry.category, entry.facts, hiddenFactKeys);',
    'achievement?.cardDescription ?? description',
    'achievement.tableRequirement',
    'achievement.detailRequirement',
    "text(route.locale, 'achievement.requirement')",
    'achievement?.showDetailSummary ?? true',
  ]) {
    if (!uiSource.includes(fragment)) fail(`Achievement player-facing requirement contract drifted: ${fragment}`);
  }
  for (const internalAchievementLabel of [
    "'achievement.steamApiName'",
    "'achievement.hidden'",
    "'achievement.iconStates'",
  ]) {
    if (uiSource.includes(internalAchievementLabel)) fail(`Achievement UI must not expose internal metadata labels: ${internalAchievementLabel}`);
  }
  if (uiSource.includes('manifest.variantLabel')) fail('Localized chrome and document titles must not render the raw English manifest variant label.');
  if (!indexSource.includes('class="skip-link" href="#main-content"')) fail('Same-page skip-link target drifted.');
  if (!uiSource.includes('app.innerHTML = `<main id="main-content" tabindex="-1" class="loading-shell"')
    || !uiSource.includes('app.innerHTML = `<main id="main-content" tabindex="-1" class="error-shell"')) {
    fail('Loading and error states must retain a focusable main#main-content skip target.');
  }
  const renderStart = uiSource.indexOf('async function render()');
  const fetchStart = uiSource.indexOf('await loadSelectedVariant', renderStart);
  const earlySkipLocalization = uiSource.indexOf('localizeSkipLink(route.locale)', renderStart);
  if (renderStart < 0 || earlySkipLocalization < renderStart || fetchStart < 0 || earlySkipLocalization > fetchStart) {
    fail('Skip-link locale must be derived from the URL route before content fetching begins.');
  }
  const skipHandler = uiSource.slice(uiSource.indexOf('function handleSkipActivation('));
  for (const fragment of ['event.preventDefault()', 'event.stopImmediatePropagation()', 'activateMainContent()', "document.addEventListener('click', handleSkipActivation, true)", "document.addEventListener('keydown', handleSkipActivation, true)", "event.key !== 'Enter'"]) {
    if (!skipHandler.includes(fragment)) fail(`Skip-link same-page activation contract drifted: ${fragment}`);
  }
  const skipActivator = uiSource.slice(uiSource.indexOf('function activateMainContent()'), uiSource.indexOf('function parseRoute()'));
  for (const fragment of ['history.replaceState', '#main-content', 'scrollIntoView', 'focus({ preventScroll: true })', 'focusMainAfterRender = true']) {
    if (!skipActivator.includes(fragment)) fail(`Skip-link focus helper contract drifted: ${fragment}`);
  }
  const retryHandler = uiSource.slice(uiSource.indexOf("app.querySelector<HTMLButtonElement>('[data-retry]')"), uiSource.indexOf('async function render()'));
  if (!retryHandler.includes('focusMainAfterRender = true') || !retryHandler.includes('void render()')) fail('Retry must restore focus to the replacement main after loading completes.');
  const currentStateStart = uiSource.indexOf('function currentState(');
  const currentStateEnd = uiSource.indexOf('function publicFacts(', currentStateStart);
  if (currentStateStart < 0 || currentStateEnd < 0 || currentStateEnd <= currentStateStart) {
    fail('aria-current helper source boundaries are missing or reversed.');
  }
  const currentStateSource = uiSource.slice(currentStateStart, currentStateEnd);
  for (const fragment of ['canonicalWikiHref(parseRoute())', "hrefValue === current ? 'page' : 'true'"]) {
    if (!currentStateSource.includes(fragment)) fail(`aria-current exact-page contract drifted: ${fragment}`);
  }
  for (const fragment of [
    "parameters.set('route', logicalRoute(route))", "return `/?${parameters.toString()}`", "parameters.has('route')",
    "queryRoute ?? pathnameRoute ?? parseLogicalRoute(defaultLogicalRoute)", "value.startsWith('//')", 'unsafeLogicalRoute.test(value)',
  ]) {
    if (!routingSource.includes(fragment)) fail(`Canonical route parser/builder safety contract drifted: ${fragment}`);
  }
  for (const fragment of [
    'window.history.replaceState({}, \'\', `${canonicalUrl}${window.location.hash}`)',
    'const resolvedRoute = normalizeResolvedRoute(route, content.manifest.entries)',
    'route = resolvedRoute',
    'focusMainAfterRender = true',
    "app.querySelectorAll<HTMLAnchorElement>('a[href^=\"/?route=\"]')",
    "window.history.pushState({}, '', `${url.pathname}${url.search}`)",
    'value="${escapeHtml(route.query)}"',
  ]) {
    if (!uiSource.includes(fragment)) fail(`Canonical navigation/search history contract drifted: ${fragment}`);
  }
  if (/href=["']\/(?:steam-demo|full-game)(?:[/?"'])/.test(uiSource) || /href=["']\/(?:steam-demo|full-game)(?:[/?"'])/.test(indexSource)) {
    fail('Wiki source must not emit physical-path hrefs for logical routes.');
  }
  for (const [documentName, documentSource] of [['README', readmeSource], ['PRD', prdSource]]) {
    for (const fragment of ['/?route=%2Ffull-game%2Fcharacters%2Fcharacter.rack-hauler&lang=es', 'Cloudflare Pages', 'root-query']) {
      if (!documentSource.includes(fragment)) fail(`${documentName} no longer documents the canonical reload-safe routing contract: ${fragment}.`);
    }
  }
  if (/\? ' aria-current="page"'/.test(uiSource)) fail('Active navigation controls must not claim exact page identity without URL equality.');
  if (JSON.stringify(factLocalization.hiddenFactKeys) !== JSON.stringify(['visualReferences', 'iconStates'])) fail('Generated-fact hiding contract drifted.');
  for (const fragment of ["'modelKey'", "'arenaWallModelKey'"]) {
    if (!uiSource.includes(fragment)) fail(`Player-facing internal fact filter drifted: ${fragment}`);
  }
  const expectedRarityLocalization = {
    en: { label: 'Rarity', gray: 'Common', green: 'Uncommon', blue: 'Rare', purple: 'Epic', gold: 'Legendary' },
    es: { label: 'Rareza', gray: 'Común', green: 'Poco común', blue: 'Raro', purple: 'Épico', gold: 'Legendario' },
  };
  for (const [locale, expected] of Object.entries(expectedRarityLocalization)) {
    if (factLocalization.labels?.[locale]?.tier !== expected.label) fail(`${locale}: player-facing Mod rarity label drifted.`);
    for (const tier of ['gray', 'green', 'blue', 'purple', 'gold']) {
      if (factLocalization.values?.[locale]?.[tier] !== expected[tier]) fail(`${locale}: player-facing ${tier} Mod rarity drifted.`);
    }
  }
  for (const fragment of [
    'factValues[locale][tier.tier]', 'formatFactValue(content, item, route.locale)',
    'const factValues = publicFacts(entry).flatMap', '...characterValues, ...factValues',
  ]) {
    if (!uiSource.includes(fragment)) fail(`Player-facing Mod rarity contract drifted: ${fragment}`);
  }
  if ((uiSource.match(/modTierBadge\(route\.locale, modTier\)/g) ?? []).length !== 3) {
    fail('Player-facing Mod rarity badges must remain present in card, table, and detail rendering.');
  }
  for (const forbidden of [
    'function sourceRefs(', 'claim-sources', "'detail.provenance'", 'entry.source.file', 'entry.source.symbol',
    'character.identity.registryId', 'character.identity.modelKey', "'character.model'", 'showProvenance',
  ]) {
    if (uiSource.includes(forbidden) || achievementPresentationSource.includes(forbidden)) {
      fail(`Public rendering must not expose internal provenance or identity metadata: ${forbidden}`);
    }
  }
  for (const forbiddenCopy of [
    'Official design-state reference', 'exactly as sourced', 'Source-projected facts', 'Static snapshot',
    'Referencia oficial del estado de diseño', 'exactamente como se extrae', 'Datos proyectados desde la fuente', 'Instantánea estática',
  ]) {
    if (uiSource.includes(forbiddenCopy)) fail(`Team-oriented public copy survived: ${forbiddenCopy}`);
  }
  for (const fragment of [
    '.visually-hidden',
    '.hero > *, .catalogue-heading > *, .detail-layout > *, .detail-copy, .detail-visual, .character-detail { min-width: 0; }',
    '.fact-list div { display: grid; grid-template-columns: minmax(9rem, .42fr) minmax(0, 1fr);',
    '.asset-gallery { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 100%;',
    '.asset-gallery figure { width: 100%; max-width: 100%; height: clamp(',
  ]) {
    if (!cssSource.includes(fragment)) fail(`Responsive gallery/accessibility CSS drifted: ${fragment}`);
  }
  const galleryImageSelector = '.asset-gallery figure.asset-frame > img';
  const galleryImageRule = cssDeclarations(cssSource, galleryImageSelector);
  const expectedGalleryImageDeclarations = {
    position: 'absolute', inset: '.5rem', display: 'block', width: 'calc(100% - 1rem)', height: 'calc(100% - 1rem)',
    'max-width': 'calc(100% - 1rem)', 'max-height': 'calc(100% - 1rem)',
    'object-fit': 'contain', 'object-position': 'center',
  };
  for (const [property, expected] of Object.entries(expectedGalleryImageDeclarations)) {
    if (galleryImageRule.get(property) !== expected) fail(`Gallery frame image ${property} must be ${expected}.`);
  }
  if (cssSource.indexOf(`${galleryImageSelector} {`) < cssSource.indexOf('.asset-frame img {')) {
    fail('Gallery frame image sizing must override the generic asset-frame image rule.');
  }
  const imageTemplates = uiSource.match(/<img\b[^>]*>/g) ?? [];
  if (imageTemplates.length === 0 || imageTemplates.some((tag) => !/\bloading=/.test(tag) || !/\bdecoding="async"/.test(tag) || !/\bfetchpriority=/.test(tag))) {
    fail('Every catalogue, table, icon, and detail gallery image must declare loading, async decoding, and fetch priority.');
  }
  if (!imageTemplates.some((tag) => /loading="\$\{compact \? 'lazy' : 'eager'\}"/.test(tag) && /fetchpriority="\$\{compact \? 'low' : 'high'\}"/.test(tag))
    || !imageTemplates.some((tag) => /loading="\$\{principal \? 'eager' : 'lazy'\}"/.test(tag) && /fetchpriority="\$\{principal \? 'high' : 'low'\}"/.test(tag))) {
    fail('The principal single image and first gallery image must be eager/high priority while compact and subsequent images remain lazy/low.');
  }
  if (!uiSource.includes('`<figure class="asset-frame${categoryFrame}">') || !uiSource.includes("entry.category === 'enemies' || entry.category === 'bosses'")) {
    fail('Multi-image enemy and boss galleries must retain their category frame class.');
  }
  if (!uiSource.includes('class="visually-hidden" role="status" aria-live="polite">${escapeHtml(text(route.locale, \'loading.status\'))}')) {
    fail('Loading main must expose its localized announced status text.');
  }
  for (const fragment of ['normalizeNumberToken', 'assertNumericTokenContract', "['Gain +1 projectile.', 'Obtén -1 proyectil.']", "['Gain +10%.', 'Obtén +10.']", "['Wait 10 seconds.', 'Espera 10 minutos.']"]) {
    if (!contentValidationSource.includes(fragment)) fail(`Numeric localization parity guard drifted: ${fragment}`);
  }
  for (const forbidden of ['signature.trigger', 'signature.effect', 'signature.conditions', 'signature.formula', 'signature.edgeNotes', 'HP / 5 s tick', 'every 5 seconds', 'restoring 6% of maximum HP']) {
    if (syncSource.includes(forbidden)) fail(`Obsolete or invented source projection survived: ${forbidden}`);
  }
  for (const fragment of ['signatureDescription', 'HP / 10 s tick', 'restoring 1% of maximum HP', "technical.role = 'technical-side'", "process.argv.includes('--check')"]) {
    if (!syncSource.includes(fragment)) fail(`Exact source projection/check contract drifted: ${fragment}`);
  }
  if (/enemyVisualVariants|enemyVisualVariant/.test(uiSource)) fail('Enemy catalogue UI still contains a nested enemy visual variant projection.');
  for (const fragment of ["content.manifest.variant === 'full-game' && entry.category === 'enemies'", 'catalogue-entry-link--enemy', 'catalogue-entry-thumbnail--enemy', 'alt="" aria-hidden="true"']) {
    if (!uiSource.includes(fragment)) fail(`Comparison table thumbnail semantics drifted: ${fragment}`);
  }
  for (const fragment of ['.catalogue-entry-link--enemy { width: max-content; max-width: 100%; flex-direction: column-reverse;', '.catalogue-entry-thumbnail--enemy { width: clamp(7rem, 10vw, 10rem); height: clamp(7rem, 10vw, 10rem); object-fit: contain;']) {
    if (!cssSource.includes(fragment)) fail(`Comparison table responsive thumbnail styling drifted: ${fragment}`);
  }
  for (const file of ['steam-demo.json', 'full-game.json', 'steam-demo.es.json', 'full-game.es.json']) {
    if (!existsSync(join(staticDist, 'content', file))) fail(`Static build is missing generated content/${file}.`);
  }
  const bundledManifests = [];
  for (const variant of ['steam-demo', 'full-game']) {
    const manifest = JSON.parse(readFileSync(join(staticDist, 'content', `${variant}.json`), 'utf8'));
    bundledManifests.push(manifest);
    assertBundledPublicFacts(manifest);
    const spanish = JSON.parse(readFileSync(join(staticDist, 'content', `${variant}.es.json`), 'utf8'));
    const characterEntries = manifest.entries.filter((entry) => entry.category === 'characters');
    for (const entry of characterEntries) {
      const characterId = entry.id.replace('character.', '');
      const recommended = { 'field-engineer': 'bolt', 'rack-hauler': 'blades', overclocker: 'pulse' }[characterId];
      const expectedSources = [
        { file: 'src/config.ts', symbol: `WEAPON_INFO.${recommended}.title` },
        { file: 'src/characters.ts', symbol: `CHARACTER_REGISTRY.${characterId}.recommendedWeapon` },
        { file: 'src/characters.ts', symbol: 'labelWeaponOptions' },
      ];
      const exact = (sources) => JSON.stringify(sources) === JSON.stringify(expectedSources);
      if (!exact(entry.character?.recommendation?.sources) || !exact(entry.character?.recommendation?.guidance?.sources)) {
        fail(`${variant}:${entry.id}: static recommendation provenance set drifted.`);
      }
      const expectedSignatureSource = variant === 'steam-demo'
        ? { file: 'src/hud.ts', symbol: 'renderCharacterRoster.signature.rigTileHtml.src' }
        : { file: 'src/characters.ts', symbol: `CHARACTER_REGISTRY.${characterId}.signature.icon` };
      const expectedTradeoffSource = variant === 'steam-demo'
        ? { file: 'src/hud.ts', symbol: 'renderCharacterRoster.tradeoff.rigTileHtml.src' }
        : { file: 'src/characters.ts', symbol: `CHARACTER_REGISTRY.${characterId}.tradeoffIcon` };
      if (JSON.stringify(entry.character?.signature?.visual?.source) !== JSON.stringify(expectedSignatureSource)
        || JSON.stringify(entry.character?.tradeoff?.visual?.source) !== JSON.stringify(expectedTradeoffSource)) {
        fail(`${variant}:${entry.id}: static module icon provenance does not cite its exact source declaration.`);
      }
      const guidanceId = entry.character.recommendation.guidance.copy.copyId;
      const weaponNameId = `weapons.weapon.${recommended}.name`;
      const expectedSpanishGuidance = {
        bolt: 'El Cañón de pernos es una recomendación declarada por la fuente y no altera el conjunto de selección.',
        blades: 'Las Cuchillas orbitales son una recomendación declarada por la fuente y no alteran el conjunto de selección.',
        pulse: 'Pulso de voltaje es una recomendación declarada por la fuente y no altera el conjunto de selección.',
      }[recommended];
      if (manifest.copy.en[guidanceId] !== `${manifest.copy.en[weaponNameId]} is source-declared guidance and does not alter the draft pool.`
        || spanish.copy[guidanceId] !== expectedSpanishGuidance) {
        fail(`${variant}:${entry.id}: static localized recommendation introduced semantics absent from the English claim.`);
      }
    }
    for (const [bossId, sourceIndex] of Object.entries({ 'boss.crusher-king': 6, 'boss.tesla-titan': 7, ...(variant === 'full-game' ? { 'boss.hazard-marshal': 8 } : {}) })) {
      const unlock = manifest.entries.find((entry) => entry.id === bossId)?.facts?.find((fact) => fact.key === 'unlockAtS');
      if (unlock?.value !== 'not-time-gated' || unlock.source?.file !== 'src/config.ts' || unlock.source?.symbol !== `ENEMY_TYPES[${sourceIndex}].unlockAtS`) fail(`${variant}:${bossId}: static not-time-gated projection drifted.`);
    }
    const spanishText = Object.values(spanish.copy ?? {}).filter((value) => typeof value === 'string').join('\n');
    if (/Rey Triturador|Mariscal de Riesgos|Ingeniero de Campo|Portabastidores|\b(?:1500|5000|12000|1,500|5,000|12,000)\b/u.test(spanishText)) {
      fail(`${variant}: static Spanish catalogue contains cross-category entity-name or thousands-format drift.`);
    }
    if (spanish.copy['bosses.boss.crusher-king.name'] !== 'Rey Aplastador'
      || spanish.copy['characters.character.field-engineer.name'] !== 'Ingeniero de campo') {
      fail(`${variant}: static Spanish canonical entity catalogue drifted.`);
    }
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.gameVersion)
      || manifest.gameVersionSource?.file !== 'package.json'
      || manifest.gameVersionSource?.symbol !== 'version') {
      fail(`${variant}: static bundle does not contain a canonical source-projected game version.`);
    }
    for (const asset of manifest.assetInventory ?? []) {
      const file = join(staticDist, asset.outputRef);
      if (!existsSync(file) || createHash('sha256').update(readFileSync(file)).digest('hex') !== asset.sha256) {
        fail(`${variant}: static bundle asset is missing or differs from its synchronized hash: ${asset.outputRef}.`);
      }
      if (asset.derivative) {
        const metadata = await sharp(file).metadata();
        const source = manifest.assetInventory.find((item) => item.outputRef === asset.derivative.sourceOutputRef && !item.derivative);
        if (!source || source.sourceRef !== asset.sourceRef || metadata.format !== 'webp' || metadata.width !== 320 || metadata.height !== 320) {
          fail(`${variant}: static thumbnail is not a paired 320x320 WebP derivative: ${asset.outputRef}.`);
        }
      }
    }
    const actualAssets = allFiles(join(staticDist, 'assets', variant)).map((file) => relative(staticDist, file).replaceAll('\\', '/')).sort();
    const expectedAssets = manifest.assetInventory.map((asset) => asset.outputRef).sort();
    if (actualAssets.join('|') !== expectedAssets.join('|')) fail(`${variant}: static generated asset tree contains stale or uninventoried files.`);
    if (variant === 'steam-demo') {
      if (manifest.sourceRef !== expectedSourceRefs[variant] || manifest.sourceBuildVersion !== `git:${expectedSourceRefs[variant]}`) fail('steam-demo: static bundle identity drifted from the requested immutable source.');
      const byId = (id) => manifest.entries.find((entry) => entry.id === id);
      if (byId('core.regen')?.core?.tiers?.map((tier) => tier.magnitude).join('|') !== [2 / 6, 4 / 6, 6 / 6, 8 / 6, 10 / 6].join('|')) fail('steam-demo: static Regen tiers drifted.');
      if (byId('core.lifesteal')?.core?.tiers?.map((tier) => tier.magnitude).join('|') !== '0.25|0.5|1|1.5|2') fail('steam-demo: static Lifesteal tiers drifted.');
      const signature = byId('character.field-engineer')?.character?.signature;
      if (!signature || Object.keys(signature).sort().join('|') !== ['badge','badgeSources','description','name','nameSources','sources','visual'].sort().join('|') || manifest.copy.en[signature.description.copy.copyId] !== 'Installing or upgrading a Core restores 1% of maximum HP, except Hull Plates.') fail('steam-demo: static source-backed Field Repair schema drifted.');
      const droneRefs = ['front-v2', 'side-v2', 'back-v2'].map((view) => `assets/steam-demo/assets/2d/ref-drone-${view}.png`);
      if (byId('enemy.drone')?.visual?.assetRefs?.join('|') !== droneRefs.join('|') || /ref-drone-front\.png/.test(JSON.stringify(manifest))) fail('steam-demo: static Drone must use only the canonical v2 views.');
      const demoEnemies = manifest.entries.filter((entry) => entry.category === 'enemies');
      if (demoEnemies.length !== 6 || demoEnemies.some((entry) => entry.visual?.assetRefs?.length !== 3)) fail('steam-demo: all six active enemies require canonical front/side/back views.');
      const scrapyard = byId('map.scrapyard');
      if (scrapyard?.visual?.assetRefs?.[1] !== 'assets/steam-demo/assets/2d/prop-arena-wall-front-v1.png' || scrapyard?.visual?.assetRoles?.join('|') !== 'ground-texture|arena-wall' || scrapyard.facts?.find((fact) => fact.key === 'playHalfSize')?.value !== 89) fail('steam-demo: static Scrapyard wall or playable boundary drifted.');
      const contracts = manifest.entries.filter((entry) => entry.category === 'contracts');
      if (contracts.length !== 27 || /(?:two-of-a-kind|proving-ground)/i.test(JSON.stringify(contracts)) || manifest.copy.en['contracts.contract.full-loadout.name'] !== 'Level Milestone') fail('steam-demo: static contract catalog drifted from the 27 active identities.');
    }
    if (variant === 'full-game') {
      if (manifest.sourceRef !== expectedSourceRefs[variant] || manifest.sourceBuildVersion !== `git:${expectedSourceRefs[variant]}`) fail('full-game: static bundle identity drifted from the requested immutable source.');
      const serialized = JSON.stringify(manifest);
      if (/(?:arc[- ]courier|forge[- ]dart|enemyVisualVariants)/i.test(serialized)) fail('full-game: forbidden preproduction or nested enemy content reached the static bundle.');
      const enemies = manifest.entries.filter((entry) => entry.category === 'enemies');
      const ids = enemies.map((entry) => entry.id);
      const expected = ['enemy.voltling', 'enemy.drone', 'enemy.roller', 'enemy.sparkrunner', 'enemy.gunner', 'enemy.rustbrute', 'enemy.furnace-mite', 'enemy.axle-runner', 'enemy.slagcaster'];
      if (ids.join('|') !== expected.join('|')) fail('full-game: static bundle enemy order must be the canonical Map1 unlock then Map2 slot sequence.');
      if (enemies.length !== 9 || enemies.some((entry) => entry.visual?.assetRefs?.length < 1)) fail('full-game: comparison table requires nine source-backed thumbnails.');
      if (manifest.entries.find((entry) => entry.id === 'enemy.slagcaster')?.provisional === true) fail('full-game: canonical Slagcaster must not remain provisional.');
      const characters = manifest.entries.filter((entry) => entry.category === 'characters');
      if (characters.map((entry) => entry.id).join('|') !== 'character.field-engineer|character.rack-hauler|character.overclocker') fail('full-game: Character registry order drifted.');
      if (characters.some((entry) => entry.character.stats.find((row) => row.id === 'regen')?.display?.unit !== 'HP / 10 s tick')) fail('full-game: Character regeneration tick drifted.');
      const rackHauler = manifest.entries.find((entry) => entry.id === 'character.rack-hauler');
      const rackHaulerRefs = ['front', 'side', 'back', 'top'].map((view) => `assets/full-game/assets/2d/ref-rack-hauler-${view}-v4-seafoam.png`);
      if (rackHauler?.visual?.assetRefs?.join('|') !== rackHaulerRefs.join('|') || /ref-rack-hauler-(?:front|side|back|top)-v3-seafoam\.png/.test(serialized)) {
        fail('full-game: Rack Hauler must publish only the canonical v4 framed orthographic views.');
      }
      const achievements = manifest.entries.filter((entry) => entry.category === 'achievements');
      if (achievements.length !== 20 || achievements.some((entry) => entry.facts.map((fact) => fact.key).join('|') !== 'steamApiName|hidden|iconStates' || entry.visual.assetRefs.length !== 2)) fail('full-game: achievement registry/state mapping drifted.');
      const thumbnails = manifest.assetInventory.filter((asset) => asset.derivative && asset.outputRef.startsWith('assets/full-game/thumbnails/achievements/'));
      if (thumbnails.length !== 20 || achievements.some((entry) => !thumbnails.some((asset) => asset.outputRef === entry.visual.thumbnailRef && asset.usedBy.join('|') === entry.id))) {
        fail('full-game: every achievement catalogue entry requires one paired deterministic achieved-state thumbnail.');
      }
      const canonicalSpanish = JSON.parse(readFileSync(join(root, 'content', 'translations', 'es', 'full-game.json'), 'utf8'));
      const contractCopy = Object.entries(canonicalSpanish).filter(([copyId]) => /^contracts\.contract\.[^.]+\.(?:name|description)$/.test(copyId));
      if (contractCopy.length !== 58 || contractCopy.some(([copyId, value]) => spanish.copy[copyId] !== value)) fail('full-game: all 29 neutral Spanish contract translations must match the reviewed catalogue.');
      const contractText = contractCopy.map(([, value]) => value).join('\n');
      if (/(?:Crusher King|Tesla Titan|Hazard Marshal|Scrapyard|Swarm Foundry)|\b(?:50|1|5|12),000\b/.test(contractText)) fail('full-game: Spanish contract copy contains an English canonical name or non-Spanish thousands punctuation.');
      if (spanish.copy['bosses.boss.hazard-marshal.name'] !== 'Mariscal de riesgos'
        || spanish.copy['characters.character.rack-hauler.name'] !== 'Rack Hauler'
        || spanish.copy['contracts.contract.two-of-a-kind.name'] !== 'Dos iguales'
        || spanish.copy['characters.character.overclocker.availability'] !== 'Se desbloquea al completar el contrato Dos iguales.') {
        fail('full-game: static Spanish canonical entity and Overclocker Contract names drifted.');
      }
    }
  }
  validateBundledFactLocalization(bundledManifests, factLocalization);
  const forbidden = /(?:from\s*['"][^'"]*(?:src\/weapons|src\/config|Megabonk_3d)|Megabonk_3d)/;
  for (const file of allFiles(join(staticDist, 'assets')).filter((candidate) => candidate.endsWith('.js'))) {
    if (forbidden.test(readFileSync(file, 'utf8'))) fail(`Browser bundle contains a prohibited game-runtime reference: ${file}.`);
  }
  console.log('Validated static bundle boundaries and generated snapshot inclusion.');
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
