import { useState } from "react";
import { Lock, Pencil, RefreshCw, Unlock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DEFAULT_WORLD_CUSTOM_FIELD_ICON, type GameState } from "@marinara-engine/shared";
import { TrackerHeadTools, useReportTrackerEditing } from "../../../components/chat/tracker-drawer-tools";
import type { GameStatePatchField } from "../../../hooks/use-game-state-patcher";
import { cn } from "../../../lib/utils";
import { useUIStore } from "../../../stores/ui.store";
import { AddRowButton, SectionIconButton } from "./controls/SectionControls";
import { makeUniqueWorldCustomFieldName, WorldStatePanel } from "./sections/WorldStatePanel";
import { useTrackerLockContext } from "./TrackerLockContext";

/** The Trackers window's World state drawer (and its popped-out window) shows the Tracker panel's World card. */
export function TrackerWindowWorld({
  state,
  patchField,
  canRerun,
  onRerunSingleTracker,
  isTrackerRetryBusy,
}: {
  state: GameState | null;
  patchField: (field: GameStatePatchField, value: unknown) => void;
  canRerun: boolean;
  onRerunSingleTracker: (agentType: string) => void;
  isTrackerRetryBusy: boolean;
}) {
  const { t } = useTranslation();
  const trackerPanelSizeProfile = useUIStore((s) => s.trackerPanelSizeProfile);
  const trackerTemperatureUnit = useUIStore((s) => s.trackerTemperatureUnit);
  const { lockMode, onSetLockMode } = useTrackerLockContext();
  // One Edit switch, as in the Present characters drawer: it shows Add field and each field's remove button.
  const [editing, setEditing] = useState(false);
  useReportTrackerEditing(editing);
  return (
    <div data-component="TrackerWindowWorld">
      <TrackerHeadTools className="flex flex-wrap items-center justify-end gap-1 px-2 py-1">
        {canRerun && (
          <SectionIconButton
            onClick={() => onRerunSingleTracker("world-state")}
            disabled={isTrackerRetryBusy}
            title={t("ui.chat.combinedworldpanel.reRunWorldStateTrackerOnly")}
          >
            <RefreshCw size="0.75rem" className={cn(isTrackerRetryBusy && "animate-spin")} />
          </SectionIconButton>
        )}
        {onSetLockMode && (
          <SectionIconButton
            onClick={() => {
              setEditing(false);
              onSetLockMode(!lockMode);
            }}
            pressed={lockMode}
            title={t(
              lockMode ? "ui.chat.hudlockmodetoggle.exitHudLockMode" : "ui.chat.hudlockmodetoggle.enterHudLockMode",
            )}
          >
            {lockMode ? <Lock size="0.75rem" /> : <Unlock size="0.75rem" />}
          </SectionIconButton>
        )}
        <SectionIconButton
          onClick={() => {
            onSetLockMode?.(false);
            setEditing((value) => !value);
          }}
          pressed={editing}
          title={t(editing ? "ui.trackerPanel.header.done" : "ui.trackerPanel.header.edit")}
        >
          <Pencil size="0.75rem" />
        </SectionIconButton>
        {editing && (
          <AddRowButton
            title={t("ui.trackerPanel.worldstatepanel.addWorldField")}
            onClick={() => {
              const fields = Array.isArray(state?.worldCustomFields) ? state.worldCustomFields : [];
              patchField("worldCustomFields", [
                ...fields,
                { name: makeUniqueWorldCustomFieldName(fields), value: "", icon: DEFAULT_WORLD_CUSTOM_FIELD_ICON },
              ]);
            }}
          />
        )}
      </TrackerHeadTools>
      <WorldStatePanel
        state={state}
        trackerPanelSizeProfile={trackerPanelSizeProfile}
        trackerTemperatureUnit={trackerTemperatureUnit}
        onSaveField={patchField}
        addMode={editing}
        deleteMode={editing}
        hideHeader
      />
    </div>
  );
}
