import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  BACKGROUND_TIME_VERSIONS,
  BACKGROUND_WEATHER_VERSIONS,
  parseBackgroundWeatherVersionName,
  type BackgroundTimeOfDay,
} from "@marinara-engine/shared";
import { api } from "../../lib/api-client";
import { chatBackgroundMetadataToUrl } from "../../lib/backgrounds";
import { cn } from "../../lib/utils";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";
import { SETTINGS_BUTTON_CLASS } from "../../components/panels/settings/SettingControls";
import { Select } from "../../components/ui/Select";
import { openLibrarySection } from "../../components/overhaul/library-navigation";

// Both fields are the shared Select (a button), so no phone-only 16px text: that is for typed fields, which iOS zooms
// into. Chat settings gives them the one dropdown look (overhaul.css).
const FIELD_CLASS =
  "w-full min-w-0 rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-[0.6875rem] text-[var(--foreground)] outline-none transition-colors focus:border-[var(--primary)]/50 disabled:cursor-not-allowed disabled:opacity-55";

const CAPTION_CLASS = "text-[0.625rem] text-[var(--muted-foreground)]";

const WEATHER_CHOICES = ["clear", ...BACKGROUND_WEATHER_VERSIONS] as const;
type WeatherChoice = "" | (typeof WEATHER_CHOICES)[number];
type TimeChoice = "" | BackgroundTimeOfDay;

/** The parts of a background name that this picker can show again ("" for anything else). */
function shownParts(background: string): { weather: WeatherChoice; time: TimeChoice } {
  const { version, time } = parseBackgroundWeatherVersionName(background);
  return {
    weather: (WEATHER_CHOICES as readonly string[]).includes(version) ? (version as WeatherChoice) : "",
    time,
  };
}

/**
 * Make a weather and/or time of day version of the chat's current background by hand, without
 * waiting for the Illustrator: the story starts in the bedroom at night in the rain, and the only
 * bedroom picture is a daytime one. A version made before is shown at once instead of made again.
 */
export function MakeBackgroundVersion({ chatId, background }: { chatId: string; background: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const debugMode = useUIStore((state) => state.debugMode);
  const [weather, setWeather] = useState<WeatherChoice>(() => shownParts(background).weather);
  const [time, setTime] = useState<TimeChoice>(() => shownParts(background).time);
  const [making, setMaking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const busy = making || uploading;

  // Start from what the chat shows now whenever the background changes.
  useEffect(() => {
    const parts = shownParts(background);
    setWeather(parts.weather);
    setTime(parts.time);
  }, [background]);

  // Whether versions can be made here at all, known before any click (no image connection, a missing picture).
  const { data: status } = useQuery({
    queryKey: ["backgrounds", "weather-art-status", chatId, background],
    queryFn: () =>
      api.get<{ ready: boolean; reason?: "not-library" | "no-connection" | "no-reference" }>(
        `/backgrounds/weather-art/status?chatId=${encodeURIComponent(chatId)}`,
      ),
    staleTime: 30_000,
  });

  const shown = shownParts(background);
  const unchanged = shown.weather === weather && shown.time === time;
  // The fields name the version on screen: the button then makes that version again.
  const remake = unchanged && (shown.weather !== "" || shown.time !== "");

  // Only a picture from the library has versions; a game asset or a missing file has nothing to repaint.
  if (status?.reason === "not-library") return null;
  // Without a usable image connection only painting is off: your own picture can still be the version.
  const blocked = status ? !status.ready : false;
  // A version names a weather or a time of day; "As painted" for both is the plain picture itself.
  const versionChosen = weather !== "" || time !== "";

  const upload = async (file: File) => {
    setUploading(true);
    const shownAtStart = useUIStore.getState().chatBackground;
    try {
      const formData = new FormData();
      formData.append("file", file);
      const query = new URLSearchParams({ chatId, weather, time });
      const result = await api.upload<{ filename: string; shown?: boolean }>(
        `/backgrounds/weather-art/upload?${query.toString()}`,
        formData,
      );
      const onScreen = useChatStore.getState().activeChatId === chatId;
      const url = chatBackgroundMetadataToUrl(result.filename);
      const shownNow =
        result.shown !== false && (!onScreen || (useUIStore.getState().chatBackground === shownAtStart && !!url));
      if (shownNow && onScreen && url) useUIStore.getState().setChatBackground(url);
      qc.invalidateQueries({ queryKey: ["chats"] });
      qc.invalidateQueries({ queryKey: ["backgrounds"] });
      toast.success(t(shownNow ? "chat.settings.makeVersion.uploaded" : "chat.settings.makeVersion.uploadedNotShown"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  };

  const make = async () => {
    setMaking(true);
    // A background picked while the version is made stays.
    const shownAtStart = useUIStore.getState().chatBackground;
    try {
      const result = await api.post<{
        filename: string;
        shown?: boolean;
        existed?: boolean;
        alreadyShown?: boolean;
      }>("/backgrounds/weather-art/remake", {
        chatId,
        part: remake ? "picture" : "version",
        weather,
        time,
        debugMode,
      });
      if (result.alreadyShown) {
        toast.info(t("chat.settings.makeVersion.alreadyShown"));
        setWeather(shown.weather);
        setTime(shown.time);
        return;
      }
      // Shown when the server showed it and, while this chat is on screen, nothing else was picked
      // meanwhile (that pick is saved over the version, so the message says it was kept instead).
      const onScreen = useChatStore.getState().activeChatId === chatId;
      const url = chatBackgroundMetadataToUrl(result.filename);
      const shownNow =
        result.shown !== false && (!onScreen || (useUIStore.getState().chatBackground === shownAtStart && !!url));
      // The same address the picker uses, so its preview names the version that is shown.
      if (shownNow && onScreen && url) useUIStore.getState().setChatBackground(url);
      qc.invalidateQueries({ queryKey: ["chats"] });
      qc.invalidateQueries({ queryKey: ["backgrounds"] });
      toast.success(
        t(
          !shownNow
            ? "chat.settings.makeVersion.doneNotShown"
            : result.existed
              ? "chat.settings.makeVersion.shownExisting"
              : "chat.settings.makeVersion.done",
        ),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setMaking(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 border-t border-[var(--border)] pt-2" data-testid="make-background-version">
      <span className="text-[0.6875rem] font-medium text-[var(--foreground)]">
        {t("chat.settings.makeVersion.title")}
      </span>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className={CAPTION_CLASS}>{t("chat.settings.makeVersion.weatherLabel")}</span>
          <Select<WeatherChoice>
            value={weather}
            options={[
              { value: "", label: t("chat.settings.makeVersion.asPainted") },
              ...WEATHER_CHOICES.map((choice) => ({
                value: choice as WeatherChoice,
                label: t(`chat.settings.makeVersion.weather.${choice}`),
              })),
            ]}
            onChange={setWeather}
            label={t("chat.settings.makeVersion.weatherLabel")}
            className={FIELD_CLASS}
            disabled={busy}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className={CAPTION_CLASS}>{t("chat.settings.makeVersion.timeLabel")}</span>
          <Select<TimeChoice>
            value={time}
            options={[
              { value: "", label: t("chat.settings.makeVersion.asPainted") },
              ...BACKGROUND_TIME_VERSIONS.map((choice) => ({
                value: choice as TimeChoice,
                label: t(`chat.settings.makeVersion.time.${choice}`),
              })),
            ]}
            onChange={setTime}
            label={t("chat.settings.makeVersion.timeLabel")}
            className={FIELD_CLASS}
            disabled={busy}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={busy || blocked || (unchanged && !remake)}
          onClick={() => void make()}
          className={cn(SETTINGS_BUTTON_CLASS, "w-full disabled:text-[var(--muted-foreground)]")}
          // Says why it can't be pressed, as Upload a version does (QC panel 5, p5-14).
          title={!busy && !blocked && unchanged && !remake ? t("chat.settings.makeVersion.uploadPickFirst") : undefined}
        >
          {making
            ? t("chat.settings.makeVersion.making")
            : remake
              ? t("chat.settings.makeVersion.makeAgain")
              : t("chat.settings.makeVersion.make")}
        </button>
        <button
          type="button"
          data-upload-background-version
          disabled={busy || !versionChosen}
          onClick={() => fileInputRef.current?.click()}
          className={cn(SETTINGS_BUTTON_CLASS, "w-full disabled:text-[var(--muted-foreground)]")}
          title={versionChosen ? undefined : t("chat.settings.makeVersion.uploadPickFirst")}
        >
          {uploading ? t("chat.settings.makeVersion.uploading") : t("chat.settings.makeVersion.upload")}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
      </div>
      {!versionChosen && !busy ? (
        <span className="text-[0.625rem] leading-snug text-[var(--muted-foreground)]" data-make-version-pick-first>
          {t("chat.settings.makeVersion.uploadNeedsChoice")}
        </span>
      ) : null}
      {blocked ? (
        <span className="text-[0.625rem] leading-snug text-[var(--muted-foreground)]" data-make-version-blocked>
          {t(
            status?.reason === "no-reference"
              ? "chat.settings.makeVersion.needsReferenceConnection"
              : "chat.settings.makeVersion.needsConnection",
          )}{" "}
          <button
            type="button"
            className="underline underline-offset-2 hover:text-[var(--foreground)]"
            onClick={() => openLibrarySection("connections")}
          >
            {t("chat.settings.makeVersion.openConnections")}
          </button>
        </span>
      ) : (
        <span className="text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
          {t(remake ? "chat.settings.makeVersion.remakeHelp" : "chat.settings.makeVersion.help")}
        </span>
      )}
    </div>
  );
}
