/**
 * The card's Wardrobe (#10061): outfits that add to Appearance and transformations that replace it.
 * Each item reuses the Appearance field's Prose | Image tags pair. Precedent: `AlternativeField`
 * in CardFieldAlternatives.tsx (section shell, name input, delete confirm) and the Sprites tab's
 * pill Tabs for the two-way mode switch. Which item a chat wears is picked in chat settings.
 * Reference pictures (#10096) use the lorebook entry panel (ReferenceImagesPanel) and its picture store.
 * Tags (#10142) copy the character Metadata tab's Tags field (WardrobeItemTags).
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpDown, Camera, ChevronRight, Crop, Plus, Star, Trash2, User, Wand2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  applyCardWardrobe,
  WARDROBE_ITEM_DESCRIPTION_MAX,
  WARDROBE_ITEM_NAME_MAX,
  WARDROBE_ITEMS_MAX,
  MAX_LOREBOOK_ENTRY_IMAGES,
  type LorebookEntryImage,
  type WardrobeItem,
  type SpriteFolder,
  type WardrobeMode,
  type WardrobeSpriteFolderChoice,
  wardrobeSpriteFolderChoices,
  wardrobeTriggerSubset,
} from "@marinara-engine/shared";

import { useSpriteCatalog } from "../../hooks/use-characters";
import { uploadReferenceImage } from "../../hooks/use-lorebooks";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { dataImageUrlToFile } from "../../lib/data-image-file";
import { cn, generateClientId, getAvatarCropStyle } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { MacroTextarea } from "../ui/MacroTextarea";
import { Checkbox } from "../ui/Checkbox";
import { AvatarCropWidget } from "../ui/AvatarCropWidget";
import { ReferenceImagesPanel } from "../ui/ReferenceImagesPanel";
import { HelpTooltip } from "../ui/HelpTooltip";
import { AvatarGenerationModal } from "../ui/AvatarGenerationModal";
import type { CharacterSheetReference } from "../ui/character-sheet-reference";
import { CardFieldWand } from "../characters/CardFieldWand";
import { useWardrobeItemGeneration } from "../../hooks/use-wardrobe-item-generation";
import { Select } from "../ui/Select";
import { Tabs } from "../ui/Tabs";
import {
  AppearanceTabHint,
  AppearanceTabs,
  NegativeImageTagsField,
  shouldAutoTick,
  type AppearanceImageTagsState,
  type AppearanceTab,
} from "./AppearanceImageTags";
import { CardProseSectionHeader, type CardProseVariant } from "./CardProse";
import { WardrobeImportExportModal } from "./WardrobeImportExportModal";
import { WardrobeItemTagChips, WardrobeItemTags } from "./WardrobeItemTags";

/** The editor's unsaved card: the reference the item wand sends (#10461) and an item picture's prompt (#10462). */
export type WardrobeCardDraft = {
  name: string;
  description: string;
  personality: string;
  backstory: string;
  scenario: string;
  appearance: string;
  imageAppearance: string;
  imageAppearanceEnabled: boolean;
  imageNegativeTags: string;
  avatarUrl: string | null;
  characterSheet: CharacterSheetReference | null;
};

/**
 * What a picture of one item is drawn from (#10462): the card as a chat wearing only that item would send it
 * (`applyCardWardrobe`), so Appearance plus the outfit, or the Form alone, as image tags when the card sends tags.
 */
function wardrobePicturePrompt(card: WardrobeCardDraft, item: WardrobeItem): { prompt: string; negative?: string } {
  const projected = applyCardWardrobe(
    {
      appearance: card.appearance,
      extensions: {
        imageAppearanceEnabled: card.imageAppearanceEnabled,
        imageAppearance: card.imageAppearance,
        imageNegativeTags: card.imageNegativeTags,
        wardrobe: { items: [item] },
      },
    },
    item.mode === "outfit" ? { outfitId: item.id } : { formId: item.id },
  );
  const extensions = projected.extensions as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const tagsOn = extensions.imageAppearanceEnabled === true;
  const tags = tagsOn ? text(extensions.imageAppearance) : "";
  // Ticked negatives count even when the prompt falls back to prose (an outfit with negatives and no tags).
  const negative = (tagsOn && text(extensions.imageNegativeTags)) || undefined;
  return { prompt: tags || text(extensions.appearance), negative };
}

type Props = {
  variant: CardProseVariant;
  entityId: string | null;
  entityName?: string;
  items: WardrobeItem[];
  onChange: (items: WardrobeItem[]) => void;
  card: WardrobeCardDraft;
  /** A sprite folder badge asked for this item (#10095): it unfolds and reports its element once. */
  focusItem?: { itemId: string; nonce: number } | null;
  onItemFocused?: (element: HTMLElement) => void;
  /** Opens the linked folder in Images › Sprites. Without it, the Sprites row has no "Show folder" link. */
  onOpenSpriteFolder?: (folderId: string) => void;
};

const TEXTAREA_CLASS =
  "w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm leading-relaxed outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20";

/** Wardrobe items remain part of the editor draft until the author saves the card, like alternatives. */
export function CardWardrobe({
  variant,
  entityId,
  entityName,
  items,
  onChange,
  card,
  focusItem,
  onItemFocused,
  onOpenSpriteFolder,
}: Props) {
  const { t } = useTranslation();
  // New items open; saved ones start folded so a long wardrobe stays scannable.
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set());
  const [transferOpen, setTransferOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const latestOnItemFocused = useRef(onItemFocused);
  latestOnItemFocused.current = onItemFocused;
  useEffect(() => {
    if (!focusItem) return;
    setOpenIds((current) => new Set(current).add(focusItem.itemId));
    const element = listRef.current?.querySelector<HTMLElement>(
      `[data-wardrobe-item="${CSS.escape(focusItem.itemId)}"]`,
    );
    if (element) latestOnItemFocused.current?.(element);
  }, [focusItem]);
  // The schema keeps the first WARDROBE_ITEMS_MAX items, so one more would vanish on save.
  const full = items.length >= WARDROBE_ITEMS_MAX;
  // The owner's sprite folders (#10076), faces and full-body, one choice per name (#10309); a worn item can point the
  // Expression Engine and the overlay at one of them.
  const catalog = useSpriteCatalog(entityId);
  const allSpriteFolders = catalog.data?.folders ?? [];
  const spriteChoices = wardrobeSpriteFolderChoices(allSpriteFolders);
  // Every tag on the card with how many items carry it, most used first: the suggestions for each item's tag field.
  const tagCounts = new Map<string, [tag: string, count: number]>();
  for (const tag of items.flatMap((item) => item.tags ?? [])) {
    const entry = tagCounts.get(tag.toLocaleLowerCase());
    if (entry) entry[1] += 1;
    else tagCounts.set(tag.toLocaleLowerCase(), [tag, 1]);
  }
  const tagSuggestions = [...tagCounts.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const add = (mode: WardrobeMode) => {
    if (full) return;
    const id = generateClientId();
    setOpenIds((current) => new Set(current).add(id));
    onChange([...items, { id, name: "", mode, prose: "" }]);
  };
  // The same frame as the card's prose fields (CardProseTextarea), so it reads as Appearance's sibling.
  return (
    <div className="mari-editor-panel space-y-3 p-3">
      <div className="flex items-start justify-between gap-3">
        <CardProseSectionHeader
          className="min-w-0 flex-1"
          title={t("ui.cards.wardrobe.title")}
          subtitle={t("ui.cards.wardrobe.subtitle")}
          helpText={t("ui.cards.wardrobe.help")}
        />
        <button
          type="button"
          onClick={() => setTransferOpen(true)}
          className="mari-editor-action inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs md:min-h-9"
        >
          <ArrowUpDown size="0.875rem" aria-hidden />
          {t("ui.cards.wardrobe.importExport")}
        </button>
      </div>
      <WardrobeImportExportModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        variant={variant}
        entityId={entityId}
        entityName={entityName}
        items={items}
        onImport={onChange}
      />
      <div ref={listRef} className="space-y-3">
        {items.map((item) => (
          <WardrobeItemField
            key={item.id}
            variant={variant}
            entityId={entityId}
            items={items}
            onChange={onChange}
            card={card}
            item={item}
            spriteChoices={spriteChoices}
            allSpriteFolders={allSpriteFolders}
            tagSuggestions={tagSuggestions}
            onOpenSpriteFolder={onOpenSpriteFolder}
            index={items.filter((entry) => entry.mode === item.mode).indexOf(item) + 1}
            open={openIds.has(item.id)}
            onOpenChange={(open) =>
              setOpenIds((current) => {
                const next = new Set(current);
                if (open) next.add(item.id);
                else next.delete(item.id);
                return next;
              })
            }
          />
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="mari-editor-action inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs"
            disabled={full}
            onClick={() => add("outfit")}
          >
            {/* The negative margin offsets the Plus glyph's own side space, as on Add Alternative Field. */}
            <Plus size="0.875rem" className="-ms-0.5" aria-hidden />
            {t("ui.cards.wardrobe.addOutfit")}
          </button>
          <button
            type="button"
            className="mari-editor-action inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs"
            disabled={full}
            onClick={() => add("transformation")}
          >
            <Plus size="0.875rem" className="-ms-0.5" aria-hidden />
            {t("ui.cards.wardrobe.addTransformation")}
          </button>
        </div>
      </div>
    </div>
  );
}

function WardrobeItemField({
  item,
  spriteChoices,
  allSpriteFolders,
  tagSuggestions,
  index,
  open,
  onOpenChange,
  ...props
}: Props & {
  item: WardrobeItem;
  spriteChoices: WardrobeSpriteFolderChoice[];
  allSpriteFolders: SpriteFolder[];
  tagSuggestions: [tag: string, count: number][];
  index: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const outfit = item.mode === "outfit";
  const defaultName = t(
    outfit ? "ui.cards.wardrobe.defaultOutfitName" : "ui.cards.wardrobe.defaultTransformationName",
    {
      index,
    },
  );
  const title = item.name || defaultName;
  // The saved name is trimmed, so the input keeps its own text while typing a space between words.
  const [nameDraft, setNameDraft] = useState(item.name);
  if (nameDraft.trim().slice(0, WARDROBE_ITEM_NAME_MAX).trim() !== item.name) setNameDraft(item.name);
  const update = (patch: Partial<WardrobeItem>) =>
    props.onChange(props.items.map((entry) => (entry.id === item.id ? { ...entry, ...patch } : entry)));
  // One default outfit per card (#10170): marking this one unmarks the rest.
  const isDefault = outfit && item.default === true;
  const toggleDefault = () =>
    props.onChange(
      props.items.map((entry) => {
        const { default: _default, ...rest } = entry;
        return entry.id === item.id && !isDefault ? { ...rest, default: true } : rest;
      }),
    );
  const changeName = (name: string) => {
    setNameDraft(name);
    update({ name: name.trim() });
  };
  const remove = async () => {
    if (
      await showConfirmDialog({
        title: t("ui.cards.wardrobe.deleteTitle"),
        message: t("ui.cards.wardrobe.deleteMessage", { name: title }),
        confirmLabel: t("ui.cards.wardrobe.delete"),
        tone: "destructive",
      })
    ) {
      const current = latest.current;
      const ui = useUIStore.getState();
      if (
        !mounted.current ||
        current.entityId !== props.entityId ||
        (props.variant === "character" ? ui.characterDetailId : ui.personaDetailId) !== props.entityId
      )
        return;
      current.onChange(current.items.filter((entry) => entry.id !== item.id));
    }
  };
  const [tab, setTab] = useState<AppearanceTab>("prose");
  // Bumped by the row's avatar slot: opens the item's Images and scrolls there (#10274).
  const [imagesSignal, setImagesSignal] = useState(0);
  // Folding forgets it, so opening the item again with the chevron doesn't jump to Images.
  useEffect(() => {
    if (!open) setImagesSignal(0);
  }, [open]);
  const kindBadge = (className: string) => (
    <span
      className={cn(
        "shrink-0 items-center rounded-full border border-[var(--border)] px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--muted-foreground)]",
        className,
      )}
    >
      {t(outfit ? "ui.cards.wardrobe.modeOutfit" : "ui.cards.wardrobe.modeTransformation")}
    </span>
  );
  const imageTags: AppearanceImageTagsState = {
    enabled: item.imageTagsEnabled === true,
    value: item.imageTags ?? "",
    negative: item.imageNegativeTags ?? "",
    onToggle: (enabled) => update({ imageTagsEnabled: enabled }),
    onChange: (value) => update({ imageTags: value }),
    onNegativeChange: (value) => update({ imageNegativeTags: value }),
  };
  // One write per keystroke: two `update`s in a row map the same list, so the second would drop the first.
  // Emptying both fields unticks again (V-S2432-4), so cleared tags don't leave the checkmark on.
  const tagsPatch = (next: Pick<WardrobeItem, "imageTags" | "imageNegativeTags">) => {
    const value = next.imageTags ?? imageTags.value;
    const negative = next.imageNegativeTags ?? imageTags.negative;
    const typed = "imageTags" in next ? value : negative;
    if (shouldAutoTick(imageTags, typed)) return { ...next, imageTagsEnabled: true };
    if (imageTags.enabled && !value.trim() && !negative.trim()) return { ...next, imageTagsEnabled: false };
    return next;
  };
  const showImageTags = tab === "imageTags";
  // The wand (#10461) rewrites this item from its own draft and the card. It writes the open tab: name, description
  // and prose, or the image tags. A reply that comes back after the author changed those fields is dropped.
  const wand = useWardrobeItemGeneration(props.variant, props.entityId);
  const generateItem = () => {
    const target = tab;
    const before = {
      name: item.name,
      description: item.description ?? "",
      prose: item.prose,
      imageTags: item.imageTags ?? "",
    };
    const card = {
      name: props.card.name,
      description: props.card.description,
      appearance: props.card.appearance,
      imageAppearance: props.card.imageAppearance,
      personality: props.card.personality,
      backstory: props.card.backstory,
      scenario: props.card.scenario,
    };
    const otherItems = props.items
      .filter((entry) => entry.id !== item.id && (entry.name || entry.description))
      .map(({ name, mode, description = "" }) => ({ name, mode, description }));
    void wand.generate({ target, item: { ...before, mode: item.mode }, card, otherItems }, title, (result) => {
      const current = latest.current;
      const entry = current.items.find((candidate) => candidate.id === item.id);
      // A reply written for the other kind (the switch moved while it ran) would describe the wrong thing.
      if (!mounted.current || current.entityId !== props.entityId || !entry || entry.mode !== item.mode) return false;
      if (target === "imageTags") {
        if ((entry.imageTags ?? "") !== before.imageTags || !result.imageTags) return false;
        const state = {
          enabled: entry.imageTagsEnabled === true,
          value: entry.imageTags ?? "",
          negative: entry.imageNegativeTags ?? "",
        };
        const patch: Partial<WardrobeItem> = { imageTags: result.imageTags };
        if (shouldAutoTick(state, result.imageTags)) patch.imageTagsEnabled = true;
        current.onChange(
          current.items.map((candidate) => (candidate.id === item.id ? { ...candidate, ...patch } : candidate)),
        );
        return true;
      }
      if (
        entry.name !== before.name ||
        (entry.description ?? "") !== before.description ||
        entry.prose !== before.prose
      )
        return false;
      const patch: Partial<WardrobeItem> = {
        ...(result.name ? { name: result.name } : {}),
        ...(result.description ? { description: result.description } : {}),
        ...(result.prose ? { prose: result.prose } : {}),
      };
      current.onChange(
        current.items.map((candidate) => (candidate.id === item.id ? { ...candidate, ...patch } : candidate)),
      );
      return true;
    });
  };
  // A stored link to either folder of a name selects that name's choice. A link to a deleted folder stays visible, so
  // "Any sprite" can still clear it; the server ignores a missing one.
  const linkedFolderId = item.spriteFolderId;
  const linkedFolder = linkedFolderId ? allSpriteFolders.find((folder) => folder.id === linkedFolderId) : undefined;
  const linkedChoice = linkedFolderId
    ? spriteChoices.find((choice) => choice.folderIds.includes(linkedFolderId))
    : undefined;
  const spriteOptions = [
    { value: "", label: t("ui.cards.wardrobe.spritesNone") },
    ...spriteChoices.map((choice) => ({
      value: choice.id,
      // A name with only one kind says which; a pair is just its name.
      label:
        choice.expressions && choice.fullBody
          ? choice.name
          : t(choice.fullBody ? "ui.cards.wardrobe.spritesFullBodyOnly" : "ui.cards.wardrobe.spritesExpressionsOnly", {
              name: choice.name,
            }),
    })),
    ...(linkedFolderId && !linkedChoice
      ? [{ value: linkedFolderId, label: t("ui.cards.wardrobe.spritesMissing") }]
      : []),
  ];
  return (
    <section
      aria-label={title}
      data-wardrobe-item={item.id}
      className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3"
    >
      {/* Row actions are plain icon buttons like the preset editor's section rows (PresetEditor), 44px tall on
          phones; the kind badge moves under the row there, so the name keeps room. */}
      <div className="flex items-center justify-between gap-1 sm:gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1 text-xs font-semibold sm:gap-1.5">
          <button
            type="button"
            onClick={() => onOpenChange(!open)}
            aria-expanded={open}
            aria-label={t(open ? "ui.cards.wardrobe.collapse" : "ui.cards.wardrobe.expand", { name: title })}
            className={ROW_ACTION}
          >
            <ChevronRight size="0.875rem" className={cn("transition-transform", open && "rotate-90")} aria-hidden />
          </button>
          <WardrobeItemAvatar
            item={item}
            variant={props.variant}
            name={title}
            onClick={() => {
              onOpenChange(true);
              setImagesSignal((signal) => signal + 1);
            }}
          />
          <input
            value={nameDraft}
            onChange={(event) => changeName(event.target.value)}
            placeholder={defaultName}
            maxLength={WARDROBE_ITEM_NAME_MAX}
            aria-label={t("ui.cards.wardrobe.nameLabel", { name: defaultName })}
            className="min-h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-1 font-semibold outline-none placeholder:text-[var(--foreground)] hover:border-[var(--border)] focus:border-[var(--primary)]/40 focus:bg-[var(--secondary)]"
          />
          {kindBadge("hidden sm:inline-flex")}
        </div>
        {outfit && (
          // Precedent: the presets list's default star (PresetsPanel), a plain row action like the others, coloured from
          // the theme's --warning token instead of its fixed yellow.
          <button
            type="button"
            onClick={toggleDefault}
            aria-pressed={isDefault}
            aria-label={t("ui.cards.wardrobe.defaultLabel", { name: title })}
            title={t(isDefault ? "ui.cards.wardrobe.defaultOn" : "ui.cards.wardrobe.defaultMake")}
            className={cn(ROW_ACTION, isDefault && "text-[var(--warning)] hover:text-[var(--warning)]")}
          >
            <Star size="0.875rem" className={isDefault ? "fill-current" : ""} aria-hidden />
          </button>
        )}
        <button
          type="button"
          onClick={() => void remove()}
          aria-label={t("ui.cards.wardrobe.deleteLabel", { name: title })}
          title={t("ui.cards.wardrobe.deleteTitle")}
          className={cn(ROW_ACTION, "hover:text-[var(--destructive)]")}
        >
          <Trash2 size="0.875rem" aria-hidden />
        </button>
      </div>
      {!open && (
        <WardrobeItemTagChips
          tags={item.tags ?? []}
          triggerTags={item.triggerTags}
          onTriggerChange={(triggerTags: string[]) =>
            update({ triggerTags: triggerTags.length ? triggerTags : undefined })
          }
          leading={kindBadge("inline-flex sm:hidden")}
        />
      )}
      {open && (
        <>
          {/* The kind's and the default's explanations sit in one help tip, like Description and Sprites below (#10461):
              on a phone two paragraphs here pushed the first field off the screen. */}
          <div className="flex items-center gap-2 [--primary:var(--marinara-editor-accent)]">
            <Tabs
              variant="pill"
              label={t("ui.cards.wardrobe.modeLabel", { name: title })}
              value={item.mode}
              // A transformation is never the default outfit. Both kinds take keywords (#10255).
              onChange={(mode) => update(mode === "outfit" ? { mode } : { mode, default: undefined })}
              items={[
                { id: "outfit", label: t("ui.cards.wardrobe.modeOutfit") },
                { id: "transformation", label: t("ui.cards.wardrobe.modeTransformation") },
              ]}
              className="min-w-0 flex-1"
            />
            <HelpTooltip
              wide
              text={
                <>
                  <span className="block">
                    {t(outfit ? "ui.cards.wardrobe.modeOutfitHint" : "ui.cards.wardrobe.modeTransformationHint")}
                  </span>
                  {isDefault && <span className="mt-1.5 block">{t("ui.cards.wardrobe.defaultHint")}</span>}
                </>
              }
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs">
              {/* Help behind a ?, like Sprites and Tags below. */}
              <span className="flex w-20 shrink-0 items-center gap-1 text-[var(--muted-foreground)]">
                <span className="truncate">{t("ui.cards.wardrobe.description")}</span>
                <HelpTooltip text={t("ui.cards.wardrobe.descriptionHint")} wide />
              </span>
              <input
                value={item.description ?? ""}
                onChange={(event) => update({ description: event.target.value || undefined })}
                maxLength={WARDROBE_ITEM_DESCRIPTION_MAX}
                placeholder={t(
                  outfit
                    ? "ui.cards.wardrobe.descriptionPlaceholderOutfit"
                    : "ui.cards.wardrobe.descriptionPlaceholderTransformation",
                )}
                aria-label={t("ui.cards.wardrobe.descriptionLabel", { name: title })}
                className="min-w-0 flex-1 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] transition-shadow placeholder:text-[var(--muted-foreground)]/60 focus:ring-[var(--primary)]/40"
              />
            </div>
          </div>
          {/* Shown with no folder yet too, so the option can be found; its help says where folders are made.
              Precedent: the Select rows of Chat Settings › Wardrobe (WardrobeSection). */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="flex w-20 shrink-0 items-center gap-1 text-[var(--muted-foreground)]">
                <span className="truncate">{t("ui.cards.wardrobe.sprites")}</span>
                <HelpTooltip text={t("ui.cards.wardrobe.spritesHint")} wide />
              </span>
              <Select
                value={linkedChoice?.id ?? linkedFolderId ?? ""}
                options={spriteOptions}
                onChange={(value) => update({ spriteFolderId: value || undefined })}
                label={t("ui.cards.wardrobe.spritesLabel", { name: title })}
                className="mari-preset-native-select min-w-0 flex-1 truncate rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] transition-shadow focus:ring-[var(--primary)]/40"
              />
            </div>
            {linkedFolder && props.onOpenSpriteFolder && (
              <p className="text-xs text-[var(--muted-foreground)]">
                {/* Precedent: the Images tab's link to Appearance (CardImagesTab onOpenAppearance). */}
                <button
                  type="button"
                  onClick={() => props.onOpenSpriteFolder?.(linkedFolder.id)}
                  className="rounded font-medium text-[var(--foreground)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  {t("ui.cards.wardrobe.spritesShowFolder", { name: linkedFolder.name })}
                </button>
              </p>
            )}
          </div>
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <AppearanceTabs tab={tab} onTabChange={setTab} state={imageTags} />
            </div>
            <CardFieldWand
              label={title}
              onGenerate={generateItem}
              disabled={!props.entityId || wand.isPending}
              loading={wand.isPending}
              tooltip={t(
                showImageTags
                  ? outfit
                    ? "ui.cards.wardrobe.generateTooltipTagsOutfit"
                    : "ui.cards.wardrobe.generateTooltipTagsTransformation"
                  : "ui.cards.wardrobe.generateTooltipItem",
              )}
            />
          </div>
          <MacroTextarea
            key={showImageTags ? "image-tags" : "prose"}
            value={showImageTags ? imageTags.value : item.prose}
            onChange={
              showImageTags ? (value) => update(tagsPatch({ imageTags: value })) : (value) => update({ prose: value })
            }
            rows={4}
            title={title}
            ariaLabel={
              showImageTags ? t("ui.cards.appearanceImageTags.alternativeTextareaLabel", { name: title }) : title
            }
            placeholder={
              showImageTags
                ? t("ui.characters.charactercardtab.imageAppearancePlaceholder")
                : t(outfit ? "ui.cards.wardrobe.outfitPlaceholder" : "ui.cards.wardrobe.transformationPlaceholder")
            }
            showMarkdownPreview
            showTokenCount
            // Who reads this sits in the token count's row, wrapping before the count.
            tokenCountFooter={<AppearanceTabHint tab={tab} state={imageTags} inFooter />}
            tokenCountAlign="start"
            selfCharacterId={props.variant === "character" ? props.entityId : undefined}
            className={cn(TEXTAREA_CLASS, showImageTags && !imageTags.enabled && "opacity-60")}
          />
          {showImageTags && (
            <NegativeImageTagsField
              enabled={imageTags.enabled}
              value={imageTags.negative}
              onChange={(value) => update(tagsPatch({ imageNegativeTags: value }))}
              label={t("ui.cards.appearanceImageTags.alternativeNegativeTextareaLabel", { name: title })}
            />
          )}
          <WardrobeItemImages
            item={item}
            title={title}
            card={props.card}
            help={t(outfit ? "ui.cards.wardrobe.imagesHelpOutfit" : "ui.cards.wardrobe.imagesHelpTransformation")}
            hint={t("ui.cards.wardrobe.imagesHint")}
            openSignal={imagesSignal}
            onImagesChange={(change) => {
              // Uploads finish later: patch the newest list, and never another card's (the editor may have moved on).
              const current = latest.current;
              if (!mounted.current || current.entityId !== props.entityId) return;
              const entry = current.items.find((candidate) => candidate.id === item.id);
              if (!entry) return;
              const images = change(entry.images ?? []);
              current.onChange(
                current.items.map((candidate) =>
                  candidate.id === item.id ? { ...candidate, images: images.length ? images : undefined } : candidate,
                ),
              );
            }}
          />
          <WardrobeItemTags
            tags={item.tags ?? []}
            suggestions={tagSuggestions}
            itemName={title}
            onChange={(tags) => {
              // Removing a tag removes its keyword too (#10176).
              const triggerTags = wardrobeTriggerSubset(tags, item.triggerTags);
              update({
                tags: tags.length ? tags : undefined,
                triggerTags: triggerTags.length ? triggerTags : undefined,
              });
            }}
            triggerTags={item.triggerTags ?? []}
            onTriggerChange={(triggerTags: string[]) =>
              update({ triggerTags: triggerTags.length ? triggerTags : undefined })
            }
          />
        </>
      )}
    </section>
  );
}

/** The row's icon buttons: plain like the preset editor's section rows, at least 44px tall on phones. */
const ROW_ACTION =
  "inline-flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ring)] sm:h-9";

/**
 * The item's avatar picture (#10274) on its row, cropped like an avatar, so a folded item shows it. With none marked,
 * the editor header's avatar-less circle (CardEditor, `mari-avatar-placeholder`). Either way a click opens the
 * item's Images, where the picture is picked and cropped. Hover shows a camera, like the game character sheet's avatar
 * (GameCharacterSheet).
 */
function WardrobeItemAvatar({
  item,
  variant,
  name,
  onClick,
}: {
  item: WardrobeItem;
  variant: CardProseVariant;
  name: string;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const image = item.images?.find((candidate) => candidate.asAvatar === true);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("ui.cards.wardrobe.avatarSlotLabel", { name })}
      title={t("ui.cards.wardrobe.avatarSlotTitle")}
      className={cn(
        "group/avatar relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border)] transition-shadow hover:ring-2 hover:ring-[var(--primary)]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ring)] sm:h-10 sm:w-10",
        !image && `mari-avatar-placeholder mari-avatar-placeholder--${variant}`,
      )}
    >
      {image ? (
        <img
          src={image.path}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
          style={getAvatarCropStyle(image.avatarCrop)}
        />
      ) : (
        <User size="1rem" className="text-white" aria-hidden />
      )}
      <span
        aria-hidden
        className="absolute inset-0 flex items-center justify-center bg-black/55 text-white opacity-0 transition-opacity group-hover/avatar:opacity-100 group-focus-visible/avatar:opacity-100"
      >
        <Camera size="0.875rem" />
      </span>
    </button>
  );
}

/** An item's pictures (avatar and references, #10274): uploaded at once, kept in the card draft until the card is saved, like the text. */
function WardrobeItemImages({
  item,
  title,
  card,
  help,
  hint,
  openSignal,
  onImagesChange,
}: {
  item: WardrobeItem;
  title: string;
  card: WardrobeCardDraft;
  help: string;
  hint: string;
  openSignal: number;
  onImagesChange: (change: (images: LorebookEntryImage[]) => LorebookEntryImage[]) => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cropPath, setCropPath] = useState<string | null>(null);
  // One avatar picture per item: ticking one unticks the rest, and unticking drops its crop.
  const setAvatar = (path: string, on: boolean) => {
    if (!on && cropPath === path) setCropPath(null);
    onImagesChange((images) =>
      images.map((entry) => {
        const { asAvatar: _asAvatar, avatarCrop, ...rest } = entry;
        if (entry.path !== path) return entry.asAvatar ? rest : entry;
        return on ? { ...rest, asAvatar: true, ...(avatarCrop ? { avatarCrop } : {}) } : rest;
      }),
    );
  };
  // Taken when the dialog opens and kept while it is open: a wand reply or an avatar change landing meanwhile must not reset its edits.
  const [picture, setPicture] = useState<{ prompt: string; negative?: string; avatarUrl: string | null } | null>(null);
  const full = (item.images?.length ?? 0) >= MAX_LOREBOOK_ENTRY_IMAGES;
  // A generated picture joins the item's pictures like a dropped file (#10462). Errors reach the dialog, which says so.
  // Decoded here: the CSP's connect-src refuses fetch() of a data: URL (#10855).
  const addGenerated = async (dataUrl: string) => {
    const image = await uploadReferenceImage(dataImageUrlToFile(dataUrl, `wardrobe-${item.id}`));
    onImagesChange((images) => (images.length >= MAX_LOREBOOK_ENTRY_IMAGES ? images : [...images, image]));
  };
  const upload = async (files: File[]) => {
    setBusy(true);
    setError("");
    try {
      for (const file of files) {
        const image = await uploadReferenceImage(file);
        onImagesChange((images) => (images.length >= MAX_LOREBOOK_ENTRY_IMAGES ? images : [...images, image]));
      }
    } catch {
      setError(t("ui.lorebooks.expandeddrawer.imageUploadError"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ReferenceImagesPanel
      images={item.images ?? []}
      label={t("ui.cards.wardrobe.images")}
      help={help}
      hint={hint}
      openSignal={openSignal}
      busy={busy}
      error={error}
      onError={setError}
      onFiles={(files) => void upload(files)}
      extraActions={
        <>
          <button
            type="button"
            disabled={busy || full}
            onClick={() => setPicture({ ...wardrobePicturePrompt(card, item), avatarUrl: card.avatarUrl })}
            className="mari-editor-field flex min-h-11 items-center gap-2 px-3 text-xs disabled:opacity-50"
          >
            <Wand2 size={16} aria-hidden="true" />
            {t("editor.avatar.generate")}
          </button>
          {picture && (
            <AvatarGenerationModal
              open
              mode="outfit"
              title={t("ui.cards.wardrobe.generateImageTitle", { name: title })}
              entityName={card.name}
              defaultAppearance={picture.prompt}
              negativeTags={picture.negative}
              defaultAvatarUrl={picture.avatarUrl}
              characterSheet={card.characterSheet}
              onClose={() => setPicture(null)}
              onUseAvatar={addGenerated}
            />
          )}
        </>
      }
      onCaptionChange={(path, caption) =>
        onImagesChange((images) => images.map((image) => (image.path === path ? { ...image, caption } : image)))
      }
      onRemove={(path) => onImagesChange((images) => images.filter((image) => image.path !== path))}
      renderImageExtra={(image) => (
        <div className="space-y-1">
          <label className="flex min-h-11 items-center gap-2 text-xs">
            <Checkbox
              checked={image.asAvatar === true}
              disabled={busy}
              onChange={(event) => setAvatar(image.path, event.target.checked)}
            />
            <span>
              {t("ui.cards.wardrobe.imageAsAvatar")}
              <span className="block text-[var(--muted-foreground)]">{t("ui.cards.wardrobe.imageAsAvatarHelp")}</span>
            </span>
          </label>
          {image.asAvatar === true && (
            <button
              type="button"
              onClick={() => setCropPath(cropPath === image.path ? null : image.path)}
              aria-expanded={cropPath === image.path}
              className="mari-chrome-control mari-chrome-control--small flex min-h-10 items-center justify-center gap-1.5 px-3 text-xs"
            >
              <Crop size="0.875rem" aria-hidden />
              {t("editor.avatar.adjustCrop")}
            </button>
          )}
          {image.asAvatar === true && cropPath === image.path && (
            <AvatarCropWidget
              src={image.path}
              alt={image.caption}
              crop={image.avatarCrop ?? null}
              onChange={(avatarCrop) =>
                onImagesChange((images) =>
                  images.map((entry) => (entry.path === image.path ? { ...entry, avatarCrop } : entry)),
                )
              }
            />
          )}
          <label className="flex min-h-11 items-center gap-2 text-xs">
            <Checkbox
              checked={image.notReference !== true}
              disabled={busy}
              onChange={(event) => {
                const reference = event.target.checked;
                onImagesChange((images) =>
                  images.map((entry) => {
                    if (entry.path !== image.path) return entry;
                    const { notReference: _previous, ...rest } = entry;
                    return reference ? rest : { ...rest, notReference: true };
                  }),
                );
              }}
            />
            <span>
              {t("ui.cards.wardrobe.imageAsReference")}
              <span className="block text-[var(--muted-foreground)]">
                {t(
                  item.mode === "outfit"
                    ? "ui.cards.wardrobe.imageAsReferenceHelpOutfit"
                    : "ui.cards.wardrobe.imageAsReferenceHelpTransformation",
                )}
              </span>
            </span>
          </label>
          {/* Only for a picture that is sent: it tells NovelAI how to read it. */}
          {item.mode === "outfit" && image.notReference !== true && (
            <label className="flex min-h-11 items-center gap-2 text-xs">
              <Checkbox
                checked={image.outfitOnly === true}
                disabled={busy}
                onChange={(event) => {
                  const outfitOnly = event.target.checked;
                  onImagesChange((images) =>
                    images.map((entry) => {
                      if (entry.path !== image.path) return entry;
                      const { outfitOnly: _previous, ...rest } = entry;
                      return outfitOnly ? { ...rest, outfitOnly: true } : rest;
                    }),
                  );
                }}
              />
              <span>
                {t("ui.cards.wardrobe.imageOutfitOnly")}
                <span className="block text-[var(--muted-foreground)]">
                  {t("ui.cards.wardrobe.imageOutfitOnlyHelp")}
                </span>
              </span>
            </label>
          )}
        </div>
      )}
    />
  );
}
