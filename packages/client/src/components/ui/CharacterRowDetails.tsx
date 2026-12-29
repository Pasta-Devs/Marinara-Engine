import { useTranslation as useUiTranslation } from "react-i18next";
import { formatEstimatedTokens } from "../../lib/character-token-count";

/** The lines under a character row's name: what it is (tags), then tokens and creator, quietly. */
export function CharacterRowDetails({
  tokens,
  creatorLine,
  tags,
  onTag,
  hidden,
}: {
  tokens: number | null;
  creatorLine: string | null | undefined;
  tags: string[];
  onTag: (tag: string) => void;
  hidden?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  if (hidden) return null;
  return (
    <>
      {tags.length > 0 && (
        <div data-character-row-tags className="my-0.5 flex min-w-0 gap-0.5 overflow-hidden whitespace-nowrap">
          {tags.slice(0, 3).map((tag) => (
            <button
              type="button"
              key={tag}
              onClick={(event) => {
                event.stopPropagation();
                onTag(tag);
              }}
              className="mari-chrome-muted-badge min-w-0 cursor-pointer truncate px-1.5 py-px text-[0.625rem] hover:text-[var(--foreground)]"
            >
              {tag}
            </button>
          ))}
          {tags.length > 3 && (
            <span className="mari-chrome-muted-badge shrink-0 px-1.5 py-px text-[0.625rem]">+{tags.length - 3}</span>
          )}
        </div>
      )}
      <div
        className="mari-chrome-text-muted flex min-w-0 items-center gap-1 text-[0.625rem] opacity-70"
        title={localizeUi("ui.panels.characterspanel.estimatedFromCharacterCardTextFieldsActualTokenizerCounts")}
      >
        {tokens !== null && <span className="whitespace-nowrap">{formatEstimatedTokens(tokens, localizeUi)}</span>}
        {creatorLine && <span className="min-w-0 truncate">· {creatorLine}</span>}
      </div>
    </>
  );
}
