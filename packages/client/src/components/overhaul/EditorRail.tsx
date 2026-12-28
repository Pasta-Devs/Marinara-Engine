// ──────────────────────────────────────────────
// UI overhaul: the left rail of a Library editor (character, persona)
//
// Portrait, name, byline, tags and the main actions sit on the left; under
// them is the jump list of the sections this item actually uses, with
// a "+ Name" row for each section not in use yet. The editor's sections scroll on the right.
// ──────────────────────────────────────────────
import { menuOpenerFromClick, useMenuKeyboard } from "../../hooks/use-menu-keyboard";
import {
  useId,
  useLayoutEffect,
  useSyncExternalStore,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { ChevronLeft, ChevronRight, Plus, X, type LucideIcon, Upload } from "lucide-react";
import { useOverhaulMobile } from "../../stores/overhaul.store";
import { SPLIT_PANE } from "../../lib/split-view-env";
import { openLibraryPane } from "./library-navigation";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { cn } from "../../lib/utils";
import { useTranslation as useUiTranslation } from "react-i18next";

export type RailSection = {
  id: string;
  label: string;
  /** Sub-entries (e.g. the card's fields), jumped to by element id. */
  children?: { id: string; label: string }[];
};

export type RailCrumb = { label: string; onClick?: () => void };

/** Phones: a bare ‹ that goes back to the Library section, in place of the breadcrumb trail. */
export function MobileBackCrumb({ label, onBack }: { label: string; onBack: () => void }) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  return (
    <nav className="ovm-crumb-back" aria-label={localizeUi("ui.overhaul.oveditorhead.breadcrumb")}>
      <button
        type="button"
        className="ovm-drill-page__back"
        aria-label={localizeUi("ui.chat.scheduletimeline.value1Value2", { value1: localize("Back to"), value2: label })}
        title={label}
        onClick={onBack}
      >
        <ChevronLeft size={26} aria-hidden="true" />
      </button>
    </nav>
  );
}

/**
 * The second side of a split view in its tablet or phone layout keeps the crumb trail (in its bar) instead of
 * the ‹ (it is still a computer with a pointer), so an open item leads back to its section like on the main side.
 */
export function useSplitTouchCrumbs() {
  return useOverhaulMobile() && SPLIT_PANE !== null;
}

// The open item's trail (Library › Section › Item), published by its header on split view's narrow side, so
// a page opened inside the item (a drill page that hides the header) can show the trail at its own top.
let itemTrail: RailCrumb[] | null = null;
const trailListeners = new Set<() => void>();
export function publishSplitItemTrail(trail: RailCrumb[] | null) {
  if (itemTrail === trail) return;
  itemTrail = trail;
  trailListeners.forEach((listener) => listener());
}
export function useSplitItemTrail() {
  return useSyncExternalStore(
    (listener) => {
      trailListeners.add(listener);
      return () => trailListeners.delete(listener);
    },
    () => itemTrail,
  );
}

/**
 * Split view's narrow side: the trail for a page inside an item (shown in the side's bar). The item's own last
 * crumb goes back to the item (onItem); the page's title ends the trail. Nothing elsewhere.
 */
export function SplitPageCrumbs({ title, onItem }: { title: string; onItem: () => void }) {
  const splitTouch = useSplitTouchCrumbs();
  const trail = useSplitItemTrail();
  if (!splitTouch || !trail?.length) return null;
  const last = trail[trail.length - 1]!;
  return <EditorCrumbs items={[...trail.slice(0, -1), { label: last.label, onClick: onItem }, { label: title }]} />;
}

// Split view's second side shows the open page's trail in its own bar (SplitPaneBar), not in the page:
// every trail on the page registers here and renders nothing; the bar shows the deepest one.
const barTrails = new Map<string, { seq: number; items: RailCrumb[] }>();
let barTrail: RailCrumb[] | null = null;
let barSeq = 0;
const barListeners = new Set<() => void>();
function pickBarTrail() {
  let best: { seq: number; items: RailCrumb[] } | null = null;
  for (const entry of barTrails.values()) {
    if (
      !best ||
      entry.items.length > best.items.length ||
      (entry.items.length === best.items.length && entry.seq > best.seq)
    )
      best = entry;
  }
  barTrail = best?.items ?? null;
  barListeners.forEach((listener) => listener());
}
/** The trail the second side's bar shows, or null on a page without one (a section's landing page). */
export function useSplitBarTrail() {
  return useSyncExternalStore(
    (listener) => {
      barListeners.add(listener);
      return () => barListeners.delete(listener);
    },
    () => barTrail,
  );
}

export function EditorCrumbs({ items, className }: { items: RailCrumb[]; className?: string }) {
  const localize = useLocalizedUiText();
  const mobile = useOverhaulMobile();
  const id = useId();
  const latest = useRef(items);
  latest.current = items;
  const key = items.map((item) => `${item.label}${item.onClick ? "+" : ""}`).join("\u0000");
  useLayoutEffect(() => {
    if (!SPLIT_PANE) return;
    // "Library" is a label there: the second side has no Library pane of its own and stays on its page.
    const registered = latest.current.map((item, index) => ({
      label: item.label,
      onClick: item.onClick && item.onClick !== openLibraryPane ? () => latest.current[index]?.onClick?.() : undefined,
    }));
    barTrails.set(id, { seq: ++barSeq, items: registered });
    pickBarTrail();
    return () => {
      barTrails.delete(id);
      pickBarTrail();
    };
  }, [id, key]);
  if (SPLIT_PANE) return null;
  const back = [...items].reverse().find((item) => item.onClick);
  if (mobile && back?.onClick) return <MobileBackCrumb label={localize(back.label)} onBack={back.onClick} />;
  return <CrumbTrail items={items} className={className} />;
}

/** The trail itself: earlier crumbs are links, the last one names the page. */
export function CrumbTrail({ items, className }: { items: RailCrumb[]; className?: string }) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  return (
    <nav className={cn("ov-crumbs", className)} aria-label={localizeUi("ui.overhaul.oveditorhead.breadcrumb")}>
      {items.map((item, index) => {
        const last = index === items.length - 1;
        return (
          <span key={`${item.label}-${index}`} className="ov-crumbs__item">
            {index > 0 ? <ChevronRight size={12} aria-hidden="true" /> : null}
            {item.onClick ? (
              <button type="button" onClick={item.onClick} title={localize(item.label)}>
                {localize(item.label)}
              </button>
            ) : (
              <span aria-current={last ? "page" : undefined} title={localize(item.label)}>
                {localize(item.label)}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function EditorRail({
  crumbs,
  avatarUrl,
  avatarStyle,
  placeholderIcon: PlaceholderIcon,
  onReplaceAvatar,
  avatarActions,
  name,
  onNameChange,
  namePlaceholder,
  subtitle,
  onSubtitleChange,
  subtitlePlaceholder,
  byline,
  tags,
  onAddTag,
  onRemoveTag,
  tagSuggestions,
  actions,
  assist,
  sectionsTitle,
  sections,
  activeSection,
  onJump,
  addable,
  onAdd,
}: {
  crumbs?: ReactNode;
  avatarUrl: string | null;
  avatarStyle?: CSSProperties;
  placeholderIcon: LucideIcon;
  onReplaceAvatar: () => void;
  /** Extra buttons over the portrait (Crop, Generate…). */
  avatarActions?: ReactNode;
  /** Without onNameChange the name is edited in the editor's header instead. */
  name?: string;
  onNameChange?: (value: string) => void;
  namePlaceholder?: string;
  subtitle?: string;
  onSubtitleChange?: (value: string) => void;
  subtitlePlaceholder?: string;
  byline?: ReactNode;
  tags?: string[];
  onAddTag?: (value: string) => void;
  onRemoveTag?: (tag: string) => void;
  /** Tags already used in the library, offered while typing a new one (and used for its spelling). */
  tagSuggestions?: readonly string[];
  actions?: ReactNode;
  /** A helper under the action buttons (e.g. Professor Mari's "Help me fill this"). */
  assist?: ReactNode;
  sectionsTitle: string;
  sections: RailSection[];
  activeSection?: string | null;
  onJump: (id: string) => void;
  addable: { id: string; label: string }[];
  onAdd: (id: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const mobile = useOverhaulMobile();
  const [tagDraft, setTagDraft] = useState("");
  const [tagOpen, setTagOpen] = useState(false);
  // With no Chat / Save row in the rail (they sit in the page header), the helpers join the tag row.
  const assistBesideTags = Boolean(assist) && !actions && Boolean(tags && onAddTag);
  const tagFold = useTagRowsFold(tags ?? []);
  // A phone's small picture hides Crop, Generate and Replace; a tap on it opens them under it (m-07).
  const [portraitMenuOpen, setPortraitMenuOpen] = useState(false);
  const portraitRef = useRef<HTMLDivElement>(null);
  const portraitActionsId = useId();
  useEffect(() => {
    if (!portraitMenuOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!portraitRef.current?.contains(event.target as Node)) setPortraitMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPortraitMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [portraitMenuOpen]);

  // Enter/comma adds the tag and keeps the box open (and the keyboard up) for the next one;
  // Enter on an empty box, blur or Escape closes it.
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const suggestionListId = useId();
  const matchingTags = matchTagSuggestions(tagSuggestions ?? [], tags ?? [], tagDraft);
  const commitTag = (keepOpen = false, picked?: string) => {
    const typed = (picked ?? tagDraft).trim();
    // An existing tag typed in another case keeps the library's spelling, so "Witch" and "witch" don't split.
    const value = typed
      ? ((tagSuggestions ?? []).find((tag) => tag.toLowerCase() === typed.toLowerCase()) ?? typed)
      : "";
    if (value && onAddTag) onAddTag(value);
    setTagDraft("");
    setActiveSuggestion(-1);
    if (!keepOpen || !value) setTagOpen(false);
  };

  const railRef = useStickyJumpBar(activeSection);

  return (
    // Named, so screen readers list it apart from the Inspector beside the editor (panel 4 #49).
    <aside
      ref={railRef}
      className="ov-rail"
      data-component="OverhaulEditorRail"
      data-sticky-jump-bar=""
      aria-label={localizeUi("ui.overhaul.editorrail.label")}
    >
      {crumbs}
      <div
        ref={portraitRef}
        className={cn("ov-rail__portrait", !avatarUrl && "is-empty")}
        data-actions-open={portraitMenuOpen ? "" : undefined}
      >
        {avatarUrl && mobile ? (
          // On a phone the picture is a button: where its actions are hidden, a tap opens them.
          <button
            type="button"
            className="ov-rail__portrait-frame"
            aria-label={localizeUi("ui.overhaul.editorrail.pictureOptions")}
            aria-expanded={portraitMenuOpen}
            aria-controls={portraitActionsId}
            onClick={() => {
              const shown = document.getElementById(portraitActionsId)?.offsetParent;
              if (portraitMenuOpen || !shown) setPortraitMenuOpen((open) => !open);
            }}
          >
            <img src={avatarUrl} alt="" style={avatarStyle} />
          </button>
        ) : avatarUrl ? (
          // The frame clips the picture to its crop; on a narrow page it is the small square beside the name.
          <div className="ov-rail__portrait-frame">
            <img src={avatarUrl} alt="" style={avatarStyle} />
          </div>
        ) : (
          <button type="button" className="ov-rail__portrait-empty" onClick={onReplaceAvatar}>
            <PlaceholderIcon size={36} aria-hidden="true" />
            <span>{localize("Add a picture")}</span>
          </button>
        )}
        <div
          id={portraitActionsId}
          className="ov-rail__portrait-actions"
          // A picked action closes the opened list after its own click has run.
          onClick={() => portraitMenuOpen && window.setTimeout(() => setPortraitMenuOpen(false), 0)}
        >
          {avatarActions}
          <button
            type="button"
            className="ov-chip-btn"
            title={localize(avatarUrl ? "Replace" : "Upload")}
            onClick={onReplaceAvatar}
          >
            <Upload size={12} aria-hidden="true" />
            {localize(avatarUrl ? "Replace" : "Upload")}
          </button>
        </div>
      </div>

      {/* Single-line values that wrap: textareas sized to their content, Enter does not add a line. */}
      {onNameChange ? (
        <textarea
          className="ov-rail__name ov-rail__wrap"
          rows={1}
          value={name}
          onChange={(event) => onNameChange(event.target.value.replace(/\n/g, " "))}
          onKeyDown={blockNewline}
          placeholder={namePlaceholder}
          aria-label={namePlaceholder}
        />
      ) : null}
      {onSubtitleChange ? (
        <textarea
          className="ov-rail__subtitle ov-rail__wrap"
          rows={1}
          value={subtitle ?? ""}
          onChange={(event) => onSubtitleChange(event.target.value.replace(/\n/g, " "))}
          onKeyDown={blockNewline}
          placeholder={subtitlePlaceholder}
          aria-label={subtitlePlaceholder}
        />
      ) : null}
      {byline ? <p className="ov-rail__byline">{byline}</p> : null}

      {tags && onAddTag ? (
        <div className="ov-rail__tags" ref={tagFold.ref}>
          {tags.map((tag, index) => (
            <span key={tag} className="ov-tag" data-ov-tag="" hidden={tagFold.hides(index)} title={tag}>
              {/* A long tag ends in "…" inside the column instead of pushing its × past the edge. */}
              <span className="ov-tag__text">{tag}</span>
              {onRemoveTag ? (
                <button
                  type="button"
                  // 10 px icon, 24 px click area (44 on touch screens); QC panel 6, p7-05.
                  className="mari-hit-24"
                  onClick={() => onRemoveTag(tag)}
                  aria-label={localize("Remove tag {{value1}}").replace("{{value1}}", tag)}
                >
                  <X size={10} />
                </button>
              ) : null}
            </span>
          ))}
          {/* Long tag lists stop after two rows; this shows the rest (and folds them away again). */}
          {tagFold.cut !== null ? (
            <button
              type="button"
              className="ov-tag ov-tag--more"
              data-ov-tag-more=""
              aria-expanded={tagFold.open}
              onClick={() => tagFold.setOpen(!tagFold.open)}
            >
              {tagFold.open
                ? localize("Show less")
                : localizeUi("ui.overhaul.editorrail.moreTags", { count: tags.length - tagFold.cut })}
            </button>
          ) : null}
          {tagOpen ? (
            <input
              autoFocus
              className="ov-tag ov-tag--input"
              value={tagDraft}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={matchingTags.length > 0}
              aria-controls={matchingTags.length > 0 ? suggestionListId : undefined}
              aria-activedescendant={
                activeSuggestion >= 0 && activeSuggestion < matchingTags.length
                  ? `${suggestionListId}-${activeSuggestion}`
                  : undefined
              }
              onChange={(event) => {
                setTagDraft(event.target.value);
                // The first matching tag is picked, so Enter takes "harbor" for "har" (QC panel 5, p3-10); ↑ off the
                // list (or a comma) adds exactly what was typed.
                setActiveSuggestion(0);
              }}
              onBlur={() => commitTag()}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  if (matchingTags.length === 0) return;
                  event.preventDefault();
                  setActiveSuggestion((current) =>
                    event.key === "ArrowDown"
                      ? Math.min(current + 1, matchingTags.length - 1)
                      : Math.max(Math.min(current, matchingTags.length) - 1, -1),
                  );
                } else if (event.key === "Enter" || event.key === ",") {
                  event.preventDefault();
                  const picked =
                    event.key === "Enter" && activeSuggestion >= 0 && activeSuggestion < matchingTags.length
                      ? matchingTags[activeSuggestion]
                      : undefined;
                  commitTag(true, picked);
                } else if (event.key === "Escape") {
                  setTagDraft("");
                  setTagOpen(false);
                }
              }}
              placeholder={localize("tag")}
            />
          ) : (
            <button type="button" className="ov-tag ov-tag--add" onClick={() => setTagOpen(true)}>
              + {localize("tag")}
            </button>
          )}
          {/* Existing tags that match what is typed: a tap (or ↓ and Enter) adds that tag as it is spelled. */}
          {tagOpen && matchingTags.length > 0 ? (
            <ul id={suggestionListId} className="ov-tag-suggest" role="listbox" aria-label={localize("Existing tags")}>
              {matchingTags.map((tag, index) => (
                <li
                  key={tag}
                  id={`${suggestionListId}-${index}`}
                  role="option"
                  aria-selected={index === activeSuggestion}
                  className={cn("ov-tag ov-tag-suggest__item", index === activeSuggestion && "is-active")}
                  // Keep the box focused, so its blur doesn't add the half-typed text first.
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => commitTag(true, tag)}
                >
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}
          {/* Professor Mari's helpers follow the tags on the same row, and wrap below when it's full. */}
          {assistBesideTags ? assist : null}
        </div>
      ) : null}

      {/* Phones and tablets: the helper joins the action buttons as one row. */}
      {actions ? (
        <div className="ov-rail__actions">
          {actions}
          {mobile ? assist : null}
        </div>
      ) : null}
      {assist && !(mobile && actions) && !assistBesideTags ? <div className="ov-rail__assist">{assist}</div> : null}

      <div className="ov-rail__rule" />
      <p className="ov-rail__eyebrow">{sectionsTitle}</p>
      <ul className="ov-rail__sections" data-sticky-jump-strip="">
        {sections.map((section) => (
          <li key={section.id}>
            <button
              type="button"
              className={cn("ov-rail__section", activeSection === section.id && "is-on")}
              onClick={() => onJump(section.id)}
            >
              <span className="ov-rail__dot" aria-hidden="true" />
              {localize(section.label)}
            </button>
            {section.children?.length ? (
              <ul className="ov-rail__children">
                {section.children.map((child) => (
                  <li key={child.id}>
                    <button type="button" onClick={() => onJump(child.id)}>
                      {localize(child.label)}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
      {addable.length > 0 ? (
        // Every section not in use yet gets its own "+ Name" row, so nothing hides behind a menu.
        <ul className="ov-rail__addlist" aria-label={localize("Add a section")}>
          {addable.map((item) => (
            <li key={item.id}>
              <button type="button" className="ov-rail__add-item" onClick={() => onAdd(item.id)}>
                <Plus size={12} aria-hidden="true" />
                {localize(item.label)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </aside>
  );
}

/**
 * A narrow editor (the rail stacked above the fields) keeps its section chips in view: the rail sticks with only the
 * chip row showing (CSS reads --ov-rail-stick, minus the height above that row), and the lit chip scrolls into the
 * strip's view (QC panel 5, p3-02). Where the rail is a side column the value is unused.
 */
function useStickyJumpBar(activeSection: string | null | undefined) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const rail = ref.current;
    const strip = rail?.querySelector<HTMLElement>("[data-sticky-jump-strip]");
    if (!rail || !strip || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const above = strip.getBoundingClientRect().top - rail.getBoundingClientRect().top;
      rail.style.setProperty("--ov-rail-stick", `${-Math.max(0, Math.round(above))}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const strip = ref.current?.querySelector<HTMLElement>("[data-sticky-jump-strip]");
    const chip = strip?.querySelector<HTMLElement>(".ov-rail__section.is-on");
    if (!strip || !chip || strip.scrollWidth <= strip.clientWidth) return;
    const box = strip.getBoundingClientRect();
    const at = chip.getBoundingClientRect();
    if (at.left < box.left) strip.scrollBy({ left: at.left - box.left - 16 });
    else if (at.right > box.right) strip.scrollBy({ left: at.right - box.right + 16 });
  }, [activeSection]);
  return ref;
}

/** Up to six library tags matching the typed text (names starting with it first), leaving out the card's own. */
export function matchTagSuggestions(suggestions: readonly string[], current: readonly string[], draft: string) {
  const query = draft.trim().toLowerCase();
  if (!query) return [];
  const taken = new Set(current.map((tag) => tag.toLowerCase()));
  const seen = new Set<string>();
  const starts: string[] = [];
  const contains: string[] = [];
  for (const tag of suggestions) {
    const key = tag.toLowerCase();
    if (!key || taken.has(key) || seen.has(key)) continue;
    seen.add(key);
    if (key === query) starts.unshift(tag);
    else if (key.startsWith(query)) starts.push(tag);
    else if (key.includes(query)) contains.push(tag);
  }
  return [...starts, ...contains].slice(0, 6);
}

function blockNewline(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
  if (event.key === "Enter") {
    event.preventDefault();
    event.currentTarget.blur();
  }
}

/** "+ Backstory" style chips for fields that are not in use yet. */
export function AddFieldChips({
  items,
  onAdd,
}: {
  items: { id: string; label: string }[];
  onAdd: (id: string) => void;
}) {
  const localize = useLocalizedUiText();
  if (!items.length) return null;
  return (
    <div className="ov-addchips">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="ov-addchip"
          data-add-field={item.id}
          onClick={() => onAdd(item.id)}
        >
          <Plus size={13} aria-hidden="true" />
          {localize(item.label)}
        </button>
      ))}
    </div>
  );
}

/** The rail's "⋯" overflow: the editor's header actions as a labelled menu list, like Message actions. */
export function RailMoreMenu({
  open,
  onClose,
  children,
  label = "More actions",
  className,
  trigger = "[data-ov-more-trigger]",
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** English source text for the menu's small heading. */
  label?: string;
  className?: string;
  /** Selector of the button that toggles this menu (a press on it is not an outside click). */
  trigger?: string;
}) {
  const localize = useLocalizedUiText();
  // A11Y3: the ⋯ that opened it, read when it opens; from the keyboard focus starts on the first item.
  const [opener, setOpener] = useState<ReturnType<typeof menuOpenerFromClick> | null>(null);
  useLayoutEffect(() => setOpener(open ? menuOpenerFromClick() : null), [open]);
  const keys = useMenuKeyboard({
    open: open && opener !== null,
    onClose,
    trigger: opener?.opener?.closest(trigger) ? opener.opener : null,
    initialFocus: opener?.keyboard ? "first" : null,
  });
  const ref = keys.menuRef;
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target || ref.current?.contains(target) || target.closest(trigger)) return;
      onClose();
    };
    document.addEventListener("pointerdown", onPointer, true);
    return () => document.removeEventListener("pointerdown", onPointer, true);
  }, [open, onClose, ref, trigger]);
  if (!open) return null;
  return (
    <div
      ref={ref}
      className={className ? `ov-rail__more ${className}` : "ov-rail__more"}
      role="menu"
      onClick={() => window.setTimeout(onClose, 0)}
    >
      <p className="ov-rail__more-label">{localize(label)}</p>
      <div className="mari-editor-actions">{children}</div>
    </div>
  );
}

/**
 * Keeps a wrapping tag row to two lines: `cut` is the first tag that is hidden (null when every tag
 * fits), leaving room on the second line for the "+N more" button. Re-measures when the tags or the
 * rail's width change.
 */
function useTagRowsFold(tags: string[]) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const secondRowTop = useRef<number | null>(null);
  const tagKey = tags.join("\u0000");

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      setWidth((current) => (current === next ? current : next));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Pass 1: with every tag showing, find the first tag on a third line.
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const items = Array.from(node.querySelectorAll<HTMLElement>(":scope > [data-ov-tag]"));
    const wasHidden = items.map((item) => item.hidden);
    for (const item of items) item.hidden = false;
    const tops = items.map((item) => item.offsetTop);
    items.forEach((item, index) => (item.hidden = wasHidden[index]));
    const rows: number[] = [];
    for (const top of tops) if (!rows.some((row) => Math.abs(row - top) < 4)) rows.push(top);
    rows.sort((a, b) => a - b);
    if (rows.length <= 2) {
      secondRowTop.current = null;
      setCut(null);
      return;
    }
    secondRowTop.current = rows[1];
    setCut(tops.findIndex((top) => top > rows[1] + 3));
  }, [tagKey, width]);

  // Pass 2 (folded): the "+N more" button must sit on the second line too; drop tags until it does.
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || open || cut === null || cut <= 0 || secondRowTop.current === null) return;
    const more = node.querySelector<HTMLElement>(":scope > [data-ov-tag-more]");
    if (more && more.offsetTop > secondRowTop.current + 3) setCut(cut - 1);
  }, [cut, open, tagKey, width]);

  return {
    ref,
    open,
    setOpen,
    cut,
    hides: (index: number) => !open && cut !== null && index >= cut,
  };
}
