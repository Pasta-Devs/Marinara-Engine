import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { ArrowUpRight, CheckSquare, ChevronRight, FolderPlus, Trash2, X } from "lucide-react";
import { SearchInput } from "../ui/SearchInput";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useMutateSpriteCatalog, useSpriteCatalog, type SpriteInfo } from "../../hooks/use-characters";
import { handleFolderRenameKeyDown, useFolderRenameGesture } from "../../hooks/use-folder-rename-gesture";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { cn } from "../../lib/utils";
import { PanelVirtualList } from "../panels/PanelVirtualList";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { TOUCH_DRAG_PREVIEW_Z_INDEX, useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { useLibraryFolderDrag } from "../../hooks/use-library-folder-drag";
import { insertLibraryItems } from "../../lib/library-order";
import { Checkbox } from "../ui/Checkbox";
import { Select } from "../ui/Select";
import type { WardrobeItem } from "@marinara-engine/shared";
import { PHONE_LAYOUT_QUERY, matchesMediaQuery } from "../../hooks/use-match-media";

const button = "mari-editor-action min-h-[44px]! min-w-[44px]! px-3 md:min-h-9! md:min-w-9!";

function isNeutralSprite(sprite: SpriteInfo) {
  return (
    (sprite.label ?? sprite.expression)
      .replace(/^full_/, "")
      .trim()
      .toLowerCase() === "neutral"
  );
}

export function useSpriteLibrary(ownerId: string, sprites: SpriteInfo[], category: "expressions" | "full-body") {
  const query = useSpriteCatalog(ownerId);
  const mutation = useMutateSpriteCatalog(ownerId);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [selecting, setSelecting] = useState(false);
  const folders = (query.data?.folders ?? []).filter((folder) => folder.category === category);
  useEffect(() => {
    setSelected([]);
    setSelecting(false);
    setSearch("");
  }, [category]);
  const folderIds = new Set(folders.map((folder) => folder.id));
  // Neutral leads: it is the face the others are judged against (and the one shown when nothing is set).
  const available = sprites
    .map((sprite) => (sprite.folderId && !folderIds.has(sprite.folderId) ? { ...sprite, folderId: null } : sprite))
    .sort((a, b) => Number(isNeutralSprite(b)) - Number(isNeutralSprite(a)));
  const counts = new Map<string, number>();
  for (const sprite of available) {
    if (sprite.folderId) counts.set(sprite.folderId, (counts.get(sprite.folderId) ?? 0) + 1);
  }
  const visible = available.filter((sprite) =>
    `${sprite.label ?? sprite.expression} ${sprite.folderName ?? ""}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  useEffect(() => {
    setSelected((current) => {
      const next = current.filter((expression) => visible.some((sprite) => sprite.expression === expression));
      return next.length === current.length ? current : next;
    });
  }, [visible]);
  async function mutate(method: "post" | "patch" | "delete", path: string, body?: unknown) {
    try {
      return await mutation.mutateAsync({
        method,
        path,
        body: path === "folders" && method === "post" ? { ...(body as object), category } : body,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
      return undefined;
    }
  }
  return {
    ownerId,
    category,
    query,
    mutation,
    folders,
    counts,
    search,
    setSearch,
    selected: selected.filter((expression) => visible.some((sprite) => sprite.expression === expression)),
    setSelected,
    selecting,
    setSelecting,
    visible,
    mutate,
    toggle: (expression: string) =>
      setSelected((current) =>
        current.includes(expression) ? current.filter((item) => item !== expression) : [...current, expression],
      ),
  };
}

type Library = ReturnType<typeof useSpriteLibrary>;

/**
 * The editor's wardrobe as the sprite library sees it (#10095): a folder an item links shows a badge that opens that
 * item, and the item's "Show folder" link asks the library to open a folder (`focus`, consumed by `onFocused`).
 */
export type SpriteLibraryWardrobe = {
  /** The editor's draft items, so a link made a moment ago shows before saving. */
  items: readonly WardrobeItem[];
  onOpenItem: (itemId: string) => void;
  focus?: { folderId: string; nonce: number } | null;
  onFocused?: (element: HTMLElement) => void;
  /** Drops a pending folder request, e.g. when the user picks another sprite tab while it loads. */
  onCancelFocus?: () => void;
};

/** The items that link a folder, or the folder of the same name in the other family (the narrowing pairs them). */
function wardrobeItemsForFolder(
  folder: Library["folders"][number],
  allFolders: readonly Library["folders"][number][],
  items: readonly WardrobeItem[],
): WardrobeItem[] {
  const name = folder.name.trim().toLowerCase();
  const namesakes = new Set(
    allFolders.filter((entry) => entry.name.trim().toLowerCase() === name).map((entry) => entry.id),
  );
  namesakes.add(folder.id);
  return items.filter((item) => item.spriteFolderId && namesakes.has(item.spriteFolderId));
}

export function SpriteFolderSelect({
  library,
  sprite,
  busy = false,
}: {
  library: Library;
  sprite: SpriteInfo;
  busy?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="block space-y-1 text-xs font-medium">
      <span>{t("sprites.library.folder")}</span>
      <Select
        label={t("sprites.library.folder")}
        className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm"
        value={library.folders.some((folder) => folder.id === sprite.folderId) ? sprite.folderId! : "unfiled"}
        disabled={busy || library.mutation.isPending || !library.query.data}
        onChange={(next) =>
          void library.mutate("post", "move", {
            expressions: [sprite.expression],
            folderId: next === "unfiled" ? null : next,
          })
        }
        options={[
          { value: "unfiled", label: t("sprites.library.unfiled") },
          ...library.folders.map((folder) => ({ value: folder.id, label: folder.name })),
        ]}
      />
    </div>
  );
}

export function SpriteLibraryShell({
  library,
  children,
  toolbar,
  selectionActions,
  busy = false,
}: {
  library: Library;
  children: ReactNode;
  toolbar?: ReactNode;
  selectionActions?: ReactNode;
  busy?: boolean;
}) {
  const { t } = useTranslation();
  const label = (key: string) => t(`sprites.library.${key}`);
  const allSelected =
    library.visible.length > 0 && library.visible.every((sprite) => library.selected.includes(sprite.expression));
  return (
    <div
      className="group/sprite-library @container/sprite-library min-w-0 space-y-4 [overflow-wrap:anywhere]"
      data-sprite-library
      data-sprite-owner={library.ownerId}
      aria-busy={library.query.isPending}
    >
      {toolbar && <div className="flex flex-wrap items-center justify-between gap-3">{toolbar}</div>}
      <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center md:gap-3">
        <SearchInput
          value={library.search}
          onChange={(value) => {
            library.setSearch(value);
            library.setSelected([]);
          }}
          label={label("search")}
          placeholder={label("search")}
          className="col-span-2 min-w-0 md:min-h-8 md:min-w-40 md:flex-1"
        />
        <button
          type="button"
          className={button}
          disabled={busy || (!library.selecting && library.visible.length === 0)}
          aria-pressed={library.selecting}
          onClick={() => {
            library.setSelecting(!library.selecting);
            library.setSelected([]);
          }}
        >
          {library.selecting ? <X size={16} /> : <CheckSquare size={16} />}
          {library.selecting ? label("cancel") : t("settings.common.select")}
        </button>
        <button
          type="button"
          className={button}
          disabled={busy || library.query.isPending || library.mutation.isPending}
          onClick={() => {
            const names = new Set(library.folders.map((folder) => folder.name.toLowerCase()));
            const baseName = label("unnamedFolder");
            let name = baseName;
            let index = 2;
            while (names.has(name.toLowerCase())) name = `${baseName} ${index++}`;
            void library.mutate("post", "folders", { name });
          }}
        >
          <FolderPlus size={16} />
          {label("newFolder")}
        </button>
      </div>
      {library.query.isError && (
        <p role="alert" className="text-sm text-[var(--marinara-app-accent-static)]">
          {label("loadError")}
        </p>
      )}
      {library.selecting && (
        <div className="grid grid-cols-2 items-stretch gap-2 text-xs md:flex md:flex-wrap md:items-center">
          <button
            type="button"
            className={cn(button, "col-span-2 w-full md:w-44")}
            disabled={busy || library.visible.length === 0}
            onClick={() => library.setSelected(allSelected ? [] : library.visible.map((sprite) => sprite.expression))}
          >
            <CheckSquare size={14} />
            {label(allSelected ? "deselectAllSprites" : "selectAllSprites")}
          </button>
          <div className="contents max-md:[&>button]:w-full">{selectionActions}</div>
          <span className="ml-auto min-h-4 text-right max-md:col-span-2 md:min-h-0" aria-live="polite">
            {library.selected.length > 0 && t("sprites.library.selected", { count: library.selected.length })}
          </span>
        </div>
      )}

      {children}
    </div>
  );
}
// The grabbed tile goes first: it is the one kept mounted while it scrolls away.
const grabbedFirst = (list: string[], grabbed: string) => [grabbed, ...list.filter((item) => item !== grabbed)];

const dragType = "application/x-marinara-sprites";
export function SpriteFolderGrid({
  library,
  renderSprite,
  busy = false,
  wardrobe,
}: {
  library: Library;
  renderSprite: (sprite: SpriteInfo) => ReactNode;
  busy?: boolean;
  wardrobe?: SpriteLibraryWardrobe;
}) {
  const { t } = useTranslation();
  const [target, setTarget] = useState<string | null | undefined>();
  const [draggedExpressions, setDraggedExpressions] = useState<string[]>([]);
  const dragPreview = useRef<HTMLElement | null>(null);
  const dragOffset = useRef({ x: 0, y: 0 });
  const spriteDragging = draggedExpressions.length > 0;
  const showMoveOutTarget =
    spriteDragging &&
    library.visible.some((sprite) => Boolean(sprite.folderId) && draggedExpressions.includes(sprite.expression));
  const suppressClick = useRef(false);
  const touchInput = useRef(false);
  const disabled = busy || library.mutation.isPending || !library.query.data;
  const focusNonce = wardrobe?.focus?.nonce;
  useEffect(() => {
    // The wardrobe's "Show folder" must not wait behind a search that filters its folder out (#10095).
    if (focusNonce !== undefined) library.setSearch("");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per request
  }, [focusNonce]);
  const folders = library.folders.slice().reverse();
  const folderDrag = useLibraryFolderDrag(`sprite-${library.ownerId}-${library.category}`, (ids, target, edge) => {
    if (disabled) return;
    const orderedIds = insertLibraryItems(
      folders.map((folder) => folder.id),
      ids,
      target,
      edge,
    );
    if (orderedIds.every((id, index) => id === folders[index]?.id)) return;
    void library.mutate("post", "folders/reorder", { category: library.category, orderedIds });
  });
  const { startTouchDrag } = useTouchFolderDrag({
    getDragIds: (expression) => (library.selected.includes(expression) ? library.selected : [expression]),
    onActivate: (expression) => {
      suppressClick.current = true;
      setDraggedExpressions(
        grabbedFirst(library.selected.includes(expression) ? library.selected : [expression], expression),
      );
    },
    onDrop: (_expression, x, y, expressions) => {
      const hit = document.elementFromPoint(x, y);
      const folder = hit?.closest<HTMLElement>("[data-sprite-folder]");
      const root = hit?.closest("[data-sprite-loose]");
      if (
        !disabled &&
        (folder || root) &&
        hit?.closest("[data-sprite-library]")?.getAttribute("data-sprite-owner") === library.ownerId
      ) {
        const folderId = folder?.dataset.spriteFolder ?? null;
        if (!folderId || library.folders.some((item) => item.id === folderId))
          void library.mutate("post", "move", { expressions, folderId });
      }
      setDraggedExpressions([]);
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 0);
    },
    onCancel: () => {
      setDraggedExpressions([]);
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 0);
    },
  });
  useEffect(() => {
    const movePreview = (event: globalThis.DragEvent) => {
      if (!dragPreview.current || (!event.clientX && !event.clientY)) return;
      dragPreview.current.style.left = `${event.clientX - dragOffset.current.x}px`;
      dragPreview.current.style.top = `${event.clientY - dragOffset.current.y}px`;
    };
    window.addEventListener("dragover", movePreview, true);
    return () => {
      window.removeEventListener("dragover", movePreview, true);
      dragPreview.current?.remove();
      dragPreview.current = null;
    };
  }, []);
  function accepts(e: DragEvent) {
    return !disabled && e.dataTransfer.types.includes(dragType);
  }
  async function drop(e: DragEvent, folderId: string | null) {
    e.preventDefault();
    e.stopPropagation();
    dragPreview.current?.remove();
    dragPreview.current = null;
    setDraggedExpressions([]);
    setTarget(undefined);
    if (disabled) return;
    try {
      const payload = JSON.parse(e.dataTransfer.getData(dragType));
      if (
        payload.ownerId !== library.ownerId ||
        !Array.isArray(payload.expressions) ||
        !payload.expressions.length ||
        !payload.expressions.every(
          (expression: unknown) =>
            typeof expression === "string" && library.visible.some((sprite) => sprite.expression === expression),
        )
      )
        return;
      if (folderId && !library.folders.some((folder) => folder.id === folderId)) return;
      await library.mutate("post", "move", { expressions: payload.expressions, folderId });
    } catch {
      /* Ignore foreign or malformed drag data. */
    }
  }
  const tile = (sprite: SpriteInfo) => (
    <div
      key={sprite.expression}
      data-sprite-expression={sprite.expression}
      data-drag-kind="sprite"
      data-drag-id={sprite.expression}
      onPointerDown={(event) => {
        touchInput.current = event.pointerType === "touch" && matchesMediaQuery(PHONE_LAYOUT_QUERY);
      }}
      onTouchStart={(event) => {
        if (matchesMediaQuery(PHONE_LAYOUT_QUERY)) {
          touchInput.current = true;
          if (!disabled) startTouchDrag(event, sprite.expression, { sourceElement: event.currentTarget });
        }
      }}
      onContextMenu={(event) => {
        if (touchInput.current) event.preventDefault();
      }}
      onClickCapture={(event) => {
        if (suppressClick.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      draggable={!disabled}
      className={cn(
        "max-md:touch-pan-y max-md:select-none max-md:[-webkit-touch-callout:none] max-md:[&_*]:[-webkit-touch-callout:none] max-md:[&_img]:[-webkit-user-drag:none] max-md:[&_img]:select-none",
        draggedExpressions.includes(sprite.expression) && "opacity-50",
      )}
      onDragStart={(e) => {
        if (disabled || touchInput.current) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.effectAllowed = "move";
        const source = e.currentTarget;
        const expressions = library.selected.includes(sprite.expression) ? library.selected : [sprite.expression];
        const bounds = source.getBoundingClientRect();
        dragOffset.current = { x: e.clientX - bounds.left, y: e.clientY - bounds.top };
        dragPreview.current?.remove();
        const visualProperties = [
          "color",
          "background-color",
          "background-image",
          "border-top-color",
          "border-right-color",
          "border-bottom-color",
          "border-left-color",
          "box-shadow",
          "opacity",
          "filter",
          "font-family",
          "font-size",
          "font-weight",
          "line-height",
          "letter-spacing",
        ];
        function cloneTile(tile: HTMLElement) {
          const clone = tile.cloneNode(true) as HTMLElement;
          const originals = [tile, ...tile.querySelectorAll<HTMLElement | SVGElement>("*")];
          const copies = [clone, ...clone.querySelectorAll<HTMLElement | SVGElement>("*")];
          originals.forEach((original, index) => {
            const style = getComputedStyle(original);
            for (const property of visualProperties)
              copies[index]?.style.setProperty(property, style.getPropertyValue(property));
          });
          return clone;
        }
        const preview = cloneTile(source);
        preview.dataset.spriteDragPreview = "";
        preview.setAttribute("aria-hidden", "true");
        preview.inert = true;
        const sourceStyle = getComputedStyle(source);
        for (const property of sourceStyle) {
          if (property.startsWith("--")) preview.style.setProperty(property, sourceStyle.getPropertyValue(property));
        }
        const otherSources = Array.from(
          source.closest("[data-sprite-library]")?.querySelectorAll<HTMLElement>("[data-sprite-expression]") ?? [],
        ).filter((element) => element !== source && expressions.includes(element.dataset.spriteExpression ?? ""));
        otherSources.forEach((other, index) => {
          const copy = cloneTile(other);
          Object.assign(copy.style, {
            position: "absolute",
            left: `${((index + 1) % 4) * (bounds.width + 8)}px`,
            top: `${Math.floor((index + 1) / 4) * (bounds.height + 8)}px`,
            width: `${bounds.width}px`,
            opacity: "1",
          });
          preview.appendChild(copy);
        });
        Object.assign(preview.style, {
          position: "fixed",
          left: `${bounds.left}px`,
          top: `${bounds.top}px`,
          width: `${bounds.width}px`,
          height: `${bounds.height}px`,
          pointerEvents: "none",
          zIndex: TOUCH_DRAG_PREVIEW_Z_INDEX,
          opacity: "1",
          margin: "0",
          backgroundColor: sourceStyle.getPropertyValue("--background").trim(),
          borderRadius: source.firstElementChild ? getComputedStyle(source.firstElementChild).borderRadius : "",
        });
        document.body.appendChild(preview);
        dragPreview.current = preview;
        const transparent = document.createElement("canvas");
        transparent.width = 1;
        transparent.height = 1;
        e.dataTransfer.setDragImage(transparent, 0, 0);
        e.dataTransfer.setData(
          dragType,
          JSON.stringify({
            ownerId: library.ownerId,
            expressions,
          }),
        );
        setDraggedExpressions(grabbedFirst(expressions, sprite.expression));
      }}
      onDragEnd={() => {
        dragPreview.current?.remove();
        dragPreview.current = null;
        setDraggedExpressions([]);
        setTarget(undefined);
      }}
    >
      {renderSprite(sprite)}
    </div>
  );
  const grid = (key: string, sprites: SpriteInfo[]) => {
    const dragged = sprites.findIndex((sprite) => sprite.expression === draggedExpressions[0]);
    return (
      <PanelVirtualList
        listKey={`sprites:${library.ownerId}:${library.category}:${key}`}
        count={sprites.length}
        getItemKey={(index) => sprites[index]!.expression}
        renderRow={(index) => tile(sprites[index]!)}
        estimateSize={180}
        gap={8}
        columns={(width) => (width >= 576 ? 4 : width >= 448 ? 3 : 2)}
        pinnedIndex={dragged >= 0 ? dragged : undefined}
      />
    );
  };
  const zone = (id: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (accepts(e)) {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "move";
        setTarget(id);
      }
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) setTarget(undefined);
    },
    onDrop: (e: DragEvent) => void drop(e, id),
  });
  return (
    <div className="space-y-4">
      {library.search && library.visible.length === 0 && (
        <p className="py-6 text-center text-sm text-[var(--muted-foreground)]">{t("sprites.library.noMatches")}</p>
      )}
      {library.folders.length > 0 && (
        <div className="space-y-1">
          {folders
            .filter((folder) => !library.search || library.visible.some((sprite) => sprite.folderId === folder.id))
            .map((folder) => (
              <SpriteInlineFolder
                key={folder.id}
                library={library}
                current={folder}
                busy={disabled}
                highlighted={target === folder.id}
                zone={zone(folder.id)}
                folderDragBindings={folderDrag.bind(folder.id)}
                wardrobeItems={
                  wardrobe ? wardrobeItemsForFolder(folder, library.query.data?.folders ?? [], wardrobe.items) : []
                }
                onOpenWardrobeItem={wardrobe?.onOpenItem}
                focusNonce={wardrobe?.focus?.folderId === folder.id ? wardrobe.focus.nonce : undefined}
                onFocused={wardrobe?.onFocused}
              >
                {grid(
                  folder.id,
                  library.visible.filter((sprite) => sprite.folderId === folder.id),
                )}
              </SpriteInlineFolder>
            ))}
        </div>
      )}
      <div
        {...zone(null)}
        data-sprite-loose
        data-sprite-folder-root
        aria-label={t("sprites.library.loose")}
        className={cn(
          "min-h-12 rounded-xl border border-transparent transition-colors",
          spriteDragging &&
            "border-dashed border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-highlight-bg)]",
        )}
      >
        {(showMoveOutTarget ||
          (!spriteDragging && library.folders.length > 0 && !library.visible.some((sprite) => !sprite.folderId))) && (
          <p
            data-sprite-loose-hint
            className="pointer-events-none p-3 text-center text-xs text-[var(--muted-foreground)]"
          >
            {t("sprites.library.dropLoose")}
          </p>
        )}
        {library.visible.some((sprite) => !sprite.folderId) && (
          <div className={cn("p-3", showMoveOutTarget && "pt-0")}>
            {grid(
              "loose",
              library.visible.filter((sprite) => !sprite.folderId),
            )}
          </div>
        )}
      </div>
    </div>
  );
}
function SpriteInlineFolder({
  library,
  current,
  busy,
  highlighted,
  zone,
  folderDragBindings,
  wardrobeItems,
  onOpenWardrobeItem,
  focusNonce,
  onFocused,
  children,
}: {
  library: Library;
  current: Library["folders"][number];
  busy: boolean;
  highlighted: boolean;
  zone: { onDragOver: (e: DragEvent) => void; onDragLeave: (e: DragEvent) => void; onDrop: (e: DragEvent) => void };
  folderDragBindings: ReturnType<ReturnType<typeof useLibraryFolderDrag>["bind"]>;
  wardrobeItems: WardrobeItem[];
  onOpenWardrobeItem?: (itemId: string) => void;
  /** Set when the wardrobe's "Show folder" asked for this folder: it opens and reports its element once. */
  focusNonce?: number;
  onFocused?: (element: HTMLElement) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const label = (key: string) => t(`sprites.library.${key}`);
  const [open, setOpen] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const latestOnFocused = useRef(onFocused);
  latestOnFocused.current = onFocused;
  useEffect(() => {
    if (focusNonce === undefined) return;
    setOpen(true);
    if (sectionRef.current) latestOnFocused.current?.(sectionRef.current);
  }, [focusNonce]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(current.name);
  const gesture = useFolderRenameGesture();
  const contentId = useId();
  const beginRename = () => {
    setDraft(current.name);
    setEditing(true);
  };
  const rename = () => {
    const name = draft.trim();
    setEditing(false);
    if (name && name !== current.name) void library.mutate("patch", "folders/" + current.id, { name });
  };
  const expanded = open || Boolean(library.search);
  return (
    <section
      {...folderDragBindings}
      onMouseDown={(event) => {
        if (!busy && !editing && event.currentTarget.firstElementChild?.contains(event.target as Node))
          folderDragBindings.onMouseDown(event);
      }}
      onTouchStart={(event) => {
        if (!busy && !editing && event.currentTarget.firstElementChild?.contains(event.target as Node))
          folderDragBindings.onTouchStart(event);
      }}
      {...zone}
      ref={sectionRef}
      data-sprite-folder={current.id}
      data-sprite-folder-id={current.id}
      data-drag-target={highlighted ? "inside" : undefined}
      className="group/sprite-folder min-w-0 rounded-lg transition-colors max-md:touch-pan-y"
    >
      <div
        className={cn(
          "mari-sprite-folder-row group relative flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--sidebar)] px-2 py-1.5 hover:bg-[var(--sidebar-accent)]/40 group-data-[drag-target=inside]/sprite-folder:border-[var(--marinara-chat-chrome-button-border-active)] group-data-[drag-target=inside]/sprite-folder:bg-[var(--marinara-chat-chrome-highlight-bg)] group-data-[drag-target=inside]/sprite-folder:text-[var(--marinara-chat-chrome-button-text-active)] md:min-h-9",
          expanded && "rounded-b-none",
        )}
      >
        <div
          role="button"
          tabIndex={0}
          aria-label={current.name}
          aria-expanded={expanded}
          aria-controls={contentId}
          data-drag-surface
          className="flex min-h-9 min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-medium"
          onClick={(event) => {
            if (!editing && !library.search)
              gesture(current.id, event, { onSingleClick: () => setOpen(!open), onRename: beginRename });
          }}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget || editing || library.search) return;
            handleFolderRenameKeyDown(event, { onSingleClick: () => setOpen(!open), onRename: beginRename });
          }}
        >
          <ChevronRight
            size="0.75rem"
            className={cn(
              "mari-chrome-accent-icon mari-accent-animated shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none",
              expanded && "rotate-90",
            )}
          />
          {editing ? (
            <input
              autoFocus
              aria-label={label("folderName")}
              // eslint-disable-next-line marinara/focus-visible-ring -- shown only while focused (blur ends the rename), so ring-1 is its focus ring
              className="min-w-0 flex-1 rounded bg-transparent px-1 outline-none ring-1 ring-[var(--border)]"
              maxLength={100}
              value={draft}
              onClick={(event) => event.stopPropagation()}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
                if (event.key === "Escape") {
                  event.preventDefault();
                  setEditing(false);
                }
              }}
              onBlur={rename}
            />
          ) : (
            <span className="min-w-0 flex-1 break-words">{current.name}</span>
          )}
          {(library.counts.get(current.id) ?? 0) > 0 && (
            <span className="mari-chrome-text-muted text-[0.625rem] font-normal">{library.counts.get(current.id)}</span>
          )}
        </div>
        {wardrobeItems.length > 0 && (
          <SpriteFolderWardrobeBadges items={wardrobeItems} onOpenItem={onOpenWardrobeItem} />
        )}
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md p-2 text-[var(--muted-foreground)] opacity-0 transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100 md:min-h-7 md:min-w-7 [@media(pointer:coarse)]:opacity-100"
          aria-label={label("removeFolder")}
          disabled={busy}
          onClick={async () => {
            if (
              await showConfirmDialog({
                title: label("removeFolder"),
                message: label("removeFolderMessage"),
                confirmLabel: label("removeFolder"),
                tone: "destructive",
              })
            )
              await library.mutate("delete", "folders/" + current.id);
          }}
        >
          <Trash2 size="0.75rem" />
        </button>
      </div>
      <SmoothFolderContent
        open={expanded}
        className={cn(
          "rounded-b-lg bg-[var(--marinara-chat-chrome-highlight-bg)]",
          expanded && "border border-t-0 border-[var(--marinara-editor-border)]",
        )}
        innerClassName="p-3"
      >
        <div id={contentId}>
          {children}
          {!library.counts.get(current.id) && (
            <p className="p-3 text-center text-xs text-[var(--muted-foreground)]">{label("emptyFolder")}</p>
          )}
        </div>
      </SmoothFolderContent>
    </section>
  );
}
export function SpriteSelection({
  library,
  sprite,
  disabled = false,
}: {
  library: Library;
  sprite: SpriteInfo;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  if (!library.selecting) return null;
  return (
    <label className="absolute left-2 top-2 z-10 flex h-[44px] w-[44px] items-center justify-center rounded-lg bg-[var(--card)]/90 md:h-9 md:w-9">
      <Checkbox
        disabled={disabled}
        checked={library.selected.includes(sprite.expression)}
        onChange={() => library.toggle(sprite.expression)}
        aria-label={t("sprites.library.selectSpriteInFolder", {
          name: (sprite.label ?? sprite.expression).replace(/^full_/u, "").replace(/_/gu, " "),
          folder: sprite.folderName ?? t("sprites.library.unfiled"),
        })}
      />
    </label>
  );
}

/**
 * "Outfit · White Raven" / "Form · Possessed" on a folder a wardrobe item links (#10095). Styled like the wardrobe
 * item's own mode chip (CardWardrobe); each opens its item in the editor. Kept off the row's toggle, rename and drag.
 */
function SpriteFolderWardrobeBadges({
  items,
  onOpenItem,
}: {
  items: WardrobeItem[];
  onOpenItem?: (itemId: string) => void;
}) {
  const { t } = useTranslation();
  const shown = items.slice(0, 2);
  const hidden = items.slice(2);
  const keepOffRow = { onMouseDown: stop, onTouchStart: stop, onPointerDown: stop };
  const nameOf = (item: WardrobeItem) =>
    item.name ||
    t(item.mode === "transformation" ? "ui.cards.wardrobe.modeTransformation" : "ui.cards.wardrobe.modeOutfit");
  // The editor tokens directly: the shell remaps the generic muted/border classes with a stronger selector, which
  // would beat the hover below (globals.css .mari-editor-shell bridge).
  const chip =
    "max-w-[14rem] truncate rounded-full border border-[var(--marinara-editor-border,var(--border))] px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--marinara-editor-muted,var(--muted-foreground))]";
  return (
    <div className="flex min-w-0 shrink items-center gap-1" {...keepOffRow}>
      {shown.map((item) => {
        const transformation = item.mode === "transformation";
        const mode = t(transformation ? "ui.cards.wardrobe.modeTransformation" : "ui.cards.wardrobe.modeOutfit");
        const name = nameOf(item);
        return (
          <button
            key={item.id}
            type="button"
            disabled={!onOpenItem}
            onClick={(event) => {
              event.stopPropagation();
              onOpenItem?.(item.id);
            }}
            aria-label={t(transformation ? "sprites.library.openWardrobeForm" : "sprites.library.openWardrobeOutfit", {
              name,
            })}
            title={t(transformation ? "sprites.library.openWardrobeForm" : "sprites.library.openWardrobeOutfit", {
              name,
            })}
            className="group/badge inline-flex min-h-11 min-w-0 items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] md:min-h-7"
          >
            {/* The arrow says it jumps elsewhere, like "See in Organizer" (AgentUpdateDialog). */}
            <span
              className={cn(
                chip,
                "inline-flex items-center gap-1 transition-colors group-hover/badge:border-[var(--marinara-editor-accent)] group-hover/badge:text-[var(--foreground)] group-focus-visible/badge:text-[var(--foreground)]",
              )}
            >
              <span className="min-w-0 truncate">{t("sprites.library.wardrobeBadge", { mode, name })}</span>
              <ArrowUpRight size="0.625rem" className="shrink-0" aria-hidden="true" />
            </span>
          </button>
        );
      })}
      {hidden.length > 0 && (
        <span className={chip} title={hidden.map(nameOf).join(", ")}>
          {t("sprites.library.wardrobeBadgeMore", { count: hidden.length })}
        </span>
      )}
    </div>
  );
}

function stop(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}
