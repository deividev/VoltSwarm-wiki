# Voltswarm Wiki v1 source field map

`tools/sync-content.mjs` is the sole manual projection boundary. It reads immutable Git objects from the selected source ref; it never imports, transpiles, or executes gameplay modules. Unsupported TypeScript syntax is a hard sync failure.

| Wiki category | Canonical projection | Public fields | Approved visual inventory |
|---|---|---|---|
| Weapons | `src/config.ts`: `WEAPON_INFO`, `WEAPONS`, `DISABLED_WEAPONS` | Active title, canonical description, all selected weapon tuning fields | None currently approved per active weapon; industrial-voxel UI only |
| Cores | `src/upgrades.ts`: `STAT_CARDS` | Active title and five tier magnitudes | `src/core-orbs.ts`: `SHELL_URL` |
| Mods | `src/mods.ts`: `MOD_REGISTRY` | Label, canonical description, tier, kind | `image` exactly as declared in the selected ref |
| Characters | `src/characters.ts`: `CHARACTER_REGISTRY` | Name, short description, max HP, move speed, signature name | `portrait` exactly as declared in the selected ref |
| Enemies | `src/config.ts`: `ENEMY_TYPES` excluding boss records | Name and declared active enemy facts | No approved raster asset currently declared; industrial-voxel UI only |
| Bosses | `ENEMY_TYPES` records marked `isBoss`, plus `BOSS_TYPE_INDEXES` for the demo compatibility source | Name and declared boss facts | No approved raster asset currently declared; industrial-voxel UI only |
| Maps | `src/config.ts`: `MAPS`; demo fallback `src/game.ts`: `SCRAPYARD_MAP` | Identity, title, number, duration, and declared map facts | `VISUAL.ground.aiTextureUrl` only when it resolves in that exact selected ref |
| Contracts | `src/contracts.ts`: `ACTIVE_CONTRACTS` | Title, canonical description, objective, reward | No source-approved visual currently declared; industrial-voxel UI only |

## Variant and asset rules

- Steam Demo is read only from `codex/demo-map1`; full game is read only from `codex/map-2`.
- Each manifest records the full Git commit SHA as `sourceBuildVersion`; the browser requests only the chosen variant manifest and catalog.
- Public assets are copied to `public/assets/<variant>/assets/2d/...`. The sync first resolves the selected immutable Git object. When the selected source ref declares an asset path but the actual game asset is intentionally local/untracked, it may read that **same declared path** from the read-only game working tree, records a SHA-256 fingerprint and origin in the generated inventory, and copies it independently for each variant. Asset paths, content records, translation catalogs, and build versions may not cross variants.
- Every generated fact carries its source file and symbol. A field that cannot be statically projected is rejected rather than inferred.
- The sync stages all generated files before publishing them to `public/`; a missing selected-variant asset aborts the run with its variant, stable entry ID, source path, and corrective action.

## Manual refresh sequence

1. Update `content/translations/es/<variant>.json` for any new source-derived copy IDs.
2. Run `npm run sync` from this project.
3. Run `npm run validate`.
4. Review and commit the generated manifests and synchronized assets with the wiki source. Do not deploy until validation succeeds and deployment is authorized.
