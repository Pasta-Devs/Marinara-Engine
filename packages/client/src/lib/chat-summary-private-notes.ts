import type { TFunction } from "i18next";
import type { ChatSummaryPrivateNote } from "@marinara-engine/shared";

/**
 * Who knows a Chat Summary private note, as "Hope, Fel". A character no longer in the chat reads "Removed
 * character". Shared by the Chat Summary panel and Active Context (#11136).
 */
export function privateNoteNames(
  note: ChatSummaryPrivateNote,
  characters: Array<{ id: string; name: string }>,
  localizeUi: TFunction,
) {
  return note.characterIds
    .map(
      (id) =>
        characters.find((character) => character.id === id)?.name ??
        localizeUi("ui.chat.summaryentryrow.removedCharacter"),
    )
    .join(", ");
}
