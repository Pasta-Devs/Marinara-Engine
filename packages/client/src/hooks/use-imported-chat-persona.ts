// A SillyTavern chat imported with no persona of its user's name: the import toast's "Create persona" makes one with
// that name and puts the chat on it, so {{user}} reads as in SillyTavern (QC panel 6 p2-13).
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { STChatImportNote } from "../lib/st-import-report";
import { useCreatePersona } from "./use-characters";
import { useUpdateChat } from "./use-chats";

/** The toast action for an import whose notes name a missing persona, or undefined. */
export function useImportedChatPersonaAction() {
  const { t } = useTranslation();
  const createPersona = useCreatePersona();
  const updateChat = useUpdateChat();
  return useCallback(
    (notes: STChatImportNote[] | undefined, chatId: string | undefined) => {
      const missing = notes?.find((note) => note.kind === "personaMissing");
      if (!missing || missing.kind !== "personaMissing" || !chatId) return undefined;
      const name = missing.name;
      return {
        label: t("ui.import.streport.createPersona", { name }),
        onClick: async () => {
          try {
            const persona = await createPersona.mutateAsync({ name, description: "" });
            await updateChat.mutateAsync({ id: chatId, personaId: persona.id });
            toast.success(t("ui.import.streport.createPersonaDone", { name }));
          } catch (error) {
            toast.error(error instanceof Error ? error.message : String(error));
          }
        },
      };
    },
    [createPersona, updateChat, t],
  );
}
