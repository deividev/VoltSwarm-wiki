# Automated production deployment

The canonical site is published only to the Cloudflare Pages project `voltswarm-content-wiki` at <https://voltswarm-content-wiki.pages.dev/>.

Every push to `deividev/VoltSwarm` branch `codex/demo-map1` or `codex/map-2` sends a `repository_dispatch` event to this repository. The Wiki workflow always resolves both remote branch tips as one candidate, generates both manifests from their full commit SHAs, validates the complete bilingual/static contract, rechecks both tips immediately before deployment, and deploys `dist/client` with Wrangler. Production is accepted only after `/`, `/content/steam-demo.json`, and `/content/full-game.json` return HTTP 200 with bytes matching the validated local build and the two expected `sourceRef` values.

The production concurrency group is global and does not cancel in-progress runs. A stale dispatch or a source update during validation fails closed; the dispatch created by the newer push supplies the next candidate. This can publish an older *joint* snapshot briefly when a new push arrives after the final tip check, but it never combines one old branch with one new branch, and the queued newer dispatch converges production to the latest pair.

## Required GitHub secrets

Configure these in `deividev/VoltSwarm-wiki`:

- `VOLTSWARM_READ_TOKEN`: fine-grained token with read-only Contents access to `deividev/VoltSwarm`.
- `CLOUDFLARE_API_TOKEN`: Cloudflare token limited to Pages edit/deploy access for the account containing `voltswarm-content-wiki`.
- `CLOUDFLARE_ACCOUNT_ID`: the owning Cloudflare account ID.

Configure this in `deividev/VoltSwarm`:

- `WIKI_DISPATCH_TOKEN`: fine-grained token scoped only to `deividev/VoltSwarm-wiki`, with the minimum repository permission that permits repository dispatch (`Contents: read and write` for a fine-grained personal access token).

Cloudflare credentials remain only in the Wiki repository. A GitHub App installation token would avoid a long-lived personal token and is preferable for an organization operating several repositories, but a narrowly scoped fine-grained token is substantially simpler for this two-repository setup.

## Manual recovery

The Wiki workflow also supports `workflow_dispatch`. A manual run ignores dispatch payloads, resolves both current remote tips, and follows the same validation, stale-candidate, deployment, and production-verification gates.

Do not commit generated secrets, `.sync-stage/`, `.wrangler/`, `.atl/`, `node_modules/`, or `dist/`.

