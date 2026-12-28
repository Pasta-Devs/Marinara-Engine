import { useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  characterOnboardingSchema,
  getCardVariableChipNames,
  normalizeCardFieldAlternatives,
  normalizeWardrobeItems,
  type CardFieldKey,
  type CardLibrary,
  type CharacterData,
  stringOrEmpty,
} from "@marinara-engine/shared";
import { MariFieldReview } from "../characters/MariFieldReview";
import { EditorSection } from "../ui/EditorShell";
import { MacroTextarea } from "../ui/MacroTextarea";
import { useCharacterSheetReference } from "../ui/character-sheet-reference";
import { CardColorsSection } from "./CardColorsSection";
import { CardFieldsTab, type CardFieldsTabField, type CardFieldsTabFieldContext } from "./CardFieldsTab";
import { CardProseSectionHeader } from "./CardProse";
import type { CardWardrobeJumps } from "./use-wardrobe-sprite-jumps";
import { VariableChip } from "./VariableChip";
import { extensionsOf } from "./card-editor-fields";

const HELP = {
  character: {
    description:
      "The character's general identity and role. This is sent in every prompt as part of who the character is.",
    personality: "A concise summary of temperament, behavior, speech habits, preferences, and emotional patterns.",
    backstory:
      "History, origin, important relationships, and formative events that explain how the character became who they are.",
    appearance:
      "Physical description, clothing, posture, distinguishing marks, and visual details the model should remember.",
    scenario:
      "The default setting or situation for new interactions. Use it to establish where the scene starts and what is already happening.",
  },
  persona: {
    description:
      "Your persona's general identity and role. This is sent in prompts so the AI knows who you are in the scene.",
    personality: "Your temperament, behavior, speech habits, preferences, and emotional patterns.",
    backstory: "History, origin, important relationships, and formative events that explain your persona.",
    appearance:
      "Physical description, clothing, posture, distinguishing marks, and visual details the model should remember.",
    scenario:
      "Your default situation or context for roleplays. Use it to establish where your persona starts and what is already true.",
  },
};

/** The fields stored under `extensions`; the others are top-level card fields. */
const EXTENSION_FIELDS = new Set<CardFieldKey>(["backstory", "appearance", "publicFace"]);

/**
 * The Card-tab fields that offer card-variable chips (characters only: the chips name the card's onboarding
 * questions).
 */
type CardVariableField = "description" | "personality" | "backstory" | "appearance" | "scenario";

function isCardVariableField(field: CardFieldKey): field is CardVariableField {
  return field !== "summary" && field !== "mes_example" && field !== "publicFace";
}

type Translate = (key: string) => string;

function characterFields(
  localizeUi: Translate,
  renderSummary: (context: CardFieldsTabFieldContext) => ReactNode,
  renderDialogue: (context: CardFieldsTabFieldContext) => ReactNode,
): CardFieldsTabField[] {
  const seedHint = localizeUi("ui.cardFields.seedPlaceholder");
  const help = HELP.character;
  return [
    { key: "summary", sectionId: "character-card-summary", render: renderSummary },
    {
      key: "description",
      sectionId: "character-card-description",
      title: localizeUi("chat.settings.inlineEditor.fields.description"),
      subtitle: localizeUi("ui.characters.characterdescriptiontab.theCharacterSGeneralDescriptionThisIsSentIn"),
      helpText: help.description,
      placeholder:
        localizeUi("ui.characters.characterdescriptiontab.describeWhoThisCharacterIsTheirRoleAndTheir") +
        " " +
        seedHint,
    },
    {
      key: "personality",
      sectionId: "character-card-personality",
      mariField: "personality",
      title: localizeUi("chat.settings.inlineEditor.fields.personality"),
      subtitle: localizeUi("ui.characters.charactercardtab.aConciseSummaryOfTheCharacterSPersonalityTraits"),
      helpText: help.personality,
      placeholder:
        localizeUi("ui.characters.charactercardtab.energeticCuriousAndFiercelyLoyalSpeaksInShortBursts") +
        " " +
        seedHint,
      rows: 8,
    },
    {
      key: "backstory",
      sectionId: "character-card-backstory",
      mariField: "extensions.backstory",
      title: localizeUi("chat.settings.inlineEditor.fields.backstory"),
      subtitle: localizeUi("ui.characters.charactercardtab.theCharacterSHistoryOriginStoryAndFormativeLife"),
      helpText: help.backstory,
      placeholder: localizeUi("ui.characters.charactercardtab.bornInASmallVillageOnTheOutskirtsOf") + " " + seedHint,
      rows: 12,
    },
    {
      key: "appearance",
      sectionId: "character-card-appearance",
      mariField: "extensions.appearance",
      title: localizeUi("chat.settings.inlineEditor.fields.appearance"),
      subtitle: localizeUi(
        "ui.characters.charactercardtab.detailedPhysicalDescriptionHeightBuildHairEyesClothingDistinguishing",
      ),
      helpText: help.appearance,
      placeholder:
        localizeUi("ui.characters.charactercardtab.tallAndWillowyWithSilverStreakedDarkHairWears") + " " + seedHint,
      rows: 8,
    },
    {
      key: "scenario",
      sectionId: "character-card-scenario",
      mariField: "scenario",
      title: localizeUi("chat.settings.inlineEditor.fields.scenario"),
      subtitle: localizeUi("ui.characters.charactercardtab.theDefaultSettingOrSituationWhereInteractionsTakePlace"),
      helpText: help.scenario,
      placeholder:
        localizeUi("ui.characters.charactercardtab.aBustlingPortCityDuringATradeFestivalThe") + " " + seedHint,
      rows: 8,
    },
    {
      key: "publicFace",
      sectionId: "character-card-public-face",
      mariField: "extensions.publicFace",
      title: localizeUi("chat.settings.inlineEditor.fields.publicFace"),
      subtitle: localizeUi("ui.cardFields.publicFace.subtitle"),
      helpText: localizeUi("ui.cardFields.publicFace.help"),
      placeholder: localizeUi("ui.cardFields.publicFace.placeholder"),
      rows: 8,
    },
    // The dialogue section also owns the greetings and onboarding.
    { key: "mes_example", sectionId: "character-card-dialogue", render: renderDialogue },
  ];
}

function personaFields(localizeUi: Translate): CardFieldsTabField[] {
  const seedHint = localizeUi("ui.cardFields.seedPlaceholder");
  const help = HELP.persona;
  return [
    {
      key: "summary",
      sectionId: "persona-card-summary",
      mariField: "summary",
      title: localizeUi("ui.characters.summary.label"),
      subtitle: localizeUi("ui.cardFields.personaSummaryHelp"),
      placeholder: localizeUi("ui.characters.summary.placeholder") + " " + seedHint,
      rows: 4,
    },
    {
      key: "description",
      sectionId: "persona-card-description",
      title: localizeUi("chat.settings.inlineEditor.fields.description"),
      subtitle: localizeUi("ui.personas.descriptiontab.yourGeneralDescriptionThisIsSentInEveryPrompt"),
      helpText: help.description,
      placeholder: localizeUi("ui.personas.descriptiontab.describeWhoYouAreYourRoleInTheStory") + " " + seedHint,
    },
    {
      key: "personality",
      sectionId: "persona-card-personality",
      mariField: "personality",
      title: localizeUi("chat.settings.inlineEditor.fields.personality"),
      subtitle: localizeUi("ui.personas.personacardtab.yourPersonalityTraitsTemperamentAndBehavioralPatterns"),
      helpText: help.personality,
      placeholder: localizeUi("ui.personas.personacardtab.calmAndAnalyticalButQuickToActWhenSomeone") + " " + seedHint,
      rows: 8,
    },
    {
      key: "backstory",
      sectionId: "persona-card-backstory",
      mariField: "backstory",
      title: localizeUi("chat.settings.inlineEditor.fields.backstory"),
      subtitle: localizeUi("ui.personas.personacardtab.yourCharacterSHistoryOriginStoryAndFormativeLife"),
      helpText: help.backstory,
      placeholder: localizeUi("ui.personas.personacardtab.grewUpInAFrontierTownApprenticedUnderA") + " " + seedHint,
      rows: 12,
    },
    {
      key: "appearance",
      sectionId: "persona-card-appearance",
      mariField: "appearance",
      title: localizeUi("chat.settings.inlineEditor.fields.appearance"),
      subtitle: localizeUi(
        "ui.personas.personacardtab.physicalDescriptionHeightBuildHairEyesClothingDistinguishingFeatures",
      ),
      helpText: help.appearance,
      placeholder:
        localizeUi("ui.personas.personacardtab.averageHeightDarkHairWornLoosePrefersPracticalClothing") +
        " " +
        seedHint,
      rows: 8,
    },
    {
      key: "scenario",
      sectionId: "persona-card-scenario",
      mariField: "scenario",
      title: localizeUi("chat.settings.inlineEditor.fields.scenario"),
      subtitle: localizeUi("ui.personas.personacardtab.yourDefaultSituationOrContextWithinRoleplays"),
      helpText: help.scenario,
      placeholder:
        localizeUi("ui.personas.personacardtab.aWanderingAdventurerSeekingAnswersAboutAMysteriousArtifact") +
        " " +
        seedHint,
      rows: 8,
    },
    {
      key: "publicFace",
      sectionId: "persona-card-public-face",
      mariField: "publicFace",
      title: localizeUi("chat.settings.inlineEditor.fields.publicFace"),
      subtitle: localizeUi("ui.cardFields.publicFace.subtitle"),
      helpText: localizeUi("ui.cardFields.publicFace.personaHelp"),
      placeholder: localizeUi("ui.cardFields.publicFace.placeholder"),
      rows: 8,
    },
    {
      key: "mes_example",
      sectionId: "persona-card-dialogue",
      mariField: "mes_example",
      title: localizeUi("chat.settings.inlineEditor.fields.exampleDialogue"),
      subtitle: localizeUi("ui.cardFields.personaDialogueHelp"),
      placeholder: localizeUi("ui.cardFields.personaDialoguePlaceholder") + " " + seedHint,
      rows: 10,
    },
  ];
}

/** The character summary: a token count and the card's own macros, which the generic field lacks. */
function CharacterSummary({
  cardId,
  value,
  onChange,
  actions,
  footer,
}: {
  cardId: string | null;
  value: string;
  onChange: (value: string) => void;
  actions: ReactNode;
  footer?: ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="mari-editor-panel space-y-3 p-3" data-mari-field="summary">
      <div className="flex items-start justify-between gap-3">
        <CardProseSectionHeader
          title={localizeUi("ui.characters.summary.label")}
          subtitle={localizeUi("ui.characters.summary.help")}
        />
        {actions}
      </div>
      <MariFieldReview field="summary">
        <MacroTextarea
          value={value}
          onChange={onChange}
          rows={4}
          title={localizeUi("ui.characters.summary.label")}
          ariaLabel={localizeUi("ui.characters.summary.label")}
          placeholder={
            localizeUi("ui.characters.summary.placeholder") + " " + localizeUi("ui.cardFields.seedPlaceholder")
          }
          showMarkdownPreview
          showTokenCount
          selfCharacterId={cardId}
          className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm leading-relaxed outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
        />
      </MariFieldReview>
      {footer}
    </div>
  );
}

/**
 * The card's prose (the "card", "appearance", "colors" and "greetings" sections: one Prof. Mari draft covers them all),
 * for either library. Characters add the summary's token count, variable chips from the card's onboarding questions,
 * and their greetings and onboarding as the dialogue body (`renderDialogue`).
 */
export function CardStorySection({
  library,
  cardId,
  data,
  updateField,
  updateExtension,
  editData,
  avatarUrl,
  wardrobeJumps,
  images,
  renderDialogue,
}: {
  library: CardLibrary;
  cardId: string | null;
  data: CharacterData;
  updateField: <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => void;
  updateExtension: (key: string, value: unknown) => void;
  /** A write without quote formatting, for chip inserts. */
  editData: (update: (data: CharacterData) => CharacterData) => void;
  avatarUrl: string | null;
  wardrobeJumps: CardWardrobeJumps;
  /** Rendered between `colors` and `greetings` so DOM order matches the sidebar section order. */
  images?: ReactNode;
  renderDialogue?: (context: CardFieldsTabFieldContext) => ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  const isCharacter = library === "character";
  const ext = extensionsOf(data);
  const characterSheet = useCharacterSheetReference(library, cardId, ext);
  const values: Record<CardFieldKey, string> = {
    summary: stringOrEmpty(data.summary),
    description: stringOrEmpty(data.description),
    personality: stringOrEmpty(data.personality),
    backstory: stringOrEmpty(ext.backstory),
    appearance: stringOrEmpty(ext.appearance),
    scenario: stringOrEmpty(data.scenario),
    publicFace: stringOrEmpty(ext.publicFace),
    mes_example: stringOrEmpty(data.mes_example),
  };
  const updateCardField = (key: CardFieldKey, value: string) => {
    if (EXTENSION_FIELDS.has(key)) updateExtension(key, value);
    else updateField(key, value);
  };
  const alternatives = useMemo(
    () => normalizeCardFieldAlternatives(ext.cardFieldAlternatives),
    [ext.cardFieldAlternatives],
  );
  const wardrobe = useMemo(() => normalizeWardrobeItems(ext.wardrobe), [ext.wardrobe]);
  // Read from this tab's own draft: the onboarding block is edited on a sibling
  // tab, and `safeParse` (not `parse`) is what keeps a malformed or null block
  // from throwing during render — the Onboarding tab reads it the same way, so
  // the two cannot disagree about what is readable.
  const chipNames = useMemo(() => {
    if (!isCharacter) return [];
    const parsed = characterOnboardingSchema.safeParse(ext.onboarding ?? {});
    // Shared with the regression, so the "which names are offered" rule has one home.
    return getCardVariableChipNames(parsed.success ? parsed.data : null);
  }, [ext.onboarding, isCharacter]);
  // Which field last had the caret, so its chips are the ones on screen — the
  // Onboarding tab's fields behave this way, and the Card tab should not differ.
  const [activeField, setActiveField] = useState<CardFieldKey | null>(null);
  const fieldRefs = useRef<Partial<Record<CardFieldKey, HTMLTextAreaElement | null>>>({});

  const insertVariable = (field: CardVariableField, name: string) => {
    const token = "{{" + name + "}}";
    const textarea = fieldRefs.current[field];
    const current = values[field];
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? current.length;
    const next = current.slice(0, start) + token + current.slice(end);
    // Written WITHOUT quote normalisation: the setters would otherwise rewrite every
    // quote already in the author's text as a side effect of inserting one tag.
    if (EXTENSION_FIELDS.has(field))
      editData((prev) => ({
        ...prev,
        extensions: { ...extensionsOf(prev), [field]: next } as CharacterData["extensions"],
      }));
    else editData((prev) => ({ ...prev, [field]: next }));
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const chipsFor = (field: CardFieldKey) => {
    if (!isCardVariableField(field) || activeField !== field || chipNames.length === 0) return undefined;
    return (
      <div className="flex flex-col gap-1">
        <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.promptoverrideseditorbody.availableVariables")}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {chipNames.map((name) => (
            <VariableChip key={name} name={name} onInsert={(chip) => insertVariable(field, chip)} />
          ))}
        </div>
      </div>
    );
  };

  const fields = isCharacter
    ? characterFields(
        localizeUi,
        ({ actions, footer }) => (
          <CharacterSummary
            cardId={cardId}
            value={values.summary}
            onChange={(value) => updateField("summary", value)}
            actions={actions}
            footer={footer}
          />
        ),
        renderDialogue ?? (() => null),
      )
    : personaFields(localizeUi);

  return (
    <CardFieldsTab
      variant={library}
      entityId={cardId}
      name={data.name}
      values={values}
      onFieldChange={updateCardField}
      fields={fields}
      imageAppearance={{
        enabled: ext.imageAppearanceEnabled === true,
        onToggle: (enabled) => updateExtension("imageAppearanceEnabled", enabled),
        value: stringOrEmpty(ext.imageAppearance),
        onChange: (value) => updateExtension("imageAppearance", value),
        negative: stringOrEmpty(ext.imageNegativeTags),
        onNegativeChange: (value) => updateExtension("imageNegativeTags", value),
        // Persona review ids are the flat names; characters have no in-field review here.
        mariField: isCharacter ? undefined : "imageAppearance",
      }}
      alternatives={alternatives}
      onAlternativesChange={(next) => updateExtension("cardFieldAlternatives", next)}
      wardrobe={wardrobe}
      onWardrobeChange={(items) => updateExtension("wardrobe", { items })}
      wardrobeJumps={wardrobeJumps}
      avatarUrl={avatarUrl}
      characterSheet={characterSheet}
      renderFooter={chipsFor}
      onTextareaRef={(key, element) => {
        fieldRefs.current[key] = element;
      }}
      onFieldFocus={setActiveField}
    >
      {(renderFields) => (
        <>
          <EditorSection id="card">
            <div className="mari-editor-stack">
              {renderFields("summary", "description", "personality", "backstory", "scenario", "publicFace")}
            </div>
          </EditorSection>
          <EditorSection id="appearance">
            <div className="mari-editor-stack">{renderFields("appearance")}</div>
          </EditorSection>
          <EditorSection id="colors">
            <CardColorsSection library={library} data={data} avatarUrl={avatarUrl} onColorChange={updateExtension} />
          </EditorSection>
          {images}
          <EditorSection id="greetings">{renderFields("mes_example")}</EditorSection>
        </>
      )}
    </CardFieldsTab>
  );
}
