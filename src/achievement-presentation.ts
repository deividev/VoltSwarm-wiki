export interface AchievementPresentation {
  cardDescription: string;
  tableRequirement: string;
  detailRequirement: string;
  showDetailSummary: false;
  showProvenance: false;
}

const internalRequirementPattern = /^(?:achievement(?:s)?[.:]|steamApiName$|hidden$|iconStates$|ACH_[A-Z0-9_]+$)|https?:\/\/|(?:^|[\\/])src[\\/]|\.(?:ts|tsx|js|mjs)(?:\s|$)/i;

export function achievementPresentation(category: string, requirement: string): AchievementPresentation | null {
  if (category !== 'achievements') return null;
  if (!requirement.trim()) throw new Error('Achievement unlock requirements must not be empty.');
  if (internalRequirementPattern.test(requirement.trim())) {
    throw new Error('Achievement unlock requirements must be player-facing copy, not internal identifiers or source locations.');
  }
  return {
    cardDescription: requirement,
    tableRequirement: requirement,
    detailRequirement: requirement,
    showDetailSummary: false,
    showProvenance: false,
  };
}

export function publicFactsForCategory<T extends { key: string }>(
  category: string,
  facts: readonly T[],
  hiddenKeys: ReadonlySet<string>,
): T[] {
  if (category === 'achievements') return [];
  return facts.filter((fact) => !hiddenKeys.has(fact.key));
}
