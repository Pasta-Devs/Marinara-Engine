import { useEffect } from "react";
import { useCharacter } from "./use-characters";
import { useUIStore } from "../stores/ui.store";

/**
 * Keeps the open card editor on the card's library (#10015, D4c). A card moved to the other library, or an editor
 * id restored after a reload, opens in that library's editor: the persona routes refuse a card filed under
 * Characters, so the persona editor could show it but never save it (and the other way round).
 */
export function useCardEditorLibraryRouting() {
  const characterDetailId = useUIStore((s) => s.characterDetailId);
  const personaDetailId = useUIStore((s) => s.personaDetailId);
  const routeCardEditorToLibrary = useUIStore((s) => s.routeCardEditorToLibrary);
  const openId = personaDetailId ?? characterDetailId;
  const openLibrary = personaDetailId ? "persona" : "character";
  const { data } = useCharacter(openId);
  const library = (data as { library?: unknown } | undefined)?.library;

  useEffect(() => {
    if (!openId || (library !== "character" && library !== "persona") || library === openLibrary) return;
    routeCardEditorToLibrary(openId, library);
  }, [library, openId, openLibrary, routeCardEditorToLibrary]);
}
