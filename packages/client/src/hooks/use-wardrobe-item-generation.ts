import { useTranslation } from "react-i18next";
import type { WardrobeMode } from "@marinara-engine/shared";
import { useUIStore } from "../stores/ui.store";
import { useEditorWand } from "./use-editor-wand";

export type WardrobeItemGenerationTarget = "prose" | "imageTags";

export type WardrobeItemGenerationRequest = {
  target: WardrobeItemGenerationTarget;
  item: { name: string; mode: WardrobeMode; description: string; prose: string; imageTags: string };
  card: {
    name: string;
    description: string;
    appearance: string;
    imageAppearance: string;
    personality: string;
    backstory: string;
    scenario: string;
  };
  otherItems: { name: string; mode: WardrobeMode; description: string }[];
};

/** What came back; a key the model left out is missing, and the item keeps its own value there. */
export type WardrobeItemGenerationResult = { name?: string; description?: string; prose?: string; imageTags?: string };

/**
 * The wardrobe item wand (#10461), with every editor wand's guards (`useEditorWand`). `apply` checks the item itself
 * (it may have changed or gone) and returns false to keep the author's newer text.
 */
export function useWardrobeItemGeneration(kind: "character" | "persona", id: string | null) {
  const { t } = useTranslation();
  const wand = useEditorWand<WardrobeItemGenerationTarget>(`${kind}:${id}`);

  const generate = async (
    request: WardrobeItemGenerationRequest,
    label: string,
    apply: (result: WardrobeItemGenerationResult) => boolean,
  ) => {
    if (!id) return;
    await wand.run<WardrobeItemGenerationResult>({
      target: request.target,
      path: `/characters/${kind === "persona" ? "personas/" : ""}${encodeURIComponent(id)}/wardrobe-item/generate`,
      body: request,
      label,
      apply,
      stillOpen: () => {
        const ui = useUIStore.getState();
        return (kind === "character" ? ui.characterDetailId : ui.personaDetailId) === id;
      },
      failedText: t("ui.cards.wardrobe.generateFailed"),
    });
  };

  return { generate, pendingTarget: wand.pendingTarget, isPending: wand.pendingTarget !== null };
}
