// ──────────────────────────────────────────────
// UI overhaul: Characters / Personas landing page (portrait gallery)
//
// Title with Import and New, one toolbar row (search, tags and favorites, sort),
// then a grid of portraits with the token count, name and tags. Clicking a
// portrait opens its editor; the tag selector beside search filters the list.
// ──────────────────────────────────────────────
import { ToolbarSelect } from "./ToolbarSelect";
import { LibraryImportStrip } from "../layout/ModalRenderer";
import { DelayedFallback } from "../ui/DelayedFallback";
import { cardArt } from "../../lib/placeholder-art";
import { personaPaint } from "../../lib/persona-paint";
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { normalizeTextForMatch, type CharacterCatalogTagCounts } from "@marinara-engine/shared";
import { toast } from "sonner";
import {
  CheckSquare,
  Copy,
  Trash2,
  Upload,
  MessageCircle,
  Plus,
  Download,
  Globe,
  Grid2x2,
  Grid3x3,
  Square,
  BookOpen,
  List,
  Star,
  StarOff,
} from "lucide-react";
import { plainTextPreview } from "../../lib/plain-text-preview";
import { formatRelativeContact } from "../../lib/relative-time";
import { LibrarySearch, LibraryToolbar, ViewSwitch } from "./LibraryTables";
import {
  LibraryHeadActions,
  browseHeadAction,
  folderHeadAction,
  importHeadAction,
  newHeadPrimary,
  selectHeadAction,
} from "./HeadActions";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { avatarInitial } from "../../lib/avatar-initial";
import { cn } from "../../lib/utils";
import { useOverhaulMobile, useOverhaulStore, type GalleryCardSize } from "../../stores/overhaul.store";
import { AvatarImage } from "../characters/AvatarImage";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useCardExport } from "../characters/CardExportDialog";
import { useLibraryOrder } from "../../hooks/use-library-order";
import {
  useBulkEditCharacterTags,
  useDeleteCharacter,
  useDeletePersona,
  useDuplicateCharacter,
  useDuplicatePersona,
  useUpdatePersona,
} from "../../hooks/use-characters";
import {
  KitBulkBar,
  KitCheck,
  KitFolderCrumb,
  KitFolderHead,
  KitFolderTile,
  KitFolderViewToggle,
  KitMoreButton,
  bulkTagsAction,
  folderActions,
  groupByFolder,
  useOpenFolder,
  kitDelete,
  kitExport,
  kitToggleTag,
  moveInCardGrid,
  moveToFolderAction,
  saveTagsEach,
  useCardFolders,
  useKitFolderDrag,
  useKitMenu,
  useKitRowDrag,
  useKitSelection,
  useLibraryFolderView,
  useSuppressClick,
  toastDuplicated,
  type KitAction,
} from "./LibraryKit";
import { TagFilter, UNTAGGED, countItemTags, matchesPickedTags } from "./TagFilter";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { sortItemsByTokens } from "../../lib/panel-sort";
import { useUIStore } from "../../stores/ui.store";
import { UwLayout, UwPanel, UwPanelHint, UwShowPanel, useUwPanelOn } from "./ultrawide/UwPanel";
import { useUwHoverPick, uwStep } from "./ultrawide/uw-select";
import { CharacterDetail, PersonaDetail, type UwCardSummary } from "./ultrawide/LibraryDetailPanels";

/** A cropped avatar's crop is square, but the picture boxes here are not (portrait cards, list thumbnails), and the
 *  crop style maps the crop onto the whole box. A square that covers the box keeps the picture's shape. */
function CropCover({ square, children }: { square?: boolean; children: ReactNode }) {
  if (!square) return <>{children}</>;
  return (
    <span className="ov-crop-cover">
      <span className="ov-crop-cover__square">{children}</span>
    </span>
  );
}

export type GalleryCard = {
  id: string;
  name: string;
  /** Other names (nameAliases); search finds a card by them too. */
  aliases?: string[];
  /** Characters: description, summary and Creator's Notes, already normalized (normalizeTextForMatch); searched too. */
  descriptionText?: string;
  avatarPath: string | null;
  avatarStyle?: CSSProperties;
  /** The avatar has a (square) crop: show it covering the picture box instead of stretched to the box's shape. */
  avatarSquareCrop?: boolean;
  tags: string[];
  /** Characters: Creator's Notes (never sent to the model), previewed as plain text under the name. */
  notes?: string;
  /** Characters: the card carries an embedded lorebook. */
  hasLorebook?: boolean;
  tokens: string;
  /** Estimated tokens, for the size sorts. */
  tokenEstimate?: number;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  /** Personas: the name colour (Colors tab), which paints the card when it has no picture. */
  color?: string;
};

/** The search box, tag selector and Favorites, reported so the owner can ask the server for every match. */
export type GalleryFilters = { search: string; tags: string[]; favoritesOnly: boolean };
export const EMPTY_GALLERY_FILTERS: GalleryFilters = { search: "", tags: [], favoritesOnly: false };

/**
 * The search box's match: a name, other name, tag or (characters) the description text contains it ("tag:" searches
 * tags only). Case and character width are ignored, the same as the server's search, so loaded and unloaded cards
 * agree.
 */
export function matchesGallerySearch(
  card: Pick<GalleryCard, "name" | "aliases" | "tags" | "descriptionText">,
  search: string,
) {
  const needle = normalizeTextForMatch(search);
  if (!needle) return true;
  const tags = card.tags.map(normalizeTextForMatch);
  if (needle.startsWith("tag:")) {
    const tagQuery = needle.slice(4).trim();
    return tags.some((tag) => tag.includes(tagQuery));
  }
  return (
    [card.name, ...(card.aliases ?? [])].some((name) => normalizeTextForMatch(name).includes(needle)) ||
    tags.some((tag) => tag.includes(needle)) ||
    !!card.descriptionText?.includes(needle)
  );
}

// "Recently edited" is a sort, as on Lorebooks and Presets, not a filter (audit C16). Favorites is the first
// choice in the Tags filter, so the header keeps one line of buttons.
type SortKey = "name-asc" | "name-desc" | "recent" | "newest" | "oldest" | "tokens-desc" | "tokens-asc" | "custom";
/** Sorts the server can apply when it loads the cards, so a large library loads the newest (or largest) first. */
const SERVER_SORTS = new Set<string>(["name-asc", "name-desc", "newest", "oldest", "tokens-desc", "tokens-asc"]);

/**
 * A card without a picture: a persona's own name colour when it has one, else a stable gradient from its id (a theme
 * can replace that with --mari-card-art-placeholder). Chat messages and Chat settings paint a persona the same way
 * (lib/persona-paint.ts), so a persona keeps one colour everywhere.
 */
function cardPlaceholder(card: GalleryCard) {
  return card.color?.trim()
    ? personaPaint({ id: card.id, nameColor: card.color })
    : `var(--mari-card-art-placeholder, ${cardArt(card.id)})`;
}

/** The card-size switch: pictures matter for telling characters apart, so the grid scales instead of becoming a list. */
const GALLERY_SIZES: { id: GalleryCardSize; title: string; icon: typeof Square; iconSize: number }[] = [
  { id: "small", title: "Small cards", icon: Grid3x3, iconSize: 14 },
  { id: "medium", title: "Medium cards", icon: Grid2x2, iconSize: 14 },
  { id: "large", title: "Large cards", icon: Square, iconSize: 13 },
];

export function CardGallery({
  kind,
  title,
  cards,
  loading,
  hasMore,
  onLoadMore,
  onLoadAll,
  loadingMore,
  onOpen,
  onChat,
  onNew,
  onImport,
  onBrowse,
  extraHeader,
  serverSort,
  onServerSort,
  onFiltersChange,
  libraryTagCounts,
  loadAllWhenFiltering = false,
  onToggleFavorite,
}: {
  kind: "characters" | "personas";
  title: string;
  cards: GalleryCard[];
  loading: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  /** Keep loading until every card is in. */
  onLoadAll?: () => Promise<void>;
  loadingMore?: boolean;
  onOpen: (id: string) => void;
  onChat?: (id: string) => void;
  onNew: () => void;
  onImport: () => void;
  /** Characters: open the online card browser (ChubAI and others). */
  onBrowse?: () => void;
  extraHeader?: ReactNode;
  /** The sort the cards load in (saved); the page starts on it. */
  serverSort?: string;
  /** Load the cards in this order (only the sorts the server knows). */
  onServerSort?: (sort: string) => void;
  /** Search, tags and Favorites as they change, so the owner can load every match instead of the loaded pages. */
  onFiltersChange?: (filters: GalleryFilters) => void;
  /** Tag counts over the whole library (the tag selector then lists tags of cards not loaded yet). */
  libraryTagCounts?: CharacterCatalogTagCounts;
  /** The owner filters only loaded cards: load every page as soon as a search or filter is on. */
  loadAllWhenFiltering?: boolean;
  /** Characters: Add to / Remove from favorites in a card's ⋯ menu. */
  onToggleFavorite?: (id: string, favorite: boolean) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const cardSize = useOverhaulStore((state) => state.galleryCardSize);
  const setCardSize = useOverhaulStore((state) => state.setGalleryCardSize);
  // List or picture grid (shared by Characters and Personas, like the card size).
  const listView = useOverhaulStore((state) => state.galleryListView);
  const setListView = useOverhaulStore((state) => state.setGalleryListView);
  const [loadingAll, setLoadingAll] = useState(false);
  const [search, setSearch] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const mobile = useOverhaulMobile();
  // The tag selector beside search (several tags narrow to cards with all of them).
  const [pickedTags, setPickedTags] = useState<string[]>([]);
  const loadedTagCounts = useMemo(() => countItemTags(cards), [cards]);
  const tagCounts = libraryTagCounts ?? loadedTagCounts;
  const libraryTagNames = useMemo(() => tagCounts.tags.map((entry) => entry.tag), [tagCounts]);
  const loadedFavoriteCount = useMemo(() => cards.filter((card) => card.favorite).length, [cards]);
  const favoriteCount = libraryTagCounts?.favorites ?? loadedFavoriteCount;
  // Report the filters so a search reaches cards beyond the loaded pages (no "Load all" needed to find one).
  const reportFilters = useRef(onFiltersChange);
  reportFilters.current = onFiltersChange;
  useEffect(() => {
    reportFilters.current?.({ search, tags: pickedTags, favoritesOnly });
  }, [search, pickedTags, favoritesOnly]);
  const [baseSort, setBaseSort] = useState<SortKey>(() =>
    serverSort && SERVER_SORTS.has(serverSort) ? (serverSort as SortKey) : "name-asc",
  );
  const singular = kind === "characters" ? "character" : "persona";
  // My order: drag cards into your own order (shared with the classic panel's manual order).
  const order = useLibraryOrder(singular);
  const sort: SortKey = order.active ? "custom" : baseSort;
  const setSort = (next: SortKey) => {
    if (next === "custom") order.setActive(true);
    else {
      if (order.active) order.setActive(false);
      setBaseSort(next);
      // Pages load from the server in this order, so Newest shows the newest cards even before "Load more".
      if (SERVER_SORTS.has(next) && next !== serverSort) onServerSort?.(next);
    }
  };

  const visible = useMemo(() => {
    let list = cards.filter((card) => {
      if (favoritesOnly && !card.favorite) return false;
      if (!matchesPickedTags(card.tags, pickedTags)) return false;
      return matchesGallerySearch(card, search);
    });
    list = [...list];
    switch (sort) {
      case "recent":
        return list.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
      case "custom":
        return order.orderItems(list.sort((a, b) => a.name.localeCompare(b.name)));
      case "name-desc":
        return list.sort((a, b) => b.name.localeCompare(a.name));
      case "newest":
        return list.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
      case "oldest":
        return list.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
      case "tokens-desc":
      case "tokens-asc":
        return sortItemsByTokens(
          list,
          sort,
          (card) => card.tokenEstimate,
          (card) => card.name,
        );
      default:
        return list.sort((a, b) => a.name.localeCompare(b.name));
    }
  }, [cards, order, pickedTags, favoritesOnly, search, sort]);

  // ── Select, ⋯ menus, folders and dragging (like the Lorebooks and Presets pages) ──
  const isCharacters = kind === "characters";
  const nounPlural = localize(isCharacters ? "characters" : "personas");
  const selection = useKitSelection(visible.map((card) => card.id));
  const menu = useKitMenu();
  const folders = useCardFolders(kind, localize(isCharacters ? "Characters" : "Personas"));
  // Folders, or every card together (so Newest or Recent reaches across folders).
  const folderView = useLibraryFolderView(kind);
  const suppress = useSuppressClick();
  const duplicateCharacter = useDuplicateCharacter();
  const duplicatePersona = useDuplicatePersona();
  const deleteCharacter = useDeleteCharacter();
  const deletePersona = useDeletePersona();
  const bulkEditCharacterTags = useBulkEditCharacterTags();
  const updatePersona = useUpdatePersona();
  const filtering = !!search.trim() || favoritesOnly || pickedTags.length > 0 || sort === "recent";
  // Searching or filtering looks inside every folder; otherwise the Folders view lists folders closed.
  const searching = !!search.trim() || favoritesOnly || pickedTags.length > 0;
  const opened = useOpenFolder(folders);
  // Folders drag into folders (nested folders): a hold without moving opens the folder's menu.
  const folderDrag = useKitFolderDrag(folders, (folder, element) => {
    const rect = element.getBoundingClientRect();
    menu.open(folder.name, folderActions(folders, folder), { x: rect.left, y: rect.bottom });
  });
  // Owners that filter only loaded cards (Personas) load the rest as soon as a filter is on.
  // One try per filter: a load that stops early (a page failed) leaves `hasMore` on, and retrying at once would keep
  // asking a failing server in a loop. Changing the search or filters tries again; so does Load all.
  const autoLoadTriedFor = useRef<string | null>(null);
  const filterKey = `${search.trim()}\u0000${favoritesOnly}\u0000${pickedTags.join("\u0001")}`;
  useEffect(() => {
    if (!loadAllWhenFiltering || !searching || !hasMore || loadingAll || !onLoadAll) return;
    if (autoLoadTriedFor.current === filterKey) return;
    autoLoadTriedFor.current = filterKey;
    setLoadingAll(true);
    void onLoadAll()
      .catch(() => {})
      .finally(() => setLoadingAll(false));
  }, [filterKey, hasMore, loadAllWhenFiltering, loadingAll, onLoadAll, searching]);
  const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const exportBase = isCharacters ? "/characters" : "/characters/personas";
  const cardExport = useCardExport(isCharacters ? "character" : "persona");
  const removeMany = async (ids: string[], names?: string) => {
    const failed = await kitDelete(
      ids,
      (id) => (isCharacters ? deleteCharacter.mutateAsync(id) : deletePersona.mutateAsync(id)),
      { noun: nounPlural, localize, names, trash: isCharacters ? "character" : "persona" },
    );
    if (failed) selection.set(new Set(failed));
    if (failed && !failed.length) selection.stop();
  };
  const cardActions = (card: GalleryCard): KitAction[] => [
    {
      key: "dup",
      label: "Duplicate",
      icon: <Copy size={14} />,
      onSelect: () =>
        void (isCharacters ? duplicateCharacter.mutateAsync(card.id) : duplicatePersona.mutateAsync(card.id)).then(
          (copy) => {
            const copyId = (copy as { id?: unknown } | null)?.id;
            toastDuplicated(card.name, typeof copyId === "string" ? () => onOpen(copyId) : null);
          },
          (error: unknown) => toast.error(error instanceof Error ? error.message : localize("Couldn't duplicate")),
        ),
    },
    moveToFolderAction(folders, () => [card.id], folders.folderOf(card.id)),
    // Tags › edits this card's tags (each library tag ticks on or off, "New tag…" adds one), like the bulk menu;
    // the toolbar's Tags selector is where the library is filtered (Nov 30 panel p3-10).
    ...bulkTagsAction(libraryTagNames, [card.tags], (tag, add) => toggleTagOn([card.id], tag, add)),
    ...(isCharacters && onToggleFavorite
      ? [
          {
            key: "fav",
            label: card.favorite ? "Remove from favorites" : "Add to favorites",
            icon: card.favorite ? <StarOff size={14} /> : <Star size={14} />,
            onSelect: () => onToggleFavorite(card.id, !card.favorite),
          } satisfies KitAction,
        ]
      : []),
    {
      key: "export",
      label: "Export",
      icon: <Upload size={14} />,
      // The same format window as the editor's Export (Native / Compatible JSON / PNG), not a Native-only file (#9).
      onSelect: () => cardExport.open(card.id),
    },
    { key: "select", label: "Select", icon: <CheckSquare size={14} />, onSelect: () => selection.start(card.id) },
    {
      key: "delete",
      label: "Delete",
      icon: <Trash2 size={14} />,
      danger: true,
      onSelect: () => void removeMany([card.id], `"${card.name}"`),
    },
  ];
  const tagsOf = (id: string) => byId.get(id)?.tags ?? [];
  const toggleTag = (tag: string, add: boolean) => toggleTagOn(selection.list, tag, add);
  const toggleTagOn = (ids: string[], tag: string, add: boolean) =>
    void kitToggleTag(ids, tag, add, tagsOf, async (changes) => {
      if (!isCharacters) return saveTagsEach(changes, (id, tags) => updatePersona.mutateAsync({ id, tags }));
      // Characters save through the bulk tag call, which versions each card like the classic library did.
      const result = await bulkEditCharacterTags.mutateAsync({
        ids: changes.map((change) => change.id),
        ...(add ? { add: [tag] } : { remove: [tag] }),
      });
      return result.failedIds;
    });
  const bulkActions: KitAction[] = [
    moveToFolderAction(folders, () => selection.list, null),
    ...bulkTagsAction(libraryTagNames, selection.list.map(tagsOf), toggleTag),
    {
      key: "export",
      // Several cards download as one Marinara zip; the label says so, since one card's Export offers formats (#9).
      label: localizeUi("ui.overhaul.card.exportMarinaraZip"),
      icon: <Upload size={14} />,
      onSelect: () =>
        void kitExport(
          `${exportBase}/export-bulk`,
          selection.list,
          isCharacters ? "marinara-characters.zip" : "marinara-personas.zip",
          localize,
        ),
    },
    {
      key: "delete",
      label: "Delete",
      icon: <Trash2 size={14} />,
      danger: true,
      onSelect: () => void removeMany(selection.list),
    },
  ];
  const bindDrag = useKitRowDrag({
    kind: singular,
    reorder: (ids, target, edge, visibleIds) => order.reorder(ids, target, edge, visibleIds),
    folders,
    selection,
    suppress,
    onHold: (id) => {
      const card = byId.get(id);
      if (card) menu.open(card.name, cardActions(card), { x: 0, y: 0 });
    },
  });
  // Ultrawide: with the side panel showing, the panel shows the card the mouse rests on or the keyboard moves to; a
  // click or Enter opens the card, as on every other screen (ultrawide/uw-select.ts).
  const uwPageKey = `library-${kind}`;
  const uwOn = useUwPanelOn(uwPageKey);
  const [picked, setPicked] = useState<string | null>(null);
  const activate = (card: GalleryCard, event?: { shiftKey: boolean }) => {
    if (suppress.blocked()) return;
    if (selection.on) selection.toggle(card.id, event?.shiftKey === true);
    else onOpen(card.id);
  };
  const hoverPick = useUwHoverPick(uwOn && !selection.on, setPicked);
  /** The arrow keys move focus between cards; with the panel showing, the card they land on is picked. */
  const pickOnKeyboardFocus = (card: GalleryCard) => (event: FocusEvent<HTMLElement>) => {
    if (uwOn && !selection.on && event.currentTarget.matches(":focus-visible")) setPicked(card.id);
  };
  const uwPicked = uwOn && !selection.on ? picked : null;
  const openFolder = folderView.flat ? null : opened.open;
  const grouped = groupByFolder(visible, folderView.flat ? null : folders, searching || filtering);
  // Nested folders (#10402): the Folders view shows the top-level folders; an open folder shows its own subfolders
  // above its cards. A search lists every folder with a match, in tree order, stepped in by depth.
  const groups = openFolder ? [] : searching ? grouped.groups : grouped.groups.filter((group) => group.depth === 0);
  const loose = openFolder ? ([] as GalleryCard[]) : grouped.loose;
  const childGroups = openFolder ? grouped.groups.filter((group) => group.folder.parentId === openFolder.id) : [];
  const openRows = openFolder
    ? (() => {
        const ids = new Set(openFolder.itemIds);
        return visible.filter((card) => ids.has(card.id));
      })()
    : [];

  // Creator's Notes as a few plain-text lines (HTML, Markdown and images dropped; shown as text, never markup).
  const notesById = useMemo(() => new Map(cards.map((card) => [card.id, plainTextPreview(card.notes)])), [cards]);
  const notesPreview = (card: GalleryCard) => notesById.get(card.id) ?? "";
  // Hovering the name shows the full name and every tag (the tags left the card itself).
  const tagTooltip = (card: GalleryCard) =>
    card.tags.length ? `${card.name}\n${card.tags.map((tag) => `#${tag}`).join(" ")}` : card.name;
  const lorebookLabel = localize("Has an embedded lorebook");
  const lorebookMark = (
    <span className="ov-card__book" title={lorebookLabel} data-mari-part="card-lorebook">
      <BookOpen size={14} aria-hidden="true" />
      <span className="sr-only">{lorebookLabel}</span>
    </span>
  );

  // Favourites carry a small star by the name on cards and rows, not only behind the Favorites filter (p3-17b).
  const favoriteLabel = localize("Favorite");
  const favoriteMark = (
    <span className="ov-card__fav" title={favoriteLabel} data-mari-part="card-favorite">
      <Star size={13} fill="currentColor" aria-hidden="true" />
      <span className="sr-only">{favoriteLabel}</span>
    </span>
  );

  // A member's picture (or its initial on the placeholder) for a folder tile's 2 × 2 peek.
  const renderPeek = (card: GalleryCard) =>
    card.avatarPath ? (
      <CropCover square={card.avatarSquareCrop}>
        <AvatarImage
          src={avatarPreviewSrc(card.avatarPath, "card")}
          alt=""
          iconSize="1rem"
          className="h-full w-full object-cover"
          style={card.avatarStyle}
          loading="lazy"
        />
      </CropCover>
    ) : (
      <span className="ov-folder-tile__peek-ph" style={{ background: cardPlaceholder(card) }}>
        {avatarInitial(card.name)}
      </span>
    );
  const renderCard = (card: GalleryCard, folderId: string | null) => (
    <div
      key={card.id}
      className={cn("ov-card", selection.has(card.id) && "is-selected", uwPicked === card.id && "uw-picked")}
      data-card-library-card={card.id}
      {...bindDrag(card.id, folderId)}
      {...hoverPick(card.id)}
      onContextMenu={(event) => menu.openFromEvent(event, card.name, cardActions(card))}
    >
      {/* The picture and the name open the same card: one Tab stop (the name), and in select mode both say whether
          the card is picked (QC p6-10, p7-17). */}
      <button
        type="button"
        className="ov-card__art"
        tabIndex={-1}
        aria-pressed={selection.on ? selection.has(card.id) : undefined}
        onClick={(event) => activate(card, event)}
        // A card with no picture: --mari-card-art-placeholder (any background) replaces the gradient.
        data-mari-part="card-art"
        data-placeholder={card.avatarPath ? undefined : ""}
        style={card.avatarPath ? undefined : { background: cardPlaceholder(card) }}
        aria-label={card.name}
        data-drag-surface
      >
        {card.avatarPath ? (
          <CropCover square={card.avatarSquareCrop}>
            <AvatarImage
              src={avatarPreviewSrc(card.avatarPath, "card")}
              alt=""
              iconSize="2rem"
              className="h-full w-full object-cover"
              style={card.avatarStyle}
              loading="lazy"
            />
          </CropCover>
        ) : (
          // The name's initial, the same fallback as Home, the Chats list and chat messages (audit C2).
          <span className="ov-card__ph ov-card__initial" aria-hidden="true">
            {avatarInitial(card.name)}
          </span>
        )}
        <span
          className="ov-card__tokens"
          // Says what a token count means, not only the number again (panel p1-04).
          title={localizeUi("ui.overhaul.card.tokensHelp", { count: card.tokens })}
        >
          {card.tokens}
          {/* The unit shows, so the number is not a riddle (QC panel p7-17). */}
          <span className="ov-card__tokens-unit"> {localize(card.tokens === "1" ? "token" : "tokens")}</span>
        </span>
        {selection.on ? (
          <span className="ov-card__check">
            <KitCheck checked={selection.has(card.id)} label={card.name} />
          </span>
        ) : null}
      </button>
      {/* The card itself (its name) comes first in Tab order, then its More and Chat buttons, which float over the
          picture (QC panel 6 p6-10). */}
      <button
        type="button"
        className="ov-card__name"
        aria-pressed={selection.on ? selection.has(card.id) : undefined}
        aria-current={uwPicked === card.id ? "true" : undefined}
        onClick={(event) => activate(card, event)}
        onFocus={pickOnKeyboardFocus(card)}
        title={tagTooltip(card)}
        data-drag-surface
      >
        <span className="ov-card__name-text">{card.name}</span>
        {card.favorite ? favoriteMark : null}
        {card.hasLorebook ? lorebookMark : null}
      </button>
      <KitMoreButton
        className="ov-card__more"
        label={localizeUi("ui.overhaul.cardgallery.moreActionsFor", { name: card.name })}
        onOpen={(event) => menu.openFromEvent(event, card.name, cardActions(card), "button")}
      />
      {onChat ? (
        <button
          type="button"
          className="ov-card__chat"
          onClick={() => onChat(card.id)}
          title={localize("Chat")}
          aria-label={localizeUi("ui.overhaul.cardgallery.chatWith", { name: card.name })}
        >
          <MessageCircle size={14} />
        </button>
      ) : null}
      {isCharacters ? (
        // Characters: the first lines of Creator's Notes; blank notes leave no empty line.
        notesPreview(card) ? (
          // A tap on the notes opens the card as well: the whole card is one target (QC panel 7, p9-19). The name
          // stays its one keyboard stop, so this needs no role of its own.
          <p
            className="ov-card__tags ov-card__notes"
            data-mari-part="card-notes"
            data-drag-surface
            onClick={(event) => activate(card, event)}
          >
            {notesPreview(card)}
          </p>
        ) : null
      ) : (
        <p className="ov-card__tags" data-drag-surface onClick={(event) => activate(card, event)}>
          {card.tags.length ? card.tags.map((tag) => `#${tag}`).join(" ") : localize("Untagged")}
        </p>
      )}
    </div>
  );

  // ── List view: one row per card (picture, name, notes, tags, size, last edit) ──
  const renderRow = (card: GalleryCard, folderId: string | null, inFolder = !!folderId) => (
    <tr
      key={card.id}
      tabIndex={0}
      aria-label={card.name}
      className={cn(
        "ov-cl__row",
        inFolder && "is-in-folder",
        selection.has(card.id) && "is-selected",
        uwPicked === card.id && "uw-picked",
      )}
      aria-current={uwPicked === card.id ? "true" : undefined}
      data-card-library-card={card.id}
      onClick={(event) => activate(card, event)}
      onFocus={pickOnKeyboardFocus(card)}
      {...hoverPick(card.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) activate(card);
        else if (uwOn && event.target === event.currentTarget) stepRow(event);
      }}
      {...bindDrag(card.id, folderId)}
      onContextMenu={(event) => menu.openFromEvent(event, card.name, cardActions(card))}
    >
      {selection.on ? (
        <td className="ov-table__check">
          <KitCheck checked={selection.has(card.id)} label={card.name} />
        </td>
      ) : null}
      <td className="ov-table__lead ov-cl__lead">
        <span
          className="ov-thumb ov-cl__thumb"
          aria-hidden="true"
          style={card.avatarPath ? undefined : { background: cardPlaceholder(card) }}
        >
          {card.avatarPath ? (
            <CropCover square={card.avatarSquareCrop}>
              <AvatarImage
                src={avatarPreviewSrc(card.avatarPath, "card")}
                alt=""
                iconSize="0.875rem"
                className="h-full w-full object-cover"
                style={card.avatarStyle}
                loading="lazy"
              />
            </CropCover>
          ) : (
            <span className="ov-cl__initial">{avatarInitial(card.name)}</span>
          )}
        </span>
      </td>
      <td className="ov-table__name ov-cl__name" title={card.name}>
        <span className="ov-cl__title">
          <span className="ov-cl__name-text">{card.name}</span>
          {card.favorite ? favoriteMark : null}
          {card.hasLorebook ? lorebookMark : null}
        </span>
        {/* Narrow screens keep only this column, so the size and first note line ride under the name. */}
        <span className="ov-cl__sub">
          {[
            `${card.tokens} ${localize("tokens")}`,
            isCharacters ? notesPreview(card).split("\n")[0] : card.tags.map((tag) => `#${tag}`).join(" "),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </td>
      {isCharacters ? (
        <td className="ov-table__desc ov-cl__notes">{notesPreview(card).replace(/\n/g, " ") || "—"}</td>
      ) : null}
      <td className={cn("ov-cl__tags", !isCharacters && "ov-table__desc")} title={card.tags.join(", ") || undefined}>
        <span className="ov-table__clip">{card.tags.length ? card.tags.map((tag) => `#${tag}`).join(" ") : "—"}</span>
      </td>
      <td className="ov-table__num">{card.tokens}</td>
      <td className="ov-cl__updated">{formatRelativeContact(card.updatedAt) ?? "—"}</td>
      <td className="ov-table__more">
        <KitMoreButton
          label={localize("More actions for {{value1}}").replace("{{value1}}", card.name)}
          title={localize("More actions")}
          onOpen={(event) => menu.openFromEvent(event, card.name, cardActions(card), "button")}
        />
      </td>
    </tr>
  );

  // List is the first stop on the card-size switch (one control, so the toolbar keeps one line). A computer has it
  // before the sort as on Lorebooks and Presets; a tablet after the sort, in place of the List / Gallery switch
  // (QC panel 3, p6-21: both groups side by side). Phones hide this switch (two cards a row) and keep List / Gallery.
  const sizeSwitch = (
    <div className="ov-seg ov-gallery__size" role="group" aria-label={localize("View")}>
      <button
        type="button"
        className={cn(listView && "is-on")}
        aria-pressed={listView}
        title={localize("List")}
        aria-label={localize("List")}
        onClick={() => setListView(true)}
      >
        <List size={14} aria-hidden="true" />
      </button>
      {GALLERY_SIZES.map((option) => (
        <button
          key={option.id}
          type="button"
          className={cn(!listView && cardSize === option.id && "is-on")}
          aria-pressed={!listView && cardSize === option.id}
          title={localize(option.title)}
          aria-label={localize(option.title)}
          onClick={() => {
            setCardSize(option.id);
            setListView(false);
          }}
        >
          <option.icon size={option.iconSize} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
  const viewSwitch = <ViewSwitch gallery={!listView} onChange={(gallery) => setListView(!gallery)} />;
  const folderRow = (folder: (typeof groups)[number]["folder"], count: number, open: boolean, depth = 0) => (
    <tr key={`folder:${folder.id}`} className="ov-table__folder">
      <td colSpan={listColumns}>
        <KitFolderHead
          drag={folderDrag}
          folder={folder}
          count={count}
          depth={depth}
          dragKind={singular}
          collapsed={!open}
          mode={open ? "toggle" : "open"}
          onToggle={() => opened.openFolder(folder)}
          onMenu={(event, anchor) => menu.openFromEvent(event, folder.name, folderActions(folders, folder), anchor)}
        />
      </td>
    </tr>
  );
  const listColumns = (selection.on ? 1 : 0) + (isCharacters ? 7 : 6);
  const nothingShown = openRows.length + childGroups.length + groups.length + loose.length === 0;
  // A search with a tag or Favorites filter on says which filters narrowed it, with one button to clear them
  // (the filter button alone was easy to miss: Nov 30 panel p3-12).
  const activeFilterNames = [
    ...(favoritesOnly ? [localize("Favorites")] : []),
    ...pickedTags.map((tag) => (tag === UNTAGGED ? localize("Untagged") : `#${tag}`)),
  ];
  const emptyNote = (
    <div className="ov-list__empty">
      <p>
        {searching
          ? localize(kind === "characters" ? "No characters match." : "No personas match.")
          : localize(kind === "characters" ? "No characters here." : "No personas here.")}
      </p>
      {searching && activeFilterNames.length ? (
        <p className="ov-list__empty-filters">
          {localizeUi("ui.overhaul.gallery.filteredBy", { filters: activeFilterNames.join(", ") })}{" "}
          <button
            type="button"
            className="ov-btn"
            onClick={() => {
              setPickedTags([]);
              setFavoritesOnly(false);
            }}
          >
            {localizeUi("ui.overhaul.gallery.clearFilters")}
          </button>
        </p>
      ) : null}
    </div>
  );
  // An empty library says where cards come from, with the online browser first (new-user panel CA-1).
  const libraryEmpty = !searching && !loading && cards.length === 0 && !openFolder;
  const emptyStart = (
    <div className="ov-list__empty ov-gallery__start">
      <p>{localizeUi(isCharacters ? "ui.overhaul.gallery.noCharactersYet" : "ui.overhaul.gallery.noPersonasYet")}</p>
      <div className="ov-gallery__start-actions">
        {onBrowse ? (
          <button type="button" className="ov-btn ov-btn--primary" onClick={onBrowse} data-tour={`download-${kind}`}>
            <Globe size={14} aria-hidden="true" />
            {localizeUi(
              isCharacters ? "ui.overhaul.gallery.findCharactersOnline" : "ui.overhaul.gallery.findPersonasOnline",
            )}
          </button>
        ) : null}
        <button type="button" className="ov-btn" onClick={onImport}>
          <Download size={14} aria-hidden="true" />
          {localizeUi("ui.overhaul.gallery.importCardFile")}
        </button>
      </div>
    </div>
  );
  // An open folder with nothing in it says so and how to fill it, instead of a bare page (QC panel 3, p3-17a).
  const folderEmptyNote =
    openFolder && openRows.length === 0 && childGroups.length === 0 && !searching && !loading ? (
      <p className="ov-gallery__note" data-folder-empty="">
        {localizeUi("ui.overhaul.gallery.folderEmpty", {
          kind: localize(isCharacters ? "characters" : "personas"),
        })}
      </p>
    ) : null;
  const listBody = (
    <>
      {openFolder ? (
        <div className="ov-cl__crumb">
          <KitFolderCrumb
            upTarget={opened.parent?.id ?? null}
            backLabel={opened.parent?.name ?? title}
            folder={openFolder}
            count={openRows.length + childGroups.reduce((sum, group) => sum + group.total, 0)}
            onBack={opened.close}
            onMenu={(event, anchor) =>
              menu.openFromEvent(event, openFolder.name, folderActions(folders, openFolder), anchor)
            }
          />
        </div>
      ) : null}
      {folderEmptyNote}
      {loading && cards.length === 0 ? null : libraryEmpty ? (
        emptyStart
      ) : nothingShown ? (
        emptyNote
      ) : (
        <div className="ov-table-wrap ov-cl" data-kind={kind}>
          <table className="ov-table">
            <thead>
              <tr>
                {selection.on ? (
                  <th className="ov-table__check">
                    <button
                      type="button"
                      onClick={selection.toggleAll}
                      aria-label={localize(selection.allSelected ? "Select none" : "Select all")}
                    >
                      <KitCheck checked={selection.allSelected} label={localize("Select all")} />
                    </button>
                  </th>
                ) : null}
                <th className="ov-table__lead" aria-hidden="true" />
                <th className="ov-table__name">{localize(isCharacters ? "Character" : "Persona")}</th>
                {isCharacters ? <th className="ov-table__desc">{localize("Creator's Notes")}</th> : null}
                <th className={cn("ov-cl__tags", !isCharacters && "ov-table__desc")}>{localize("Tags")}</th>
                <th className="ov-table__num">{localize("Tokens")}</th>
                <th>{localize("Updated")}</th>
                <th className="ov-table__more" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {childGroups.map(({ folder, total }) => folderRow(folder, total, false))}
              {openRows.map((card) => renderRow(card, openFolder?.id ?? null, false))}
              {groups.map(({ folder, rows: members, total, depth }) =>
                searching ? (
                  <Fragment key={`folder:${folder.id}`}>
                    {folderRow(folder, total, true, depth)}
                    {members.map((card) => renderRow(card, folder.id, true))}
                  </Fragment>
                ) : (
                  folderRow(folder, total, false)
                ),
              )}
              {loose.map((card) => renderRow(card, null))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );

  /** List view with the panel showing: Up / Down (Home / End) move to the next row, which is then picked. */
  const stepRow = (event: KeyboardEvent<HTMLElement>) => {
    const body = event.currentTarget.closest("tbody");
    const rows = body ? [...body.querySelectorAll<HTMLElement>("tr[data-card-library-card]")] : [];
    const next = uwStep(rows, event.currentTarget, event.key);
    if (!next || next === event.currentTarget) return;
    event.preventDefault();
    next.focus();
  };
  const pickedCard = picked ? byId.get(picked) : undefined;
  const uwSummary = (card: GalleryCard): UwCardSummary => ({
    id: card.id,
    name: card.name,
    avatarPath: card.avatarPath,
    avatarStyle: card.avatarStyle,
    placeholder: cardPlaceholder(card),
    tags: card.tags,
    tokens: card.tokens,
  });
  const openLorebook = (id: string) => useUIStore.getState().openLorebookDetail(id);
  const panel = (
    <UwPanel
      pageKey={uwPageKey}
      title={
        pickedCard ? (
          <>
            {pickedCard.name}
            <small>· {localizeUi("ui.overhaul.ultrawide.selected")}</small>
          </>
        ) : (
          title
        )
      }
    >
      {pickedCard ? (
        isCharacters ? (
          <CharacterDetail
            key={pickedCard.id}
            card={uwSummary(pickedCard)}
            onOpen={() => onOpen(pickedCard.id)}
            onChat={onChat ? () => onChat(pickedCard.id) : undefined}
            onOpenLorebook={openLorebook}
          />
        ) : (
          <PersonaDetail
            key={pickedCard.id}
            card={uwSummary(pickedCard)}
            onOpen={() => onOpen(pickedCard.id)}
            onOpenLorebook={openLorebook}
          />
        )
      ) : (
        <UwPanelHint>{localizeUi("ui.overhaul.ultrawide.pickCard")}</UwPanelHint>
      )}
    </UwPanel>
  );

  return (
    <UwLayout pageKey={uwPageKey} panel={panel}>
      <section
        className="ov-gallery"
        data-component="OverhaulCardGallery"
        data-kind={kind}
        data-view={listView ? "list" : "grid"}
      >
        {cardExport.dialog}
        <header className="ov-gallery__head">
          <h1 data-mari-part="page-title">{title}</h1>
          {extraHeader}
          <LibraryHeadActions
            menuTitle={title}
            lead={<UwShowPanel pageKey={uwPageKey} />}
            actions={[
              folderHeadAction(localize("New folder"), () => {
                folderView.setFlat(false);
                folders.create();
              }),
              selectHeadAction(localize("Select"), selection),
              onBrowse
                ? {
                    ...browseHeadAction(localizeUi("ui.overhaul.text.browseOnline"), onBrowse),
                    data: { "data-tour": `download-${kind}` },
                  }
                : null,
              importHeadAction(localize("Import"), onImport),
            ]}
            primary={{
              ...newHeadPrimary(
                localize(kind === "characters" ? "New character" : "New persona"),
                localize("New"),
                onNew,
              ),
              // The introduction to AI roleplay points at it.
              data: { "data-tour": `add-${kind}` },
            }}
          />
          {mobile ? viewSwitch : null}
        </header>
        <LibraryImportStrip types={["import-character", "import-persona"]} />
        <LibraryToolbar
          search={
            <LibrarySearch
              value={search}
              onChange={setSearch}
              placeholder={localize(kind === "characters" ? "Search characters or tag:name" : "Search personas")}
            />
          }
          filters={
            // Always shown, for Personas too, so both toolbars have the same controls (panel 7 p2-09); with no tags
            // yet its list says "No tags yet". Characters pin Favorites first in it.
            <TagFilter
              tags={tagCounts.tags}
              untagged={tagCounts.untagged}
              picked={pickedTags}
              onChange={setPickedTags}
              favorites={
                kind === "characters"
                  ? { count: favoriteCount, on: favoritesOnly, onChange: setFavoritesOnly }
                  : undefined
              }
            />
          }
          extras={<KitFolderViewToggle folders={folders} view={folderView} />}
          // Computer: the card-size switch (List is its first stop) is the view switch. Phones and tablets: List /
          // Gallery is in the header, and the card sizes follow the sort.
          view={mobile ? viewSwitch : sizeSwitch}
          sort={
            <>
              <ToolbarSelect<SortKey>
                value={sort}
                onChange={setSort}
                label={localize("Sort")}
                options={[
                  { value: "name-asc", label: localize("A to Z") },
                  { value: "name-desc", label: localize("Z to A") },
                  { value: "recent", label: localize("Recent") },
                  { value: "newest", label: localize("Newest") },
                  { value: "oldest", label: localize("Oldest") },
                  { value: "tokens-desc", label: localize("Most tokens") },
                  { value: "tokens-asc", label: localize("Fewest tokens") },
                  { value: "custom", label: localize("My order") },
                ]}
              />
              {mobile ? sizeSwitch : null}
            </>
          }
        />

        {listView ? listBody : null}
        {/* The grid keeps its New tile, so a search that finds nothing says so above it. */}
        {!listView && searching && !(loading && cards.length === 0) && nothingShown ? emptyNote : null}
        {!listView && libraryEmpty ? emptyStart : null}
        {/* First load: the grid (with its New card) waits for the cards, so they appear together instead of the
          New card first and the rest popping in around it (QC round 2). */}
        <div
          className="ov-gallery__grid"
          data-size={cardSize}
          onKeyDown={moveInCardGrid}
          hidden={listView}
          style={loading && cards.length === 0 ? { visibility: "hidden" } : undefined}
        >
          {openFolder ? (
            <div className="ov-kit-folder-cell">
              <KitFolderCrumb
                upTarget={opened.parent?.id ?? null}
                backLabel={opened.parent?.name ?? title}
                folder={openFolder}
                count={openRows.length + childGroups.reduce((sum, group) => sum + group.total, 0)}
                onBack={opened.close}
                onMenu={(event, anchor) =>
                  menu.openFromEvent(event, openFolder.name, folderActions(folders, openFolder), anchor)
                }
              />
            </div>
          ) : null}
          {folderEmptyNote ? <div className="ov-kit-folder-cell">{folderEmptyNote}</div> : null}
          {childGroups.map(({ folder, rows: members, total }) => (
            <KitFolderTile
              drag={folderDrag}
              key={`folder:${folder.id}`}
              folder={folder}
              count={total}
              dragKind={singular}
              previews={members.slice(0, 4).map(renderPeek)}
              onOpen={() => opened.openFolder(folder)}
              onMenu={(event, anchor) => menu.openFromEvent(event, folder.name, folderActions(folders, folder), anchor)}
            />
          ))}
          {openRows.map((card) => renderCard(card, openFolder?.id ?? null))}
          {groups.map(({ folder, rows: members, total, depth }) =>
            searching ? (
              // A search shows each folder's matches in place, under its name.
              <Fragment key={`folder:${folder.id}`}>
                <div className="ov-kit-folder-cell">
                  <KitFolderHead
                    drag={folderDrag}
                    folder={folder}
                    count={total}
                    depth={depth}
                    dragKind={singular}
                    collapsed={false}
                    onToggle={() => opened.openFolder(folder)}
                    onMenu={(event, anchor) =>
                      menu.openFromEvent(event, folder.name, folderActions(folders, folder), anchor)
                    }
                  />
                </div>
                {members.map((card) => renderCard(card, folder.id))}
              </Fragment>
            ) : (
              // The Folders view: each folder is an icon in the grid, like a file explorer; open one to see inside.
              <KitFolderTile
                drag={folderDrag}
                key={`folder:${folder.id}`}
                folder={folder}
                count={total}
                dragKind={singular}
                previews={members.slice(0, 4).map(renderPeek)}
                onOpen={() => opened.openFolder(folder)}
                onMenu={(event, anchor) =>
                  menu.openFromEvent(event, folder.name, folderActions(folders, folder), anchor)
                }
              />
            ),
          )}
          {searching && groups.length > 0 && loose.length > 0 ? (
            <div className="ov-kit-folder-cell ov-kit-loose">{localize("Not in a folder")}</div>
          ) : null}
          {loose.map((card) => renderCard(card, null))}
          <div className="ov-card" hidden={!!openFolder}>
            {/* The picture repeats the name button beside it, so only the name is in the Tab order (AX16). */}
            <button
              type="button"
              className="ov-card__art ov-card__art--new"
              onClick={onNew}
              tabIndex={-1}
              aria-hidden="true"
            >
              <Plus size={22} aria-hidden="true" />
            </button>
            <button type="button" className="ov-card__name" onClick={onNew}>
              {localize(`New ${singular}`)}
            </button>
            <p className="ov-card__tags">{localizeUi("ui.overhaul.gallery.newCardHint")}</p>
          </div>
        </div>
        {loading ? (
          <DelayedFallback>
            <p className="ov-gallery__note">{localize("Loading…")}</p>
          </DelayedFallback>
        ) : null}
        {hasMore ? (
          <div className="ov-gallery__more">
            <button type="button" className="ov-btn" onClick={onLoadMore} disabled={loadingAll}>
              {localize("Load more")}
            </button>
            {onLoadAll ? (
              <button
                type="button"
                className="ov-btn"
                disabled={loadingAll}
                onClick={() => {
                  setLoadingAll(true);
                  void onLoadAll()
                    .catch(() => {})
                    .finally(() => setLoadingAll(false));
                }}
              >
                {localize(loadingAll || loadingMore ? "Loading…" : "Load all")}
              </button>
            ) : null}
          </div>
        ) : null}
        <KitBulkBar selection={selection} actions={bulkActions} />
        {menu.node}
      </section>
    </UwLayout>
  );
}
