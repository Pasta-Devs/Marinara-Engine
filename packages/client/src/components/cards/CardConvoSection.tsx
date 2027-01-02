import { useMemo, useRef, useState } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  characterOnboardingSchema,
  getCardVariableChipNames,
  type CardLibrary,
  type CharacterData,
  type ConvoBehaviorConfig,
  type WeekSchedule,
  stringOrEmpty,
} from "@marinara-engine/shared";
import {
  useCharacter,
  useScheduleCards,
  useGenerateCharacterConvoProfile,
  useUpdateCharacter,
} from "../../hooks/use-characters";
import {
  getLinkedCharacterNames,
  getOutOfDateLinkPartners,
  readScheduleLinkRoster,
} from "../../lib/character-schedule-links";
import { CharacterScheduleEditorModal } from "../chat/CharacterScheduleEditorModal";
import { ConvoProfileFields, WeeklySchedulePanel } from "../characters/ConvoProfileFields";
import { extensionsOf } from "./card-editor-fields";
import { VariableChip } from "./VariableChip";

export type CardConvoField = "convoDisplayName" | "convoDisplayNameInCard" | "aboutMe" | "convoBehavior";

/** The saved card's data, or none when the row can't be read. */
function readSavedCardData(row: unknown): CharacterData | undefined {
  const raw = (row as { data?: unknown } | null)?.data;
  try {
    const data = typeof raw === "string" ? JSON.parse(raw) : raw;
    return data && typeof data === "object" && typeof data.name === "string" ? (data as CharacterData) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The Conversation-mode profile of a card, for either library. Characters add the "show in card" switch, the card's
 * variable chips, the profile generator and the weekly schedule.
 */
export function CardConvoSection({
  library,
  cardId,
  data,
  onFieldChange,
}: {
  library: CardLibrary;
  cardId: string | null;
  data: CharacterData;
  onFieldChange: (key: CardConvoField, value: unknown) => void;
}) {
  const ext = extensionsOf(data);
  const isCharacter = library === "character";
  const characterId = isCharacter ? cardId : null;
  const entityKey = cardId ?? (isCharacter ? "new-character" : "new-persona");
  const { t: localizeUi } = useUiTranslation();
  // The Conversation prompt resolves About me and Behavior like the Card tab's
  // fields, so the card's character questions are offered here too (#10001).
  const chipNames = useMemo(() => {
    if (!isCharacter) return [];
    const parsed = characterOnboardingSchema.safeParse(ext.onboarding ?? {});
    return getCardVariableChipNames(parsed.success ? parsed.data : null);
  }, [ext.onboarding, isCharacter]);
  const generateCharacterConvoProfile = useGenerateCharacterConvoProfile();
  const currentCharacterIdRef = useRef(characterId);
  currentCharacterIdRef.current = characterId;
  const currentConvoProfileDraft = {
    name: data.name,
    description: data.description,
    personality: data.personality,
    scenario: data.scenario,
    backstory: stringOrEmpty(ext.backstory),
    appearance: stringOrEmpty(ext.appearance),
  };
  const currentConvoProfileDraftRef = useRef(currentConvoProfileDraft);
  currentConvoProfileDraftRef.current = currentConvoProfileDraft;
  const [scheduleOpen, setScheduleOpen] = useState(false);
  // The schedule is runtime state, not card content, so it saves on its own
  // rather than through the editor form. Routing it through the draft
  // would mark the card dirty and raise a discard prompt for a routine that is
  // regenerated every week.
  const updateCharacter = useUpdateCharacter();
  const savedCharacter = useCharacter(characterId);
  const savedExtensions = readSavedCardData(savedCharacter.data)?.extensions;
  // Read the saved card, not the draft: the schedule saves on its own, so the
  // in-progress draft goes stale as soon as the editor writes one.
  const schedule =
    (savedExtensions?.conversationSchedule as WeekSchedule | undefined) ??
    (ext.conversationSchedule as WeekSchedule | undefined);
  const { data: characterRows } = useScheduleCards(!!characterId);
  const { data: personaCardRows } = useScheduleCards(!!characterId, "persona");
  const { sharedTimeNames, outOfDateNames } = useMemo(() => {
    if (!characterId) return { sharedTimeNames: [], outOfDateNames: [] };
    const roster = readScheduleLinkRoster(characterRows);
    for (const [id, entry] of readScheduleLinkRoster(personaCardRows)) if (!roster.has(id)) roster.set(id, entry);
    return {
      sharedTimeNames: getLinkedCharacterNames(roster, characterId),
      outOfDateNames: getOutOfDateLinkPartners(roster, characterId, schedule).map((partner) => partner.name),
    };
  }, [characterId, characterRows, personaCardRows, schedule]);
  const fields = (
    // Key by the edited card so transient edit state resets on switch.
    <ConvoProfileFields
      key={entityKey}
      kind={library}
      entityKey={entityKey}
      baseName={data.name}
      displayName={stringOrEmpty(ext.convoDisplayName)}
      onDisplayNameChange={(v) => onFieldChange("convoDisplayName", v)}
      displayNameInCard={ext.convoDisplayNameInCard === true}
      onDisplayNameInCardChange={(v) => onFieldChange("convoDisplayNameInCard", v)}
      aboutMe={stringOrEmpty(ext.aboutMe)}
      onAboutMeChange={(v) => onFieldChange("aboutMe", v)}
      behavior={ext.convoBehavior as ConvoBehaviorConfig | undefined}
      onBehaviorChange={(b) => onFieldChange("convoBehavior", b)}
      renderVariableChips={
        chipNames.length > 0
          ? (insert) => (
              <div className="flex flex-col gap-1">
                <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                  {localizeUi("ui.panels.promptoverrideseditorbody.availableVariables")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {chipNames.map((name) => (
                    <VariableChip key={name} name={name} onInsert={insert} />
                  ))}
                </div>
              </div>
            )
          : undefined
      }
      generateConvoProfile={
        characterId
          ? (target) =>
              (() => {
                const draft = currentConvoProfileDraftRef.current;
                return generateCharacterConvoProfile
                  .mutateAsync({
                    id: characterId,
                    target,
                    draft: {
                      ...draft,
                      // Left out of the check below: writing Behavior while About me is generated keeps both.
                      mes_example: stringOrEmpty(data.mes_example),
                      convoDisplayName: stringOrEmpty(ext.convoDisplayName),
                      aboutMe: stringOrEmpty(ext.aboutMe),
                      behavior: stringOrEmpty((ext.convoBehavior as ConvoBehaviorConfig | undefined)?.instruction),
                    },
                  })
                  .then((result) => {
                    const currentDraft = currentConvoProfileDraftRef.current;
                    const draftUnchanged = Object.keys(draft).every(
                      (key) => draft[key as keyof typeof draft] === currentDraft[key as keyof typeof currentDraft],
                    );
                    return currentCharacterIdRef.current === characterId && draftUnchanged ? result : null;
                  });
              })()
          : undefined
      }
    />
  );
  // Personas have only the profile fields.
  if (!isCharacter) return fields;
  return (
    <div className="mari-editor-grid">
      {fields}
      <div className="mari-editor-stack">
        {characterId && (
          <WeeklySchedulePanel
            schedule={schedule}
            onEdit={() => setScheduleOpen(true)}
            sharedWith={sharedTimeNames}
            outOfDateWith={outOfDateNames}
          />
        )}
      </div>
      {/* No chatId: the schedule belongs to the character, so the editor works
        without a chat open. The draft routes fall back to the default connection. */}
      <CharacterScheduleEditorModal
        open={scheduleOpen && !!characterId}
        characterId={characterId ?? ""}
        characterName={data.name}
        schedule={schedule}
        onClose={() => setScheduleOpen(false)}
        onSave={(savedCharacterId, updated, links) =>
          // The editor waits for this and shows a failure itself.
          updateCharacter.mutateAsync({
            id: savedCharacterId,
            data: {
              extensions: { conversationSchedule: updated, ...(links ? { conversationScheduleLinks: links } : {}) },
            },
            skipVersionSnapshot: true,
          })
        }
      />
    </div>
  );
}
