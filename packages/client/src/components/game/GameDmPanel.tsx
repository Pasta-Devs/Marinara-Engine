import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { resolveGameDmMode } from "@marinara-engine/shared";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import { cn } from "../../lib/utils";
import { GameDmFields, gameDmConfigFields, gameDmFieldsFromConfig, type GameDmFieldsValue } from "./GameDmFields";
import { GameDmScreen, type GameDmScreenData } from "./GameDmScreen";

export type { GameDmScreenData } from "./GameDmScreen";

interface GameDmPanelProps {
  chatId: string;
  /** The game's setup config, as its metadata keeps it. */
  setupConfig: Record<string, unknown> | null | undefined;
  multiplayer?: boolean;
  /** The running game, for the DM screen. Leave out to show only the settings. */
  screen?: GameDmScreenData;
  /** The DM's private notes (metadata.gameDmNotes): never sent to the Game Master or to other players. */
  notes?: string;
  /** A panel wide enough for the DM screen's two columns. */
  wide?: boolean;
  /** Open the DM screen over the whole game. */
  onOpenFull?: () => void;
  /** Switch the panel between narrow and wide. */
  onToggleWide?: () => void;
}

// "Story settings" and "Edit plan" on the full DM screen open this panel on its settings, whether the panel is
// already showing or opens with the window.
let settingsAsked = false;
const settingsListeners = new Set<() => void>();
export function askGameDmSettings() {
  settingsAsked = true;
  settingsListeners.forEach((listener) => listener());
}

/** The game's DM panel: the DM screen (the game at a glance, one-tap moves, private notes), and who runs the game
 *  and the story the human wrote, changed at any point in the game. */
export function GameDmPanel({
  chatId,
  setupConfig,
  multiplayer,
  screen,
  notes = "",
  wide,
  onOpenFull,
  onToggleWide,
}: GameDmPanelProps) {
  const { t } = useTranslation();
  const updateChatMetadata = useUpdateChatMetadata();
  const [draft, setDraft] = useState<GameDmFieldsValue>(() => gameDmFieldsFromConfig(setupConfig));
  // The setup config object is rebuilt after every turn: the draft follows only a real change to the saved DM
  // settings, and never over typing that isn't saved yet.
  const savedKey = JSON.stringify(gameDmFieldsFromConfig(setupConfig));
  const lastSavedKey = useRef(savedKey);
  // While a save is out, the saved settings change twice (the optimistic copy, then the real one or the rollback):
  // the draft is left alone, so a failed save keeps what the DM wrote for another try.
  const saving = useRef(false);
  useEffect(() => {
    if (savedKey === lastSavedKey.current) return;
    const before = lastSavedKey.current;
    lastSavedKey.current = savedKey;
    if (saving.current) return;
    setDraft((current) => (JSON.stringify(current) === before ? (JSON.parse(savedKey) as GameDmFieldsValue) : current));
  }, [savedKey]);
  const humanDm = resolveGameDmMode(setupConfig) !== "ai";
  // Read here, cleared in the effect: React may run this initializer twice, and the second run must still see it.
  const [view, setView] = useState<"screen" | "settings">(() =>
    settingsAsked || !(humanDm && screen) ? "settings" : "screen",
  );
  useEffect(() => {
    if (settingsAsked) {
      settingsAsked = false;
      setView("settings");
    }
    const listener = () => {
      settingsAsked = false;
      setView("settings");
    };
    settingsListeners.add(listener);
    return () => void settingsListeners.delete(listener);
  }, []);
  const showScreen = humanDm && !!screen && view === "screen";
  const saved = gameDmFieldsFromConfig(setupConfig);
  const changed = JSON.stringify(gameDmConfigFields(draft)) !== JSON.stringify(gameDmConfigFields(saved));
  const save = async () => {
    const rest = Object.fromEntries(
      Object.entries(setupConfig ?? {}).filter(
        ([key]) => !["dmMode", "dmAiStartsFights", "dmAiPlaysParty", "dmStory", "dmOpening"].includes(key),
      ),
    );
    saving.current = true;
    try {
      await updateChatMetadata.mutateAsync({ id: chatId, gameSetupConfig: { ...rest, ...gameDmConfigFields(draft) } });
      toast.success(t("game.dm.panel.saved"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("game.dm.panel.saveFailed"));
    } finally {
      // After the render that shows the save's outcome.
      requestAnimationFrame(() => {
        saving.current = false;
      });
    }
  };
  return (
    <div className="flex flex-col gap-3 p-3">
      {humanDm && screen && (
        <div className="flex gap-1 rounded-lg bg-[var(--secondary)] p-1" role="tablist">
          {(["screen", "settings"] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={cn(
                "flex-1 rounded-md px-2 py-1.5 text-[0.6875rem] font-medium transition-colors",
                view === id
                  ? "bg-[var(--card)] text-[var(--foreground)] shadow-sm"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
              )}
            >
              {t(`game.dm.screen.view.${id}`)}
            </button>
          ))}
        </div>
      )}

      {showScreen && screen ? (
        <GameDmScreen
          chatId={chatId}
          layout="pane"
          wide={wide}
          screen={screen}
          notes={notes}
          onOpenSettings={() => setView("settings")}
          onOpenFull={onOpenFull}
          onToggleWide={onToggleWide}
        />
      ) : (
        <>
          <p className="text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">{t("game.dm.panel.intro")}</p>
          <GameDmFields
            value={draft}
            onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
            multiplayer={multiplayer}
          />
          {/* Save stays in view while the DM scrolls through a long story. */}
          <div className="sticky bottom-0 -mx-3 -mb-3 flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--card)] px-3 py-2">
            {changed && (
              <span className="text-[0.6875rem] text-[var(--muted-foreground)]">{t("game.dm.panel.unsaved")}</span>
            )}
            <button
              type="button"
              disabled={!changed || updateChatMetadata.isPending}
              onClick={() => void save()}
              className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/60 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t("game.dm.panel.save")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
