// ──────────────────────────────────────────────
// Chat: the composer menu behind the plus button (shared by ChatInput and ConversationInput)
//
// As in Professor Mari's composer (MariAttachButton), the plus button opens a menu: "Attach files or photos" first, then
// the composer's own sections. On a computer it is a Popover above the plus button, on the same blurred card as the
// composer's other lists (the `/` list in SlashCommandPopover, the @ list), so the two read as one composer; on a
// touch phone it is a Modal bottom sheet, as QuickSwitcherMobile beside it opens, with the grab handle and
// pull-to-close and no title (soup's Menu sheet).
//
// The top level shows Attach, then the rows pinned for this chat mode, then More. More is a submenu that swaps in place
// (a back row on top, as Professor Mari's @ list drills in): every row, each with a pin that keeps it on the top level
// or moves it back, and a grip to reorder the pinned ones, the way a message's More actions work. A row can carry
// `children` and opens them the same way.
// ──────────────────────────────────────────────
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { ChevronLeft, GripVertical, MoreHorizontal, Paperclip, Pin, Plus, WandSparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import {
  reorderComposerMenuPins,
  splitComposerMenuRows,
  toggleComposerMenuPin,
  type ComposerMenuMode,
} from "../../../lib/composer-menu-pins";
import { getTouchReorderDropIndex } from "../../../lib/touch-reorder";
import { useTouchFolderDrag } from "../../../hooks/use-touch-folder-drag";
import { useUIStore } from "../../../stores/ui.store";
import { Modal } from "../../ui/Modal";
import { handleMenuKeyDown, MenuItems, Popover, type MenuItem } from "../../ui/Popover";
import { NARROW_TOUCH_PHONE_QUERY } from "../../../hooks/use-match-media";

/** A menu row the saved pins can name: `id` is stable (the command), and `children` open in place as a submenu. */
export interface ComposerMenuItem extends MenuItem {
  id: string;
  children?: ComposerMenuItem[];
}

export interface ComposerMenuSection {
  id: string;
  title: string;
  items: ComposerMenuItem[];
}

const MORE_ID = "more";
const BACK_ID = "back";
const ROW_TOOL_CLASS =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--marinara-chat-message-action-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:text-[var(--marinara-chat-message-action-text-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]";
const noop = () => {};

interface ComposerMenuProps {
  fileInputRef: RefObject<HTMLInputElement | null>;
  /** The chat mode, whose saved pins say which rows sit on the top level. */
  mode: ComposerMenuMode;
  /** Lights the plus button while files are attached. */
  hasAttachments: boolean;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  /** Extra classes for the plus button: roleplay adds its disabled look, Conversation adds `shrink-0`. */
  className?: string;
  /** The composer's own sections, shown after Attach. */
  sections?: ComposerMenuSection[];
  /** Opens the Generate a picture form; the Attach section shows its row only when given. */
  onGeneratePicture?: () => void;
}

/** A touch phone gets the bottom sheet, as ContextMenu does: rows a thumb can hit, no hunting near the finger. */
function isTouchPhone(view: Window): boolean {
  return view.matchMedia(NARROW_TOUCH_PHONE_QUERY).matches;
}

export function ComposerMenu({
  fileInputRef,
  mode,
  hasAttachments,
  onFileChange,
  disabled,
  className,
  sections = [],
  onGeneratePicture,
}: ComposerMenuProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<null | "popover" | "sheet">(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Where the phone sheet hands focus back on closing: the plus button, or wherever a row put it.
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const pins = useUIStore((state) => state.composerMenuPins[mode]);
  const setPins = useUIStore((state) => state.setComposerMenuPins);
  // The open submenus, outermost first: [] is the top level, ["more"] is More, then the ids of rows opened inside.
  const [path, setPath] = useState<string[]>([]);
  // The row to focus once the list swaps: the parent when going back, else (null) the first row.
  const pendingFocusRef = useRef<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  // A menu left open when the composer turns busy (roleplay disables the plus button while a reply streams) closes,
  // so its rows can't run a command a typed one would wait for.
  useEffect(() => {
    if (disabled) setOpen(null);
  }, [disabled]);

  useEffect(() => {
    if (!open) setPath([]);
  }, [open]);

  // Opening, or swapping to a submenu, moves focus to the first row (to the parent row when going back), as the message
  // More menu does, so the arrow keys work at once. A frame later: the Popover stays hidden until it is placed, and a
  // hidden button takes no focus.
  useEffect(() => {
    if (!open) return;
    const parentId = pendingFocusRef.current;
    pendingFocusRef.current = null;
    const frame = requestAnimationFrame(() => {
      const list = listRef.current;
      const parent = parentId
        ? list?.querySelector<HTMLButtonElement>(`button[data-menu-item-id="${CSS.escape(parentId)}"]`)
        : null;
      const target =
        parent ?? list?.querySelector<HTMLButtonElement>(`button:not(:disabled):not([data-menu-item-id="${BACK_ID}"])`);
      target?.focus({ preventScroll: true });
      // Back from a submenu: the longer list was redrawn at the top, so bring the row you came from into view.
      if (parent) parent.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, path]);

  // The file input stays mounted outside the menu: the Attach row clicks it inside its own click, which keeps the
  // browser's permission to open the file picker.
  const attachSection: ComposerMenuSection = {
    id: "attach",
    title: t("chat.input.menu.sections.attach"),
    items: [
      {
        id: "attachFiles",
        label: t("chat.input.menu.attachFiles"),
        hint: t("chat.input.menu.attachFilesHint"),
        icon: <Paperclip size="1rem" aria-hidden="true" />,
        onSelect: () => fileInputRef.current?.click(),
      },
      ...(onGeneratePicture
        ? [
            {
              id: "generatePicture",
              label: t("chat.input.menu.generatePicture"),
              hint: t("chat.input.menu.generatePictureHint"),
              icon: <WandSparkles size="1rem" aria-hidden="true" />,
              opensDialog: true,
              onSelect: onGeneratePicture,
            },
          ]
        : []),
    ],
  };
  const commandSections = sections.filter((section) => section.items.length > 0);
  // Every row this chat offers, in default order: what a pin or a reorder is measured against.
  const available = commandSections.flatMap((section) => section.items.map((item) => item.id));
  const pinnedIdsOf = (section: ComposerMenuSection) =>
    splitComposerMenuRows(section.items, pins).pinned.map((item) => item.id);

  // A row that moves focus (one that types a command puts it in the box) keeps it: the sheet hands focus back there
  // rather than to the plus button, so the phone keyboard it opened stays open. The Popover leaves focus outside alone.
  const keepRowFocus = (item: MenuItem): MenuItem => ({
    ...item,
    onSelect: () => {
      item.onSelect();
      const active = listRef.current?.ownerDocument.activeElement as HTMLElement | null | undefined;
      if (active && active !== active.ownerDocument.body && !listRef.current?.contains(active)) {
        restoreFocusRef.current = active;
      }
    },
  });
  const openSubmenu = (next: string[]) => {
    pendingFocusRef.current = null;
    setPath(next);
  };
  const goBack = () => {
    pendingFocusRef.current = path.at(-1) ?? null;
    setPath(path.slice(0, -1));
  };
  // A row with children opens them in place and the menu stays; any other row runs as it always has.
  const asRow = (item: ComposerMenuItem, parents: string[]): MenuItem =>
    item.children?.length
      ? { ...item, opensDialog: false, opensSubmenu: true, onSelect: () => openSubmenu([...parents, item.id]) }
      : keepRowFocus(item);

  // Where the path leads: the top level, More, or the children of a row opened inside (a vanished row falls back to the top).
  const inMore = path[0] === MORE_ID;
  const trail = inMore ? path.slice(1) : path;
  let opened: ComposerMenuItem | undefined;
  let level: ComposerMenuItem[] = commandSections.flatMap((section) => section.items);
  for (const id of trail) {
    opened = level.find((item) => item.id === id);
    level = opened?.children ?? [];
    if (!opened) break;
  }
  const childrenOf = trail.length > 0 && opened ? opened : null;
  const view = childrenOf ? "children" : inMore && trail.length === 0 ? "more" : "top";
  const backRow = (name: string): MenuItem => ({
    id: BACK_ID,
    label: name,
    hint: t("chat.input.menu.back"),
    icon: <ChevronLeft size="1rem" aria-hidden="true" />,
    onSelect: goBack,
  });

  const move = (section: ComposerMenuSection, id: string, to: number) =>
    setPins(mode, reorderComposerMenuPins(pins, available, pinnedIdsOf(section), id, to));
  // A pin or a keyboard move re-renders the row (between lists, or to a new place), which can drop focus; put it back
  // on the same control of that row, scrolled into view inside the panel (an unpin can land below its fold).
  const refocus = (id: string, control: "grip" | "pin") =>
    requestAnimationFrame(() => {
      const target = listRef.current?.querySelector<HTMLElement>(
        `[data-composer-menu-row="${CSS.escape(id)}"] [data-composer-menu-${control}]`,
      );
      target?.scrollIntoView({ block: "nearest" });
      target?.focus({ preventScroll: true });
    });
  const { startTouchDrag, startMouseDrag } = useTouchFolderDrag({
    onActivate: setDraggingId,
    onCancel: () => setDraggingId(null),
    onDrop: (id, x, y) => {
      setDraggingId(null);
      const section = commandSections.find((candidate) => candidate.items.some((item) => item.id === id));
      if (!section) return;
      const to = getTouchReorderDropIndex({
        x,
        y,
        itemSelector: `[data-touch-reorder-item="composer-menu-${section.id}"]`,
        rootSelector: `[data-composer-menu-pinned="${section.id}"]`,
        itemCount: pinnedIdsOf(section).length,
      });
      if (to !== null) move(section, id, to);
    },
  });

  const renderMoreRow = (section: ComposerMenuSection, item: ComposerMenuItem, at: number | null) => {
    const isPinned = at !== null;
    const name = item.label;
    const startDrag = (event: ReactMouseEvent<HTMLElement> | ReactTouchEvent<HTMLElement>) => {
      const options = {
        allowInteractiveTarget: true,
        sourceElement: event.currentTarget.closest<HTMLElement>(`[data-touch-reorder-item]`),
      };
      if ("touches" in event) startTouchDrag(event, item.id, options);
      else startMouseDrag(event, item.id, options);
    };
    return (
      <div
        key={item.id}
        data-composer-menu-row={item.id}
        data-touch-reorder-item={isPinned ? `composer-menu-${section.id}` : undefined}
        data-touch-reorder-index={isPinned ? at : undefined}
        className={cn("flex items-center gap-0.5", draggingId === item.id && "opacity-40")}
      >
        <div className="min-w-0 flex-1">
          <MenuItems items={[asRow(item, [MORE_ID])]} onClose={close} sheet={sheet} />
        </div>
        {isPinned && (
          <button
            type="button"
            aria-label={t("chat.input.menu.reorder", { name })}
            title={t("chat.input.menu.reorderHint")}
            data-composer-menu-grip
            // Its touch is the drag, not the phone sheet's pull-to-close.
            data-sheet-gesture
            className={cn(ROW_TOOL_CLASS, "touch-none cursor-grab active:cursor-grabbing")}
            onMouseDown={startDrag}
            onTouchStart={startDrag}
            onKeyDown={(event) => {
              // Alt, as on the message grip: plain arrows move between rows.
              if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
              event.preventDefault();
              event.stopPropagation();
              move(section, item.id, event.key === "ArrowUp" ? at - 1 : at + 2);
              refocus(item.id, "grip");
            }}
          >
            <GripVertical size="0.875rem" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          aria-pressed={isPinned}
          aria-label={t(isPinned ? "chat.input.menu.unpin" : "chat.input.menu.pin", { name })}
          title={t(isPinned ? "chat.input.menu.unpin" : "chat.input.menu.pin", { name })}
          data-composer-menu-pin
          onClick={() => {
            setPins(mode, toggleComposerMenuPin(pins, available, item.id));
            refocus(item.id, "pin");
          }}
          className={cn(ROW_TOOL_CLASS, isPinned && "text-[var(--marinara-chat-chrome-button-text-active)]")}
        >
          <Pin size="0.875rem" aria-hidden="true" className={isPinned ? "fill-current" : undefined} />
        </button>
      </div>
    );
  };

  const heading = (text: string) => (
    <p
      aria-hidden="true"
      className="px-2.5 pb-1 pt-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--marinara-chat-message-action-text)]"
    >
      {text}
    </p>
  );
  const divided = (index: number) => cn(index > 0 && "mt-1 border-t border-foreground/10 pt-1");

  const moreLabel = t("chat.input.menu.more");
  const topSections = [
    attachSection,
    ...commandSections
      .map((section) => ({ ...section, items: splitComposerMenuRows(section.items, pins).pinned }))
      .filter((section) => section.items.length > 0),
  ];
  const label = t("chat.input.menu.label");
  const sheet = open === "sheet";

  const onListKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const plain = !event.altKey && !event.ctrlKey && !event.metaKey;
    if (plain && path.length > 0 && (event.key === "Escape" || event.key === "ArrowLeft")) {
      // Back out of a submenu; Escape only closes from the top level.
      event.preventDefault();
      event.stopPropagation();
      goBack();
      return;
    }
    if (plain && event.key === "ArrowRight") {
      const parent = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-menu-submenu]") : null;
      if (parent) {
        event.preventDefault();
        event.stopPropagation();
        parent.click();
        return;
      }
    }
    handleMenuKeyDown(event);
  };

  const list = (
    <div
      ref={listRef}
      role="menu"
      aria-label={label}
      data-component="ComposerMenu"
      data-composer-menu={sheet ? "sheet" : "popover"}
      data-composer-menu-view={view}
      onKeyDown={onListKeyDown}
    >
      {view === "top" && (
        <>
          {topSections.map((section, index) => (
            <section
              key={section.id}
              role="group"
              aria-label={section.title}
              data-composer-menu-section={section.id}
              className={divided(index)}
            >
              {heading(section.title)}
              <MenuItems items={section.items.map((item) => asRow(item, []))} onClose={close} sheet={sheet} />
            </section>
          ))}
          {commandSections.length > 0 && (
            <div className={divided(topSections.length)}>
              <MenuItems
                items={[
                  {
                    id: MORE_ID,
                    label: moreLabel,
                    icon: <MoreHorizontal size="1rem" aria-hidden="true" />,
                    opensSubmenu: true,
                    onSelect: () => openSubmenu([MORE_ID]),
                  },
                ]}
                onClose={close}
                sheet={sheet}
              />
            </div>
          )}
        </>
      )}
      {view === "more" && (
        <>
          <MenuItems items={[backRow(moreLabel)]} onClose={noop} sheet={sheet} />
          {commandSections.map((section) => {
            const { pinned, more } = splitComposerMenuRows(section.items, pins);
            return (
              <section
                key={section.id}
                role="group"
                aria-label={section.title}
                data-composer-more-section={section.id}
                className="mt-1 border-t border-foreground/10 pt-1"
              >
                {heading(section.title)}
                {pinned.length > 0 && (
                  <div data-composer-menu-pinned={section.id}>
                    {pinned.map((item, at) => renderMoreRow(section, item, at))}
                  </div>
                )}
                {more.map((item) => renderMoreRow(section, item, null))}
              </section>
            );
          })}
        </>
      )}
      {view === "children" && childrenOf && (
        <>
          <MenuItems items={[backRow(childrenOf.label)]} onClose={noop} sheet={sheet} />
          <div className="mt-1 border-t border-foreground/10 pt-1">
            <MenuItems
              items={(childrenOf.children ?? []).map((item) => asRow(item, path))}
              onClose={close}
              sheet={sheet}
            />
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf,.pdf,.txt,.md,.markdown,.json,.jsonl,.csv,.log,.xml,.yaml,.yml"
        multiple
        className="hidden"
        onChange={onFileChange}
      />
      <button
        ref={buttonRef}
        type="button"
        onClick={(event) => {
          restoreFocusRef.current = event.currentTarget;
          const view = event.currentTarget.ownerDocument.defaultView ?? window;
          setOpen((current) => (current ? null : isTouchPhone(view) ? "sheet" : "popover"));
        }}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open !== null}
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-xl transition-all active:scale-90 sm:h-8 sm:w-8",
          className,
          hasAttachments || open
            ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20"
            : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
        )}
        title={label}
        aria-label={label}
      >
        <Plus size="1rem" />
      </button>
      <Popover
        open={open === "popover"}
        onClose={close}
        anchorRef={buttonRef}
        side="top"
        align="start"
        gap={7}
        // Inside a submenu Escape goes back (the list's own key handler), so only the top level closes on it.
        dismiss={{ escape: path.length === 0 }}
        className="mari-chat-style-surface mari-chat-input-popup max-h-[min(42rem,80dvh)] w-[min(19rem,calc(100vw-1rem))] rounded-xl border border-foreground/10 bg-[var(--card)] text-[var(--foreground)] shadow-xl backdrop-blur-xl"
        scrollClassName="overscroll-contain p-1.5"
      >
        {list}
      </Popover>
      {sheet && (
        <Modal
          open
          onClose={close}
          title={label}
          hideHeader
          opaque
          chatFloatingPanel
          restoreFocusRef={restoreFocusRef}
          dataComponent="ComposerMenu.Sheet"
          contentClassName="!px-2 !pt-0 !pb-2"
        >
          {list}
        </Modal>
      )}
    </>
  );
}
