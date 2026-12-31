// Card tags: the chip field with suggestions from the card's own library, shared by both editors.
// The editor owns the draft (`newTag`) and the tag edits; this field owns the suggestion list.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Tag, X } from "lucide-react";
import type { CardLibrary } from "@marinara-engine/shared";
import { useAllCharacterCatalog, usePersonas } from "../../hooks/use-characters";
import { cn } from "../../lib/utils";
import { HelpTooltip } from "../ui/HelpTooltip";

const MAX_TAG_SUGGESTIONS = 50;

// Copy that names the library; everything else is shared.
const CARD_TAGS_COPY = {
  character: { help: "ui.characters.metadatatab.labelsForOrganizingCharactersUseTagsLikeFantasySci" },
  persona: { help: "ui.personas.personametadatatab.labelsForOrganizingPersonasUseTagsLikeFantasyModern" },
} as const;

/** Adds the comma-separated tags in `rawInput` that the card doesn't have yet; returns `existingTags` when none. */
export function appendNewTags(existingTags: string[], rawInput: string) {
  const seen = new Set(existingTags);
  const additions: string[] = [];

  for (const tag of rawInput.split(",").map((part) => part.trim())) {
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    additions.push(tag);
  }

  return additions.length > 0 ? [...existingTags, ...additions] : existingTags;
}

export function CardTagsField({
  library,
  tags,
  newTag,
  setNewTag,
  addTag,
  removeTag,
  removeAllTags,
}: {
  library: CardLibrary;
  tags: string[];
  newTag: string;
  setNewTag: (value: string) => void;
  /** Adds `value` (default: the draft) and clears the draft. */
  addTag: (value?: string) => void;
  removeTag: (tag: string) => void;
  removeAllTags: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [tagSuggestionsOpen, setTagSuggestionsOpen] = useState(false);
  const [activeTagSuggestionIndex, setActiveTagSuggestionIndex] = useState(-1);
  // The whole library is only downloaded once the tag field is first focused.
  const [tagCatalogRequested, setTagCatalogRequested] = useState(false);
  const { data: allCharacters } = useAllCharacterCatalog(tagCatalogRequested && library === "character");
  const { data: allPersonas } = usePersonas(tagCatalogRequested && library === "persona");
  const tagListboxId = useId();
  const tagSuggestionsContainerRef = useRef<HTMLDivElement>(null);
  const tagSuggestionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const existingTagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const cards: Array<{ tags?: string[] }> = (library === "persona" ? allPersonas : allCharacters) ?? [];
    for (const card of cards) {
      for (const tag of card.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [allCharacters, allPersonas, library]);
  const existingTagSet = useMemo(() => new Set(tags.map((tag) => tag.toLowerCase())), [tags]);
  const tagFilter = newTag.split(",").at(-1)?.trim().toLowerCase() ?? "";
  const allTagSuggestions = useMemo(() => {
    return existingTagCounts.filter(([tag]) => {
      const lowerTag = tag.toLowerCase();
      return !existingTagSet.has(lowerTag) && lowerTag.includes(tagFilter);
    });
  }, [existingTagCounts, existingTagSet, tagFilter]);
  const tagSuggestions = allTagSuggestions.slice(0, MAX_TAG_SUGGESTIONS);
  const tagSuggestionsShown = tagSuggestionsOpen && tagSuggestions.length > 0;
  const activeSuggestionIndex = activeTagSuggestionIndex < tagSuggestions.length ? activeTagSuggestionIndex : -1;
  const pickTagSuggestion = (tag: string) => {
    // Replace only the part being typed, so earlier comma-separated tags in the draft are kept.
    let nextIndex = -1;
    if (tagSuggestions.length > 1) {
      nextIndex = activeSuggestionIndex;
      if (nextIndex >= allTagSuggestions.length - 1) {
        nextIndex--;
      }
    }
    addTag([...newTag.split(",").slice(0, -1), tag].join(","));
    setActiveTagSuggestionIndex(nextIndex);
  };
  useEffect(() => {
    if (!tagSuggestionsOpen || activeSuggestionIndex < 0) return;
    tagSuggestionRefs.current[activeSuggestionIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeSuggestionIndex, tagSuggestionsOpen]);

  return (
    <div className="mari-editor-labeled" data-mari-field="tags">
      <div className="flex items-center justify-between gap-2">
        <span className="mari-editor-label inline-flex items-center gap-1">
          {localizeUi("ui.characters.metadatatab.tags")} <HelpTooltip text={localizeUi(CARD_TAGS_COPY[library].help)} />
        </span>
        {tags.length > 0 && (
          <button
            type="button"
            onClick={removeAllTags}
            className="text-xs font-medium text-[var(--primary)] hover:underline"
          >
            {localizeUi("ui.characters.metadatatab.removeAll")}
          </button>
        )}
      </div>
      <div
        ref={tagSuggestionsContainerRef}
        className="mari-editor-chipbox mari-chrome-field"
        onBlur={(event) => {
          // Focus moving between the input, Add and a suggestion keeps the list; leaving the box closes it.
          if (
            !(event.relatedTarget instanceof Node) ||
            !tagSuggestionsContainerRef.current?.contains(event.relatedTarget)
          ) {
            setTagSuggestionsOpen(false);
            setActiveTagSuggestionIndex(-1);
          }
        }}
      >
        {tags.map((tag) => (
          <span key={tag} className="mari-chrome-control mari-chrome-control--compact group/tag">
            <Tag size="0.625rem" />
            {tag}
            <button
              type="button"
              onClick={() => {
                removeTag(tag);
                setTagSuggestionsOpen(false);
                setActiveTagSuggestionIndex(-1);
              }}
              className="mari-hit-24 ml-0.5 rounded-full p-0.5 transition-colors hover:bg-[var(--primary)]/15 hover:text-[var(--primary)]"
              title={localizeUi("ui.characters.metadatatab.removeTagValue1", { value1: tag })}
            >
              <X size="0.625rem" />
            </button>
          </span>
        ))}
        <input
          value={newTag}
          onFocus={() => {
            setTagCatalogRequested(true);
            setTagSuggestionsOpen(true);
            setActiveTagSuggestionIndex(-1);
          }}
          onChange={(event) => {
            setNewTag(event.target.value);
            setActiveTagSuggestionIndex(-1);
            setTagSuggestionsOpen(true);
          }}
          onKeyDown={(event) => {
            // Keys pressed while an input method is composing belong to the composition.
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "ArrowDown" && tagSuggestions.length > 0) {
              event.preventDefault();
              setTagSuggestionsOpen(true);
              setActiveTagSuggestionIndex((current) => (current < 0 ? 0 : (current + 1) % tagSuggestions.length));
            } else if (event.key === "ArrowUp" && tagSuggestions.length > 0) {
              event.preventDefault();
              setTagSuggestionsOpen(true);
              setActiveTagSuggestionIndex((current) =>
                current < 0 ? tagSuggestions.length - 1 : (current - 1 + tagSuggestions.length) % tagSuggestions.length,
              );
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (tagSuggestionsOpen && activeSuggestionIndex >= 0) {
                pickTagSuggestion(tagSuggestions[activeSuggestionIndex][0]);
              } else {
                addTag();
                if (tagSuggestions.length > 0 && tagFilter !== "") {
                  setActiveTagSuggestionIndex(0);
                }
              }
            } else if (event.key === "Escape" && tagSuggestionsOpen) {
              event.preventDefault();
              setTagSuggestionsOpen(false);
              setActiveTagSuggestionIndex(-1);
            }
          }}
          role="combobox"
          aria-label={localizeUi("ui.characters.metadatatab.tags")}
          aria-autocomplete="list"
          aria-expanded={tagSuggestionsShown}
          aria-controls={tagSuggestionsShown ? tagListboxId : undefined}
          aria-activedescendant={
            tagSuggestionsShown && activeSuggestionIndex >= 0 ? `${tagListboxId}-${activeSuggestionIndex}` : undefined
          }
          placeholder={localizeUi("ui.characters.metadatatab.addTag")}
          className="mari-editor-chipbox-input"
        />
        {tagSuggestionsShown && (
          <div
            id={tagListboxId}
            role="listbox"
            aria-label={localizeUi("ui.characters.metadatatab.tags")}
            className="mari-menu absolute inset-x-0 top-full z-30 mt-1 max-h-48 overflow-y-auto py-1"
          >
            {tagSuggestions.map(([tag, count], index) => (
              <button
                key={tag}
                ref={(element) => {
                  tagSuggestionRefs.current[index] = element;
                }}
                id={`${tagListboxId}-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={index === activeSuggestionIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pickTagSuggestion(tag)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors",
                  index === activeSuggestionIndex
                    ? "bg-[var(--primary)]/10 text-[var(--primary)]"
                    : "text-[var(--foreground)] hover:bg-foreground/[0.06]",
                )}
              >
                <span className="min-w-0 truncate">{tag}</span>
                <span className="shrink-0 text-[0.625rem] text-[var(--muted-foreground)]">{count}</span>
              </button>
            ))}
          </div>
        )}
        {newTag.trim() && (
          <button
            type="button"
            onClick={() => addTag()}
            className="mari-chrome-control mari-chrome-control--compact mari-chrome-control--selected"
          >
            {localizeUi("ui.characters.metadatatab.add")}
          </button>
        )}
      </div>
      <p className="mari-editor-hint">{localizeUi("editor.hints.tags")}</p>
    </div>
  );
}
