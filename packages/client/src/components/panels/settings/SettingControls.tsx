import { createContext, useContext, useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Bell, BellRing, Play, Trash2, Upload, Volume2 } from "lucide-react";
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
import { useOverhaulLook } from "../../../stores/overhaul.store";
import { Spinner } from "../../ui/Spinner";
import { Checkbox } from "../../ui/Checkbox";
import { Switch } from "../../ui/Switch";
import { Select } from "../../ui/Select";
import { OvSeg } from "../../overhaul/LoreEntryParts";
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
/** SettingsPrimaryButton's classes. */
export const SETTINGS_PRIMARY_BUTTON_CLASS = "mari-chrome-control mari-chrome-control--primary text-xs";
/** SettingsPrimaryButton with `className="w-full"`. */
export const SETTINGS_PRIMARY_FULL_BUTTON_CLASS = `${SETTINGS_PRIMARY_BUTTON_CLASS} w-full`;
/** Primary emphasis at secondary size, for the main action inside a dense row of secondary buttons. */
export const SETTINGS_COMPACT_PRIMARY_BUTTON_CLASS =
  "mari-chrome-control mari-chrome-control--primary mari-chrome-control--small text-[0.6875rem]";
/** `IconButton size="icon"`'s classes. */
export const SETTINGS_ICON_BUTTON_CLASS = "mari-chrome-control mari-chrome-control--small mari-chrome-control--icon";
/** One-of-N choice card (title, description, optional preview); selected look comes from aria-pressed. */
export const SETTINGS_CHOICE_CARD_CLASS = "mari-chrome-control mari-chrome-control--card text-xs";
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

export function SettingsIntro({ children }: { children: ReactNode }) {
  const localize = useLocalizedUiText();
  return (
    <p className="text-xs leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
      {localizeStringNode(children, localize)}
    </p>
  );
}

/**
 * The section anchors (`settings-section-<id>`) a page shows. The new layout's Settings tabs mount a whole classic
 * group (General, Advanced...) and used to hide the other sections with CSS, which still mounted them and ran their
 * requests (Settings > Chatting fetched backups, multiplayer and access status on every visit). A section outside
 * this set now renders nothing. Null (the classic layout) shows every section.
 */
export const SettingsVisibleSectionsContext = createContext<ReadonlySet<string> | null>(null);

export function SettingsSection({
  title,
  description,
  help,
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
  help?: string;
  icon?: ReactNode;
  headerAction?: ReactNode;
  anchorId?: string;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  tone?: "default" | "danger";
}) {
  const localize = useLocalizedUiText();
  const visibleSections = useContext(SettingsVisibleSectionsContext);
  if (visibleSections && anchorId?.startsWith("settings-section-") && !visibleSections.has(anchorId)) return null;
  const localizedDescription = localizeStringNode(description, localize);

  return (
    <section
      id={anchorId}
      className={cn(
        "overflow-hidden rounded-lg border bg-[var(--background)]/35 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--foreground)_8%,transparent)]",
        tone === "danger" ? "border-[var(--destructive)]/30 bg-[var(--destructive)]/5" : "border-[var(--border)]/70",
        className,
      )}
    >
      <div className="flex items-start gap-2 px-3 py-2.5">
        {icon && (
          <span
            className={cn(
              "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md ring-1",
              tone === "danger"
                ? "bg-[var(--destructive)]/10 text-[var(--destructive)] ring-[var(--destructive)]/25"
                : "bg-[var(--secondary)]/70 text-[var(--marinara-chat-chrome-button-text-active)] ring-[var(--border)]",
            )}
          >
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          {/* A heading, so a screen reader's heading list (VoiceOver rotor, NVDA "H") can jump between sections. */}
          <h2
            className={cn(
              "inline-flex items-center gap-1 text-xs font-semibold",
              tone === "danger" ? "text-[var(--destructive)]" : "text-[var(--marinara-chat-chrome-panel-title)]",
            )}
          >
            {localize(title)}
            {help && <HelpTooltip text={localize(help)} />}
          </h2>
          {localizedDescription && (
            <div className="mt-1 text-[0.625rem] leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
              {localizedDescription}
            </div>
          )}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>
      <div className={cn("border-t border-[var(--border)]/60 px-3 pb-3 pt-2.5", contentClassName)}>{children}</div>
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
  const notificationsWhenFocused = useUIStore((s) => s.notificationsWhenFocused);
  const setNotificationsWhenFocused = useUIStore((s) => s.setNotificationsWhenFocused);
  const setGenerationMobileNotifications = useUIStore((s) => s.setGenerationMobileNotifications);
  const [browserPermission, setBrowserPermission] = useState<LocalNotificationPermission>("default");
  const [nativeNotificationsAvailable, setNativeNotificationsAvailable] = useState(hasNativeNotificationBridge);
  const [nativePermission, setNativePermission] = useState<NativeNotificationPermission>(() =>
    getNativeNotificationPermission(),
  );
  const inPhoneApp = isInPhoneApp();
  const hasBrowserSwitches = hasSetting("browser-background-notifications");
  // The app switches are the phone app's own on either phone, and the Termux app's everywhere else.
  const native = inPhoneApp
    ? {
        label: localizeUi("settings.notifications.thisApp"),
        automaticOn: localizeUi("settings.notifications.thisApp.autonomousEnabled"),
        completionOn: localizeUi("settings.notifications.thisApp.generationEnabled"),
        unavailable: localizeUi("settings.notifications.thisApp.updateRequired"),
        refused: localizeUi("settings.notifications.thisApp.blocked"),
        failed: localizeUi("settings.notifications.thisApp.askFailed"),
      }
    : {
        label: localizeUi("settings.notifications.mobileApp"),
        automaticOn: localizeUi("settings.notifications.androidAutonomousEnabled"),
        completionOn: localizeUi("settings.notifications.androidGenerationEnabled"),
        unavailable: localizeUi("ui.panels.conversationsoundsetting.mobileNotificationsRequireTheMarinaraAndroidApp"),
        refused: localizeUi("ui.panels.conversationsoundsetting.androidNotificationPermissionWasNotGranted"),
        failed: localizeUi("ui.panels.conversationsoundsetting.androidNotificationPermissionCouldNotBeRequested"),
      };
  const nativeHelp = !inPhoneApp
    ? nativeNotificationsAvailable
      ? localizeUi("ui.panels.conversationsoundsetting.usesNativeAndroidNotificationsFromTheInstalledMarinaraApp")
      : localizeUi("ui.panels.conversationsoundsetting.availableInTheUpdatedMarinaraAndroidApkBrowserAnd")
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
          : "Uses your browser's notification permission.";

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
    <div className="flex flex-col gap-2">
      <div className="mt-1 flex items-center gap-1.5">
        <Volume2 size="0.75rem" className="text-[var(--muted-foreground)]" />
        <span className="text-xs font-medium">{localize("Notification sounds")}</span>
        <HelpTooltip
          text={localize("Play a notification ping when you receive a new message while on a different chat.")}
        />
      </div>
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
      <ToggleSetting
        anchorId="settings-control-notification-unfocused-only"
        label={localizeUi("settings.notifications.unfocusedOnly")}
        checked={notificationSoundsOnlyWhenUnfocused}
        onChange={setNotificationSoundsOnlyWhenUnfocused}
      />
      <CustomNotificationSoundSetting />
      <div className="mt-1 flex items-center gap-1.5">
        <Bell size="0.75rem" className="text-[var(--muted-foreground)]" />
        <span className="text-xs font-medium">{localize("Background notifications")}</span>
        <HelpTooltip
          text={localize(
            "Show a private operating-system notification when an autonomous Conversation message arrives while Marinara is not focused. Message content is hidden.",
          )}
        />
      </div>
      {hasBrowserSwitches && (
        <ToggleSetting
          anchorId="settings-control-browser-background-notifications"
          label={localizeUi("settings.notifications.browser")}
          checked={conversationBrowserNotifications && browserPermission === "granted"}
          onChange={(enabled) =>
            handleBrowserNotificationToggle(
              enabled,
              setConversationBrowserNotifications,
              localizeUi("ui.panels.conversationsoundsetting.browserOnForAutonomousMessages"),
            )
          }
          help={browserNotificationHelp}
        />
      )}
      <ToggleSetting
        anchorId="settings-control-mobile-background-notifications"
        label={native.label}
        checked={conversationMobileNotifications && nativePermission === "granted"}
        onChange={(enabled) =>
          handleMobileNotificationToggle(enabled, setConversationMobileNotifications, native.automaticOn)
        }
        disabled={!nativeNotificationsAvailable}
        help={nativeHelp}
      />
      <div className="mt-1 flex items-center gap-1.5">
        <BellRing size="0.75rem" className="text-[var(--muted-foreground)]" />
        <span className="text-xs font-medium">{localize("Generation completion notifications")}</span>
        <HelpTooltip
          text={localize(
            "Show a private operating-system notification when a reply you started manually finishes in Conversation, Roleplay, or Game mode while Marinara is not focused. Message content is hidden.",
          )}
        />
      </div>
      {hasBrowserSwitches && (
        <ToggleSetting
          anchorId="settings-control-browser-generation-notifications"
          label={localizeUi("settings.notifications.browser")}
          checked={generationBrowserNotifications && browserPermission === "granted"}
          onChange={(enabled) =>
            handleBrowserNotificationToggle(
              enabled,
              setGenerationBrowserNotifications,
              localizeUi("ui.panels.conversationsoundsetting.browserOnForGenerations"),
            )
          }
          help={browserNotificationHelp}
        />
      )}
      <ToggleSetting
        anchorId="settings-control-mobile-generation-notifications"
        label={native.label}
        checked={generationMobileNotifications && nativePermission === "granted"}
        onChange={(enabled) =>
          handleMobileNotificationToggle(enabled, setGenerationMobileNotifications, native.completionOn)
        }
        disabled={!nativeNotificationsAvailable}
        help={nativeHelp}
      />
      {hasSetting("notifications-when-focused") && (
        <ToggleSetting
          anchorId="settings-control-notifications-when-focused"
          label={localizeUi("settings.notifications.showWhenFocused")}
          checked={notificationsWhenFocused}
          onChange={setNotificationsWhenFocused}
          help={localizeUi("settings.notifications.showWhenFocused.help")}
        />
      )}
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
            <span className="text-[0.6875rem] font-medium">{t("settings.notifications.customSound.label")}</span>
            <span className="rounded-full bg-[var(--background)] px-1.5 py-0.5 text-[0.5625rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
              {isLoading
                ? t("settings.notifications.customSound.status.loading")
                : status?.configured
                  ? t("settings.notifications.customSound.status.custom")
                  : t("settings.notifications.customSound.status.default")}
            </span>
          </div>
          <p className="mt-1 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
            {t("settings.notifications.customSound.description")}
          </p>
          <p className="mt-0.5 text-[0.5625rem] text-[var(--muted-foreground)]">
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

/** Label text with its ? glued to the last word, so a wrapped label never leaves the ? alone on a line. */
function LabelWithHelp({
  label,
  help,
  wrap,
}: {
  label: ReactNode;
  help: ReactNode;
  wrap: (text: ReactNode) => ReactNode;
}) {
  const text = typeof label === "string" ? label.trimEnd() : null;
  const cut = text ? text.lastIndexOf(" ") : -1;
  if (text === null) {
    return (
      <>
        {wrap(label)}
        {help}
      </>
    );
  }
  if (cut < 0) {
    return (
      <span className="whitespace-nowrap" data-help-label-tail="">
        {wrap(text)}
        {help}
      </span>
    );
  }
  return (
    <>
      {wrap(text.slice(0, cut + 1))}
      <span className="whitespace-nowrap" data-help-label-tail="">
        {wrap(text.slice(cut + 1))}
        {help}
      </span>
    </>
  );
}

export function ToggleSetting({
  label,
  checked,
  onChange,
  help,
  endAction,
  disabled = false,
  describedBy,
  anchorId,
  switchClassName,
  scope,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  help?: string;
  endAction?: ReactNode;
  disabled?: boolean;
  /** The id of a note beside the setting that a screen reader reads with the switch. */
  describedBy?: string;
  anchorId?: string;
  switchClassName?: string;
  scope?: "device";
}) {
  return (
    <SettingsSwitch
      scope={scope}
      anchorId={anchorId}
      label={label}
      checked={checked}
      onChange={onChange}
      help={help}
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

export type SettingsChoiceOption<T extends string> = {
  value: T;
  label: string;
  /** Second line in the dropdown, and the hint under the row while this option is picked. */
  description?: string;
  /** Hover text on a segment (°C -> "Celsius"). */
  title?: string;
};

/**
 * One-of-N setting as a plain row (new layout): label and ? on the left, the control on the right, and the picked
 * option's description as a hint line under it. `seg` (2-3 short options) is a segmented control, `select` (4 or
 * more, or options that need a description) the shared dropdown. Text-only button grids become this row; picture
 * cards (avatar style, Chat widget style) stay cards.
 */
/**
 * A muted "This device only" after a setting's name: the setting stays on this device and does not follow you to
 * your other devices (QC panel 4 #45). Every other setting is saved on the server and is the same everywhere
 * (tester, Dec 5: say which is which).
 */
export function DeviceScopeTag({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      data-settings-scope="device"
      title={t("settings.scope.deviceOnlyHelp")}
      className={cn("shrink-0 text-[0.625rem] font-normal text-[var(--muted-foreground)]", className)}
    >
      · {t("settings.scope.deviceOnly")}
    </span>
  );
}

export function SettingsChoiceRow<T extends string>({
  label,
  help,
  anchorId,
  value,
  options,
  onChange,
  kind = "seg",
  hint,
  disabled = false,
  className,
  scope,
}: {
  label: string;
  help?: string;
  anchorId?: string;
  /** "device": the setting stays on this device; a "This device" tag follows its name. */
  scope?: "device";
  value: T;
  options: readonly SettingsChoiceOption<T>[];
  onChange: (next: T) => void;
  kind?: "seg" | "select";
  /** Line under the row; defaults to the picked option's description. Null hides it. */
  hint?: ReactNode | null;
  disabled?: boolean;
  className?: string;
}) {
  const localize = useLocalizedUiText();
  const labelId = useId();
  const hintId = useId();
  const picked = options.find((option) => option.value === value);
  const hintText = hint === undefined ? picked?.description : hint;
  return (
    <div
      id={anchorId}
      data-settings-choice-row=""
      className={cn("flex scroll-mt-3 flex-col gap-1 p-1.5", disabled && "opacity-60", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <span id={labelId} className="inline-flex min-w-0 items-center gap-1.5 text-xs">
          {localize(label)}
          {help && <HelpTooltip text={localize(help)} />}
          {scope === "device" ? <DeviceScopeTag /> : null}
        </span>
        {kind === "seg" ? (
          <OvSeg
            value={value}
            options={options.map((option) => ({ value: option.value, label: option.label, title: option.title }))}
            onChange={onChange}
            labelledBy={labelId}
            disabled={disabled}
          />
        ) : (
          <span className="w-full min-w-0 max-w-[14rem] sm:w-[14rem]">
            <Select
              value={value}
              options={options.map((option) => ({
                value: option.value,
                label: localize(option.label),
                description: option.description ? localize(option.description) : undefined,
              }))}
              onChange={onChange}
              label={localize(label)}
              disabled={disabled}
              aria-describedby={hintText ? hintId : undefined}
              className="ov-choice-select w-full rounded-lg bg-[var(--secondary)] px-3 py-1.5 text-xs ring-1 ring-[var(--border)]"
            />
          </span>
        )}
      </div>
      {hintText ? (
        <span id={hintId} className="text-[0.625rem] leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
          {typeof hintText === "string" ? localize(hintText) : hintText}
        </span>
      ) : null}
    </div>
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
  const overhaulLook = useOverhaulLook();
  const helpAfterLabel = align !== "between" || overhaulLook;
  const localizedLabel = localizeStringNode(label, localize);
  const localizedDescription = localizeStringNode(description, localize);
  const input = (
    <Checkbox
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className={cn(
        "h-3.5 w-3.5 shrink-0 rounded border-[var(--border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        tone === "danger" && "[--mari-checkbox-on:var(--destructive)]",
        align === "start" && "mt-0.5",
      )}
    />
  );
  const text = (
    <span className={cn("min-w-0 text-xs", labelClassName)}>
      <span className="min-w-0">
        {helpAfterLabel && help ? (
          <LabelWithHelp
            label={localizedLabel}
            wrap={(text) => <span className="min-w-0">{text}</span>}
            help={
              <span onClick={(e) => e.preventDefault()} className="ml-1.5 inline-flex align-[-0.125em]">
                <HelpTooltip text={localize(help)} />
              </span>
            }
          />
        ) : (
          <span className="min-w-0">{localizedLabel}</span>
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
      {!helpAfterLabel && help && (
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
      data-checked={checked ? "" : undefined}
      className={cn(
        "inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
        checked ? "bg-[var(--primary)]/70 mari-accent-animated" : "bg-[var(--ov-switch-off,var(--border))]",
        className,
      )}
    >
      <span
        data-settings-switch-thumb
        className={cn(
          "pointer-events-none block h-4 w-4 shrink-0 rounded-full bg-[var(--background)] shadow-sm ring-1 ring-[var(--ov-switch-off,var(--border))] transition-transform",
          checked && "translate-x-4",
          // Dark off: a near-black knob on the plum track read as a hole (theme nitpick audit DM14).
          !checked && "dark:bg-[color-mix(in_srgb,var(--foreground)_70%,var(--background))]",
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
  help?: string;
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
  /** "device": the setting stays on this device; a "This device" tag follows its name. */
  scope?: "device";
};

export function SettingsSwitch({
  label,
  checked,
  onChange,
  ariaLabel,
  title,
  description,
  help,
  helpPosition: helpPositionProp,
  endAction,
  disabled = false,
  describedBy,
  labelPosition = "end",
  anchorId,
  className,
  labelClassName,
  switchClassName,
  scope,
}: SettingsSwitchProps) {
  const inputId = useId();
  const localize = useLocalizedUiText();
  // New layout: the ? sits right after the text it explains, not beside the switch.
  const overhaulLook = useOverhaulLook();
  const helpPosition = helpPositionProp ?? (overhaulLook && label ? "label" : "control");
  const localizedLabel = localizeStringNode(label, localize);
  const localizedDescription = localizeStringNode(description, localize);
  const localizedTitle = title ? localize(title) : undefined;
  // A rich label (a styled <span>, like RGB Mode's) is not a string, so the switch points at it by id instead.
  const labelId = `${inputId}-label`;
  const richLabel = !!localizedLabel && typeof localizedLabel !== "string";
  const switchControl = (
    <Switch
      id={inputId}
      checked={checked}
      onCheckedChange={onChange}
      disabled={disabled}
      title={localizedTitle}
      // The visible label names it through <label for> too, but WebKit left these switches nameless for VoiceOver
      // (QC panel 3 p4-17, p8-12): a plain-text label is also its aria-label, and a rich one its aria-labelledby.
      aria-label={
        typeof localizedLabel === "string" && localizedLabel
          ? localizedLabel
          : ariaLabel
            ? localize(ariaLabel)
            : undefined
      }
      aria-labelledby={richLabel && !ariaLabel ? labelId : undefined}
      aria-describedby={describedBy}
      className={switchClassName}
    />
  );
  const switchCluster = (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {help && helpPosition === "control" && <HelpTooltip text={localize(help)} />}
      {switchControl}
      {endAction}
    </span>
  );
  const text = localizedLabel ? (
    <span className={cn("min-w-0 text-sm", labelClassName)}>
      {/* Inline flow so a wrapped label keeps its ? right after the last word. */}
      <span className="min-w-0">
        {help && helpPosition === "label" ? (
          <LabelWithHelp
            label={localizedLabel}
            wrap={(text) => (
              <label
                id={richLabel ? labelId : undefined}
                htmlFor={inputId}
                className={cn("min-w-0", disabled ? "cursor-not-allowed" : "cursor-pointer")}
              >
                {text}
              </label>
            )}
            help={<HelpTooltip text={localize(help)} className="ml-1.5 align-[-0.125em]" />}
          />
        ) : (
          <label
            id={richLabel ? labelId : undefined}
            htmlFor={inputId}
            className={cn("min-w-0", disabled ? "cursor-not-allowed" : "cursor-pointer")}
          >
            {localizedLabel}
          </label>
        )}
        {scope === "device" ? <DeviceScopeTag className="ml-1.5" /> : null}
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
