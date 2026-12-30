import { createContext, useContext, useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Bell, Play, Trash2, Upload, Volume2 } from "lucide-react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { useUIStore } from "../../../stores/ui.store";
import { ANDROID_BRIDGE_READY_EVENT } from "../../../lib/android-bridge";
import {
  getLocalNotificationPermission,
  getNativeNotificationPermission,
  hasNativeNotificationBridge,
  requestLocalNotificationPermission,
  requestNativeNotificationPermission,
  type LocalNotificationPermission,
  type NativeNotificationPermission,
} from "../../../lib/local-notifications";
import { RUNS_ON_PHONE } from "../../../lib/build-flags";
import { isInPhoneApp } from "../../../lib/phone-app";
import { hasSetting } from "../../../lib/settings-registry";
import { playNotificationPing, setCustomNotificationSoundUrl } from "../../../lib/notification-sound";
import {
  describeCustomSoundError,
  useCustomNotificationSoundStatus,
  useRemoveCustomNotificationSound,
  useUploadCustomNotificationSound,
} from "../../../hooks/use-custom-notification-sound";
import { cn } from "../../../lib/utils";
import { localizeStringNode, useLocalizedUiText } from "../../../localization/use-localized-ui-text";
import { HelpTooltip } from "../../ui/HelpTooltip";
import { Spinner } from "../../ui/Spinner";
import { Switch } from "../../ui/Switch";
import { Checkbox } from "../../ui/Checkbox";
import { Button, type ButtonProps } from "../../ui/Button";

/**
 * Secondary: buttons in a row, a header, next to a field or on a list item; also toggle and segmented items
 * (aria-pressed). `variant="primary"` is the main action inside a dense row of them, `variant="danger"` a delete.
 */
export function SettingsButton({ className, ...props }: Omit<ButtonProps, "size">) {
  return <Button size="small" className={cn("text-[0.6875rem]", className)} {...props} />;
}

/**
 * Primary: a section's or sub-form's one main action. Prefer `className="w-full"`: its own line, with a leading
 * 0.8125rem icon.
 */
export function SettingsPrimaryButton({ className, ...props }: Omit<ButtonProps, "variant" | "size">) {
  return <Button variant="primary" className={cn("text-xs", className)} {...props} />;
}

// A square icon-only button is `IconButton size="icon"` with a 0.75rem icon (`variant="danger"` to delete), and a
// one-of-N choice card is `Button variant="card"` with `text-xs`.
// The next four class lists draw the same looks on a link, a label or another component's trigger, which cannot be one
// of these buttons; scripts/regressions/ui/shared-controls.regression.ts keeps them in step.
export const SETTINGS_BUTTON_CLASS = "mari-chrome-control mari-chrome-control--small text-[0.6875rem]";
const SETTINGS_PRIMARY_BUTTON_CLASS = "mari-chrome-control mari-chrome-control--primary text-xs";
/** SettingsPrimaryButton with `className="w-full"`. */
export const SETTINGS_PRIMARY_FULL_BUTTON_CLASS = `${SETTINGS_PRIMARY_BUTTON_CLASS} w-full`;
/** `IconButton size="icon"`'s classes. */
export const SETTINGS_ICON_BUTTON_CLASS = "mari-chrome-control mari-chrome-control--small mari-chrome-control--icon";
/** A small label with its field under it (Push notifications, Access). */
export const SETTINGS_FIELD_LABEL_CLASS =
  "flex flex-col gap-1 text-[0.625rem] font-semibold text-[var(--muted-foreground)]";
/** The text field inside SETTINGS_FIELD_LABEL_CLASS. */
export const SETTINGS_FIELD_INPUT_CLASS =
  "w-full min-w-0 rounded-lg bg-[var(--background)] px-3 py-2 text-xs font-normal text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]";
/** A short note under a setting or a field. */
export const SETTINGS_HINT_CLASS = "text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]";
/**
 * A full-width chrome field at body size (the voice cards: Text to Speech, Speech to Text): `Input` with this class.
 */
export const SETTINGS_CHROME_INPUT_CLASS = "w-full px-3 py-2.5 text-sm placeholder:text-[var(--muted-foreground)]";
/** The same field's classes for a control that is not an `Input`, such as `Select` or `DraftNumberInput`. */
export const SETTINGS_CHROME_FIELD_CLASS = `mari-chrome-field ${SETTINGS_CHROME_INPUT_CLASS}`;

/** Focus changes visibility only: existing controls and their draft state stay mounted. */
export const SettingsFocusContext = createContext<string | null>(null);

export function useSettingsTopicHidden(anchorId?: string) {
  const focused = useContext(SettingsFocusContext);
  if (!anchorId?.startsWith("settings-section-")) return false;
  const section = anchorId.replace("settings-section-", "");
  // External extensions share the existing Personal Extensions destination.
  const topic = section === "external-extensions" ? "personal-extensions" : section;
  return !!(focused && topic && topic !== focused);
}

export function SettingsTopic({
  sectionId,
  className,
  children,
}: {
  sectionId: string;
  className?: string;
  children: ReactNode;
}) {
  const id = `settings-section-${sectionId}`;
  const hidden = useSettingsTopicHidden(id);
  return (
    <div id={id} hidden={hidden} className={className}>
      {children}
    </div>
  );
}

export function SettingsSection({
  title,
  description,
  icon,
  headerAction,
  anchorId,
  children,
  className,
  contentClassName,
  tone = "default",
}: {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  headerAction?: ReactNode;
  anchorId?: string;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  tone?: "default" | "danger";
}) {
  const localize = useLocalizedUiText();
  const localizedDescription = localizeStringNode(description, localize);
  const hidden = useSettingsTopicHidden(anchorId);
  const focused = useContext(SettingsFocusContext);
  const repeatedTitle = !!focused && anchorId === `settings-section-${focused}`;
  const showHeader = !repeatedTitle || !!(localizedDescription || headerAction);

  return (
    <section
      id={anchorId}
      hidden={hidden}
      data-settings-section
      aria-label={repeatedTitle ? localize(title) : undefined}
      className={cn("mari-settings-section", tone === "danger" && "mari-settings-section--danger", className)}
    >
      {showHeader && (
        <div className={cn("flex gap-2 px-3 py-2.5", localizedDescription ? "items-start" : "items-center")}>
          {!repeatedTitle && icon && (
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-md ring-1",
                !!localizedDescription && "mt-0.5",
                tone === "danger"
                  ? "bg-[var(--destructive)]/10 text-[var(--destructive)] ring-[var(--destructive)]/25"
                  : "bg-[var(--secondary)]/70 text-[var(--marinara-chat-chrome-button-text-active)] ring-[var(--border)]",
              )}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            {!repeatedTitle && (
              <div
                className={cn(
                  "text-[0.6875rem] font-semibold uppercase tracking-wide",
                  !!localizedDescription && "inline-flex items-center gap-1",
                  tone === "danger" ? "text-[var(--destructive)]" : "text-[var(--marinara-chat-chrome-panel-title)]",
                )}
              >
                {localize(title)}
              </div>
            )}
            {localizedDescription && (
              <div
                className={cn(
                  "text-[0.625rem] leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]",
                  !repeatedTitle && "mt-1",
                )}
              >
                {localizedDescription}
              </div>
            )}
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>
      )}
      <div className={cn("mari-edit mari-settings-section__content px-3 py-2.5", contentClassName)}>{children}</div>
    </section>
  );
}

export function ConversationSoundSetting() {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const convoNotificationSound = useUIStore((s) => s.convoNotificationSound);
  const setConvoNotificationSound = useUIStore((s) => s.setConvoNotificationSound);
  const rpNotificationSound = useUIStore((s) => s.rpNotificationSound);
  const setRpNotificationSound = useUIStore((s) => s.setRpNotificationSound);
  const gameNotificationSound = useUIStore((s) => s.gameNotificationSound);
  const setGameNotificationSound = useUIStore((s) => s.setGameNotificationSound);
  const notificationSoundsOnlyWhenUnfocused = useUIStore((s) => s.notificationSoundsOnlyWhenUnfocused);
  const setNotificationSoundsOnlyWhenUnfocused = useUIStore((s) => s.setNotificationSoundsOnlyWhenUnfocused);
  const conversationBrowserNotifications = useUIStore((s) => s.conversationBrowserNotifications);
  const setConversationBrowserNotifications = useUIStore((s) => s.setConversationBrowserNotifications);
  const conversationMobileNotifications = useUIStore((s) => s.conversationMobileNotifications);
  const setConversationMobileNotifications = useUIStore((s) => s.setConversationMobileNotifications);
  const generationBrowserNotifications = useUIStore((s) => s.generationBrowserNotifications);
  const setGenerationBrowserNotifications = useUIStore((s) => s.setGenerationBrowserNotifications);
  const generationMobileNotifications = useUIStore((s) => s.generationMobileNotifications);
  const setGenerationMobileNotifications = useUIStore((s) => s.setGenerationMobileNotifications);
  const notificationsWhenFocused = useUIStore((s) => s.notificationsWhenFocused);
  const setNotificationsWhenFocused = useUIStore((s) => s.setNotificationsWhenFocused);
  const [browserPermission, setBrowserPermission] = useState<LocalNotificationPermission>("default");
  const [nativeNotificationsAvailable, setNativeNotificationsAvailable] = useState(hasNativeNotificationBridge);
  const [nativePermission, setNativePermission] = useState<NativeNotificationPermission>(() =>
    getNativeNotificationPermission(),
  );
  const inPhoneApp = isInPhoneApp();
  const hasBrowserColumn = hasSetting("browser-background-notifications");
  // The last column is the phone app's own on either phone, and the Termux app's everywhere else.
  const native = inPhoneApp
    ? {
        column: localizeUi("settings.notifications.thisApp"),
        automatic: localizeUi("settings.notifications.automaticReplies.title"),
        automaticOn: localizeUi("settings.notifications.thisApp.autonomousEnabled"),
        completion: localizeUi("settings.notifications.completion.title"),
        completionOn: localizeUi("settings.notifications.thisApp.generationEnabled"),
        unavailable: localizeUi("settings.notifications.thisApp.updateRequired"),
        refused: localizeUi("settings.notifications.thisApp.blocked"),
        failed: localizeUi("settings.notifications.thisApp.askFailed"),
      }
    : {
        column: localizeUi("settings.notifications.android"),
        automatic: localizeUi("settings.search.mobileBackgroundNotifications.label"),
        automaticOn: localizeUi("settings.notifications.androidAutonomousEnabled"),
        completion: localizeUi("settings.search.mobileGenerationNotifications.label"),
        completionOn: localizeUi("settings.notifications.androidGenerationEnabled"),
        unavailable: localizeUi("ui.panels.conversationsoundsetting.mobileNotificationsRequireTheMarinaraAndroidApp"),
        refused: localizeUi("ui.panels.conversationsoundsetting.androidNotificationPermissionWasNotGranted"),
        failed: localizeUi("ui.panels.conversationsoundsetting.androidNotificationPermissionCouldNotBeRequested"),
      };
  const nativeHelp = !inPhoneApp
    ? !nativeNotificationsAvailable && localizeUi("settings.notifications.android.help")
    : !nativeNotificationsAvailable
      ? native.unavailable
      : nativePermission === "denied"
        ? native.refused
        : RUNS_ON_PHONE
          ? localizeUi("settings.notifications.thisApp.help")
          : localizeUi("settings.notifications.thisApp.helpOtherDevice");
  const browserNotificationHelp =
    browserPermission === "insecure"
      ? localizeUi("ui.panels.conversationsoundsetting.browserNeedsHttps")
      : browserPermission === "denied"
        ? localizeUi("ui.panels.conversationsoundsetting.browserNotificationsAreBlockedResetThisSiteSNotification")
        : browserPermission === "unsupported"
          ? localizeUi("ui.panels.conversationsoundsetting.browserNotificationsAreNotAvailableInThisEnvironment")
          : undefined;

  useEffect(() => {
    let cancelled = false;
    void getLocalNotificationPermission().then((permission) => {
      if (!cancelled) setBrowserPermission(permission);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const refreshBridge = () => {
      setNativeNotificationsAvailable(hasNativeNotificationBridge());
      setNativePermission(getNativeNotificationPermission());
    };
    window.addEventListener(ANDROID_BRIDGE_READY_EVENT, refreshBridge);
    refreshBridge();
    return () => window.removeEventListener(ANDROID_BRIDGE_READY_EVENT, refreshBridge);
  }, []);

  useEffect(() => {
    if (!nativeNotificationsAvailable) return;
    const refreshPermission = () => setNativePermission(getNativeNotificationPermission());
    window.addEventListener("focus", refreshPermission);
    document.addEventListener("visibilitychange", refreshPermission);
    return () => {
      window.removeEventListener("focus", refreshPermission);
      document.removeEventListener("visibilitychange", refreshPermission);
    };
  }, [nativeNotificationsAvailable]);

  const handleBrowserNotificationToggle = (
    enabled: boolean,
    setPreference: (value: boolean) => void,
    successMessage: string,
  ) => {
    if (!enabled) {
      setPreference(false);
      return;
    }

    void requestLocalNotificationPermission().then((permission) => {
      setBrowserPermission(permission);
      if (permission === "granted") {
        setPreference(true);
        toast.success(successMessage);
        return;
      }
      setPreference(false);
      toast.error(
        permission === "insecure"
          ? localizeUi(
              "ui.panels.conversationsoundsetting.browserNotificationsRequireHttpsOrLocalhostOpenMarinaraThrough",
            )
          : permission === "unsupported"
            ? localizeUi("ui.panels.conversationsoundsetting.browserNotificationsAreNotAvailableInThisEnvironment")
            : permission === "denied"
              ? localizeUi(
                  "ui.panels.conversationsoundsetting.browserNotificationsAreBlockedResetThisSiteSNotification",
                )
              : localizeUi("ui.panels.conversationsoundsetting.browserNotificationPermissionWasNotGranted"),
      );
    });
  };

  const handleMobileNotificationToggle = (
    enabled: boolean,
    setPreference: (value: boolean) => void,
    successMessage: string,
  ) => {
    if (!enabled) {
      setPreference(false);
      return;
    }
    void requestNativeNotificationPermission()
      .then((permission) => {
        setNativePermission(permission);
        if (permission === "granted") {
          setPreference(true);
          toast.success(successMessage);
          return;
        }
        setPreference(false);
        toast.error(permission === "unsupported" ? native.unavailable : native.refused);
      })
      .catch(() => {
        setPreference(false);
        toast.error(native.failed);
      });
  };

  return (
    <div className="divide-y divide-[var(--mari-divider)]">
      <div role="group" aria-labelledby="settings-reply-sounds-title" className="pb-3">
        <div className="mb-2 flex items-center gap-1.5">
          <Volume2 size="0.75rem" className="text-[var(--muted-foreground)]" />
          <span id="settings-reply-sounds-title" className="text-xs font-medium">
            {localizeUi("settings.notifications.sounds.title")}
          </span>
          <HelpTooltip text={localizeUi("settings.notifications.sounds.description")} />
        </div>
        <div className="divide-y divide-[var(--mari-divider)] [&>div]:py-2">
          <ToggleSetting
            anchorId="settings-control-notification-unfocused-only"
            label={localizeUi("settings.notifications.whenFocused")}
            checked={!notificationSoundsOnlyWhenUnfocused}
            onChange={(enabled) => setNotificationSoundsOnlyWhenUnfocused(!enabled)}
            help={localizeUi("settings.notifications.whenFocused.help")}
          />
          <ToggleSetting
            anchorId="settings-control-notification-conversation-sound"
            label={localizeUi("settings.notifications.conversationMode")}
            checked={convoNotificationSound}
            onChange={(v) => {
              setConvoNotificationSound(v);
              if (v) playNotificationPing();
            }}
          />
          <ToggleSetting
            anchorId="settings-control-notification-roleplay-sound"
            label={localizeUi("settings.notifications.roleplayMode")}
            checked={rpNotificationSound}
            onChange={(v) => {
              setRpNotificationSound(v);
              if (v) playNotificationPing();
            }}
          />
          <ToggleSetting
            anchorId="settings-control-notification-game-sound"
            label={localizeUi("settings.notifications.gameMode")}
            checked={gameNotificationSound}
            onChange={(v) => {
              setGameNotificationSound(v);
              if (v) playNotificationPing();
            }}
          />
          <CustomNotificationSoundSetting />
        </div>
      </div>
      <div role="group" aria-labelledby="settings-system-notifications-title" className="pt-3">
        <div className="mb-2 flex items-center gap-1.5">
          <Bell size="0.75rem" className="text-[var(--muted-foreground)]" />
          <span id="settings-system-notifications-title" className="text-xs font-medium">
            {localizeUi("settings.notifications.system.title")}
          </span>
        </div>
        {hasSetting("notifications-when-focused") && (
          <SettingsSwitch
            anchorId="settings-control-notifications-when-focused"
            label={localizeUi("settings.notifications.showWhenFocused")}
            checked={notificationsWhenFocused}
            onChange={setNotificationsWhenFocused}
            help={localizeUi("settings.notifications.showWhenFocused.help")}
            labelPosition="start"
            labelClassName="text-xs"
            className="justify-between px-0 py-1.5"
          />
        )}
        <table className="mt-3 w-full table-fixed text-xs">
          <caption className="sr-only">{localizeUi("settings.notifications.system.title")}</caption>
          <thead>
            <tr>
              <th scope="col" className="pb-2 text-left font-medium">
                {localizeUi("settings.notifications.events.label")}
              </th>
              {hasBrowserColumn && (
                <th scope="col" className="w-16 pb-2 text-center font-medium">
                  <span className="inline-flex flex-wrap items-center justify-center gap-1">
                    <span>{localizeUi("settings.notifications.browser")}</span>
                    {browserNotificationHelp && <HelpTooltip text={localize(browserNotificationHelp)} />}
                  </span>
                </th>
              )}
              <th scope="col" className="w-16 pb-2 text-center font-medium">
                <span className="inline-flex flex-wrap items-center justify-center gap-1">
                  <span>{native.column}</span>
                  {nativeHelp && <HelpTooltip text={nativeHelp} />}
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--mari-divider)]">
            <tr>
              <th scope="row" className="py-2 text-left font-normal">
                <span className="flex items-center gap-1">
                  <span className="min-w-0 break-words">{localizeUi("settings.notifications.events.automatic")}</span>
                  <HelpTooltip text={localizeUi("settings.notifications.automaticReplies.help")} />
                </span>
              </th>
              {hasBrowserColumn && (
                <td>
                  <SettingsSwitch
                    anchorId="settings-control-browser-background-notifications"
                    ariaLabel={localizeUi("settings.search.browserBackgroundNotifications.label")}
                    checked={conversationBrowserNotifications && browserPermission === "granted"}
                    onChange={(enabled) =>
                      handleBrowserNotificationToggle(
                        enabled,
                        setConversationBrowserNotifications,
                        localizeUi("ui.panels.conversationsoundsetting.browserOnForAutonomousMessages"),
                      )
                    }
                    className="min-h-11 justify-center p-0"
                    switchClassName="relative after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']"
                  />
                </td>
              )}
              <td>
                <SettingsSwitch
                  anchorId="settings-control-mobile-background-notifications"
                  ariaLabel={native.automatic}
                  checked={conversationMobileNotifications && nativePermission === "granted"}
                  onChange={(enabled) =>
                    handleMobileNotificationToggle(enabled, setConversationMobileNotifications, native.automaticOn)
                  }
                  disabled={!nativeNotificationsAvailable}
                  className="min-h-11 justify-center p-0"
                  switchClassName="relative after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']"
                />
              </td>
            </tr>
            <tr>
              <th scope="row" className="py-2 text-left font-normal">
                <span className="flex items-center gap-1">
                  <span className="min-w-0 break-words">{localizeUi("settings.notifications.events.requested")}</span>
                  <HelpTooltip text={localizeUi("settings.help.generationCompletionNotifications")} />
                </span>
              </th>
              {hasBrowserColumn && (
                <td>
                  <SettingsSwitch
                    anchorId="settings-control-browser-generation-notifications"
                    ariaLabel={localizeUi("settings.search.browserGenerationNotifications.label")}
                    checked={generationBrowserNotifications && browserPermission === "granted"}
                    onChange={(enabled) =>
                      handleBrowserNotificationToggle(
                        enabled,
                        setGenerationBrowserNotifications,
                        localizeUi("ui.panels.conversationsoundsetting.browserOnForGenerations"),
                      )
                    }
                    className="min-h-11 justify-center p-0"
                    switchClassName="relative after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']"
                  />
                </td>
              )}
              <td>
                <SettingsSwitch
                  anchorId="settings-control-mobile-generation-notifications"
                  ariaLabel={native.completion}
                  checked={generationMobileNotifications && nativePermission === "granted"}
                  onChange={(enabled) =>
                    handleMobileNotificationToggle(enabled, setGenerationMobileNotifications, native.completionOn)
                  }
                  disabled={!nativeNotificationsAvailable}
                  className="min-h-11 justify-center p-0"
                  switchClassName="relative after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

const MAX_CUSTOM_NOTIFICATION_SOUND_BYTES = 10 * 1024 * 1024;

function CustomNotificationSoundSetting() {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: status, isLoading } = useCustomNotificationSoundStatus();
  const uploadSound = useUploadCustomNotificationSound();
  const removeSound = useRemoveCustomNotificationSound();
  const isBusy = uploadSound.isPending || removeSound.isPending;

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_CUSTOM_NOTIFICATION_SOUND_BYTES) {
      toast.error(t("settings.notifications.customSound.toasts.tooLarge"));
      return;
    }
    try {
      const status = await uploadSound.mutateAsync(file);
      // Prime the playback state directly — App's sync effect only runs after
      // the next render, and the preview below must already use the new sound.
      setCustomNotificationSoundUrl(status.url);
      toast.success(t("settings.notifications.customSound.toasts.uploaded"));
      playNotificationPing();
    } catch (error) {
      toast.error(describeCustomSoundError(t("settings.notifications.customSound.toasts.uploadFailed"), error, t));
    }
  };

  const handleRemove = async () => {
    try {
      await removeSound.mutateAsync();
      setCustomNotificationSoundUrl(null);
      toast.success(t("settings.notifications.customSound.toasts.removed"));
    } catch (error) {
      toast.error(describeCustomSoundError(t("settings.notifications.customSound.toasts.removeFailed"), error, t));
    }
  };

  return (
    <div className="rounded-lg bg-[var(--secondary)]/35 p-2.5 ring-1 ring-[var(--border)]/70">
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,video/mp4,.mp3,.wav,.ogg,.oga,.m4a,.mp4,.webm"
        onChange={handleUpload}
        className="sr-only"
        aria-label={t("settings.notifications.customSound.actions.choose")}
      />
      <div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[0.6875rem] font-medium">
              <span className="min-w-0">{t("settings.notifications.customSound.label")}</span>
              <HelpTooltip text={t("settings.notifications.customSound.help")} />
            </span>
            <span className="rounded-full bg-[var(--background)] px-1.5 py-0.5 text-[0.5625rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
              {isLoading
                ? t("settings.notifications.customSound.status.loading")
                : status?.configured
                  ? t("settings.notifications.customSound.status.custom")
                  : t("settings.notifications.customSound.status.default")}
            </span>
          </div>
          <p className="mt-0.5 text-[0.5625rem] text-[var(--muted-foreground)]/80">
            {t("settings.notifications.customSound.formats")}
          </p>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <SettingsButton onClick={() => playNotificationPing()} disabled={isLoading}>
            <Play size="0.75rem" />
            {t("settings.notifications.customSound.actions.preview")}
          </SettingsButton>
          <SettingsButton onClick={() => inputRef.current?.click()} disabled={isBusy}>
            {uploadSound.isPending ? <Spinner size="sm" /> : <Upload size="0.75rem" />}
            {status?.configured
              ? t("settings.notifications.customSound.actions.replace")
              : t("settings.notifications.customSound.actions.choose")}
          </SettingsButton>
          {status?.configured && (
            <SettingsButton onClick={() => void handleRemove()} disabled={isBusy} variant="danger">
              {removeSound.isPending ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
              {t("settings.notifications.customSound.actions.remove")}
            </SettingsButton>
          )}
        </div>
      </div>
    </div>
  );
}

export function ToggleSetting({
  label,
  checked,
  onChange,
  help,
  description,
  endAction,
  disabled = false,
  describedBy,
  anchorId,
  switchClassName,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  help?: ReactNode;
  description?: ReactNode;
  endAction?: ReactNode;
  disabled?: boolean;
  /** The id of a note beside the setting that a screen reader reads with the switch. */
  describedBy?: string;
  anchorId?: string;
  switchClassName?: string;
}) {
  return (
    <SettingsSwitch
      anchorId={anchorId}
      label={label}
      checked={checked}
      onChange={onChange}
      help={help}
      description={description}
      disabled={disabled}
      describedBy={describedBy}
      labelPosition="start"
      className="justify-between gap-3 p-1.5"
      labelClassName="text-xs"
      switchClassName={switchClassName}
      endAction={endAction}
    />
  );
}

export function SettingsCheckbox({
  label,
  checked,
  onChange,
  help,
  description,
  disabled = false,
  tone = "default",
  align = "start",
  anchorId,
  className,
  labelClassName,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  help?: string;
  description?: ReactNode;
  disabled?: boolean;
  tone?: "default" | "danger";
  align?: "start" | "between";
  anchorId?: string;
  className?: string;
  labelClassName?: string;
}) {
  const localize = useLocalizedUiText();
  const localizedLabel = localizeStringNode(label, localize);
  const localizedDescription = localizeStringNode(description, localize);
  const input = (
    <Checkbox
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className={cn(
        "h-3.5 w-3.5 shrink-0 rounded border-[var(--border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        tone === "danger" ? "accent-[var(--destructive)]" : "accent-[var(--primary)]",
        align === "start" && "mt-0.5",
      )}
    />
  );
  const text = (
    <span className={cn("min-w-0 text-xs", labelClassName)}>
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <span className="min-w-0">{localizedLabel}</span>
        {align !== "between" && help && (
          <span onClick={(e) => e.preventDefault()}>
            <HelpTooltip text={localize(help)} />
          </span>
        )}
      </span>
      {localizedDescription && (
        <span className="mt-0.5 block text-[0.625rem] leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
          {localizedDescription}
        </span>
      )}
    </span>
  );
  const inputCluster = (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {align === "between" && help && (
        <span onClick={(e) => e.preventDefault()}>
          <HelpTooltip text={localize(help)} />
        </span>
      )}
      {input}
    </span>
  );

  return (
    <label
      id={anchorId}
      className={cn(
        "flex scroll-mt-3 cursor-pointer rounded-lg transition-colors hover:bg-[var(--accent)]/50",
        align === "between" ? "items-center justify-between gap-3 p-1.5" : "items-start gap-2.5 p-1.5",
        disabled && "cursor-not-allowed opacity-60 hover:bg-transparent",
        className,
      )}
    >
      {align === "between" ? (
        <>
          {text}
          {inputCluster}
        </>
      ) : (
        <>
          {input}
          {text}
        </>
      )}
    </label>
  );
}

type SettingsSwitchAccessibleLabel = { label: ReactNode; ariaLabel?: never } | { label?: undefined; ariaLabel: string };

export function SettingsSwitchTrack({ checked, className }: { checked: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-settings-switch-track
      className={cn(
        "inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
        checked ? "bg-[var(--primary)]/70 mari-accent-animated" : "bg-[var(--border)]",
        className,
      )}
    >
      <span
        data-settings-switch-thumb
        className={cn(
          "pointer-events-none block h-4 w-4 shrink-0 rounded-full bg-[var(--background)] shadow-sm ring-1 ring-[var(--border)] transition-transform",
          checked && "translate-x-4",
        )}
      />
    </span>
  );
}

type SettingsSwitchProps = SettingsSwitchAccessibleLabel & {
  checked: boolean;
  onChange: (v: boolean) => void;
  title?: string;
  description?: ReactNode;
  help?: ReactNode;
  helpPosition?: "control" | "label";
  endAction?: ReactNode;
  disabled?: boolean;
  describedBy?: string;
  labelPosition?: "start" | "end";
  anchorId?: string;
  className?: string;
  labelClassName?: string;
  /** Appended last so callers can intentionally override checked-track visuals. */
  switchClassName?: string;
};

export function SettingsSwitch({
  label,
  checked,
  onChange,
  ariaLabel,
  title,
  description,
  help,
  helpPosition = "control",
  endAction,
  disabled = false,
  describedBy,
  labelPosition = "end",
  anchorId,
  className,
  labelClassName,
  switchClassName,
}: SettingsSwitchProps) {
  const inputId = useId();
  const localize = useLocalizedUiText();
  const localizedLabel = localizeStringNode(label, localize);
  const localizedDescription = localizeStringNode(description, localize);
  const localizedTitle = title ? localize(title) : undefined;
  const switchControl = (
    <Switch
      id={inputId}
      checked={checked}
      onCheckedChange={onChange}
      disabled={disabled}
      title={localizedTitle}
      aria-label={!label && ariaLabel ? localize(ariaLabel) : undefined}
      aria-describedby={describedBy}
      className={switchClassName}
    />
  );
  const switchCluster = (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {help && helpPosition === "control" && <HelpTooltip text={localizeStringNode(help, localize)} />}
      {switchControl}
      {endAction}
    </span>
  );
  const text = localizedLabel ? (
    <span className={cn("min-w-0 text-sm", labelClassName)}>
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <label htmlFor={inputId} className={cn("min-w-0", disabled ? "cursor-not-allowed" : "cursor-pointer")}>
          {localizedLabel}
        </label>
        {help && helpPosition === "label" && <HelpTooltip text={localizeStringNode(help, localize)} />}
      </span>
      {localizedDescription && (
        <label
          htmlFor={inputId}
          className={cn(
            "mt-0.5 block text-[0.625rem] leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]",
            disabled ? "cursor-not-allowed" : "cursor-pointer",
          )}
        >
          {localizedDescription}
        </label>
      )}
    </span>
  ) : null;

  return (
    <div
      id={anchorId}
      title={localizedTitle}
      className={cn(
        "flex scroll-mt-3 items-center gap-3 rounded-xl p-2 transition-colors hover:bg-[var(--accent)]/50",
        disabled && "cursor-not-allowed opacity-60 hover:bg-transparent",
        className,
      )}
    >
      {labelPosition === "start" && text}
      {switchCluster}
      {labelPosition === "end" && text}
    </div>
  );
}
