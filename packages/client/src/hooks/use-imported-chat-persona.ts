// A SillyTavern chat imported with no persona of its user's name: the import report's "Create persona" makes one with
// that name and puts the chat on it, so {{user}} reads as in SillyTavern (QC panel 6 p2-13).
import { useCallback } from "react";
import type { STChatImportNote } from "../lib/st-import-report";
import { useCreatePersona } from "./use-characters";
import { useUpdateChat } from "./use-chats";

/** The persona name an import's notes say is missing, or null. */
export function missingImportedPersonaName(notes: STChatImportNote[] | undefined): string | null {
  const missing = notes?.find((note) => note.kind === "personaMissing");
  return missing && missing.kind === "personaMissing" ? missing.name : null;
}

/** Makes the missing persona and puts the imported chat on it. Throws when either step fails. */
export function useCreateImportedChatPersona() {
  const createPersona = useCreatePersona();
  const updateChat = useUpdateChat();
  return useCallback(
    async (name: string, chatId: string) => {
      const persona = await createPersona.mutateAsync({ name, description: "" });
      await updateChat.mutateAsync({ id: chatId, personaId: persona.id });
    },
    [createPersona, updateChat],
  );
}
