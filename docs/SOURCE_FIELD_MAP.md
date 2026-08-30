# Voltswarm Wiki v1 player-content field map

`tools/sync-content.mjs` is the sole manual projection boundary. It reads immutable Git objects from the selected source ref; it never imports, transpiles, or executes gameplay modules. Unsupported TypeScript syntax is a hard sync failure. Source paths, symbols, model keys, registry IDs, and per-claim provenance remain in the generated manifests so validation can fail closed, but the browser never renders them. The public surface contains only information useful to players.

| Wiki category | Canonical projection | Player-visible fields | Approved visual inventory |
|---|---|---|---|
| Weapons | `src/config.ts`: `WEAPON_INFO`, `WEAPONS`, `DISABLED_WEAPONS` | Active title, canonical description, all selected weapon tuning fields | `src/hud.ts`: `WEAPON_ICON_IMAGES.<weaponId>` only when the selected active weapon has a declared image |
| Cores | Active union of `src/config.ts`: `PROFILE.unlockedCores` and `src/contracts.ts`: `CORE_QUEUE`; records from `src/upgrades.ts`: `STAT_CARDS`, `PROJECTILE_CARD`, and `makeChaosCard` | Exactly 20 active Cores; ordered Gray/Green/Blue/Purple/Gold rows; canonical per-tier effects; typed behavior, stacking, formulas, eligibility, consumers, caps, and edge notes | `src/hud.ts`: resolve `CARD_STAT_KEYS.<cardId>` → `STAT_ICON_IMAGES.<statKey>`; if that path is absent, use only the source-declared `CARD_ICON_IMAGES.<cardId>` fallback. Without either declaration, industrial-voxel UI is retained. |
| Mods | `src/mods.ts`: `MOD_REGISTRY` and `TIER_COLORS` | Label, canonical description, singular fixed tier, kind, exact source-projected 17-Mod set, and ordered tier palette. Public rarity labels are Common/Uncommon/Rare/Epic/Legendary (Común/Poco común/Raro/Épico/Legendario). | `image` exactly as declared in the selected ref |
| Characters | `src/characters.ts`: `CHARACTER_REGISTRY` | Name, short description, max HP, move speed, player-visible stats, signature name/description/badge, tradeoff, recommended weapon, and availability | Primary `portrait` exactly as declared; nested comparison visuals use the exact rules below and never title/card inference |
| Enemies | `src/config.ts`: non-boss `ENEMY_TYPES` records | Declared enemy fields plus raw contact damage, elite contact multiplier, elite raw contact damage, and Gunner raw projectile damage | Only `ENEMY_TYPES[index].modelKey` ? `src/models/registry.ts`: `VOXEL_MODELS.<modelKey>.ref`; without the explicit field, industrial-voxel UI |
| Bosses | Boss `ENEMY_TYPES` records, `BOSS_TYPE_INDEXES`, and `FINAL_BOSS_TYPE_INDEX` | Declared boss fields plus raw contact damage and applicable burst projectile damage | Only `ENEMY_TYPES[index].modelKey` ? `src/models/registry.ts`: `VOXEL_MODELS.<modelKey>.ref`; without the explicit field, industrial-voxel UI |
| Maps | `src/config.ts`: `MAPS`; demo fallback `src/game.ts`: `SCRAPYARD_MAP` | Identity, title, number, duration, and declared map facts | `VISUAL.ground.aiTextureUrl` only when it resolves in that exact selected ref |
| Contracts | `src/contracts.ts`: `ACTIVE_CONTRACTS` | Title, canonical description, objective, reward; 29 Full Game and 27 Demo records | No source-approved visual; industrial-voxel UI only |
| Achievements | `src/achievements.ts`: `ACHIEVEMENT_REGISTRY` (Full Game only) | Display name, unlock requirement, and achieved/locked artwork | Both `iconRefs.achieved` and `iconRefs.locked` from `art/concept/achievements/`; Demo exposes an explicit unavailable state and no achievement records |

Internal validation-only fields are retained in manifests but never rendered: Core per-claim `SourceRef[]`; Achievement stable IDs, Steam API names, hidden flags, icon-state identifiers, source paths, and source symbols. The achieved/locked images are player-visible; their technical state keys are not.

## Public number and gallery semantics

- Public fact values are recursively checked before serialization. `NaN`, `Infinity`, `-Infinity`, and unexpected `null` values are publication failures rather than values that may be coerced to JSON `null`.
- Boss `unlockAtS: Infinity` is projected as the source-semantic token `not-time-gated` (English: **Not time-gated**; Spanish: **Sin desbloqueo por tiempo**). This states only that elapsed time does not unlock the boss; it does not invent an encounter rule.
- `content/numeric-format-contract.json` is the independent canonical snapshot for all 90 emitted numeric fact keys. Validation requires exact key, style, scale, sign, localized unit, and suffix parity. `knockbackForce` is a world-units-per-second velocity increment because runtime adds it directly to the enemy knockback velocity components.
- Every multiasset gallery carries an ordered `visual.assetRoles` entry for each `assetRef`. Roles are sourced from registry field/state/path semantics and are localized without a numbered fallback. Scrapyard specifically distinguishes `ground-texture` from `arena-wall`.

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

## Core tier and runtime projection

The Core projector is bounded to the canonical active union below. It reads exact TypeScript AST declarations and recognized runtime shapes; it does not execute game modules, derive mechanics from titles, or accept an unknown syntax shape.

`damage`, `attack-speed`, `crit-chance`, `crit-damage`, `move-speed`, `attack-range`, `pickup-range`, `projectile-speed`, `area`, `armor`, `regen`, `max-hp`, `evasion`, `thorns`, `lifesteal`, `duration`, `luck`, `cursed`, `projectile-count`, `chaos`

Each Core entry carries a typed `core` payload:

- five rows in the fixed order Gray, Green, Blue, Purple, Gold;
- source magnitude, ordinary-draft availability, localized canonical effect copy, and separate provenance arrays for magnitude and availability;
- an allowlisted behavior kind plus sourced behavior, stacking, eligibility, affected-system, formula, and edge-note claims;
- stable nested copy IDs that are resolved recursively in English and Spanish.

The projection preserves source wording per selected variant. This matters where the two refs describe the same mechanic differently, including Regeneration, Max HP, and Lifesteal tier effects.

### Special Core rules

| Core | Published runtime semantics |
|---|---|
| Ammo Feeder (`projectile-count`) | Magnitude is `+1`. Ordinary drafts expose it only at Purple and Gold and only when Bolt Cannon, Orbiting Blades, Scrap Tire, or Scrap Turbine is installed. Recording capture may bypass the rarity gate and is documented only as an edge case. |
| Chaos Module (`chaos`) | At the rolled rarity, uniformly samples a marginally useful `STAT_CARDS` entry that benefits the installed build, then applies that card's magnitude at the same rarity. The chosen stat changes, but the recorded Core level increments `chaos`. The internal selection does **not** filter candidates by profile unlock state. |

## Mod tier presentation

Each selected variant projects its own `src/mods.ts` `TIER_COLORS` object as an ordered manifest palette. Every palette item records the exact `TIER_COLORS.<tier>` source symbol, and every Mod records exactly one tier fact from `MOD_REGISTRY.<id>.tier`. The validator rejects missing, duplicate, unknown, reordered, non-hex, or incorrectly sourced tier data and requires the source-projected 17-Mod distribution: Gray 5, Green 4, Blue 3, Purple 4, Gold 1.

The internal tier tokens map to player-facing rarity independently of color: Gray → Common, Green → Uncommon, Blue → Rare, Purple → Epic, Gold → Legendary; Spanish uses Común, Poco común, Raro, Épico, Legendario. Mod card and table catalogues follow that order, then stable Mod ID within each rarity. Cards, rows, and details receive their accent through `--tier-color` from the active variant manifest; CSS does not duplicate the game palette. A Mod's rarity is fixed: stacking or receiving another drop does not upgrade it.

### Unit and formula rules

- Damage-like multipliers stack additively unless the source apply function says otherwise; Pickup Range alone compounds the current value multiplicatively.
- Crit Chance and Lifesteal add percentage points to final chances. Crit Chance caps at `1`; Lifesteal caps at `100%`, heals exactly `1 HP`, and uses a `1s` global cooldown.
- Armor publishes rating, not direct reduction: `reduction = armor / (armor + 1)`, followed by rounded incoming damage with a minimum of `1`.
- Evasion points convert through `evasion / (evasion + 100)`.
- Regeneration is stored as HP per `10s` tick and displayed as HP/min using `HP per tick × 60 / 10`.
- Cursed adds `v` difficulty and `1.6v` XP gain.
- Max HP does not directly heal. A successful Core install or upgrade invokes the Field Engineer repair rule when applicable.
- Luck shifts configured rarity weights; it is not published as a direct probability.

## Variant and asset rules

- Steam Demo is read only from `codex/demo-map1`; full game is read only from `codex/map-2`.
- Each manifest records the full Git commit SHA as `sourceBuildVersion`; the browser requests only the chosen variant manifest and catalog.
- Every `assetInventory` item records `sourceRef`, `outputRef`, source file/symbol, `usedBy`, `sourceOrigin`, and SHA-256. Its public output path must remain under `assets/<variant>/`, and every visual reference must point to an inventory item that declares that exact entry in `usedBy`. Generated achievement thumbnails additionally record their exact achieved-state `sourceOutputRef` and deterministic Sharp transform.
- The sync resolves each selected immutable Git object first. A legacy asset may be reused only from the committed Wiki HEAD when its prior inventory declares the same source path and its bytes match the recorded SHA-256; mutable game-worktree bytes are never read. New runtime and achievement art must resolve directly from the selected Git object. Asset paths, content records, translation catalogs, hashes, and build versions may not cross variants.
- Industrial-voxel UI is allowed only when the selected source has no approved reference. For cores, the approved reference is the selected ref's HUD resolver chain (`CARD_STAT_KEYS` → `STAT_ICON_IMAGES`) or its explicitly declared `CARD_ICON_IMAGES` fallback; the generic orb shell is not a core visual source. Contracts never receive generated or inferred art.
- Typed Character fields for signature name/description/badge, tradeoff, and recommendation are copy-value objects. They use stable Character copy IDs, while the recommended weapon resolves the existing `weapons.weapon.<weaponId>.name` ID. Both locale catalogs must resolve these IDs with exact numeric parity. Only registry-declared signature fields are projected.
- Every generated fact carries its source file and symbol for internal validation. A field that cannot be statically projected is rejected rather than inferred; provenance is not part of public rendering.
- `tools/validate-content.mjs` verifies bilingual copy, localized character-fact copy values, character-completeness fields, raw-damage provenance/derivation, explicit Enemy/Boss model-key usage provenance, inventory origin/SHA-256, declared entry usage, and variant isolation.

## Typed Character projection

| Player-visible field | Canonical source | Projection rule |
|---|---|---|
| Ordered stat rows | `src/stats.ts`: `PlayerStats`, `defaultStats()`; `src/characters.ts`: `CHARACTER_REGISTRY[id].stats` | Derive the exact stat-key order from source. Prepend physical Max HP and append physical move speed. Store raw value, baseline, delta, semantic/unit, and separate source arrays. |
| Physical defaults | `src/config.ts`: `PLAYER.maxHp`, `PLAYER.moveSpeed` | Baselines for the two physical rows; never conflate physical move speed with the stats multiplier. |
| Character balance | `src/config.ts`: `CHARACTER_BALANCE.<characterId>` | Resolve each registry-backed character record, including Field Engineer repair, Rack Hauler socket offsets, and Overclocker reward/contact-risk values, without executing a module. |
| Availability | `CHARACTER_REGISTRY`, `CHARACTER_REGISTRY[id].unlock`, `PROFILE.unlockedCharacters` | Publish registry activity, unlock kind, and starting-profile membership as three distinct source-backed claims. |
| Recommendation | `CHARACTER_REGISTRY[id].recommendedWeapon`, `labelWeaponOptions`, active weapon catalogue | The weapon must be active. Publish label-only guidance and explicitly exclude pool, order, weight, and loadout effects. |
| Signature | `CHARACTER_REGISTRY[id].signature.name`, `.description`, `.badge`, `.icon` | Publish those exact source-backed fields and their provenance. Do not duplicate the description as trigger/effect, call the badge a formula, or invent conditions/edge notes. Field Engineer currently states `1%` maximum HP per applicable Core upgrade. |

### Character visual references

- Every one of the 19 `PlayerStats` rows resolves directly through its selected-ref `src/hud.ts` declaration `STAT_ICON_IMAGES.<key>` and records relationship `exact-stat`.
- Physical Max HP and physical move speed resolve only from literal `{ id, icon }` rows in `src/characters.ts:characterStatRows`, with relationship `exact-physical-stat`. The AST extractor rejects unsupported, computed, missing, or duplicate rows.
- `xp-gain` is always `icon-stat-xp-gain-v2.png` from `STAT_ICON_IMAGES.xpGain`; `cursed-difficulty` is always `icon-stat-cursed.png` from `STAT_ICON_IMAGES.cursedDifficulty`. Substitution between them is forbidden.
- Signature and tradeoff icons resolve from each registry record when declared; the Demo's legacy HUD roster declarations remain the bounded fallback for its older schema. Recommended weapon visuals resolve through the matching `WEAPON_ICON_IMAGES.<weaponId>` declaration. Filenames, labels, and Core-card inference are not fallbacks.
- Availability remains text-only because the selected source declares no dedicated availability visual.
- Nested references point to same-variant inventory outputs. Shared binaries are copied once, `usedBy` contains `character.field-engineer` at most once, and each nested relationship keeps its own exact `usageSources` provenance.
- In the browser these small reference icons are decorative beside authoritative localized labels (`alt=""`, `aria-hidden="true"`). Invalid or absent runtime metadata suppresses the image without suppressing text. The primary portrait remains a separate semantic image with meaningful alternative text.

Character synchronization is fail-closed: the exact per-variant active registry, default/profile membership, model/portrait, complete stat-key set, values, unlock contracts, active recommendations, and signature balance records must all resolve. Unsupported syntax or drift stops synchronization rather than publishing an inferred partial record. Generated Character claims use `SourcedCopy` or explicit `SourceRef[]`; dense legacy `stats`/`unlock` facts are forbidden.
- The sync stages all generated files before publishing them to `public/`; a missing selected-variant asset aborts the run with its variant, stable entry ID, source path, and corrective action. On Windows it copies a finalized staged asset directory into the public variant directory instead of renaming it, which avoids interrupting an active Vite watcher while preserving the staged content boundary.

## Manual refresh sequence

1. Update `content/translations/es/<variant>.json` for any new source-derived copy IDs.
2. Run `npm run sync` from this project.
3. Run `npm run validate`.
4. Review and commit the generated manifests and synchronized assets with the wiki source. Do not deploy until validation succeeds and deployment is authorized.


## Immutable refs and roster rules

CI supplies the full commit SHAs resolved from the current remote tips of `codex/demo-map1` and `codex/map-2`; the initial automated baseline was Demo `d55e2499d8071574629346472c02c3d7b6782566` (`0.13.50-demo`) and Full Game `604f3fc0fa0dc7ac43812a58393a29a50c8d9977` (`0.30.17`). The projector never reads mutable game-worktree bytes.

Full Game Characters are the exact registry order `field-engineer`, `rack-hauler`, `overclocker`. Their primary portrait plus the registry-declared front/side-profile/back/top references are synchronized. Field Engineer's `sideProfileRef` is labeled as a **technical depth reference**, not misrepresented as the approved presentation side view. Rack Hauler and Overclocker use their declared orthographic turnaround views.

Rack Hauler's canonical turnaround is `ref-rack-hauler-{front,side,back,top}-v4-seafoam.png` in that order. All four RGBA exports require a decoded alpha bounding box with `24 px` transparent padding on every edge; v3 names are forbidden in both the manifest and generated asset tree.

`ENEMY_TYPES[9]` is the finale's separate InstancedMesh slot for the original Voltling silhouette. It inherits `VOLTLING_TYPE` and is intentionally omitted as a duplicate public entry. Slagcaster publishes the deployed v3 front/side/back and closed turnaround. Hazard Marshal publishes one canonical boss identity and the source-backed progressive assembly roster; implementation-only mesh geometry is not promoted into player-facing balance claims.

Achievement binaries live outside `public/` in the game repository. The inventory retains their exact source-relative `art/concept/achievements/...` paths, Git-object origin, per-state registry symbol, SHA-256, and variant-scoped output path. Sync also derives one 320×320 WebP catalogue thumbnail from each achieved-state image; cards and comparison tables use only that derivative, while detail galleries preserve the two full-resolution originals.
