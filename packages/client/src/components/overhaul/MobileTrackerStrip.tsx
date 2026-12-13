// ──────────────────────────────────────────────
// New layout on phones: the tracker's scene strip
//
// One thin line under the top bar with where and when the scene is and who is
// present. Tapping it opens the Tracker sheet; tapping again closes it.
// ──────────────────────────────────────────────
import { ChevronDown, MapPin, Swords } from "lucide-react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { useTrackerGameState } from "../../features/tracker-panel/hooks/use-tracker-game-state";
import { closeTrackerPanel, setChatTrackerPanelShown } from "../../lib/tracker-panel-surface";
import { useUIStore } from "../../stores/ui.store";
import { TRACKER_PANEL_BUBBLE_ID, useFloatingWindowStore } from "../../stores/floating-window.store";
import {
  MOBILE_PLAYER_WINDOW_ID,
  MOBILE_WORLD_WINDOW_ID,
  useMobileTrackerLaunchers,
} from "../../lib/mobile-tracker-launchers";

const MAX_FACES = 3;

function useTrackerScene(chatId: string) {
  const { currentGameState } = useTrackerGameState(chatId);
  const people = Array.isArray(currentGameState?.presentCharacters) ? currentGameState.presentCharacters : [];
  const scene = [currentGameState?.location, currentGameState?.time, currentGameState?.weather]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean)
    .join(" · ");
  return { people, scene };
}

type TrackerPerson = ReturnType<typeof useTrackerScene>["people"][number];

function TrackerFaces({ people }: { people: TrackerPerson[] }) {
  if (people.length === 0) return null;
  return (
    <span className="ovm-trk-strip__faces" aria-hidden="true">
      {people.slice(0, MAX_FACES).map((person, index) => (
        <span key={`${person.characterId || person.name}-${index}`} className="ovm-trk-strip__face">
          {person.avatarPath ? (
            <img src={person.avatarPath} alt="" loading="lazy" />
          ) : (
            Array.from(person.emoji || person.name.trim() || "?")[0]
          )}
        </span>
      ))}
      {people.length > MAX_FACES ? (
        <span className="ovm-trk-strip__face ovm-trk-strip__face--more">+{people.length - MAX_FACES}</span>
      ) : null}
    </span>
  );
}

/**
 * The same strip for a chat that shows its trackers as the HUD's World state and Trackers sheets (Tracker panel off):
 * the scene opens World state, the swords open Trackers. They used to be buttons floating over the messages.
 */
export function OverhaulMobileHudTrackerStrip({ chatId }: { chatId: string }) {
  const { t: localizeUi } = useUiTranslation();
  const { world, player } = useMobileTrackerLaunchers();
  const { people, scene } = useTrackerScene(chatId);
  const worldOpen = useFloatingWindowStore((state) => state.open[MOBILE_WORLD_WINDOW_ID] === true);
  const playerOpen = useFloatingWindowStore((state) => state.open[MOBILE_PLAYER_WINDOW_ID] === true);
  const worldLabel = localizeUi("ui.panels.appearancesettings.worldState");
  const playerLabel = localizeUi("ui.chat.combinedplayerwidget.playerTracker");
  const toggle = (id: string, open: boolean) => {
    const windows = useFloatingWindowStore.getState();
    if (open) windows.closeWindow(id);
    else windows.openWindow(id, null);
  };
  const mainId = world ? MOBILE_WORLD_WINDOW_ID : MOBILE_PLAYER_WINDOW_ID;
  const mainOpen = world ? worldOpen : playerOpen;
  const mainLabel = world ? worldLabel : playerLabel;
  return (
    <div className="ovm-trk-strip ovm-trk-strip--hud">
      <button
        type="button"
        className="ovm-trk-strip__open"
        data-window-opener={mainId}
        aria-expanded={mainOpen}
        aria-label={
          scene ? localizeUi("ui.chat.quickreplymenu.value1Value2", { value1: mainLabel, value2: scene }) : mainLabel
        }
        onClick={() => toggle(mainId, mainOpen)}
      >
        <MapPin size={14} className="ovm-trk-strip__pin" aria-hidden="true" />
        <span className="ovm-trk-strip__scene">{scene || mainLabel}</span>
        {!world || !player ? <TrackerFaces people={people} /> : null}
      </button>
      {world && player ? (
        <button
          type="button"
          className="ovm-trk-strip__tool"
          data-window-opener={MOBILE_PLAYER_WINDOW_ID}
          aria-expanded={playerOpen}
          aria-label={playerLabel}
          title={playerLabel}
          onClick={() => toggle(MOBILE_PLAYER_WINDOW_ID, playerOpen)}
        >
          <TrackerFaces people={people} />
          <Swords size={16} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * `sideways`: a touch tablet held sideways, which keeps the computer's Tracker panel (QC panel 8, V-102). There a chat
 * that shows the Trackers window moves to the panel on the first tap.
 */
export function OverhaulMobileTrackerStrip({ chatId, sideways = false }: { chatId: string; sideways?: boolean }) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const open = useFloatingWindowStore((state) => state.open[TRACKER_PANEL_BUBBLE_ID] === true);
  const panelChosen = useUIStore((state) => state.trackerPanelEnabled && state.trackerPanelOpen);
  const { people, scene } = useTrackerScene(chatId);
  const label = t("ui.panels.trackerpanelappearancedrawer.trackerPanel");

  return (
    <button
      type="button"
      className="ovm-trk-strip"
      data-tracker-panel-toggle="strip"
      aria-expanded={open && (!sideways || panelChosen)}
      aria-label={scene ? localizeUi("ui.chat.quickreplymenu.value1Value2", { value1: label, value2: scene }) : label}
      onClick={() => {
        if (sideways && !panelChosen) setChatTrackerPanelShown(chatId, true);
        else if (open) closeTrackerPanel();
        else useFloatingWindowStore.getState().openWindow(TRACKER_PANEL_BUBBLE_ID, null, { focus: false });
      }}
    >
      <MapPin size={14} className="ovm-trk-strip__pin" aria-hidden="true" />
      <span className="ovm-trk-strip__scene">{scene || label}</span>
      <TrackerFaces people={people} />
      <ChevronDown size={16} className="ovm-trk-strip__chev" aria-hidden="true" />
    </button>
  );
}
