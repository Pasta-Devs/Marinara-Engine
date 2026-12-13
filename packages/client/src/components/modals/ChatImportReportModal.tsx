// ──────────────────────────────────────────────
// SillyTavern chat import: what came along and what didn't
// ──────────────────────────────────────────────
// The report stays until it is closed, as the character, lorebook and preset imports keep theirs. It used to be an
// 8-second toast whose "Create persona" action went with it (QC panel 8, V-60).
import { useState } from "react";
import { CheckCircle, UserPlus } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { describeChatImportNotes, type STChatImportNote } from "../../lib/st-import-report";
import { missingImportedPersonaName, useCreateImportedChatPersona } from "../../hooks/use-imported-chat-persona";

export type ChatImportReportProps = {
  messagesImported: number;
  importNotes?: STChatImportNote[];
  chatId?: string;
};

export function ChatImportReportModal({
  open,
  onClose,
  messagesImported,
  importNotes,
  chatId,
}: ChatImportReportProps & { open: boolean; onClose: () => void }) {
  const { t: localizeUi } = useUiTranslation();
  const lines = describeChatImportNotes(importNotes, localizeUi);
  const personaName = missingImportedPersonaName(importNotes);
  const createPersona = useCreateImportedChatPersona();
  const [persona, setPersona] = useState<"idle" | "working" | "done" | { error: string }>("idle");
  const title = localizeUi("ui.layout.chatsidebar.importedValue1Messages", { value1: messagesImported });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <button type="button" onClick={onClose} className={SHEET_BUTTON_SECONDARY}>
          {localizeUi("capabilities.actions.close")}
        </button>
      }
    >
      <div className="flex flex-col gap-2 text-xs" data-chat-import-report="">
        <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 p-3 text-emerald-400">
          <CheckCircle size="0.875rem" className="shrink-0" aria-hidden="true" />
          {title}
        </div>
        {lines.length > 0 ? (
          <ul className="flex max-h-72 flex-col overflow-y-auto rounded-lg border border-[var(--border)]">
            {lines.map((line) => (
              <li
                key={line}
                className="border-b border-[var(--border)] px-3 py-2 text-[var(--muted-foreground)] last:border-b-0"
              >
                {line}
              </li>
            ))}
          </ul>
        ) : null}
        {personaName && chatId ? (
          persona === "done" ? (
            <p role="status" className="text-emerald-400">
              {localizeUi("ui.import.streport.createPersonaDone", { name: personaName })}
            </p>
          ) : (
            <div className="flex flex-col items-start gap-1">
              <button
                type="button"
                disabled={persona === "working"}
                onClick={async () => {
                  setPersona("working");
                  try {
                    await createPersona(personaName, chatId);
                    setPersona("done");
                  } catch (error) {
                    setPersona({ error: error instanceof Error ? error.message : String(error) });
                  }
                }}
                className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 font-medium text-[var(--primary)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:opacity-50 max-sm:min-h-11"
              >
                <UserPlus size="0.75rem" aria-hidden="true" />
                {localizeUi("ui.import.streport.createPersona", { name: personaName })}
              </button>
              {typeof persona === "object" ? (
                <p role="alert" className="text-[var(--destructive)]">
                  {persona.error}
                </p>
              ) : null}
            </div>
          )
        ) : null}
      </div>
    </Modal>
  );
}
