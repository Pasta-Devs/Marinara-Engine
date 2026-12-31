/**
 * The Card tab body shared by the character and persona editors.
 *
 * Each prose field has one binding here, plus Prof. Mari generation and the
 * alternatives selector. Entry points supply copy, section order and
 * role-only bodies (greeting/onboarding dialogue) through a field's `render`;
 * variable chips stay at the callsite.
 */
import { Fragment, useState, type ReactNode } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { CARD_FIELD_KEYS } from "@marinara-engine/shared";
import type {
  CardFieldAlternative,
  CardFieldGenerationDraft,
  CardFieldKey,
  WardrobeItem,
} from "@marinara-engine/shared";

import { CardFieldAlternatives } from "../characters/CardFieldAlternatives";
import { CardFieldWand } from "../characters/CardFieldWand";
import { EditorSectionAnchor } from "../ui/EditorSectionJumps";
import type { CharacterSheetReference } from "../ui/character-sheet-reference";
import { useCardFieldGeneration } from "../../hooks/use-card-field-generation";
import {
  AppearanceTabHint,
  AppearanceTabs,
  changeImageTags,
  changeNegativeImageTags,
  NegativeImageTagsField,
  type AppearanceImageTagsState,
  type AppearanceTab,
} from "./AppearanceImageTags";
import { CardProseDescription, CardProseTextarea, type CardProseVariant } from "./CardProse";
import { CardWardrobe } from "./CardWardrobe";
import type { CardWardrobeJumps } from "./use-wardrobe-sprite-jumps";

export type CardFieldsTabLabels = ReturnType<typeof useCardFieldGeneration>["labels"];

export type CardFieldsTabFieldContext = {
  value: string;
  onChange: (value: string) => void;
  card: CardFieldGenerationDraft;
  /** This field's wand, wired to the shared generation hook. */
  actions: ReactNode;
  /** This field's alternatives selector, after any callsite footer. */
  footer: ReactNode;
};

type CardFieldsTabFieldBase = {
  key: CardFieldKey;
  /** Anchor id used by the entry point's EditorSectionJumps. */
  sectionId: string;
};

export type CardFieldsTabProseField = CardFieldsTabFieldBase & {
  title: string;
  subtitle: string;
  helpText?: ReactNode;
  placeholder: string;
  rows?: number;
  /** The field id Prof. Mari knows this field by (see lib/mari-editor-fields). */
  mariField?: string;
};

export type CardFieldsTabCustomField = CardFieldsTabFieldBase & {
  render: (context: CardFieldsTabFieldContext) => ReactNode;
};

export type CardFieldsTabField = CardFieldsTabProseField | CardFieldsTabCustomField;

/** The Appearance field's image tags (#7053), shown as its second tab (#9605). */
export type CardFieldsTabImageAppearance = AppearanceImageTagsState & {
  /** Persona stores this flat; character leaves it unset. */
  mariField?: string;
};

export type CardFieldsTabProps = {
  variant: CardProseVariant;
  entityId: string | null;
  name: string;
  values: Record<CardFieldKey, string>;
  /** The character's first message, which the other fields' wands read. */
  firstMessage?: string;
  onFieldChange: (key: CardFieldKey, value: string) => void;
  /** Array order is the rendered order. */
  fields: CardFieldsTabField[];
  /** The appearance field's Image tags tab. */
  imageAppearance: CardFieldsTabImageAppearance;
  alternatives: CardFieldAlternative[];
  onAlternativesChange: (alternatives: CardFieldAlternative[]) => void;
  /** The card's wardrobe (#10061), shown right after Appearance. */
  wardrobe: WardrobeItem[];
  onWardrobeChange: (items: WardrobeItem[]) => void;
  /** Jumps between a wardrobe item and its sprite folder (#10095), from `useWardrobeSpriteJumps`. */
  wardrobeJumps?: CardWardrobeJumps;
  /** UI overhaul: false hides the wardrobe until it has outfits or is added. Defaults to shown. */
  showWardrobe?: boolean;
  /** Persona derives jump labels from the generation labels; character's are static. */
  renderJumps: (labels: CardFieldsTabLabels) => ReactNode;
  /** The card's avatar: the likeness reference when a wardrobe item's picture is generated (#10462). */
  avatarUrl?: string | null;
  /** The card's character sheet, offered for the same picture (#11975). */
  characterSheet?: CharacterSheetReference | null;
  /** Content shown above the alternatives selector, e.g. variable chips. */
  renderFooter?: (key: CardFieldKey) => ReactNode;
  onTextareaRef?: (key: CardFieldKey, element: HTMLTextAreaElement | null) => void;
  onFieldFocus?: (key: CardFieldKey) => void;
};

/** Fields that come before Appearance, in card order. */
const WARDROBE_FALLBACK_HOSTS: readonly string[] = ["summary", "description", "personality", "backstory"];

export function CardFieldsTab({
  variant,
  entityId,
  name,
  values,
  firstMessage,
  onFieldChange,
  fields,
  imageAppearance,
  alternatives,
  onAlternativesChange,
  wardrobe,
  onWardrobeChange,
  wardrobeJumps,
  showWardrobe = true,
  renderJumps,
  avatarUrl,
  characterSheet,
  renderFooter,
  onTextareaRef,
  onFieldFocus,
}: CardFieldsTabProps) {
  // Only the card fields: persona passes its whole form as `values`, and this
  // draft is posted with every generation request. The image tags ride along for
  // the Image tags wand (#9640), which keeps the author's own tags.
  const card = { name } as CardFieldGenerationDraft;
  for (const key of CARD_FIELD_KEYS) card[key] = values[key];
  if (firstMessage?.trim()) card.first_mes = firstMessage;
  const generationDraft: CardFieldGenerationDraft = { ...card, imageAppearance: imageAppearance.value };
  const generation = useCardFieldGeneration<CardFieldKey | "imageAppearance">(
    variant,
    entityId,
    generationDraft,
    (key, text) => (key === "imageAppearance" ? changeImageTags(imageAppearance, text) : onFieldChange(key, text)),
  );
  const { t: localizeUi } = useUiTranslation();
  const [appearanceTab, setAppearanceTab] = useState<AppearanceTab>("prose");

  const renderField = (field: CardFieldsTabField) => {
    const value = values[field.key];
    const onChange = (next: string) => onFieldChange(field.key, next);
    const actions = (
      <CardFieldWand
        label={generation.labels[field.key]}
        onGenerate={() => void generation.generate(field.key)}
        disabled={!entityId || generation.isPending}
        loading={generation.pendingField === field.key}
        field={field.key}
      />
    );
    // Summary is library text for people, so it has no alternates.
    const alternativesFooter =
      field.key === "summary" ? null : (
        <CardFieldAlternatives
          kind={variant}
          entityId={entityId}
          field={field.key}
          label={generation.labels[field.key]}
          card={card}
          alternatives={alternatives}
          onChange={onAlternativesChange}
          imageAppearance={field.key === "appearance" ? imageAppearance : undefined}
        />
      );
    const footer = (
      <>
        {renderFooter?.(field.key)}
        {alternativesFooter}
      </>
    );
    if ("render" in field) return field.render({ value, onChange, card, actions, footer });

    const textareaRef = onTextareaRef
      ? (element: HTMLTextAreaElement | null) => onTextareaRef(field.key, element)
      : undefined;
    const onFocus = onFieldFocus ? () => onFieldFocus(field.key) : undefined;
    if (field.key === "description") {
      return (
        <CardProseDescription
          variant={variant}
          cardId={entityId}
          value={value}
          onChange={onChange}
          subtitle={field.subtitle}
          helpText={field.helpText}
          placeholder={field.placeholder}
          actions={actions}
          footer={footer}
          textareaRef={textareaRef}
          onFocus={onFocus}
        />
      );
    }
    if (field.key === "appearance" && appearanceTab === "imageTags") {
      return (
        <CardProseTextarea
          key="appearance-image-tags"
          variant={variant}
          cardId={entityId}
          mariField={imageAppearance.mariField}
          title={field.title}
          subtitle={field.subtitle}
          helpText={field.helpText}
          textareaLabel={localizeUi("ui.cards.appearanceImageTags.textareaLabel")}
          value={imageAppearance.value}
          onChange={(next) => changeImageTags(imageAppearance, next)}
          placeholder={localizeUi("ui.characters.charactercardtab.imageAppearancePlaceholder")}
          rows={field.rows}
          textareaClassName={imageAppearance.enabled ? undefined : "opacity-60"}
          // Its own wand: tags drawn from the prose; the prose wand would write the hidden prose.
          actions={
            <CardFieldWand
              label={generation.labels.imageAppearance}
              onGenerate={() => void generation.generate("imageAppearance")}
              disabled={!entityId || generation.isPending}
              loading={generation.pendingField === "imageAppearance"}
              field="imageAppearance"
            />
          }
          belowHeader={appearanceTabs}
          footer={
            <>
              <AppearanceTabHint tab="imageTags" state={imageAppearance} />
              <NegativeImageTagsField
                enabled={imageAppearance.enabled}
                value={imageAppearance.negative}
                onChange={(next) => changeNegativeImageTags(imageAppearance, next)}
              />
              {/* No variable chips: they insert into the Appearance prose, which this tab hides. */}
              {alternativesFooter}
            </>
          }
        />
      );
    }
    return (
      <CardProseTextarea
        key={field.key === "appearance" ? "appearance-prose" : undefined}
        variant={variant}
        cardId={entityId}
        mariField={field.mariField}
        title={field.title}
        subtitle={field.subtitle}
        helpText={field.helpText}
        value={value}
        onChange={onChange}
        placeholder={field.placeholder}
        rows={field.rows}
        textareaRef={textareaRef}
        onFocus={onFocus}
        actions={actions}
        belowHeader={field.key === "appearance" ? appearanceTabs : undefined}
        footer={
          field.key === "appearance" ? (
            <>
              <AppearanceTabHint tab="prose" state={imageAppearance} />
              {footer}
            </>
          ) : (
            footer
          )
        }
      />
    );
  };

  // The wardrobe sits after Appearance; when the overhaul hides an empty Appearance,
  // it sits after the last shown field that comes before Appearance instead.
  const wardrobeHost = !showWardrobe
    ? null
    : fields.some((field) => field.key === "appearance")
      ? "appearance"
      : ([...fields].reverse().find((field) => WARDROBE_FALLBACK_HOSTS.includes(field.key))?.key ?? null);

  const appearanceTabs = <AppearanceTabs tab={appearanceTab} onTabChange={setAppearanceTab} state={imageAppearance} />;

  return (
    <>
      {renderJumps(generation.labels)}
      <div className="space-y-10">
        {fields.map((field) => (
          <Fragment key={field.key}>
            <EditorSectionAnchor id={field.sectionId}>{renderField(field)}</EditorSectionAnchor>
            {field.key === wardrobeHost && (
              <EditorSectionAnchor id={`${variant}-card-wardrobe`}>
                <CardWardrobe
                  variant={variant}
                  entityId={entityId}
                  entityName={name}
                  items={wardrobe}
                  onChange={onWardrobeChange}
                  card={{
                    name,
                    description: values.description ?? "",
                    personality: values.personality ?? "",
                    backstory: values.backstory ?? "",
                    scenario: values.scenario ?? "",
                    appearance: values.appearance ?? "",
                    imageAppearance: imageAppearance.value,
                    imageAppearanceEnabled: imageAppearance.enabled,
                    imageNegativeTags: imageAppearance.negative,
                    avatarUrl: avatarUrl ?? null,
                    characterSheet: characterSheet ?? null,
                  }}
                  {...wardrobeJumps}
                />
              </EditorSectionAnchor>
            )}
          </Fragment>
        ))}
      </div>
    </>
  );
}
