import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { activateLocale } from "../localization/i18n";
import { useUIStore } from "../stores/ui.store";

const UI_LANGUAGES_KEY = ["ui-languages"] as const;

export function useUILanguages() {
  return useQuery({
    queryKey: UI_LANGUAGES_KEY,
    queryFn: () => api.get<{ installed: string[] }>("/ui-languages"),
    staleTime: 30_000,
  });
}

export function useDownloadUILanguage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (language: string) => api.post(`/ui-languages/${encodeURIComponent(language)}`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: UI_LANGUAGES_KEY }),
  });
}

/**
 * Changes the interface's language, for Settings and for the first start's language screen: downloads the pack when it
 * is not installed (or again, with `refresh`) and resolves with the language now in use, which is English when a
 * downloaded pack could not be used. Rejects when the download fails or once `signal` is aborted, and changes nothing
 * then.
 */
export function useSelectUILanguage() {
  const setLanguage = useUIStore((state) => state.setLanguage);
  const status = useUILanguages();
  const download = useDownloadUILanguage();

  const selectLanguage = async (selected: string, refresh = false, signal?: AbortSignal) => {
    let active = selected;
    if (selected !== "en" && (refresh || !status.data?.installed.includes(selected))) {
      await download.mutateAsync(selected);
      signal?.throwIfAborted();
      active = await activateLocale(selected, true);
      signal?.throwIfAborted();
    }
    setLanguage(active);
    return active;
  };

  return { selectLanguage, status, downloading: download.isPending };
}
