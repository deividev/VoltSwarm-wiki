# Automated production deployment

The canonical site is published only to the Cloudflare Pages project `voltswarm-content-wiki` at <https://voltswarm-content-wiki.pages.dev/>.

Every push to `deividev/VoltSwarm` branch `codex/demo-map1` or `codex/map-2` calls the public Wiki workflow pinned to an immutable commit SHA. The reusable workflow checks out its own repository at that same provider-resolved workflow SHA, resolves both remote game branch tips as one candidate, generates both manifests from their full commit SHAs, validates the complete bilingual/static contract, rechecks both tips immediately before deployment, and deploys `dist/client` with Wrangler. Production is accepted only after `/`, `/content/steam-demo.json`, and `/content/full-game.json` return HTTP 200 with bytes matching the validated local build and the two expected `sourceRef` values.

The production concurrency group is global and does not cancel in-progress runs. A source update during validation fails closed; the workflow call created by the newer push supplies the next candidate. This can publish an older *joint* snapshot briefly when a new push arrives after the final tip check, but it never combines one old branch with one new branch, and the queued newer run converges production to the latest pair.

## Required GitHub secrets

Configure these in `deividev/VoltSwarm` so its two branch workflows can pass them explicitly to the reusable Wiki workflow:

- `CLOUDFLARE_API_TOKEN`: Cloudflare token limited to Pages edit/deploy access for the account containing `voltswarm-content-wiki`.
- `CLOUDFLARE_ACCOUNT_ID`: the owning Cloudflare account ID.

No additional GitHub secrets are required because both repositories and the reusable workflow are public. The Wiki workflow is callable only from `deividev/VoltSwarm`, so every run and its global production concurrency belong to the source repository.

Do not commit generated secrets, `.sync-stage/`, `.wrangler/`, `.atl/`, `node_modules/`, or `dist/`.
