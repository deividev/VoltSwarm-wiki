export const sitesWorkerSource = `export default {
  async fetch(request, env) {
    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) return assetResponse;

    if (request.method !== 'GET' && request.method !== 'HEAD') return assetResponse;

    const fallbackUrl = new URL(request.url);
    const lastPathSegment = fallbackUrl.pathname.split('/').at(-1) ?? '';
    if (lastPathSegment.includes('.')) return assetResponse;

    fallbackUrl.pathname = '/index.html';
    fallbackUrl.search = '';
    return env.ASSETS.fetch(new Request(fallbackUrl, request));
  },
};
`;
