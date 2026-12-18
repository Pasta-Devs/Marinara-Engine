import { useId, useState } from "react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { LogIn, Power, PowerOff, Users } from "lucide-react";
import {
  multiplayerJoinBodySchema,
  type MultiplayerGuestSession,
  type MultiplayerPersona,
  type MultiplayerPreview,
  type MultiplayerPreviewBody,
} from "@marinara-engine/shared";
import { multiplayerActionError, useMultiplayerMutation, useMultiplayerStatus } from "../../hooks/use-multiplayer";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";
import {
  SettingsButton,
  SettingsPrimaryButton,
  SettingsSection,
} from "../../components/panels/settings/SettingControls";
import { Button } from "../../components/ui/Button";
import { ChatModeSelectorModal, type ChatLaunchMode } from "../../components/chat/ChatModeSelectorModal";
import {
  MultiplayerHostingHelp,
  MultiplayerPasswordField,
  MultiplayerPersonaFields,
  MULTIPLAYER_BUTTON_CLASS,
  MULTIPLAYER_BUTTON_LAYOUT_CLASS,
  MULTIPLAYER_INPUT_CLASS,
} from "./MultiplayerFields";
import { multiplayerGuestErrorLabelKey } from "./multiplayer-guest-labels";
import { Checkbox } from "../../components/ui/Checkbox";
import { uiLocale } from "../../lib/format";

export function MultiplayerSettings() {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const status = useMultiplayerStatus();
  const settings = useMultiplayerMutation<unknown, { enabled: boolean; consent: boolean }>(
    "/multiplayer/settings",
    "put",
  );
  const [consent, setConsent] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const createShared = useMultiplayerMutation<{ chatId: string }, { name: string; mode: ChatLaunchMode }>(
    "/multiplayer/prepare",
  );
  const id = useId();
  return (
    <SettingsSection
      title={localizeUi("multiplayer.title")}
      description={localizeUi("ui.multiplayer.multiplayersettings.playOneChatTogetherWithPeopleOnOtherDevices")}
      headerAction={
        <span className="rounded-full border border-[var(--border)] px-1.5 py-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.multiplayer.multiplayersettings.workInProgress")}
        </span>
      }
      icon={<Users size={16} />}
      anchorId="settings-section-multiplayer"
    >
      <div className="space-y-3">
        <p className="text-xs text-[var(--muted-foreground)]">{t("multiplayer.settingsRequirements")}</p>
        {!joinOpen && (
          <MultiplayerHostingHelp tlsAvailable={status.data?.enabled ? status.data.tlsAvailable : undefined} />
        )}
        <SettingsButton disabled={status.isFetching} onClick={() => void status.refetch()}>
          {t("multiplayer.refreshStatus")}
        </SettingsButton>
        {status.isLoading ? (
          <p role="status" className="text-xs">
            {t("multiplayer.loading")}
          </p>
        ) : !status.data?.available ? (
          <p className="text-xs leading-relaxed">{t("multiplayer.environmentDisabled")}</p>
        ) : (
          <>
            <p className="text-xs leading-relaxed">{t("multiplayer.warning")}</p>
            {!status.data.enabled && (
              <label className="flex items-start gap-2 text-xs leading-relaxed">
                <Checkbox className="mt-0.5" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                {t("multiplayer.consent")}
              </label>
            )}
            <Button
              role="switch"
              aria-checked={status.data.enabled}
              aria-describedby={id}
              disabled={settings.isPending || (!status.data.enabled && !consent)}
              variant={status.data.enabled ? undefined : "primary"}
              className={status.data.enabled ? MULTIPLAYER_BUTTON_LAYOUT_CLASS : "text-xs w-full"}
              onClick={() =>
                settings.mutate(
                  { enabled: !status.data!.enabled, consent: true },
                  {
                    onSuccess: () => {
                      setConsent(false);
                      setJoinOpen(false);
                    },
                  },
                )
              }
            >
              {status.data.enabled ? <PowerOff size="0.8125rem" /> : <Power size="0.8125rem" />}
              {t(status.data.enabled ? "multiplayer.disable" : "multiplayer.enable")}
            </Button>
            <p id={id} className="text-xs text-[var(--muted-foreground)]">
              {t("multiplayer.activationHelp")}
            </p>
            {status.data.enabled && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={MULTIPLAYER_BUTTON_CLASS} onClick={() => setCreateOpen(true)}>
                  {t("multiplayer.create")}
                </button>
                <button
                  type="button"
                  disabled={"MarinaraAndroidNative" in window}
                  aria-expanded={joinOpen}
                  className={MULTIPLAYER_BUTTON_CLASS}
                  onClick={() => setJoinOpen((value) => !value)}
                >
                  {t("multiplayer.join")}
                </button>
              </div>
            )}
            {"MarinaraAndroidNative" in window && <p className="text-xs">{t("multiplayer.nativeUnavailable")}</p>}
            {settings.isError && (
              <p role="alert" className="text-xs text-[var(--destructive)]">
                {t("multiplayer.actionFailed")}
              </p>
            )}
            {joinOpen && status.data.enabled && !("MarinaraAndroidNative" in window) && <MultiplayerJoin />}
            <ChatModeSelectorModal
              open={createOpen}
              onClose={() => setCreateOpen(false)}
              sharedOnly
              isPending={createShared.isPending}
              onSelectMode={(mode) =>
                createShared.mutate(
                  { mode, name: t("multiplayer.defaultName") },
                  {
                    onSuccess: (result) => {
                      setCreateOpen(false);
                      useChatStore.getState().setActiveChatId(result.chatId);
                      useUIStore.getState().closeRightPanel();
                    },
                  },
                )
              }
            />
            {createShared.isError && (
              <p role="alert" className="text-xs text-[var(--destructive)]">
                {t("multiplayer.actionFailed")}
              </p>
            )}
          </>
        )}
      </div>
    </SettingsSection>
  );
}

function admissionError(error: unknown, fallback: string) {
  const code = multiplayerActionError(error);
  if (code === "wrong-password") return "multiplayer.joinPasswordFailed";
  if (code === "identity-changed") return "multiplayer.joinIdentityChanged";
  if (
    code &&
    [
      "invalid-invite",
      "expired-invite",
      "incompatible-version",
      "identity-conflict",
      "rate-limited",
      "room-full",
    ].includes(code)
  )
    return multiplayerGuestErrorLabelKey(code);
  return fallback;
}

function MultiplayerJoin() {
  const { t } = useTranslation();
  const status = useMultiplayerStatus();
  const id = useId();
  const [code, setCode] = useState("");
  const inviteCode = code.trim();
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [persona, setPersona] = useState<MultiplayerPersona>({ name: "", description: "" });
  const [consent, setConsent] = useState(false);
  const preview = useMultiplayerMutation<MultiplayerPreview, MultiplayerPreviewBody>("/multiplayer/preview");
  const join = useMultiplayerMutation<
    MultiplayerGuestSession,
    { inviteCode: string; password: string; displayName: string; persona: MultiplayerPersona; consent: boolean }
  >("/multiplayer/join");
  const reviewed = preview.data && preview.variables?.inviteCode === inviteCode;
  return (
    <div className="space-y-3 border-t border-[var(--border)] pt-3">
      <p className="text-xs leading-relaxed">{t("multiplayer.joinHelp")}</p>
      <label htmlFor={`${id}-invite`} className="block text-xs font-medium">
        {t("multiplayer.inviteCode")}
      </label>
      <textarea
        id={`${id}-invite`}
        rows={3}
        maxLength={4096}
        spellCheck={false}
        autoCapitalize="off"
        disabled={join.isPending}
        value={code}
        onChange={(event) => {
          setCode(event.target.value);
          if (event.target.value.trim() === inviteCode) return;
          // Changing the destination invalidates both the host review and its room password.
          preview.reset();
          join.reset();
          setPassword("");
          setConsent(false);
        }}
        className={MULTIPLAYER_INPUT_CLASS}
      />
      <button
        type="button"
        className={MULTIPLAYER_BUTTON_CLASS}
        disabled={!inviteCode || preview.isPending || join.isPending}
        onClick={() => preview.mutate({ inviteCode })}
      >
        {t("multiplayer.reviewInvite")}
      </button>
      {preview.isError && (
        <p role="alert" className="text-xs text-[var(--destructive)]">
          {t(admissionError(preview.error, "multiplayer.inviteFailed"))}
        </p>
      )}
      {reviewed && (
        <>
          <div className="space-y-1 break-words text-xs">
            <p className="font-semibold">
              {preview.data.name} · {t(`multiplayer.guest.modes.${preview.data.mode}`)}
            </p>
            <p>
              {t("multiplayer.host.inviteExpires", {
                time: new Date(preview.data.expiresAt).toLocaleString(uiLocale()),
              })}
            </p>
            <p>{t("multiplayer.fingerprint")}</p>
            <p className="break-all font-mono">{preview.data.fingerprint}</p>
            <p>{t("multiplayer.verifyHost")}</p>
          </div>
          <MultiplayerPasswordField value={password} onChange={setPassword} />
          <label htmlFor={`${id}-display`} className="block text-xs font-medium">
            {t("multiplayer.displayName")}
          </label>
          <input
            id={`${id}-display`}
            maxLength={80}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className={MULTIPLAYER_INPUT_CLASS}
          />
          <MultiplayerPersonaFields value={persona} onChange={setPersona} game={preview.data.mode === "game"} />
          <label className="flex items-start gap-2 text-xs leading-relaxed">
            <Checkbox className="mt-0.5" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
            {t("multiplayer.joinConsent")}
          </label>
          <SettingsPrimaryButton
            className="w-full"
            disabled={
              join.isPending ||
              !consent ||
              !multiplayerJoinBodySchema.shape.password.safeParse(password).success ||
              !displayName.trim() ||
              !persona.name.trim()
            }
            onClick={() =>
              join.mutate(
                {
                  inviteCode,
                  password,
                  displayName,
                  persona:
                    preview.data.mode === "game" ? persona : { name: persona.name, description: persona.description },
                  consent,
                },
                {
                  onSuccess: (session) => {
                    setPassword("");
                    useChatStore.getState().setActiveChatId(session.localChatId);
                    useUIStore.getState().closeRightPanel();
                  },
                },
              )
            }
          >
            <LogIn size="0.8125rem" />
            {t("multiplayer.requestJoin")}
          </SettingsPrimaryButton>
          {join.isError && (
            <p role="alert" className="text-xs text-[var(--destructive)]">
              {t(
                multiplayerActionError(join.error) === "busy" && (status.data?.joined || status.data?.hosting)
                  ? "multiplayer.leaveCurrentFirst"
                  : admissionError(join.error, "multiplayer.joinFailed"),
              )}
            </p>
          )}
        </>
      )}
    </div>
  );
}
