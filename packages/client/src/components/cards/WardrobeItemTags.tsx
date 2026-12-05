/**
 * A wardrobe item's tags (#10142): labels for the user and for packages, never sent to a model.
 * Precedent: the character Metadata tab's Tags field (CharacterEditor `MetadataTab`): chips with a remove button,
 * comma-separated entry, and a suggestion list filtered by what is typed. Suggestions here come from the card's
 * other wardrobe items only.
 * On an outfit a tag can also be a keyword (#10176): clicking the chip toggles it, and a keyword chip takes the selected
 * chip style (`mari-chrome-control--selected`, as on the Add button) with a key icon. The help text says so.
 * The whole chip is the toggle, on folded and open items alike (#10286); only the open item's remove button sits apart.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { KeyRound, Tag, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { normalizeWardrobeTags, WARDROBE_TAG_MAX, WARDROBE_TAGS_MAX } from "@marinara-engine/shared";

import { cn } from "../../lib/utils";
import { HelpTooltip } from "../ui/HelpTooltip";
import { NEUTRAL_SURFACE_VARIABLES } from "../ui/neutral-surface-styles";
import { Popover } from "../ui/Popover";

const MAX_SUGGESTIONS = 20;

/**
 * The picker surface (PickerWindow, as the Select dropdowns use): the chrome panel colour under the translucent
 * --secondary tint, with the neutral chrome tokens re-applied since the layer is portaled out of the editor.
 * Rows copy PickRow (PickerParts).
 */
const SUGGESTION_SURFACE = cn(
  "max-h-48 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--marinara-chat-chrome-panel-bg)] bg-[image:linear-gradient(var(--secondary),var(--secondary)),linear-gradient(var(--marinara-chat-chrome-panel-bg),var(--marinara-chat-chrome-panel-bg))] p-1 text-[var(--foreground)] shadow-2xl backdrop-blur-md",
  NEUTRAL_SURFACE_VARIABLES,
);

const isKeyword = (triggerTags: string[] | undefined, tag: string) =>
  !!triggerTags?.some((entry) => entry.toLocaleLowerCase() === tag.toLocaleLowerCase());

function TagIcon({ keyword }: { keyword: boolean }) {
  return keyword ? <KeyRound size="0.625rem" aria-hidden /> : <Tag size="0.625rem" aria-hidden />;
}

/** The keyword list with `tag` switched on or off. */
function toggledKeyword(triggerTags: string[] | undefined, tag: string, keyword: boolean): string[] {
  return keyword
    ? (triggerTags ?? []).filter((entry) => entry.toLocaleLowerCase() !== tag.toLocaleLowerCase())
    : [...(triggerTags ?? []), tag];
}

/**
 * One tag chip. With `onTriggerChange` the chip itself is the keyword toggle, edge to edge (the press animation
 * already played on the whole chip while only its icon and word took the click, #10286), with no text selection on
 * quick clicks. `onRemove` adds the remove button at the chip's end, outside the toggle.
 */
function WardrobeTagChip({
  tag,
  triggerTags,
  onTriggerChange,
  onRemove,
}: {
  tag: string;
  triggerTags?: string[];
  onTriggerChange?: (triggerTags: string[]) => void;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const keyword = isKeyword(triggerTags, tag);
  const label = t(keyword ? "ui.cards.wardrobe.tagsKeywordOn" : "ui.cards.wardrobe.tagsKeywordOff", { tag });
  const chip = cn(
    "mari-chrome-control mari-chrome-control--compact select-none",
    keyword && "mari-chrome-control--selected",
  );
  const content = (
    <>
      <TagIcon keyword={keyword} />
      {tag}
      {keyword && !onTriggerChange && <span className="sr-only">{t("ui.cards.wardrobe.tagsKeywordStatus")}</span>}
    </>
  );
  // Inside the split chip below, the chip has no padding, so the × needs no negative margins to reach its edge.
  const removeButton = (split: boolean) => (
    <button
      type="button"
      onClick={onRemove}
      className={cn(
        "self-stretch rounded-r-[0.625rem] py-1 pr-2 pl-1 transition-colors hover:bg-[var(--primary)]/15 hover:text-[var(--primary)]",
        !split && "-my-1 -mr-2.5",
      )}
      title={t("ui.cards.wardrobe.tagsRemove", { tag })}
      aria-label={t("ui.cards.wardrobe.tagsRemove", { tag })}
    >
      <X size="0.625rem" aria-hidden />
    </button>
  );
  const remove = onRemove && removeButton(false);
  if (!onTriggerChange) {
    return (
      <span className={chip}>
        {content}
        {remove}
      </span>
    );
  }
  const toggle = () => onTriggerChange(toggledKeyword(triggerTags, tag, keyword));
  if (!onRemove) {
    return (
      <button type="button" onClick={toggle} aria-pressed={keyword} title={label} aria-label={label} className={chip}>
        {content}
      </button>
    );
  }
  // The toggle fills the chip up to the remove button, its padding included. `!`: the chip's padding and gap come from
  // unlayered CSS, which beats plain Tailwind utilities.
  return (
    <span className={cn(chip, "gap-0! p-0!")}>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={keyword}
        title={label}
        aria-label={label}
        className="inline-flex items-center gap-1 self-stretch rounded-l-[0.625rem] py-1 pr-1 pl-2.5"
      >
        {content}
      </button>
      {removeButton(true)}
    </span>
  );
}

/**
 * A folded item's tags, toggled as keywords right there when `onTriggerChange` is passed (#10286). `leading` goes
 * first (the kind badge, which leaves the row on phones, #10274); with no tags the line shows only on phones.
 */
export function WardrobeItemTagChips({
  tags,
  triggerTags,
  onTriggerChange,
  leading,
}: {
  tags: string[];
  triggerTags?: string[];
  onTriggerChange?: (triggerTags: string[]) => void;
  leading?: ReactNode;
}) {
  if (tags.length === 0 && !leading) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5 sm:pl-[5.25rem]", tags.length === 0 && "sm:hidden")}>
      {leading}
      {tags.map((tag) => (
        <WardrobeTagChip key={tag} tag={tag} triggerTags={triggerTags} onTriggerChange={onTriggerChange} />
      ))}
    </div>
  );
}

export function WardrobeItemTags({
  tags,
  suggestions,
  itemName,
  onChange,
  triggerTags,
  onTriggerChange,
}: {
  tags: string[];
  /** The tags marked as keywords (#10176). Pass `onTriggerChange` too to let a click toggle them. */
  triggerTags?: string[];
  onTriggerChange?: (triggerTags: string[]) => void;
  /** Tags on the card's other items, most used first. */
  suggestions: [tag: string, count: number][];
  itemName: string;
  onChange: (tags: string[]) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const listboxId = useId();
  const full = tags.length >= WARDROBE_TAGS_MAX;
  const present = new Set(tags.map((tag) => tag.toLocaleLowerCase()));
  const filter = draft.split(",").at(-1)?.trim().toLocaleLowerCase() ?? "";
  const shownSuggestions = suggestions
    .filter(([tag]) => !present.has(tag.toLocaleLowerCase()) && tag.toLocaleLowerCase().includes(filter))
    .slice(0, MAX_SUGGESTIONS);
  const listShown = open && !full && shownSuggestions.length > 0;
  const activeIndex = active < shownSuggestions.length ? active : -1;
  useEffect(() => {
    if (!listShown || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, listShown]);

  // The same rules as the stored card: trimmed, cut, no case-insensitive repeats, at most WARDROBE_TAGS_MAX.
  const add = (value = draft, picked: string[] = []) => {
    const next = normalizeWardrobeTags([...tags, ...value.split(","), ...picked]);
    if (next.length !== tags.length) onChange(next);
    setDraft("");
    setActive(-1);
  };
  const pick = (tag: string) => {
    // Replace only the part being typed, so earlier comma-separated tags in the draft are kept.
    // The picked tag stays whole: a stored tag may itself contain a comma.
    add(draft.split(",").slice(0, -1).join(","), [tag]);
    setOpen(false);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-start gap-2 text-xs">
        <span className="flex w-20 shrink-0 items-center gap-1 pt-2 text-[var(--muted-foreground)]">
          <span className="truncate">{t("ui.cards.wardrobe.tags")}</span>
          <HelpTooltip text={t("ui.cards.wardrobe.tagsHint")} wide />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <WardrobeTagChip
                  key={tag}
                  tag={tag}
                  triggerTags={triggerTags}
                  onTriggerChange={onTriggerChange}
                  onRemove={() => onChange(tags.filter((entry) => entry !== tag))}
                />
              ))}
            </div>
          )}
          <div className="flex gap-1.5">
            <div ref={containerRef} className="relative min-w-0 flex-1">
              <input
                value={draft}
                disabled={full}
                maxLength={WARDROBE_TAG_MAX * WARDROBE_TAGS_MAX}
                onFocus={() => {
                  setOpen(true);
                  setActive(-1);
                }}
                onBlur={(event) => {
                  if (!(event.relatedTarget instanceof Node) || !containerRef.current?.contains(event.relatedTarget)) {
                    setOpen(false);
                    setActive(-1);
                  }
                }}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setActive(-1);
                  setOpen(true);
                }}
                onKeyDown={(event) => {
                  // Keys pressed while an input method is composing belong to the composition.
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (event.key === "ArrowDown" && shownSuggestions.length > 0) {
                    event.preventDefault();
                    setOpen(true);
                    setActive((current) => (current < 0 ? 0 : (current + 1) % shownSuggestions.length));
                  } else if (event.key === "ArrowUp" && shownSuggestions.length > 0) {
                    event.preventDefault();
                    setOpen(true);
                    setActive((current) =>
                      current < 0
                        ? shownSuggestions.length - 1
                        : (current - 1 + shownSuggestions.length) % shownSuggestions.length,
                    );
                  } else if (event.key === "Enter") {
                    event.preventDefault();
                    if (listShown && activeIndex >= 0) pick(shownSuggestions[activeIndex]![0]);
                    else add();
                  } else if (event.key === "Escape" && listShown) {
                    event.preventDefault();
                    event.stopPropagation();
                    setOpen(false);
                    setActive(-1);
                  }
                }}
                role="combobox"
                aria-label={t("ui.cards.wardrobe.tagsLabel", { name: itemName })}
                aria-autocomplete="list"
                aria-expanded={listShown}
                aria-controls={listShown ? listboxId : undefined}
                aria-activedescendant={listShown && activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined}
                placeholder={t(full ? "ui.cards.wardrobe.tagsFull" : "ui.cards.wardrobe.tagsPlaceholder", {
                  count: WARDROBE_TAGS_MAX,
                })}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-1.5 text-xs outline-none focus:border-[var(--primary)]/40 disabled:opacity-60"
              />
              {/* A portaled layer (client overlay rule), so a sibling item or a clipping ancestor can't cover it.
                  Focus stays in the input: the options take no focus and cancel their mousedown. */}
              <Popover
                open={listShown}
                onClose={() => {
                  setOpen(false);
                  setActive(-1);
                }}
                anchorRef={containerRef}
                gap={4}
                matchAnchorWidth
                className={SUGGESTION_SURFACE}
              >
                <div id={listboxId} role="listbox" aria-label={t("ui.cards.wardrobe.tags")}>
                  {shownSuggestions.map(([tag, count], index) => (
                    <button
                      key={tag}
                      ref={(element) => {
                        optionRefs.current[index] = element;
                      }}
                      id={`${listboxId}-${index}`}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={index === activeIndex}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pick(tag)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left transition-colors max-md:min-h-13",
                        index === activeIndex ? "bg-foreground/10 text-foreground" : "hover:bg-foreground/[0.06]",
                      )}
                    >
                      <span className="min-w-0 truncate text-xs font-medium">{tag}</span>
                      <span className="shrink-0 text-[0.6875rem] text-foreground/50">{count}</span>
                    </button>
                  ))}
                </div>
              </Popover>
            </div>
            <button
              type="button"
              disabled={full || !draft.trim()}
              onClick={() => add()}
              className="mari-chrome-control mari-chrome-control--compact mari-chrome-control--selected px-3 py-1.5"
            >
              {t("ui.cards.wardrobe.tagsAdd")}
            </button>
          </div>
          {/* Keywords are found by clicking a chip, so say so on screen, not only in the tooltip (#10176). */}
          {onTriggerChange && tags.length > 0 && (
            <p className="text-xs text-[var(--muted-foreground)]">{t("ui.cards.wardrobe.tagsKeywordHint")}</p>
          )}
        </div>
      </div>
    </div>
  );
}
