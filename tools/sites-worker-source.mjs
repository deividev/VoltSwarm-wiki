export const sitesWorkerSource = `const assetPathPrefixes = ['/assets/', '/content/'];
const rootStaticPaths = new Set([
  '/_redirects',
  '/favicon.ico',
  '/index.html',
  '/manifest.webmanifest',
  '/robots.txt',
  '/sitemap.xml',
]);
const staticFileExtensions = new Set([
  'avif', 'css', 'csv', 'eot', 'gif', 'html', 'ico', 'jpeg', 'jpg', 'js', 'json',
  'map', 'mjs', 'mp3', 'mp4', 'ogg', 'otf', 'pdf', 'png', 'svg', 'ttf', 'txt',
  'wasm', 'wav', 'webm', 'webmanifest', 'webp', 'woff', 'woff2', 'xml',
]);
const redirectStatuses = new Set([301, 302, 303, 307, 308]);

function isAssetPath(pathname) {
  if (rootStaticPaths.has(pathname) || assetPathPrefixes.some((prefix) => pathname.startsWith(prefix))) return true;

  const lastPathSegment = pathname.split('/').at(-1) ?? '';
  const extensionSeparator = lastPathSegment.lastIndexOf('.');
  if (extensionSeparator <= 0 || extensionSeparator === lastPathSegment.length - 1) return false;

  return staticFileExtensions.has(lastPathSegment.slice(extensionSeparator + 1).toLowerCase());
}

export default {
  async fetch(request, env) {
    const assetResponse = await env.ASSETS.fetch(request);
    if (request.method !== 'GET' && request.method !== 'HEAD') return assetResponse;

    const requestedUrl = new URL(request.url);
    if (isAssetPath(requestedUrl.pathname)) return assetResponse;

    const needsSpaFallback = assetResponse.status === 404 || redirectStatuses.has(assetResponse.status);
    if (!needsSpaFallback) return assetResponse;

    const fallbackUrl = new URL(requestedUrl);
    fallbackUrl.pathname = '/index.html';
    fallbackUrl.search = '';
    return env.ASSETS.fetch(new Request(fallbackUrl, request));
  },
};
`;
