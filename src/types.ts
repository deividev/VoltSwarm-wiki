export const variantIds = ['steam-demo', 'full-game'] as const;
export type VariantId = (typeof variantIds)[number];

export const categoryIds = [
  'weapons',
  'cores',
  'mods',
  'characters',
  'enemies',
  'bosses',
  'maps',
  'contracts',
  'achievements',
] as const;
export type CategoryId = (typeof categoryIds)[number];

export type Locale = 'en' | 'es';

export interface SourceRef {
  file: string;
  symbol: string;
}

export interface CopyValue {
  copyId: string;
}

export interface Fact {
  key: string;
  value: unknown;
  source: SourceRef;
}

export const coreTierIds = ['gray', 'green', 'blue', 'purple', 'gold'] as const;
export type CoreTierId = (typeof coreTierIds)[number];

export const modTierIds = coreTierIds;
export type ModTierId = (typeof modTierIds)[number];

export interface ModTierColor {
  tier: ModTierId;
  color: `#${string}`;
  source: SourceRef;
}

export interface ModRegistryProjection {
  id: string;
  tier: ModTierId;
  source: SourceRef;
}

export interface ModTierManifest {
  registrySource: SourceRef;
  entries: ModRegistryProjection[];
  palette: ModTierColor[];
}

export const coreBehaviorKinds = [
  'additive-multiplier',
  'additive-final-chance',
  'multiplicative-current-value',
  'additive-rating',
  'additive-flat',
  'additive-points',
  'capped-percentage-points',
  'rarity-weight-shift',
  'dual-additive-multiplier',
  'build-gated-quantity',
  'random-eligible-stat',
] as const;
export type CoreBehaviorKind = (typeof coreBehaviorKinds)[number];

export interface SourcedCopy {
  copy: CopyValue;
  sources: SourceRef[];
}

export interface CoreTierRow {
  tier: CoreTierId;
  name: CopyValue;
  available: boolean;
  magnitude: number | null;
  effect: CopyValue;
  magnitudeSources: SourceRef[];
  availabilitySources: SourceRef[];
}

export interface CoreDetails {
  behaviorKind: CoreBehaviorKind;
  behaviorKindSources: SourceRef[];
  tiers: CoreTierRow[];
  behavior: SourcedCopy;
  stacking: SourcedCopy;
  eligibility: SourcedCopy;
  consumers: SourcedCopy;
  formula?: SourcedCopy;
  edgeNotes: SourcedCopy[];
}

export const characterStatSemanticKinds = [
  'flat',
  'multiplier',
  'chance-fraction',
  'fraction-percent',
  'percentage-points',
  'rating',
  'world-units',
  'hp-per-tick',
] as const;
export type CharacterStatSemanticKind = (typeof characterStatSemanticKinds)[number];

export interface CharacterVisualReference {
  assetRef: string;
  relationship: 'exact-stat' | 'exact-physical-stat' | 'signature' | 'tradeoff' | 'recommendedWeapon';
  source: SourceRef;
}

export interface CharacterStatRow {
  id: string;
  label: CopyValue;
  value: number;
  baseline: number;
  delta: number;
  display: {
    kind: CharacterStatSemanticKind;
    unit?: string;
  };
  visual: CharacterVisualReference;
  valueSources: SourceRef[];
  baselineSources: SourceRef[];
  meaning?: SourcedCopy;
  formula?: SourcedCopy;
}

export interface CharacterDetails {
  identity: {
    registryId: string;
    modelKey: string;
    registrySources: SourceRef[];
    modelSources: SourceRef[];
  };
  availability: {
    registryActive: true;
    unlockKind: 'default' | 'contract';
    startingProfile: boolean;
    summary: SourcedCopy;
    registrySources: SourceRef[];
    unlockSources: SourceRef[];
    profileSources: SourceRef[];
  };
  stats: CharacterStatRow[];
  signature: {
    name: CopyValue;
    badge: CopyValue;
    description: SourcedCopy;
    nameSources?: SourceRef[];
    badgeSources?: SourceRef[];
    repairFraction?: number;
    timing?: 'post-upgrade';
    cap?: 'max-hp';
    rounding?: 'none';
    sources: SourceRef[];
    visual?: CharacterVisualReference;
  };
  tradeoff: SourcedCopy & { visual?: CharacterVisualReference };
  recommendation: {
    weaponId: string;
    weaponName: CopyValue;
    guidance: SourcedCopy;
    labelOnly: true;
    altersDraftPool: false;
    sources: SourceRef[];
    visual?: CharacterVisualReference;
  };
}

export const visualAssetRoleIds = [
  'portrait', 'front', 'side', 'back', 'top', 'technical-side',
  'deployed-front', 'deployed-side', 'deployed-back',
  'closed-front', 'closed-side', 'closed-back',
  'ground-texture', 'arena-wall', 'achieved', 'locked',
] as const;
export type VisualAssetRole = (typeof visualAssetRoleIds)[number];

export interface WikiEntry {
  id: string;
  category: CategoryId;
  availability: 'active';
  provisional?: true;
  copy: { nameId: string; descriptionId?: string };
  visual: {
    treatment: 'approved-asset' | 'industrial-voxel-ui';
    assetRefs: string[];
    assetRoles?: VisualAssetRole[];
    thumbnailRef?: string;
  };
  facts: Fact[];
  core?: CoreDetails;
  character?: CharacterDetails;
  source: SourceRef;
}

export interface AssetInventoryItem {
  sourceRef: string;
  outputRef: string;
  usedBy: string[];
  source: SourceRef;
  usageSources?: Array<{ entryId: string; source: SourceRef }>;
  sourceOrigin: string;
  sha256: string;
  derivative?: {
    sourceOutputRef: string;
    width: number;
    height: number;
    format: 'webp';
    quality: number;
    effort: number;
  };
}

export interface WikiManifest {
  schemaVersion: 1;
  variant: VariantId;
  variantLabel: string;
  gameVersion: string;
  gameVersionSource: SourceRef;
  sourceBuildVersion: string;
  sourceRef: string;
  entries: WikiEntry[];
  modTiers: ModTierManifest;
  copy: { en: Record<string, string> };
  assetInventory: AssetInventoryItem[];
}

export interface TranslationCatalog {
  schemaVersion: 1;
  variant: VariantId;
  locale: 'es';
  copy: Record<string, string>;
}
