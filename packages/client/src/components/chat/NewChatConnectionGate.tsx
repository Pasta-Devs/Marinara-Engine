import { useEffect, useMemo, useState } from "react";
import { useConnections } from "../../hooks/use-connections";
import { useCreateChat } from "../../hooks/use-chats";
import { useChatPresets, useApplyChatPreset } from "../../hooks/use-chat-presets";
import { useChatStore } from "../../stores/chat.store";
import { isMobileShellViewport, useUIStore } from "../../stores/ui.store";
import { useSidecarStore } from "../../stores/sidecar.store";
import { appendLocalSidecarConnectionOption } from "../../lib/connection-filters";
import { cn } from "../../lib/utils";
import { useTranslation as useUiTranslation } from "react-i18next";
import { ChatModeIcon } from "./ChatModeIcon";
import { CreateConnectionModal } from "../modals/CreateConnectionModal";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { Spinner } from "../ui/Spinner";
import { Modal } from "../ui/Modal";

type Mode = "conversation" | "roleplay" | "game";

const MODE_ICON: Record<Mode, React.ReactNode> = {
  conversation: <ChatModeIcon mode="conversation" size="0.875rem" />,
  roleplay: <ChatModeIcon mode="roleplay" size="0.875rem" />,
  game: <ChatModeIcon mode="game" size="0.875rem" />,
};

interface NewChatConnectionGateProps {
  mode: Mode;
  onClose: () => void;
}

export function NewChatConnectionGate({ mode, onClose }: NewChatConnectionGateProps) {
  const { t: localizeUi } = useUiTranslation();
  const modeLabel = localizeUi(`connections.add.mode.${mode}`);
  const { data: connections, isLoading } = useConnections();
  const createChat = useCreateChat();
  const { data: chatPresetsData } = useChatPresets();
  const applyChatPreset = useApplyChatPreset();
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen);
  const pendingNewChatOrigin = useChatStore((s) => s.pendingNewChatOrigin);
  const sidecarModelDownloaded = useSidecarStore((state) => state.modelDownloaded);
  const sidecarModelDisplayName = useSidecarStore((state) => state.modelDisplayName);
  const [connectionId, setConnectionId] = useState<string>("");
  const [connectionChosen, setConnectionChosen] = useState(false);

  const connectionRows = useMemo(
    () =>
      appendLocalSidecarConnectionOption(
        (connections ?? []) as Array<{ id: string; name: string; provider?: string; isDefault?: boolean | string }>,
        mode !== "game" && sidecarModelDownloaded,
        sidecarModelDisplayName,
      ),
    [connections, mode, sidecarModelDisplayName, sidecarModelDownloaded],
  );

  useEffect(() => {
    if (connectionRows.length === 0) {
      setConnectionId("");
      return;
    }
    const isDefault = (row: { isDefault?: boolean | string }) => row.isDefault === true || row.isDefault === "true";
    const preferred = connectionRows.find(isDefault) ?? connectionRows[0]!;
    setConnectionId((current) => current || preferred.id);
  }, [connectionRows]);

  const createWith = async (connectionId?: string) => {
    const presets = chatPresetsData ?? [];
    const presetMode = mode === "conversation" || mode === "roleplay" ? mode : null;
    const starred = presetMode
      ? (presets.find((p) => p.mode === presetMode && p.isActive && !p.isDefault) ?? null)
      : null;
    await createChat.mutateAsync(
      {
        name: `New ${mode[0]!.toUpperCase()}${mode.slice(1)}`, // chat names are stored English
        mode,
        characterIds: [],
        connectionId,
        promptPresetId: starred?.settings.promptPresetId ?? undefined,
        setupPending: true,
      },
      {
        onSuccess: (chat) => {
          const store = useChatStore.getState();
          store.setPendingNewChatMode(null);
          if (pendingNewChatOrigin === "home") {
            setSidebarOpen(true);
          } else if (isMobileShellViewport()) {
            setSidebarOpen(false);
          }
          store.setActiveChatId(chat.id);
          store.setShouldOpenSettings(true);
          store.setShouldOpenWizard(true);
          if (starred) {
            void applyChatPreset
              .mutateAsync({
                presetId: starred.id,
                chatId: chat.id,
                initialSetupProfile: starred,
                connectionId,
              })
              .catch(() => {
                /* non-fatal — chat still opens with system defaults */
              });
          }
        },
      },
    );
  };

  const handleCreate = () => {
    if (connectionId)
      void createWith(connectionChosen ? connectionId : undefined).catch(() => {
        // useCreateChat's onError shows the toast.
      });
  };

  // With no connection yet, the Add window opens at once and ends with "Start chatting". It stays the
  // gate's view until it closes, also after the first Connection exists.
  const [addFlow, setAddFlow] = useState(false);
  const showEmptyState = !isLoading && connectionRows.length === 0;
  useEffect(() => {
    if (showEmptyState) setAddFlow(true);
  }, [showEmptyState]);

  if (addFlow) {
    return <CreateConnectionModal open onClose={onClose} newChatMode={mode} onStartChat={createWith} />;
  }

  const title = `${localizeUi("ui.chat.newchatconnectiongate.setUp")} ${modeLabel}`;
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      titleSlot={
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
            {localizeUi("ui.chat.newchatconnectiongate.chooseAConnectionBeforeWeCreateTheChat")}
          </p>
        </div>
      }
      width="max-w-sm"
      panelClassName="mari-chrome-token-scope mari-chrome-text-accent-scope"
      footer={
        <>
          <button
            onClick={handleCreate}
            disabled={showEmptyState || !connectionId || createChat.isPending}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium shadow-sm transition-all active:scale-95",
              showEmptyState || !connectionId || createChat.isPending
                ? "cursor-not-allowed bg-[var(--secondary)] text-[var(--muted-foreground)] opacity-60"
                : "mari-chrome-accent-surface border",
            )}
          >
            {createChat.isPending ? <Spinner size="sm" /> : MODE_ICON[mode]}
            {localizeUi("ui.chat.newchatconnectiongate.createChat")}
          </button>
          {/* sm:mr-auto: Cancel keeps the far left on wider screens; phones stack both buttons. */}
          <button
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--secondary)] hover:text-[var(--foreground)] sm:mr-auto"
          >
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
        </>
      }
    >
      <div data-new-chat-connection-gate={mode} className="space-y-4">
        {!showEmptyState && (
          <div className="space-y-1.5">
            <label className="text-[0.6875rem] font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.conversationquicksetup.connection")}
            </label>
            <ConnectionSelect
              job={localizeUi("connections.picker.job.thisChat")}
              value={connectionId || null}
              disabled={createChat.isPending}
              onChange={(id) => {
                setConnectionId(id ?? "");
                setConnectionChosen(true);
              }}
              defaultLabel={localizeUi("ui.chat.customemojiselectionsettings.selectAConnection")}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
