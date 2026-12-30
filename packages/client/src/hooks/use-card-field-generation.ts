import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type {
  CardFieldGenerationContext,
  CardFieldGenerationDraft,
  CardFieldGenerationKey,
  CardFieldKey,
} from "@marinara-engine/shared";
import { api, ApiError } from "../lib/api-client";
import { toastError } from "../lib/error-text";
import { useUIStore } from "../stores/ui.store";
import { useWandResult } from "./use-wand-result";

/** Display names for card fields, shared by the editors and the Chat Settings alternative picker. */
export function useCardFieldLabels(): Record<CardFieldGenerationKey, string> {
  const { t } = useTranslation();
  return {
    summary: t("ui.characters.summary.label"),
    description: t("chat.settings.inlineEditor.fields.description"),
    personality: t("chat.settings.inlineEditor.fields.personality"),
    backstory: t("chat.settings.inlineEditor.fields.backstory"),
    appearance: t("chat.settings.inlineEditor.fields.appearance"),
    scenario: t("chat.settings.inlineEditor.fields.scenario"),
    publicFace: t("chat.settings.inlineEditor.fields.publicFace"),
    mes_example: t("chat.settings.inlineEditor.fields.exampleDialogue"),
    first_mes: t("ui.characters.dialoguetab.firstMessage"),
    imageAppearance: t("ui.cards.appearanceImageTags.imageTags"),
  };
}

/** Generates into a draft only; a late response must never replace newer authoring. */
export function useCardFieldGeneration<Field extends CardFieldGenerationKey = CardFieldKey>(
  kind: "character" | "persona",
  id: string | null,
  card: CardFieldGenerationDraft,
  onApply: (field: Field, text: string) => void,
) {
  const { t } = useTranslation();
  const labels = useCardFieldLabels();
  const finish = useWandResult();
  const identity = `${kind}:${id}`;
  const latest = useRef({ identity, card, onApply });
  useLayoutEffect(() => {
    latest.current = { identity, card, onApply };
  });
  const alive = useRef(false);
  const active = useRef<{ identity: string; controller: AbortController } | null>(null);
  const [pending, setPending] = useState<{ identity: string; field: Field } | null>(null);
  const mutation = useMutation({
    mutationFn: ({
      field,
      draft,
      context,
      controller,
    }: {
      field: Field;
      draft: CardFieldGenerationDraft;
      context: CardFieldGenerationContext;
      controller: AbortController;
    }) =>
      api.post<{ text: string }>(
        `/characters/${kind === "persona" ? "personas/" : ""}${encodeURIComponent(id!)}/card-field/generate`,
        { field, card: draft, ...context, debugMode: useUIStore.getState().debugMode },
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

  const generate = async (field: Field, context: CardFieldGenerationContext = {}, label = labels[field]) => {
    if (!id || (active.current?.identity === identity && !active.current.controller.signal.aborted)) return;
    active.current?.controller.abort();
    const controller = new AbortController();
    active.current = { identity, controller };
    const draft = { ...card };
    const snapshot = draft[field];
    setPending({ identity, field });
    const stillHere = () => {
      const ui = useUIStore.getState();
      return (
        alive.current &&
        !controller.signal.aborted &&
        latest.current.identity === identity &&
        (kind === "character" ? ui.characterDetailId : ui.personaDetailId) === id
      );
    };
    try {
      const result = await mutation.mutateAsync({ field, draft, context, controller });
      if (!stillHere()) return;
      finish(label, () => {
        if (latest.current.card[field] !== snapshot) return false;
        latest.current.onApply(field, result.text);
        return true;
      });
    } catch (error) {
      if (!stillHere()) return;
      const code = error instanceof ApiError ? (error.payload as { code?: unknown } | undefined)?.code : undefined;
      if (code === "outputLimit") toast.error(t("ui.cardFields.outputLimit"));
      else toastError(error, t("ui.cardFields.failed"));
    } finally {
      if (active.current?.controller === controller) {
        active.current = null;
        if (alive.current) setPending(null);
      }
    }
  };

  const pendingField = pending?.identity === identity ? pending.field : null;
  return { generate, pendingField, isPending: pendingField !== null, labels };
}
