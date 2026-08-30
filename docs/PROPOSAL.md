# Proposal: Public, source-synchronized Voltswarm Wiki

Create a separate static documentation project for an official Voltswarm Wiki. It begins as an internal balance reference, but v1 is public and ready for players from day one.

## Outcome

Players and the team can browse the exact active content for either the Steam Demo or the full game, see the corresponding source build version, compare category entries, and open linked detail pages. The site is a faithful design-state reference—not a telemetry product or a source of empirical balance conclusions.

## Approved direction

| Area | Decision |
|---|---|
| Project boundary | A sibling project at `C:\Users\david\Desktop\Agent Games Web\Voltswarm-Content-Wiki`; the game repository remains unchanged. |
| Content scope | Active content only: weapons, Cores, Mods, playable characters, enemies, bosses, maps, and contracts. |
| Variant model | Steam Demo and full game are separate, isolated manifests. The full-game source is `codex/map-2`; the Steam Demo source is `codex/demo-map1`. |
| Source of truth | A manually run sync script will generate each isolated variant's normalized JSON manifest from canonical game data before review or publishing. Generated manifests are committed and versioned with the wiki source as reviewed public-content changes. No gameplay number is manually duplicated. |
| Asset synchronization | During manual sync, copy every source-approved icon, portrait, and map-art asset actually referenced by active content in the selected variant. If an expected asset cannot be resolved or copied, fail visibly with the selected variant, stable entry ID, asset reference/path, and corrective action. Never omit, substitute, fabricate, or borrow assets across variants. Entries with no source-approved visual may use only the PRD-permitted industrial-voxel UI treatment. |
| Public contract | Active spoilers and provisional content are public in v1, with the active variant and exact source build version always visible. |
| Languages | English and Spanish at launch; English is extracted canonical copy and Spanish is a concise, faithful translation catalog linked by stable IDs. |
| Experience | Industrial-voxel Voltswarm UI with global navigation, search, grouped catalogues, visual/table views, and linked details. Megabonk Wiki informs information architecture only. |
| Public routing | All generated links request `/` and encode the validated logical `/steam-demo` or `/full-game` path in `route`, followed deterministically by optional `lang`, `view`, and `q`. This is the authoritative deep-link/reload model for Cloudflare Pages; physical paths are local/backward-compatible input only. |
| Hosting | Cloudflare Pages deployment to `https://voltswarm-content-wiki.pages.dev/` after implementation, validation, and explicit authorization. Pages receives only `dist/client`, including reviewed manifests and synchronized approved assets, and never needs game-repository access at build time. The root-query public URL contract must survive any later domain migration. |

The hosted application is a static client published from `dist/client`. Cloudflare Pages serves reviewed static assets and the client navigation shell; it does not sync game content, execute gameplay modules, persist application data, or authenticate users.

## Implementation boundary

- The browser consumes only generated declarative manifests and approved in-game assets.
- A manifest update is a reviewed public-content change, not an untracked local artifact.
- The manual sync copies only source-approved assets referenced by active content in the selected variant. A missing expected asset is a blocking, actionable sync error; an entry with no approved visual uses only the expressly permitted industrial-voxel UI treatment.
- It must never import or execute game runtime modules such as `src/weapons.ts`.
- Cards and comparison tables use the same selected-variant manifest; changing view changes presentation, never data.
- New substitute art, telemetry, analytics, planned/parked/discarded content, and a MediaWiki clone are outside v1.
- This planning document defines the required future sync behavior; it does not claim that the sync script is implemented.

## Success signal

A reviewer can manually generate both snapshots, validate that each is complete and isolated, inspect the committed, versioned manifests and synchronized approved assets without a game checkout or runtime dependency, trace every displayed gameplay value back to canonical source, and see an actionable failure instead of an incomplete asset set when an expected selected-variant asset cannot be copied.
