// ──────────────────────────────────────────────
// UI overhaul: shared pieces for the Library editors (v1 frames)
//
// A title row (crumbs, big title, a short meta line, actions on the right),
// eyebrow section headings with a rule, and label-left form rows. The
// Connection, Regex and Agent editors are built from these.
// ──────────────────────────────────────────────
import { useMenuKeyboard } from "../../hooks/use-menu-keyboard";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronLeft, MoreHorizontal, Save } from "lucide-react";
import { cn } from "../../lib/utils";
import { openLibraryPane, openLibrarySection } from "./library-navigation";
import { useOverhaulMobile, type LibrarySection } from "../../stores/overhaul.store";
import { selectBackDestination, useUIStore } from "../../stores/ui.store";
import { EditorCrumbs, publishSplitItemTrail, useSplitTouchCrumbs, type RailCrumb } from "./EditorRail";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { useEditorDraftOfferStore } from "../../hooks/use-editor-leave-save";
import { isApplePlatform } from "../../lib/command-center";
import { bumpCardVersion } from "@marinara-engine/shared";

/** A flex box's own content width (its children and gaps), even while it is stretched to a full line. */
let measureCanvas: HTMLCanvasElement | null = null;
/**
 * The width the header's title or meta needs for its whole text, whatever width the layout gives it now: once the
 * row splits, the title takes the whole first line, so its box no longer says how wide the name is.
 */
function naturalWidth(el: HTMLElement) {
  const style = getComputedStyle(el);
  const frame =
    (parseFloat(style.paddingLeft) || 0) +
    (parseFloat(style.paddingRight) || 0) +
    (parseFloat(style.borderLeftWidth) || 0) +
    (parseFloat(style.borderRightWidth) || 0);
  const least = parseFloat(style.minWidth) || 0;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    measureCanvas ??= document.createElement("canvas");
    const context = measureCanvas.getContext("2d");
    if (!context) return el.scrollWidth;
    context.font = style.font;
    return Math.max(least, Math.ceil(context.measureText(el.value || el.placeholder).width) + frame + 2);
  }
  const range = document.createRange();
  range.selectNodeContents(el);
  return Math.max(least, Math.ceil(range.getBoundingClientRect().width) + frame);
}

function contentWidth(box: HTMLElement) {
  const items = Array.from(box.children) as HTMLElement[];
  const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
  return items.reduce((sum, item) => sum + item.getBoundingClientRect().width, 0) + gap * Math.max(0, items.length - 1);
}

/** "just now", "3 min ago", "2 h ago" for a kept draft (user panel 3, PR4: a few seconds read "1 min ago"). */
function useDraftAge(savedAt: number) {
  const { t } = useUiTranslation();
  const minutes = Math.floor((Date.now() - savedAt) / 60_000);
  if (minutes < 1) return t("editor.draft.justNow", { defaultValue: "just now" });
  if (minutes < 60) return t("editor.draft.minutesAgo", { count: minutes, defaultValue: "{{count}} min ago" });
  return t("editor.draft.hoursAgo", { count: Math.floor(minutes / 60), defaultValue: "{{count}} h ago" });
}

/**
 * Edits kept from before a reload, offered back inside the editor they belong to: names the item,
 * stays until Restore or Discard, and after Restore says they still need a Save (user panel 3, PV6/PN3/PR4).
 */
function OvDraftBar() {
  const { t } = useUiTranslation();
  const offer = useEditorDraftOfferStore((state) => state.offer);
  const age = useDraftAge(offer?.savedAt ?? Date.now());
  if (!offer) return null;
  if (offer.state === "restored") {
    return (
      <div className="ov-stock-bar ov-draft-bar is-restored" role="status" data-component="OverhaulDraftBar">
        <span className="ov-stock-bar__text">
          {t("editor.draft.restored", { defaultValue: "Restored your unsaved changes. Save to keep them." })}
        </span>
      </div>
    );
  }
  return (
    <div className="ov-stock-bar ov-draft-bar" role="status" data-component="OverhaulDraftBar">
      <span className="ov-stock-bar__text">
        {offer.name
          ? t("editor.draft.foundNamed", {
              name: offer.name,
              age,
              defaultValue: "{{name}} has unsaved changes from before the page reloaded ({{age}}).",
            })
          : t("editor.draft.foundAge", {
              age,
              defaultValue: "Unsaved changes from before the page reloaded ({{age}}).",
            })}
      </span>
      <button type="button" className="ov-btn" onClick={offer.discard}>
        {t("editor.draft.discard", { defaultValue: "Discard" })}
      </button>
      <button type="button" className="ov-btn ov-btn--primary" onClick={offer.restore}>
        {t("editor.draft.restore", { defaultValue: "Restore" })}
      </button>
    </div>
  );
}

/**
 * Library viewers (Regex, Connections) hand their top header to the open item's editor:
 * an editor inside a viewer renders its header here, so every editor's title row sits at
 * the same place whether it is a page of its own or the right side of a viewer.
 */
export const OvEditorHeadSlot = createContext<HTMLElement | null>(null);

export type OvEditorMenuItem = {
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
};

export type OvEditorSave = {
  dirty: boolean;
  onSave: () => unknown;
  saving?: boolean;
  error?: boolean;
  /** Extra reason the Save button can't be pressed (a validation error). */
  disabled?: boolean;
  /**
   * The card editors' Save version: a ⌄ joined to Save opens Save and "Save version (v1.0 → v1.1)". Save keeps the
   * card's number; only Save version raises it (QC panel 6, p3-06/p6-13).
   */
  version?: OvSaveVersion;
};

export type OvSaveVersion = {
  /** The number the card has now, as shown ("1.0"). */
  current: string;
  /** The number Save version gives it; the same as `current` when the label is not a number it can raise. */
  next: string;
  onSave: () => unknown;
  /** The editor is busy (a save or an upload in flight). Save version works with no unsaved edits too. */
  disabled?: boolean;
};

/** Save version's numbers for a card's version label, as the server raises it (a blank label reads 1.0). */
export function saveVersionLabels(
  version: string | undefined,
  onSave: () => unknown,
  disabled?: boolean,
): OvSaveVersion {
  const current = version?.trim() || "1.0";
  return { current, next: bumpCardVersion(current), onSave, disabled };
}

/**
 * The one header every Library editor shares: Library › Section › Item crumbs, the item's
 * name as the title, a short meta line, then the editor's own buttons, the save state, Save
 * and ⋯ on the right. Phones get a ‹ back instead of the crumbs.
 */
export function OvEditorHead({
  section,
  sectionLabel,
  crumbs,
  onBack,
  lead,
  title,
  onTitleChange,
  titlePlaceholder,
  meta,
  status,
  actions,
  save,
  menu,
  menuContent,
  className,
  phoneOneRow = false,
}: {
  /**
   * Phones: the editor's buttons and Save share the meta's line under the name (icons only), so the fields start
   * higher (QC panel 4 #23a: the character editor's first field sat at 700 of 812px) and the name keeps its line.
   */
  phoneOneRow?: boolean;
  section?: LibrarySection;
  sectionLabel?: string;
  /** Overrides the default Library › Section › Title trail. */
  crumbs?: RailCrumb[];
  /** Where Section (and the phone ‹) goes; defaults to the section's landing page. */
  onBack?: () => void;
  /** A picture or icon before the title (a connection's provider). */
  lead?: ReactNode;
  title: string;
  onTitleChange?: (next: string) => void;
  titlePlaceholder?: string;
  meta?: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  save?: OvEditorSave;
  /** Items for the ⋯ menu. */
  menu?: OvEditorMenuItem[];
  /** A ready-made ⋯ menu body, for editors whose overflow actions are their own buttons. */
  menuContent?: ReactNode;
  className?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const mobile = useOverhaulMobile();
  // The second side of a split view in its tablet or phone layout keeps the crumbs instead of the ‹.
  const splitCrumbs = useSplitTouchCrumbs();
  const slot = useContext(OvEditorHeadSlot);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  // A11Y3: arrows move through the items, Escape returns to ⋯ (it used to drop focus on <body>).
  const menuKeys = useMenuKeyboard({
    open: menuOpen,
    onOpen: () => setMenuOpen(true),
    onClose: () => setMenuOpen(false),
  });
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menuOpen]);
  // The name and its meta line sit in one block that wraps (QC panel 8, V-84), with every button to its right. Only
  // when the buttons would leave the name less than about 16rem (or less than it needs) do they move to a second
  // line under it, so a short name never wraps for nothing and a long one is never cut off.
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [split, setSplit] = useState(false);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row || mobile) return;
    const measure = () => {
      const name = row.querySelector<HTMLElement>(":scope > .ov-edhead__name");
      const titleEl = name?.querySelector<HTMLElement>(".ov-edhead__title");
      if (!name || !titleEl) {
        setSplit(false);
        return;
      }
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      let others = 0;
      let count = 0;
      for (const child of Array.from(row.children) as HTMLElement[]) {
        count += 1;
        if (child === name) continue;
        others += child.classList.contains("ov-edhead__actions")
          ? contentWidth(child)
          : child.getBoundingClientRect().width;
      }
      const room = row.clientWidth - others - gap * Math.max(0, count - 1);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const wanted = Math.min(naturalWidth(titleEl), 16 * rem);
      // A few pixels of slack, so a row right at the edge doesn't flip back and forth.
      setSplit((was) => (was ? room < wanted + 8 : room < wanted - 1));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    for (const child of Array.from(row.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [mobile, title, meta, actions, status]);
  const goBack = onBack ?? (() => section && openLibrarySection(section));
  const label = sectionLabel ? localize(sectionLabel) : "";
  // An editor opened from Chat settings (a model's Settings in its chooser) goes back there, so ‹ says so.
  const backsToChatSettings = useUIStore((s) => {
    const destination = selectBackDestination(s);
    return !!destination && "chatSettings" in destination;
  });
  const backLabel =
    onBack && backsToChatSettings
      ? localizeUi("navigation.back.toChatSettings")
      : localizeUi("ui.chat.scheduletimeline.value1Value2", { value1: localize("Back to"), value2: label });
  // Desktop crumbs go where they say: Library opens the Library pane, the section opens its landing
  // page (not whatever was on screen before the editor). The phone ‹ keeps the editor's own way back.
  const trail: RailCrumb[] = crumbs ?? [
    { label: localizeUi("ui.overhaul.oveditorhead.library"), onClick: openLibraryPane },
    { label, onClick: section ? () => openLibrarySection(section) : goBack },
    { label: title || titlePlaceholder || "" },
  ];
  // Pages opened inside this item (drill pages) show this trail at their top on split view's narrow side.
  const trailKey = splitCrumbs ? trail.map((crumb) => crumb.label).join("\u0000") : "";
  const trailRef = useRef(trail);
  trailRef.current = trail;
  useEffect(() => {
    if (!trailKey) return;
    const published = trailRef.current.map((crumb, index) => ({
      label: crumb.label,
      // "Library" is a label on that side (EditorCrumbs); the rest call the header's latest handlers.
      onClick:
        crumb.onClick && crumb.onClick !== openLibraryPane ? () => trailRef.current[index]?.onClick?.() : undefined,
    }));
    publishSplitItemTrail(published);
    return () => publishSplitItemTrail(null);
  }, [trailKey]);
  const hasMenu = Boolean(menu?.length || menuContent);
  const menuNode = hasMenu ? (
    <div className="ov-menu-wrap" ref={menuRef}>
      <button
        type="button"
        className={cn("ov-edbtn ov-edbtn--icon", menuOpen && "is-on")}
        aria-label={localizeUi("chatInsights.activity.more")}
        title={localizeUi("chatInsights.activity.more")}
        {...menuKeys.triggerProps}
        onClick={(event) => {
          menuKeys.noteOpener(event);
          setMenuOpen((open) => !open);
        }}
      >
        <MoreHorizontal size={16} />
      </button>
      {menuOpen ? (
        <div
          ref={menuKeys.menuRef}
          className="ov-menu"
          role="menu"
          onClick={(event) => {
            // Phones show the menu as a sheet; a tap on its backdrop closes it. Items close it
            // after their own click has run (React 19 commits a capture-phase close first).
            if (event.target === event.currentTarget) setMenuOpen(false);
            else if ((event.target as Element).closest("button")) window.setTimeout(() => setMenuOpen(false), 0);
          }}
        >
          {menuContent}
          {menu?.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              className={cn(item.danger && "is-danger")}
              onClick={() => item.onSelect()}
            >
              {item.icon}
              {localize(item.label)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  ) : null;
  // The name is a text box here, so the page's heading is a hidden one that names it (QC panel 3 p7-13).
  const titleNode = onTitleChange ? (
    <>
      <h1 className="sr-only">
        {localizeUi("ui.overhaul.oveditorhead.editingHeading", {
          name: title || titlePlaceholder || localizeUi("connections.accounts.editor.name"),
        })}
      </h1>
      {mobile ? (
        <input
          className="ov-edhead__title"
          value={title}
          placeholder={titlePlaceholder}
          onChange={(event) => onTitleChange(event.target.value)}
          aria-label={titlePlaceholder || localizeUi("connections.accounts.editor.name")}
        />
      ) : (
        <OvTitleField
          value={title}
          placeholder={titlePlaceholder}
          onChange={onTitleChange}
          label={titlePlaceholder || localizeUi("connections.accounts.editor.name")}
        />
      )}
    </>
  ) : (
    <h1 className="ov-edhead__title">{title || titlePlaceholder}</h1>
  );
  const saveNode = save ? <OvSaveButton {...save} quiet={mobile} /> : null;
  if (mobile && phoneOneRow && !splitCrumbs) {
    const oneRow = (
      <header className={cn("ov-edhead ov-edhead--m ov-edhead--one", className)} data-component="OverhaulEditorHead">
        <div className="ov-edhead__top">
          <button type="button" className="ov-edhead__back" aria-label={backLabel} title={backLabel} onClick={goBack}>
            <ChevronLeft size={26} aria-hidden="true" />
          </button>
          {lead ? <span className="ov-edhead__lead">{lead}</span> : null}
          {titleNode}
          {menuNode}
        </div>
        {/* The buttons share the meta's line, so the name has the whole line above (QC panel 6, p3-09). */}
        <div className="ov-edhead__bar">
          {meta ? <p className="ov-edhead__meta">{meta}</p> : <span className="ov-edhead__gap" />}
          {actions}
          {status}
          {saveNode}
        </div>
        <OvDraftBar />
      </header>
    );
    return slot ? createPortal(oneRow, slot) : oneRow;
  }
  // Phones: ‹ back, the name and ⋯ on the first line; the editor's buttons and Save on the next,
  // with Save always at the right end. Save keeps that line when the editor has no buttons too: beside
  // the name it left a long name a few letters ("Home …", QC panel p4-08).
  const head = mobile ? (
    <header
      className={cn("ov-edhead ov-edhead--m", splitCrumbs && "has-crumbs", className)}
      data-component="OverhaulEditorHead"
    >
      {splitCrumbs ? <EditorCrumbs items={trail} /> : null}
      <div className="ov-edhead__top">
        {splitCrumbs ? null : (
          <button type="button" className="ov-edhead__back" aria-label={backLabel} title={backLabel} onClick={goBack}>
            <ChevronLeft size={26} aria-hidden="true" />
          </button>
        )}
        {lead ? <span className="ov-edhead__lead">{lead}</span> : null}
        {titleNode}
        {actions && splitCrumbs ? (
          // Split view's narrow side: the editor's buttons and Save share the title's line, like the computer
          // layout beside it (the line wraps them under the name only when the side is too narrow for both).
          <div className="ov-edhead__bar ov-edhead__bar--inline">
            {actions}
            {status}
            {saveNode}
            {menuNode}
          </div>
        ) : null}
        {actions || !splitCrumbs ? null : (
          <>
            {status}
            {saveNode}
          </>
        )}
        {actions && splitCrumbs ? null : menuNode}
      </div>
      {!actions && !splitCrumbs && (status || saveNode) ? (
        // No buttons of its own: Save shares the line under the name with the meta.
        <div className="ov-edhead__bar">
          {meta ? <p className="ov-edhead__meta">{meta}</p> : <span className="ov-edhead__gap" />}
          {status}
          {saveNode}
        </div>
      ) : meta ? (
        <p className="ov-edhead__meta">{meta}</p>
      ) : null}
      {actions && !splitCrumbs ? (
        <div className="ov-edhead__bar">
          {actions}
          <span className="ov-edhead__gap" />
          {status}
          {saveNode}
        </div>
      ) : null}
      <OvDraftBar />
    </header>
  ) : (
    <header className={cn("ov-edhead", className)} data-component="OverhaulEditorHead">
      <EditorCrumbs items={trail} />
      <div ref={rowRef} className={cn("ov-edhead__row", split && "is-split")}>
        {lead ? <span className="ov-edhead__lead">{lead}</span> : null}
        <div className="ov-edhead__name">
          {titleNode}
          {meta ? <p className="ov-edhead__meta">{meta}</p> : null}
        </div>
        {actions ? <div className="ov-edhead__actions ov-edhead__secondary">{actions}</div> : null}
        <div className="ov-edhead__actions ov-edhead__primary">
          {status}
          {saveNode}
          {menuNode}
        </div>
      </div>
      <OvDraftBar />
    </header>
  );
  return slot ? createPortal(head, slot) : head;
}

/**
 * The editable name in a computer's editor header: one text box that wraps onto a second line instead of cutting a
 * long name off (QC panel 8, V-84). Enter does not add a line break; a pasted one becomes a space.
 */
function OvTitleField({
  value,
  placeholder,
  onChange,
  label,
}: {
  value: string;
  placeholder?: string;
  onChange: (next: string) => void;
  label: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  // Browsers without field-sizing: grow the box to its text whenever the text or the box's width changes.
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || globalThis.CSS?.supports?.("field-sizing", "content")) return;
    const fit = () => {
      box.style.height = "auto";
      box.style.height = `${box.scrollHeight}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      className="ov-edhead__title"
      value={value}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(event) => onChange(event.target.value.replace(/[\r\n]+/g, " "))}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.preventDefault();
      }}
      aria-label={label}
    />
  );
}

/**
 * Split view's second side in its tablet or phone layout: the crumb trail above a page inside an item (a
 * preset's Prompt order, a lorebook entry), so the section stays one click away there too. Nothing elsewhere.
 */
/**
 * Phones and tablets held upright: a Library page opened from Chat settings (Agents > Agent Organizer) filled the
 * screen with no way back to the chat but the system Back (QC panel 7, p6-06). This ‹ sits before the page's title,
 * like an editor's, and reopens Chat settings where it was. Nothing shows when the page wasn't opened from there.
 */
export function OvChatSettingsBack() {
  const { t: localizeUi } = useUiTranslation();
  const mobile = useOverhaulMobile();
  const backsToChatSettings = useUIStore((s) => {
    const destination = selectBackDestination(s);
    return !!destination && "chatSettings" in destination;
  });
  if (!mobile || !backsToChatSettings) return null;
  const label = localizeUi("navigation.back.toChatSettings");
  return (
    <button
      type="button"
      className="ov-edhead__back ov-gallery__back"
      aria-label={label}
      title={label}
      onClick={() => useUIStore.getState().closeTopMainSurface()}
    >
      <ChevronLeft size={26} aria-hidden="true" />
    </button>
  );
}

export function OvSplitSubCrumbs({
  section,
  sectionLabel,
  item,
  onItem,
  page,
}: {
  section: LibrarySection;
  sectionLabel: string;
  item: string;
  /** Back to the item's own first page. */
  onItem: () => void;
  page: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const splitCrumbs = useSplitTouchCrumbs();
  if (!splitCrumbs) return null;
  return (
    <EditorCrumbs
      items={[
        { label: localizeUi("ui.overhaul.oveditorhead.library"), onClick: openLibraryPane },
        { label: sectionLabel, onClick: () => openLibrarySection(section) },
        { label: item, onClick: onItem },
        { label: page },
      ]}
    />
  );
}

/** The editors' one Save button: an "Unsaved changes" note while there are edits, then Save. */
export function OvSaveButton({
  dirty,
  onSave,
  saving,
  error,
  disabled,
  quiet,
  version,
}: OvEditorSave & {
  /** Phones: no "Unsaved changes" note; the Save button turning on says it. */
  quiet?: boolean;
}) {
  const { t } = useUiTranslation();
  const apple = isApplePlatform();
  const shortcut = apple ? "⌘S" : "Ctrl+S";
  // The editor shows its own save error; a rejected save must not surface as an uncaught error.
  const run = (action: () => unknown) =>
    void Promise.resolve()
      .then(action)
      .catch(() => undefined);
  // A touch screen has no keyboard to press it on, so its tooltip (and VoiceOver) just say Save.
  const keyboardHint = globalThis.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? true;
  return (
    <>
      {error || (!quiet && (dirty || saving)) ? (
        <span className={cn("ov-savestate", error ? "is-error" : "is-dirty")} role="status">
          {error
            ? t("ui.agents.agenteditor.saveFailed")
            : saving
              ? t("chat.settings.inlineEditor.saving")
              : t("editor.save.unsaved")}
        </span>
      ) : null}
      {version ? (
        <SaveSplit
          canSave={dirty && !saving && !disabled}
          busy={!!saving || !!version.disabled}
          apple={apple}
          version={version}
          onSave={() => run(onSave)}
          onSaveVersion={() => run(version.onSave)}
        >
          {saveButton()}
        </SaveSplit>
      ) : (
        saveButton()
      )}
    </>
  );

  function saveButton() {
    return (
      <button
        type="button"
        className={cn("ov-savebtn", dirty && "is-dirty")}
        onClick={() => run(onSave)}
        disabled={!dirty || saving || disabled}
        title={
          keyboardHint
            ? t("ui.layout.personalextensiontopbarbuttons.value1Value2", {
                value1: t("ui.noodle.noodlehome.save"),
                value2: shortcut,
              })
            : t("ui.noodle.noodlehome.save")
        }
        data-ov-save=""
      >
        <Save size={14} aria-hidden="true" />
        {dirty || saving ? t("ui.noodle.noodlehome.save") : t("chat.settings.inlineEditor.saved")}
      </button>
    );
  }
}

/** Save with a ⌄ joined to it: a short menu of Save and Save version, each with its keys. */
function SaveSplit({
  canSave,
  busy,
  apple,
  version,
  onSave,
  onSaveVersion,
  children,
}: {
  canSave: boolean;
  busy: boolean;
  apple: boolean;
  version: OvSaveVersion;
  onSave: () => void;
  onSaveVersion: () => void;
  children: ReactNode;
}) {
  const { t } = useUiTranslation();
  const [open, setOpen] = useState(false);
  // A div, not a span: touch rules restyle a `span > button` with one icon as an icon button.
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const menuKeys = useMenuKeyboard({ open, onOpen: () => setOpen(true), onClose: () => setOpen(false) });
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  // A save from the keyboard (Ctrl+S) closes it as well.
  useEffect(() => {
    if (busy) setOpen(false);
  }, [busy]);
  const canBump = version.next !== version.current;
  const keys = (shift: boolean) => (apple ? `${shift ? "⇧" : ""}⌘S` : `Ctrl+${shift ? "Shift+" : ""}S`);
  const choose = (action: () => void) => {
    setOpen(false);
    action();
  };
  return (
    <div
      className="ov-savesplit"
      ref={wrapRef}
      // Save itself (the button beside ⌄) closes the menu too: it sat open after the save (QC panel 7, p6-13).
      onClickCapture={(event) => {
        if (open && !(event.target as Element).closest(".ov-savesplit__more, .ov-savesplit__menu")) setOpen(false);
      }}
    >
      {children}
      <button
        type="button"
        className={cn("ov-savebtn ov-savesplit__more", canSave && "is-dirty", open && "is-on")}
        aria-label={t("editor.save.moreOptions")}
        title={t("editor.save.moreOptions")}
        disabled={busy}
        {...menuKeys.triggerProps}
        onClick={(event) => {
          menuKeys.noteOpener(event);
          setOpen((was) => !was);
        }}
      >
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open ? (
        <div ref={menuKeys.menuRef} className="ov-menu ov-savesplit__menu" role="menu">
          <button type="button" role="menuitem" disabled={!canSave} onClick={() => choose(onSave)}>
            {t("ui.noodle.noodlehome.save")}
            <span className="ov-menu__keys" aria-hidden="true">
              {keys(false)}
            </span>
          </button>
          <button type="button" role="menuitem" disabled={!canBump || busy} onClick={() => choose(onSaveVersion)}>
            {canBump
              ? t("editor.save.saveVersionTo", { from: `v${version.current}`, to: `v${version.next}` })
              : t("editor.save.saveVersion")}
            <span className="ov-menu__keys" aria-hidden="true">
              {keys(true)}
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function OvEyebrow({
  children,
  aside,
  className,
  as: Tag = "p",
}: {
  children: ReactNode;
  aside?: ReactNode;
  className?: string;
  /** A section title that is a real heading (QC panel 3 AX14); the look stays the same. */
  as?: "p" | "h2" | "h3";
}) {
  return (
    <Tag className={cn("ov-eyebrow", className)}>
      <span>{children}</span>
      {aside ? <small>{aside}</small> : null}
    </Tag>
  );
}

/** One label-left row: label (and an optional hint under it), then the control. */
export function OvRow({
  label,
  hint,
  children,
  top,
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  /** Align the label with the top of a tall control. */
  top?: boolean;
}) {
  return (
    <div className={cn("ov-row", top && "is-top")}>
      <div className="ov-row__label">
        {label}
        {hint ? <small>{hint}</small> : null}
      </div>
      <div className="ov-row__control">{children}</div>
    </div>
  );
}
