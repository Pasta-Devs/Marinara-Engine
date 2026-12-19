// The game's icons and portraits (Capability API 1.338): a board pack of kind `icons` or
// `portraits`, the library's or the built-in one the server resolves. How one is drawn is
// `components/game/ArtIcon.tsx`; a thing the pack lacks keeps today's look.
import { createContext, useContext } from "react";
import { QueryClient, QueryClientContext, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  artPortraitNeutral,
  boardPackSchema,
  boardPackSprite,
  type ArtPackKind,
  type BoardPack,
  type BoardPackSlice,
} from "@marinara-engine/shared";
import { api } from "./api-client";
import { gamePackKeys } from "./query-keys";

/** Stands in where nothing provides a client (a sheet drawn on its own); it never asks. */
const idleClient = new QueryClient();
const boards = "/game-tile-packs/boards";
export const CampaignIconPackContext = createContext<string | null>(null);

/** Untrusted chat metadata can also come from an imported game. */
export function iconPackChoice(choice: unknown) {
  return typeof choice === "string" && /^(?:none|local\/[a-z0-9][a-z0-9_-]{0,63})$/.test(choice) ? choice : null;
}

type IconSummary = Pick<BoardPack, "name" | "id" | "version" | "environment"> & { icons: number };
export type IconPreview = { pack: BoardPack; sha256: string };

export function useIconPackLibrary() {
  return useQuery({
    queryKey: gamePackKeys.iconLibrary,
    queryFn: async () => {
      const { packs, iconSelection } = await api.get<{ packs: IconSummary[]; iconSelection?: string | null }>(
        boards + "/library",
      );
      // Older hosts have a board library but no protected icon manager.
      if (iconSelection === undefined) return null;
      const icons = packs.filter((pack) => pack.environment === "icons");
      return { packs: icons, selection: iconSelection, active: iconSelection ?? icons[0]?.id };
    },
    staleTime: 5 * 60_000,
  });
}

export function useIconPackActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: gamePackKeys.art("icons") });
  const choose = useMutation({
    mutationFn: (packId: string | null) => api.put(boards + "/icons", { packId }),
    onSuccess: refresh,
  });
  const install = useMutation({
    mutationFn: (definition: string) => api.post<{ status: "added" | "unchanged" }>(boards + "/icons", { definition }),
    onSuccess: refresh,
    gcTime: 0,
  });
  const remove = useMutation({
    mutationFn: ({ id, sha256 }: { id: string; sha256: string }) =>
      api.delete(boards + "/icons?" + new URLSearchParams({ id, sha256 })),
    onSettled: refresh,
  });
  const preview = useMutation({
    mutationFn: (id: string) => api.get<IconPreview>(boards + "/icons?id=" + encodeURIComponent(id)),
    gcTime: 0,
  });
  return { choose, install, remove, preview };
}

/** The pack of a kind, or null: none stored, none built in, or a server that does not answer. */
export function useArtPack(kind: ArtPackKind): BoardPack | null {
  const client = useContext(QueryClientContext);
  const choice = useContext(CampaignIconPackContext);
  const pack = kind === "icons" ? (choice ?? undefined) : undefined;
  const { data } = useQuery(
    {
      queryKey: gamePackKeys.art(kind, pack),
      queryFn: async (): Promise<BoardPack | null> => {
        try {
          const answer = await api.get<{ pack: unknown }>(
            `${boards}/art?kind=${kind}${pack ? "&pack=" + encodeURIComponent(pack) : ""}`,
          );
          const parsed = boardPackSchema.safeParse(answer.pack);
          return parsed.success && parsed.data.environment === kind && (!pack || parsed.data.id === pack)
            ? parsed.data
            : null;
        } catch {
          return null;
        }
      },
      staleTime: 5 * 60_000,
      enabled: client !== undefined && pack !== "none",
    },
    client ?? idleClient,
  );
  return pack === "none" ? null : (data ?? null);
}

/** The first of `ids` the pack draws, whole; a portrait's expression the pack lacks falls back to its
 *  neutral one. Null for none. */
export function artPackSlice(
  pack: BoardPack | null,
  ids: ReadonlyArray<string | null | undefined>,
): BoardPackSlice | null {
  if (!pack) return null;
  for (const id of ids) {
    if (!id) continue;
    const found =
      boardPackSprite([pack], id) ?? (id.includes("@") ? boardPackSprite([pack], artPortraitNeutral(id)) : null);
    if (found) return found;
  }
  return null;
}
