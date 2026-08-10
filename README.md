# Voltswarm Content Wiki

Planning home for the official Voltswarm Wiki: a public, static, bilingual reference for the current active content in the Steam Demo and full game.

## Current status

The static v1 application, source field map, and fail-closed manual sync boundary live in this sibling project. The game repository stays read-only: the sync script reads immutable Git refs and emits browser-safe JSON snapshots plus selected-variant approved assets.

Run `npm run sync` before every review or publish candidate, then run `npm run validate`. A missing selected-variant asset or unresolved bilingual copy is a blocking error; never patch generated manifests by hand. Deployment remains unauthorized until validation passes and is explicitly approved.

> **Current source asset handling:** the selected refs declare `assets/2d/ground-factory-floor.png` for the active Scrapyard visual, while the actual game file is local and untracked. The sync reads that exact declared path from the read-only game working tree, fingerprints it, and copies it independently into each variant snapshot. It never modifies the game repository.

## Documents

- [Proposal](docs/PROPOSAL.md) - approved product direction and implementation boundary.
- [Product requirements](docs/PRD.md) - v1 scope, data contract, UI requirements, validation rules, and accepted implementation decisions.

## Product guardrails

- Generated snapshots are the browser's only content source; gameplay data stays canonical in the game source.
- Steam Demo and full-game data remain isolated and always show their exact source build version.
- v1 is static, public, bilingual (English and Spanish), and intended for Cloudflare Pages after implementation and validation.
- See [the source field map](docs/SOURCE_FIELD_MAP.md) for the reviewed source-to-manifest and asset inventory contract.
