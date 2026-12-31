// Character Picker List — the searchable list inside CharacterSelect. `kind="persona"`
// lists personas (plus the opt-in "Play as a character" section); `kind="character"`
// lists characters. With `multiple`, rows toggle and the picked ones show as pills on top.
// The shell (popover, sheet, inline tab) belongs to the caller.
// ──────────────────────────────────────────────
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { avatarInitial } from "../../lib/avatar-initial";
import { Ban, Link2, Plus, UserPlus, Users, X } from "lucide-react";
import { useEngineTranslation as useUiTranslation } from "../../localization/use-engine-translation";
import { includesTextForMatch, type CharacterGroup, type Persona } from "@marinara-engine/shared";
import {
  useCharacterDescriptionMatches,
  useCharacterGroups,
  useCharacterListRows,
  usePersonaGroups,
  usePersonas,
} from "../../hooks/use-characters";
import { useUIStore } from "../../stores/ui.store";
import { PanelVirtualList } from "../panels/PanelVirtualList";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { characterMatchesSearch, getCharacterTitle, parseCharacterDisplayData } from "../../lib/character-display";
import {
  FolderLabel,
  FolderToggle,
  PickerDivider,
  PickerFolder,
  pickerFolderContents,
  pickerFoldersToOpen,
  PickerSearch,
  PickerSelectedPills,
  PickRow,
  UNGROUPED_FOLDER_MIN,
  usePickerKeyboard,
} from "../ui/PickerParts";
import { folderTree, folderTreeRows } from "../../lib/folder-tree";
import {
  buildCharacterIdentityGroups,
  UNGROUPED_CHARACTER_GROUP_ID,
  type CharacterIdentityChoice,
} from "../../lib/character-identity-groups";
import { avatarPreviewSrc } from "../../lib/avatar-preview";

export type CharacterSelectKind = "persona" | "character";

export type PickerDefaultChoice = {
  label: string;
  subtitle?: string | null;
  picked: boolean;
  onPick: () => void;
  /** The mark in the row's dashed circle; a link by default. */
  icon?: ReactNode;
};

export interface CharacterPickerListProps {
  kind: CharacterSelectKind;
  multiple?: boolean;
  /** Picked persona ids (persona kind). */
  personaIds?: readonly string[];
  /** Picked character ids (character kind, or "Play as a character" in persona kind). */
  characterIds?: readonly string[];
  onPickPersona?: (personaId: string | null) => void;
  onPickCharacter?: (characterId: string) => void;
  /** Single pick: a "None" row on top that calls this. */
  onPickNone?: () => void;
  /** Multi pick: an "Add all" button on each folder row, with the ids it would add. */
  onPickGroup?: (characterIds: string[]) => void;
  /** Persona kind: `true` always offers "Play as a character", `false` never; unset follows the user setting. */
  withCharacters?: boolean;
  /** Rows pause while the caller saves a pick, so fast taps never save from an old list. */
  busy?: boolean;
  /** Ids left out of the list, such as Professor Mari. */
  exclude?: readonly string[];
  /** Character kind: the only ids the list shows, in this order and without folders, such as a chat's characters. */
  only?: readonly string[];
  /**
   * Character kind: a fixed section on top, such as a chat's characters, in this order. Search and `exclude` apply;
   * these ids are left out of the folders below, so no one shows twice.
   */
  pinned?: { label: string; ids: readonly string[] };
  /** Set false for a short list, which needs no search box. */
  searchable?: boolean;
  /** Ids shown greyed out, with the reason as the subtitle. */
  unavailable?: Readonly<Record<string, string>>;
  /** Small mark after a row's name, such as the onboarding badge. */
  badge?: "onboarding" | ((id: string) => ReactNode);
  /**
   * "New character" / "New persona": in an empty library, under the list, and beside Clear search when nothing
   * matches, where it gets the typed words as the new card's name.
   */
  onCreate?: (name?: string) => void;
  /** Buttons shown when the library is empty, in place of `onCreate` (a new chat's ways to get a character). */
  emptyActions?: ReadonlyArray<{ key: string; icon: ReactNode; label: string; run: () => void }>;
  autoFocusSearch?: boolean;
  /** Set false when the caller has a pick the list cannot show, so None is not marked. */
  nonePicked?: boolean;
  /**
   * A row above the list for a choice the caller defines, such as scene setup's "Source persona" (above None) or the
   * picture form's "Me" (a multi-pick row the caller toggles).
   */
  defaultChoice?: PickerDefaultChoice;
  /** Dynamic header rendered between the search bar and pills, receiving currently matching visible IDs. */
  renderHeader?: (visibleIds: string[]) => ReactNode;
  className?: string;
}

const NO_IDS: readonly string[] = [];

type PickerGroup = { id: string; name: string; parentId?: string | null };
type PersonaGroupRow = PickerGroup & { personaIds: string };

// Folders list by name at every level, like before they nested (#10402).
const sortByName = <T extends PickerGroup>(siblings: T[]) => siblings.sort((a, b) => a.name.localeCompare(b.name));

function parseIds(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function Avatar({
  src,
  name,
  crop,
}: {
  src?: string | null;
  name: string;
  crop?: Parameters<typeof getAvatarCropStyle>[0];
}) {
  if (src) {
    return (
      <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full border border-foreground/10">
        <img
          src={avatarPreviewSrc(src, "row")}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
          style={getAvatarCropStyle(crop)}
        />
      </div>
    );
  }
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-foreground/10 bg-foreground/10 text-xs font-semibold text-foreground/45">
      {avatarInitial(name)}
    </div>
  );
}

/** Long lists draw only the rows in view; short ones render in full. */
const VIRTUAL_MIN = 60;
function Capped<T extends { id: string }>({
  items,
  render,
  listKey,
}: {
  items: readonly T[];
  render: (item: T) => ReactNode;
  listKey: string;
}) {
  if (items.length < VIRTUAL_MIN) return <>{items.map(render)}</>;
  return (
    <PanelVirtualList
      asList={false}
      listKey={`character-picker:${listKey}`}
      count={items.length}
      getItemKey={(index) => items[index]!.id}
      renderRow={(index) => render(items[index]!)}
      estimateSize={48}
    />
  );
}

export function CharacterPickerList({
  kind,
  multiple = false,
  personaIds = NO_IDS,
  characterIds = NO_IDS,
  onPickPersona,
  onPickCharacter,
  onPickNone,
  onPickGroup,
  withCharacters,
  busy = false,
  exclude,
  only,
  pinned,
  searchable = true,
  unavailable,
  badge,
  onCreate,
  emptyActions,
  autoFocusSearch = false,
  nonePicked,
  defaultChoice,
  renderHeader,
  className,
}: CharacterPickerListProps) {
  const { t } = useUiTranslation();
  const [search, setSearch] = useState("");
  const query = search.trim();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const isPersona = kind === "persona";
  const showSetting = useUIStore((state) => state.showCharactersInPersonaPickers);
  // Persona kind offers characters only for a single pick, behind the user setting (or when one is in use).
  const offersCharacters =
    !isPersona || (!multiple && withCharacters !== false && (withCharacters || showSetting || characterIds.length > 0));
  const [showCharacters, setShowCharacters] = useState(!isPersona || withCharacters === true || showSetting);

  const personasQuery = usePersonas(isPersona);
  const { data: rawPersonaGroups } = usePersonaGroups();
  const charactersQuery = useCharacterListRows();
  // The list rows carry a short summary only; the server also finds the search in a card's description and notes.
  const deferredQuery = useDeferredValue(query);
  const { data: descriptionMatches } = useCharacterDescriptionMatches(deferredQuery, offersCharacters);
  const { data: rawCharacterGroups } = useCharacterGroups();
  const loading = (isPersona && personasQuery.isLoading) || (offersCharacters && charactersQuery.isLoading);

  const personaSet = useMemo(() => new Set(personaIds), [personaIds]);
  const characterSet = useMemo(() => new Set(characterIds), [characterIds]);
  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // A search opens every folder, so a match is never hidden behind a tap.
  const isOpen = (id: string) => query !== "" || expanded.has(id);

  // Personas
  const personas = useMemo(
    () =>
      ((personasQuery.data ?? []) as Persona[])
        .filter((p) => !exclude?.includes(p.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [personasQuery.data, exclude],
  );
  const visiblePersonas = useMemo(
    () => (query ? personas.filter((p) => includesTextForMatch(`${p.name} ${p.comment ?? ""}`, query)) : personas),
    [personas, query],
  );
  // Persona folders nest (#10402): a folder shows while it or a subfolder holds a listed persona.
  const personaTree = useMemo(
    () => folderTree((rawPersonaGroups ?? []) as PersonaGroupRow[], sortByName),
    [rawPersonaGroups],
  );
  const { personaContents, ungroupedPersonas } = useMemo(() => {
    const byId = new Map(visiblePersonas.map((p) => [p.id, p]));
    const contents = pickerFolderContents(personaTree, (g) =>
      parseIds(g.personaIds)
        .map((id) => byId.get(id))
        .filter((p): p is Persona => Boolean(p)),
    );
    const grouped = new Set([...contents.values()].flatMap(({ own }) => own.map((p) => p.id)));
    return { personaContents: contents, ungroupedPersonas: visiblePersonas.filter((p) => !grouped.has(p.id)) };
  }, [personaTree, visiblePersonas]);

  // Characters
  const allCharacters = useMemo(
    () =>
      ((charactersQuery.data ?? []) as CharacterIdentityChoice[]).filter(
        (c) => !exclude?.includes(c.id) && (!only || only.includes(c.id)),
      ),
    [charactersQuery.data, exclude, only],
  );
  // Character folders nest like persona folders. Each folder's own members come from the shared grouping; a folder
  // with none of its own still shows while a subfolder holds a listed character.
  const characterTree = useMemo(
    () => folderTree((rawCharacterGroups ?? []) as CharacterGroup[], sortByName),
    [rawCharacterGroups],
  );
  const { characterContents, ungroupedGroup, characterCount, visibleCharacterIds, pinnedCharacters } = useMemo(() => {
    const visible = allCharacters.filter((c) => {
      if (!query) return true;
      if (descriptionMatches?.has(c.id)) return true;
      const data = parseCharacterDisplayData(c);
      return characterMatchesSearch(data, query) || includesTextForMatch(data.comment, query);
    });
    const pinnedIds = new Set(pinned?.ids ?? NO_IDS);
    const pinnedVisible = (pinned?.ids ?? NO_IDS).flatMap((id) => visible.filter((c) => c.id === id));
    const groups = buildCharacterIdentityGroups(
      visible.filter((c) => !pinnedIds.has(c.id)),
      (rawCharacterGroups ?? []) as CharacterGroup[],
      t("ui.chat.personapicker.ungrouped"),
    );
    const own = new Map(groups.map((group) => [group.id, group.members]));
    const contents = pickerFolderContents(characterTree, (group) => own.get(group.id) ?? []);
    const ungrouped = groups.find((group) => group.id === UNGROUPED_CHARACTER_GROUP_ID);
    if (ungrouped) contents.set(ungrouped.id, { own: ungrouped.members, all: ungrouped.members });
    return {
      characterContents: contents,
      ungroupedGroup: ungrouped,
      characterCount: pinnedVisible.length + groups.reduce((sum, g) => sum + g.members.length, 0),
      visibleCharacterIds: visible.map((c) => c.id),
      pinnedCharacters: pinnedVisible,
    };
  }, [allCharacters, rawCharacterGroups, characterTree, query, descriptionMatches, t, pinned?.ids]);
  // The folders that show, at every level, "Ungrouped" last.
  const characterFolders = [
    ...folderTreeRows(characterTree)
      .map(({ folder }) => folder)
      .filter((folder) => (characterContents.get(folder.id)?.all.length ?? 0) > 0),
    ...(ungroupedGroup ? [ungroupedGroup] : []),
  ];

  // Open the folder that holds a picked character (and the folders it sits inside), so its check is in sight on open.
  const firstPicked = characterIds[0];
  useEffect(() => {
    if (!firstPicked) return;
    const open = pickerFoldersToOpen(characterTree, characterContents, firstPicked);
    if (open.length === 0 && ungroupedGroup?.members.some((c) => c.id === firstPicked)) open.push(ungroupedGroup.id);
    if (open.length === 0) return;
    if (isPersona) setShowCharacters(true);
    setExpanded((prev) => (open.every((id) => prev.has(id)) ? prev : new Set([...prev, ...open])));
    // Only on open and when the pick changes, not on every search keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstPicked, characterFolders.length > 0]);
  const firstPersona = personaIds[0];
  const hasPersonaFolders = [...personaContents.values()].some((content) => content.all.length > 0);
  useEffect(() => {
    if (!firstPersona) return;
    const open = pickerFoldersToOpen(personaTree, personaContents, firstPersona);
    if (open.length > 0) setExpanded((prev) => (open.every((id) => prev.has(id)) ? prev : new Set([...prev, ...open])));
    // Only on open and when the pick changes, like the character folder above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstPersona, hasPersonaFolders]);

  const onSearchKey = usePickerKeyboard({ listRef, searchRef, listId, query });

  const characterRow = (character: CharacterIdentityChoice, indented: boolean) => {
    const data = parseCharacterDisplayData(character);
    return (
      <PickRow
        key={`character-${character.id}`}
        picked={characterSet.has(character.id)}
        multiple={multiple}
        onClick={() => onPickCharacter?.(character.id)}
        art={<Avatar src={character.avatarPath} name={data.name} crop={data.avatarCrop} />}
        title={data.name}
        subtitle={getCharacterTitle(data) || (isPersona ? t("ui.chat.personapicker.characterSource") : null)}
        badge={
          badge === "onboarding"
            ? character.hasOnboarding && (
                <span
                  role="img"
                  aria-label={t("ui.characters.onboarding.hasOnboarding")}
                  title={t("ui.characters.onboarding.hasOnboarding")}
                  className="shrink-0 text-[var(--primary)]"
                >
                  <UserPlus size="0.75rem" />
                </span>
              )
            : badge?.(character.id)
        }
        indented={indented}
        disabledReason={unavailable?.[character.id]}
        busy={busy}
      />
    );
  };
  const personaRow = (persona: Persona, indented: boolean) => (
    <PickRow
      key={`persona-${persona.id}`}
      picked={personaSet.has(persona.id)}
      multiple={multiple}
      onClick={() => onPickPersona?.(persona.id)}
      art={<Avatar src={persona.avatarPath} name={persona.name} crop={persona.avatarCrop} />}
      title={persona.name || "?"}
      subtitle={persona.comment}
      badge={typeof badge === "function" ? badge(persona.id) : null}
      indented={indented}
      disabledReason={unavailable?.[persona.id]}
      busy={busy}
    />
  );

  const noneRow = ((onPickNone && !multiple) || defaultChoice) && query === "" && (
    <>
      {defaultChoice && (
        <PickRow
          picked={defaultChoice.picked}
          multiple={multiple}
          onClick={defaultChoice.onPick}
          art={
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-foreground/35 text-foreground/40">
              {defaultChoice.icon ?? <Link2 size="0.8rem" />}
            </span>
          }
          title={defaultChoice.label}
          subtitle={defaultChoice.subtitle}
        />
      )}
      {onPickNone && !multiple && (
        <PickRow
          picked={nonePicked ?? (personaIds.length === 0 && characterIds.length === 0)}
          onClick={onPickNone}
          art={
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-foreground/35 text-foreground/40">
              <Ban size="0.8rem" />
            </span>
          }
          title={t("ui.game.gamesurfacecomponent.none")}
          subtitle={isPersona ? t("ui.chat.quickpersonaswitcher.noPersonaSelected") : null}
        />
      )}
      <PickerDivider />
    </>
  );

  // One folder only (often just "Ungrouped") is a flat list, with no extra tap.
  // A single real folder keeps its row, open, when the caller can add a whole folder.
  const groupPickable = (id: string) => multiple && !!onPickGroup && id !== UNGROUPED_CHARACTER_GROUP_ID;
  // Characters in no folder sit loose under the folders; only a long tail of them gets an "Ungrouped" folder.
  const looseCharacters =
    ungroupedGroup && characterFolders.length > 1 && ungroupedGroup.members.length < UNGROUPED_FOLDER_MIN
      ? ungroupedGroup.members
      : [];
  // The sole folder cannot collapse, so its header is a plain label.
  const sole = characterFolders.length === 1;
  // A folder: its subfolders above its own characters; the count and "Add all" cover them too.
  const characterFolder = (group: PickerGroup, nested = false): ReactNode => {
    const content = characterContents.get(group.id);
    if (!content?.all.length) return null;
    const open = sole || isOpen(group.id);
    const addable = groupPickable(group.id)
      ? content.all.filter((c) => !characterSet.has(c.id) && !unavailable?.[c.id]).map((c) => c.id)
      : [];
    return (
      <PickerFolder
        key={group.id}
        header={
          sole ? (
            <FolderLabel label={group.name} count={content.all.length} />
          ) : (
            <FolderToggle open={open} onClick={() => toggle(group.id)} label={group.name} count={content.all.length} />
          )
        }
        addable={addable}
        onAdd={onPickGroup}
        busy={busy}
        open={open}
        nested={nested}
      >
        {characterTree.childrenOf(group.id).map((child) => characterFolder(child, true))}
        <Capped listKey={`${listId}:${group.id}`} items={content.own} render={(c) => characterRow(c, true)} />
      </PickerFolder>
    );
  };
  // A scoped list (a chat's characters) is short and has its own order: flat, no folders.
  const onlyRows = only
    ? only.flatMap((id) => {
        const character = allCharacters.find((c) => c.id === id);
        return character && visibleCharacterIds.includes(id) ? [character] : [];
      })
    : null;
  const characterList = onlyRows ? (
    <>{onlyRows.map((c) => characterRow(c, false))}</>
  ) : sole && !groupPickable(characterFolders[0]!.id) ? (
    <Capped
      listKey={`${listId}:single`}
      items={characterContents.get(characterFolders[0]!.id)?.all ?? []}
      render={(c) => characterRow(c, false)}
    />
  ) : (
    <>
      {characterTree.roots.map((group) => characterFolder(group))}
      {ungroupedGroup && looseCharacters.length === 0 && characterFolder(ungroupedGroup)}
      {looseCharacters.map((c) => characterRow(c, false))}
    </>
  );
  // The caller's pinned characters sit in a fixed section above the rest.
  const pinnedSection = pinned && pinnedCharacters.length > 0 && (
    <PickerFolder header={<FolderLabel label={pinned.label} count={pinnedCharacters.length} />} addable={NO_IDS} open>
      {pinnedCharacters.map((c) => characterRow(c, true))}
    </PickerFolder>
  );

  // A persona folder: its subfolders above its own personas, like the character folders.
  const personaFolder = (group: PickerGroup, nested = false): ReactNode => {
    const content = personaContents.get(group.id);
    if (!content?.all.length) return null;
    const open = isOpen(group.id);
    return (
      <PickerFolder
        key={group.id}
        header={
          <FolderToggle open={open} onClick={() => toggle(group.id)} label={group.name} count={content.all.length} />
        }
        addable={NO_IDS}
        open={open}
        nested={nested}
      >
        {personaTree.childrenOf(group.id).map((child) => personaFolder(child, true))}
        {content.own.map((p) => personaRow(p, true))}
      </PickerFolder>
    );
  };

  const libraryEmpty =
    !loading &&
    (isPersona
      ? personas.length === 0 && (!offersCharacters || allCharacters.length === 0)
      : allCharacters.length === 0);
  const nothingMatches =
    !loading &&
    !libraryEmpty &&
    query !== "" &&
    visiblePersonas.length === 0 &&
    (!offersCharacters || characterCount === 0);

  // Links to a deleted card stay as a removable pill instead of vanishing.
  const deleted = (ids: readonly string[], cards: Array<{ id: string }> | undefined) =>
    cards
      ? ids
          .filter((id) => !exclude?.includes(id) && !cards.some((card) => card.id === id))
          .map((id) => ({ id, name: t("ui.characterselect.deleted"), src: null }))
      : [];
  const picked = multiple
    ? isPersona
      ? [
          ...personas.filter((p) => personaSet.has(p.id)).map((p) => ({ id: p.id, name: p.name, src: p.avatarPath })),
          ...deleted(personaIds, personasQuery.data as Array<{ id: string }> | undefined),
        ]
      : [
          ...allCharacters
            .filter((c) => characterSet.has(c.id))
            .map((c) => ({ id: c.id, name: parseCharacterDisplayData(c).name, src: c.avatarPath })),
          ...deleted(characterIds, charactersQuery.data as Array<{ id: string }> | undefined),
        ]
    : [];

  const searchLabel = t(
    !isPersona
      ? "ui.chat.chatsettingsdrawer.searchCharacters"
      : offersCharacters
        ? "ui.characterselect.searchPersonasAndCharacters"
        : "ui.characterselect.searchPersonas",
  );

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      {searchable && (
        <PickerSearch
          inputRef={searchRef}
          listId={listId}
          label={searchLabel}
          value={search}
          onChange={setSearch}
          onKeyDown={onSearchKey}
          autoFocus={autoFocusSearch}
        />
      )}

      {renderHeader?.(isPersona ? visiblePersonas.map((p) => p.id) : visibleCharacterIds)}

      {/* A multiple pick keeps the row's room from the start, so the first pick doesn't push the list down under the
          pointer and the next tap land on another row (QC panel 6, p11-12). */}
      {multiple && picked.length === 0 && (
        <div className="flex min-h-11 shrink-0 items-center px-3 py-2 text-[0.6875rem] text-foreground/45 max-sm:min-h-[3.25rem]">
          {t(isPersona ? "ui.characterselect.noPersonaPicked" : "ui.characterselect.noCharacterPicked")}
        </div>
      )}

      <PickerSelectedPills
        disabled={busy}
        pills={picked.map((item) => ({
          id: item.id,
          label: item.name,
          leading: item.src ? (
            <img src={item.src} alt="" className="h-5 w-5 rounded-full object-cover" />
          ) : (
            <span className="h-5 w-5 rounded-full bg-foreground/15" />
          ),
          removeLabel: t("ui.characterselect.remove", { name: item.name }),
          onRemove: () => (isPersona ? onPickPersona?.(item.id) : onPickCharacter?.(item.id)),
        }))}
      />

      <div
        ref={listRef}
        id={listId}
        aria-busy={busy || undefined}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain p-1",
          searchable && "mt-2 border-t border-foreground/10",
        )}
      >
        {loading ? (
          [70, 55, 80].map((width) => (
            <div key={width} className="flex items-center gap-2.5 px-2 py-1.5" aria-hidden="true">
              <span className="h-8 w-8 shrink-0 rounded-full bg-foreground/[0.06]" />
              <span className="flex flex-1 flex-col gap-1.5">
                <span className="h-2.5 rounded bg-foreground/[0.06]" style={{ width: `${width}%` }} />
                <span className="h-2 rounded bg-foreground/[0.06]" style={{ width: `${width - 25}%` }} />
              </span>
            </div>
          ))
        ) : libraryEmpty ? (
          <>
            {/* None and a caller's own choice stay pickable when the library is empty. */}
            {noneRow}
            <div className="flex flex-col items-center gap-2 px-5 py-8 text-center text-xs text-foreground/55">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-foreground/[0.06]">
                <UserPlus size="1.125rem" />
              </span>
              {t(isPersona ? "ui.characterselect.noPersonasYet" : "ui.characterselect.noCharactersYet")}
              {/* What a persona is, for someone who has never made one (QC Dec 6, p1-06). */}
              {isPersona ? <span className="max-w-[15rem]">{t("ui.characterselect.personaExplain")}</span> : null}
              {emptyActions ? (
                <div className="mt-1 flex w-full max-w-[15rem] flex-col gap-1.5">
                  {emptyActions.map((action) => (
                    <button
                      key={action.key}
                      type="button"
                      onClick={action.run}
                      className="inline-flex h-9 w-full items-center gap-2 rounded-lg border border-foreground/20 px-3 text-left text-xs text-foreground hover:bg-foreground/[0.06] max-sm:h-11 max-sm:text-sm"
                    >
                      {action.icon}
                      {action.label}
                    </button>
                  ))}
                </div>
              ) : (
                onCreate && (
                  <button
                    type="button"
                    onClick={() => onCreate()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-foreground/20 px-3 text-xs text-foreground hover:bg-foreground/[0.06]"
                  >
                    <Plus size="0.875rem" />
                    {t(isPersona ? "ui.characterselect.newPersona" : "ui.characterselect.newCharacter")}
                  </button>
                )
              )}
            </div>
          </>
        ) : nothingMatches ? (
          <div className="flex flex-col items-center gap-2 px-5 py-8 text-center text-xs text-foreground/55">
            {t("ui.characterselect.noMatch", { query })}
            {/* Not there yet: make it, named as typed (QC panel 6, p11-11). */}
            {onCreate && (
              <button
                type="button"
                onClick={() => onCreate(query.trim())}
                className="inline-flex h-9 max-w-full items-center gap-1.5 rounded-lg border border-foreground/20 px-3 text-xs text-foreground hover:bg-foreground/[0.06]"
              >
                <Plus size="0.875rem" className="shrink-0" />
                <span className="truncate">
                  {isPersona
                    ? t("ui.characterselect.newPersona")
                    : t("ui.characterselect.newCharacterNamed", { name: query.trim() })}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSearch("")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-foreground/20 px-3 text-xs text-foreground hover:bg-foreground/[0.06]"
            >
              <X size="0.875rem" />
              {t("ui.characterselect.clearSearch")}
            </button>
          </div>
        ) : isPersona ? (
          <>
            {noneRow}
            {personaTree.roots.map((group) => personaFolder(group))}
            <Capped listKey={`${listId}:ungrouped`} items={ungroupedPersonas} render={(p) => personaRow(p, false)} />
            {/* Making one is part of picking one: the picker was a dead end for someone without the persona they
                wanted (QC panel Dec 1, p1-01). */}
            {onCreate && !multiple && query === "" && (
              <PickRow
                picked={false}
                onClick={() => onCreate()}
                art={
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-foreground/35 text-foreground/40">
                    <Plus size="0.8rem" />
                  </span>
                }
                title={t("ui.characterselect.newPersona")}
              />
            )}
            {offersCharacters && characterCount > 0 && (
              <>
                <FolderToggle
                  open={showCharacters || query !== ""}
                  onClick={() => setShowCharacters((value) => !value)}
                  label={t("ui.chat.personapicker.playAsCharacter")}
                  count={characterCount}
                  icon={<Users size="0.875rem" className="shrink-0 text-foreground/45" />}
                />
                {(showCharacters || query !== "") && <div className="pl-2">{characterList}</div>}
              </>
            )}
          </>
        ) : (
          <>
            {noneRow}
            {pinnedSection}
            {characterList}
            {/* Making one stays a choice once the library has some (QC panel 6, p11-11: it was only in an empty one). */}
            {onCreate && query === "" && (
              <PickRow
                picked={false}
                onClick={() => onCreate()}
                art={
                  <>
                    {/* In a pick-several list the + sits in the avatar column, past the checkboxes' column. */}
                    {multiple ? <span aria-hidden="true" className="h-[1.125rem] w-[1.125rem] shrink-0" /> : null}
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-foreground/35 text-foreground/40">
                      <Plus size="0.8rem" />
                    </span>
                  </>
                }
                title={t("ui.characterselect.newCharacter")}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
