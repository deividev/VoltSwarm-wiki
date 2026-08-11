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

export interface WikiEntry {
  id: string;
  category: CategoryId;
  availability: 'active';
  provisional?: true;
  copy: { nameId: string; descriptionId?: string };
  visual: {
    treatment: 'approved-asset' | 'industrial-voxel-ui';
    assetRefs: string[];
  };
  facts: Fact[];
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
}

export interface WikiManifest {
  schemaVersion: 1;
  variant: VariantId;
  variantLabel: string;
  sourceBuildVersion: string;
  sourceRef: string;
  entries: WikiEntry[];
  copy: { en: Record<string, string> };
  assetInventory: AssetInventoryItem[];
}

export interface TranslationCatalog {
  schemaVersion: 1;
  variant: VariantId;
  locale: 'es';
  copy: Record<string, string>;
}
