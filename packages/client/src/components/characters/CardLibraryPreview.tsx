import { Check, Star, User } from "lucide-react";
import type { AvatarCrop } from "@marinara-engine/shared";
import { useTranslation } from "react-i18next";
import { getAvatarCropStyle, isLegacyAvatarCrop } from "../../lib/utils";
import { AvatarImage } from "./AvatarImage";

export type LibraryPreviewCard = {
  id: string;
  name: string;
  title?: string | null;
  meta?: string | null;
  summary: string;
  avatarPath: string | null;
  avatarCrop?: AvatarCrop;
  favorite: boolean;
  active?: boolean;
  tags: string[];
  /** Absent for kinds without a card-text estimate; lorebooks show `entryCount` instead. */
  tokenEstimate?: number;
  entryCount?: number;
};

/** A character card, used in the optional home widget. */
export function CardLibraryPreview({ card, onClick }: { card: LibraryPreviewCard; onClick: () => void }) {
  const { t: localizeUi } = useTranslation();
  const portrait = card.avatarPath ? (
    <AvatarImage
      src={card.avatarPath}
      alt={card.name}
      loading="lazy"
      iconSize="1.5rem"
      className="h-full w-full object-cover"
      style={getAvatarCropStyle(card.avatarCrop)}
    />
  ) : null;
  return (
    <button
      type="button"
      data-card-library-card={card.id}
      onClick={onClick}
      className="group flex min-h-0 w-full flex-1 items-stretch overflow-hidden rounded-[1.25rem] border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--card)]/70 text-left shadow-[0_20px_50px_-32px_rgba(15,23,42,0.75)] transition-[border-color,box-shadow] hover:border-[var(--marinara-chat-chrome-button-border-hover)] hover:shadow-[0_24px_60px_-32px_color-mix(in_srgb,var(--marinara-chat-chrome-accent)_35%,transparent)]"
    >
      <div
        data-card-library-avatar
        className="mari-avatar-placeholder mari-avatar-placeholder--character relative min-h-0 w-[28%] max-w-20 shrink-0 self-stretch overflow-hidden [container-type:size]"
      >
        {portrait ? (
          card.avatarCrop && !isLegacyAvatarCrop(card.avatarCrop) ? (
            // Source crops are square. Cover the rectangular preview with that square, without stretching it.
            <div className="absolute left-1/2 top-1/2 aspect-square w-[max(100cqw,100cqh)] -translate-x-1/2 -translate-y-1/2">
              {portrait}
            </div>
          ) : (
            portrait
          )
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[var(--marinara-chat-chrome-panel-title)]">
            <User size="1.5rem" className="sm:h-8 sm:w-8" />
          </div>
        )}
        {card.favorite && (
          <div
            data-character-favorite-indicator="card"
            className="mari-chrome-accent-surface mari-accent-animated mari-chrome-tag absolute right-1 top-1 inline-flex items-center gap-1 px-1 py-1 text-[0.5625rem] font-medium backdrop-blur-sm"
            title={localizeUi("ui.characters.cardlibrarydetailcard.favorite")}
          >
            <Star size="0.625rem" className="fill-current sm:h-[0.6875rem] sm:w-[0.6875rem]" />
          </div>
        )}
        {card.active && (
          <div className="mari-chrome-accent-surface mari-chrome-tag absolute right-2 top-2 inline-flex items-center gap-1 px-2 py-1 text-[0.5625rem] font-medium backdrop-blur-sm sm:right-3 sm:top-3 sm:text-[0.625rem]">
            <Check size="0.625rem" /> {localizeUi("ui.characters.lorebooktab.active")}
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1 p-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-[var(--marinara-chat-chrome-panel-title)]">
            {card.name}
          </div>
          {card.title && (
            <div className="mt-0.5 truncate text-[0.625rem] italic text-[var(--marinara-chat-chrome-panel-muted)] sm:mt-1 sm:text-[0.6875rem]">
              {card.title}
            </div>
          )}
          {card.meta && (
            <div className="mt-0.5 truncate text-[0.5625rem] font-semibold uppercase tracking-[0.14em] text-[var(--marinara-chat-chrome-panel-muted)] sm:mt-1 sm:text-[0.625rem] sm:tracking-[0.18em]">
              {card.meta}
            </div>
          )}
        </div>
        <p className="line-clamp-2 text-[0.6875rem] leading-4 text-[var(--marinara-chat-chrome-panel-muted)]">
          {card.summary.length > 180 ? card.summary.slice(0, 177).trimEnd() + "..." : card.summary}
        </p>
      </div>
    </button>
  );
}
