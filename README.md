# Voltswarm Content Wiki

Planning home for the official Voltswarm Wiki: a public, static, bilingual reference for the current active content in the Steam Demo and full game.

## Current status

The static v1 application, source field map, and fail-closed manual sync boundary live in this sibling project. The game repository stays read-only: the sync script reads immutable Git refs and emits browser-safe JSON snapshots plus selected-variant approved assets.

Run `npm run sync` before every review or publish candidate, then run `npm run validate`. A missing selected-variant asset, unresolved bilingual copy, non-finite/null public fact, incomplete gallery-role inventory, or numeric-format contract mismatch is a blocking error; never patch generated manifests by hand. Generated content currently contains 84 Demo entries and 113 Full Game entries. The Full Game includes three playable characters, 29 contracts, and 20 achievements with achieved/locked art; the Demo navigation states that achievements are unavailable. Deployment remains unauthorized until validation passes and is explicitly approved.

> **Current immutable snapshots:** Steam Demo `3ae4a464a731dfac118b7757a27c081c1a372045` (`0.13.47-demo`) and Full Game/Map `24a440a7d07552aab77ef0e2f51420c7bf85698a` (`0.30.14`). Assets are read only from those Git objects or from a byte-verified legacy Wiki snapshot; mutable untracked game files are never read.

## Documents

- [Proposal](docs/PROPOSAL.md) - approved product direction and implementation boundary.
- [Product requirements](docs/PRD.md) - v1 scope, data contract, UI requirements, validation rules, and accepted implementation decisions.

## Product guardrails

- Generated snapshots are the browser's only content source; gameplay data stays canonical in the game source.
- Steam Demo and full-game data remain isolated and always show their exact source build version.
- v1 is static, public, bilingual (English and Spanish), and intended for Cloudflare Pages after implementation and validation.
- See [the source field map](docs/SOURCE_FIELD_MAP.md) for the reviewed source-to-manifest and asset inventory contract.
