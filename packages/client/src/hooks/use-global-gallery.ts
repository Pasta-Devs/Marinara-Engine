import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import type { CustomKind } from "../lib/custom-emoji";

/** A picture in the global Gallery, as /global-gallery lists it. */
export interface GlobalGalleryImage {
  id: string;
  folderId: string | null;
  filePath: string;
  prompt: string;
  provider: string;
  model: string;
  width: number | null;
  height: number | null;
  customKind: CustomKind | null;
  customName: string | null;
  description?: string | null;
  createdAt: string;
  url: string;
}

const globalGalleryImagesKey = ["global-gallery", "images"] as const;

/** The global Gallery's pictures, for the image reference picker. */
export function useGlobalGalleryImages() {
  return useQuery({
    queryKey: globalGalleryImagesKey,
    queryFn: () => api.get<GlobalGalleryImage[]>("/global-gallery"),
    staleTime: 5 * 60_000,
  });
}
