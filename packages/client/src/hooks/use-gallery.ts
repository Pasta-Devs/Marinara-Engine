// ──────────────────────────────────────────────
// Hook: Chat Gallery Images
// ──────────────────────────────────────────────
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { chatKeys } from "../lib/chat-keys";
import type {
  GalleryTagKind,
  GeneratedSceneVideo,
  NovelAiEditMode,
  SceneIllustrationCharacterPrompt,
} from "@marinara-engine/shared";
import type { CustomTagPatch } from "../lib/custom-emoji";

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

export interface ChatAssetBrowserItem {
  id: string;
  kind: "chat-gallery" | "character-gallery" | "persona-gallery" | "sprite";
  ownerType: "chat" | "character" | "persona";
  ownerId: string;
  ownerName: string;
  name: string;
  prompt: string;
  width: number | null;
  height: number | null;
  createdAt: string | null;
  url: string;
  cardUrl: string;
}

export const galleryKeys = {
  all: ["gallery"] as const,
  chat: (chatId: string) => ["gallery", chatId] as const,
  assets: (chatId: string) => ["gallery", "assets", chatId] as const,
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

export function useChatAssetBrowser(chatId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: galleryKeys.assets(chatId!),
    queryFn: () => api.get<ChatAssetBrowserItem[]>(`/gallery/assets/${chatId}`),
    enabled: enabled && !!chatId,
    staleTime: 5 * 60_000,
  });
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
      const previousAssets = qc.getQueryData<ChatAssetBrowserItem[]>(galleryKeys.assets(chatId));

      qc.setQueryData<ChatImage[]>(galleryKeys.chat(chatId), (old) => old?.filter((image) => image.id !== imageId));
      qc.setQueryData<ChatAssetBrowserItem[]>(galleryKeys.assets(chatId), (old) =>
        old?.filter((asset) => asset.id !== imageId && asset.id !== `chat-gallery:${imageId}`),
      );

      return { previousImages, previousAssets };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousImages) qc.setQueryData(galleryKeys.chat(chatId), context.previousImages);
      if (context?.previousAssets) qc.setQueryData(galleryKeys.assets(chatId), context.previousAssets);
    },
    onSettled: (_data, _error, variables) => {
      // Version deletion can also change the image shown in messages and storyboards.
      qc.invalidateQueries({ queryKey: ["chats"] });
      qc.invalidateQueries({ queryKey: ["game", "storyboards"] });
      qc.invalidateQueries({ queryKey: ["characters", "gallery"] });
      qc.invalidateQueries({ queryKey: ["persona-gallery"] });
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
          // Same keys as characterKeys.gallery / personaGallery (use-characters is not imported: it pulls the
          // whole client into the e2e type check).
          target.type === "character" ? ["characters", "gallery", target.id] : ["persona-gallery", target.id],
      });
      // characterKeys.galleryBackgrounds(): the background library's list of every character's backgrounds.
      if (target.type === "character") qc.invalidateQueries({ queryKey: ["characters", "gallery-backgrounds"] });
    },
  });
}
