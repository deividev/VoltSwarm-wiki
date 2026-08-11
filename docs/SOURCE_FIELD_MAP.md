# Voltswarm Wiki v1 source field map

`tools/sync-content.mjs` is the sole manual projection boundary. It reads immutable Git objects from the selected source ref; it never imports, transpiles, or executes gameplay modules. Unsupported TypeScript syntax is a hard sync failure. The model registry is read through a deliberately narrow static AST lookup of the configured model record's `ref` field, so unrelated procedural registry entries cannot become a reason to invent or substitute art.

| Wiki category | Canonical projection | Public fields | Approved visual inventory |
|---|---|---|---|
| Weapons | `src/config.ts`: `WEAPON_INFO`, `WEAPONS`, `DISABLED_WEAPONS` | Active title, canonical description, all selected weapon tuning fields | `src/hud.ts`: `WEAPON_ICON_IMAGES.<weaponId>` only when the selected active weapon has a declared image |
| Cores | `src/upgrades.ts`: `STAT_CARDS` | Active title and five tier magnitudes | `src/hud.ts`: resolve `CARD_STAT_KEYS.<cardId>` → `STAT_ICON_IMAGES.<statKey>`; if that path is absent, use only the source-declared `CARD_ICON_IMAGES.<cardId>` fallback. Without either declaration, industrial-voxel UI is retained. |
| Mods | `src/mods.ts`: `MOD_REGISTRY` | Label, canonical description, tier, kind | `image` exactly as declared in the selected ref |
| Characters | `src/characters.ts`: `CHARACTER_REGISTRY` | Name, short description, max HP, move speed, model key, full stats object, signature name/description/badge, tradeoff, recommended weapon, and unlock object | `portrait` exactly as declared in the selected ref |
| Enemies | `src/config.ts`: non-boss `ENEMY_TYPES` records | Declared enemy fields plus raw contact damage, elite contact multiplier, elite raw contact damage, and Gunner raw projectile damage | Only `ENEMY_TYPES[index].modelKey` ? `src/models/registry.ts`: `VOXEL_MODELS.<modelKey>.ref`; without the explicit field, industrial-voxel UI |
| Bosses | Boss `ENEMY_TYPES` records, `BOSS_TYPE_INDEXES`, and `FINAL_BOSS_TYPE_INDEX` | Declared boss fields plus raw contact damage and applicable burst projectile damage | Only `ENEMY_TYPES[index].modelKey` ? `src/models/registry.ts`: `VOXEL_MODELS.<modelKey>.ref`; without the explicit field, industrial-voxel UI |
| Maps | `src/config.ts`: `MAPS`; demo fallback `src/game.ts`: `SCRAPYARD_MAP` | Identity, title, number, duration, and declared map facts | `VISUAL.ground.aiTextureUrl` only when it resolves in that exact selected ref |
| Contracts | `src/contracts.ts`: `ACTIVE_CONTRACTS` | Title, canonical description, objective, reward | No source-approved visual; industrial-voxel UI only |

## Enemy and boss art relationship

Enemy and boss art may be published only through the direct selected-ref relationship `ENEMY_TYPES[index].modelKey` ? `VOXEL_MODELS.<modelKey>.ref`. The asset inventory records the registry ref as `source` and the exact per-entry `ENEMY_TYPES[index].modelKey` symbol as `usageSources[].source`. `modelKeyForTypeName`, display labels, slugging, and any text comparison are never visual sources.

- `codex/demo-map1` explicitly declares `modelKey` for Voltling, Sparkrunner, Rustbrute, Roller, Gunner, Drone, Crusher King, and Tesla Titan. Their keys (`voltling`, `sparkrunner`, `rustbrute`, `roller`, `gunner`, `drone`, `crusher-king`, and `tesla-titan`) are the sole routes to their exact selected-ref registry `ref` fields.
- `codex/map-2` declares the same eight keys and retains `ENEMY_TYPES[8].modelKey: 'final-boss'` for Hazard Marshal. No Enemy/Boss visual may use a display name, slug, or inferred lookup.

## Raw damage facts

The wiki labels these values **raw/base damage**. They intentionally do not claim the final player health loss after invulnerability windows, mitigation, buffs, or other runtime effects.

| Entry kind | Fact | Canonical source/provenance |
|---|---|---|
| Non-boss enemy | `rawContactDamage` | `src/config.ts`: `PLAYER.contactDamage` |
| Non-boss enemy | `eliteContactDamageMultiplier` | `src/config.ts`: `ELITES.scaleMultiplier` |
| Non-boss enemy | `eliteRawContactDamage` | `src/game.ts`: `Game.resolvePlayerContact`, derived exactly as `PLAYER.contactDamage × ELITES.scaleMultiplier` |
| Gunner | `rawProjectileDamage` | `src/config.ts`: `GUNNER.projectileDamage` |
| Crusher King / Tesla Titan | `rawContactDamage` | `src/config.ts`: `BOSS.contactDamage` |
| Tesla Titan | `rawBurstProjectileDamage` | `src/config.ts`: `BOSS.tesla.projectileDamage` |
| Hazard Marshal | `rawContactDamage` | `src/config.ts`: `PLAYER.contactDamage`; it is outside the current runtime boss-index recognition flow, so its contact value is 8 rather than `BOSS.contactDamage` 12 |
| Hazard Marshal | `rawBurstProjectileDamage` | `src/config.ts`: `FINAL_BOSS_PROVISIONAL.projectileDamage` (16) |

## Variant and asset rules

- Steam Demo is read only from `codex/demo-map1`; full game is read only from `codex/map-2`.
- Each manifest records the full Git commit SHA as `sourceBuildVersion`; the browser requests only the chosen variant manifest and catalog.
- Every `assetInventory` item records `sourceRef`, `outputRef`, source file/symbol, `usedBy`, `sourceOrigin`, and SHA-256. Its public output path must remain under `assets/<variant>/`, and every visual reference must point to an inventory item that declares that exact entry in `usedBy`.
- The sync first resolves the selected immutable Git object. When the selected source ref declares an asset path but the actual game asset is intentionally local/untracked, it may read that **same declared path** from the read-only game working tree, records `game-worktree:public/<path>` plus its SHA-256, and copies it independently for each variant. Otherwise the origin is the selected `git:<ref>:public/<path>` object. Asset paths, content records, translation catalogs, hashes, and build versions may not cross variants.
- Industrial-voxel UI is allowed only when the selected source has no approved reference. For cores, the approved reference is the selected ref's HUD resolver chain (`CARD_STAT_KEYS` → `STAT_ICON_IMAGES`) or its explicitly declared `CARD_ICON_IMAGES` fallback; the generic orb shell is not a core visual source. Contracts never receive generated or inferred art.
- Character facts `signatureName`, `signatureDescription`, `signatureBadge`, `tradeoff`, and `recommendedWeapon` are copy-value objects. The first four use stable `characters.<entryId>.<field>` IDs; the recommended weapon resolves the existing `weapons.weapon.<weaponId>.name` ID. Both locale catalogs must resolve these IDs, Spanish may not duplicate the English source text, and numeric tokens remain unchanged.
- Every generated fact carries its source file and symbol. A field that cannot be statically projected is rejected rather than inferred.
- `tools/validate-content.mjs` verifies bilingual copy, localized character-fact copy values, character-completeness fields, raw-damage provenance/derivation, explicit Enemy/Boss model-key usage provenance, inventory origin/SHA-256, declared entry usage, and variant isolation.
- The sync stages all generated files before publishing them to `public/`; a missing selected-variant asset aborts the run with its variant, stable entry ID, source path, and corrective action. On Windows it copies a finalized staged asset directory into the public variant directory instead of renaming it, which avoids interrupting an active Vite watcher while preserving the staged content boundary.

## Manual refresh sequence

1. Update `content/translations/es/<variant>.json` for any new source-derived copy IDs.
2. Run `npm run sync` from this project.
3. Run `npm run validate`.
4. Review and commit the generated manifests and synchronized assets with the wiki source. Do not deploy until validation succeeds and deployment is authorized.
