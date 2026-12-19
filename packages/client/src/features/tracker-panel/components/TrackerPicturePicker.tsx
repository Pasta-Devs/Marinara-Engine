import { useMemo, useState, type ReactNode } from "react";
import { ImageOff, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BACKGROUND_THUMBNAIL_WIDTH } from "@marinara-engine/shared";
import { AgentSettingsSegmentedControl } from "../../../components/chat/AgentSettingsControls";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Modal } from "../../../components/ui/Modal";
import { SHEET_BUTTON_SECONDARY } from "../../../components/ui/neutral-surface-styles";
import { SearchInput } from "../../../components/ui/SearchInput";
import { Spinner } from "../../../components/ui/Spinner";
import { useDebouncedValue } from "../../../hooks/use-debounced-value";
import { useChatAssetSearch } from "../../../hooks/use-gallery";
import { useChat } from "../../../hooks/use-chats";
import { useEntriesAcrossLorebooks, useLorebooks } from "../../../hooks/use-lorebooks";
import {
  deriveActiveLorebookViews,
  getChatActiveLorebookIds,
  getChatExcludedLorebookIds,
} from "../../../lib/chat-lorebooks";
import { flattenPaginatedItems } from "../../../lib/list-pagination";
import { pickFiles } from "../../../lib/pick-files";
import { listTrackerLorebookPictures, lorebookPictureMatchesSearch } from "../lib/tracker-lorebook-pictures";

type PictureSource = "lorebook" | "gallery";

interface TrackerPicturePickerProps {
  chatId: string;
  characterName: string;
  onClose: () => void;
  onPickFile: (file: File) => void;
  /** A picture Marinara already has, by its `/api/` address. */
  onPickPicture: (url: string) => void;
}

/** Gallery tiles load the server's small preview; lorebook pictures and sprites have none. */
function tileSrc(url: string): string {
  return /^\/api\/(?:gallery\/file\/[^/?#]+|characters\/(?:personas\/)?[^/?#]+\/gallery\/file)\/[^/?#]+$/.test(url)
    ? `${url}?w=${BACKGROUND_THUMBNAIL_WIDTH}`
    : url;
}

function PictureTile({
  url,
  title,
  detail,
  onPick,
}: {
  url: string;
  title: string;
  detail: string;
  onPick: (url: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(url)}
      className="min-w-0 overflow-hidden rounded-lg bg-[var(--secondary)] text-left ring-1 ring-[var(--border)] transition-shadow hover:ring-[var(--primary)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
    >
      <img
        src={tileSrc(url)}
        alt=""
        loading="lazy"
        decoding="async"
        className="aspect-square w-full bg-[var(--muted)] object-cover object-top"
      />
      <span className="block space-y-0.5 p-2">
        <span className="block truncate text-xs font-medium text-[var(--foreground)]">{title}</span>
        {detail && <span className="block truncate text-[0.6875rem] text-[var(--muted-foreground)]">{detail}</span>}
      </span>
    </button>
  );
}

/** Where a tracked character's picture comes from: the chat's lorebooks, its galleries, or a file on this device. */
export function TrackerPicturePicker({
  chatId,
  characterName,
  onClose,
  onPickFile,
  onPickPicture,
}: TrackerPicturePickerProps) {
  const { t } = useTranslation();
  const [chosenSource, setChosenSource] = useState<PictureSource | null>(null);
  const [search, setSearch] = useState("");
  const gallerySearch = useDebouncedValue(search.trim(), 300);

  const chat = useChat(chatId);
  const books = useLorebooks(undefined, { includeHidden: true });
  const bookIds = useMemo(
    () =>
      chat.data && books.data
        ? deriveActiveLorebookViews({
            activeLorebookIds: getChatActiveLorebookIds(chat.data),
            chat: chat.data,
            dropExcluded: true,
            excludedLorebookIds: getChatExcludedLorebookIds(chat.data),
            lorebooks: books.data,
          }).map((book) => book.id)
        : [],
    [books.data, chat.data],
  );
  const entries = useEntriesAcrossLorebooks(bookIds);
  const lorebookPictures = useMemo(
    () => listTrackerLorebookPictures(entries.entries ?? [], characterName),
    [characterName, entries.entries],
  );
  const lorebookLoading = chat.isLoading || books.isLoading || entries.isLoading;
  const lorebookFailed = chat.isError || books.isError || entries.isError;
  const shownLorebookPictures = lorebookPictures.filter((picture) => lorebookPictureMatchesSearch(picture, search));

  // Until the user chooses, the lorebook tab opens only when it has something to show.
  const source =
    chosenSource ?? (lorebookLoading || lorebookPictures.length > 0 ? ("lorebook" as const) : ("gallery" as const));
  const gallery = useChatAssetSearch(source === "gallery" ? chatId : undefined, gallerySearch, { browse: true });
  // A tracker picture has to be a bitmap, so an SVG sprite could be picked but never saved.
  const galleryPictures = flattenPaginatedItems(gallery.data?.pages).filter(
    (asset) => !/\.svg(?:\?|$)/i.test(asset.url),
  );
  // The last results stay up while a search loads, unless they were empty: then it shows as loading, not as no match.
  const gallerySettled = gallerySearch === search.trim() && !gallery.isPlaceholderData;
  const galleryLoading = gallery.isLoading || (!gallerySettled && !gallery.isError && galleryPictures.length === 0);

  const pickFromDevice = () =>
    pickFiles({
      accept: "image/*",
      onSelect: (files) => {
        const file = files[0];
        if (file) onPickFile(file);
      },
    });

  const loading = source === "lorebook" ? lorebookLoading : galleryLoading;
  const failed = source === "lorebook" ? lorebookFailed : gallery.isError && galleryPictures.length === 0;
  const retry = () => {
    if (source === "gallery") void gallery.refetch();
    else {
      if (chat.isError) void chat.refetch();
      if (books.isError) void books.refetch();
      if (entries.isError) void entries.refetch();
    }
  };
  const count = source === "lorebook" ? shownLorebookPictures.length : galleryPictures.length;

  let results: ReactNode;
  if (loading) {
    results = (
      <div className="flex justify-center py-12" role="status" aria-label={t("ui.trackerPanel.picturepicker.loading")}>
        <Spinner size="md" />
      </div>
    );
  } else if (failed) {
    results = (
      <div className="flex flex-col items-center gap-3 py-12 text-center" role="alert">
        <p className="text-xs text-[var(--muted-foreground)]">{t("ui.trackerPanel.picturepicker.loadFailed")}</p>
        <Button size="small" onClick={retry}>
          {t("ui.trackerPanel.picturepicker.retry")}
        </Button>
      </div>
    );
  } else if (count === 0 && !(source === "gallery" && gallery.hasNextPage)) {
    results = (
      <EmptyState
        icon={<ImageOff size="1.25rem" className="text-[var(--muted-foreground)]" />}
        tileClassName="bg-[var(--secondary)]"
        message={t(
          search.trim()
            ? "ui.trackerPanel.picturepicker.noMatches"
            : source === "lorebook"
              ? "ui.trackerPanel.picturepicker.noLorebookPictures"
              : "ui.trackerPanel.picturepicker.noGalleryPictures",
        )}
      />
    );
  } else {
    results = (
      <>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
          {source === "lorebook"
            ? shownLorebookPictures.map((picture) => (
                <PictureTile
                  key={picture.path}
                  url={picture.path}
                  title={picture.entryName}
                  detail={picture.caption}
                  onPick={onPickPicture}
                />
              ))
            : galleryPictures.map((asset) => (
                <PictureTile
                  key={asset.id}
                  url={asset.url}
                  title={asset.prompt || asset.name}
                  detail={asset.ownerName}
                  onPick={onPickPicture}
                />
              ))}
        </div>
        {source === "gallery" && gallery.hasNextPage && (
          <div className="flex justify-center pt-3">
            <Button size="small" disabled={gallery.isFetchingNextPage} onClick={() => void gallery.fetchNextPage()}>
              {t("ui.trackerPanel.picturepicker.showMore")}
            </Button>
          </div>
        )}
      </>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("ui.trackerPanel.picturepicker.title", { name: characterName })}
      width="max-w-2xl"
      dataComponent="TrackerPicturePicker"
      footer={
        <button type="button" onClick={pickFromDevice} className={SHEET_BUTTON_SECONDARY}>
          <Upload size="0.875rem" />
          {t("ui.trackerPanel.picturepicker.upload")}
        </button>
      }
    >
      <div className="space-y-3">
        <AgentSettingsSegmentedControl<PictureSource>
          variant="joined"
          value={source}
          onChange={setChosenSource}
          options={[
            { id: "lorebook", label: t("ui.trackerPanel.picturepicker.lorebook") },
            { id: "gallery", label: t("ui.trackerPanel.picturepicker.gallery") },
          ]}
        />
        <SearchInput
          value={search}
          onChange={setSearch}
          label={t("ui.trackerPanel.picturepicker.search")}
          placeholder={t("ui.trackerPanel.picturepicker.search")}
        />
        {results}
      </div>
    </Modal>
  );
}
