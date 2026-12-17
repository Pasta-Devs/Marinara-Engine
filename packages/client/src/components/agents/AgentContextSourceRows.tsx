// Context Sources rows shared by the agent editor and the Chat Summary panel (#10946).
import { AGENT_TRACKER_DATA_SECTIONS, type AgentTrackerDataSection } from "@marinara-engine/shared";
import type React from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { CommandCenterSegmentedChoice } from "../command-center/CommandCenterSegmentedChoice";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { PickerChevron, useFieldWindow } from "../ui/PickerField";
import { PickerFolderList } from "../ui/PickerFolderList";
import { PickerWindow } from "../ui/PickerWindow";

export function EditorSwitchRow({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  className,
  labelClassName,
}: {
  label: React.ReactNode;
  description?: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  labelClassName?: string;
}) {
  return (
    <SettingsSwitch
      label={label}
      description={description}
      checked={checked}
      onChange={onChange}
      disabled={disabled}
      labelPosition="start"
      className={cn(
        "w-full items-start justify-between rounded-xl p-3 text-left text-xs ring-1",
        checked
          ? "bg-[var(--primary)]/10 text-[var(--foreground)] ring-[var(--primary)]/40"
          : "bg-[var(--secondary)]/55 text-[var(--muted-foreground)] ring-[var(--border)]",
        !disabled && !checked && "hover:bg-[var(--accent)]",
        disabled && "opacity-45",
        className,
      )}
      labelClassName={cn("text-xs [&>span:first-child]:font-semibold", labelClassName)}
    />
  );
}

/**
 * A context source with a three-way choice whose first option is off: Characters and Persona (Off, Full card,
 * Public Face, #9426) and Activated lorebook entries (Off, Before chat, After chat, #10162).
 */
export function AgentSourceChoiceRow<T extends string>({
  label,
  description,
  value,
  options,
  onChange,
}: {
  label: string;
  description: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (mode: T) => void;
}) {
  return (
    <div
      className={cn(
        "flex w-full flex-col gap-2 rounded-xl p-3 text-left text-xs ring-1",
        value === options[0]?.value
          ? "bg-[var(--secondary)]/55 text-[var(--muted-foreground)] ring-[var(--border)]"
          : "bg-[var(--primary)]/10 text-[var(--foreground)] ring-[var(--primary)]/40",
      )}
    >
      {/* Same label and description styles as the switch rows beside it (SettingsSwitch). */}
      <div className="flex flex-col">
        <span className="font-semibold">{label}</span>
        <span className="mt-0.5 block text-[0.625rem] leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
          {description}
        </span>
      </div>
      <CommandCenterSegmentedChoice<T> value={value} label={label} onValueChange={onChange} options={options} />
    </div>
  );
}

export type TrackerDataMode = "off" | "all" | "pick";

/**
 * Tracker Data as a three-way choice like the Characters and Persona rows (#9426): Off, All
 * sections, or Pick sections with a toggle per section (#9745).
 */
export function TrackerDataSourceRow({
  label,
  description,
  enabled,
  sections,
  onChange,
}: {
  label: string;
  description: string;
  enabled: boolean;
  sections: AgentTrackerDataSection[] | null;
  onChange: (enabled: boolean, sections: AgentTrackerDataSection[] | null) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const mode: TrackerDataMode = !enabled ? "off" : sections ? "pick" : "all";
  const toggleSection = (section: AgentTrackerDataSection) => {
    const current = sections ?? [];
    const next = current.includes(section) ? current.filter((entry) => entry !== section) : [...current, section];
    // At least one section stays picked; clearing the last one would read as All sections.
    if (next.length === 0) return;
    onChange(
      true,
      AGENT_TRACKER_DATA_SECTIONS.filter((entry) => next.includes(entry)),
    );
  };
  return (
    <div
      className={cn(
        "flex w-full flex-col gap-2 rounded-xl p-3 text-left text-xs ring-1",
        mode === "off"
          ? "bg-[var(--secondary)]/55 text-[var(--muted-foreground)] ring-[var(--border)]"
          : "bg-[var(--primary)]/10 text-[var(--foreground)] ring-[var(--primary)]/40",
      )}
    >
      {/* Same label and description styles as the Characters and Persona rows . */}
      <div className="flex flex-col">
        <span className="font-semibold">{label}</span>
        <span className="mt-0.5 block text-[0.625rem] leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
          {description}
        </span>
      </div>
      <CommandCenterSegmentedChoice<TrackerDataMode>
        value={mode}
        label={label}
        onValueChange={(next) => {
          if (next === "off") onChange(false, sections);
          else if (next === "all") onChange(true, null);
          else onChange(true, sections ?? ["scene"]);
        }}
        options={[
          { value: "off", label: localizeUi("ui.agents.agenteditor.trackerDataMode.off") },
          { value: "all", label: localizeUi("ui.agents.agenteditor.trackerDataMode.all") },
          { value: "pick", label: localizeUi("ui.agents.agenteditor.trackerDataMode.pick") },
        ]}
      />
      {mode === "pick" && <TrackerDataSectionsField sections={sections ?? []} onToggle={toggleSection} />}
    </div>
  );
}

const TRACKER_DATA_SECTION_LABELS: Record<AgentTrackerDataSection, string> = {
  scene: "ui.agents.agenteditor.trackerDataSection.scene",
  world: "ui.agents.agenteditor.trackerDataSection.world",
  characters: "ui.agents.agenteditor.trackerDataSection.characters",
  persona: "ui.agents.agenteditor.trackerDataSection.persona",
  quests: "ui.agents.agenteditor.trackerDataSection.quests",
  customFields: "ui.agents.agenteditor.trackerDataSection.customFields",
  inventory: "ui.agents.agenteditor.trackerDataSection.inventory",
};

const TRACKER_DATA_SECTION_HINTS: Record<AgentTrackerDataSection, string> = {
  scene: "ui.agents.agenteditor.trackerDataSectionHint.scene",
  world: "ui.agents.agenteditor.trackerDataSectionHint.world",
  characters: "ui.agents.agenteditor.trackerDataSectionHint.characters",
  persona: "ui.agents.agenteditor.trackerDataSectionHint.persona",
  quests: "ui.agents.agenteditor.trackerDataSectionHint.quests",
  customFields: "ui.agents.agenteditor.trackerDataSectionHint.customFields",
  inventory: "ui.agents.agenteditor.trackerDataSectionHint.inventory",
};

/**
 * The picked sections as a field that opens the shared picker window (a popover on desktop, a
 * sheet on a phone), like Select; rows toggle and the window stays open while picking.
 */
export function TrackerDataSectionsField({
  sections,
  onToggle,
}: {
  sections: readonly AgentTrackerDataSection[];
  onToggle: (section: AgentTrackerDataSection) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { open, triggerRef, close, toggle } = useFieldWindow(false);
  const label = localizeUi("ui.agents.agenteditor.trackerDataSections");
  const summary = AGENT_TRACKER_DATA_SECTIONS.filter((section) => sections.includes(section))
    .map((section) => localizeUi(TRACKER_DATA_SECTION_LABELS[section]))
    .join(", ");
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-left text-xs text-[var(--foreground)]"
      >
        <span className="min-w-0 flex-1 truncate">{summary}</span>
        <PickerChevron open={open} />
      </button>
      {open && (
        <PickerWindow title={label} anchorRef={triggerRef} onClose={close} hug>
          <PickerFolderList
            items={AGENT_TRACKER_DATA_SECTIONS.map((section) => ({
              id: section,
              label: localizeUi(TRACKER_DATA_SECTION_LABELS[section]),
              subtitle: localizeUi(TRACKER_DATA_SECTION_HINTS[section]),
            }))}
            folders={[]}
            selectedIds={sections}
            multiple
            onToggle={(id) => onToggle(id as AgentTrackerDataSection)}
            searchable={false}
            listLabel={label}
            searchLabel={localizeUi("ui.select.search")}
            emptyLabel={localizeUi("ui.select.empty")}
            noMatchesLabel={localizeUi("ui.select.noMatches")}
          />
        </PickerWindow>
      )}
    </>
  );
}
