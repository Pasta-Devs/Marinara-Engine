// ──────────────────────────────────────────────
// Chat: the composer menu behind the plus button (shared by ChatInput and ConversationInput)
//
// As in Professor Mari's composer (MariAttachButton), the plus button opens a menu: "Attach files or photos" first, then
// the composer's own sections. On a computer it is a Popover above the plus button, on the same blurred card as the
// composer's other lists (the `/` list in SlashCommandPopover, the @ list), so the two read as one composer; on a
// touch phone it is a Modal bottom sheet, as QuickSwitcherMobile beside it opens, with the grab handle and
// pull-to-close and no title (soup's Menu sheet).
// ──────────────────────────────────────────────
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type RefObject } from "react";
import { Paperclip, Plus, WandSparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import { Modal } from "../../ui/Modal";
import { handleMenuKeyDown, MenuItems, Popover, type MenuItem } from "../../ui/Popover";

export interface ComposerMenuSection {
  id: string;
  title: string;
  items: MenuItem[];
}

interface ComposerMenuProps {
  fileInputRef: RefObject<HTMLInputElement | null>;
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
  return view.matchMedia("(max-width: 639px) and (pointer: coarse)").matches;
}

export function ComposerMenu({
  fileInputRef,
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
  // A menu left open when the composer turns busy (roleplay disables the plus button while a reply streams) closes,
  // so its rows can't run a command a typed one would wait for.
  useEffect(() => {
    if (disabled) setOpen(null);
  }, [disabled]);

  // Opening moves focus to the first row, as the message More menu does, so the arrow keys work at once. A frame
  // later: the Popover stays hidden until it is placed, and a hidden button takes no focus.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      listRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // The file input stays mounted outside the menu: the Attach row clicks it inside its own click, which keeps the
  // browser's permission to open the file picker.
  const allSections: ComposerMenuSection[] = [
    {
      id: "attach",
      title: t("chat.input.menu.sections.attach"),
      items: [
        {
          label: t("chat.input.menu.attachFiles"),
          hint: t("chat.input.menu.attachFilesHint"),
          icon: <Paperclip size="1rem" aria-hidden="true" />,
          onSelect: () => fileInputRef.current?.click(),
        },
        ...(onGeneratePicture
          ? [
              {
                label: t("chat.input.menu.generatePicture"),
                hint: t("chat.input.menu.generatePictureHint"),
                icon: <WandSparkles size="1rem" aria-hidden="true" />,
                opensDialog: true,
                onSelect: onGeneratePicture,
              },
            ]
          : []),
      ],
    },
    ...sections.filter((section) => section.items.length > 0),
  ];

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

  const label = t("chat.input.menu.label");
  const sheet = open === "sheet";
  const list = (
    <div
      ref={listRef}
      role="menu"
      aria-label={label}
      data-component="ComposerMenu"
      data-composer-menu={sheet ? "sheet" : "popover"}
      onKeyDown={handleMenuKeyDown}
    >
      {allSections.map((section, index) => (
        <section
          key={section.id}
          role="group"
          aria-label={section.title}
          data-composer-menu-section={section.id}
          className={cn(index > 0 && "mt-1 border-t border-foreground/10 pt-1")}
        >
          <p
            aria-hidden="true"
            className="px-2.5 pb-1 pt-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--marinara-chat-message-action-text)]"
          >
            {section.title}
          </p>
          <MenuItems items={section.items.map(keepRowFocus)} onClose={close} sheet={sheet} />
        </section>
      ))}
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
        className="mari-chat-style-surface mari-chat-input-popup max-h-[min(36rem,70dvh)] w-[min(19rem,calc(100vw-1rem))] overflow-y-auto overscroll-contain rounded-xl border border-foreground/10 bg-[var(--card)] p-1.5 text-[var(--foreground)] shadow-xl backdrop-blur-xl"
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
