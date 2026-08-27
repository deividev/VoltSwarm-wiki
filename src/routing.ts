export const variantIds = ['steam-demo', 'full-game'] as const;
export type VariantId = (typeof variantIds)[number];

export const categoryIds = [
  'weapons',
  'cores',
  'mods',
  'characters',
  'enemies',
  'bosses',
  'maps',
  'contracts',
  'achievements',
] as const;
export type CategoryId = (typeof categoryIds)[number];

export interface WikiRoute {
  variant: VariantId;
  locale: 'en' | 'es';
  category?: CategoryId;
  entryId?: string;
  view: 'cards' | 'table';
  query: string;
}

export interface ParsedRouteLocation {
  route: WikiRoute;
  source: 'query' | 'pathname' | 'default';
}

export interface RouteEntryIdentity {
  id: string;
  category: CategoryId;
}

const defaultLogicalRoute = '/full-game';
const unsafeLogicalRoute = /[\u0000-\u001f\u007f\\?#]/u;
const entryIdPattern = /^[a-z0-9][a-z0-9.-]*$/u;

export function normalizeSearchQuery(value: string | null): string {
  return (value ?? '').replace(/[\u0000-\u001f\u007f]/gu, '').trim().slice(0, 200);
}

function decodePathSegment(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export function parseLogicalRoute(value: string): Pick<WikiRoute, 'variant' | 'category' | 'entryId'> | null {
  if (!value.startsWith('/') || value.startsWith('//') || unsafeLogicalRoute.test(value)) return null;
  const normalized = value.length > 1 && value.endsWith('/') ? value.slice(0, -1) : value;
  if (normalized.includes('//')) return null;
  const rawSegments = normalized.slice(1).split('/');
  if (rawSegments.length < 1 || rawSegments.length > 3 || rawSegments.some((segment) => segment.length === 0)) return null;
  const decodedSegments = rawSegments.map(decodePathSegment);
  if (decodedSegments.some((segment) => segment === null)) return null;
  const [requestedVariant, requestedCategory, requestedEntryId] = decodedSegments as string[];
  if (!variantIds.includes(requestedVariant as VariantId)) return null;
  if (requestedCategory && !categoryIds.includes(requestedCategory as CategoryId)) return null;
  if (requestedEntryId && (!requestedCategory || !entryIdPattern.test(requestedEntryId))) return null;
  return {
    variant: requestedVariant as VariantId,
    category: requestedCategory as CategoryId | undefined,
    entryId: requestedEntryId,
  };
}

export function parseRouteLocation(pathname: string, search: string): ParsedRouteLocation {
  const parameters = new URLSearchParams(search);
  const hasQueryRoute = parameters.has('route');
  const queryRoute = hasQueryRoute ? parseLogicalRoute(parameters.get('route') ?? '') : null;
  const pathnameRoute = !hasQueryRoute ? parseLogicalRoute(pathname) : null;
  const logical = queryRoute ?? pathnameRoute ?? parseLogicalRoute(defaultLogicalRoute);
  if (!logical) throw new Error('The default Wiki route is invalid.');
  return {
    route: {
      ...logical,
      locale: parameters.get('lang') === 'es' ? 'es' : 'en',
      view: parameters.get('view') === 'table' ? 'table' : 'cards',
      query: normalizeSearchQuery(parameters.get('q')),
    },
    source: queryRoute ? 'query' : pathnameRoute ? 'pathname' : 'default',
  };
}

export function normalizeResolvedRoute(route: WikiRoute, entries: readonly RouteEntryIdentity[]): WikiRoute {
  if (!route.category || !route.entryId) return route;
  return entries.some((entry) => entry.id === route.entryId && entry.category === route.category)
    ? route
    : { ...route, entryId: undefined };
}

export function logicalRoute(route: WikiRoute): string {
  const segments: string[] = [route.variant];
  if (route.category) segments.push(route.category);
  if (route.entryId) segments.push(route.entryId);
  const value = `/${segments.map(encodeURIComponent).join('/')}`;
  if (!parseLogicalRoute(value)) throw new Error('Refusing to generate an unsafe Wiki route.');
  return value;
}

export function canonicalWikiHref(route: WikiRoute): string {
  const parameters = new URLSearchParams();
  parameters.set('route', logicalRoute(route));
  if (route.locale === 'es') parameters.set('lang', 'es');
  if (route.view === 'table') parameters.set('view', 'table');
  const query = normalizeSearchQuery(route.query);
  if (query) parameters.set('q', query);
  return `/?${parameters.toString()}`;
}
