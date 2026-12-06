// A character's Dialogue section inside Personality & story: greetings, alternates and example dialogue.
import { CardProseTextarea as TextareaTab } from "../cards/CardProse";
import { VariableChip } from "../cards/VariableChip";
// ──────────────────────────────────────────────
// Character Editor — Full-page detail view
// Replaces the chat area when editing a character.
// Sections: Metadata, Card, Convo, Lorebook, Sprites, Gallery, Colors, Voice, Stats, Advanced
// ──────────────────────────────────────────────
import { useState, useRef, useMemo, type ReactNode } from "react";
import { toast } from "sonner";
import { useBakeCharacterGalleryImages } from "../../hooks/use-characters";
import { CharacterGreetingWand } from "./CharacterGreetingWand";
import { useUIStore } from "../../stores/ui.store";
import { ArrowDown, ArrowUp, Trash2, Plus, ImageDown, Code2, RotateCcw, ChevronUp } from "lucide-react";
import {
  GREETING_LIST_MIN,
  parseGreeting,
  parseGreetings,
  setGreetingHeader,
  splitGreetingHeader,
} from "../../lib/character-greetings";
import { GreetingHeaderFields, GreetingListFilter, GreetingRow } from "./CharacterGreetingList";
import { generateClientId } from "../../lib/utils";
import {
  applyBakedGreetingImages,
  findGreetingImageUrls,
  getGreetingVariableChipNames,
  readBakedGreetingImages,
  hasBakedGreetingImages,
  restoreBakedGreetingImages,
} from "@marinara-engine/shared";
import { HelpTooltip } from "../ui/HelpTooltip";
import { MacroTextarea } from "../ui/MacroTextarea";
import { characterOnboardingSchema, type CardFieldDraft, type CharacterData } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";

/** A greeting resolves both kinds of answer, so its chips list both, split by who answers them. */
function GreetingVariableChips({
  names,
  onInsert,
}: {
  names: { character: string[]; persona: string[] };
  onInsert: (name: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const groups = [
    { label: localizeUi("ui.characters.onboarding.cardQuestions"), names: names.character },
    { label: localizeUi("ui.characters.onboarding.questions"), names: names.persona },
  ].filter((group) => group.names.length > 0);
  if (groups.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
        {localizeUi("ui.panels.promptoverrideseditorbody.availableVariables")}
      </span>
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-1">
          <span className="text-[0.625rem] text-[var(--muted-foreground)]/70">{group.label}</span>
          <div className="flex flex-wrap gap-1.5">
            {group.names.map((name) => (
              <VariableChip key={name} name={name} onInsert={onInsert} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function DialogueTab({
  formData,
  updateField,
  updateFormData,
  card,
  exampleActions,
  exampleFooter,
}: {
  formData: CharacterData;
  card: CardFieldDraft;
  exampleActions?: ReactNode;
  exampleFooter?: ReactNode;
  updateField: <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => void;
  updateFormData: (update: (data: CharacterData) => CharacterData) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const selfCharacterId = useUIStore((s) => s.characterDetailId);
  const greetingKeysRef = useRef<string[]>([]);
  const bakeImages = useBakeCharacterGalleryImages(selfCharacterId ?? "");
  const greetingImageUrls = findGreetingImageUrls(formData);
  const hasBakedImages = hasBakedGreetingImages(formData);

  // Only on this explicit click: download the greetings' web images into the
  // gallery, then point the greetings at the saved copies (#7221).
  const saveGreetingImages = async () => {
    const characterId = selfCharacterId;
    if (!characterId || greetingImageUrls.length === 0 || bakeImages.isPending) return;
    const results = await bakeImages.mutateAsync({
      urls: greetingImageUrls,
      bakedImages: readBakedGreetingImages(formData.extensions),
    });
    if (useUIStore.getState().characterDetailId !== characterId) return;
    const saved = results.flatMap((result) => (result.file ? [{ file: result.file, url: result.url }] : []));
    const failed = results.filter((result) => !result.file);
    if (saved.length > 0) {
      updateFormData((data) => applyBakedGreetingImages(data, saved));
      toast.success(localizeUi("ui.characters.dialoguetab.greetingImagesSaved", { count: saved.length }));
    }
    if (failed.length > 0) {
      console.warn("[CharacterEditor] Some greeting images could not be saved:", failed);
      toast.error(
        localizeUi("ui.characters.dialoguetab.greetingImagesFailed", {
          count: failed.length,
          reason: failed[0]?.error ?? "",
        }),
      );
    }
  };

  const restoreGreetingImages = () => {
    updateFormData(restoreBakedGreetingImages);
    toast.success(localizeUi("ui.characters.dialoguetab.greetingImagesRestored"));
  };

  while (greetingKeysRef.current.length < formData.alternate_greetings.length) {
    greetingKeysRef.current.push(generateClientId());
  }
  if (greetingKeysRef.current.length > formData.alternate_greetings.length) {
    greetingKeysRef.current.length = formData.alternate_greetings.length;
  }

  const addGreeting = () => {
    const key = generateClientId();
    greetingKeysRef.current.push(key);
    updateField("alternate_greetings", [...formData.alternate_greetings, ""]);
    setOpenGreeting(key);
    // Lists open a new greeting with its Title field ready; the short layout has no such field.
    requestAnimationFrame(() => document.getElementById(`greeting-title-${key}`)?.focus());
  };

  const updateGreeting = (i: number, value: string) => {
    const copy = [...formData.alternate_greetings];
    copy[i] = value;
    updateField("alternate_greetings", copy);
  };

  const removeGreeting = (i: number) => {
    greetingKeysRef.current.splice(i, 1);
    updateField(
      "alternate_greetings",
      formData.alternate_greetings.filter((_, idx) => idx !== i),
    );
  };

  const moveGreeting = (i: number, offset: -1 | 1) => {
    const nextIndex = i + offset;
    if (nextIndex < 0 || nextIndex >= formData.alternate_greetings.length) return;

    const nextGreetings = [...formData.alternate_greetings];
    const [movedGreeting] = nextGreetings.splice(i, 1);
    nextGreetings.splice(nextIndex, 0, movedGreeting ?? "");

    const nextKeys = [...greetingKeysRef.current];
    const [movedKey] = nextKeys.splice(i, 1);
    nextKeys.splice(nextIndex, 0, movedKey ?? generateClientId());
    greetingKeysRef.current = nextKeys;

    updateField("alternate_greetings", nextGreetings);
  };

  const greetingActionButtonClassName =
    "mari-editor-action inline-flex h-10 w-10 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40";

  // Same read as the Card tab: `safeParse` keeps a malformed block from throwing in render.
  const greetingChipNames = useMemo(() => {
    const parsed = characterOnboardingSchema.safeParse(formData.extensions.onboarding ?? {});
    return getGreetingVariableChipNames(parsed.success ? parsed.data : null);
  }, [formData.extensions.onboarding]);
  // The greeting that last had the caret, so its chips are the ones on screen:
  // `first`, or an alternate's stable key (moving a greeting keeps its key).
  const [activeGreeting, setActiveGreeting] = useState<string | null>(null);
  const greetingList = formData.alternate_greetings.length + 1 >= GREETING_LIST_MIN;
  const [openGreeting, setOpenGreeting] = useState<string | null>(null);
  const [rawGreeting, setRawGreeting] = useState(false);
  const [greetingQuery, setGreetingQuery] = useState("");
  const [greetingFilter, setGreetingFilter] = useState<string[]>([]);
  // Brackets are tags once two greetings open with them, as in the picker. A greeting the user tags here also
  // reads its own brackets as tags; every other lone `[OOC]` opener stays text.
  const [taggedGreetingKeys, setTaggedGreetingKeys] = useState<ReadonlySet<string>>(() => new Set());
  const cardTagged = parseGreetings([formData.first_mes, ...formData.alternate_greetings]).some(
    (entry) => entry.tags.length > 0,
  );
  const greetingHeaders = useMemo(
    () =>
      formData.alternate_greetings.map((greeting, index) =>
        splitGreetingHeader(greeting, cardTagged || taggedGreetingKeys.has(greetingKeysRef.current[index] ?? "")),
      ),
    [formData.alternate_greetings, cardTagged, taggedGreetingKeys],
  );
  const greetingTagOptions = useMemo(
    () =>
      [...new Set(greetingHeaders.flatMap((header) => header.tags))].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      ),
    [greetingHeaders],
  );
  const greetingNeedle = greetingQuery.trim().toLowerCase();
  const greetingShown = (i: number) =>
    (!greetingNeedle || formData.alternate_greetings[i]!.toLowerCase().includes(greetingNeedle)) &&
    greetingFilter.every((tag) => greetingHeaders[i]!.tags.includes(tag));
  const greetingFieldRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const insertGreetingVariable = (target: string, name: string) => {
    const token = "{{" + name + "}}";
    const textarea = greetingFieldRefs.current[target];
    const alternateIndex = greetingKeysRef.current.indexOf(target);
    const raw = target === "first" ? formData.first_mes : (formData.alternate_greetings[alternateIndex] ?? "");
    // Text boxes report positions with plain line breaks: count in that form, then map back so CRLF stays.
    const current = raw.replace(/\r\n/g, "\n");
    const toRaw = (position: number) => {
      let index = 0;
      for (let seen = 0; seen < position && index < raw.length; seen++) index += raw.startsWith("\r\n", index) ? 2 : 1;
      return index;
    };
    // The list's text box can hold only the text under the title and tags, which is the end of the greeting.
    const offset = textarea ? current.length - textarea.value.length : 0;
    const start = offset + (textarea?.selectionStart ?? current.length);
    const end = offset + (textarea?.selectionEnd ?? current.length);
    const next = raw.slice(0, toRaw(start)) + token + raw.slice(toRaw(end));
    // Without quote normalisation, as on the Card tab: inserting one tag must not
    // rewrite every quote already in the author's text.
    updateFormData((data) =>
      target === "first"
        ? { ...data, first_mes: next }
        : {
            ...data,
            alternate_greetings: data.alternate_greetings.map((greeting, i) =>
              i === alternateIndex ? next : greeting,
            ),
          },
    );
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start - offset + token.length, start - offset + token.length);
    });
  };

  return (
    <div className="mari-editor-stack">
      {(greetingImageUrls.length > 0 || hasBakedImages) && (
        <div className="flex flex-wrap items-center gap-2">
          {greetingImageUrls.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => void saveGreetingImages()}
                disabled={bakeImages.isPending}
                className="mari-editor-action mari-editor-action--compact inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
              >
                {bakeImages.isPending ? <Spinner size="sm" /> : <ImageDown size="0.75rem" />}
                {bakeImages.isPending
                  ? localizeUi("ui.characters.dialoguetab.savingGreetingImages")
                  : localizeUi("ui.characters.dialoguetab.saveGreetingImages")}
              </button>
              <HelpTooltip text={localizeUi("ui.characters.dialoguetab.saveGreetingImagesHelp")} />
            </span>
          )}
          {hasBakedImages && (
            <span className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={restoreGreetingImages}
                disabled={bakeImages.isPending}
                className="mari-editor-action mari-editor-action--compact inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RotateCcw size="0.75rem" />
                {localizeUi("ui.characters.dialoguetab.restoreGreetingImages")}
              </button>
              <HelpTooltip text={localizeUi("ui.characters.dialoguetab.restoreGreetingImagesHelp")} />
            </span>
          )}
        </div>
      )}

      <div className="mari-editor-grid">
        <div className="mari-editor-stack">
          <TextareaTab
            cardId={selfCharacterId}
            title={localizeUi("ui.characters.dialoguetab.firstMessage")}
            subtitle={localizeUi("ui.characters.dialoguetab.greetingsRoleplayOnly")}
            helpText={localizeUi("ui.characters.dialoguetab.theCharacterSOpeningMessageWhenANewChat")}
            mariField="first_mes"
            value={formData.first_mes}
            onChange={(value) => updateField("first_mes", value)}
            textareaRef={(element) => {
              greetingFieldRefs.current.first = element;
            }}
            onFocus={() => setActiveGreeting("first")}
            rows={6}
            placeholder={
              localizeUi("ui.characters.dialoguetab.whatIsTheCharacterSFirstMessageWhenA") +
              " " +
              localizeUi("ui.cardFields.seedPlaceholder")
            }
            actions={
              <CharacterGreetingWand
                entityId={selfCharacterId}
                card={card}
                value={formData.first_mes}
                onApply={(text) => updateField("first_mes", text)}
                label={localizeUi("ui.characters.dialoguetab.firstMessage")}
              />
            }
            footer={
              activeGreeting === "first" && (
                <GreetingVariableChips
                  names={greetingChipNames}
                  onInsert={(name) => insertGreetingVariable("first", name)}
                />
              )
            }
          />

          {/* Example Messages */}
          <TextareaTab
            cardId={selfCharacterId}
            title={localizeUi("chat.settings.inlineEditor.fields.exampleDialogue")}
            subtitle={localizeUi("ui.characters.dialoguetab.useStartToSeparateExchangesUseUserAndChar")}
            helpText={localizeUi("ui.characters.dialoguetab.sampleConversationsShowingHowTheCharacterTalksHelpsThe")}
            mariField="mes_example"
            value={formData.mes_example}
            onChange={(value) => updateField("mes_example", value)}
            rows={10}
            textareaClassName="mari-prompt-font text-xs"
            placeholder={
              localizeUi("ui.characters.dialoguetab.startUserHelloCharWavesExcitedlyHeyThere") +
              " " +
              localizeUi("ui.cardFields.seedPlaceholder")
            }
            actions={exampleActions}
            footer={exampleFooter}
          />
        </div>
        {/* Every new chat offers these as swipes of the first message. */}
        <div className="mari-editor-card" data-mari-field="alternate_greetings">
          <h3 className="mari-editor-card-title flex items-center gap-1">
            {localizeUi("ui.characters.dialoguetab.alternateGreetings")}
            {formData.alternate_greetings.length})
            <HelpTooltip
              text={localizeUi("ui.characters.dialoguetab.alternativeFirstMessagesForVarietyWhenStartingANew")}
            />
          </h3>
          {greetingList && (
            <GreetingListFilter
              query={greetingQuery}
              onQuery={setGreetingQuery}
              tags={greetingTagOptions}
              picked={greetingFilter}
              onPicked={setGreetingFilter}
              shown={formData.alternate_greetings.filter((_, index) => greetingShown(index)).length}
              total={formData.alternate_greetings.length}
            />
          )}
          {formData.alternate_greetings.map((g, i) => {
            const greetingKey = greetingKeysRef.current[i] ?? String(i);
            const tagsOn = cardTagged || taggedGreetingKeys.has(greetingKey);
            if (greetingList && greetingKey !== openGreeting) {
              return greetingShown(i) ? (
                <GreetingRow
                  key={greetingKey}
                  number={i + 2}
                  text={g}
                  allowTags={tagsOn}
                  onOpen={() => {
                    setOpenGreeting(greetingKey);
                    setRawGreeting(false);
                  }}
                />
              ) : null;
            }
            const header = greetingHeaders[i]!;
            const fields = greetingList && !rawGreeting;
            const greetingText = fields ? header.rest : g;
            return (
              <section
                key={greetingKeysRef.current[i] ?? i}
                aria-label={localizeUi("ui.characters.dialoguetab.alternateGreetingValue1", { value1: i + 1 })}
                className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold">
                    {localizeUi("ui.characters.dialoguetab.greeting")}
                    {/* First Message is greeting #1. */}
                    {i + 2}
                  </h4>
                  <div className="flex shrink-0 items-center gap-1">
                    {greetingList && (
                      <button
                        type="button"
                        onClick={() => setRawGreeting(!rawGreeting)}
                        aria-pressed={rawGreeting}
                        className={greetingActionButtonClassName}
                        aria-label={localizeUi("ui.characters.dialoguetab.greetingRawText")}
                        title={localizeUi("ui.characters.dialoguetab.greetingRawText")}
                      >
                        <Code2 size="0.875rem" aria-hidden />
                      </button>
                    )}
                    {greetingList && (
                      <button
                        type="button"
                        onClick={() => setOpenGreeting(null)}
                        className={greetingActionButtonClassName}
                        aria-label={localizeUi("ui.characters.dialoguetab.closeGreeting")}
                        title={localizeUi("ui.characters.dialoguetab.closeGreeting")}
                      >
                        <ChevronUp size="0.875rem" aria-hidden />
                      </button>
                    )}
                    <CharacterGreetingWand
                      entityId={selfCharacterId}
                      card={card}
                      value={g}
                      onApply={(text) => updateGreeting(i, text)}
                      label={localizeUi("ui.characters.dialoguetab.alternateGreetingValue1", { value1: i + 1 })}
                    />
                    <button
                      type="button"
                      onClick={() => moveGreeting(i, -1)}
                      disabled={i === 0}
                      className={greetingActionButtonClassName}
                      aria-label={localizeUi("ui.characters.dialoguetab.moveAlternateGreetingValue1Up", {
                        value1: i + 1,
                      })}
                      title={localizeUi("ui.characters.dialoguetab.moveUp")}
                    >
                      <ArrowUp size="0.875rem" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveGreeting(i, 1)}
                      disabled={i === formData.alternate_greetings.length - 1}
                      className={greetingActionButtonClassName}
                      aria-label={localizeUi("ui.characters.dialoguetab.moveAlternateGreetingValue1Down", {
                        value1: i + 1,
                      })}
                      title={localizeUi("ui.characters.dialoguetab.moveDown")}
                    >
                      <ArrowDown size="0.875rem" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeGreeting(i)}
                      className={greetingActionButtonClassName}
                      aria-label={localizeUi("ui.characters.dialoguetab.removeAlternateGreetingValue1", {
                        value1: i + 1,
                      })}
                      title={localizeUi("ui.characters.dialoguetab.removeGreeting")}
                    >
                      <Trash2 size="0.875rem" aria-hidden />
                    </button>
                  </div>
                </div>
                {fields && (
                  <GreetingHeaderFields
                    id={greetingKey}
                    title={header.title}
                    titlePlaceholder={parseGreeting(g).title}
                    tags={header.tags}
                    tagOptions={greetingTagOptions}
                    onChange={(tags, title) => {
                      if (tags.length) setTaggedGreetingKeys((keys) => new Set(keys).add(greetingKey));
                      updateGreeting(i, setGreetingHeader(g, tags, title, tagsOn));
                    }}
                  />
                )}
                <MacroTextarea
                  ariaLabel={localizeUi("ui.characters.dialoguetab.alternateGreetingValue1", { value1: i + 1 })}
                  showTokenCount
                  value={greetingText}
                  onChange={(value) =>
                    updateGreeting(
                      i,
                      fields
                        ? // A title line needs its line break before any text can follow it.
                          header.tagText +
                            header.titleText +
                            (value && header.titleText && !header.titleText.endsWith("\n") ? "\n" : "") +
                            value
                        : value,
                    )
                  }
                  textareaRef={(element) => {
                    const key = greetingKeysRef.current[i];
                    if (key) greetingFieldRefs.current[key] = element;
                  }}
                  onFocus={() => setActiveGreeting(greetingKeysRef.current[i] ?? null)}
                  rows={5}
                  title={localizeUi("ui.characters.dialoguetab.alternateGreetingValue1", { value1: i + 1 })}
                  showMarkdownPreview
                  selfCharacterId={selfCharacterId}
                  className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm leading-relaxed outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
                  placeholder={
                    localizeUi("ui.characters.dialoguetab.greetingValue1", { value1: i + 2 }) +
                    " " +
                    localizeUi("ui.cardFields.seedPlaceholder")
                  }
                />
                {activeGreeting === greetingKeysRef.current[i] && (
                  <GreetingVariableChips
                    names={greetingChipNames}
                    onInsert={(name) => insertGreetingVariable(greetingKeysRef.current[i] ?? "", name)}
                  />
                )}
              </section>
            );
          })}
          <button
            type="button"
            onClick={addGreeting}
            className="mari-editor-action inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs"
          >
            <Plus size="0.875rem" aria-hidden />
            {localizeUi("ui.characters.dialoguetab.addAlternateGreeting")}
          </button>
        </div>
      </div>
    </div>
  );
}
