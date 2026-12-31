import { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { CharacterData } from "@marinara-engine/shared";
import { takeBackCardWrite } from "../components/cards/card-editor-fields";
import { UNDO_TOAST_MS } from "./use-move-card";

/** The open card's draft as of now and a write to it, from the card editor. Without it a wand offers no Undo. */
export const WandCardContext = createContext<{
  dataRef: { readonly current: CharacterData | null };
  setData: (data: CharacterData) => void;
} | null>(null);

/**
 * Where every wand ends: `apply` writes the reply and returns false to keep the author's newer text. The message
 * then offers Undo, which puts the card's text from before that write back, unless the author changed it since.
 */
export function useWandResult() {
  const { t } = useTranslation();
  const card = useContext(WandCardContext);
  return (label: string, apply: () => boolean, changedText = t("ui.cardFields.draftChanged")) => {
    const before = card?.dataRef.current;
    // The editor closed while the model wrote: there is nothing to write to.
    if (card && !before) return;
    if (!apply()) {
      toast.info(changedText);
      return;
    }
    const message = t("ui.cardFields.generated", { field: label });
    const after = card?.dataRef.current;
    if (!before || !after) {
      toast.success(message);
      return;
    }
    toast.success(message, {
      // Long enough to read the new text first.
      duration: UNDO_TOAST_MS,
      action: {
        label: t("ui.cards.move.undo"),
        onClick: () => {
          const now = card.dataRef.current;
          const restored = now && takeBackCardWrite(now, before, after);
          if (restored) card.setData(restored);
          else toast.info(t("ui.cardFields.undoUnavailable"));
        },
      },
    });
  };
}
