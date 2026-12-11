// ──────────────────────────────────────────────
// UI overhaul: the Library pane (right side)
//
// Sections only, never item lists: each section opens its landing page in the
// main area. Characters, Personas and Lorebooks filter by tag from the selector
// beside their search (TagFilter.tsx), so a long tag list never grows here.
// ──────────────────────────────────────────────
import { useCallback } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useUIStore } from "../../stores/ui.store";
import { useOverhaulStore } from "../../stores/overhaul.store";
import { useCharacterListRows, usePersonas } from "../../hooks/use-characters";
import { useLorebooks } from "../../hooks/use-lorebooks";
import { usePresets } from "../../hooks/use-presets";
import { useConnections } from "../../hooks/use-connections";
import { useConnectionAccounts } from "../../hooks/use-connection-accounts";
import { countConnections } from "../../lib/connection-groups";
import { useRegexScripts } from "../../hooks/use-regex-scripts";
import { useCustomTools } from "../../hooks/use-custom-tools";
import { useChatPresets } from "../../hooks/use-chat-presets";

import { isProfileMode } from "../presets/profile-detail-id";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { isAssetTab, LIBRARY_SECTIONS, openLibrarySection } from "./library-navigation";
import { useOvAgentRows } from "./LibraryTables";
import { useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { splitDragProps } from "./split-view";
import { libraryCountLabel } from "./library-count-label";

/**
 * How many items each Library section holds, shown beside its name in the Library list on every device
 * (the desktop pane and the phone and tablet page alike; QC panel 5, X5).
 */
export function useLibraryCounts(): Partial<Record<string, number>> {
  const characters = useCharacterListRows();
  const personas = usePersonas();
  const lorebooks = useLorebooks();
  const presets = usePresets();
  const connections = useConnections();
  const connectionAccounts = useConnectionAccounts();
  const regexScripts = useRegexScripts();
  const agents = useOvAgentRows();
  // A downloaded agent counts as soon as the Agents page lists it under Installed, even while it waits for a
  // restart to load (panel p6-15: Installed said 1 while this said 0).
  const installedAgentPackages = useInstalledCapabilityPackages();
  const customTools = useCustomTools();
  const profiles = useChatPresets();
  return {
    characters: Array.isArray(characters.data) ? characters.data.length : undefined,
    personas: Array.isArray(personas.data) ? personas.data.length : undefined,
    lorebooks: Array.isArray(lorebooks.data) ? lorebooks.data.length : undefined,
    presets: Array.isArray(presets.data) ? presets.data.length : undefined,
    profiles: Array.isArray(profiles.data)
      ? // The page also lists the Image settings row, so the count does too (QC panel 2, D15: 2 shown as 3 rows).
        profiles.data.filter((profile) => isProfileMode(profile.mode)).length + 1
      : undefined,
    // Connections, like the Connections page's "3 connections" (models with no connection of their own count one each).
    connections:
      Array.isArray(connections.data) && Array.isArray(connectionAccounts.data)
        ? countConnections(connections.data as never[], connectionAccounts.data)
        : undefined,
    regex: Array.isArray(regexScripts.data) ? regexScripts.data.length : undefined,
    tools: Array.isArray(customTools.data) ? customTools.data.length : undefined,
    agents:
      agents.ready && Array.isArray(installedAgentPackages.data)
        ? installedAgentPackages.data.length + agents.rows.filter((row) => row.own).length
        : undefined,
  };
}

/** What a section's count counts, in words, for its tooltip (QC panel 7, p2-10). */
export function useLibraryCountLabel() {
  const { t } = useUiTranslation();
  return useCallback(
    (id: string, count: number | undefined) => libraryCountLabel((key, options) => t(key, options), id, count),
    [t],
  );
}

export function LibraryNav() {
  const localize = useLocalizedUiText();
  const { t } = useTranslation();
  const regexDetailId = useUIStore((s) => s.regexDetailId);
  const toolDetailId = useUIStore((s) => s.toolDetailId);
  const profileDetailId = useUIStore((s) => s.profileDetailId);
  const characterLibraryOpen = useUIStore((s) => s.characterLibraryOpen);
  const cardLibraryKind = useUIStore((s) => s.cardLibraryKind);
  const characterDetailId = useUIStore((s) => s.characterDetailId);
  const personaDetailId = useUIStore((s) => s.personaDetailId);
  const lorebookDetailId = useUIStore((s) => s.lorebookDetailId);
  const presetDetailId = useUIStore((s) => s.presetDetailId);
  const connectionDetailId = useUIStore((s) => s.connectionDetailId);
  const agentDetailId = useUIStore((s) => s.agentDetailId);
  const libraryPage = useOverhaulStore((s) => s.libraryPage);
  const botBrowserOpen = useUIStore((s) => s.botBrowserOpen);
  const browserKind = useUIStore((s) => s.botBrowserKind);

  const counts = useLibraryCounts();
  const countLabel = useLibraryCountLabel();

  // Which section the main area is showing (an editor counts as its section).
  // Browse online belongs to the page it was opened from: Characters, or Lorebooks for the lorebook browser.
  const activeSection = botBrowserOpen
    ? browserKind === "lorebooks"
      ? "lorebooks"
      : "characters"
    : characterLibraryOpen
      ? cardLibraryKind
      : characterDetailId
        ? "characters"
        : personaDetailId
          ? "personas"
          : lorebookDetailId
            ? "lorebooks"
            : presetDetailId
              ? "presets"
              : profileDetailId
                ? "profiles"
                : connectionDetailId
                  ? "connections"
                  : agentDetailId
                    ? "agents"
                    : regexDetailId
                      ? "regex"
                      : toolDetailId
                        ? "tools"
                        : isAssetTab(libraryPage)
                          ? "assets"
                          : libraryPage;

  return (
    <nav
      data-component="OverhaulLibraryNav"
      data-tour="library-nav"
      className="ov-libnav"
      aria-label={localize("Library")}
    >
      <h2 className="ov-libnav__title">{localize("Library")}</h2>
      {(["library", "app"] as const).map((group) => (
        <div key={group} className="ov-libnav__group">
          {group === "app" ? <div className="ov-libnav__rule" aria-hidden="true" /> : null}
          {LIBRARY_SECTIONS.filter((entry) => entry.group === group).map((entry) => {
            const Icon = entry.icon;
            const on = activeSection === entry.id;
            return (
              <div key={entry.id}>
                <button
                  type="button"
                  className={cn("ov-libnav__item", on && "is-on")}
                  aria-current={on ? "page" : undefined}
                  data-tour={`panel-${entry.id}`}
                  {...splitDragProps(() => ({ kind: "library", id: entry.id }))}
                  onClick={() => openLibrarySection(entry.id)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{localize(entry.label)}</span>
                  {counts[entry.id] !== undefined ? (
                    <small title={countLabel(entry.id, counts[entry.id])}>{counts[entry.id]}</small>
                  ) : null}
                </button>
                {/* Settings' categories are the tabs on the page itself; the sidebar doesn't list them again (audit D18). */}
              </div>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
