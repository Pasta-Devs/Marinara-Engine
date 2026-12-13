// What a long Chat Gallery job is doing: the line it already had, then the stage, the image model, the time it has
// taken and Stop, the way a summary run shows its progress (QC panel 8, p10-16).
import { useState } from "react";
import { Square } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useChat } from "../../hooks/use-chats";
import { useConnections } from "../../hooks/use-connections";
import { stopChatAgents } from "../../hooks/use-agent-activity";
import { useElapsedSeconds } from "../../hooks/use-elapsed-seconds";
import { useAgentStore } from "../../stores/agent.store";
import { toastError } from "../../lib/error-text";

type ConnectionRow = { id: string; name?: string; model?: string; provider?: string; defaultForAgents?: unknown };

/** The image model the Illustrator draws with in this chat: its own pick, else the Images job's. */
function illustratorImageModel(metadata: unknown, connections: ConnectionRow[] | undefined): string | null {
  const meta = (typeof metadata === "string" ? safeParse(metadata) : metadata) as Record<string, unknown> | null;
  const chosenId = typeof meta?.illustratorImageConnectionId === "string" ? meta.illustratorImageConnectionId : "";
  const rows = connections ?? [];
  const row =
    (chosenId ? rows.find((connection) => connection.id === chosenId) : undefined) ??
    rows.find(
      (connection) =>
        connection.provider === "image_generation" &&
        (connection.defaultForAgents === true || connection.defaultForAgents === "true"),
    );
  return row ? row.model || row.name || null : null;
}

function safeParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function GalleryJobProgress({
  chatId,
  message,
  agentRun,
}: {
  chatId: string;
  /** The line saying what is being made. */
  message: string;
  /** An Illustrator run (Illustrate, Background): it has a prompt stage, an image model and Stop. */
  agentRun: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const seconds = useElapsedSeconds(true);
  const { data: chat } = useChat(agentRun ? chatId : null);
  const { data: connections } = useConnections();
  const writingPrompt = useAgentStore((state) =>
    state.taskProgress.some(
      (entry) =>
        entry.chatId === chatId &&
        !entry.stopped &&
        (entry.stage === "waiting" || entry.stage === "streaming") &&
        entry.agents.some((agent) => agent.type === "illustrator"),
    ),
  );
  const [stopping, setStopping] = useState(false);
  const model = agentRun
    ? illustratorImageModel((chat as { metadata?: unknown } | undefined)?.metadata, connections as ConnectionRow[])
    : null;
  const stage = agentRun
    ? localizeUi(writingPrompt ? "ui.chat.chatgallery.stageWritingPrompt" : "ui.chat.chatgallery.stageDrawing")
    : null;
  const details = [stage, model, localizeUi("ui.chat.chatgallery.elapsedSeconds", { seconds })].filter(Boolean);

  return (
    <div
      className="rounded-xl border border-[var(--primary)]/25 bg-[var(--primary)]/10 px-3 py-2 text-xs text-[var(--primary)]"
      role="status"
      aria-live="polite"
    >
      <p>{message}</p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <span className="tabular-nums text-[0.6875rem] opacity-80">{details.join(" · ")}</span>
        {agentRun ? (
          <button
            type="button"
            disabled={stopping}
            onClick={() => {
              setStopping(true);
              stopChatAgents(chatId)
                .catch((error) => toastError(error, localizeUi("ui.chat.chatgallery.stopFailed")))
                .finally(() => setStopping(false));
            }}
            className="inline-flex items-center gap-1 rounded-md bg-[var(--destructive)]/10 px-2 py-1 text-[0.6875rem] font-medium text-[var(--destructive)] ring-1 ring-[var(--destructive)]/30 transition-colors hover:bg-[var(--destructive)]/20 disabled:cursor-wait disabled:opacity-60"
          >
            <Square size="0.625rem" aria-hidden="true" />
            {localizeUi("ui.chat.summarypopover.stop")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
