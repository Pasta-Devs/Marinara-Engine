import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type {
  CardFieldGenerationContext,
  CardFieldGenerationDraft,
  CardFieldGenerationKey,
  CardFieldKey,
} from "@marinara-engine/shared";
import { useUIStore } from "../stores/ui.store";
import { useEditorWand } from "./use-editor-wand";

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
  const wand = useEditorWand<Field>(`${kind}:${id}`);
  const latest = useRef({ card, onApply });
  useLayoutEffect(() => {
    latest.current = { card, onApply };
  });

  const generate = async (field: Field, context: CardFieldGenerationContext = {}, label = labels[field]) => {
    if (!id) return;
    const snapshot = card[field];
    await wand.run<{ text: string }>({
      target: field,
      path: `/characters/${kind === "persona" ? "personas/" : ""}${encodeURIComponent(id)}/card-field/generate`,
      body: { field, card: { ...card }, ...context },
      label,
      apply: ({ text }) => {
        if (latest.current.card[field] !== snapshot) return false;
        latest.current.onApply(field, text);
        return true;
      },
      stillOpen: () => {
        const ui = useUIStore.getState();
        return (kind === "character" ? ui.characterDetailId : ui.personaDetailId) === id;
      },
      failedText: t("ui.cardFields.failed"),
    });
  };

  return { generate, pendingField: wand.pendingTarget, isPending: wand.pendingTarget !== null, labels };
}
