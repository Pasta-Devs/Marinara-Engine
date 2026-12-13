// ──────────────────────────────────────────────
// UI overhaul: Library > Backgrounds
//
// The background library was a big window reached from Settings > Appearance and from
// Chat settings. In the new layout it is a Library page laid out like Characters: title
// with New folder and Upload, then one toolbar (search, source, tags, favourites, sort,
// list or gallery), then the folders as tiles and the pictures as cards. Clicking a
// picture opens a strip above the grid with its name, tags, "Use as default" and Delete,
// in place (no window). The chat's own picker stays a small window (BackgroundPicker).
// Data is the classic window's (/backgrounds, /backgrounds/folders), so both layouts agree.
// ──────────────────────────────────────────────
import { ToolbarSelect } from "./ToolbarSelect";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  FolderInput,
  Layers,
  Pencil,
  Pin,
  Star,
  Tag,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { backgroundDisplayTitle, backgroundVersionName } from "../../lib/background-version-label";
import { useBackSteps } from "../../hooks/use-back-steps";
import { BACKGROUND_THUMBNAIL_WIDTH, CHAT_IMAGE_PREVIEW_WIDTH } from "@marinara-engine/shared";
import { DEFAULT_ROLEPLAY_BACKGROUND_URL, useUIStore } from "../../stores/ui.store";
import { useOverhaulMobile } from "../../stores/overhaul.store";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { saveExportUrl } from "../../lib/file-download";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { type BackgroundLibrarySort } from "../../lib/background-library";
import { clearActiveChatResourceDrag } from "../../lib/chat-resource-drag";
import {
  clearBackgroundOpenRequest,
  pendingBackgroundOpen,
  subscribeBackgroundOpenRequest,
} from "../../lib/background-open-request";
import type { OwnerBackground } from "../../hooks/use-chat-gallery-owners";
import {
  backgroundSourceKind,
  backgroundSourceLabelKey,
  useBackgroundLibrary,
  type BackgroundLibrary,
  type BackgroundLibraryFolder,
  type BackgroundLibraryItem,
} from "../panels/settings/use-background-library";
import { countItemTags, matchesPickedTags, TagFilter } from "./TagFilter";
import { LibrarySearch, LibraryToolbar, ViewSwitch } from "./LibraryTables";
import { AssetsTitle } from "./AssetsTabs";
import {
  useBackgroundPictureMatches,
  useBackgroundPictureSearchStatus,
  useSimilarBackgrounds,
  usePictureReadingActions,
  type PictureReadingMode,
} from "./use-background-picture-search";
import { LibraryHeadActions, folderHeadAction } from "./HeadActions";
import {
  KitEmpty,
  KitFolderCrumb,
  KitFolderIcon,
  KitFolderTile,
  KitMoreButton,
  useKitMenu,
  type KitAction,
  type KitFolder,
} from "./LibraryKit";

type Source = "all" | "user" | "builtin" | "game_asset" | "characters";

/** What the detail strip shows: one of the library's pictures, or a character's gallery picture (read only). */
type Picked = { kind: "library"; id: string } | { kind: "owner"; url: string } | null;

export function BackgroundsPage() {
  const { t } = useUiTranslation();
  const localize = useLocalizedUiText();
  const mobile = useOverhaulMobile();
  const defaultRoleplayBackground = useUIStore((s) => s.defaultRoleplayBackground);
  const setDefaultRoleplayBackground = useUIStore((s) => s.setDefaultRoleplayBackground);
  const [picked, setPicked] = useState<Picked>(null);
  const pickedRef = useRef<Picked>(null);
  pickedRef.current = picked;
  const [pickedTags, setPickedTags] = useState<string[]>([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  // Weather and time of day versions are grouped under their plain picture; this shows them all as cards too.
  const [showVersions, setShowVersionsState] = useState(readShowVersions);
  const setShowVersions = (on: boolean) => {
    setShowVersionsState(on);
    try {
      localStorage.setItem(SHOW_VERSIONS_KEY, on ? "1" : "0");
    } catch {
      /* only a convenience */
    }
  };
  const [listView, setListView] = useState(false);
  const [openWhenListed, setOpenWhenListed] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Declared before the hook: its options read the previous render's library through findById (a ref used before its
  // line throws "Cannot access before initialization" as soon as a picture is open).
  const libraryRef = useRef<BackgroundLibrary | null>(null);
  const library = useBackgroundLibrary({
    // The page has no chat: "selected" is the picture open in the strip. An upload opens the new picture.
    selected: picked?.kind === "library" ? (findById(picked.id)?.url ?? null) : null,
    onSelect: (url) => {
      const match = url ? libraryRef.current?.backgrounds.find((background) => background.url === url) : null;
      setPicked(match ? { kind: "library", id: match.id } : null);
      // An upload or a rename names a picture the list hasn't loaded yet: open it once it arrives.
      setOpenWhenListed(url && !match ? url : null);
    },
    defaultRoleplayBackground,
    onDefaultChange: setDefaultRoleplayBackground,
    active: true,
  });
  libraryRef.current = library;
  // A background picked in search (Ctrl+K) opens once the list has it (QC panel 7 p2-14).
  const [searchPick, setSearchPick] = useState(pendingBackgroundOpen);
  useEffect(() => subscribeBackgroundOpenRequest(() => setSearchPick(pendingBackgroundOpen())), []);
  useEffect(() => {
    if (!searchPick || !library.backgrounds.some((background) => background.id === searchPick)) return;
    setPicked({ kind: "library", id: searchPick });
    clearBackgroundOpenRequest();
    setSearchPick(null);
  }, [library.backgrounds, searchPick]);
  useEffect(() => {
    if (!openWhenListed) return;
    const match = library.backgrounds.find((background) => background.url === openWhenListed);
    if (!match) return;
    setPicked({ kind: "library", id: match.id });
    setOpenWhenListed(null);
  }, [library.backgrounds, openWhenListed]);
  function findById(id: string) {
    return libraryRef.current?.backgrounds.find((background) => background.id === id) ?? null;
  }
  const {
    backgrounds,
    folders,
    visibleBackgrounds,
    folderFilter,
    setFolderFilter,
    searchQuery,
    setSearchQuery,
    sort,
    setSort,
    sourceFilter,
    setSourceFilter,
    sourceCounts,
    uploading,
    handleUpload,
    characterGroups,
    allCharactersLoading,
    allCharactersError,
    refetchAllCharacters,
    toggleFavorite,
    assignBackground,
    allowFolderDrop,
    handleFolderDrop,
    startBackgroundTouchDrag,
    draggedBackgroundId,
    handleCreateFolder,
    handleRenameActiveFolder,
    handleDeleteFolder,
  } = library;
  const menu = useKitMenu();
  const source = sourceFilter as Source;
  // "Find similar" lists the pictures that look like one picture; a new search or another folder leaves that list.
  // Kept by id, so the picture shows as it is now (a new star, a new name) and the list closes when it is deleted.
  const [similarToId, setSimilarToId] = useState<string | null>(null);
  const similarTo = similarToId ? (backgrounds.find((background) => background.id === similarToId) ?? null) : null;
  const setSimilarTo = (background: BackgroundLibraryItem | null) => setSimilarToId(background?.id ?? null);
  const similarToRef = useRef(similarTo);
  similarToRef.current = similarTo;
  useEffect(() => setSimilarToId(null), [searchQuery, folderFilter, sourceFilter]);
  const openFolder = folders.find((folder) => folder.id === folderFilter) ?? null;
  // Back (mouse, browser, swipe) closes an open picture first, then leaves an open folder for the page's folder list
  // (QC panel 3: back from an open picture skipped the grid).
  useBackSteps((openFolder ? 1 : 0) + (picked ? 1 : 0) + (similarTo ? 1 : 0), () => {
    if (pickedRef.current) setPicked(null);
    else if (similarToRef.current) setSimilarTo(null);
    else setFolderFilter("all");
  });
  const searching = !!searchQuery.trim() || pickedTags.length > 0 || favoritesOnly;
  const tagCounts = useMemo(() => countItemTags(backgrounds), [backgrounds]);
  const favoriteCount = useMemo(() => backgrounds.filter((background) => background.favorite).length, [backgrounds]);
  // Weather and time of day versions (`inn--wx-rain.png`, `inn--tod-night.png`) sit under their plain picture,
  // not in the grid: the plain picture's card counts them and its strip shows them.
  const versionGroups = library.versionGroups;
  const shown = visibleBackgrounds.filter(
    (background) =>
      (showVersions || !versionGroups.baseOf.has(background.id)) &&
      matchesPickedTags(background.tags, pickedTags) &&
      (!favoritesOnly || background.favorite),
  );
  // At the top level the folders are tiles and only the unfiled pictures show beside them; a search or a
  // filter reaches into every folder instead.
  const loose = openFolder || searching ? shown : shown.filter((background) => !background.folderId);
  // With an Embeddings model that reads pictures, the search also finds pictures by what they show, after the ones
  // whose names and tags match, under the same source, folder, tag and favourite filters.
  const pictureStatus = useBackgroundPictureSearchStatus().data;
  const readsPictures = !!pictureStatus?.readsPictures;
  const pictureMatches = useBackgroundPictureMatches(searchQuery, readsPictures && source !== "characters");
  const similar = useSimilarBackgrounds(similarTo?.filename ?? null);
  const userByFilename = useMemo(
    () => new Map(backgrounds.filter((item) => item.source === "user").map((item) => [item.filename, item])),
    [backgrounds],
  );
  const looseIds = new Set(loose.map((background) => background.id));
  const lookMatches = pictureMatches.flatMap((match) => {
    const background = userByFilename.get(match.filename);
    if (!background || looseIds.has(background.id)) return [];
    if (!showVersions && versionGroups.baseOf.has(background.id)) return [];
    if (sourceFilter !== "all" && backgroundSourceKind(background) !== sourceFilter) return [];
    if (openFolder && background.folderId !== openFolder.id) return [];
    if (folderFilter === "unfiled" && background.folderId) return [];
    if (!matchesPickedTags(background.tags, pickedTags) || (favoritesOnly && !background.favorite)) return [];
    return [background];
  });
  const readingPictures = !!pictureStatus && pictureStatus.read < pictureStatus.total;
  // While pictures are still being read the line shows even before anything matches, with how many are read.
  const showLookHeading =
    lookMatches.length > 0 ||
    (readsPictures && readingPictures && source !== "characters" && searchQuery.trim().length >= 3);
  const lookHeading = (
    <p className="ov-kit-folder-cell ov-kit-loose">
      {t("library.backgrounds.looksLike", { query: searchQuery.trim() })}
      {pictureStatus && readingPictures ? (
        <>
          {" · "}
          {t("library.backgrounds.picturesRead", { read: pictureStatus.read, total: pictureStatus.total })}
        </>
      ) : null}
    </p>
  );
  // The tag, favourite and versions filters stay on screen here, so they apply to the look-alikes too.
  const similarItems = (similar.data ?? []).flatMap((match) => {
    const background = userByFilename.get(match.filename);
    if (!background || !matchesPickedTags(background.tags, pickedTags)) return [];
    if (!showVersions && versionGroups.baseOf.has(background.id)) return [];
    if (favoritesOnly && !background.favorite) return [];
    return [{ background, samePicture: !!match.samePicture }];
  });
  const pictureReading = usePictureReadingActions();
  const unreadPictures = new Set(pictureStatus?.unread ?? []);
  const readPicturesAction = (filenames: string[], key: string, label: string): KitAction[] =>
    readsPictures && filenames.some((filename) => unreadPictures.has(filename))
      ? [
          {
            key,
            label,
            icon: <ImageIcon size={14} />,
            onSelect: () => void pictureReading.read(filenames.filter((filename) => unreadPictures.has(filename))),
          },
        ]
      : [];
  const kitFolder = (folder: BackgroundLibraryFolder): KitFolder => ({
    id: folder.id,
    name: folder.name,
    itemIds: backgrounds.filter((background) => background.folderId === folder.id).map((background) => background.id),
  });
  const folderMenu = (folder: BackgroundLibraryFolder): KitAction[] => [
    ...readPicturesAction(
      backgrounds
        .filter((background) => background.folderId === folder.id && background.source === "user")
        .map((background) => background.filename),
      "read-pictures",
      t("library.backgrounds.readFolderPictures"),
    ),
    {
      key: "rename",
      label: "Rename",
      icon: <Pencil size={14} />,
      onSelect: () => void handleRenameActiveFolder(folder),
    },
    {
      key: "delete",
      label: "Delete",
      icon: <Trash2 size={14} />,
      danger: true,
      onSelect: () => void handleDeleteFolder(folder, kitFolder(folder).itemIds.length),
    },
  ];
  const moveSubmenu = (background: BackgroundLibraryItem): KitAction[] =>
    [{ id: "", name: localize("Not in a folder") }, ...folders.map((folder) => ({ id: folder.id, name: folder.name }))]
      .filter((target) => target.id !== (background.folderId ?? ""))
      .map((target) => ({
        key: `move:${target.id}`,
        label: target.name,
        onSelect: () => assignBackground(background.id, target.id || null),
      }));
  const cardActions = (background: BackgroundLibraryItem): KitAction[] => {
    const editable = isEditable(background);
    const isDefault = defaultRoleplayBackground === background.url;
    return [
      {
        key: "default",
        label: t(isDefault ? "library.backgrounds.removeDefault" : "library.backgrounds.useAsDefault"),
        icon: <Pin size={14} />,
        onSelect: () => setDefaultRoleplayBackground(isDefault ? DEFAULT_ROLEPLAY_BACKGROUND_URL : background.url),
      },
      {
        key: "favorite",
        label: t(
          background.favorite
            ? "ui.panels.backgroundpicker.removeFromFavorites"
            : "ui.panels.backgroundpicker.addToFavorites",
        ),
        icon: <Star size={14} />,
        onSelect: () => toggleFavorite.mutate({ backgroundId: background.id, favorite: !background.favorite }),
      },
      {
        key: "move",
        label: t("ui.panels.backgroundpicker.moveToFolder"),
        icon: <FolderInput size={14} />,
        submenu: moveSubmenu(background),
        disabled: folders.length === 0 && !background.folderId,
      },
      ...(editable
        ? [
            {
              key: "rename",
              label: t("library.backgrounds.renameOrTag"),
              icon: <Tag size={14} />,
              onSelect: () => setPicked({ kind: "library", id: background.id }),
            },
          ]
        : []),
      ...(background.source === "user"
        ? readPicturesAction([background.filename], "read-picture", t("library.backgrounds.readPictureNow"))
        : []),
      ...(readsPictures && background.source === "user"
        ? [
            {
              key: "similar",
              label: t("library.backgrounds.findSimilar"),
              icon: <Copy size={14} />,
              onSelect: () => {
                setPicked(null);
                setSimilarTo(background);
              },
            },
          ]
        : []),
      {
        // "Export", as on every other row: it saves the picture's file (QC panel 7, p2-08).
        key: "export",
        label: localize("Export"),
        icon: <Upload size={14} />,
        onSelect: () => void saveExportUrl(background.url, background.filename),
      },
      ...(editable && background.deletable !== false
        ? [
            {
              key: "delete",
              label: "Delete",
              icon: <Trash2 size={14} />,
              danger: true,
              onSelect: () => void library.handleDeleteBackground(background),
            },
          ]
        : []),
    ];
  };

  const renderThumb = (background: BackgroundLibraryItem) => (
    <img
      src={`${background.url}?w=${BACKGROUND_THUMBNAIL_WIDTH}`}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
    />
  );
  const sourceLabel = (background: BackgroundLibraryItem) => t(backgroundSourceLabelKey(background));

  const renderCard = (background: BackgroundLibraryItem, samePicture = false) => {
    const title = backgroundDisplayTitle(background, t);
    const on = picked?.kind === "library" && picked.id === background.id;
    const isDefault = defaultRoleplayBackground === background.url;
    const payload = { version: 1 as const, kind: "background" as const, ids: [background.url], label: title };
    const startDrag = (event: Parameters<typeof startBackgroundTouchDrag>[0]) =>
      startBackgroundTouchDrag(event, background.id, {
        chatResourcePayload: payload,
        sourceElement: (event.currentTarget as HTMLElement).closest<HTMLElement>('[data-touch-drag-card="background"]'),
      });
    return (
      <div
        key={background.id}
        className={cn(
          "ov-card ov-bglib__card",
          on && "is-selected",
          draggedBackgroundId === background.id && "is-dragging",
        )}
        data-background-id={background.id}
        data-touch-drag-card="background"
        data-drag-id={background.id}
        data-drag-kind="background"
        data-drag-folder={background.folderId ?? ""}
        onMouseDown={startDrag}
        onTouchStart={startDrag}
        onDragEnd={clearActiveChatResourceDrag}
        onContextMenu={(event) => menu.openFromEvent(event, title, cardActions(background))}
      >
        <button
          type="button"
          className="ov-card__art"
          data-drag-surface
          aria-pressed={on}
          aria-label={title}
          onClick={() => setPicked(on ? null : { kind: "library", id: background.id })}
        >
          {renderThumb(background)}
          {background.favorite ? (
            <span className="ov-bglib__fav" aria-label={t("ui.panels.backgroundpicker.favorites")}>
              <Star size={12} fill="currentColor" aria-hidden="true" />
            </span>
          ) : null}
          {isDefault ? (
            <span className="ov-bglib__badge">{t("ui.panels.backgroundpicker.roleplayDefaultShort")}</span>
          ) : samePicture ? (
            <span className="ov-bglib__badge">{t("library.backgrounds.samePicture")}</span>
          ) : null}
          {versionGroups.baseOf.has(background.id) ? (
            <span className="ov-bglib__versions-badge">{backgroundVersionLabel(background.filename, t)}</span>
          ) : (
            renderVersionCount(versionGroups.versions.get(background.id))
          )}
        </button>
        <KitMoreButton
          className="ov-card__more"
          label={localize("More actions")}
          onOpen={(event) => menu.openFromEvent(event, title, cardActions(background), "button")}
        />
        <button
          type="button"
          className="ov-card__name"
          data-drag-surface
          onClick={() => setPicked(on ? null : { kind: "library", id: background.id })}
          title={title}
        >
          <span className="ov-card__name-text">{title}</span>
        </button>
        <p className="ov-card__tags">{background.tags.length ? background.tags.join(", ") : sourceLabel(background)}</p>
      </div>
    );
  };

  const renderVersionCount = (versions: readonly BackgroundLibraryItem[] | undefined) =>
    versions?.length ? (
      <span
        className="ov-bglib__versions-badge"
        title={t("library.backgrounds.versionCount", { count: versions.length })}
      >
        <Layers size={11} aria-hidden="true" />
        {t("library.backgrounds.versionCountShort", { count: versions.length })}
      </span>
    ) : null;
  /** The plain picture a version belongs to, as a name and a way to open it (a library picture or a gallery one). */
  const plainPictureOf = (background: BackgroundLibraryItem) => {
    const key = versionGroups.baseOf.get(background.id);
    if (!key) return null;
    const libraryBase = findById(key);
    if (libraryBase)
      return { title: backgroundDisplayTitle(libraryBase, t), open: () => setPicked({ kind: "library", id: key }) };
    const owner = characterGroups.flatMap((group) => group.backgrounds).find((each) => each.url === key);
    return owner
      ? { title: `${owner.title} (${owner.owner.name})`, open: () => setPicked({ kind: "owner", url: key }) }
      : null;
  };

  const renderOwnerCard = (background: OwnerBackground) => {
    const on = picked?.kind === "owner" && picked.url === background.url;
    return (
      <div
        key={`${background.owner.type}:${background.imageId}`}
        className={cn("ov-card ov-bglib__card", on && "is-selected")}
      >
        <button
          type="button"
          className="ov-card__art"
          aria-pressed={on}
          aria-label={background.title}
          onClick={() => setPicked(on ? null : { kind: "owner", url: background.url })}
        >
          <img src={background.url} alt="" loading="lazy" decoding="async" draggable={false} />
          {renderVersionCount(versionGroups.versions.get(background.url))}
        </button>
        <button
          type="button"
          className="ov-card__name"
          title={background.title}
          onClick={() => setPicked(on ? null : { kind: "owner", url: background.url })}
        >
          <span className="ov-card__name-text">{background.title}</span>
        </button>
        <p className="ov-card__tags">{background.owner.name}</p>
      </div>
    );
  };

  const pickedItem = picked?.kind === "library" ? findById(picked.id) : null;
  const pickedOwner =
    picked?.kind === "owner"
      ? (characterGroups.flatMap((group) => group.backgrounds).find((background) => background.url === picked.url) ??
        null)
      : null;

  const onUploadFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length) void handleUpload(files);
  };

  const emptyLibrary = source !== "characters" && backgrounds.length === 0;
  const firstOtherGroup = characterGroups.findIndex((group) => !group.inChat);

  return (
    <section
      className="ov-gallery ov-bglib"
      data-component="OverhaulBackgroundsPage"
      data-kind="backgrounds"
      data-view={listView ? "list" : "grid"}
    >
      <header className="ov-gallery__head">
        <AssetsTitle>
          <h1 data-mari-part="page-title">{t("library.sections.backgrounds")}</h1>
        </AssetsTitle>
        <LibraryHeadActions
          menuTitle={t("library.sections.backgrounds")}
          actions={[folderHeadAction(localize("New folder"), () => void handleCreateFolder())]}
          primary={{
            label: uploading ? t("ui.panels.backgroundpicker.importing") : t("library.backgrounds.upload"),
            shortLabel: uploading ? undefined : localize("Upload"),
            icon: <Upload size={14} aria-hidden="true" />,
            disabled: uploading,
            onSelect: () => fileRef.current?.click(),
          }}
        />
        {mobile ? <ViewSwitch gallery={!listView} onChange={(gallery) => setListView(!gallery)} /> : null}
      </header>
      <LibraryToolbar
        search={
          <LibrarySearch
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={t("ui.panels.backgroundpicker.searchBackgrounds")}
          />
        }
        filters={
          <>
            {/* Favorites is the first choice inside Tags, as on Characters (QC panel 8, V-85). */}
            {source !== "characters" &&
            (tagCounts.tags.length || pickedTags.length || favoriteCount || favoritesOnly) ? (
              <TagFilter
                tags={tagCounts.tags}
                untagged={tagCounts.untagged}
                picked={pickedTags}
                onChange={setPickedTags}
                favorites={{ count: favoriteCount, on: favoritesOnly, onChange: setFavoritesOnly }}
              />
            ) : null}
            {versionGroups.baseOf.size ? (
              <button
                type="button"
                className={cn("ov-btn", showVersions && "is-on", mobile && "ov-btn--icon")}
                aria-pressed={showVersions}
                aria-label={t("library.backgrounds.showVersions")}
                title={t("library.backgrounds.showVersionsHelp")}
                onClick={() => setShowVersions(!showVersions)}
              >
                <Layers size={15} aria-hidden="true" />
                {mobile ? null : t("library.backgrounds.showVersions")}
              </button>
            ) : null}
          </>
        }
        kind={
          <ToolbarSelect<Source>
            value={source}
            onChange={(value) => {
              setSourceFilter(value);
              setPicked(null);
            }}
            label={t("ui.panels.backgroundpicker.filterBySource")}
            options={(
              [
                ["all", "ui.panels.backgroundpicker.allSources"],
                ["user", "ui.panels.backgroundpicker.myUploads"],
                ["builtin", "ui.panels.backgroundpicker.builtIns"],
                ["game_asset", "ui.panels.backgroundpicker.gameAssets"],
                ["characters", "ui.panels.backgroundpicker.characters"],
              ] as const
            ).map(([value, key]) => ({
              value,
              label:
                sourceCounts[value] !== null
                  ? t("ui.layout.personalextensiontopbarbuttons.value1Value2", {
                      value1: t(key),
                      value2: sourceCounts[value],
                    })
                  : t(key),
            }))}
          />
        }
        view={<ViewSwitch gallery={!listView} onChange={(gallery) => setListView(!gallery)} />}
        sort={
          source !== "characters" ? (
            <ToolbarSelect<string>
              value={library.manualOrderActive ? "custom" : sort}
              onChange={(value) => {
                library.manualOrder.setActive(value === "custom");
                library.folderDrag.setActive(value === "custom");
                if (value !== "custom") setSort(value as BackgroundLibrarySort);
              }}
              label={t("ui.panels.backgroundpicker.sortBackgrounds")}
              options={[
                { value: "name-asc", label: localize("A to Z") },
                { value: "name-desc", label: localize("Z to A") },
                { value: "newest", label: localize("Newest") },
                { value: "oldest", label: localize("Oldest") },
                { value: "custom", label: localize("My order") },
              ]}
            />
          ) : null
        }
      />

      {readsPictures && pictureStatus && source !== "characters" ? (
        <div className="ov-bgread" data-component="BackgroundsPage.PictureReading">
          <span className="ov-bgread__text">
            <strong>{t("library.backgrounds.findByPicture")}</strong>{" "}
            {t("library.backgrounds.picturesReadShort", { read: pictureStatus.read, total: pictureStatus.total })}
            {pictureStatus.reading && pictureStatus.paused ? (
              <>
                {" · "}
                {t("library.backgrounds.pausingAfterThis")}
              </>
            ) : pictureStatus.reading ? (
              <>
                {" · "}
                {t("library.backgrounds.readingNow")}
              </>
            ) : pictureStatus.paused ? (
              <>
                {" · "}
                {t("library.backgrounds.readingPaused")}
              </>
            ) : null}
          </span>
          <span className="ov-bgread__controls">
            <ToolbarSelect<PictureReadingMode>
              value={pictureStatus.mode}
              onChange={(mode) => void pictureReading.setMode(mode)}
              label={t("library.backgrounds.readNewPictures")}
              title={t("library.backgrounds.readNewPicturesHelp")}
              options={[
                { value: "auto", label: t("library.backgrounds.readAutomatically") },
                { value: "ask", label: t("library.backgrounds.readWhenAsked") },
              ]}
            />
            {pictureStatus.reading && pictureStatus.paused ? (
              // The picture being read is finished first; until then the button says so instead of doing nothing.
              <button type="button" className="ov-btn" disabled>
                {t("library.backgrounds.pausing")}
              </button>
            ) : pictureStatus.reading ? (
              <button type="button" className="ov-btn" onClick={() => void pictureReading.pause()}>
                {t("ui.backgroundWork.pause")}
              </button>
            ) : pictureStatus.unread.length > 0 ? (
              <button type="button" className="ov-btn" onClick={() => void pictureReading.read(null)}>
                {t(pictureStatus.paused ? "library.backgrounds.resumeReading" : "library.backgrounds.readAllPictures")}
              </button>
            ) : null}
          </span>
        </div>
      ) : null}

      {pickedItem ? (
        <BackgroundDetail
          key={pickedItem.id}
          library={library}
          background={pickedItem}
          versions={versionGroups.versions.get(pickedItem.id) ?? []}
          versionOf={plainPictureOf(pickedItem)}
          onOpen={(id) => setPicked({ kind: "library", id })}
          isDefault={defaultRoleplayBackground === pickedItem.url}
          onDefault={(on) => setDefaultRoleplayBackground(on ? pickedItem.url : DEFAULT_ROLEPLAY_BACKGROUND_URL)}
          onClose={() => setPicked(null)}
        />
      ) : pickedOwner ? (
        <OwnerDetail
          background={pickedOwner}
          versions={versionGroups.versions.get(pickedOwner.url) ?? []}
          onOpen={(id) => setPicked({ kind: "library", id })}
          isDefault={defaultRoleplayBackground === pickedOwner.url}
          onDefault={(on) => setDefaultRoleplayBackground(on ? pickedOwner.url : DEFAULT_ROLEPLAY_BACKGROUND_URL)}
          onClose={() => setPicked(null)}
        />
      ) : null}

      {similarTo ? (
        <div className="ov-gallery__grid ov-bglib__grid" data-size="medium">
          <div className="ov-kit-folder-cell">
            <div className="ov-kit-crumb">
              <button type="button" className="ov-kit-crumb__back" onClick={() => setSimilarTo(null)}>
                <ChevronLeft size={15} aria-hidden="true" />
                {t("library.sections.backgrounds")}
              </button>
              <ChevronRight size={13} className="ov-kit-crumb__sep" aria-hidden="true" />
              <span className="ov-kit-folder__name">
                {t("library.backgrounds.similarTo", { name: backgroundDisplayTitle(similarTo, t) })}
              </span>
              <span className="ov-kit-folder__count">{similarItems.length}</span>
            </div>
          </div>
          {renderCard(similarTo)}
          {similarItems.map((item) => renderCard(item.background, item.samePicture))}
          {similar.data === null ? (
            <p className="ov-gallery__note ov-kit-folder-cell">
              {t("library.backgrounds.notReadYet")}{" "}
              {unreadPictures.has(similarTo.filename) && !pictureStatus?.reading ? (
                <button
                  type="button"
                  className="ov-conn__link"
                  onClick={() => void pictureReading.read([similarTo.filename])}
                >
                  {t("library.backgrounds.readPictureNow")}
                </button>
              ) : null}
            </p>
          ) : null}
          {similar.isError ? (
            <p className="ov-gallery__note ov-kit-folder-cell" role="alert">
              {t("library.backgrounds.similarFailed")}{" "}
              <button type="button" className="ov-conn__link" onClick={() => void similar.refetch()}>
                {t("capabilities.actions.tryAgain")}
              </button>
            </p>
          ) : null}
        </div>
      ) : source === "characters" ? (
        <>
          {characterGroups.map((group, index) => (
            <section key={`${group.owner.type}:${group.owner.id}`} className="ov-bglib__owner">
              {index === firstOtherGroup && index > 0 ? (
                <p className="ov-bglib__rule">{t("ui.panels.backgroundpicker.otherCharacters")}</p>
              ) : null}
              <h2 className="ov-bglib__ownerhead">
                <span className="ov-bglib__avatar">
                  {group.owner.avatarPath ? (
                    <img
                      src={avatarPreviewSrc(group.owner.avatarPath, "row")}
                      alt=""
                      loading="lazy"
                      style={getAvatarCropStyle(group.owner.avatarCrop)}
                    />
                  ) : (
                    <User size={12} aria-hidden="true" />
                  )}
                </span>
                <span>{group.owner.name}</span>
                <small>{group.backgrounds.length}</small>
              </h2>
              <div className="ov-gallery__grid ov-bglib__grid">{group.backgrounds.map(renderOwnerCard)}</div>
            </section>
          ))}
          {allCharactersLoading && characterGroups.length === 0 ? (
            <p className="ov-gallery__note">{localize("Loading…")}</p>
          ) : null}
          {allCharactersError ? (
            <p className="ov-gallery__note">
              {t("ui.panels.backgroundpicker.characterBackgroundsFailed")}{" "}
              <button type="button" className="ov-btn" onClick={() => refetchAllCharacters()}>
                {t("ui.panels.backgroundpicker.retry")}
              </button>
            </p>
          ) : null}
          {!allCharactersLoading && !allCharactersError && characterGroups.length === 0 ? (
            <KitEmpty
              title={
                searchQuery.trim()
                  ? t("ui.panels.backgroundpicker.noBackgroundsMatchThoseFilters")
                  : t("ui.panels.backgroundpicker.noCharacterBackgrounds")
              }
              text={searchQuery.trim() ? undefined : t("ui.panels.backgroundpicker.characterBackgroundsHint")}
            />
          ) : null}
        </>
      ) : emptyLibrary ? (
        <KitEmpty
          title={t("ui.panels.backgroundpicker.noBackgroundsAvailableYet")}
          text={t("library.backgrounds.emptyHint")}
          action={
            <button type="button" className="ov-btn" disabled={uploading} onClick={() => fileRef.current?.click()}>
              <Upload size={14} aria-hidden="true" />
              {t("library.backgrounds.upload")}
            </button>
          }
        />
      ) : listView ? (
        <>
          {/* An open folder keeps its table, which holds the way back out of the folder. */}
          {loose.length === 0 && lookMatches.length && !openFolder ? null : (
            <BackgroundTable
              rows={loose}
              folders={openFolder || searching ? [] : folders}
              library={library}
              openFolder={openFolder}
              pickedId={picked?.kind === "library" ? picked.id : null}
              onPick={(id) =>
                setPicked(picked?.kind === "library" && picked.id === id ? null : { kind: "library", id })
              }
              onOpenFolder={(id) => setFolderFilter(id)}
              onBack={() => setFolderFilter("all")}
              renderThumb={renderThumb}
              sourceLabel={sourceLabel}
              // Right-click opens at the pointer, ⋯ under its button (one menu for both, tester Dec 6).
              onRowMenu={(event, background) =>
                menu.openFromEvent(
                  event,
                  backgroundDisplayTitle(background, t),
                  cardActions(background),
                  event.type === "contextmenu" ? "pointer" : "button",
                )
              }
              onFolderMenu={(event, folder) =>
                menu.openFromEvent(
                  event,
                  folder.name,
                  folderMenu(folder),
                  event.type === "contextmenu" ? "pointer" : "button",
                )
              }
            />
          )}
          {showLookHeading && !lookMatches.length ? lookHeading : null}
          {lookMatches.length ? (
            <>
              {lookHeading}
              <BackgroundTable
                rows={lookMatches}
                folders={[]}
                library={library}
                openFolder={null}
                pickedId={picked?.kind === "library" ? picked.id : null}
                onPick={(id) =>
                  setPicked(picked?.kind === "library" && picked.id === id ? null : { kind: "library", id })
                }
                onOpenFolder={(id) => setFolderFilter(id)}
                onBack={() => setFolderFilter("all")}
                renderThumb={renderThumb}
                sourceLabel={sourceLabel}
                onRowMenu={(event, background) =>
                  menu.openFromEvent(
                    event,
                    backgroundDisplayTitle(background, t),
                    cardActions(background),
                    event.type === "contextmenu" ? "pointer" : "button",
                  )
                }
                onFolderMenu={() => undefined}
              />
            </>
          ) : null}
        </>
      ) : (
        <div className="ov-gallery__grid ov-bglib__grid" data-size="medium">
          {openFolder ? (
            <div className="ov-kit-folder-cell" data-background-folder-root="">
              <KitFolderCrumb
                backLabel={t("library.sections.backgrounds")}
                folder={kitFolder(openFolder)}
                count={shown.length}
                onBack={() => setFolderFilter("all")}
                onMenu={(event, anchor) => menu.openFromEvent(event, openFolder.name, folderMenu(openFolder), anchor)}
              />
            </div>
          ) : null}
          {!openFolder && !searching
            ? library.folderDrag.orderItems(folders).map((folder) => {
                const members = backgrounds.filter((background) => background.folderId === folder.id);
                return (
                  <FolderDrop
                    key={folder.id}
                    onDragOver={allowFolderDrop}
                    onDrop={(event) => handleFolderDrop(event, folder.id)}
                  >
                    <KitFolderTile
                      folder={kitFolder(folder)}
                      count={members.length}
                      dragKind="background"
                      previews={members.slice(0, 4).map((background) => (
                        <img key={background.id} src={`${background.url}?w=${BACKGROUND_THUMBNAIL_WIDTH}`} alt="" />
                      ))}
                      onOpen={() => {
                        setPicked(null);
                        setFolderFilter(folder.id);
                      }}
                      onMenu={(event, anchor) => menu.openFromEvent(event, folder.name, folderMenu(folder), anchor)}
                    />
                  </FolderDrop>
                );
              })
            : null}
          {loose.map((background) => renderCard(background))}
          {showLookHeading ? lookHeading : null}
          {lookMatches.map((background) => renderCard(background))}
          {loose.length === 0 && lookMatches.length === 0 && (searching || openFolder) ? (
            <p className="ov-gallery__note ov-kit-folder-cell">
              {searching
                ? t("ui.panels.backgroundpicker.noBackgroundsMatchThoseFilters")
                : t("library.backgrounds.emptyFolder")}
            </p>
          ) : null}
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={onUploadFiles} />
      {menu.node}
    </section>
  );
}

function isEditable(background: BackgroundLibraryItem) {
  return background.editable !== false && background.source !== "game_asset";
}

/** Folder tiles take dragged pictures (desktop drag); touch and mouse drags find them by data attribute. */
function FolderDrop({
  children,
  onDragOver,
  onDrop,
}: {
  children: ReactNode;
  onDragOver: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
}) {
  return (
    <div className="ov-bglib__drop" onDragOver={onDragOver} onDrop={onDrop}>
      {children}
    </div>
  );
}

/** List view: one row per picture (thumbnail, name, where from, tags, folder). */
function BackgroundTable({
  rows,
  folders,
  library,
  openFolder,
  pickedId,
  onPick,
  onOpenFolder,
  onBack,
  renderThumb,
  sourceLabel,
  onRowMenu,
  onFolderMenu,
}: {
  rows: BackgroundLibraryItem[];
  folders: BackgroundLibraryFolder[];
  library: BackgroundLibrary;
  openFolder: BackgroundLibraryFolder | null;
  pickedId: string | null;
  onPick: (id: string) => void;
  onOpenFolder: (id: string) => void;
  onBack: () => void;
  renderThumb: (background: BackgroundLibraryItem) => ReactNode;
  sourceLabel: (background: BackgroundLibraryItem) => string;
  onRowMenu: (event: MouseEvent<HTMLElement>, background: BackgroundLibraryItem) => void;
  onFolderMenu: (event: MouseEvent<HTMLElement>, folder: BackgroundLibraryFolder) => void;
}) {
  const { t } = useUiTranslation();
  const localize = useLocalizedUiText();
  return (
    <div className="ov-table-wrap ov-bglib__table">
      {openFolder ? (
        <div className="ov-cl__crumb" data-background-folder-root="">
          <KitFolderCrumb
            backLabel={t("library.sections.backgrounds")}
            folder={{ id: openFolder.id, name: openFolder.name, itemIds: rows.map((row) => row.id) }}
            count={rows.length}
            onBack={onBack}
            onMenu={(event) => onFolderMenu(event, openFolder)}
          />
        </div>
      ) : null}
      <table className="ov-table">
        <thead>
          <tr>
            <th className="ov-table__lead" aria-hidden="true" />
            <th className="ov-table__name">{localize("Name")}</th>
            <th>{t("library.backgrounds.source")}</th>
            <th>{localize("Tags")}</th>
            <th className="ov-table__more" aria-hidden="true" />
          </tr>
        </thead>
        <tbody>
          {folders.map((folder) => {
            const count = library.backgrounds.filter((background) => background.folderId === folder.id).length;
            return (
              <tr
                key={`folder:${folder.id}`}
                className="ov-table__folder"
                data-background-folder-id={folder.id}
                data-ov-folder-id={folder.id}
                onDragOver={library.allowFolderDrop}
                onDrop={(event) => library.handleFolderDrop(event, folder.id)}
                onClick={() => onOpenFolder(folder.id)}
                onContextMenu={(event) => onFolderMenu(event, folder)}
              >
                <td className="ov-table__lead">
                  <KitFolderIcon folder={{ id: folder.id, name: folder.name, itemIds: [] }} />
                </td>
                <td className="ov-table__name">{folder.name}</td>
                <td>{t("ui.overhaul.kit.itemCount", { count })}</td>
                <td />
                <td className="ov-table__more">
                  <KitMoreButton label={localize("Folder actions")} onOpen={(event) => onFolderMenu(event, folder)} />
                </td>
              </tr>
            );
          })}
          {rows.map((background) => {
            const title = backgroundDisplayTitle(background, t);
            return (
              <tr
                key={background.id}
                className={cn(pickedId === background.id && "is-on")}
                aria-selected={pickedId === background.id}
                onClick={() => onPick(background.id)}
                onContextMenu={(event) => onRowMenu(event, background)}
              >
                <td className="ov-table__lead">
                  <span className="ov-thumb ov-bglib__thumb">{renderThumb(background)}</span>
                </td>
                <td className="ov-table__name" title={title}>
                  {background.favorite ? (
                    <Star size={11} fill="currentColor" className="ov-bglib__rowfav" aria-hidden="true" />
                  ) : null}
                  {title}
                </td>
                <td>{sourceLabel(background)}</td>
                <td>
                  <span className="ov-table__clip">{background.tags.length ? background.tags.join(", ") : "—"}</span>
                </td>
                <td className="ov-table__more">
                  <KitMoreButton label={localize("More actions")} onOpen={(event) => onRowMenu(event, background)} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && folders.length === 0 ? (
        <p className="ov-list__empty">{t("ui.panels.backgroundpicker.noBackgroundsMatchThoseFilters")}</p>
      ) : null}
    </div>
  );
}

/** What a version shows, in words: "Rain", "Night", "Rain at sunset". */
function backgroundVersionLabel(
  filename: string,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  return backgroundVersionName(filename, t) || filename;
}

const SHOW_VERSIONS_KEY = "marinara.library.backgrounds.showVersions";

function readShowVersions(): boolean {
  try {
    return localStorage.getItem(SHOW_VERSIONS_KEY) === "1";
  } catch {
    return false;
  }
}

/** A plain picture's versions as small pictures with their names; a click opens one. */
function VersionsRow({
  versions,
  onOpen,
}: {
  versions: readonly BackgroundLibraryItem[];
  onOpen: (id: string) => void;
}) {
  const { t } = useUiTranslation();
  if (!versions.length) return null;
  return (
    <div className="ov-bglib__versions" role="group" aria-label={t("library.backgrounds.versions")}>
      <span className="ov-bglib__versions-label">{t("library.backgrounds.versions")}</span>
      <div className="ov-bglib__versions-row">
        {versions.map((version) => (
          <button
            key={version.id}
            type="button"
            className="ov-bglib__version"
            onClick={() => onOpen(version.id)}
            title={backgroundVersionLabel(version.filename, t)}
          >
            <img
              src={`${version.url}?w=${BACKGROUND_THUMBNAIL_WIDTH}`}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
            />
            <span>{backgroundVersionLabel(version.filename, t)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function BackgroundDetail({
  library,
  background,
  versions,
  versionOf,
  onOpen,
  isDefault,
  onDefault,
  onClose,
}: {
  library: BackgroundLibrary;
  background: BackgroundLibraryItem;
  /** This picture's weather and time of day versions. */
  versions: readonly BackgroundLibraryItem[];
  /** The plain picture, when this is one of its versions. */
  versionOf: { title: string; open: () => void } | null;
  onOpen: (id: string) => void;
  isDefault: boolean;
  onDefault: (on: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useUiTranslation();
  const localize = useLocalizedUiText();
  const editable = isEditable(background);
  const title = backgroundDisplayTitle(background, t);
  const [name, setName] = useState(background.filename.replace(/\.[^.]+$/, ""));
  const [tag, setTag] = useState("");
  const renamed = name.trim() && name.trim() !== background.filename.replace(/\.[^.]+$/, "");
  const suggestions = library.allTags.filter((each) => !background.tags.includes(each));
  return (
    <div className="ov-bglib__detail" data-component="BackgroundDetail" role="region" aria-label={title}>
      <img
        className="ov-bglib__preview"
        src={`${background.url}?w=${CHAT_IMAGE_PREVIEW_WIDTH}`}
        alt=""
        decoding="async"
      />
      <div className="ov-bglib__fields">
        {/* A version is named after its picture: renaming the picture renames its versions with it. */}
        {editable && !versionOf ? (
          <form
            className="ov-bglib__line"
            onSubmit={(event) => {
              event.preventDefault();
              if (renamed) library.renameBackground.mutate({ filename: background.filename, name: name.trim() });
            }}
          >
            <input
              className="ov-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-label={t("ui.panels.backgroundpicker.renameValue1", { value1: title })}
              placeholder={t("ui.panels.backgroundpicker.backgroundNamePlaceholder")}
            />
            <button type="submit" className="ov-btn" disabled={!renamed || library.renameBackground.isPending}>
              {localize("Rename")}
            </button>
          </form>
        ) : (
          <h2 className="ov-bglib__title" title={title}>
            {title}
          </h2>
        )}
        <p className="ov-bglib__meta">
          {t(backgroundSourceLabelKey(background))}
          {background.folderId
            ? " " +
              t("ui.characters.characterversionhistorypanel.value1", {
                value1: library.folders.find((folder) => folder.id === background.folderId)?.name ?? "",
              })
            : ""}
        </p>
        {editable ? (
          <div className="ov-bglib__tags" role="group" aria-label={localize("Tags")}>
            {background.tags.map((each) => (
              <button
                key={each}
                type="button"
                // The same tag pill as the editors' tag fields, without a "#" (QC panel 7, p2-24).
                className="ov-tag"
                onClick={() => void library.removeTag(background.filename, background.tags, each)}
                disabled={library.updateTags.isPending}
                aria-label={t("ui.panels.backgroundpicker.removeTagValue1", { value1: each })}
                title={t("ui.panels.backgroundpicker.removeTagValue1", { value1: each })}
              >
                {each}
                <X size={11} aria-hidden="true" />
              </button>
            ))}
            <form
              className="ov-bglib__tagform"
              onSubmit={(event) => {
                event.preventDefault();
                if (!tag.trim()) return;
                void library.addTag(background.filename, background.tags, tag);
                setTag("");
              }}
            >
              <input
                className="ov-input"
                value={tag}
                list={`bglib-tags-${background.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}
                onChange={(event) => setTag(event.target.value)}
                placeholder={t("ui.panels.backgroundpicker.addTag")}
                aria-label={t("ui.panels.backgroundpicker.addTag")}
              />
              <datalist id={`bglib-tags-${background.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}>
                {suggestions.map((each) => (
                  <option key={each} value={each} />
                ))}
              </datalist>
            </form>
          </div>
        ) : background.tags.length ? (
          <p className="ov-bglib__meta">{background.tags.join(", ")}</p>
        ) : null}
        {versionOf ? (
          <p className="ov-bglib__meta">
            {t("library.backgrounds.versionOf", { version: backgroundVersionLabel(background.filename, t) })}{" "}
            <button type="button" className="ov-bglib__link" onClick={versionOf.open}>
              {versionOf.title}
            </button>
          </p>
        ) : null}
        <VersionsRow versions={versions} onOpen={onOpen} />
        <div className="ov-bglib__actions">
          <button
            type="button"
            className={cn("ov-btn", isDefault && "is-on")}
            aria-pressed={isDefault}
            onClick={() => onDefault(!isDefault)}
          >
            {isDefault ? <Check size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
            {t(isDefault ? "library.backgrounds.isDefault" : "library.backgrounds.useAsDefault")}
          </button>
          <button
            type="button"
            className={cn("ov-btn ov-btn--icon", background.favorite && "is-on")}
            aria-pressed={!!background.favorite}
            title={t(
              background.favorite
                ? "ui.panels.backgroundpicker.removeFromFavorites"
                : "ui.panels.backgroundpicker.addToFavorites",
            )}
            aria-label={t(
              background.favorite
                ? "ui.panels.backgroundpicker.removeFromFavorites"
                : "ui.panels.backgroundpicker.addToFavorites",
            )}
            onClick={() =>
              library.toggleFavorite.mutate({ backgroundId: background.id, favorite: !background.favorite })
            }
          >
            <Star size={14} aria-hidden="true" fill={background.favorite ? "currentColor" : "none"} />
          </button>
          <button
            type="button"
            className="ov-btn ov-btn--icon"
            title={t("ui.panels.backgroundpicker.downloadBackground")}
            aria-label={t("ui.panels.backgroundpicker.downloadBackground")}
            onClick={() => void saveExportUrl(background.url, background.filename)}
          >
            <Download size={14} aria-hidden="true" />
          </button>
          {library.folders.length || background.folderId ? (
            <ToolbarSelect<string>
              value={background.folderId ?? ""}
              onChange={(value) => library.assignBackground(background.id, value || null)}
              label={t("ui.panels.backgroundpicker.moveToFolder")}
              options={[
                { value: "", label: localize("Not in a folder") },
                ...library.folders.map((folder) => ({ value: folder.id, label: folder.name })),
              ]}
            />
          ) : null}
          <span className="ov-bglib__gap" />
          {editable && background.deletable !== false ? (
            <button
              type="button"
              className="ov-btn ov-btn--danger"
              onClick={() =>
                void library.handleDeleteBackground(background).then((deleted) => {
                  // A deleted version goes back to its picture rather than closing the strip.
                  if (deleted && versionOf) versionOf.open();
                })
              }
            >
              <Trash2 size={14} aria-hidden="true" />
              {localize("Delete")}
            </button>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        className="ov-btn ov-btn--icon ov-bglib__close"
        onClick={onClose}
        aria-label={localize("Close")}
        title={localize("Close")}
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

/** A character's or persona's gallery picture: it belongs to them, so it can only be used, not edited here. */
function OwnerDetail({
  background,
  versions,
  onOpen,
  isDefault,
  onDefault,
  onClose,
}: {
  background: OwnerBackground;
  /** Its weather and time of day versions (kept in the library). */
  versions: readonly BackgroundLibraryItem[];
  onOpen: (id: string) => void;
  isDefault: boolean;
  onDefault: (on: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useUiTranslation();
  const localize = useLocalizedUiText();
  return (
    <div className="ov-bglib__detail" data-component="BackgroundDetail" role="region" aria-label={background.title}>
      <img className="ov-bglib__preview" src={background.url} alt="" decoding="async" />
      <div className="ov-bglib__fields">
        <h2 className="ov-bglib__title">{background.title}</h2>
        <p className="ov-bglib__meta">{t("library.backgrounds.fromGallery", { name: background.owner.name })}</p>
        <VersionsRow versions={versions} onOpen={onOpen} />
        <div className="ov-bglib__actions">
          <button
            type="button"
            className={cn("ov-btn", isDefault && "is-on")}
            aria-pressed={isDefault}
            onClick={() => onDefault(!isDefault)}
          >
            {isDefault ? <Check size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
            {t(isDefault ? "library.backgrounds.isDefault" : "library.backgrounds.useAsDefault")}
          </button>
        </div>
      </div>
      <button
        type="button"
        className="ov-btn ov-btn--icon ov-bglib__close"
        onClick={onClose}
        aria-label={localize("Close")}
        title={localize("Close")}
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
