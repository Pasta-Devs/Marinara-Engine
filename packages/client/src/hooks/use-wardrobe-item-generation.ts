import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { WardrobeMode } from "@marinara-engine/shared";
import { api, ApiError } from "../lib/api-client";
import { toastError } from "../lib/error-text";
import { useUIStore } from "../stores/ui.store";
import { useWandResult } from "./use-wand-result";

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
 * The wardrobe item wand (#10461), with the card field wand's guards (`useCardFieldGeneration`): one call at a time,
 * aborted when the editor leaves the card, and `apply` only while the editor still shows it. `apply` checks the item
 * itself (it may have changed or gone) and returns false to keep the author's newer text.
 */
export function useWardrobeItemGeneration(kind: "character" | "persona", id: string | null) {
  const { t } = useTranslation();
  const finish = useWandResult();
  const identity = `${kind}:${id}`;
  const latestIdentity = useRef(identity);
  useLayoutEffect(() => {
    latestIdentity.current = identity;
  });
  const alive = useRef(false);
  const active = useRef<{ identity: string; controller: AbortController } | null>(null);
  const [pending, setPending] = useState<{ identity: string; target: WardrobeItemGenerationTarget } | null>(null);
  const mutation = useMutation({
    mutationFn: ({ request, controller }: { request: WardrobeItemGenerationRequest; controller: AbortController }) =>
      api.post<WardrobeItemGenerationResult>(
        `/characters/${kind === "persona" ? "personas/" : ""}${encodeURIComponent(id!)}/wardrobe-item/generate`,
        { ...request, debugMode: useUIStore.getState().debugMode },
        { signal: controller.signal },
      ),
  });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      active.current?.controller.abort();
    };
  }, [identity]);

  const generate = async (
    request: WardrobeItemGenerationRequest,
    label: string,
    apply: (result: WardrobeItemGenerationResult) => boolean,
  ) => {
    if (!id || (active.current?.identity === identity && !active.current.controller.signal.aborted)) return;
    const controller = new AbortController();
    active.current = { identity, controller };
    setPending({ identity, target: request.target });
    const stillHere = () => {
      const ui = useUIStore.getState();
      return (
        alive.current &&
        !controller.signal.aborted &&
        latestIdentity.current === identity &&
        (kind === "character" ? ui.characterDetailId : ui.personaDetailId) === id
      );
    };
    try {
      const result = await mutation.mutateAsync({ request, controller });
      if (!stillHere()) return;
      finish(label, () => apply(result));
    } catch (error) {
      if (!stillHere()) return;
      const code = error instanceof ApiError ? (error.payload as { code?: unknown } | undefined)?.code : undefined;
      if (code === "outputLimit") toast.error(t("ui.cardFields.outputLimit"));
      else toastError(error, t("ui.cards.wardrobe.generateFailed"));
    } finally {
      if (active.current?.controller === controller) {
        active.current = null;
        if (alive.current) setPending(null);
      }
    }
  };

  const pendingTarget = pending?.identity === identity ? pending.target : null;
  return { generate, pendingTarget, isPending: pendingTarget !== null };
}
