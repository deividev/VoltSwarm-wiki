# Public deployment policy

- The canonical public production URL is `https://voltswarm-content-wiki.pages.dev/`.
- The canonical Cloudflare Pages project is `voltswarm-content-wiki`, deployed from branch `main`.
- Any request to publish, upload, update, or deploy the public website MUST deploy the validated `dist/client` output to that Cloudflare Pages project.
- An OpenAI Sites or `*.chatgpt.site` deployment NEVER satisfies a request to update the public website.
- Do not report a public deployment as complete until all three production endpoints return HTTP 200 and match the local manifests:
  - `/`
  - `/content/steam-demo.json`
  - `/content/full-game.json`
- Preserve the canonical root-query routing contract when publishing.
