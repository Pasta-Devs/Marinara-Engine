import { lazy, Suspense, useCallback, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Download, LibraryBig, Pencil, Plus, Save, Pin, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  chatFollowsChatPreset,
  type Chat,
  type ChatMode,
  type ChatPreset,
  type ChatPresetSettings,
} from "@marinara-engine/shared";
import { chatListQuery, fetchChatList, useChats } from "../../../hooks/use-chats";
import {
  useChatPresets,
  useSaveChatPresetSettings,
  useUpdateChatPreset,
  useDeleteChatPreset,
  useApplyChatPreset,
  useApplyChatPresetToFollowers,
  useImportChatPreset,
  useSetActiveChatPreset,
} from "../../../hooks/use-chat-presets";
import { readCurrentWindowLayout } from "../../../hooks/use-chat-window-layout";
import { api } from "../../../lib/api-client";
import { showAlertDialog, showChoiceDialog, showConfirmDialog } from "../../../lib/app-dialogs";
import { parseChatMetadata } from "../../../lib/chat-display";
import { saveIntoProfileSettings } from "../../../lib/chat-preset-apply";
import { cn } from "../../../lib/utils";
import { HelpTooltip } from "../../../components/ui/HelpTooltip";
import { ProfilePickerField } from "../../../components/chat/ProfilePickerField";
import { useOverhaulLook } from "../../../stores/overhaul.store";
import { openLibrarySection } from "../../../components/overhaul/library-navigation";
import { useChatSettingsSubpage } from "../subpage";

// The profile builder loads when it first opens, not with Chat settings (panel 4 #12).
const ChatProfileBuilder = lazy(() =>
  import("../../../components/chat/ChatProfileBuilder").then((module) => ({ default: module.ChatProfileBuilder })),
);
import { pickFiles } from "../../../lib/pick-files";

interface SettingsProfilesSectionProps {
  order: number;
  chat: Chat;
  chatMode: ChatMode;
  isRoleplayMode: boolean;
  metadata: Record<string, any>;
  activeLorebookIds: string[];
  profileBuilder: ChatPreset | "new" | null;
  setProfileBuilder: Dispatch<SetStateAction<ChatPreset | "new" | null>>;
  /** New layout: the profile editor opens as Chat settings' page, not a window. */
  builderAsPage?: boolean;
  /** That page is showing (its back button closes it). */
  builderPageOpen?: boolean;
}

export function SettingsProfilesSection({
  order,
  chat,
  chatMode,
  isRoleplayMode,
  metadata,
  activeLorebookIds,
  profileBuilder,
  setProfileBuilder,
  builderAsPage = false,
  builderPageOpen = false,
}: SettingsProfilesSectionProps) {
  const { t: localizeUi } = useUiTranslation();
  const overhaul = useOverhaulLook();
  const qc = useQueryClient();
  const { data: allChats } = useChats({ refetchOnMount: false });

  // Chat settings profiles (legacy API/type names still use "chat preset")
  const presetMode = chatMode;
  const { data: chatPresets } = useChatPresets(presetMode);
  const saveChatPreset = useSaveChatPresetSettings();
  const renameChatPreset = useUpdateChatPreset();
  const deleteChatPreset = useDeleteChatPreset();
  const applyChatPreset = useApplyChatPreset();
  const applyChatPresetToFollowers = useApplyChatPresetToFollowers();
  const importChatPreset = useImportChatPreset();
  const setActiveChatPreset = useSetActiveChatPreset();
  const presetList = useMemo(() => (chatPresets ?? []) as ChatPreset[], [chatPresets]);
  const appliedPresetId = (metadata.appliedChatPresetId as string | undefined) ?? null;
  const appliedChatPreset = useMemo(() => {
    if (!appliedPresetId) return null;
    return presetList.find((p) => p.id === appliedPresetId) ?? null;
  }, [presetList, appliedPresetId]);
  const selectedChatPreset = useMemo(() => {
    if (appliedChatPreset) return appliedChatPreset;
    return presetList.find((p) => p.isDefault) ?? null;
  }, [presetList, appliedChatPreset]);
  const [renamingPreset, setRenamingPreset] = useState(false);
  const [renamePresetVal, setRenamePresetVal] = useState("");
  const profileBuilderOpen = profileBuilder !== null && (!builderAsPage || builderPageOpen);
  // Mounted from its first open on, so it can close as it opens.
  const [profileBuilderLoaded, setProfileBuilderLoaded] = useState(profileBuilderOpen);
  if (profileBuilderOpen && !profileBuilderLoaded) setProfileBuilderLoaded(true);
  const snapshotCurrentPresetSettings = useCallback((): ChatPresetSettings => {
    return {
      connectionId: chat.connectionId ?? null,
      promptPresetId: chat.promptPresetId ?? null,
      // Preset variable choices belong to the chat's preset, so they are saved with its id.
      ...(chat.promptPresetId && {
        presetVariables: { presetId: chat.promptPresetId, choices: metadata.presetChoices ?? {} },
      }),
      // The window layout as shown, even if its save to the chat is still waiting.
      metadata: { ...metadata, windowLayout: readCurrentWindowLayout() },
    };
  }, [chat.connectionId, chat.promptPresetId, metadata]);

  const handleSelectPreset = (id: string) => {
    if (!id || id === appliedChatPreset?.id) return;
    applyChatPreset.mutate({ presetId: id, chatId: chat.id });
  };

  const handleToggleDefaultPreset = () => {
    if (!selectedChatPreset || selectedChatPreset.isActive) return;
    setActiveChatPreset.mutate(selectedChatPreset.id);
  };

  const handleSaveIntoPreset = async () => {
    if (!selectedChatPreset || selectedChatPreset.isDefault) return;
    const profileId = selectedChatPreset.id;
    const settings = saveIntoProfileSettings(
      snapshotCurrentPresetSettings(),
      selectedChatPreset.settings,
      activeLorebookIds,
    );
    // Count from a fresh list so chats changed in another window are included. Its own single try, not a sidebar
    // fetch that started earlier and retries, so a failing list falls back to the loaded one at once.
    const chatList = await fetchChatList()
      .then((chats) => {
        qc.setQueryData(chatListQuery.queryKey, chats);
        return chats;
      })
      .catch(() => allChats ?? []);
    const followerCount = chatList.filter(
      (other) =>
        other.id !== chat.id &&
        other.mode === chat.mode &&
        chatFollowsChatPreset(parseChatMetadata(other.metadata), profileId),
    ).length;
    const choice =
      followerCount > 0
        ? await showChoiceDialog({
            title: localizeUi("chat.settingsProfile.saveChoice.title"),
            message: localizeUi("chat.settingsProfile.saveChoice.message"),
            choices: [
              { key: "profile", label: localizeUi("chat.settingsProfile.saveChoice.profileOnly") },
              {
                key: "chats",
                label: localizeUi("chat.settingsProfile.saveChoice.updateChats", { count: followerCount }),
              },
            ],
            cancelLabel: localizeUi("chat.settingsProfile.saveChoice.cancel"),
          })
        : "profile";
    if (choice !== "profile" && choice !== "chats") return;
    try {
      await saveChatPreset.mutateAsync({ id: profileId, settings, fromChatId: chat.id });
    } catch {
      toast.error(localizeUi("chat.settingsProfile.saveFailed"));
      return;
    }
    if (choice === "profile") return;
    try {
      const { updated, failed } = await applyChatPresetToFollowers.mutateAsync({
        presetId: profileId,
        exceptChatId: chat.id,
      });
      if (failed > 0) toast.error(localizeUi("chat.settingsProfile.saveChoice.updateFailed", { count: failed }));
      else toast.success(localizeUi("chat.settingsProfile.saveChoice.updated", { count: updated }));
    } catch {
      toast.error(localizeUi("chat.settingsProfile.saveChoice.updateFailed", { count: followerCount }));
    }
  };

  const handleStartRenamePreset = () => {
    if (!selectedChatPreset || selectedChatPreset.isDefault) return;
    setRenamePresetVal(selectedChatPreset.name);
    setRenamingPreset(true);
  };

  const handleCommitRenamePreset = () => {
    if (!selectedChatPreset || selectedChatPreset.isDefault) {
      setRenamingPreset(false);
      return;
    }
    const next = renamePresetVal.trim();
    if (next && next !== selectedChatPreset.name) {
      renameChatPreset.mutate({ id: selectedChatPreset.id, name: next });
    }
    setRenamingPreset(false);
  };

  const newProfileSettings = useMemo(
    (): ChatPresetSettings =>
      profileBuilder === "new"
        ? {
            ...snapshotCurrentPresetSettings(),
            // The chat's persona only: playing a character from a profile isn't a feature yet. A persona moved to
            // Characters keeps its id here, and applying files it by its library (#10015).
            ...(chat.personaId ? { personaId: chat.personaId } : {}),
            ...(activeLorebookIds.length ? { lorebookIds: [...activeLorebookIds] } : {}),
          }
        : {},
    [profileBuilder, snapshotCurrentPresetSettings, chat.personaId, activeLorebookIds],
  );

  const openBuilder = (target: ChatPreset | "new" | null) => {
    if (!target) return;
    setProfileBuilder(target);
    if (builderAsPage) useChatSettingsSubpage.getState().openSubpage(chat.id, "settings-profile");
  };
  const closeBuilder = () => {
    setProfileBuilder(null);
    if (builderAsPage) useChatSettingsSubpage.getState().closeSubpage();
  };

  const handleDeletePreset = async () => {
    if (!selectedChatPreset || selectedChatPreset.isDefault) return;
    const ok = await showConfirmDialog({
      title: localizeUi("chat.settingsProfile.action.delete"),
      message: localizeUi("dialog.delete.namedPermanent", {
        name: selectedChatPreset.name,
      }),
      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
      tone: "destructive",
    });
    if (!ok) return;
    const wasApplied = selectedChatPreset.id === appliedPresetId;
    const defaultPreset = presetList.find((p) => p.isDefault);
    deleteChatPreset.mutate(selectedChatPreset.id, {
      onSuccess: () => {
        setProfileBuilder((current) =>
          current && current !== "new" && current.id === selectedChatPreset.id ? null : current,
        );
        // If the chat was using the profile we just deleted, fall back to the
        // Default profile's settings: without this, the chat would visually
        // show "Default" but keep the deleted profile's actual values.
        if (wasApplied && defaultPreset) {
          applyChatPreset.mutate({ presetId: defaultPreset.id, chatId: chat.id });
        }
      },
    });
  };

  const handleExportPreset = () => {
    if (!selectedChatPreset) return;
    api.download(
      `/chat-presets/${selectedChatPreset.id}/export`,
      `${selectedChatPreset.name}.marinara-settings-profile.json`,
    );
  };

  const handleImportClick = () => {
    pickFiles({ accept: ".json,application/json", onSelect: (files) => void handleImportFile(files) });
  };

  const handleImportFile = async (files: FileList) => {
    const file = files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const envelope = JSON.parse(text);
      const created = await importChatPreset.mutateAsync(envelope);
      if (created?.id && created.mode === chat.mode) {
        applyChatPreset.mutate({ presetId: created.id, chatId: chat.id });
      }
    } catch (err) {
      await showAlertDialog({
        title: localizeUi("chat.settingsProfile.import.failedTitle"),
        message: localizeUi("chat.settingsProfile.import.failedWithReason", {
          reason: err instanceof Error ? err.message : localizeUi("chat.settingsProfile.import.invalidFile"),
        }),
        tone: "destructive",
      });
    }
  };

  return (
    <div
      data-chat-settings-profiles
      data-chat-settings-section="settings-profile"
      data-ov-label="Chat setup"
      style={{ order }}
      className="flex shrink-0 flex-col gap-2 border-b border-[var(--border)] px-4 py-3"
    >
      {profileBuilderLoaded && (
        <Suspense fallback={null}>
          <ChatProfileBuilder
            open={profileBuilderOpen}
            asChatSettingsPage={builderAsPage}
            onClose={closeBuilder}
            mode={chatMode}
            profile={profileBuilder === "new" ? null : profileBuilder}
            initialSettings={newProfileSettings}
            currentChatId={chat.id}
          />
        </Suspense>
      )}
      {/* Dropdown / rename input + help */}
      <div className="flex items-center gap-2">
        {renamingPreset ? (
          <input
            value={renamePresetVal}
            onChange={(e) => setRenamePresetVal(e.target.value)}
            onBlur={handleCommitRenamePreset}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCommitRenamePreset();
              else if (e.key === "Escape") setRenamingPreset(false);
            }}
            autoFocus
            maxLength={120}
            // eslint-disable-next-line marinara/focus-visible-ring -- shown only while focused (blur ends the rename), so ring-1 is its focus ring
            className="flex-1 min-w-0 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-[var(--primary)]/40"
          />
        ) : (
          <ProfilePickerField
            profiles={presetList}
            value={appliedChatPreset?.id ?? ""}
            onChange={handleSelectPreset}
            missingLabel={
              presetList.length === 0
                ? localizeUi("ui.panels.ttsconfigcard.loading")
                : appliedPresetId
                  ? localizeUi("chat.settingsProfile.option.missing")
                  : localizeUi("chat.settingsProfile.option.custom")
            }
            triggerTitle={localizeUi("chat.settingsProfile.action.apply")}
            triggerClassName="mari-preset-native-select flex-1 min-w-0 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-transparent transition-shadow focus-visible:ring-[var(--primary)]/40"
          />
        )}
        <button
          type="button"
          onClick={() => openBuilder(selectedChatPreset)}
          disabled={!selectedChatPreset || selectedChatPreset.isDefault}
          title={
            selectedChatPreset?.isDefault
              ? localizeUi("chat.settingsProfile.default.cannotSave")
              : localizeUi("chat.settingsProfile.builder.editHint")
          }
          className="shrink-0 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {localizeUi("chat.settingsProfile.builder.edit")}
        </button>
        <button
          type="button"
          onClick={() => openBuilder("new")}
          title={localizeUi("chat.settingsProfile.builder.newHint")}
          className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
        >
          <Plus size="0.75rem" aria-hidden />
          {localizeUi("chat.settingsProfile.builder.new")}
        </button>
        <button
          onClick={handleToggleDefaultPreset}
          disabled={!selectedChatPreset || selectedChatPreset.isActive || setActiveChatPreset.isPending}
          title={
            !selectedChatPreset
              ? localizeUi("chat.settingsProfile.default.selectFirst")
              : selectedChatPreset.isActive
                ? localizeUi("chat.settingsProfile.default.current")
                : localizeUi("chat.settingsProfile.default.markForMode")
          }
          aria-pressed={!!selectedChatPreset?.isActive}
          aria-label={
            selectedChatPreset?.isActive
              ? localizeUi("chat.settingsProfile.default.label")
              : localizeUi("chat.settingsProfile.action.markDefault")
          }
          className={cn(
            "shrink-0 flex items-center justify-center rounded-md p-1.5 transition-colors disabled:cursor-not-allowed",
            selectedChatPreset?.isActive
              ? "text-yellow-400 disabled:opacity-100"
              : "text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-yellow-400 disabled:opacity-40",
          )}
        >
          <Pin
            size="0.875rem"
            fill={selectedChatPreset?.isActive ? "currentColor" : "none"}
            strokeWidth={selectedChatPreset?.isActive ? 1.5 : 2}
          />
        </button>
        {/* Never squeezed by a long setup name: it was cut in half at the row's end (QC panel 8, p2-08). */}
        <HelpTooltip
          side="left"
          className="shrink-0"
          text={
            isRoleplayMode
              ? localizeUi("chat.settingsProfile.description.roleplay")
              : localizeUi("chat.settingsProfile.description.conversation")
          }
        />
      </div>
      {/* Single row of all profile actions */}
      <div className="flex items-center gap-1">
        <button
          onClick={handleSaveIntoPreset}
          disabled={!selectedChatPreset || selectedChatPreset.isDefault}
          title={
            selectedChatPreset?.isDefault
              ? localizeUi("chat.settingsProfile.default.cannotSave")
              : localizeUi("chat.settingsProfile.action.saveInto")
          }
          aria-label={localizeUi("chat.settingsProfile.action.saveInto")}
          className="flex-1 flex items-center justify-center rounded-md p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Save size="0.875rem" aria-hidden />
        </button>
        <button
          onClick={handleStartRenamePreset}
          disabled={!selectedChatPreset || selectedChatPreset.isDefault}
          title={
            selectedChatPreset?.isDefault
              ? localizeUi("chat.settingsProfile.default.cannotRename")
              : localizeUi("chat.settingsProfile.action.rename")
          }
          aria-label={localizeUi("chat.settingsProfile.action.rename")}
          className="flex-1 flex items-center justify-center rounded-md p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Pencil size="0.875rem" aria-hidden />
        </button>
        <span className="mx-1 h-4 w-px shrink-0 bg-[var(--border)]" aria-hidden />
        <button
          onClick={handleImportClick}
          title={localizeUi("chat.settingsProfile.action.import")}
          aria-label={localizeUi("chat.settingsProfile.action.import")}
          className="flex-1 flex items-center justify-center rounded-md p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
        >
          <Download size="0.875rem" aria-hidden />
        </button>
        <button
          onClick={handleExportPreset}
          disabled={!selectedChatPreset}
          title={localizeUi("chat.settingsProfile.action.export")}
          aria-label={localizeUi("chat.settingsProfile.action.export")}
          className="flex-1 flex items-center justify-center rounded-md p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Upload size="0.875rem" aria-hidden />
        </button>
        <button
          onClick={handleDeletePreset}
          disabled={!selectedChatPreset || selectedChatPreset.isDefault}
          title={
            selectedChatPreset?.isDefault
              ? localizeUi("chat.settingsProfile.default.cannotDelete")
              : localizeUi("chat.settingsProfile.action.delete")
          }
          aria-label={localizeUi("chat.settingsProfile.action.delete")}
          className="flex-1 flex items-center justify-center rounded-md p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 size="0.875rem" aria-hidden />
        </button>
        {overhaul ? (
          <>
            <span className="mx-1 h-4 w-px shrink-0 bg-[var(--border)]" aria-hidden />
            {/* New layout: every profile is listed and edited in Library > Settings profiles. */}
            <button
              type="button"
              onClick={() => openLibrarySection("profiles")}
              title={localizeUi("ui.overhaul.profiles.seeAllInLibrary")}
              aria-label={localizeUi("ui.overhaul.profiles.seeAllInLibrary")}
              className="flex-1 flex items-center justify-center rounded-md p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
            >
              <LibraryBig size="0.875rem" aria-hidden />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
