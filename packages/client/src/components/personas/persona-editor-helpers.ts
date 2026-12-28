import type { TFunction } from "i18next";
import {
  cardFromPersona,
  independentCardFields,
  type CharacterData,
  type PersonaCardSnapshot,
} from "@marinara-engine/shared";
import { serializeTrackerCardColorConfig } from "../../lib/tracker-card-colors";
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
  label: string;
  labelKey?: string;
}> = [
  { key: "name", label: "Name" },
  { key: "creator", label: "Creator" },
  { key: "creatorNotes", label: "Creator Notes" },
  { key: "summary", label: "Summary", labelKey: "ui.characters.summary.label" },
  { key: "mes_example", label: "Example Dialogue", labelKey: "chat.settings.inlineEditor.fields.exampleDialogue" },
  { key: "description", label: "Description" },
  { key: "personality", label: "Personality" },
  { key: "scenario", label: "Scenario" },
  { key: "backstory", label: "Backstory" },
  { key: "appearance", label: "Appearance" },
  { key: "publicFace", label: "Public Face", labelKey: "chat.settings.inlineEditor.fields.publicFace" },
  { key: "imageAppearance", label: "Image Appearance Override" },
  { key: "imageAppearanceEnabled", label: "Use Image Appearance Override" },
  { key: "imageNegativeTags", label: "Negative Image Tags", labelKey: "ui.cards.appearanceImageTags.negativeTags" },
  { key: "wardrobe", label: "Wardrobe", labelKey: "ui.cards.wardrobe.title" },
  { key: "characterSheetImageId", label: "Character Sheet" },
  { key: "useCharacterSheetAsReference", label: "Use Character Sheet as Reference" },
  { key: "avatarCrop", label: "Avatar Crop" },
  { key: "nameColor", label: "Name Color" },
  { key: "dialogueColor", label: "Dialogue Color" },
  { key: "boxColor", label: "Box Color" },
  { key: "personaStats", label: "Persona Stats" },
  {
    key: "trackerCustomFieldDefaults",
    label: "Tracker Custom Fields",
    labelKey: "ui.characters.statstab.trackerCustomFields",
  },
  { key: "tags", label: "Tags" },
  { key: "nameAliases", label: "Other names", labelKey: "ui.cards.otherNames.label" },
  { key: "savedStatusOptions", label: "Saved Status Options" },
  { key: "convoDisplayName", label: "Convo Display Name" },
  { key: "aboutMe", label: "About Me" },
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
    trackerCustomFieldDefaults: formData.trackerCustomFieldDefaults?.length
      ? JSON.stringify(formData.trackerCustomFieldDefaults)
      : "",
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
  if (key === "imageAppearanceEnabled") return value === "true" ? "On" : "Off";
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
