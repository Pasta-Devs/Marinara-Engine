import type { AgentContext } from "@marinara-engine/shared";

export function resolveIdentityCharacterScopes(
  promptCharacterIds: string[],
  identity: { id: string | null; source: "persona" | "character" | null },
): { promptCharacterIds: string[]; lorebookCharacterIds: string[] } {
  const lorebookCharacterIds =
    identity.source === "character" && identity.id && !promptCharacterIds.includes(identity.id)
      ? [...promptCharacterIds, identity.id]
      : promptCharacterIds;
  return { promptCharacterIds, lorebookCharacterIds };
}

export function buildRetryAgentPersona(
  identity: {
    identityId: string | null;
    name: string;
    description: string;
    personality?: string;
    backstory?: string;
    appearance?: string;
    outfit?: string;
    scenario?: string;
    publicFace?: string;
    personaStats?: NonNullable<AgentContext["persona"]>["personaStats"];
    customFields?: NonNullable<AgentContext["persona"]>["customFields"];
    rpgStats?: NonNullable<AgentContext["persona"]>["rpgStats"];
    wardrobeOutfitTags?: NonNullable<AgentContext["persona"]>["wardrobeOutfitTags"];
    wardrobeChoices?: NonNullable<AgentContext["persona"]>["wardrobe"] | null;
    nameAliases?: string[];
  },
  resolveText: (value?: string) => string | undefined,
): AgentContext["persona"] {
  if (identity.identityId === null) return null;
  return {
    name: identity.name,
    ...(identity.nameAliases?.length ? { nameAliases: identity.nameAliases } : {}),
    description: resolveText(identity.description) ?? "",
    personality: resolveText(identity.personality) || undefined,
    backstory: resolveText(identity.backstory) || undefined,
    appearance: resolveText(identity.appearance) || undefined,
    outfit: resolveText(identity.outfit) || undefined,
    scenario: resolveText(identity.scenario) || undefined,
    publicFace: resolveText(identity.publicFace) || undefined,
    ...(identity.wardrobeOutfitTags ? { wardrobeOutfitTags: identity.wardrobeOutfitTags } : {}),
    ...(identity.wardrobeChoices ? { wardrobe: identity.wardrobeChoices } : {}),
    ...(identity.personaStats ? { personaStats: identity.personaStats } : {}),
    ...(identity.customFields?.length ? { customFields: identity.customFields } : {}),
    ...(identity.rpgStats ? { rpgStats: identity.rpgStats } : {}),
  };
}
