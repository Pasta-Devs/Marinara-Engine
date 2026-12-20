// Library pickers: the preset field and the lorebook window, shared by the New Chat wizards,
// the Chat Settings drawer and the profile builder. They are the generic picker fields
// (PickerField.tsx) over the Presets / Lorebooks panels' folders, with each item's picture
// like character rows show avatars.
import { useMemo, type RefObject } from "react";
import { BookOpen, FileText, Layers } from "lucide-react";
import { useEngineTranslation } from "../../localization/use-engine-translation";
import { useLibraryFolders } from "../../hooks/use-library-folders";
import { resolvePresetArtwork } from "../../lib/preset-artwork";
import type { AvatarCrop } from "@marinara-engine/shared";
import { Avatar } from "./Avatar";
import { cn } from "../../lib/utils";
import {
  PICKER_ROW_ART,
  PickerField,
  PickerListField,
  PickerListWindow,
  PickerTileArt,
  type PickerListItem,
} from "./PickerField";

export type LibraryPreset = {
  id: string;
  name: string;
  description?: string | null;
  author?: string | null;
  imagePath?: string | null;
};
export type LibraryLorebook = {
  id: string;
  name: string;
  imagePath?: string | null;
  imageCrop?: AvatarCrop | null;
  enabled?: boolean;
};

/** Size of the picture in a picker row. */
export const LIBRARY_ROW_ART = PICKER_ROW_ART;

// A preset's or lorebook's picture, as its panel shows it: the uploaded image, or the panel's
// placeholder (the presets gradient with a page, the lorebooks amber with a book).
export function LibraryArt({
  src,
  crop,
  kind,
  className,
}: {
  src: string | null;
  /** The lorebook picture's saved crop (presets have none). */
  crop?: AvatarCrop | null;
  kind: "preset" | "lorebook";
  className?: string;
}) {
  return (
    <Avatar
      src={src}
      crop={crop}
      size="lg"
      shape="rounded"
      loading="lazy"
      className={cn(
        src
          ? "bg-[var(--muted)]"
          : kind === "preset"
            ? "mari-panel-gradient-surface mari-panel-gradient--presets"
            : "bg-gradient-to-br from-amber-400 to-orange-500 text-white",
        className,
      )}
      fallback={kind === "preset" ? <FileText size="0.875rem" /> : <BookOpen size="0.875rem" />}
    />
  );
}

// The Lorebooks panel's OFF mark. A switched-off book stays pickable: a fixed source or a write
// target uses it anyway, so the mark only says why it is quiet in chats.
export function LorebookOffBadge() {
  const { t } = useEngineTranslation();
  return (
    <span className="shrink-0 rounded bg-[var(--muted)]/50 px-1 py-0.5 text-[0.5625rem] text-[var(--muted-foreground)]">
      {t("ui.panels.lorebookrow.off")}
    </span>
  );
}

// Lorebooks stay one line; a preset with a description gets it as the second line.
const presetDescription = (item: LibraryFieldItem, kind: "preset" | "lorebook") => {
  const description = kind === "preset" ? (item as LibraryPreset).description?.trim() : undefined;
  return description ? { subtitle: description, searchText: description } : {};
};

const offBadge = (item: { enabled?: boolean; disabledReason?: string }) =>
  item.enabled === false && item.disabledReason === undefined ? <LorebookOffBadge /> : undefined;

export type LibraryFieldItem = (LibraryPreset | LibraryLorebook) & {
  /** Greys the row out in the window, with this as its second line. */
  disabledReason?: string;
};

type LibraryFieldProps = {
  /** Item id, or "" for None. */
  value: string;
  /** Names the trigger and titles the window. */
  ariaLabel: string;
  /** Text of the None row and of the trigger when nothing is picked. Defaults to "None". */
  noneLabel?: string;
  /** Trigger text when `value` is set but not in the list (deleted, unavailable, not loaded yet). */
  missingLabel?: string;
  /** The field look of the surface it sits in (wizard input, drawer select). */
  triggerClassName: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  /** Chat settings: the list opens in place and the trigger shows the picked item's art, like the Connection field. */
  inline?: boolean;
  /** The picked item's art before the trigger's text, as the Connection field shows its model's icon. */
  triggerArt?: boolean;
  /** A second line under the trigger's text (with `inline`). */
  triggerDetail?: string;
};

// A single-pick library field: PickerField over the panel's folders, with a None row and each
// item's picture, like the persona and character pickers. A pick closes it.
function LibraryPickerField({
  kind,
  items: source,
  noneLabel,
  ...rest
}: LibraryFieldProps & { kind: "preset" | "lorebook"; items: readonly LibraryFieldItem[] }) {
  const { t } = useEngineTranslation();
  const { data: folders } = useLibraryFolders(kind === "preset" ? "presets" : "lorebooks");
  const items = useMemo(
    () =>
      source.map((item) => ({
        id: item.id,
        label: item.name,
        // A preset's description is the row's second line, and the search finds by it (like a Select option).
        ...presetDescription(item, kind),
        disabledReason: item.disabledReason,
        badge: kind === "lorebook" ? offBadge(item as LibraryLorebook) : undefined,
        icon: (
          <LibraryArt
            src={kind === "preset" ? resolvePresetArtwork(item) : (item.imagePath ?? null)}
            kind={kind}
            className={LIBRARY_ROW_ART}
          />
        ),
      })),
    [source, kind],
  );

  const picked = rest.value ? source.find((item) => item.id === rest.value) : undefined;
  const { triggerArt, ...fieldProps } = rest;
  const triggerIcon = triggerArt ? (
    <LibraryArt
      src={picked ? (kind === "preset" ? resolvePresetArtwork(picked) : (picked.imagePath ?? null)) : null}
      kind={kind}
      className="h-9 w-9 shrink-0 rounded-xl"
    />
  ) : undefined;
  return (
    <PickerField
      {...fieldProps}
      triggerIcon={triggerIcon}
      items={items}
      folders={folders}
      noneLabel={noneLabel ?? t("ui.game.gamesurfacecomponent.none")}
      triggerData={kind === "preset" ? { "data-preset-picker-trigger": "" } : { "data-lorebook-picker-trigger": "" }}
      searchLabel={t(kind === "preset" ? "chat.wizard.select.search" : "ui.chat.roleplaysetupwizard.searchLorebooks")}
      emptyLabel={t("ui.lorebooks.linkedresourcepicker.noMatches")}
      noMatchesLabel={t("ui.lorebooks.linkedresourcepicker.noMatches")}
    />
  );
}

/** The preset field (wizards, Chat Settings, scene setup, the profile builder). */
export function PresetPickerField(props: LibraryFieldProps & { presets: readonly LibraryFieldItem[] }) {
  const { presets, ...rest } = props;
  return <LibraryPickerField kind="preset" items={presets} {...rest} />;
}

/** A one-lorebook field (agent target, agent attachment, encounter spellbook). */
export function LorebookPickerField(props: LibraryFieldProps & { lorebooks: readonly LibraryFieldItem[] }) {
  const { lorebooks, ...rest } = props;
  return <LibraryPickerField kind="lorebook" items={lorebooks} {...rest} />;
}

function useLorebookItems(lorebooks: readonly LibraryLorebook[]) {
  return useMemo(
    (): PickerListItem[] =>
      lorebooks.map((lb) => ({
        id: lb.id,
        label: lb.name,
        badge: offBadge(lb),
        icon: <LibraryArt src={lb.imagePath ?? null} crop={lb.imageCrop} kind="lorebook" className={LIBRARY_ROW_ART} />,
        smallIcon: (
          <LibraryArt src={lb.imagePath ?? null} crop={lb.imageCrop} kind="lorebook" className="h-6 w-6 rounded-md" />
        ),
      })),
    [lorebooks],
  );
}

// The lorebook window: search, checkboxes and the Lorebooks panel's folders ("Add all" per
// folder). It stays open while picking; the caller owns the trigger and the open state.
export function LorebookPickerWindow({
  anchorRef,
  lorebooks,
  selectedIds,
  onToggle,
  onAdd,
  onClose,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  lorebooks: readonly LibraryLorebook[];
  selectedIds: readonly string[];
  onToggle: (id: string) => void;
  /** "Add all" on a folder, with the ids of that folder not yet selected. */
  onAdd: (ids: string[]) => void;
  onClose: () => void;
}) {
  const { t } = useEngineTranslation();
  const { data: folders } = useLibraryFolders("lorebooks");
  const items = useLorebookItems(lorebooks);
  return (
    <PickerListWindow
      title={t("navigation.topbar.lorebooks")}
      anchorRef={anchorRef}
      items={items}
      folders={folders}
      selectedIds={selectedIds}
      showSelectedPills
      onToggle={onToggle}
      onAdd={onAdd}
      onClose={onClose}
      searchLabel={t("ui.chat.roleplaysetupwizard.searchLorebooks")}
      emptyLabel={t("ui.panels.lorebookspanel.noLorebooksYet")}
      noMatchesLabel={t("ui.lorebooks.linkedresourcepicker.noMatches")}
    />
  );
}

// The saved lorebook sets (#9672), made in the Lorebooks panel. Picking one replaces the field's lorebooks with the
// set's; the set is only read, so what the user then adds or removes here never changes it. The trigger names the
// set while the field holds exactly its lorebooks. Hidden until there is a set.
function LorebookSetPicker({
  lorebooks,
  selectedIds,
  onApply,
  triggerClassName,
  disabled,
}: {
  lorebooks: readonly LibraryLorebook[];
  selectedIds: readonly string[];
  onApply: (ids: string[]) => void;
  triggerClassName: string;
  disabled?: boolean;
}) {
  const { t } = useEngineTranslation();
  const { data: sets } = useLibraryFolders("lorebook-sets");
  const { items, setBooks, current } = useMemo(() => {
    const available = new Set(lorebooks.map((book) => book.id));
    const selected = new Set(selectedIds);
    const setBooks = new Map<string, string[]>();
    let current = "";
    for (const set of sets ?? []) {
      // A set can name a lorebook this field doesn't offer (hidden from the library, not loaded yet).
      const ids = set.itemIds.filter((id) => available.has(id));
      setBooks.set(set.id, ids);
      const matches = ids.length > 0 && ids.length === selected.size && ids.every((id) => selected.has(id));
      if (!current && matches) current = set.id;
    }
    const items = (sets ?? []).map((set) => ({
      id: set.id,
      label: set.name,
      subtitle: t("lorebook.sets.lorebookCount", { count: setBooks.get(set.id)?.length ?? 0 }),
      icon: <PickerTileArt type="lorebooks" icon={Layers} />,
    }));
    return { items, setBooks, current };
  }, [lorebooks, selectedIds, sets, t]);

  if (!sets?.length) return null;
  return (
    <div className="space-y-1">
      <PickerField
        value={current}
        items={items}
        ariaLabel={t("lorebook.sets.pick.label")}
        missingLabel={t("lorebook.sets.pick.placeholder")}
        triggerClassName={triggerClassName}
        triggerData={{ "data-lorebook-set-trigger": "" }}
        disabled={disabled}
        onChange={(id) => onApply(setBooks.get(id) ?? [])}
        searchLabel={t("lorebook.sets.pick.search")}
        emptyLabel={t("lorebook.sets.empty")}
        noMatchesLabel={t("ui.lorebooks.linkedresourcepicker.noMatches")}
      />
      <p className="text-[0.625rem] text-[var(--muted-foreground)]">{t("lorebook.sets.pick.hint")}</p>
    </div>
  );
}

// A several-lorebooks field (New Chat lorebook step, agents' fixed sources, the profile builder): a
// trigger that opens the lorebook window, with the picked lorebooks listed under it, a remove button each.
export function LorebookListField({
  lorebooks,
  selectedIds,
  onToggle,
  onAdd,
  onApplySet,
  triggerClassName,
  ariaLabel,
  keepMissing,
  disabled,
}: {
  lorebooks: readonly LibraryLorebook[];
  selectedIds: readonly string[];
  onToggle: (id: string) => void;
  onAdd: (ids: string[]) => void;
  /** Offers the saved lorebook sets above the field; picking one replaces the selection with these ids. */
  onApplySet?: (ids: string[]) => void;
  /** The field look of the surface it sits in. */
  triggerClassName: string;
  /** Names the trigger, when a visible label isn't tied to it. */
  ariaLabel?: string;
  /** Lists picked ids that aren't loaded lorebooks by their id, so they can be removed. */
  keepMissing?: boolean;
  disabled?: boolean;
}) {
  const { t } = useEngineTranslation();
  const { data: folders } = useLibraryFolders("lorebooks");
  const items = useLorebookItems(lorebooks);
  const field = (
    <PickerListField
      items={items}
      folders={folders}
      selectedIds={selectedIds}
      onToggle={onToggle}
      onAdd={onAdd}
      title={t("navigation.topbar.lorebooks")}
      triggerLabel={t("ui.chat.roleplaysetupwizard.chooseLorebooks")}
      triggerIcon={<BookOpen size="0.875rem" aria-hidden="true" className="shrink-0 text-[var(--muted-foreground)]" />}
      triggerClassName={triggerClassName}
      triggerData={{ "data-lorebook-list-trigger": "" }}
      ariaLabel={ariaLabel}
      removeLabel={(name) => t("ui.chat.roleplaysetupwizard.removeLorebook", { name })}
      keepMissing={keepMissing}
      disabled={disabled}
      searchLabel={t("ui.chat.roleplaysetupwizard.searchLorebooks")}
      emptyLabel={t("ui.panels.lorebookspanel.noLorebooksYet")}
      noMatchesLabel={t("ui.lorebooks.linkedresourcepicker.noMatches")}
    />
  );
  if (!onApplySet) return field;
  return (
    <div className="space-y-2">
      <LorebookSetPicker
        lorebooks={lorebooks}
        selectedIds={selectedIds}
        onApply={onApplySet}
        triggerClassName={triggerClassName}
        disabled={disabled}
      />
      {field}
    </div>
  );
}
