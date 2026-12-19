import { useInfiniteQuery, useQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { chatKeys, invalidateChatMessages } from "../lib/chat-keys";
import type {
  ChatAssetBrowserItem,
  GalleryTagKind,
  GeneratedSceneVideo,
  NovelAiEditMode,
  SceneIllustrationCharacterPrompt,
} from "@marinara-engine/shared";
import type { CustomTagPatch } from "../lib/custom-emoji";
import { cardGalleryKeys } from "../lib/query-keys";
import { getNextPageOffset, LIBRARY_PAGE_SIZE, type PaginatedList } from "../lib/list-pagination";
import { gameStoryboardKeys } from "./use-game-storyboards";

export interface ChatImage {
  id: string;
  chatId: string;
  filePath: string;
  prompt: string;
  provider: string;
  model: string;
  width: number | null;
  height: number | null;
  /** JSON ChatImageGenerationRecord (#7767); null for images saved before records existed. */
  generation?: string | null;
  variantGroupId?: string | null;
  variantSelected?: number | null;
  /** Gallery label (emoji, sticker or background); assigning the picture carries it along. */
  customKind?: GalleryTagKind | null;
  customName?: string | null;
  /** What the picture shows, written by hand or by the Image reading model. */
  description?: string | null;
  createdAt: string;
  url: string;
}

export interface RegenerateChatImageInput {
  imageId: string;
  prompt: string;
  negativePrompt?: string;
  characterPrompts?: SceneIllustrationCharacterPrompt[];
  connectionId?: string;
  messageId?: string;
  editMode?: NovelAiEditMode;
  maskImage?: string;
  strength?: number;
  noise?: number;
  reuseSeed?: boolean;
  debugMode?: boolean;
}

/** One page of a chat's image search, with every match's count and the chat's own pictures among them. */
export type ChatAssetSearchPage = PaginatedList<ChatAssetBrowserItem> & { total: number; chatImageIds: string[] };

export const galleryKeys = {
  all: ["gallery"] as const,
  chat: (chatId: string) => ["gallery", chatId] as const,
  assets: (chatId: string) => ["gallery", "assets", chatId] as const,
  assetSearch: (chatId: string, search: string, browse: boolean) =>
    [...galleryKeys.assets(chatId), search, browse] as const,
  sceneVideos: (chatId: string) => ["gallery", "scene-videos", chatId] as const,
};

export function useGalleryImages(chatId: string | undefined) {
  return useQuery({
    queryKey: galleryKeys.chat(chatId!),
    queryFn: () => api.get<ChatImage[]>(`/gallery/${chatId}`),
    enabled: !!chatId,
    staleTime: 5 * 60_000,
  });
}

/**
 * The gallery's image search over the chat's, its people's and their sprites' pictures, a page at a time. With
 * `browse`, an empty search lists them all, read again on each opening: a picture made since is not in the cache.
 */
export function useChatAssetSearch(
  chatId: string | undefined,
  search: string,
  { browse = false }: { browse?: boolean } = {},
) {
  return useInfiniteQuery({
    // Its own key: a typed search must not show the whole list while it waits to run.
    queryKey: galleryKeys.assetSearch(chatId!, search, browse),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ search, limit: String(LIBRARY_PAGE_SIZE), offset: String(pageParam) });
      return api.get<ChatAssetSearchPage>(`/gallery/assets/${chatId}?${params.toString()}`, { signal });
    },
    getNextPageParam: getNextPageOffset,
    enabled: !!chatId && (browse || !!search),
    // The last results stay up while the next search loads, but never another chat's.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === chatId ? previous : undefined),
    staleTime: browse ? 0 : 5 * 60_000,
  });
}

/** A search's pages without a deleted chat picture. */
function withoutChatImage(data: InfiniteData<ChatAssetSearchPage>, imageId: string): InfiniteData<ChatAssetSearchPage> {
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.filter((asset) => asset.id !== imageId && asset.id !== `chat-gallery:${imageId}`),
      total: page.chatImageIds.includes(imageId) ? page.total - 1 : page.total,
      chatImageIds: page.chatImageIds.filter((id) => id !== imageId),
    })),
  };
}

export function useSceneVideos(chatId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: galleryKeys.sceneVideos(chatId!),
    queryFn: async () => {
      const result = await api.get<{ videos: GeneratedSceneVideo[] }>(`/gallery/scene-videos/${chatId}`);
      return result.videos;
    },
    enabled: enabled && !!chatId,
    staleTime: 30_000,
  });
}

export function useDeleteSceneVideo(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (videoId: string) => api.delete(`/gallery/scene-videos/${chatId}/${videoId}`),
    onMutate: async (videoId) => {
      await qc.cancelQueries({ queryKey: galleryKeys.sceneVideos(chatId) });
      const previousVideos = qc.getQueryData<GeneratedSceneVideo[]>(galleryKeys.sceneVideos(chatId));
      qc.setQueryData<GeneratedSceneVideo[]>(galleryKeys.sceneVideos(chatId), (old) =>
        old?.filter((video) => video.id !== videoId),
      );
      return { previousVideos };
    },
    onError: (_error, _videoId, context) => {
      if (context?.previousVideos) qc.setQueryData(galleryKeys.sceneVideos(chatId), context.previousVideos);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: galleryKeys.sceneVideos(chatId) });
    },
  });
}

export function useUploadGalleryImage(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (files: File[]) => {
      const uploads = await Promise.allSettled(
        files.map((file) => {
          const formData = new FormData();
          formData.append("file", file);
          return api.upload<ChatImage>(`/gallery/${chatId}/upload`, formData);
        }),
      );

      const successfulUploads = uploads.filter(
        (result): result is PromiseFulfilledResult<ChatImage> => result.status === "fulfilled",
      );

      if (successfulUploads.length !== uploads.length) {
        const failedCount = uploads.length - successfulUploads.length;
        throw new Error(
          failedCount === 1 ? "One gallery image failed to upload." : `${failedCount} gallery images failed to upload.`,
        );
      }

      return successfulUploads.map((result) => result.value);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: galleryKeys.chat(chatId) });
    },
  });
}

/** The composer's Generate a picture: a gallery picture for the next message, posting nothing. */
export function useGenerateChatPicture(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      shape: "wide" | "square" | "tall";
      prompt: string;
      characterIds: string[];
      includePersona: boolean;
      /** What the prompt review came back with. */
      promptOverride?: string;
      negativePromptOverride?: string;
      /** The NovelAI captions the review came back with, sent with the prompt override. */
      characterPromptsOverride?: SceneIllustrationCharacterPrompt[];
      /** Has the chat's Prompt Model write the image prompt (and captions) from the description. */
      writePrompt?: boolean;
      queueImageGenerationRequests?: boolean;
      debugMode?: boolean;
    }) =>
      api.post<ChatImage & { usesReferences?: boolean }>(`/gallery/${chatId}/generate-image`, {
        kind: "picture",
        ...input,
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: galleryKeys.chat(chatId) }),
  });
}

export function useGenerateGallerySelfie(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      characterId?: string;
      /** The user's own selfie (the persona, or the character played as the user), posted as their message. */
      persona?: boolean;
      context?: string;
      promptOverride?: string;
      negativePromptOverride?: string;
      /** The caption the prompt review came with. */
      captionOverride?: string;
      queueImageGenerationRequests?: boolean;
      debugMode?: boolean;
    }) => api.post<ChatImage & { messageId: string | null }>(`/gallery/${chatId}/selfie`, input),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: galleryKeys.chat(chatId) });
      qc.invalidateQueries({ queryKey: galleryKeys.assets(chatId) });
      // The selfie is posted in the chat as a message from whoever is in it.
      qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.messageCount(chatId) });
    },
  });
}

export function useDeleteGalleryImage(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    // The wire-level chatId is the image row's OWN owner, not this hook's
    // ambient chatId: a Game-mode gallery aggregates sibling sessions'
    // images, so the two can differ. The server scopes the lookup by the
    // hint (#5615), and a wrong owner would 404 the delete. The ambient
    // chatId stays correct for the cache keys — that is what the list
    // queries are keyed on.
    mutationFn: ({ imageId, chatId: ownerChatId }: { imageId: string; chatId: string }) =>
      api.delete(`/gallery/${imageId}?chatId=${encodeURIComponent(ownerChatId)}`),
    onMutate: async ({ imageId }) => {
      await Promise.all([
        qc.cancelQueries({ queryKey: galleryKeys.chat(chatId) }),
        qc.cancelQueries({ queryKey: galleryKeys.assets(chatId) }),
      ]);

      const previousImages = qc.getQueryData<ChatImage[]>(galleryKeys.chat(chatId));
      const previousAssets = qc.getQueriesData<InfiniteData<ChatAssetSearchPage>>({
        queryKey: galleryKeys.assets(chatId),
      });

      qc.setQueryData<ChatImage[]>(galleryKeys.chat(chatId), (old) => old?.filter((image) => image.id !== imageId));
      qc.setQueriesData<InfiniteData<ChatAssetSearchPage>>({ queryKey: galleryKeys.assets(chatId) }, (old) =>
        old ? withoutChatImage(old, imageId) : old,
      );

      return { previousImages, previousAssets };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousImages) qc.setQueryData(galleryKeys.chat(chatId), context.previousImages);
      for (const [queryKey, data] of context?.previousAssets ?? []) qc.setQueryData(queryKey, data);
    },
    onSettled: (_data, _error, variables) => {
      // Version deletion can also change the image shown in the picture's own chat's messages and in storyboards.
      invalidateChatMessages(qc, variables?.chatId ?? chatId);
      qc.invalidateQueries({ queryKey: chatKeys.swipeLists() });
      qc.invalidateQueries({ queryKey: gameStoryboardKeys.all });
      qc.invalidateQueries({ queryKey: cardGalleryKeys.characterRoot });
      qc.invalidateQueries({ queryKey: cardGalleryKeys.personaRoot });
      qc.invalidateQueries({ queryKey: galleryKeys.chat(chatId) });
      qc.invalidateQueries({ queryKey: galleryKeys.assets(chatId) });
      // A Game-mode gallery can delete a sibling session's image; that
      // session's own cached lists must not keep showing the deleted row.
      if (variables && variables.chatId !== chatId) {
        qc.invalidateQueries({ queryKey: galleryKeys.chat(variables.chatId) });
        qc.invalidateQueries({ queryKey: galleryKeys.assets(variables.chatId) });
      }
    },
  });
}

/** Label a chat picture (background + places, for now) so assigning it carries the label. */
export function useTagGalleryImage(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    // The picture's own chat (a Game gallery also lists sibling sessions' pictures).
    mutationFn: ({ image, patch }: { image: Pick<ChatImage, "id" | "chatId">; patch: CustomTagPatch }) =>
      api.patch<ChatImage>(`/gallery/${image.chatId || chatId}/images/${image.id}/tag`, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: galleryKeys.chat(chatId) });
    },
  });
}

export type GalleryAssignTarget = { type: "character" | "persona"; id: string; name: string };

/** Add a chat picture to a character's or persona's gallery (same file, label included). */
export function useAssignGalleryImage(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ image, target }: { image: Pick<ChatImage, "id" | "chatId">; target: GalleryAssignTarget }) =>
      api.post<{ alreadyThere: boolean; labelUpdated: boolean }>(
        `/gallery/${image.chatId || chatId}/images/${image.id}/assign`,
        {
          targetType: target.type,
          targetId: target.id,
        },
      ),
    onSuccess: (_result, { target }) => {
      qc.invalidateQueries({
        queryKey:
          target.type === "character" ? cardGalleryKeys.character(target.id) : cardGalleryKeys.persona(target.id),
      });
      // The background library's list of every character's backgrounds.
      if (target.type === "character") qc.invalidateQueries({ queryKey: cardGalleryKeys.characterBackgrounds });
    },
  });
}
