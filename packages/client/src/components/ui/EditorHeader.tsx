import { useState, type ReactNode } from "react";
import { Check, MoreHorizontal, PictureInPicture2, Save } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { useEditorFloatControls } from "./editor-float-context";
import { SurfaceBackButton } from "./SurfaceBackButton";
import { SurfaceCloseButton } from "./SurfaceCloseButton";

interface EditorHeaderProps {
  /** Editors pass their save-and-leave handler; omitted, Back closes the top surface. */
  onBack?: () => void;
  /** Disables Back and Close while a save or upload runs. */
  busy?: boolean;
  /** What the icon tile shows: an icon, or the item's picture. */
  icon?: ReactNode;
  /** Extra classes for the tile, such as a panel gradient. */
  iconClassName?: string;
  /** Replaces the icon tile with the editor's own, such as the card editors' avatar upload. */
  tile?: ReactNode;
  /** The name: the editor's name field (`mari-editor-title-input`) or a heading (`mari-editor-title`). */
  title: ReactNode;
  /** A short line under the name. */
  meta?: ReactNode;
  /** Save, status and the editor's own buttons (`EditorSaveButton`, `EditorHeaderAction`). */
  actions?: ReactNode;
  /** Header variants, such as the card editors' `mari-editor-header--card`. */
  className?: string;
  /** The header of an `EditorShell`: Back names where it leads and the sections live in the body. */
  shell?: boolean;
}

/**
 * One header for every full-page editor, so a header change is made once. The rows are slots: the editor keeps its
 * own name field and buttons, the header owns the frame and its two layouts.
 */
export function EditorHeader({
  onBack,
  busy = false,
  icon,
  iconClassName,
  tile,
  title,
  meta,
  actions,
  className,
  shell = false,
}: EditorHeaderProps) {
  // A section editor in its float host (#10447): Float on the full page, and its window's bar holds Close.
  const float = useEditorFloatControls();
  const identity = (
    <>
      <SurfaceBackButton
        onClick={onBack}
        disabled={busy}
        showLabel={shell}
        className={cn(
          "mari-editor-action inline-flex disabled:cursor-not-allowed disabled:opacity-50",
          shell && "mari-editor-back",
        )}
      />
      {tile ?? <div className={cn("mari-editor-icon-tile", iconClassName)}>{icon}</div>}
      {meta === undefined ? (
        title
      ) : (
        <div className="min-w-0 flex-1">
          {title}
          <p className="mari-editor-meta">{meta}</p>
        </div>
      )}
    </>
  );
  return (
    <div
      className={cn("mari-editor-header", shell && "mari-editor-header--shell", className)}
      data-float-pull={float?.canFloat || undefined}
      onPointerDown={float?.canFloat ? float.onHeaderPointerDown : undefined}
    >
      {/* Outside a shell the parts sit in the header row itself, so on phones Close stays beside the name while the
          actions wrap below. */}
      {shell ? <div className="mari-editor-header-main">{identity}</div> : identity}
      {actions && (
        <div
          className={cn(
            "mari-editor-actions flex",
            !shell &&
              "max-md:order-2 max-md:w-full max-md:justify-end max-md:border-t max-md:border-[var(--marinara-editor-divider)] max-md:pt-2",
          )}
        >
          {actions}
        </div>
      )}
      {float?.canFloat && (
        <button
          type="button"
          onClick={float.float}
          aria-pressed="false"
          aria-label={float.floatLabel}
          title={float.floatLabel}
          className="mari-editor-action inline-flex"
        >
          <PictureInPicture2 size="1.125rem" />
        </button>
      )}
      {!float?.floating && <SurfaceCloseButton disabled={busy} dividerClassName={shell ? "hidden" : "max-md:hidden"} />}
    </div>
  );
}

/**
 * The editor's Save button. The label hides where the header runs out of room (see `globals.css`). For a moment after
 * a save it says so itself with `justSaved`; screen readers hear it from the live region in `EditorSaveStatus`.
 */
export function EditorSaveButton({
  label,
  ariaLabel = label,
  onClick,
  disabled,
  justSaved = false,
  className,
}: {
  label: string;
  /** A fuller name for screen readers and the tooltip, such as "Save tool". Starts with the visible label. */
  ariaLabel?: string;
  onClick: () => void;
  disabled?: boolean;
  /** From `useEditorSaveState`. */
  justSaved?: boolean;
  /** Replaces the default classes (the card editors add `mari-editor-action--save`). */
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-just-saved={justSaved || undefined}
      className={className ?? "mari-editor-action mari-editor-action--primary inline-flex disabled:opacity-50"}
      aria-label={ariaLabel}
      title={ariaLabel}
    >
      {justSaved ? <Check size="0.8125rem" /> : <Save size="0.8125rem" />}
      <span className="mari-editor-save-label">{justSaved ? t("editor.saveState.status.saved") : label}</span>
    </button>
  );
}

/** An icon button in the header. `label` is both its tooltip and its accessible name. */
export function EditorHeaderAction({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mari-editor-action inline-flex disabled:opacity-50"
      aria-label={label}
      title={label}
    >
      {icon}
    </button>
  );
}

/** The header's More button: export, delete and the other actions that would crowd out the name. */
export function EditorMoreMenu({ items }: { items: ContextMenuItem[] }) {
  const { t } = useTranslation();
  const [menu, setMenu] = useState<{ x: number; y: number; keyboard: boolean } | null>(null);
  const label = t("editor.actions.more");
  if (items.length === 0) return null;
  return (
    <>
      <button
        type="button"
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setMenu({ x: rect.right, y: rect.bottom + 4, keyboard: event.detail === 0 });
        }}
        className="mari-editor-action inline-flex"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        data-card-editor-more
      >
        <MoreHorizontal size="1rem" />
        <span className="mari-editor-more-label">{t("editor.actions.moreShort")}</span>
      </button>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          autoFocus={menu.keyboard}
          align="end"
          items={items}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  );
}
