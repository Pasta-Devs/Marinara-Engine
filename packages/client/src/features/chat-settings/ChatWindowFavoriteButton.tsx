import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useShallow } from "zustand/react/shallow";
import { Badge, BadgeCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  getChatWindowDefaultSettingsKey,
  parseChatWindowDefault,
  type ChatMode,
  type ChatWindowDefault,
  type ScopedRegexMode,
} from "@marinara-engine/shared";
import { api } from "../../lib/api-client";
import { LIBRARY_LIST_QUERY_OPTIONS } from "../../lib/query-client";
import {
  isEmptyWindowLayoutSnapshot,
  parseWindowLayoutSnapshot,
  serializeWindowLayoutSnapshot,
} from "../../lib/floating-window-layout";
import { selectWindowLayoutSnapshot, useFloatingWindowStore } from "../../stores/floating-window.store";

/**
 * Save an arrangement for future chats without changing any existing chat or profile. It carries the
 * chat's Scoped Regex Scripts choice too (#8676); `null` means the chat follows its prompt preset.
 */
export function ChatWindowFavoriteButton({
  mode,
  hintsDismissed,
  scopedRegexMode,
}: {
  mode: ChatMode;
  hintsDismissed: boolean;
  scopedRegexMode: ScopedRegexMode | null;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const settingsKey = getChatWindowDefaultSettingsKey(mode);
  const queryKey = ["chat-window-default", mode];
  const path = `/app-settings/${settingsKey}`;
  const favorite = useQuery({
    queryKey,
    queryFn: async () => parseChatWindowDefault((await api.get<{ value: string | null }>(path)).value),
    // Saving sets it here, so it only needs a refetch for a save made on another device.
    ...LIBRARY_LIST_QUERY_OPTIONS,
  });
  // This small button alone subscribes to moves, pinning and docking to show whether the saved setup matches.
  const windows = useFloatingWindowStore(
    useShallow(({ layouts, detached, phoneBubbles, bubbles, phoneMenu, buttonLayout }) => ({
      layouts,
      detached,
      phoneBubbles,
      bubbles,
      phoneMenu,
      buttonLayout,
    })),
  );
  const layout = selectWindowLayoutSnapshot(windows);
  const savedLayout = parseWindowLayoutSnapshot(favorite.data?.windowLayout);
  // Upgraded defaults choose button slots on each device. Those automatic slots still represent
  // the favorite until the user moves a button; explicit favorites keep their exact saved points.
  const comparableLayout = { ...layout };
  for (const key of ["bubbles", "phoneBubbles"] as const) {
    comparableLayout[key] = Object.fromEntries(
      Object.entries(layout[key] ?? {}).filter(([id, point]) => !point.automatic || savedLayout[key]?.[id]),
    );
  }
  const matches =
    !!favorite.data &&
    favorite.data.chatSettingsHintDismissed === hintsDismissed &&
    (favorite.data.scopedRegexMode ?? null) === scopedRegexMode &&
    serializeWindowLayoutSnapshot(savedLayout) === serializeWindowLayoutSnapshot(comparableLayout);
  const modeName = t(`settings.modes.${mode}`);
  const save = useMutation({
    mutationFn: async ({ value, mode: targetMode }: { value: ChatWindowDefault | null; mode: ChatMode }) => {
      await api.put(`/app-settings/${getChatWindowDefaultSettingsKey(targetMode)}`, { value: JSON.stringify(value) });
      return value;
    },
    onSuccess: (value, variables) => {
      queryClient.setQueryData(["chat-window-default", variables.mode], value);
      toast.success(
        t(value ? "chat.settings.favoriteLayout.saved" : "chat.settings.favoriteLayout.cleared", {
          mode: t(`settings.modes.${variables.mode}`),
        }),
      );
    },
    onError: () => toast.error(t("chat.settings.favoriteLayout.failed")),
  });
  const label = t(matches ? "chat.settings.favoriteLayout.remove" : "chat.settings.favoriteLayout.save", {
    mode: modeName,
  });
  return (
    <button
      type="button"
      data-chat-settings-control="favorite-layout"
      className="mari-window__control"
      aria-label={label}
      title={label}
      aria-pressed={matches}
      disabled={favorite.isPending || favorite.isError || save.isPending}
      onClick={() =>
        save.mutate({
          mode,
          value: matches
            ? null
            : {
                windowLayout: isEmptyWindowLayoutSnapshot(layout) ? null : layout,
                chatSettingsHintDismissed: hintsDismissed,
                ...(scopedRegexMode && { scopedRegexMode }),
              },
        })
      }
    >
      {/* A badge, not a star: the star means favorite everywhere else; "for new chats" is a default (QC panel 7, p2-07). */}
      {matches ? <BadgeCheck size="0.8125rem" /> : <Badge size="0.8125rem" />}
    </button>
  );
}
