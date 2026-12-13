import { useTranslation } from "react-i18next";
import { SCENE_WEATHER_CATEGORIES, sceneWeatherCategory, type SceneWeatherCategory } from "@marinara-engine/shared";
import { useGameStatePatcher } from "../../hooks/use-game-state-patcher";
import { useGameStateStore } from "../../stores/game-state.store";
import { Select } from "../../components/ui/Select";

const FIELD_CLASS =
  "w-full min-w-0 rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-[0.6875rem] text-[var(--foreground)] outline-none transition-colors focus:border-[var(--primary)]/50 max-sm:!text-base";

/**
 * The weather effect drawn over the chat, picked by hand. It writes the World State weather as an
 * edit in the World State panel does (the kind's own word, which reads back as the same kind), so
 * the World State agent's next different weather replaces it.
 */
export function ChatWeatherEffect({ chatId }: { chatId: string }) {
  const { t } = useTranslation();
  const weather = useGameStateStore((s) => (s.current?.chatId === chatId ? s.current.weather : null));
  const { patchField } = useGameStatePatcher(chatId);

  return (
    <div className="flex flex-col gap-0.5 border-t border-[var(--border)] pt-2" data-testid="chat-weather-effect">
      <span className="text-[0.6875rem] font-medium text-[var(--foreground)]">
        {t("chat.settings.weatherEffect.label")}
      </span>
      <Select<SceneWeatherCategory | "">
        value={sceneWeatherCategory(weather)}
        options={[
          { value: "", label: t("chat.settings.weatherEffect.none") },
          ...SCENE_WEATHER_CATEGORIES.map((kind) => ({
            value: kind,
            label: t(`chat.settings.weatherEffect.kind.${kind}`),
          })),
        ]}
        onChange={(next) => patchField("weather", next || null)}
        label={t("chat.settings.weatherEffect.label")}
        className={FIELD_CLASS}
      />
      <span className="text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
        {t("chat.settings.weatherEffect.help")}
      </span>
    </div>
  );
}
