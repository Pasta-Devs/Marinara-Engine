// Connected chats in every mode. A Conversation links to a Roleplay or Game chat; a Roleplay or Game chat shows the
// Conversation linked to it. Any of them can start the link, and the linked chat's row opens it.
import { useId, type ComponentProps } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { ArrowRightLeft, Link2, Plus, Unlink } from "lucide-react";
import { isRoleplayCommandEnabled, type Chat, type ChatMode } from "@marinara-engine/shared";
import { useChat, useChats, useConnectChat, useDisconnectChat, useUpdateChatMetadata } from "../../../hooks/use-chats";
import { getConnectedChatDisplayName, parseChatMetadata } from "../../../lib/chat-display";
import { linkedRoleplayChoice, privateStoryChatId, type LinkedRoleplayChoice } from "../../../lib/linked-roleplay";
import { ApiError } from "../../../lib/api-client";
import { cn } from "../../../lib/utils";
import { AgentSettingsSegmentedControl } from "../../../components/chat/AgentSettingsControls";
import { ChatModeIcon } from "../../../components/chat/ChatModeIcon";
import { SettingsSwitch } from "../../../components/panels/settings/SettingControls";
import { ChatSettingsSection } from "../ChatSettingsSection";
import { useFieldWindow } from "../../../components/ui/PickerField";
import { PickerFolderList } from "../../../components/ui/PickerFolderList";
import { PickerWindow } from "../../../components/ui/PickerWindow";
import { DiscordMirrorControls } from "./DiscordMirrorSection";

type LinkPicker = { modes: readonly ChatMode[]; label: string; placeholder: string };

const CONVERSATION_PICKER: LinkPicker = {
  modes: ["conversation"],
  label: "ui.chat.chatsettingsdrawer.linkToConversation",
  placeholder: "ui.chat.chatsettingsdrawer.searchConversationChats",
};

/** The chats each mode can link to from its own picker, with that picker's words. */
const LINK_PICKERS: Record<ChatMode, LinkPicker> = {
  conversation: {
    modes: ["roleplay", "game"],
    label: "ui.chat.chatsettingsdrawer.linkToRoleplayOrGame",
    placeholder: "ui.chat.chatsettingsdrawer.searchRoleplayOrGameChats",
  },
  roleplay: CONVERSATION_PICKER,
  game: CONVERSATION_PICKER,
};

function helpKey(chatMode: ChatMode, linked: boolean) {
  if (chatMode === "conversation")
    return "ui.chat.chatsettingsdrawer.controlAwarenessOfSiblingChatsOrLinkThisConversation";
  if (chatMode === "roleplay") return "ui.chat.chatsettingsdrawer.aConversationLinkedToThisRoleplay";
  return linked
    ? "ui.chat.chatsettingsdrawer.linkedToAConversationInfluenceTagsFromTheConversation"
    : "ui.chat.chatsettingsdrawer.linkThisGameToAnOocConversationTheConversation";
}

interface ConnectedChatsSectionProps {
  order: number;
  chat: Chat;
  metadata: Record<string, any>;
  chatMode: ChatMode;
  noodleInstalled: boolean;
  slurp2Installed: boolean;
  /** Leaves Chat Settings for the linked chat. */
  onOpenChat: (chatId: string) => void;
}

/** The chats a link picker offers: other chats in its modes that are not linked yet. Mounted only while it is open. */
function LinkPickerItems({
  chatId,
  modes,
  ...listProps
}: { chatId: string; modes: readonly ChatMode[] } & Omit<ComponentProps<typeof PickerFolderList>, "items">) {
  // The list the app already holds; opening the picker does not fetch it again.
  const { data: allChats } = useChats({ refetchOnMount: false });
  return (
    <PickerFolderList
      {...listProps}
      items={(allChats ?? [])
        .filter((c) => c.id !== chatId && modes.includes(c.mode) && !c.connectedChatId)
        .map((c) => ({
          id: c.id,
          label: getConnectedChatDisplayName(c),
          icon: <ChatModeIcon mode={c.mode} size="0.75rem" className="shrink-0 text-[var(--muted-foreground)]" />,
        }))}
    />
  );
}

const isMissing = (error: unknown) => error instanceof ApiError && error.status === 404;

export function ConnectedChatsSection({
  order,
  chat,
  metadata,
  chatMode,
  noodleInstalled,
  slurp2Installed,
  onOpenChat,
}: ConnectedChatsSectionProps) {
  const { t: localizeUi } = useUiTranslation();
  // Queued, so the last of two quick clicks is the one that stays.
  const updateMeta = useUpdateChatMetadata({ serialize: true });
  const connectChat = useConnectChat();
  const disconnectChat = useDisconnectChat();
  // Closing hands focus back to the button, as every shared picker does.
  const connectionPicker = useFieldWindow(false);
  // Package integrations only show while their package is installed and usable.
  const noodleTimelineContextEnabled = metadata.noodleTimelineContextEnabled === true;
  const slurp2ActivityContextEnabled = metadata.slurp2ActivityContextEnabled === true;
  const conversationFollowRoleplayTime = metadata.conversationFollowRoleplayTime === true;
  const isConversation = chatMode === "conversation";
  const picker = LINK_PICKERS[chatMode];
  const linkedChat = useChat(chat.connectedChatId ?? null);
  // Only a chat the server no longer has is marked as deleted, even when an earlier load is still cached; one still
  // loading or failing to load for another reason is not.
  const linkedMissing = isMissing(linkedChat.error);
  const linked = linkedMissing ? undefined : linkedChat.data;
  // A Conversation may be linked to either other mode, so it names the linked chat's mode; the other modes only
  // link to a Conversation.
  const linkedMode: ChatMode = isConversation
    ? linked?.mode === "conversation" || linked?.mode === "roleplay" || linked?.mode === "game"
      ? linked.mode
      : "roleplay"
    : "conversation";
  // One choice for the link, shown in both chats and saved on the Conversation (#11192).
  const linkedConversation = isConversation ? chat : linked;
  const linkChoice = isConversation ? linkedRoleplayChoice(linked, chat) : linkedRoleplayChoice(chat, linked);
  const linkChoiceId = useId();
  // The Conversation whose prompt gets the Roleplay's scene and characters (#11206): this link's, also while a scene runs,
  // or a private chat whose Roleplay still exists.
  const privateStory = useChat(privateStoryChatId(chat));
  const stateReader = isConversation
    ? linked?.mode === "roleplay" || (privateStory.data?.mode === "roleplay" && !isMissing(privateStory.error))
      ? chat
      : null
    : chatMode === "roleplay" && linked?.mode === "conversation" && linked.connectedChatId === chat.id
      ? linked
      : null;
  const linkedRow = (
    <>
      {/* Only a Conversation marks a linked chat that no longer exists. */}
      {isConversation && linkedMissing ? (
        <ArrowRightLeft size="0.875rem" className="shrink-0 text-[var(--primary)]" />
      ) : (
        <ChatModeIcon mode={linkedMode} size="0.875rem" className="shrink-0 text-[var(--primary)]" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium">
          {linked
            ? getConnectedChatDisplayName(linked)
            : linkedMissing
              ? localizeUi("ui.chat.chatsettingsdrawer.unknownChat")
              : null}
        </span>
        <span className="block text-[0.625rem] text-[var(--muted-foreground)]">
          {!isConversation
            ? localizeUi("settings.modes.conversation")
            : linked
              ? linkedMode === "roleplay"
                ? localizeUi("settings.modes.roleplay")
                : linkedMode
              : linkedMissing
                ? localizeUi("ui.chat.chatsettingsdrawer.deleted")
                : null}
        </span>
      </span>
    </>
  );
  const sharesState = !!stateReader && parseChatMetadata(stateReader.metadata).linkedRoleplayStateShared !== false;

  return (
    <ChatSettingsSection
      id={`${chatMode}-connected-chats`}
      style={{ order }}
      label={localizeUi("ui.chat.chatsettingsdrawer.connectedChats")}
      icon={<Link2 size="0.875rem" />}
      help={localizeUi(helpKey(chatMode, !!chat.connectedChatId))}
    >
      <div className="space-y-2">
        {chatMode === "conversation" && (
          <SettingsSwitch
            label={localizeUi("ui.chat.chatsettingsdrawer.crossChatAwareness")}
            description={localizeUi("ui.chat.chatsettingsdrawer.charactersKnowWhatHappensInTheirOtherChats")}
            checked={metadata.crossChatAwareness !== false}
            onChange={(crossChatAwareness) => updateMeta.mutate({ id: chat.id, crossChatAwareness })}
            labelPosition="start"
            className={cn(
              "justify-between rounded-md px-3 py-2.5 text-left",
              metadata.crossChatAwareness !== false
                ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                : "bg-[var(--secondary)] hover:bg-[var(--accent)]",
            )}
            labelClassName="text-xs font-medium"
          />
        )}
        {chatMode === "roleplay" && (
          <SettingsSwitch
            label={localizeUi("ui.chat.chatsettingsdrawer.allowCharacterDms")}
            description={localizeUi("roleplay.commands.dm.shortcutDescription")}
            checked={isRoleplayCommandEnabled(metadata, "dm")}
            onChange={(enabled) =>
              updateMeta.mutate({
                id: chat.id,
                ...(enabled ? { roleplayCommandsEnabled: true } : {}),
                roleplayCommandToggles: { ...metadata.roleplayCommandToggles, dm: enabled },
              })
            }
            labelPosition="start"
            className="min-h-11 justify-between rounded-md bg-[var(--secondary)] px-3 py-2.5 text-left"
            labelClassName="text-xs font-medium"
          />
        )}
        {chat.connectedChatId ? (
          <div className="flex items-center rounded-lg bg-[var(--primary)]/10 pr-3 ring-1 ring-[var(--primary)]/30 pointer-coarse:pr-0">
            {linked ? (
              <button
                type="button"
                onClick={() => onOpenChat(linked.id)}
                title={localizeUi("roleplay.linkedChat.openChat")}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--primary)]/10 focus-visible:outline focus-visible:outline-[var(--primary)] pointer-coarse:min-h-11"
              >
                {linkedRow}
              </button>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2">{linkedRow}</div>
            )}
            <button
              type="button"
              onClick={() => disconnectChat.mutate(chat.id)}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)] pointer-coarse:h-11 pointer-coarse:w-11"
              title={localizeUi("ui.agents.agenteditor.disconnect")}
            >
              <Unlink size="0.6875rem" />
            </button>
          </div>
        ) : (
          <>
            {chatMode === "roleplay" && (
              <p className="rounded-lg bg-[var(--secondary)]/50 px-3 py-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.chatsettingsdrawer.noConversationIsLinkedTextsGoToPrivateChats")}
              </p>
            )}
            <button
              ref={connectionPicker.triggerRef}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={connectionPicker.open}
              onClick={connectionPicker.toggle}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-xs text-[var(--muted-foreground)] transition-colors hover:border-[var(--primary)]/40 hover:text-[var(--primary)]"
            >
              <Plus size="0.75rem" /> {localizeUi(picker.label)}
            </button>
            {connectionPicker.open && (
              // The shared picker window (#9468): a popover on desktop, a sheet on a phone, like every other picker.
              <PickerWindow
                title={localizeUi(picker.label)}
                anchorRef={connectionPicker.triggerRef}
                onClose={connectionPicker.close}
              >
                <LinkPickerItems
                  chatId={chat.id}
                  modes={picker.modes}
                  folders={[]}
                  selectedIds={[]}
                  onToggle={(targetChatId) => {
                    connectChat.mutate({ chatId: chat.id, targetChatId });
                    connectionPicker.close();
                  }}
                  searchLabel={localizeUi(picker.placeholder)}
                  emptyLabel={localizeUi("ui.select.empty")}
                  noMatchesLabel={localizeUi("ui.select.noMatches")}
                />
              </PickerWindow>
            )}
          </>
        )}
        {linkedConversation && linkChoice && (
          <div role="group" aria-labelledby={linkChoiceId} className="space-y-2">
            <p id={linkChoiceId} className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.chatsettingsdrawer.linkedRoleplayChoice.label")}
            </p>
            <AgentSettingsSegmentedControl<LinkedRoleplayChoice>
              variant="joined"
              value={linkChoice}
              options={(["outOfCharacter", "inStory"] as const).map((choice) => ({
                id: choice,
                label: localizeUi(`ui.chat.chatsettingsdrawer.linkedRoleplayChoice.${choice}`),
              }))}
              onChange={(choice) =>
                updateMeta.mutate({ id: linkedConversation.id, linkedRoleplayInStory: choice === "inStory" })
              }
            />
            <p className="text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi(`ui.chat.chatsettingsdrawer.linkedRoleplayChoice.${linkChoice}Hint`)}
            </p>
          </div>
        )}
        {stateReader && (
          <SettingsSwitch
            label={localizeUi("ui.chat.chatsettingsdrawer.linkedRoleplayState.label")}
            description={localizeUi("ui.chat.chatsettingsdrawer.linkedRoleplayState.description")}
            checked={sharesState}
            onChange={(checked) => updateMeta.mutate({ id: stateReader.id, linkedRoleplayStateShared: checked })}
            labelPosition="start"
            className={cn(
              "justify-between rounded-md px-3 py-2.5 text-left",
              sharesState
                ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                : "bg-[var(--secondary)] hover:bg-[var(--accent)]",
            )}
            labelClassName="text-xs font-medium"
          />
        )}
        {/* A Conversation linked to a Roleplay or Game, or a Roleplay DM thread, can count your time in that chat as
            time with its characters (#10811). It says nothing about the choice above. */}
        {isConversation &&
          ((linked && (linked.mode === "roleplay" || linked.mode === "game")) ||
            typeof metadata.dmOriginChatId === "string") && (
            <SettingsSwitch
              label={localizeUi("ui.chat.chatsettingsdrawer.linkedTimeTogether.label")}
              description={localizeUi(
                linked?.mode === "game"
                  ? "ui.chat.chatsettingsdrawer.linkedTimeTogether.gameDescription"
                  : "ui.chat.chatsettingsdrawer.linkedTimeTogether.roleplayDescription",
              )}
              checked={conversationFollowRoleplayTime}
              onChange={(checked) => updateMeta.mutate({ id: chat.id, conversationFollowRoleplayTime: checked })}
              labelPosition="start"
              className={cn(
                "justify-between rounded-md px-3 py-2.5 text-left",
                conversationFollowRoleplayTime
                  ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                  : "bg-[var(--secondary)] hover:bg-[var(--accent)]",
              )}
              labelClassName="text-xs font-medium"
            />
          )}
        {noodleInstalled && (
          <SettingsSwitch
            label={localizeUi("ui.chat.chatsettingsdrawer.allowNoodleReferences")}
            description={localizeUi("ui.chat.chatsettingsdrawer.timelineRefreshesMayIncludeRecentMessagesFromThisChat")}
            checked={noodleTimelineContextEnabled}
            onChange={(checked) => updateMeta.mutate({ id: chat.id, noodleTimelineContextEnabled: checked })}
            labelPosition="start"
            className={cn(
              "justify-between rounded-md px-3 py-2.5 text-left",
              noodleTimelineContextEnabled
                ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                : "bg-[var(--secondary)] hover:bg-[var(--accent)]",
            )}
            labelClassName="text-[0.6875rem] font-medium"
          />
        )}
        {slurp2Installed && (
          <SettingsSwitch
            label={localizeUi("ui.chat.chatsettingsdrawer.allowSlurpActivity")}
            description={localizeUi("ui.chat.chatsettingsdrawer.allowSlurpActivityDescription")}
            checked={slurp2ActivityContextEnabled}
            onChange={(checked) => updateMeta.mutate({ id: chat.id, slurp2ActivityContextEnabled: checked })}
            labelPosition="start"
            className={cn(
              "justify-between rounded-md px-3 py-2.5 text-left",
              slurp2ActivityContextEnabled
                ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                : "bg-[var(--secondary)] hover:bg-[var(--accent)]",
            )}
            labelClassName="text-[0.6875rem] font-medium"
          />
        )}
        <DiscordMirrorControls
          webhookUrl={(metadata.discordWebhookUrl as string) ?? ""}
          onWebhookUrlChange={(discordWebhookUrl) => updateMeta.mutate({ id: chat.id, discordWebhookUrl })}
        />
      </div>
    </ChatSettingsSection>
  );
}
