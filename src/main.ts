import './style.css';
import factLocalization from '../content/ui-fact-localization.json';
import { achievementPresentation, publicFactsForCategory } from './achievement-presentation';
import { canonicalWikiHref, normalizeResolvedRoute, normalizeSearchQuery, parseRouteLocation, type WikiRoute } from './routing';
import {
  categoryIds,
  type CategoryId,
  type CharacterVisualReference,
  type CopyValue,
  type Locale,
  modTierIds,
  type ModTierId,
  type TranslationCatalog,
  variantIds,
  type VariantId,
  visualAssetRoleIds,
  type VisualAssetRole,
  type WikiEntry,
  type WikiManifest,
} from './types';

const mount = document.querySelector<HTMLDivElement>('#app');

if (!mount) throw new Error('The wiki app mount point is unavailable.');

const app: HTMLDivElement = mount;
const fullGameEnemyOrder = ['enemy.voltling', 'enemy.drone', 'enemy.roller', 'enemy.sparkrunner', 'enemy.gunner', 'enemy.rustbrute', 'enemy.furnace-mite', 'enemy.axle-runner', 'enemy.slagcaster'];

const labels: Record<Locale, Record<string, string>> = {
  en: {
    'site.kicker': 'Official design-state reference',
    'site.title': 'VOLTSWARM // CONTENT WIKI',
    'nav.home': 'Home',
    'nav.weapons': 'Weapons',
    'nav.cores': 'Cores',
    'nav.mods': 'Mods',
    'nav.characters': 'Characters',
    'nav.enemies': 'Enemies',
    'nav.bosses': 'Bosses',
    'nav.maps': 'Maps',
    'nav.contracts': 'Contracts',
    'nav.achievements': 'Achievements',
    'nav.categories': 'Wiki categories',
    'skip.content': 'Skip to content',
    'variant.label': 'Active content',
    'variant.demo': 'Steam Demo',
    'variant.full': 'Full game',
    'variant.switch': 'Choose content build',
    'language.switch': 'Language',
    'search.label': 'Search this active build',
    'search.placeholder': 'Search active content',
    'search.empty': 'No active entries match this search.',
    'search.result.one': 'search result',
    'search.result.many': 'search results',
    'home.eyebrow': 'Verified public catalogue',
    'home.title': 'The active swarm, exactly as sourced.',
    'home.copy': 'Browse the selected build without combining data, visuals, or versions from another variant.',
    'home.categories': 'Explore active content',
    'home.entry': 'active entry',
    'home.entries': 'active entries',
    'catalogue.card': 'Cards',
    'catalogue.table': 'Comparison table',
    'catalogue.view': 'Catalogue view',
    'catalogue.back': 'Back to',
    'detail.facts': 'Source-projected facts',
    'detail.provenance': 'Source projection',
    'core.tiers': 'Tier effects',
    'core.mechanics': 'Mechanics and runtime behavior',
    'core.behavior': 'Behavior',
    'core.stacking': 'Stacking',
    'core.eligibility': 'Draft eligibility',
    'core.consumers': 'Affected systems',
    'core.formula': 'Formula',
    'core.edges': 'Edge notes',
    'core.unavailable': 'Not offered',
    'character.overview': 'Chassis overview',
    'character.stats': 'Complete base-stat comparison',
    'character.signature': 'Signature',
    'character.trigger': 'Trigger',
    'character.effect': 'Effect',
    'character.conditions': 'Conditions',
    'character.edges': 'Edge notes',
    'character.tradeoff': 'Tradeoff and recommendation',
    'character.availability': 'Availability',
    'character.model': 'Identity and model',
    'character.value': 'Character value',
    'character.baseline': 'Baseline',
    'character.delta': 'Delta',
    'character.meaning': 'Meaning / formula',
    'character.maxHp': 'Max HP',
    'character.damage': 'Damage',
    'character.armor': 'Armor',
    'character.moveSpeed': 'Move speed',
    'character.recommended': 'Recommended weapon',
    'character.availabilityColumn': 'Availability',
    'badge.provisional': 'Provisional',
    'error.title': 'Selected content is unavailable',
    'error.copy': 'This variant could not be loaded or did not pass its static manifest checks. No content from another variant is shown.',
    'error.retry': 'Retry selected build',
    'loading.status': 'Loading selected content',
    'empty.category': 'No active entries are available in this category.',
    'empty.achievements.demo': 'Achievements are not available in the Steam Demo build.',
    'achievement.achieved': 'Achieved',
    'achievement.locked': 'Locked',
    'achievement.requirement': 'Unlock requirement',
    'value.true': 'Yes',
    'value.false': 'No',
    'chrome.version': 'Game version',
    'chrome.static': 'Static snapshot',
    'table.entry': 'Entry',
    'table.facts': 'Facts',
    'footer': 'Official Voltswarm reference. Public content is sourced from the selected immutable snapshot.',
  },
  es: {
    'site.kicker': 'Referencia oficial del estado de diseño',
    'site.title': 'VOLTSWARM // WIKI DE CONTENIDO',
    'nav.home': 'Inicio',
    'nav.weapons': 'Armas',
    'nav.cores': 'Núcleos',
    'nav.mods': 'Mods',
    'nav.characters': 'Personajes',
    'nav.enemies': 'Enemigos',
    'nav.bosses': 'Jefes',
    'nav.maps': 'Mapas',
    'nav.contracts': 'Contratos',
    'nav.achievements': 'Logros',
    'nav.categories': 'Categorías de la wiki',
    'skip.content': 'Saltar al contenido',
    'variant.label': 'Contenido activo',
    'variant.demo': 'Demo de Steam',
    'variant.full': 'Juego completo',
    'variant.switch': 'Elegir build de contenido',
    'language.switch': 'Idioma',
    'search.label': 'Buscar en esta build activa',
    'search.placeholder': 'Buscar contenido activo',
    'search.empty': 'No hay entradas activas que coincidan con la búsqueda.',
    'search.result.one': 'resultado de búsqueda',
    'search.result.many': 'resultados de búsqueda',
    'home.eyebrow': 'Catálogo público verificado',
    'home.title': 'El enjambre activo, exactamente como se extrae.',
    'home.copy': 'Explora la build seleccionada sin combinar datos, visuales ni versiones de otra variante.',
    'home.categories': 'Explorar contenido activo',
    'home.entry': 'entrada activa',
    'home.entries': 'entradas activas',
    'catalogue.card': 'Tarjetas',
    'catalogue.table': 'Tabla comparativa',
    'catalogue.view': 'Vista del catálogo',
    'catalogue.back': 'Volver a',
    'detail.facts': 'Datos proyectados desde la fuente',
    'detail.provenance': 'Proyección de fuente',
    'core.tiers': 'Efectos por nivel',
    'core.mechanics': 'Mecánicas y comportamiento',
    'core.behavior': 'Comportamiento',
    'core.stacking': 'Acumulación',
    'core.eligibility': 'Elegibilidad en la selección',
    'core.consumers': 'Sistemas afectados',
    'core.formula': 'Fórmula',
    'core.edges': 'Notas y casos límite',
    'core.unavailable': 'No se ofrece',
    'character.overview': 'Resumen del chasis',
    'character.stats': 'Comparación completa de estadísticas base',
    'character.signature': 'Habilidad distintiva',
    'character.trigger': 'Activación',
    'character.effect': 'Efecto',
    'character.conditions': 'Condiciones',
    'character.edges': 'Casos límite',
    'character.tradeoff': 'Compensación y recomendación',
    'character.availability': 'Disponibilidad',
    'character.model': 'Identidad y modelo',
    'character.value': 'Valor del personaje',
    'character.baseline': 'Valor base',
    'character.delta': 'Diferencia',
    'character.meaning': 'Significado / fórmula',
    'character.maxHp': 'PV máximos',
    'character.damage': 'Daño',
    'character.armor': 'Armadura',
    'character.moveSpeed': 'Velocidad física',
    'character.recommended': 'Arma recomendada',
    'character.availabilityColumn': 'Disponibilidad',
    'badge.provisional': 'Provisional',
    'error.title': 'El contenido seleccionado no está disponible',
    'error.copy': 'Esta variante no se pudo cargar o no superó las comprobaciones de su manifiesto estático. No se muestra contenido de otra variante.',
    'error.retry': 'Reintentar la build seleccionada',
    'loading.status': 'Cargando el contenido seleccionado',
    'empty.category': 'No hay entradas activas en esta categoría.',
    'empty.achievements.demo': 'Los logros no están disponibles en la versión Demo de Steam.',
    'achievement.achieved': 'Conseguido',
    'achievement.locked': 'Bloqueado',
    'achievement.requirement': 'Requisito de desbloqueo',
    'value.true': 'Sí',
    'value.false': 'No',
    'chrome.version': 'Versión del juego',
    'chrome.static': 'Instantánea estática',
    'table.entry': 'Entrada',
    'table.facts': 'Datos',
    'footer': 'Referencia oficial de Voltswarm. El contenido público se extrae de la instantánea inmutable seleccionada.',
  },
};

const factLabels = factLocalization.labels as Record<Locale, Record<string, string>>;
const factValues = factLocalization.values as Record<Locale, Record<string, string>>;
const factUnits = factLocalization.units as Record<Locale, Record<string, string>>;
const hiddenFactKeys = new Set<string>(factLocalization.hiddenFactKeys);

type Route = WikiRoute;

interface LoadedContent {
  manifest: WikiManifest;
  spanish: TranslationCatalog;
}

let requestVersion = 0;
let focusMainAfterRender = false;

function text(locale: Locale, key: string): string {
  return labels[locale][key] ?? key;
}

function localizeSkipLink(locale: Locale): void {
  const skip = document.querySelector<HTMLAnchorElement>('.skip-link');
  if (!skip) return;
  const label = text(locale, 'skip.content');
  skip.textContent = label;
  skip.setAttribute('aria-label', label);
}

function variantLabel(route: Route): string {
  return text(route.locale, route.variant === 'steam-demo' ? 'variant.demo' : 'variant.full');
}

function activateMainContent(): void {
  const main = app.querySelector<HTMLElement>('main#main-content');
  if (!main) {
    focusMainAfterRender = true;
    return;
  }
  // Keep the intent through any in-flight loading -> success/error replacement.
  focusMainAfterRender = true;
  window.history.replaceState({}, '', `${canonicalWikiHref(parseRoute())}#main-content`);
  main.scrollIntoView({ block: 'start' });
  main.focus({ preventScroll: true });
}

function parseRoute(): Route {
  return parseRouteLocation(window.location.pathname, window.location.search).route;
}

function href(route: Route): string {
  return canonicalWikiHref(route);
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
}

function isValidPublicFactValue(value: unknown): boolean {
  if (value === null) return false;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isValidPublicFactValue);
  if (value && typeof value === 'object') return Object.values(value).every(isValidPublicFactValue);
  return true;
}

function hasValidVisualRoles(entry: WikiEntry): boolean {
  const refs = entry.visual?.assetRefs ?? [];
  const roles = entry.visual?.assetRoles;
  if (refs.length < 2) return roles === undefined;
  return Array.isArray(roles) && roles.length === refs.length && roles.every((role) => visualAssetRoleIds.includes(role));
}

function isManifest(value: unknown, variant: VariantId): value is WikiManifest {
  if (!value || typeof value !== 'object') return false;
  const manifest = value as Partial<WikiManifest>;
  const baseValid = manifest.schemaVersion === 1
    && manifest.variant === variant
    && typeof manifest.gameVersion === 'string'
    && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.gameVersion)
    && manifest.gameVersionSource?.file === 'package.json'
    && manifest.gameVersionSource.symbol === 'version'
    && typeof manifest.sourceBuildVersion === 'string'
    && /^git:[0-9a-f]{40}$/.test(manifest.sourceBuildVersion)
    && Array.isArray(manifest.entries)
    && manifest.entries.every((entry) => entry.availability === 'active' && typeof entry.id === 'string' && categoryIds.includes(entry.category) && Array.isArray(entry.facts) && entry.facts.every((fact) => isValidPublicFactValue(fact.value)) && hasValidVisualRoles(entry));
  if (!baseValid || !manifest.modTiers || !Array.isArray(manifest.modTiers.palette) || !Array.isArray(manifest.modTiers.entries)) return false;
  if (manifest.modTiers.registrySource?.file !== 'src/mods.ts' || manifest.modTiers.registrySource.symbol !== 'MOD_REGISTRY') return false;
  if (manifest.modTiers.palette.length !== modTierIds.length || manifest.modTiers.entries.length !== 17) return false;
  const paletteValid = manifest.modTiers.palette.every((item, index) => {
    const tier = modTierIds[index];
    return item?.tier === tier
      && typeof item.color === 'string'
      && /^#[0-9a-f]{6}$/.test(item.color)
      && item.source?.file === 'src/mods.ts'
      && item.source.symbol === `TIER_COLORS.${tier}`;
  });
  if (!paletteValid) return false;
  const projected = new Map<string, ModTierId>();
  for (const item of manifest.modTiers.entries) {
    if (
      typeof item?.id !== 'string'
      || projected.has(item.id)
      || !modTierIds.includes(item.tier)
      || item.source?.file !== 'src/mods.ts'
      || item.source.symbol !== `MOD_REGISTRY.${item.id}.tier`
    ) return false;
    projected.set(item.id, item.tier);
  }
  const mods = manifest.entries?.filter((entry) => entry.category === 'mods') ?? [];
  return mods.length === projected.size && mods.every((entry) => {
    const id = entry.id.replace(/^mod\./, '');
    const tierFacts = entry.facts.filter((fact) => fact.key === 'tier');
    return projected.has(id)
      && tierFacts.length === 1
      && tierFacts[0].value === projected.get(id)
      && tierFacts[0].source?.file === 'src/mods.ts'
      && tierFacts[0].source.symbol === `MOD_REGISTRY.${id}.tier`;
  });
}

function isTranslationCatalog(value: unknown, variant: VariantId): value is TranslationCatalog {
  if (!value || typeof value !== 'object') return false;
  const catalog = value as Partial<TranslationCatalog>;
  return catalog.schemaVersion === 1 && catalog.variant === variant && catalog.locale === 'es' && !!catalog.copy;
}

async function loadSelectedVariant(variant: VariantId): Promise<LoadedContent> {
  const [manifestResponse, spanishResponse] = await Promise.all([
    fetch(`/content/${variant}.json`, { cache: 'no-store' }),
    fetch(`/content/${variant}.es.json`, { cache: 'no-store' }),
  ]);
  if (!manifestResponse.ok || !spanishResponse.ok) throw new Error('Selected snapshot files are unavailable.');
  const [manifestValue, spanishValue]: unknown[] = await Promise.all([manifestResponse.json(), spanishResponse.json()]);
  if (!isManifest(manifestValue, variant) || !isTranslationCatalog(spanishValue, variant)) {
    throw new Error('Selected snapshot failed static validation.');
  }
  const requiredCopyIds = [...collectCopyIds(manifestValue.entries)];
  if (requiredCopyIds.some((id) => !manifestValue.copy.en[id] || !spanishValue.copy[id])) {
    throw new Error('Selected snapshot contains unresolved public copy.');
  }
  return { manifest: manifestValue, spanish: spanishValue };
}

function contentCopy(content: LoadedContent, locale: Locale, copyId: string): string {
  return locale === 'es' ? content.spanish.copy[copyId] : content.manifest.copy.en[copyId];
}

function categoryLabel(locale: Locale, category: CategoryId): string {
  return text(locale, `nav.${category}`);
}

function isCopyValue(value: unknown): value is CopyValue {
  return Boolean(value)
    && typeof value === 'object'
    && typeof (value as Partial<CopyValue>).copyId === 'string';
}

function collectCopyIds(value: unknown, output = new Set<string>()): Set<string> {
  if (!value || typeof value !== 'object') return output;
  if (!Array.isArray(value) && isCopyValue(value)) output.add(value.copyId);
  for (const nested of Array.isArray(value) ? value : Object.values(value)) collectCopyIds(nested, output);
  return output;
}

type NumericFactFormat = {
  style: 'number' | 'unit' | 'percent' | 'multiplier' | 'color';
  scale?: number;
  signDisplay?: 'auto' | 'always';
  unit?: Record<Locale, string>;
  suffix?: Record<Locale, string>;
};

const numericFactFormats = factLocalization.numericFormats as Record<string, NumericFactFormat>;

function localizedNumber(locale: Locale, value: number, signDisplay: 'auto' | 'always' = 'auto'): string {
  return new Intl.NumberFormat(locale === 'es' ? 'es-ES' : 'en-US', {
    maximumFractionDigits: 3,
    signDisplay,
  }).format(value);
}

function formatNumericFactValue(key: string, value: number, locale: Locale): string {
  const format = numericFactFormats[key];
  if (!format) throw new Error(`Missing numeric display semantics for fact key '${key}'.`);
  if (!Number.isFinite(value)) throw new Error(`Non-finite numeric fact value for '${key}'.`);
  if (format.style === 'color') {
    if (!Number.isInteger(value) || value < 0 || value > 0xffffff) throw new Error(`Invalid RGB color value for fact key '${key}'.`);
    return `#${value.toString(16).padStart(6, '0')}`;
  }
  const scaled = value * (format.scale ?? 1);
  const number = localizedNumber(locale, scaled, format.signDisplay);
  if (format.style === 'number') return number;
  if (format.style === 'multiplier') return `×${number}`;
  if (format.style === 'unit') {
    const unit = format.unit?.[locale];
    if (!unit) throw new Error(`Missing ${locale} numeric unit for fact key '${key}'.`);
    return `${number} ${unit}`;
  }
  if (format.style === 'percent') {
    const suffix = format.suffix?.[locale];
    return `${number}%${suffix ? ` ${suffix}` : ''}`;
  }
  throw new Error(`Unsupported numeric display style for fact key '${key}'.`);
}

function formatValue(content: LoadedContent, value: unknown, locale: Locale, numericKey: string): string {
  if (isCopyValue(value)) return contentCopy(content, locale, value.copyId);
  if (typeof value === 'number') return formatNumericFactValue(numericKey, value, locale);
  if (typeof value === 'string') {
    if (/^#[0-9a-f]{6}$/i.test(value)) return value;
    const translated = factValues[locale][value];
    if (!translated) throw new Error(`Missing ${locale} fact-value localization for '${value}'.`);
    return translated;
  }
  if (typeof value === 'boolean') return text(locale, value ? 'value.true' : 'value.false');
  if (Array.isArray(value)) return value.map((item) => formatValue(content, item, locale, numericKey)).join(' · ');
  if (value && typeof value === 'object') {
    return Object.entries(value).map(([key, item]) => `${humanize(key, locale)}: ${formatValue(content, item, locale, key)}`).join(' · ');
  }
  return JSON.stringify(value);
}

function humanize(key: string, locale: Locale): string {
  const translated = factLabels[locale][key];
  if (!translated) throw new Error(`Missing ${locale} fact-label localization for '${key}'.`);
  return translated;
}

function currentState(hrefValue: string, active: boolean): string {
  if (!active) return '';
  const current = canonicalWikiHref(parseRoute());
  return ` aria-current="${hrefValue === current ? 'page' : 'true'}"`;
}

function publicFacts(entry: WikiEntry): WikiEntry['facts'] {
  return publicFactsForCategory(entry.category, entry.facts, hiddenFactKeys);
}

function achievementRequirement(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  return entry.copy.descriptionId ? contentCopy(content, locale, entry.copy.descriptionId) : '';
}

function entryName(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  return contentCopy(content, locale, entry.copy.nameId);
}

function assetMarkup(content: LoadedContent, locale: Locale, entry: WikiEntry, compact = false): string {
  const name = escapeHtml(entryName(content, locale, entry));
  if (entry.visual.treatment === 'approved-asset') {
    const asset = compact && entry.visual.thumbnailRef ? entry.visual.thumbnailRef : entry.visual.assetRefs[0];
    const categoryFrame = (entry.category === 'enemies' || entry.category === 'bosses')
      ? ` asset-frame--${entry.category}`
      : '';
    return `<div class="asset-frame${categoryFrame}${compact ? ' asset-frame--compact' : ''}"><img src="/${encodeURI(asset)}" alt="${name}" loading="${compact ? 'lazy' : 'eager'}" decoding="async" fetchpriority="${compact ? 'low' : 'high'}" /></div>`;
  }
  return `<div class="voxel-mark ${compact ? 'voxel-mark--compact' : ''}" aria-label="${name}" role="img"><span></span><span></span><span></span></div>`;
}

function entryLink(route: Route, entry: WikiEntry): string {
  return href({ ...route, category: entry.category, entryId: entry.id });
}

function badge(entry: WikiEntry, locale: Locale): string {
  return entry.provisional ? `<span class="badge badge--provisional">${escapeHtml(text(locale, 'badge.provisional'))}</span>` : '';
}

interface ModTierPresentation {
  tier: ModTierId;
  color: string;
}

function modTierPresentation(content: LoadedContent, entry: WikiEntry): ModTierPresentation | null {
  if (entry.category !== 'mods') return null;
  const id = entry.id.replace(/^mod\./, '');
  const tierFacts = entry.facts.filter((fact) => fact.key === 'tier');
  if (tierFacts.length !== 1) return null;
  const [fact] = tierFacts;
  if (
    typeof fact.value !== 'string'
    || !modTierIds.includes(fact.value as ModTierId)
    || fact.source?.file !== 'src/mods.ts'
    || fact.source.symbol !== `MOD_REGISTRY.${id}.tier`
  ) return null;
  const tier = fact.value as ModTierId;
  const projected = content.manifest.modTiers.entries.find((item) => item.id === id);
  const palette = content.manifest.modTiers.palette.find((item) => item.tier === tier);
  if (projected?.tier !== tier || !palette || !/^#[0-9a-f]{6}$/.test(palette.color)) return null;
  return { tier, color: palette.color };
}

function modTierBadge(content: LoadedContent, locale: Locale, tier: ModTierPresentation | null): string {
  if (!tier) return '';
  return `<span class="badge mod-tier-badge">${escapeHtml(contentCopy(content, locale, `cores.tier.${tier.tier}.name`))}</span>`;
}

function modTierStyle(tier: ModTierPresentation | null): string {
  return tier ? ` style="--tier-color: ${tier.color}"` : '';
}

function sortCatalogueEntries(content: LoadedContent, category: CategoryId, entries: WikiEntry[]): WikiEntry[] {
  if (category === 'enemies' && content.manifest.variant === 'full-game') {
    return [...entries].sort((left, right) => fullGameEnemyOrder.indexOf(left.id) - fullGameEnemyOrder.indexOf(right.id));
  }
  if (category !== 'mods') return entries;
  const tierIndex = new Map(content.manifest.modTiers.palette.map((item, index) => [item.tier, index]));
  return [...entries].sort((left, right) => {
    const leftTier = modTierPresentation(content, left);
    const rightTier = modTierPresentation(content, right);
    const tierDifference = (leftTier ? tierIndex.get(leftTier.tier) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER)
      - (rightTier ? tierIndex.get(rightTier.tier) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER);
    return tierDifference || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
  });
}

function coreTierStrip(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  if (!entry.core) return '';
  return `<div class="core-tier-strip">${entry.core.tiers.map((tier) => `<span class="core-tier core-tier--${tier.tier}${tier.available ? '' : ' is-unavailable'}"><b>${escapeHtml(contentCopy(content, locale, tier.name.copyId))}</b><small>${escapeHtml(tier.available ? contentCopy(content, locale, tier.effect.copyId) : text(locale, 'core.unavailable'))}</small></span>`).join('')}</div>`;
}

function sourceRefs(sources: Array<{ file: string; symbol: string }>): string {
  return `<small class="claim-sources">${sources.map((source) => `<code>${escapeHtml(source.file)} · ${escapeHtml(source.symbol)}</code>`).join('')}</small>`;
}

function coreTable(route: Route, content: LoadedContent, entries: WikiEntry[]): string {
  const tierHeaders = entries[0]?.core?.tiers ?? [];
  return `<div class="table-wrap core-table-wrap"><table class="core-table"><thead><tr><th>${escapeHtml(text(route.locale, 'table.entry'))}</th>${tierHeaders.map((tier) => `<th class="core-tier-heading core-tier-heading--${tier.tier}">${escapeHtml(contentCopy(content, route.locale, tier.name.copyId))}</th>`).join('')}<th>${escapeHtml(text(route.locale, 'core.behavior'))}</th></tr></thead><tbody>${entries.map((entry) => `<tr><td data-label="${escapeHtml(text(route.locale, 'table.entry'))}"><a href="${entryLink(route, entry)}">${escapeHtml(entryName(content, route.locale, entry))}</a></td>${entry.core?.tiers.map((tier) => `<td data-label="${escapeHtml(contentCopy(content, route.locale, tier.name.copyId))}" class="core-tier-cell core-tier-cell--${tier.tier}${tier.available ? '' : ' is-unavailable'}">${escapeHtml(tier.available ? contentCopy(content, route.locale, tier.effect.copyId) : text(route.locale, 'core.unavailable'))}</td>`).join('') ?? ''}<td data-label="${escapeHtml(text(route.locale, 'core.behavior'))}">${entry.core ? escapeHtml(contentCopy(content, route.locale, entry.core.behavior.copy.copyId)) : ''}</td></tr>`).join('')}</tbody></table></div>`;
}

function coreDetail(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  const core = entry.core;
  if (!core) return '';
  const mechanics = [
    ['core.behavior', core.behavior],
    ['core.stacking', core.stacking],
    ['core.eligibility', core.eligibility],
    ['core.consumers', core.consumers],
    ...(core.formula ? [['core.formula', core.formula] as const] : []),
  ] as const;
  return `<section class="core-detail"><h2>${escapeHtml(text(locale, 'core.tiers'))}</h2><div class="table-wrap core-detail-table-wrap"><table class="core-detail-table"><thead><tr>${core.tiers.map((tier) => `<th class="core-tier-heading core-tier-heading--${tier.tier}">${escapeHtml(contentCopy(content, locale, tier.name.copyId))}</th>`).join('')}</tr></thead><tbody><tr>${core.tiers.map((tier) => `<td data-label="${escapeHtml(contentCopy(content, locale, tier.name.copyId))}" class="core-tier-cell core-tier-cell--${tier.tier}${tier.available ? '' : ' is-unavailable'}"><strong>${escapeHtml(tier.available ? contentCopy(content, locale, tier.effect.copyId) : text(locale, 'core.unavailable'))}</strong>${sourceRefs([...tier.magnitudeSources, ...tier.availabilitySources])}</td>`).join('')}</tr></tbody></table></div><h2>${escapeHtml(text(locale, 'core.mechanics'))}</h2><dl class="core-mechanics">${mechanics.map(([label, item]) => `<div><dt>${escapeHtml(text(locale, label))}</dt><dd>${escapeHtml(contentCopy(content, locale, item.copy.copyId))}${sourceRefs(item.sources)}</dd></div>`).join('')}${core.edgeNotes.length ? `<div><dt>${escapeHtml(text(locale, 'core.edges'))}</dt><dd><ul>${core.edgeNotes.map((note) => `<li>${escapeHtml(contentCopy(content, locale, note.copy.copyId))}${sourceRefs(note.sources)}</li>`).join('')}</ul></dd></div>` : ''}</dl></section>`;
}

function detailAssets(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  if (entry.visual.treatment !== 'approved-asset' || entry.visual.assetRefs.length < 2) return assetMarkup(content, locale, entry);
  const name = escapeHtml(entryName(content, locale, entry));
  const roleLabels: Record<Locale, Record<VisualAssetRole, string>> = {
    en: {
      portrait: 'Portrait', front: 'Front view', side: 'Side view', back: 'Back view', top: 'Top view', 'technical-side': 'Technical side view',
      'deployed-front': 'Deployed front view', 'deployed-side': 'Deployed side view', 'deployed-back': 'Deployed back view',
      'closed-front': 'Closed front view', 'closed-side': 'Closed side view', 'closed-back': 'Closed back view',
      'ground-texture': 'Scrapyard ground texture', 'arena-wall': 'Scrapyard arena wall', achieved: 'Achieved', locked: 'Locked',
    },
    es: {
      portrait: 'Retrato', front: 'Vista frontal', side: 'Vista lateral', back: 'Vista trasera', top: 'Vista superior', 'technical-side': 'Vista lateral técnica',
      'deployed-front': 'Vista frontal desplegada', 'deployed-side': 'Vista lateral desplegada', 'deployed-back': 'Vista trasera desplegada',
      'closed-front': 'Vista frontal cerrada', 'closed-side': 'Vista lateral cerrada', 'closed-back': 'Vista trasera cerrada',
      'ground-texture': 'Textura del suelo del Desguace', 'arena-wall': 'Muro de la arena del Desguace', achieved: 'Conseguido', locked: 'Bloqueado',
    },
  };
  const roles = entry.visual.assetRoles;
  if (!roles || roles.length !== entry.visual.assetRefs.length) throw new Error(`Missing gallery visual-role inventory for '${entry.id}'.`);
  const categoryFrame = (entry.category === 'enemies' || entry.category === 'bosses')
    ? ` asset-frame--${entry.category}`
    : '';
  return `<div class="asset-gallery">${entry.visual.assetRefs.map((asset, index) => {
    const role = roles[index];
    const label = roleLabels[locale][role];
    if (!label) throw new Error(`Missing ${locale} gallery role localization for '${role}'.`);
    const principal = index === 0;
    return `<figure class="asset-frame${categoryFrame}"><img src="/${encodeURI(asset)}" alt="${name}: ${escapeHtml(label)}" loading="${principal ? 'eager' : 'lazy'}" decoding="async" fetchpriority="${principal ? 'high' : 'low'}"><figcaption>${escapeHtml(label)}</figcaption></figure>`;
  }).join('')}</div>`;
}

function formatFactValue(content: LoadedContent, fact: WikiEntry['facts'][number], locale: Locale): string {
  return formatValue(content, fact.value, locale, fact.key);
}

function characterRow(entry: WikiEntry, id: string) {
  return entry.character?.stats.find((row) => row.id === id);
}

function characterNumber(locale: Locale, row: NonNullable<WikiEntry['character']>['stats'][number], field: 'value' | 'baseline' | 'delta'): string {
  const raw = row[field];
  const formatter = new Intl.NumberFormat(locale === 'es' ? 'es-ES' : 'en-US', { maximumFractionDigits: 3, signDisplay: field === 'delta' ? 'always' : 'auto' });
  if (field === 'delta' && row.display.kind === 'multiplier') return `${formatter.format(raw * 100)}%`;
  if (row.display.kind === 'chance-fraction' || row.display.kind === 'fraction-percent') return `${formatter.format(raw * 100)}%`;
  if (row.display.kind === 'percentage-points') return `${formatter.format(raw)}%`;
  if (row.display.kind === 'multiplier') return `${locale === 'es' ? '×' : 'x'}${formatter.format(raw)}`;
  const unit = row.display.unit ? factUnits[locale][row.display.unit] : undefined;
  if (row.display.unit && !unit) throw new Error(`Missing ${locale} character-stat unit localization for '${row.display.unit}'.`);
  return `${formatter.format(raw)}${unit ? ` ${unit}` : ''}`;
}

function sourcedCopy(content: LoadedContent, locale: Locale, item: NonNullable<WikiEntry['character']>['tradeoff']): string {
  return `${escapeHtml(contentCopy(content, locale, item.copy.copyId))}${sourceRefs(item.sources)}`;
}

function characterIcon(variant: VariantId, visual: CharacterVisualReference | undefined, className = ''): string {
  const sourceValid = visual?.relationship === 'exact-stat'
    ? visual.source?.file === 'src/hud.ts' && /^STAT_ICON_IMAGES\.[A-Za-z]+$/.test(visual.source.symbol)
    : visual?.relationship === 'exact-physical-stat'
      ? visual.source?.file === 'src/characters.ts' && /^characterStatRows\.(max-hp|move-speed)\.icon$/.test(visual.source.symbol)
      : visual?.relationship === 'signature'
        ? (visual.source?.file === 'src/hud.ts' || visual.source?.file === 'src/characters.ts')
        : visual?.relationship === 'tradeoff'
          ? (visual.source?.file === 'src/hud.ts' || visual.source?.file === 'src/characters.ts')
          : visual?.relationship === 'recommendedWeapon'
            ? visual.source?.file === 'src/hud.ts' && /^WEAPON_ICON_IMAGES\.[a-z-]+$/.test(visual.source.symbol)
            : false;
  if (!visual || typeof visual.assetRef !== 'string' || !visual.assetRef.startsWith(`assets/${variant}/assets/2d/`)
    || !sourceValid) return '';
  return `<img class="character-ref-icon${className ? ` ${className}` : ''}" src="/${escapeHtml(visual.assetRef)}" alt="" aria-hidden="true" loading="lazy" decoding="async" fetchpriority="low">`;
}

function characterCardFacts(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  if (!entry.character) return '';
  const rows = ['physical-max-hp', 'damage', 'armor', 'physical-move-speed'].map((id) => characterRow(entry, id));
  const labels = ['character.maxHp', 'character.damage', 'character.armor', 'character.moveSpeed'];
  return `<div class="character-card-facts">${rows.map((row, index) => row ? `<span><b>${characterIcon(content.manifest.variant, row.visual, 'character-ref-icon--card')}${escapeHtml(text(locale, labels[index]))}</b>${escapeHtml(index === 1 ? characterNumber(locale, row, 'delta') : characterNumber(locale, row, 'value'))}</span>` : '').join('')}</div><span class="signature-badge">${escapeHtml(contentCopy(content, locale, entry.character.signature.badge.copyId))}</span>`;
}

function characterTable(route: Route, content: LoadedContent, entries: WikiEntry[]): string {
  const cell = (entry: WikiEntry, id: string, field: 'value' | 'delta' = 'value') => {
    const row = characterRow(entry, id);
    return row ? escapeHtml(characterNumber(route.locale, row, field)) : '—';
  };
  const header = (id: string, label: string) => {
    const row = entries.map((entry) => characterRow(entry, id)).find(Boolean);
    return `<span class="character-label-with-icon">${characterIcon(route.variant, row?.visual, 'character-ref-icon--table')}${escapeHtml(text(route.locale, label))}</span>`;
  };
  return `<div class="table-wrap character-table-wrap"><table class="character-table"><thead><tr><th>${escapeHtml(text(route.locale, 'nav.characters'))}</th><th>${header('physical-max-hp', 'character.maxHp')}</th><th>${header('damage', 'character.damage')}</th><th>${header('armor', 'character.armor')}</th><th>${header('physical-move-speed', 'character.moveSpeed')}</th><th>${escapeHtml(text(route.locale, 'character.signature'))}</th><th>${escapeHtml(text(route.locale, 'character.recommended'))}</th><th>${escapeHtml(text(route.locale, 'character.availabilityColumn'))}</th></tr></thead><tbody>${entries.map((entry) => `<tr><td data-label="${escapeHtml(text(route.locale, 'nav.characters'))}"><a href="${entryLink(route, entry)}">${escapeHtml(entryName(content, route.locale, entry))}</a></td><td data-label="${escapeHtml(text(route.locale, 'character.maxHp'))}">${cell(entry, 'physical-max-hp')}</td><td data-label="${escapeHtml(text(route.locale, 'character.damage'))}">${cell(entry, 'damage', 'delta')}</td><td data-label="${escapeHtml(text(route.locale, 'character.armor'))}">${cell(entry, 'armor')}</td><td data-label="${escapeHtml(text(route.locale, 'character.moveSpeed'))}">${cell(entry, 'physical-move-speed')}</td><td data-label="${escapeHtml(text(route.locale, 'character.signature'))}">${entry.character ? `<span class="character-label-with-icon">${characterIcon(route.variant, entry.character.signature.visual, 'character-ref-icon--table')}${escapeHtml(contentCopy(content, route.locale, entry.character.signature.name.copyId))}</span>` : '—'}</td><td data-label="${escapeHtml(text(route.locale, 'character.recommended'))}">${entry.character ? `<span class="character-label-with-icon">${characterIcon(route.variant, entry.character.recommendation.visual, 'character-ref-icon--table')}${escapeHtml(contentCopy(content, route.locale, entry.character.recommendation.weaponName.copyId))}</span>` : '—'}</td><td data-label="${escapeHtml(text(route.locale, 'character.availabilityColumn'))}">${entry.character ? escapeHtml(contentCopy(content, route.locale, entry.character.availability.summary.copy.copyId)) : '—'}</td></tr>`).join('')}</tbody></table></div>`;
}

function characterDetail(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  const character = entry.character;
  if (!character) return '';
  const stats = character.stats.map((row) => {
    const explanation = [row.meaning ? sourcedCopy(content, locale, row.meaning) : '', row.formula ? sourcedCopy(content, locale, row.formula) : ''].filter(Boolean).join('<br>');
    return `<tr><th scope="row"><span class="character-label-with-icon">${characterIcon(content.manifest.variant, row.visual, 'character-ref-icon--detail')}${escapeHtml(contentCopy(content, locale, row.label.copyId))}</span>${sourceRefs(row.valueSources)}</th><td data-label="${escapeHtml(text(locale, 'character.value'))}">${escapeHtml(characterNumber(locale, row, 'value'))}</td><td data-label="${escapeHtml(text(locale, 'character.baseline'))}">${escapeHtml(characterNumber(locale, row, 'baseline'))}${sourceRefs(row.baselineSources)}</td><td data-label="${escapeHtml(text(locale, 'character.delta'))}">${escapeHtml(characterNumber(locale, row, 'delta'))}</td><td data-label="${escapeHtml(text(locale, 'character.meaning'))}">${explanation || '—'}</td></tr>`;
  }).join('');
  return `<section class="character-detail"><h2>${escapeHtml(text(locale, 'character.overview'))}</h2><div class="character-overview"><span class="signature-badge">${escapeHtml(contentCopy(content, locale, character.signature.badge.copyId))}</span><p>${sourcedCopy(content, locale, character.tradeoff)}</p></div><h2>${escapeHtml(text(locale, 'character.stats'))}</h2><div class="table-wrap character-stat-table-wrap"><table class="character-stat-table"><thead><tr><th>${escapeHtml(text(locale, 'table.entry'))}</th><th>${escapeHtml(text(locale, 'character.value'))}</th><th>${escapeHtml(text(locale, 'character.baseline'))}</th><th>${escapeHtml(text(locale, 'character.delta'))}</th><th>${escapeHtml(text(locale, 'character.meaning'))}</th></tr></thead><tbody>${stats}</tbody></table></div><h2 class="character-module-heading">${characterIcon(content.manifest.variant, character.signature.visual, 'character-ref-icon--module')}${escapeHtml(text(locale, 'character.signature'))}: ${escapeHtml(contentCopy(content, locale, character.signature.name.copyId))}</h2><p class="signature-description">${sourcedCopy(content, locale, character.signature.description)}</p><h2>${escapeHtml(text(locale, 'character.tradeoff'))}</h2><div class="character-split"><div><h3 class="character-module-heading">${characterIcon(content.manifest.variant, character.tradeoff.visual, 'character-ref-icon--module')}${escapeHtml(text(locale, 'character.tradeoff'))}</h3><p>${sourcedCopy(content, locale, character.tradeoff)}</p></div><div><h3 class="character-module-heading">${characterIcon(content.manifest.variant, character.recommendation.visual, 'character-ref-icon--module')}${escapeHtml(text(locale, 'character.recommended'))}: ${escapeHtml(contentCopy(content, locale, character.recommendation.weaponName.copyId))}</h3><p>${sourcedCopy(content, locale, character.recommendation.guidance)}</p></div></div><h2>${escapeHtml(text(locale, 'character.availability'))}</h2><p>${sourcedCopy(content, locale, character.availability.summary)}</p>${sourceRefs([...character.availability.registrySources, ...character.availability.unlockSources, ...character.availability.profileSources])}<h2>${escapeHtml(text(locale, 'character.model'))}</h2><dl class="fact-list"><div><dt>ID</dt><dd><code>${escapeHtml(character.identity.registryId)}</code>${sourceRefs(character.identity.registrySources)}</dd></div><div><dt>${escapeHtml(text(locale, 'character.model'))}</dt><dd><code>${escapeHtml(character.identity.modelKey)}</code>${sourceRefs(character.identity.modelSources)}</dd></div></dl></section>`;
}

function chrome(route: Route, content: LoadedContent): string {
  const { manifest } = content;
  const categoryLinks = categoryIds.map((category) => {
    const active = route.category === category;
    const target = href({ ...route, category, entryId: undefined });
    return `<a class="category-link ${active ? 'is-active' : ''}"${currentState(target, active)} href="${target}">${escapeHtml(categoryLabel(route.locale, category))}</a>`;
  }).join('');
  const variantLinks = variantIds.map((variant) => {
    const labelKey = variant === 'steam-demo' ? 'variant.demo' : 'variant.full';
    const active = route.variant === variant;
    const target = href({ ...route, variant, category: undefined, entryId: undefined });
    return `<a class="variant-button ${active ? 'is-active' : ''}"${currentState(target, active)} href="${target}">${escapeHtml(text(route.locale, labelKey))}</a>`;
  }).join('');
  const alternateLocale: Locale = route.locale === 'en' ? 'es' : 'en';
  return `
    <header class="site-header">
      <div class="topline"><span>${escapeHtml(text(route.locale, 'site.kicker'))}</span><span>${escapeHtml(text(route.locale, 'chrome.static'))}</span></div>
      <div class="brand-row">
        <a class="brand" href="${href({ ...route, category: undefined, entryId: undefined })}"><span class="brand-spark">◈</span><span>${escapeHtml(text(route.locale, 'site.title'))}</span></a>
        <div class="build-readout"><span>${escapeHtml(text(route.locale, 'variant.label'))}: <strong>${escapeHtml(variantLabel(route))}</strong></span><span>${escapeHtml(text(route.locale, 'chrome.version'))}: <code>${escapeHtml(manifest.gameVersion)}</code></span></div>
      </div>
      <div class="control-row">
        <div class="variant-switch" aria-label="${escapeHtml(text(route.locale, 'variant.switch'))}">${variantLinks}</div>
        <a class="language-button" href="${href({ ...route, locale: alternateLocale })}" lang="${alternateLocale}">${alternateLocale === 'es' ? 'ES' : 'EN'}</a>
      </div>
      <nav class="category-nav" aria-label="${escapeHtml(text(route.locale, 'nav.categories'))}"><a class="category-link ${!route.category ? 'is-active' : ''}"${currentState(href({ ...route, category: undefined, entryId: undefined }), !route.category)} href="${href({ ...route, category: undefined, entryId: undefined })}">${escapeHtml(text(route.locale, 'nav.home'))}</a>${categoryLinks}</nav>
      <p class="visually-hidden" role="status" aria-live="polite" data-route-status></p>
    </header>`;
}

function entryCard(route: Route, content: LoadedContent, entry: WikiEntry): string {
  const name = entryName(content, route.locale, entry);
  const description = entry.copy.descriptionId ? contentCopy(content, route.locale, entry.copy.descriptionId) : '';
  const achievement = achievementPresentation(entry.category, description);
  const modTier = modTierPresentation(content, entry);
  const concise = entry.character
    ? characterCardFacts(content, route.locale, entry)
    : entry.core
    ? `${coreTierStrip(content, route.locale, entry)}<span class="entry-card__facts">${escapeHtml(contentCopy(content, route.locale, entry.core.behavior.copy.copyId))}</span>`
    : achievement
    ? ''
    : `<span class="entry-card__facts">${publicFacts(entry).slice(0, 2).map((item) => `${escapeHtml(humanize(item.key, route.locale))}: ${escapeHtml(formatFactValue(content, item, route.locale))}`).join(' · ')}</span>`;
  const cardDescription = achievement?.cardDescription ?? description;
  return `<a class="entry-card${entry.core ? ' entry-card--core' : ''}${entry.character ? ' entry-card--character' : ''}${modTier ? ' entry-card--mod' : ''}"${modTierStyle(modTier)} href="${entryLink(route, entry)}">${assetMarkup(content, route.locale, entry, true)}<div class="entry-card__body"><div class="entry-card__meta">${escapeHtml(categoryLabel(route.locale, entry.category))}${modTierBadge(content, route.locale, modTier)}${badge(entry, route.locale)}</div><h3>${escapeHtml(name)}</h3>${cardDescription ? `<p>${escapeHtml(cardDescription)}</p>` : ''}${concise}</div></a>`;
}

function catalogueRow(route: Route, content: LoadedContent, entry: WikiEntry): string {
  const modTier = modTierPresentation(content, entry);
  const enemyModifier = content.manifest.variant === 'full-game' && entry.category === 'enemies' ? ' catalogue-entry-link--enemy' : '';
  const thumbnailModifier = content.manifest.variant === 'full-game' && entry.category === 'enemies' ? ' catalogue-entry-thumbnail--enemy' : '';
  const thumbnailRef = entry.visual.thumbnailRef ?? entry.visual.assetRefs[0];
  const thumbnail = thumbnailRef ? `<img class="catalogue-entry-thumbnail${thumbnailModifier}" src="/${encodeURI(thumbnailRef)}" alt="" aria-hidden="true" loading="lazy" decoding="async" fetchpriority="low">` : '';
  const achievement = achievementPresentation(entry.category, achievementRequirement(content, route.locale, entry));
  const facts = achievement
    ? `<div><strong>${escapeHtml(text(route.locale, 'achievement.requirement'))}</strong><span>${escapeHtml(achievement.tableRequirement)}</span></div>`
    : publicFacts(entry).map((item) => `<div><strong>${escapeHtml(humanize(item.key, route.locale))}</strong><span>${escapeHtml(formatFactValue(content, item, route.locale))}</span></div>`).join('');
  return `<tr${modTier ? ' class="mod-tier-row"' : ''}${modTierStyle(modTier)}><td><a class="catalogue-entry-link${enemyModifier}" href="${entryLink(route, entry)}">${thumbnail}<span>${escapeHtml(entryName(content, route.locale, entry))}</span></a>${modTierBadge(content, route.locale, modTier)}${badge(entry, route.locale)}</td><td>${facts}</td></tr>`;
}

function searchMarkup(route: Route): string {
  return `<section class="search-panel"><label for="wiki-search">${escapeHtml(text(route.locale, 'search.label'))}</label><input id="wiki-search" type="search" autocomplete="off" value="${escapeHtml(route.query)}" placeholder="${escapeHtml(text(route.locale, 'search.placeholder'))}" data-search-input /><p class="visually-hidden" role="status" aria-live="polite" data-search-status></p><div class="search-results" data-search-results></div></section>`;
}

function activeEntryCount(locale: Locale, count: number): string {
  return `${count} ${text(locale, count === 1 ? 'home.entry' : 'home.entries')}`;
}

function homePage(route: Route, content: LoadedContent): string {
  const groups = categoryIds.map((category) => {
    const entries = content.manifest.entries.filter((entry) => entry.category === category);
    return `<a class="category-panel" href="${href({ ...route, category, entryId: undefined })}"><span class="category-panel__index">${String(categoryIds.indexOf(category) + 1).padStart(2, '0')}</span><h2>${escapeHtml(categoryLabel(route.locale, category))}</h2><span>${escapeHtml(activeEntryCount(route.locale, entries.length))}</span><span class="category-panel__arrow">↗</span></a>`;
  }).join('');
  return `<main id="main-content" tabindex="-1"><section class="hero"><div><p class="eyebrow">${escapeHtml(text(route.locale, 'home.eyebrow'))}</p><h1>${escapeHtml(text(route.locale, 'home.title'))}</h1><p class="hero-copy">${escapeHtml(text(route.locale, 'home.copy'))}</p></div><div class="hero-signal" aria-hidden="true"><i></i><i></i><i></i><i></i></div></section>${searchMarkup(route)}<section class="category-grid-section"><div class="section-heading"><p class="eyebrow">// 01</p><h2>${escapeHtml(text(route.locale, 'home.categories'))}</h2></div><div class="category-grid">${groups}</div></section></main>`;
}

function cataloguePage(route: Route, content: LoadedContent, category: CategoryId): string {
  const entries = sortCatalogueEntries(content, category, content.manifest.entries.filter((entry) => entry.category === category));
  const cards = entries.map((entry) => entryCard(route, content, entry)).join('');
  const rows = entries.map((entry) => catalogueRow(route, content, entry)).join('');
  const cardsHref = href({ ...route, category, entryId: undefined, view: 'cards' });
  const tableHref = href({ ...route, category, entryId: undefined, view: 'table' });
  const summary = activeEntryCount(route.locale, entries.length);
  const emptyKey = category === 'achievements' && route.variant === 'steam-demo' ? 'empty.achievements.demo' : 'empty.category';
  const body = route.view === 'table'
    ? (entries.length === 0 ? `<p class="empty-state" role="status">${escapeHtml(text(route.locale, emptyKey))}</p>` : category === 'cores' ? coreTable(route, content, entries) : category === 'characters' ? characterTable(route, content, entries) : `<div class="table-wrap"><table><thead><tr><th>${escapeHtml(text(route.locale, 'table.entry'))}</th><th>${escapeHtml(text(route.locale, 'table.facts'))}</th></tr></thead><tbody>${rows}</tbody></table></div>`)
    : `<div class="entry-grid">${cards || `<p class="empty-state" role="status">${escapeHtml(text(route.locale, emptyKey))}</p>`}</div>`;
  return `<main id="main-content" tabindex="-1"><section class="catalogue-heading"><p class="eyebrow">// ${String(categoryIds.indexOf(category) + 1).padStart(2, '0')}</p><h1>${escapeHtml(categoryLabel(route.locale, category))}</h1><p>${escapeHtml(summary)}</p><div class="view-switch" aria-label="${escapeHtml(text(route.locale, 'catalogue.view'))}"><a class="${route.view === 'cards' ? 'is-active' : ''}"${currentState(cardsHref, route.view === 'cards')} href="${cardsHref}">${escapeHtml(text(route.locale, 'catalogue.card'))}</a><a class="${route.view === 'table' ? 'is-active' : ''}"${currentState(tableHref, route.view === 'table')} href="${tableHref}">${escapeHtml(text(route.locale, 'catalogue.table'))}</a></div></section>${searchMarkup(route)}${body}</main>`;
}

function detailPage(route: Route, content: LoadedContent, entry: WikiEntry): string {
  const name = entryName(content, route.locale, entry);
  const description = entry.copy.descriptionId ? contentCopy(content, route.locale, entry.copy.descriptionId) : '';
  const back = href({ ...route, category: entry.category, entryId: undefined });
  const modTier = modTierPresentation(content, entry);
  const achievement = achievementPresentation(entry.category, description);
  const isAchievement = achievement !== null;
  const details = entry.character
    ? characterDetail(content, route.locale, entry)
    : entry.core
    ? coreDetail(content, route.locale, entry)
    : isAchievement
    ? `<section><h2>${escapeHtml(text(route.locale, 'achievement.requirement'))}</h2><p class="detail-description">${escapeHtml(achievement.detailRequirement)}</p></section>`
    : `<section><h2>${escapeHtml(text(route.locale, 'detail.facts'))}</h2><dl class="fact-list">${publicFacts(entry).map((item) => `<div><dt>${escapeHtml(humanize(item.key, route.locale))}</dt><dd>${escapeHtml(formatFactValue(content, item, route.locale))}</dd></div>`).join('')}</dl></section>`;
  const provenance = achievement?.showProvenance === false ? '' : `<p class="provenance"><strong>${escapeHtml(text(route.locale, 'detail.provenance'))}</strong><code>${escapeHtml(entry.source.file)} · ${escapeHtml(entry.source.symbol)}</code></p>`;
  const showSummary = achievement?.showDetailSummary ?? true;
  return `<main id="main-content" tabindex="-1"><a class="back-link" href="${back}">← ${escapeHtml(text(route.locale, 'catalogue.back'))} ${escapeHtml(categoryLabel(route.locale, entry.category))}</a><article class="detail-layout${modTier ? ' detail-layout--mod' : ''}"${modTierStyle(modTier)}><div class="detail-visual">${detailAssets(content, route.locale, entry)}${badge(entry, route.locale)}</div><div class="detail-copy"><p class="eyebrow">${escapeHtml(categoryLabel(route.locale, entry.category))}${modTierBadge(content, route.locale, modTier)}</p><h1>${escapeHtml(name)}</h1>${description && showSummary ? `<p class="detail-description">${escapeHtml(description)}</p>` : ''}${details}${provenance}</div></article></main>`;
}

function bindSearch(route: Route, content: LoadedContent): void {
  const input = app.querySelector<HTMLInputElement>('[data-search-input]');
  const results = app.querySelector<HTMLDivElement>('[data-search-results]');
  const status = app.querySelector<HTMLElement>('[data-search-status]');
  if (!input || !results || !status) return;
  const updateCanonicalSearchState = (): void => {
    route.query = normalizeSearchQuery(input.value);
    const currentHash = window.location.hash;
    window.history.replaceState({}, '', `${href(route)}${currentHash}`);
    app.querySelectorAll<HTMLAnchorElement>('a[href^="/?route="]').forEach((link) => {
      const target = new URL(link.href);
      const targetRoute = parseRouteLocation(target.pathname, target.search).route;
      link.setAttribute('href', href({ ...targetRoute, query: route.query }));
    });
  };
  const update = (writeHistory: boolean): void => {
    if (writeHistory) updateCanonicalSearchState();
    const query = normalizeSearchQuery(input.value).toLocaleLowerCase(route.locale);
    if (!query) {
      results.innerHTML = '';
      status.textContent = '';
      return;
    }
    const matches = content.manifest.entries.filter((entry) => {
      const nestedCopy = [...collectCopyIds(entry)].map((copyId) => contentCopy(content, route.locale, copyId));
      const characterValues = entry.character?.stats.flatMap((row) => [
        contentCopy(content, route.locale, row.label.copyId),
        characterNumber(route.locale, row, 'value'),
        characterNumber(route.locale, row, 'baseline'),
        characterNumber(route.locale, row, 'delta'),
      ]) ?? [];
      const haystack = [entryName(content, route.locale, entry), entry.copy.descriptionId ? contentCopy(content, route.locale, entry.copy.descriptionId) : '', categoryLabel(route.locale, entry.category), ...nestedCopy, ...characterValues].join(' ').toLocaleLowerCase(route.locale);
      return haystack.includes(query);
    });
    results.innerHTML = matches.length
      ? matches.map((entry) => `<a href="${entryLink(route, entry)}"><span>${escapeHtml(categoryLabel(route.locale, entry.category))}</span><strong>${escapeHtml(entryName(content, route.locale, entry))}</strong></a>`).join('')
      : `<p>${escapeHtml(text(route.locale, 'search.empty'))}</p>`;
    status.textContent = `${matches.length} ${text(route.locale, matches.length === 1 ? 'search.result.one' : 'search.result.many')}`;
  };
  input.addEventListener('input', () => update(true));
  update(false);
}

function footer(route: Route): string {
  return `<footer class="site-footer"><span>◈</span><p>${escapeHtml(text(route.locale, 'footer'))}</p></footer>`;
}

function renderError(route: Route): void {
  document.documentElement.lang = route.locale;
  localizeSkipLink(route.locale);
  document.title = `${text(route.locale, 'error.title')} · Voltswarm Wiki`;
  app.innerHTML = `<main id="main-content" tabindex="-1" class="error-shell"><section class="error-card"><p class="eyebrow">${escapeHtml(text(route.locale, 'variant.label'))}: ${escapeHtml(variantLabel(route))}</p><h1>${escapeHtml(text(route.locale, 'error.title'))}</h1><p>${escapeHtml(text(route.locale, 'error.copy'))}</p><button type="button" data-retry>${escapeHtml(text(route.locale, 'error.retry'))}</button></section></main>`;
  app.querySelector<HTMLButtonElement>('[data-retry]')?.addEventListener('click', () => {
    focusMainAfterRender = true;
    void render();
  });
  if (focusMainAfterRender) {
    app.querySelector<HTMLElement>('main#main-content')?.focus();
    focusMainAfterRender = false;
  }
}

async function render(): Promise<void> {
  let route = parseRoute();
  const thisRequest = ++requestVersion;
  document.documentElement.lang = route.locale;
  localizeSkipLink(route.locale);
  app.innerHTML = `<main id="main-content" tabindex="-1" class="loading-shell" aria-busy="true"><p class="visually-hidden" role="status" aria-live="polite">${escapeHtml(text(route.locale, 'loading.status'))}</p><span></span><span></span><span></span></main>`;
  try {
    const content = await loadSelectedVariant(route.variant);
    if (thisRequest !== requestVersion) return;
    const resolvedRoute = normalizeResolvedRoute(route, content.manifest.entries);
    if (resolvedRoute !== route) {
      route = resolvedRoute;
      focusMainAfterRender = true;
    }
    const canonicalUrl = href(route);
    if (`${window.location.pathname}${window.location.search}` !== canonicalUrl) {
      window.history.replaceState({}, '', `${canonicalUrl}${window.location.hash}`);
    }
    document.documentElement.lang = route.locale;
    let page = homePage(route, content);
    if (route.category && route.entryId) {
      const entry = content.manifest.entries.find((candidate) => candidate.id === route.entryId && candidate.category === route.category);
      page = entry ? detailPage(route, content, entry) : cataloguePage(route, content, route.category);
    } else if (route.category) {
      page = cataloguePage(route, content, route.category);
    }
    app.innerHTML = `${chrome(route, content)}${page}${footer(route)}`;
    const selectedEntry = route.entryId
      ? content.manifest.entries.find((entry) => entry.id === route.entryId && entry.category === route.category)
      : undefined;
    const pageName = selectedEntry
      ? entryName(content, route.locale, selectedEntry)
      : route.category ? categoryLabel(route.locale, route.category) : text(route.locale, 'nav.home');
    document.title = `${pageName} · ${variantLabel(route)} · Voltswarm Wiki`;
    localizeSkipLink(route.locale);
    bindSearch(route, content);
    const routeStatus = app.querySelector<HTMLElement>('[data-route-status]');
    if (routeStatus) routeStatus.textContent = pageName;
    if (focusMainAfterRender) {
      app.querySelector<HTMLElement>('main#main-content')?.focus();
      focusMainAfterRender = false;
    }
  } catch {
    if (thisRequest === requestVersion) renderError(route);
  }
}

window.addEventListener('popstate', () => {
  focusMainAfterRender = true;
  void render();
});
window.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="/"]');
  if (!link || link.classList.contains('skip-link') || link.hash || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target) return;
  const url = new URL(link.href);
  if (url.origin !== window.location.origin) return;
  event.preventDefault();
  window.history.pushState({}, '', `${url.pathname}${url.search}`);
  focusMainAfterRender = true;
  void render();
});

function handleSkipActivation(event: MouseEvent | KeyboardEvent): void {
  const target = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('.skip-link') : null;
  if (!target) return;
  if (event instanceof KeyboardEvent && event.key !== 'Enter') return;
  event.preventDefault();
  event.stopImmediatePropagation();
  activateMainContent();
}

document.addEventListener('click', handleSkipActivation, true);
document.addEventListener('keydown', handleSkipActivation, true);

void render();
