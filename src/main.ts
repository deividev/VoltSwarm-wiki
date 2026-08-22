import './style.css';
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
  type WikiEntry,
  type WikiManifest,
} from './types';

const mount = document.querySelector<HTMLDivElement>('#app');

if (!mount) throw new Error('The wiki app mount point is unavailable.');

const app: HTMLDivElement = mount;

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
    'variant.label': 'Active content',
    'variant.demo': 'Steam Demo',
    'variant.full': 'Full game',
    'variant.switch': 'Choose content build',
    'language.switch': 'Language',
    'search.label': 'Search this active build',
    'search.placeholder': 'Search active content',
    'search.empty': 'No active entries match this search.',
    'home.eyebrow': 'Verified public catalogue',
    'home.title': 'The active swarm, exactly as sourced.',
    'home.copy': 'Browse the selected build without combining data, visuals, or versions from another variant.',
    'home.categories': 'Explore active content',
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
    'enemy.visualVariants': 'Map visual variants',
    'enemy.playableIdentities': 'playable identities',
    'enemy.foundryVisualVariants': 'Swarm Foundry visual variants',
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
    'empty.category': 'No active entries are available in this category.',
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
    'variant.label': 'Contenido activo',
    'variant.demo': 'Demo de Steam',
    'variant.full': 'Juego completo',
    'variant.switch': 'Elegir build de contenido',
    'language.switch': 'Idioma',
    'search.label': 'Buscar en esta build activa',
    'search.placeholder': 'Buscar contenido activo',
    'search.empty': 'No hay entradas activas que coincidan con la búsqueda.',
    'home.eyebrow': 'Catálogo público verificado',
    'home.title': 'El enjambre activo, exactamente como se extrae.',
    'home.copy': 'Explora la build seleccionada sin combinar datos, visuales ni versiones de otra variante.',
    'home.categories': 'Explorar contenido activo',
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
    'enemy.visualVariants': 'Variantes visuales por mapa',
    'enemy.playableIdentities': 'identidades jugables',
    'enemy.foundryVisualVariants': 'variantes visuales de Fundición del Enjambre',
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
    'empty.category': 'No hay entradas activas en esta categoría.',
    'chrome.version': 'Versión del juego',
    'chrome.static': 'Instantánea estática',
    'table.entry': 'Entrada',
    'table.facts': 'Datos',
    'footer': 'Referencia oficial de Voltswarm. El contenido público se extrae de la instantánea inmutable seleccionada.',
  },
};

const factLabels: Record<Locale, Record<string, string>> = {
  en: {
    maxHp: 'Max HP',
    moveSpeed: 'Move speed',
    modelKey: 'Model key',
    stats: 'Stats',
    signatureName: 'Signature name',
    signatureDescription: 'Signature description',
    signatureBadge: 'Signature badge',
    tradeoff: 'Tradeoff',
    recommendedWeapon: 'Recommended weapon',
    unlock: 'Unlock',
    rawContactDamage: 'Raw contact damage',
    eliteContactDamageMultiplier: 'Elite contact multiplier',
    eliteRawContactDamage: 'Elite raw contact damage',
    rawProjectileDamage: 'Raw projectile damage',
    rawBurstProjectileDamage: 'Raw burst projectile damage',
    dischargeDamageMaxHpFraction: 'Discharge damage',
  },
  es: {
    maxHp: 'Vida maxima',
    moveSpeed: 'Velocidad de movimiento',
    modelKey: 'Clave de modelo',
    stats: 'Estadisticas',
    signatureName: 'Nombre de habilidad distintiva',
    signatureDescription: 'Descripcion de habilidad distintiva',
    signatureBadge: 'Insignia de habilidad distintiva',
    tradeoff: 'Contrapartida',
    recommendedWeapon: 'Arma recomendada',
    unlock: 'Desbloqueo',
    rawContactDamage: 'Dano de contacto base',
    eliteContactDamageMultiplier: 'Multiplicador de contacto de elite',
    eliteRawContactDamage: 'Dano de contacto base de elite',
    rawProjectileDamage: 'Dano de proyectil base',
    rawBurstProjectileDamage: 'Dano de proyectil en rafaga base',
    dischargeDamageMaxHpFraction: 'Daño de descarga',
  },
};

interface Route {
  variant: VariantId;
  locale: Locale;
  category?: CategoryId;
  entryId?: string;
  view: 'cards' | 'table';
}

interface LoadedContent {
  manifest: WikiManifest;
  spanish: TranslationCatalog;
}

let requestVersion = 0;

function text(locale: Locale, key: string): string {
  return labels[locale][key] ?? key;
}

function parseRoute(): Route {
  const segments = window.location.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const requestedVariant = segments[0];
  const variant = variantIds.includes(requestedVariant as VariantId) ? requestedVariant as VariantId : 'full-game';
  const requestedCategory = segments[1];
  const category = categoryIds.includes(requestedCategory as CategoryId) ? requestedCategory as CategoryId : undefined;
  const requestedLocale = new URLSearchParams(window.location.search).get('lang');
  const locale: Locale = requestedLocale === 'es' ? 'es' : 'en';
  const requestedView = new URLSearchParams(window.location.search).get('view');
  return {
    variant,
    locale,
    category,
    entryId: category && segments[2] ? segments[2] : undefined,
    view: requestedView === 'table' ? 'table' : 'cards',
  };
}

function href(route: Route): string {
  const segments: string[] = [route.variant];
  if (route.category) segments.push(route.category);
  if (route.entryId) segments.push(route.entryId);
  const path = segments.map(encodeURIComponent).join('/');
  const parameters = new URLSearchParams();
  if (route.locale === 'es') parameters.set('lang', 'es');
  if (route.category && !route.entryId && route.view === 'table') parameters.set('view', 'table');
  const query = parameters.toString();
  return `/${path}${query ? `?${query}` : ''}`;
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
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
    && manifest.entries.every((entry) => entry.availability === 'active' && typeof entry.id === 'string' && categoryIds.includes(entry.category) && Array.isArray(entry.facts));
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

function formatValue(content: LoadedContent, value: unknown, locale: Locale): string {
  if (isCopyValue(value)) return contentCopy(content, locale, value.copyId);
  if (typeof value === 'number') return new Intl.NumberFormat(locale === 'es' ? 'es-ES' : 'en-US', { maximumFractionDigits: 3 }).format(value);
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) return value.map((item) => formatValue(content, item, locale)).join(' · ');
  if (value && typeof value === 'object') {
    return Object.entries(value).map(([key, item]) => `${key}: ${formatValue(content, item, locale)}`).join(' · ');
  }
  return JSON.stringify(value);
}

function humanize(key: string, locale: Locale): string {
  const translated = factLabels[locale][key];
  if (translated) return translated;
  return key.replaceAll(/([a-z])([A-Z])/g, '$1 $2').replaceAll('-', ' ');
}

function entryName(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  return contentCopy(content, locale, entry.copy.nameId);
}

function assetMarkup(content: LoadedContent, locale: Locale, entry: WikiEntry, compact = false): string {
  const name = escapeHtml(entryName(content, locale, entry));
  if (entry.visual.treatment === 'approved-asset') {
    const asset = entry.visual.assetRefs[0];
    const categoryFrame = (entry.category === 'enemies' || entry.category === 'bosses')
      ? ` asset-frame--${entry.category}`
      : '';
    return `<div class="asset-frame${categoryFrame}${compact ? ' asset-frame--compact' : ''}"><img src="/${encodeURI(asset)}" alt="${name}" /></div>`;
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

function formatFactValue(content: LoadedContent, fact: WikiEntry['facts'][number], locale: Locale): string {
  if (fact.key === 'dischargeDamageMaxHpFraction' && typeof fact.value === 'number') {
    return `${new Intl.NumberFormat(locale === 'es' ? 'es-ES' : 'en-US', { style: 'percent', maximumFractionDigits: 0 }).format(fact.value)} ${locale === 'es' ? 'de los PV máximos' : 'of max HP'}`;
  }
  return formatValue(content, fact.value, locale);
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
  if (row.display.kind === 'multiplier') return `x${formatter.format(raw)}`;
  return `${formatter.format(raw)}${row.display.unit ? ` ${row.display.unit}` : ''}`;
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
        ? visual.source?.file === 'src/hud.ts' && visual.source.symbol === 'Hud.renderCharacterRoster.signature.icon'
        : visual?.relationship === 'tradeoff'
          ? visual.source?.file === 'src/hud.ts' && visual.source.symbol === 'Hud.renderCharacterRoster.tradeoff.icon'
          : visual?.relationship === 'recommendedWeapon'
            ? visual.source?.file === 'src/hud.ts' && visual.source.symbol === 'WEAPON_ICON_IMAGES.bolt'
            : false;
  if (!visual || typeof visual.assetRef !== 'string' || !visual.assetRef.startsWith(`assets/${variant}/assets/2d/`)
    || !sourceValid) return '';
  return `<img class="character-ref-icon${className ? ` ${className}` : ''}" src="/${escapeHtml(visual.assetRef)}" alt="" aria-hidden="true">`;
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
  return `<section class="character-detail"><h2>${escapeHtml(text(locale, 'character.overview'))}</h2><div class="character-overview"><span class="signature-badge">${escapeHtml(contentCopy(content, locale, character.signature.badge.copyId))}</span><p>${sourcedCopy(content, locale, character.tradeoff)}</p></div><h2>${escapeHtml(text(locale, 'character.stats'))}</h2><div class="table-wrap character-stat-table-wrap"><table class="character-stat-table"><thead><tr><th>${escapeHtml(text(locale, 'table.entry'))}</th><th>${escapeHtml(text(locale, 'character.value'))}</th><th>${escapeHtml(text(locale, 'character.baseline'))}</th><th>${escapeHtml(text(locale, 'character.delta'))}</th><th>${escapeHtml(text(locale, 'character.meaning'))}</th></tr></thead><tbody>${stats}</tbody></table></div><h2 class="character-module-heading">${characterIcon(content.manifest.variant, character.signature.visual, 'character-ref-icon--module')}${escapeHtml(text(locale, 'character.signature'))}: ${escapeHtml(contentCopy(content, locale, character.signature.name.copyId))}</h2><dl class="character-mechanics"><div><dt>${escapeHtml(text(locale, 'character.trigger'))}</dt><dd>${sourcedCopy(content, locale, character.signature.trigger)}</dd></div><div><dt>${escapeHtml(text(locale, 'character.effect'))}</dt><dd>${sourcedCopy(content, locale, character.signature.effect)}<p class="formula-callout">${sourcedCopy(content, locale, character.signature.formula)}</p></dd></div><div><dt>${escapeHtml(text(locale, 'character.conditions'))}</dt><dd><ul>${character.signature.conditions.map((item) => `<li>${sourcedCopy(content, locale, item)}</li>`).join('')}</ul></dd></div><div><dt>${escapeHtml(text(locale, 'character.edges'))}</dt><dd><ul>${character.signature.edgeNotes.map((item) => `<li>${sourcedCopy(content, locale, item)}</li>`).join('')}</ul></dd></div></dl><h2>${escapeHtml(text(locale, 'character.tradeoff'))}</h2><div class="character-split"><div><h3 class="character-module-heading">${characterIcon(content.manifest.variant, character.tradeoff.visual, 'character-ref-icon--module')}${escapeHtml(text(locale, 'character.tradeoff'))}</h3><p>${sourcedCopy(content, locale, character.tradeoff)}</p></div><div><h3 class="character-module-heading">${characterIcon(content.manifest.variant, character.recommendation.visual, 'character-ref-icon--module')}${escapeHtml(text(locale, 'character.recommended'))}: ${escapeHtml(contentCopy(content, locale, character.recommendation.weaponName.copyId))}</h3><p>${sourcedCopy(content, locale, character.recommendation.guidance)}</p></div></div><h2>${escapeHtml(text(locale, 'character.availability'))}</h2><p>${sourcedCopy(content, locale, character.availability.summary)}</p>${sourceRefs([...character.availability.registrySources, ...character.availability.unlockSources, ...character.availability.profileSources])}<h2>${escapeHtml(text(locale, 'character.model'))}</h2><dl class="fact-list"><div><dt>ID</dt><dd><code>${escapeHtml(character.identity.registryId)}</code>${sourceRefs(character.identity.registrySources)}</dd></div><div><dt>${escapeHtml(text(locale, 'character.model'))}</dt><dd><code>${escapeHtml(character.identity.modelKey)}</code>${sourceRefs(character.identity.modelSources)}</dd></div></dl></section>`;
}

function enemyVisualVariantDetail(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  if (!entry.enemyVisualVariants?.length) return '';
  const items = entry.enemyVisualVariants.map((variant) => {
    const title = `${contentCopy(content, locale, variant.mapName.copyId)}: ${contentCopy(content, locale, variant.name.copyId)}`;
    const front = variant.assetRefs[0];
    return `<article class="enemy-visual-variant"><div class="asset-frame asset-frame--enemies"><img src="/${encodeURI(front)}" alt="${escapeHtml(title)}" /></div><div><h3>${escapeHtml(title)}</h3><p><code>${escapeHtml(variant.modelKey)}</code></p>${sourceRefs([variant.modelKeySource, ...variant.assetSources])}</div></article>`;
  }).join('');
  return `<section><h2>${escapeHtml(text(locale, 'enemy.visualVariants'))}</h2><div class="enemy-visual-variants">${items}</div></section>`;
}

function enemyVisualVariantLabel(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  if (!entry.enemyVisualVariants?.length) return '';
  return entry.enemyVisualVariants.map((variant) => `${contentCopy(content, locale, variant.mapName.copyId)}: ${contentCopy(content, locale, variant.name.copyId)}`).join(' · ');
}

function enemyVisualVariantStrip(content: LoadedContent, locale: Locale, entry: WikiEntry): string {
  if (!entry.enemyVisualVariants?.length) return '';
  return `<span class="enemy-variant-strip">${entry.enemyVisualVariants.map((variant) => {
    const title = `${contentCopy(content, locale, variant.mapName.copyId)}: ${contentCopy(content, locale, variant.name.copyId)}`;
    return `<span class="enemy-variant-chip"><img src="/${encodeURI(variant.assetRefs[0])}" alt="" aria-hidden="true"><span>${escapeHtml(title)}</span></span>`;
  }).join('')}</span>`;
}

function chrome(route: Route, content: LoadedContent): string {
  const { manifest } = content;
  const categoryLinks = categoryIds.map((category) => {
    const active = route.category === category ? 'is-active' : '';
    return `<a class="category-link ${active}" href="${href({ ...route, category, entryId: undefined })}">${escapeHtml(categoryLabel(route.locale, category))}</a>`;
  }).join('');
  const variantLinks = variantIds.map((variant) => {
    const labelKey = variant === 'steam-demo' ? 'variant.demo' : 'variant.full';
    return `<a class="variant-button ${route.variant === variant ? 'is-active' : ''}" href="${href({ ...route, variant, category: undefined, entryId: undefined })}">${escapeHtml(text(route.locale, labelKey))}</a>`;
  }).join('');
  const alternateLocale: Locale = route.locale === 'en' ? 'es' : 'en';
  return `
    <header class="site-header">
      <div class="topline"><span>${escapeHtml(text(route.locale, 'site.kicker'))}</span><span>${escapeHtml(text(route.locale, 'chrome.static'))}</span></div>
      <div class="brand-row">
        <a class="brand" href="${href({ ...route, category: undefined, entryId: undefined })}"><span class="brand-spark">◈</span><span>${escapeHtml(text(route.locale, 'site.title'))}</span></a>
        <div class="build-readout"><span>${escapeHtml(text(route.locale, 'variant.label'))}: <strong>${escapeHtml(manifest.variantLabel)}</strong></span><span>${escapeHtml(text(route.locale, 'chrome.version'))}: <code>${escapeHtml(manifest.gameVersion)}</code></span></div>
      </div>
      <div class="control-row">
        <div class="variant-switch" aria-label="${escapeHtml(text(route.locale, 'variant.switch'))}">${variantLinks}</div>
        <a class="language-button" href="${href({ ...route, locale: alternateLocale })}" lang="${alternateLocale}">${alternateLocale === 'es' ? 'ES' : 'EN'}</a>
      </div>
      <nav class="category-nav" aria-label="Wiki categories"><a class="category-link ${!route.category ? 'is-active' : ''}" href="${href({ ...route, category: undefined, entryId: undefined })}">${escapeHtml(text(route.locale, 'nav.home'))}</a>${categoryLinks}</nav>
    </header>`;
}

function entryCard(route: Route, content: LoadedContent, entry: WikiEntry): string {
  const name = entryName(content, route.locale, entry);
  const description = entry.copy.descriptionId ? contentCopy(content, route.locale, entry.copy.descriptionId) : '';
  const modTier = modTierPresentation(content, entry);
  const concise = entry.character
    ? characterCardFacts(content, route.locale, entry)
    : entry.core
    ? `${coreTierStrip(content, route.locale, entry)}<span class="entry-card__facts">${escapeHtml(contentCopy(content, route.locale, entry.core.behavior.copy.copyId))}</span>`
    : `<span class="entry-card__facts">${entry.facts.slice(0, 2).map((item) => `${escapeHtml(humanize(item.key, route.locale))}: ${escapeHtml(formatFactValue(content, item, route.locale))}`).join(' · ')}</span>`;
  return `<a class="entry-card${entry.core ? ' entry-card--core' : ''}${entry.character ? ' entry-card--character' : ''}${modTier ? ' entry-card--mod' : ''}"${modTierStyle(modTier)} href="${entryLink(route, entry)}">${assetMarkup(content, route.locale, entry, true)}<div class="entry-card__body"><div class="entry-card__meta">${escapeHtml(categoryLabel(route.locale, entry.category))}${modTierBadge(content, route.locale, modTier)}${badge(entry, route.locale)}</div><h3>${escapeHtml(name)}</h3>${description ? `<p>${escapeHtml(description)}</p>` : ''}${concise}${enemyVisualVariantStrip(content, route.locale, entry)}</div></a>`;
}

function catalogueRow(route: Route, content: LoadedContent, entry: WikiEntry): string {
  const modTier = modTierPresentation(content, entry);
  return `<tr${modTier ? ' class="mod-tier-row"' : ''}${modTierStyle(modTier)}><td><a href="${entryLink(route, entry)}">${escapeHtml(entryName(content, route.locale, entry))}</a>${modTierBadge(content, route.locale, modTier)}${badge(entry, route.locale)}${enemyVisualVariantStrip(content, route.locale, entry)}</td><td>${entry.facts.map((item) => `<div><strong>${escapeHtml(humanize(item.key, route.locale))}</strong><span>${escapeHtml(formatFactValue(content, item, route.locale))}</span></div>`).join('')}</td></tr>`;
}

function searchMarkup(route: Route): string {
  return `<section class="search-panel"><label for="wiki-search">${escapeHtml(text(route.locale, 'search.label'))}</label><input id="wiki-search" type="search" autocomplete="off" placeholder="${escapeHtml(text(route.locale, 'search.placeholder'))}" data-search-input /><div class="search-results" data-search-results></div></section>`;
}

function homePage(route: Route, content: LoadedContent): string {
  const groups = categoryIds.map((category) => {
    const entries = content.manifest.entries.filter((entry) => entry.category === category);
    return `<a class="category-panel" href="${href({ ...route, category, entryId: undefined })}"><span class="category-panel__index">${String(categoryIds.indexOf(category) + 1).padStart(2, '0')}</span><h2>${escapeHtml(categoryLabel(route.locale, category))}</h2><span>${entries.length} ${escapeHtml(text(route.locale, 'home.entries'))}</span><span class="category-panel__arrow">↗</span></a>`;
  }).join('');
  return `<main id="main-content" tabindex="-1"><section class="hero"><div><p class="eyebrow">${escapeHtml(text(route.locale, 'home.eyebrow'))}</p><h1>${escapeHtml(text(route.locale, 'home.title'))}</h1><p class="hero-copy">${escapeHtml(text(route.locale, 'home.copy'))}</p></div><div class="hero-signal" aria-hidden="true"><i></i><i></i><i></i><i></i></div></section>${searchMarkup(route)}<section class="category-grid-section"><div class="section-heading"><p class="eyebrow">// 01</p><h2>${escapeHtml(text(route.locale, 'home.categories'))}</h2></div><div class="category-grid">${groups}</div></section></main>`;
}

function cataloguePage(route: Route, content: LoadedContent, category: CategoryId): string {
  const entries = sortCatalogueEntries(content, category, content.manifest.entries.filter((entry) => entry.category === category));
  const cards = entries.map((entry) => entryCard(route, content, entry)).join('');
  const rows = entries.map((entry) => catalogueRow(route, content, entry)).join('');
  const cardsHref = href({ ...route, category, entryId: undefined, view: 'cards' });
  const tableHref = href({ ...route, category, entryId: undefined, view: 'table' });
  const visualVariantCount = entries.reduce((count, entry) => count + (entry.enemyVisualVariants?.length ?? 0), 0);
  const summary = category === 'enemies' && route.variant === 'full-game'
    ? `${entries.length} ${text(route.locale, 'enemy.playableIdentities')} · ${visualVariantCount} ${text(route.locale, 'enemy.foundryVisualVariants')}`
    : `${entries.length} ${text(route.locale, 'home.entries')}`;
  const body = route.view === 'table'
    ? (category === 'cores' ? coreTable(route, content, entries) : category === 'characters' ? characterTable(route, content, entries) : `<div class="table-wrap"><table><thead><tr><th>${escapeHtml(text(route.locale, 'table.entry'))}</th><th>${escapeHtml(text(route.locale, 'table.facts'))}</th></tr></thead><tbody>${rows}</tbody></table></div>`)
    : `<div class="entry-grid">${cards || `<p class="empty-state">${escapeHtml(text(route.locale, 'empty.category'))}</p>`}</div>`;
  return `<main id="main-content" tabindex="-1"><section class="catalogue-heading"><p class="eyebrow">// ${String(categoryIds.indexOf(category) + 1).padStart(2, '0')}</p><h1>${escapeHtml(categoryLabel(route.locale, category))}</h1><p>${escapeHtml(summary)}</p><div class="view-switch" aria-label="${escapeHtml(text(route.locale, 'catalogue.view'))}"><a class="${route.view === 'cards' ? 'is-active' : ''}" href="${cardsHref}">${escapeHtml(text(route.locale, 'catalogue.card'))}</a><a class="${route.view === 'table' ? 'is-active' : ''}" href="${tableHref}">${escapeHtml(text(route.locale, 'catalogue.table'))}</a></div></section>${category === 'enemies' ? searchMarkup(route) : ''}${body}</main>`;
}

function detailPage(route: Route, content: LoadedContent, entry: WikiEntry): string {
  const name = entryName(content, route.locale, entry);
  const description = entry.copy.descriptionId ? contentCopy(content, route.locale, entry.copy.descriptionId) : '';
  const back = href({ ...route, category: entry.category, entryId: undefined });
  const modTier = modTierPresentation(content, entry);
  const details = entry.character ? characterDetail(content, route.locale, entry) : entry.core ? coreDetail(content, route.locale, entry) : `<section><h2>${escapeHtml(text(route.locale, 'detail.facts'))}</h2><dl class="fact-list">${entry.facts.map((item) => `<div><dt>${escapeHtml(humanize(item.key, route.locale))}</dt><dd>${escapeHtml(formatFactValue(content, item, route.locale))}</dd></div>`).join('')}</dl></section>${enemyVisualVariantDetail(content, route.locale, entry)}`;
  return `<main id="main-content" tabindex="-1"><a class="back-link" href="${back}">← ${escapeHtml(text(route.locale, 'catalogue.back'))} ${escapeHtml(categoryLabel(route.locale, entry.category))}</a><article class="detail-layout${modTier ? ' detail-layout--mod' : ''}"${modTierStyle(modTier)}><div class="detail-visual">${assetMarkup(content, route.locale, entry)}${badge(entry, route.locale)}</div><div class="detail-copy"><p class="eyebrow">${escapeHtml(categoryLabel(route.locale, entry.category))}${modTierBadge(content, route.locale, modTier)}</p><h1>${escapeHtml(name)}</h1>${description ? `<p class="detail-description">${escapeHtml(description)}</p>` : ''}${details}<p class="provenance"><strong>${escapeHtml(text(route.locale, 'detail.provenance'))}</strong><code>${escapeHtml(entry.source.file)} · ${escapeHtml(entry.source.symbol)}</code></p></div></article></main>`;
}

function bindSearch(route: Route, content: LoadedContent): void {
  const input = app.querySelector<HTMLInputElement>('[data-search-input]');
  const results = app.querySelector<HTMLDivElement>('[data-search-results]');
  if (!input || !results) return;
  const update = (): void => {
    const query = input.value.trim().toLocaleLowerCase(route.locale);
    if (!query) {
      results.innerHTML = '';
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
      ? matches.map((entry) => {
          const variants = enemyVisualVariantLabel(content, route.locale, entry);
          return `<a href="${entryLink(route, entry)}"><span>${escapeHtml(categoryLabel(route.locale, entry.category))}</span><strong>${escapeHtml(entryName(content, route.locale, entry))}${variants ? ` · ${escapeHtml(variants)}` : ''}</strong></a>`;
        }).join('')
      : `<p>${escapeHtml(text(route.locale, 'search.empty'))}</p>`;
  };
  input.addEventListener('input', update);
}

function footer(route: Route): string {
  return `<footer class="site-footer"><span>◈</span><p>${escapeHtml(text(route.locale, 'footer'))}</p></footer>`;
}

function renderError(route: Route): void {
  document.documentElement.lang = route.locale;
  app.innerHTML = `<div class="error-shell"><section class="error-card"><p class="eyebrow">${escapeHtml(text(route.locale, 'variant.label'))}: ${escapeHtml(route.variant)}</p><h1>${escapeHtml(text(route.locale, 'error.title'))}</h1><p>${escapeHtml(text(route.locale, 'error.copy'))}</p><button type="button" data-retry>${escapeHtml(text(route.locale, 'error.retry'))}</button></section></div>`;
  app.querySelector<HTMLButtonElement>('[data-retry]')?.addEventListener('click', () => void render());
}

async function render(): Promise<void> {
  const route = parseRoute();
  const thisRequest = ++requestVersion;
  app.innerHTML = '<div class="loading-shell" aria-live="polite"><span></span><span></span><span></span></div>';
  try {
    const content = await loadSelectedVariant(route.variant);
    if (thisRequest !== requestVersion) return;
    document.documentElement.lang = route.locale;
    let page = homePage(route, content);
    if (route.category && route.entryId) {
      const entry = content.manifest.entries.find((candidate) => candidate.id === route.entryId && candidate.category === route.category);
      page = entry ? detailPage(route, content, entry) : cataloguePage(route, content, route.category);
    } else if (route.category) {
      page = cataloguePage(route, content, route.category);
    }
    app.innerHTML = `${chrome(route, content)}${page}${footer(route)}`;
    bindSearch(route, content);
  } catch {
    if (thisRequest === requestVersion) renderError(route);
  }
}

window.addEventListener('popstate', () => void render());
window.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="/"]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target) return;
  const url = new URL(link.href);
  if (url.origin !== window.location.origin) return;
  event.preventDefault();
  window.history.pushState({}, '', `${url.pathname}${url.search}`);
  void render();
});

void render();
