import type { TFunction } from "i18next";
import {
  cardFromPersona,
  independentCardFields,
  type CharacterData,
  type PersonaCardSnapshot,
} from "@marinara-engine/shared";
import { serializeTrackerCardColorConfig } from "../../lib/tracker-card-colors";
import { translate } from "../../localization/i18n";
import type { PersonaFormData } from "./persona-card-view";

// What the persona editor reads from its card besides the sections: section status, the version snapshot, the card a
// persona becomes as a character, the image generators' seed. Each takes the persona view of the card draft
// (persona-card-view), so the one editor screen can read a persona the same way.

/** Persona fields whose typed quotes are formatted on edit (card `data` keys and extension keys share these names). */
/** The character card a persona becomes with "Add as character". */
export function characterDataFromPersona(formData: PersonaFormData): CharacterData {
  return cardFromPersona(
    independentCardFields({
      ...formData,
      name: formData.name.trim(),
      phoneticName: formData.phoneticName.trim() || undefined,
      personaStats: formData.personaStats ?? undefined,
      convoBehavior: formData.convoBehavior?.instruction?.trim() ? formData.convoBehavior : undefined,
    }),
  );
}

/** A persona section's status line in the section list. */
export function personaSectionStatus(id: string, form: PersonaFormData, localizeUi: TFunction) {
  const filled = (...values: unknown[]) => values.filter((value) => typeof value === "string" && value.trim()).length;
  const switched = (on: boolean) => localizeUi(on ? "editor.status.on" : "editor.status.off");
  switch (id) {
    case "metadata":
      return form.name.trim()
        ? localizeUi("editor.status.done")
        : { text: localizeUi("editor.status.needsName"), tone: "bad" as const };
    case "card":
      return localizeUi("editor.status.ofTotal", {
        value: filled(form.summary, form.description, form.personality, form.backstory, form.scenario),
        total: 5,
      });
    case "appearance":
      return filled(form.appearance)
        ? localizeUi("editor.status.written")
        : { text: localizeUi("editor.status.empty"), tone: "todo" as const };
    case "greetings":
      return filled(form.mes_example)
        ? localizeUi("editor.status.written")
        : { text: localizeUi("editor.status.empty"), tone: "todo" as const };
    case "convo":
      return filled(form.convoDisplayName, form.aboutMe, form.convoBehavior?.instruction)
        ? localizeUi("editor.status.set")
        : { text: localizeUi("editor.status.notSet"), tone: "todo" as const };
    case "stats":
      return switched(form.personaStats?.enabled === true || form.personaStats?.rpgStats?.enabled === true);
    case "details":
      return form.personaVersion ? localizeUi("editor.status.version", { value: form.personaVersion }) : null;
    default:
      return null;
  }
}

export const PERSONA_VERSION_COMPARE_FIELDS: Array<{
  key: keyof PersonaCardSnapshot;
  labelKey: string;
}> = [
  { key: "name", labelKey: "editor.avatar.cardChoice.field.name" },
  { key: "creator", labelKey: "editor.avatar.cardChoice.field.creator" },
  { key: "creatorNotes", labelKey: "ui.characters.metadatatab.creatorNotes" },
  { key: "summary", labelKey: "ui.characters.summary.label" },
  { key: "mes_example", labelKey: "chat.settings.inlineEditor.fields.exampleDialogue" },
  { key: "description", labelKey: "editor.avatar.cardChoice.field.description" },
  { key: "personality", labelKey: "editor.avatar.cardChoice.field.personality" },
  { key: "scenario", labelKey: "editor.avatar.cardChoice.field.scenario" },
  { key: "backstory", labelKey: "editor.avatar.cardChoice.field.backstory" },
  { key: "appearance", labelKey: "editor.avatar.cardChoice.field.appearance" },
  { key: "publicFace", labelKey: "chat.settings.inlineEditor.fields.publicFace" },
  { key: "imageAppearance", labelKey: "ui.characters.characterversionhistorypanel.field.imageAppearanceOverride" },
  {
    key: "imageAppearanceEnabled",
    labelKey: "ui.characters.characterversionhistorypanel.field.useImageAppearanceOverride",
  },
  { key: "imageNegativeTags", labelKey: "ui.cards.appearanceImageTags.negativeTags" },
  { key: "wardrobe", labelKey: "ui.cards.wardrobe.title" },
  { key: "characterSheetImageId", labelKey: "ui.characters.charactersheet.title" },
  {
    key: "useCharacterSheetAsReference",
    labelKey: "ui.characters.characterversionhistorypanel.field.useCharacterSheetAsReference",
  },
  { key: "avatarCrop", labelKey: "ui.ui.avatarcropwidget.avatarCrop" },
  { key: "nameColor", labelKey: "ui.characters.characterversionhistorypanel.field.nameColor" },
  { key: "dialogueColor", labelKey: "ui.characters.characterversionhistorypanel.field.dialogueColor" },
  { key: "boxColor", labelKey: "ui.characters.characterversionhistorypanel.field.boxColor" },
  { key: "personaStats", labelKey: "ui.chat.personastatswidget.personaStats" },
  {
    key: "trackerCustomFieldDefaults",
    labelKey: "ui.characters.statstab.trackerCustomFields",
  },
  { key: "tags", labelKey: "editor.avatar.cardChoice.field.tags" },
  { key: "nameAliases", labelKey: "ui.cards.otherNames.label" },
  { key: "savedStatusOptions", labelKey: "ui.characters.characterversionhistorypanel.field.savedStatusOptions" },
  { key: "convoDisplayName", labelKey: "ui.characters.convoprofilefields.convoDisplayName" },
  { key: "aboutMe", labelKey: "ui.characters.convoprofilefields.aboutMe" },
];

export function buildCurrentPersonaSnapshot(formData: PersonaFormData): PersonaCardSnapshot {
  return {
    name: formData.name,
    creator: formData.creator,
    personaVersion: formData.personaVersion,
    versioningEnabled: String(formData.versioningEnabled),
    creatorNotes: formData.creatorNotes,
    cardFieldAlternatives: JSON.stringify(formData.cardFieldAlternatives),
    wardrobe: JSON.stringify(formData.wardrobe),
    summary: formData.summary,
    mes_example: formData.mes_example,
    description: formData.description,
    personality: formData.personality,
    scenario: formData.scenario,
    backstory: formData.backstory,
    appearance: formData.appearance,
    publicFace: formData.publicFace,
    imageAppearanceEnabled: String(formData.imageAppearanceEnabled),
    imageAppearance: formData.imageAppearance,
    imageNegativeTags: formData.imageNegativeTags,
    characterSheetImageId: formData.characterSheetImageId ?? "",
    useCharacterSheetAsReference: String(formData.useCharacterSheetAsReference),
    avatarCrop: formData.avatarCrop ? JSON.stringify(formData.avatarCrop) : "",
    nameColor: formData.nameColor,
    dialogueColor: formData.dialogueColor,
    boxColor: formData.boxColor,
    trackerCardColors: serializeTrackerCardColorConfig(formData.trackerCardColors),
    personaStats: formData.personaStats ? JSON.stringify(formData.personaStats) : "",
    ...(formData.trackerCustomFieldDefaults && {
      trackerCustomFieldDefaults: JSON.stringify(formData.trackerCustomFieldDefaults),
    }),
    tags: JSON.stringify(formData.tags),
    savedStatusOptions: JSON.stringify(formData.savedStatusOptions),
    nameAliases: JSON.stringify(formData.nameAliases),
    convoDisplayName: formData.convoDisplayName,
    aboutMe: formData.aboutMe,
    convoBehavior:
      formData.convoBehavior && formData.convoBehavior.instruction?.trim()
        ? JSON.stringify(formData.convoBehavior)
        : "",
  };
}

/**
 * #7053: the avatar / character-sheet generator seeds its editable prompt with
 * the persona appearance. Seed the image override instead when it is on and
 * filled, or the generated portrait ignores the tags the user wrote for image
 * models. Personas store the flag as a real boolean in the editor draft.
 */
export function personaImageAppearanceGeneratorSeed(
  persona: { imageAppearanceEnabled?: boolean; imageAppearance?: string },
  fallback: string | undefined,
): string {
  const override = typeof persona.imageAppearance === "string" ? persona.imageAppearance.trim() : "";
  if (persona.imageAppearanceEnabled === true && override) return override;
  return fallback ?? "";
}

export function formatPersonaVersionValue(data: PersonaCardSnapshot, key: keyof PersonaCardSnapshot): string {
  const value = data[key];
  if (typeof value !== "string") return "";
  // #7053: the image-appearance switch is snapshotted as the string "true"/"false".
  // Render it as On/Off so a comparison shows the toggle change that decides which
  // text image prompts use, instead of the raw storage string. Resolve this BEFORE
  // the generic empty-value bail-out: a snapshot written before this field existed
  // has "" here, and that means Off — rendering it blank would make an old version
  // look unchanged against a new one that explicitly stores "false".
  if (key === "imageAppearanceEnabled")
    return translate(value === "true" ? "editor.status.on" : "connections.defaults.off");
  if (!value.trim()) return "";
  if (
    key === "avatarCrop" ||
    key === "trackerCardColors" ||
    key === "personaStats" ||
    key === "trackerCustomFieldDefaults" ||
    key === "tags" ||
    key === "nameAliases"
  ) {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  return value;
}
