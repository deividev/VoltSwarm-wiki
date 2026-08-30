# Product Requirements: Voltswarm Wiki v1

The Voltswarm Wiki v1 is a public, static, bilingual game guide for Voltswarm players. It lets players browse and compare the content available in the Steam Demo and full game without exposing development-only metadata.

## 1. Product goal

### Primary outcome

Provide one official player reference that lets a player select **Steam Demo** or **full game**, then see only that version's active content and game version.

### Success criteria

- [ ] Every v1 category is generated from the selected variant's canonical game data.
- [ ] No displayed gameplay number has a separately maintained wiki value.
- [ ] Selecting a variant never exposes entries, values, assets, or version metadata from the other variant.
- [ ] The manual sync copies every source-approved active-content asset that its selected variant references, or fails with an actionable diagnostic instead of producing an incomplete snapshot.
- [ ] English and Spanish provide the same mechanics; Spanish adds no editorial interpretation.
- [ ] The public site makes active spoilers visible, labels each source-marked provisional entry as **Provisional**, and clearly shows the active variant and build version.

## 2. Scope

### In scope: active content only

| Category | Required v1 experience |
|---|---|
| Weapons | Catalogue, visual cards, comparison table, and one detail page per active weapon. |
| Cores | Catalogue, visual cards, comparison table, and one detail page per active Core. |
| Mods | Catalogue, visual cards, comparison table, and one detail page per active Mod. |
| Playable characters | Catalogue, visual cards, comparison table, and one detail page per active character. |
| Enemies | Catalogue, visual cards, comparison table, and one detail page per active enemy. |
| Bosses | Catalogue, visual cards, comparison table, and one detail page per active boss. |
| Maps | Catalogue, visual cards, comparison table, and one detail page per active map. |
| Contracts | Catalogue, visual cards, comparison table, and one detail page per active contract. |
| Achievements | Full Game catalogue of all 20 active achievements with achieved/locked art and deterministic lightweight catalogue thumbnails; the Demo route explicitly states that achievements are unavailable. |

### Excluded from v1

- Planned, parked, discarded, inactive, unavailable, or future content.
- Analytics, telemetry, player behavior collection, empirical win-rate claims, or balance recommendations.
- A database, server-side runtime, account system, or content-management system.
- New generated art or replacement visuals; only approved in-game icons, portraits, and art may appear.
- MediaWiki visual identity, code, copy, or content taxonomy.
- Deployment during this planning task.

## 3. Approved product decisions

| Decision | Requirement |
|---|---|
| Project isolation | Build the site in the sibling project `C:\Users\david\Desktop\Agent Games Web\Voltswarm-Content-Wiki`. Do not modify game source for the wiki implementation. |
| Initial role | It is a public, player-facing game guide. Internal validation metadata remains in generated manifests and tooling, never in rendered pages. |
| Public spoilers | Active spoilers and provisional content are public from day one; they are not hidden behind authentication or a release gate. |
| Variant selector | The site switches between Steam Demo and full game. The Steam Demo source is `codex/demo-map1` and the full-game source is `codex/map-2`. Each variant loads an isolated manifest and shows players its localized variant name and game version; the exact source build identifier remains internal and is never rendered. |
| Canonical source | Gameplay source remains canonical. A manual sync command must generate each isolated normalized variant manifest before review/publish. Generated manifests are committed and versioned with the wiki source as reviewed public-content changes. |
| Rendering boundary | Browser code reads declarative generated data only. It does not import or run game runtime modules (for example, `src/weapons.ts`). |
| Hosting | The implementation is validated and published from `dist/client` to the canonical Cloudflare Pages project `voltswarm-content-wiki` at `https://voltswarm-content-wiki.pages.dev/`. Every public Wiki route requests `/` and carries its logical path in the validated `route` query parameter. Publishing deploys only reviewed manifests, synchronized approved assets, and the static client; it never needs game-repository access at build time. |

## 4. Functional requirements

### 4.1 Variant selection and isolation

| ID | Requirement |
|---|---|
| FR-01 | Offer a visible switch for **Steam Demo** and **full game**. |
| FR-02 | On initial load and after every switch, load only the chosen variant's normalized manifest. |
| FR-03 | Show the chosen variant name and exact `sourceBuildVersion` in persistent site chrome and on every catalogue/detail route. |
| FR-04 | Never merge, join, diff, calculate, or fall back between variant manifests in the browser. |
| FR-05 | Routes, search results, cards, tables, and details must all resolve through the active manifest. |
| FR-06 | If the selected manifest is unavailable or invalid, present a clear static-site error state and do not show stale data from the other variant. |

### 4.2 Discovery and navigation

| ID | Requirement |
|---|---|
| FR-07 | Provide global navigation to Home and each in-scope category. |
| FR-08 | Provide search over entries in the active variant only. |
| FR-09 | Show grouped category catalogues for every in-scope category. |
| FR-10 | Make each entry card/table row link to its own detail page. |
| FR-11 | Support reload-safe direct URLs for active-variant category and entry detail pages using canonical root-query URLs such as `/?route=%2Ffull-game%2Fcharacters%2Fcharacter.rack-hauler&lang=es`. |

### 4.3 Catalogue and detail presentation

| ID | Requirement |
|---|---|
| FR-12 | Every category provides a visual-card view and a table-comparison view sourced from the same active manifest entries. |
| FR-13 | Changing card/table view may change layout only; it may not change the selected variant, available entries, facts, or build version. |
| FR-14 | Each detail page presents its canonical active-content facts, approved visual asset when available, and links back to its category. |
| FR-15 | A visual card or detail may use only an approved in-game icon, portrait, or art asset synchronized from the active selected variant. When the selected source has no approved visual asset for that entry, use the industrial-voxel UI treatment without fabricating, substituting, or borrowing art. |
| FR-16 | Display a **Provisional** badge only when the selected manifest explicitly marks an active entry as provisional. Do not infer or display another status badge for other active entries. |
| FR-16A | Present Mods in canonical Common, Uncommon, Rare, Epic, Legendary order (Spanish: Común, Poco común, Raro, Épico, Legendario) with a stable ID tie-break. These player-facing rarity names map to the internal Gray, Green, Blue, Purple, Gold tier order. Cards, tables, and details retain the exact selected-variant `TIER_COLORS` accent; missing or unknown tier data receives no arbitrary rarity or color. |

### 4.4 Player-facing content and internal provenance

| ID | Requirement |
|---|---|
| FR-17 | Include only entries marked active by the selected snapshot. |
| FR-18 | Extract English canonical public copy from the source projection; do not hand-rewrite mechanics into wiki prose. |
| FR-19 | Resolve Spanish public copy through the translation catalog using stable copy IDs. Spanish must be concise and faithful, without editorial explanation. |
| FR-20 | Keep mechanics and numeric facts locale-independent. Locales change copy, never facts, availability, or variant selection. |
| FR-21 | Use only the generated snapshot for content; browser code must not derive gameplay values from duplicated constants or game runtime modules. |
| FR-22 | Keep source paths, source symbols, code URLs, registry IDs, model keys, per-claim sources, and other development provenance in the internal manifest and validation contract only. No public card, table, detail, search result, navigation surface, or footer may render them. |

## 5. Information architecture

```text
Home
├─ Variant switch: Steam Demo | Full game
├─ Global search (active variant only)
├─ Categories
│  ├─ Weapons
│  ├─ Cores
│  ├─ Mods
│  ├─ Playable characters
│  ├─ Enemies
│  ├─ Bosses
│  ├─ Maps
│  └─ Contracts
└─ Category route
   ├─ Card view
   ├─ Table-comparison view
   └─ Detail route for each entry
```

### Route behavior

- Variant context is explicit in the URL or another directly shareable route state; implementation must not rely solely on transient in-memory selection.
- A category page shows a single active variant at a time.
- Entry URLs identify both variant and stable entry ID, so a valid URL cannot accidentally resolve the same ID from another manifest.
- Search, cards, tables, breadcrumbs, and detail links preserve the active variant context.
- Generated and programmatic Wiki links always request `/`; the logical route is the first query parameter, followed deterministically by optional `lang`, `view`, and `q` state without duplicate keys.
- The parser prefers a validated `route` query value. Only when that key is absent may local/development navigation fall back to `location.pathname`; after a successful legacy-path load, `history.replaceState` canonicalizes the address without a network redirect.
- Unsafe or malformed explicit route values fail to the Full Game home. A route must be an origin-relative logical path rooted at `/steam-demo` or `/full-game`; protocols, `//`, controls, backslashes, query/fragment delimiters, traversal-like IDs, unknown categories, and excess segments are rejected.
- After the selected manifest loads, a syntactically valid detail ID that does not exist in its selected category canonicalizes to that category catalogue with `entryId` removed while preserving language, view, and search state.
- `#main-content` remains a same-page skip target and may coexist with canonical query state without becoming part of logical routing.

## 6. Canonical data and import contract

### 6.1 Source-of-truth rule

The game repository is the sole authority for gameplay content and values. During implementation, the wiki must have one manual pre-review/pre-publish synchronization boundary; this contract does not claim that the sync script is already implemented:

1. A sync script reads canonical game data for one source variant.
2. It projects only declarative, browser-safe facts into that variant's isolated normalized JSON manifest.
3. It inventories and copies every source-approved icon, portrait, and map-art asset actually referenced by active content for that selected variant.
4. It validates required values, stable IDs, asset references, copied selected-variant assets, copy IDs, active status, and exact source build version.
5. It fails rather than emitting a partial, guessed, stale, substituted, or cross-variant manifest/asset set.
6. The generated manifest and synchronized assets are committed and versioned with the wiki source as a reviewed public-content change, not untracked local artifacts.
7. The browser renders that manifest and its synchronized assets and does not execute game runtime modules.

The sync boundary may access the game repository during manual generation, but Cloudflare Pages deploys only `dist/client`, including committed manifests and synchronized approved assets, and never needs game-repository access at build time. The deployed browser bundle must contain no direct game-module import or runtime dependency.

### 6.2 Manifest isolation

Create and validate one independent manifest per variant. A manifest must not reference records from the other variant.

```json
{
  "schemaVersion": 1,
  "variant": "steam-demo | full-game",
  "sourceBuildVersion": "exact source value",
  "entries": [
    {
      "id": "stable-canonical-id",
      "category": "one-in-scope-category",
      "availability": "active",
      "copy": {
        "nameId": "stable.copy.id",
        "descriptionId": "stable.copy.id when canonical public copy exists"
      },
      "visual": {
        "treatment": "approved-asset | industrial-voxel-ui",
        "assetRefs": ["selected-variant source-approved asset reference when treatment is approved-asset"],
        "assetRoles": ["ordered source-backed role for each asset when the entry has a gallery"]
      },
      "facts": "declarative, source-projected category facts only"
    }
  ],
  "copy": {
    "en": "canonical English extraction"
  }
}
```

This shape is a contract, not a license to invent data. `facts` contains only fields mapped from canonical game data during implementation; it may not contain manually maintained mechanics, numbers, inferred fields, or editorial text. `visual.treatment` is `approved-asset` only when every listed asset reference is source-approved, resolvable, and copied from the selected variant. It is `industrial-voxel-ui` only when that active entry has no source-approved visual asset; it must have no fabricated, substituted, or cross-variant asset reference.

### 6.3 Asset inventory and synchronization

For each selected variant, the manual sync must treat the source-approved asset inventory as part of the public content snapshot:

- Copy/synchronize every source-approved icon, portrait, and map-art asset actually referenced by active content.
- Keep copied assets variant-isolated. A selected variant may not resolve, copy, substitute, or borrow an asset from the other variant.
- An active entry with one or more source-approved visual references must use `visual.treatment: "approved-asset"`; every referenced asset must resolve and copy successfully. A multiasset gallery must inventory one ordered, localized, source-backed `assetRoles` token per reference; numbered fallback views are forbidden.
- An active entry with no source-approved visual asset may use `visual.treatment: "industrial-voxel-ui"` only. This is the sole permitted no-art presentation and must not create substitute visual art.
- On any expected asset failure, stop the sync before writing a publishable snapshot. The diagnostic must identify the selected variant, stable entry ID, asset reference/path, and the corrective action needed (for example, approve the selected-variant asset, fix its source reference/path, or remove a stale reference from canonical active content).

### 6.4 Validation requirements

The manual sync validation must fail when any of the following occurs:

- A public fact contains an unexpected `null`, or any public manifest value contains `NaN`, `Infinity`, or `-Infinity` before serialization. Source `unlockAtS: Infinity` is the sole semantic projection exception and must become the explicit `not-time-gated` token.
- The 90-key numeric display map differs from `content/numeric-format-contract.json` in key inventory, style, scale, sign, localized unit, or suffix semantics.

- [ ] A required active entry lacks its stable ID, category, active availability, English name copy ID, or source build version.
- [ ] A category-specific required projection is absent.
- [ ] A displayed fact cannot be traced to canonical source data.
- [ ] An active entry's expected source-approved icon, portrait, or map-art asset cannot be resolved or copied; the failure diagnostic must name the selected variant, stable entry ID, asset reference/path, and corrective action.
- [ ] An asset reference is not a selected-variant, approved in-game icon, portrait, or art asset, or it is borrowed, substituted, or fabricated.
- [ ] An entry uses `industrial-voxel-ui` despite having a source-approved visual asset, or uses any art while marked `industrial-voxel-ui`.
- [ ] English or Spanish copy IDs are missing, duplicated, or unresolved.
- [ ] An entry is planned, parked, discarded, inactive, or unavailable.
- [ ] A provisional badge is emitted without an explicit canonical source marker, or an explicit source marker is omitted from the rendered entry.
- [ ] A record, asset, copy ID, or source-build version crosses variant boundaries.

### 6.5 Per-category minimum projection

Every active entry, regardless of category, requires the common manifest fields above. Category-specific projections below define the minimum *content role*; their exact field names and values must be documented from canonical source during implementation, not invented here.

| Category | Minimum source-projected content | Notes |
|---|---|---|
| Weapons | Stable weapon identity, canonical public copy, active status, selected-variant source-approved icon/art when referenced, and every canonical weapon fact selected for the detail/table projection. | Do not introduce manual targeting, damage, timing, or upgrade fields. |
| Cores | Stable Core identity, canonical public copy, active status, selected-variant source-approved icon/art when referenced, and the complete typed tier/runtime projection defined below. | Runtime explanations may be synthesized only from recognized selected-ref symbols. Their per-claim provenance is validated internally and is never rendered. |
| Mods | Stable Mod identity, canonical public copy, active status, selected-variant source-approved icon/art when referenced, exactly one fixed sourced tier, canonical Mod facts, and the ordered source-projected `TIER_COLORS` palette. | Render semantic rarity names instead of internal color-tier literals. Preserve variant isolation; stacking/re-drops do not upgrade a Mod's tier, and CSS must consume the manifest color rather than duplicate the game palette. |
| Playable characters | Stable character identity, canonical public copy, active status, selected-variant source-approved portrait/art when referenced, and canonical character facts selected for the detail/table projection. | Do not manufacture a character taxonomy. |
| Enemies | Stable enemy identity, canonical public copy, active status, selected-variant source-approved portrait/art when referenced, and canonical enemy facts selected for the detail/table projection. | Keep only active enemy records. |
| Bosses | Stable boss identity, canonical public copy, active status, selected-variant source-approved portrait/art when referenced, and canonical boss facts selected for the detail/table projection. | Keep only active boss records. |
| Maps | Stable map identity, canonical public copy, active status, selected-variant source-approved map art when referenced, and canonical map facts selected for the detail/table projection. | Do not document planned maps. |
| Contracts | Stable contract identity, canonical public copy, active status, and canonical objective/reward facts selected for the detail/table projection. | If source supplies no approved visual, use only the permitted industrial-voxel UI treatment. No manually rephrased thresholds or rewards. |

### Character comparison contract

Character entries use optional typed `CharacterDetails`; they do not expose the registry's dense `stats` and `unlock` objects as generic facts. The comparison row order is source-derived from the canonical `PlayerStats`/`defaultStats()` key order, with physical Max HP before it and physical move speed after it. Every row carries a stable localized label, raw character value, source baseline, arithmetic delta, explicit display semantic/unit, and separate value/baseline provenance arrays. Rating values remain ratings: in particular, Armor `0.05` is not presented as 5% damage reduction, and physical movement speed `11` is distinct from the `stats.moveSpeed` multiplier `1`.

The Character catalogue provides purpose-built cards and a future-safe comparison table. Detail pages progressively disclose overview, all comparison rows, the exact source-declared signature name/description/badge, tradeoff and recommendation scope, and availability. Registry IDs, model identity, source paths, symbols, and per-claim provenance remain internal validation data and are not rendered. They do not split one registry description into invented trigger/effect fields, relabel a badge as a formula, or add generic conditions and runtime edges that are absent from the registry. Search indexes localized Character labels and copy plus formatted comparison values; it never serializes arbitrary nested JSON.

Availability always separates three facts: inclusion in the active Character registry, the registry's `unlock.kind`, and membership in the starting profile's `unlockedCharacters`. A recommended weapon is label-only guidance, not a full loadout or draft-pool mutation.

#### Field Repair runtime truth

Field Repair is projected only from recognized static AST and call-site shapes. A gameplay Core draft card must first apply, then increase its own `coreLevels[card.id]`; only then is repair calculated as `min(maxHp, hp + maxHp * 0.01)` using post-upgrade Max HP. This includes first installs, repeats, Chaos, and recording-forced Core selections that use `applyUpgrade`. Weapons, branches, Mods, fallback selections, Hull Plates, and non-incrementing Cores do not qualify. There is no rounding, minimum heal, or overheal, and full HP produces zero net healing. Replay, Boss Lab, and rebuild paths do not call repair; later HP top-ups remain separate behavior.

#### Canonical Character visual references

Every Character comparison row carries a required same-variant nested visual reference with exact selected-source provenance. The 19 `PlayerStats` rows resolve directly through `STAT_ICON_IMAGES.<key>` (`exact-stat`); physical Max HP and physical move speed resolve only through literal `characterStatRows` `{ id, icon }` declarations (`exact-physical-stat`). XP Gain and Cursed Difficulty are distinct invariants: `icon-stat-xp-gain-v2.png` / `STAT_ICON_IMAGES.xpGain` may never be replaced by `icon-stat-cursed.png` / `STAT_ICON_IMAGES.cursedDifficulty`, or vice versa.

Rack Hauler publishes only the registry-declared v4 seafoam front, side, back, and top PNGs. Each export preserves exactly 24 transparent pixels on all four edges; validation decodes the PNG alpha channel and fails on filename, order, format, or padding drift. The v3 public outputs are removed atomically with the variant asset tree.

Field Repair, Damage tradeoff, and Bolt Cannon recommendation may carry optional module visuals only when the exact HUD Character roster declarations resolve. Bolt uses the `recommendedWeapon` relationship and `WEAPON_ICON_IMAGES.bolt`. Availability remains text-only. Shared binaries reuse one variant inventory output and one idempotent `usedBy` entry; the sync must fail rather than infer from Core titles, card IDs, filenames, labels, generic orbs, portraits, emoji, or another variant.

Before implementation, the sync design must convert each row's selected canonical facts into an explicit field mapping. A field that cannot be sourced and validated is omitted from the presentation rather than guessed.

### 6.6 Complete Core projection

The active Core catalogue is the exact set union of `PROFILE.unlockedCores` and `CORE_QUEUE`, not only the `STAT_CARDS` array. For both selected variants that union contains exactly these 20 IDs:

`damage`, `attack-speed`, `crit-chance`, `crit-damage`, `move-speed`, `attack-range`, `pickup-range`, `projectile-speed`, `area`, `armor`, `regen`, `max-hp`, `evasion`, `thorns`, `lifesteal`, `duration`, `luck`, `cursed`, `projectile-count`, `chaos`.

Every Core entry must include:

- five ordered tier rows: Gray, Green, Blue, Purple, Gold;
- source magnitude, correct display unit, canonical/localized effect, and ordinary-draft availability per tier;
- typed behavior and stacking kind, caps/formulas where applicable, draft eligibility, affected systems, edge notes, and `SourceRef[]` provenance for each synthesized claim;
- recursively resolved copy IDs in complete English and Spanish catalogs;
- a concise tier summary on cards and in the dedicated responsive Core comparison table, plus complete mechanics on the detail route.

The sync must fail when the active union, recognized AST shapes, tier order, source magnitudes, runtime formulas, or special-card rules drift. It may not import or execute game modules, infer semantics from titles, emit an unlabeled magnitude array, or silently preserve an obsolete interpretation.

Ammo Feeder is `+1` projectile/countable unit. It is ordinary-draft legal only at Purple and Gold and only when the installed build includes Bolt Cannon, Orbiting Blades, Scrap Tire, or Scrap Turbine. Chaos Module uses its rolled rarity to uniformly select a marginally useful, build-benefiting stat card, applies that card's same-tier magnitude, and records a Chaos level rather than a level of the chosen stat. Its internal choice does not filter candidates by profile unlock state.

The projection must distinguish additive rating, additive percentage points, multipliers, multiplicative compounding, and final chance. At minimum it must preserve: Crit Chance cap `1`; Armor reduction `a / (a + 1)` with rounded incoming damage of at least `1`; Evasion `e / (e + 100)`; Regeneration every `10s` with HP/min conversion; Lifesteal healing `1 HP` on a `1s` global cooldown with a `100%` cap; multiplicative Pickup Range compounding; Cursed `+v` difficulty and `+1.6v` XP gain; no direct heal from Max HP itself, followed by Field Engineer repair on successful Core installs/upgrades when applicable; and Luck as a rarity-weight shift rather than direct probability.

## 7. Localization model

| Element | Requirement |
|---|---|
| Canonical English | Extract English public copy into the selected variant manifest. It is the canonical copy source for the wiki. |
| Spanish | Maintain a separate Spanish catalog keyed by the same stable copy IDs. It must be concise and faithful to the English canonical copy. |
| Mechanics | Store mechanics/facts as locale-independent data. Neither translation may alter values or rules. |
| Editorial policy | Spanish must not add explanations, opinions, balance guidance, or contextual interpretation. The same constraint applies to English source projection. |
| Completeness | Publishing validation fails if a public active entry has unresolved English or Spanish public copy. |

## 8. UI and visual requirements

### Visual direction

- Use Voltswarm's industrial-voxel style.
- Do not imitate MediaWiki or Megabonk Wiki branding, visual identity, code, copy, or taxonomy.
- Use Megabonk Wiki only as a reference for the structural pattern: global navigation, search, grouped category catalogues, and linked details.
- Reuse approved in-game assets only; no newly generated visual substitutes.

### Required visible UI

- [ ] Persistent active-variant label.
- [ ] Player-facing game version alongside the localized active-variant label; never render the internal source build identifier.
- [ ] English/Spanish language control.
- [ ] Global category navigation and active-variant search.
- [ ] Category view control for cards and comparison table.
- [ ] Linked detail pages with return navigation.
- [ ] Clear empty/error state for an unavailable or invalid selected manifest, without showing the other variant.
- [ ] Public **Provisional** badge treatment for active entries explicitly marked provisional by the selected source manifest.

### Accessibility and responsiveness

- Variant, language, search, navigation, and view controls must be keyboard usable with visible focus.
- Tables must remain readable on narrow screens through an accessible responsive treatment; do not hide canonical facts merely to fit a viewport.
- Primary portraits require meaningful text alternatives derived from canonical localized copy. Small Character stat/module icons beside existing localized labels are decorative (`alt=""`, `aria-hidden="true"`); text remains authoritative and must render when visual metadata is absent or invalid.
- Information cannot rely on color alone; variant/provisional state must include text.

## 9. Static deploy model

| Concern | v1 requirement |
|---|---|
| Output | Static HTML, CSS, JavaScript, selected-variant synchronized approved assets, and generated variant manifests. |
| Runtime | A static client served by Cloudflare Pages from `dist/client`; there is no application database, authentication service, content-sync runtime, or browser execution of game modules. |
| Content refresh | Manually run sync for each variant before every review/publish candidate. Commit and version each generated manifest and its synchronized approved assets with the wiki source as a reviewed public-content change. Browser visitors never run the sync script. |
| Hosting | Deploy the validated `dist/client` output to the Cloudflare Pages project `voltswarm-content-wiki` only after explicit authorization. The package includes only the static client, reviewed manifests, and synchronized approved assets; the root-query routing contract must remain intact. |
| Hosting exclusion | Do not plan for Vercel Hobby; it is not compatible with the intended commercial use. |
| Deployment now | No deployment is authorized in this planning task. |

## 10. Acceptance criteria

### Content and correctness

- [ ] Both variant manifests are generated manually from their canonical source snapshots before review/publish.
- [ ] Each generated manifest is committed and versioned with the wiki source as a reviewed public-content change, not an untracked local artifact.
- [ ] Each manifest contains only active entries from all eight v1 categories.
- [ ] Every rendered entry and fact is traceable to the selected variant's canonical source projection.
- [ ] Missing required data causes sync failure, not a guessed or partial publishable manifest.
- [ ] Every source-approved icon, portrait, and map-art asset referenced by active selected-variant content is synchronized with its manifest, or sync fails before output with the selected variant, stable entry ID, asset reference/path, and corrective action.
- [ ] The precise source build version is present in every manifest and visibly rendered for its selected variant.

### Isolation and navigation

- [ ] Switching variants replaces the active data source with the appropriate isolated manifest.
- [ ] Search, catalogues, tables, detail pages, images, and version labels never mix variants.
- [ ] A shared route resolves deterministically to an entry in one specified variant.
- [ ] Every generated Wiki link uses `/?route=...`; copied English/Spanish detail, catalogue, view, and search URLs reload from the server root without relying on a physical deep path.
- [ ] Invalid explicit route values fail safely, legacy local paths canonicalize with `replaceState`, and back/forward, exact/ancestor `aria-current`, title/focus, skip, retry, and query-state preservation remain correct.
- [ ] Well-formed unknown detail IDs canonicalize after manifest resolution to the exact English/Spanish category catalogue URL and remain correct through reload and back/forward navigation.
- [ ] Every category has both card and table views driven from the same entry collection.

### Localization and public readiness

- [ ] English and Spanish are available for every public active entry.
- [ ] Spanish uses stable copy IDs and contains no editorial explanation.
- [ ] Mechanics/numbers are unchanged by locale.
- [ ] Active spoilers remain visible, and only entries explicitly marked provisional by canonical source data display a **Provisional** badge.
- [ ] Only approved in-game visual assets are used.
- [ ] No visual asset is omitted, substituted, fabricated, or borrowed across variants; entries with no source-approved visual use only the permitted industrial-voxel UI treatment.

### Delivery

- [ ] The Cloudflare Pages static client requires no application database, authentication service, content-sync runtime, or game-module execution.
- [ ] Cloudflare Pages deploys only `dist/client`, including generated variant manifests and synchronized approved assets, and never needs game-repository access at build time.
- [ ] Pages publishing is performed only when authorized; any later domain migration preserves the root-query URL contract.
- [ ] After implementation, sync validation and the site validation/build complete before Cloudflare Pages deployment.
- [ ] No deployment occurs until implementation and validation are complete and authorized.

## 11. Implementation handoff checklist

- [ ] Define an explicit, validated source-to-manifest field map for each category.
- [ ] Define the selected-variant source-approved asset inventory and its source-to-output mapping for every active asset reference.
- [ ] Implement the manual sync command and fail-closed validation.
- [ ] Implement isolated variant loading, route context, bilingual catalogs, global search, catalogues, card/table views, and details.
- [ ] Validate static output and both source snapshots.
- [ ] Deploy `dist/client` to `https://voltswarm-content-wiki.pages.dev/` through Cloudflare Pages only after validation and authorization.


## Publication baseline and automation (2026-08-30)

- The initial automated baseline is Steam Demo `d55e2499d8071574629346472c02c3d7b6782566` (`0.13.50-demo`, 84 active entries) and Full Game/Map `604f3fc0fa0dc7ac43812a58393a29a50c8d9977` (`0.30.17`, 113 active entries).
- Every candidate resolves the current `codex/demo-map1` and `codex/map-2` remote tips to full commit SHAs and publishes them only as one validated snapshot.
- Full Game publishes Field Engineer, Rack Hauler, and Overclocker; 29 active Contracts; and 20 active Achievements.
- The finale-only Voltling pool slot is a rendering implementation detail and is deduplicated into the canonical public Voltling identity. Slagcaster uses the approved v3 deployed turnaround, while Hazard Marshal remains one boss identity with source-backed progressive assembly facts.
