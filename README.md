# Voltswarm Content Wiki

Planning home for the official Voltswarm Wiki: a public, static, bilingual reference for the current active content in the Steam Demo and full game.

OpenAI Sites serves the static client and its reviewed manifests/assets through a minimal Sites Worker boundary. The Worker preserves real asset responses and falls back to the client shell for Wiki navigation; it is not a gameplay, content-sync, database, or authentication backend.

## Current status

The static v1 application, source field map, and fail-closed manual sync boundary live in this sibling project. The game repository stays read-only: the sync script reads immutable Git refs and emits browser-safe JSON snapshots plus selected-variant approved assets.

Run `npm run sync` before every review or publish candidate, then run `npm run validate`. A missing selected-variant asset, unresolved bilingual copy, non-finite/null public fact, incomplete gallery-role inventory, or numeric-format contract mismatch is a blocking error; never patch generated manifests by hand. Generated content currently contains 84 Demo entries and 113 Full Game entries. The Full Game includes three playable characters, 29 contracts, and 20 achievements with achieved/locked art; the Demo navigation states that achievements are unavailable. Deployment remains unauthorized until validation passes and is explicitly approved.

## Public URL contract

All shareable and internal Wiki navigation requests the server root and stores the logical route in the first query parameter. For example, the Full Game Rack Hauler detail in Spanish is `/?route=%2Ffull-game%2Fcharacters%2Fcharacter.rack-hauler&lang=es`; a Demo achievements table is `/?route=%2Fsteam-demo%2Fachievements&view=table`. Search adds `q` after `route`, `lang`, and `view`. This root-query model is reload-safe on OpenAI Sites even when the hosting edge redirects unknown physical paths before the project Worker can inspect them.

The browser accepts a validated legacy physical path only for local/backward compatibility, then replaces it in history with the canonical root-query URL after content loads; it performs no network redirect. An explicit invalid `route` value never falls back to the physical path: protocols, protocol-relative values, control characters, backslashes, query/fragment delimiters, unknown variants/categories, traversal-like IDs, and extra segments resolve safely to the default Full Game home. A syntactically valid detail ID that is absent from the selected manifest canonicalizes to that category's catalogue after the manifest loads. `npm run validate` executes the parser safety matrix and rejects physical-path Wiki links in source.

> **Current immutable snapshots:** Steam Demo `d55e2499d8071574629346472c02c3d7b6782566` (`0.13.50-demo`) and Full Game/Map `604f3fc0fa0dc7ac43812a58393a29a50c8d9977` (`0.30.17`). Assets are read only from those Git objects or from a byte-verified legacy Wiki snapshot; mutable untracked game files are never read.

## Documents

- [Proposal](docs/PROPOSAL.md) - approved product direction and implementation boundary.
- [Product requirements](docs/PRD.md) - v1 scope, data contract, UI requirements, validation rules, and accepted implementation decisions.

## Product guardrails

- Generated snapshots are the browser's only content source; gameplay data stays canonical in the game source.
- Steam Demo and full-game data remain isolated and always show their exact source build version.
- v1 is static, public, bilingual (English and Spanish), and packaged for OpenAI Sites after implementation and validation.
- See [the source field map](docs/SOURCE_FIELD_MAP.md) for the reviewed source-to-manifest and asset inventory contract.
