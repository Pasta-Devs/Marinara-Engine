// Sidebar panels: title, icon, colour and help (#10021)
//
// One copy for the sidebar's header (RightPanel) and a floating panel's (PanelFloatHost), so the same panel looks
// the same in both places. Every panel has its own colour; Settings' is grey on purpose.
import type { ReactNode } from "react";
import {
  Users,
  BookOpen,
  FileText,
  Link,
  Sparkles,
  Settings,
  VenetianMask,
  Bot,
  Puzzle,
  MessageSquareText,
} from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { cn } from "../../lib/utils";
import { HelpTooltip } from "../ui/HelpTooltip";
import type { PersonalExtensionContributionSurface } from "@marinara-engine/shared";

export type PanelConfig = {
  title: string;
  icon: ReactNode;
  gradient?: string;
  gradientClass?: string;
  helpKey?: string;
};

export const FALLBACK_PANEL_CONFIG: PanelConfig = {
  title: "Panel",
  icon: null,
  gradient: "from-slate-400 to-slate-500",
};

export const PANEL_CONFIG: Record<string, PanelConfig> = {
  "bot-browser": {
    title: "Browser",
    icon: <Bot size="0.875rem" />,
    gradient: "from-lime-400 via-green-500 to-cyan-500",
  },
  characters: {
    title: "Characters",
    icon: <Users size="0.875rem" />,
    gradientClass: "mari-panel-gradient-surface mari-panel-gradient--characters",
    helpKey: RUNS_ON_PHONE ? "navigation.sidebarHelp.charactersOnPhone" : "navigation.sidebarHelp.characters",
  },
  lorebooks: {
    title: "Lorebooks",
    icon: <BookOpen size="0.875rem" />,
    gradient: "from-amber-400 to-orange-500",
    helpKey: "navigation.sidebarHelp.lorebooks",
  },
  presets: {
    title: "Presets",
    icon: <FileText size="0.875rem" />,
    gradientClass: "mari-panel-gradient-surface mari-panel-gradient--presets",
    helpKey: "navigation.sidebarHelp.presets",
  },
  connections: {
    title: "Connections",
    icon: <Link size="0.875rem" />,
    gradient: "from-sky-400 to-blue-500",
  },
  agents: {
    title: "Agents",
    icon: <Sparkles size="0.875rem" />,
    gradient: "from-violet-400 to-purple-500",
    helpKey: "navigation.sidebarHelp.agents",
  },
  personas: {
    title: "Personas",
    icon: <VenetianMask size="0.875rem" />,
    gradient: "from-emerald-400 to-teal-500",
    helpKey: RUNS_ON_PHONE ? "navigation.sidebarHelp.personasOnPhone" : "navigation.sidebarHelp.personas",
  },
  settings: {
    title: "Settings",
    icon: <Settings size="0.875rem" />,
    gradient: "from-gray-400 to-gray-500",
    helpKey: "navigation.sidebarHelp.settings",
  },
  extensions: { title: "Extensions", icon: <Puzzle size="0.875rem" /> },
  // Its floating window's header (#10065); in the sidebar the chat list draws its own (ChatSidebar), with this look.
  chats: {
    title: "Chats",
    icon: <MessageSquareText size="0.875rem" strokeWidth={2.35} />,
    gradientClass:
      "bg-[linear-gradient(135deg,var(--mari-logo-cyan)_0%,var(--mari-logo-orange)_52%,var(--mari-logo-pink)_100%)] text-white",
    helpKey: "navigation.sidebarHelp.chats",
  },
};

export const PANEL_CONTRIBUTION_SURFACES: Partial<
  Record<string, Exclude<PersonalExtensionContributionSurface, "top-bar">>
> = {
  "bot-browser": "bots",
  characters: "characters",
  personas: "personas",
  lorebooks: "lorebooks",
  presets: "presets",
  connections: "connections",
  agents: "agents",
  settings: "settings",
};

/** The left half of a panel header: its coloured icon, its title and its help. */
export function PanelHeaderIdentity({ panel, config }: { panel: string; config: PanelConfig }) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const title = localize(config.title);
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div
        data-component="RightPanelHeaderIcon"
        className={cn(
          "flex h-6 w-6 items-center justify-center rounded-md shadow-sm",
          config.gradientClass ?? `bg-gradient-to-br ${config.gradient ?? "from-slate-400 to-slate-500"} text-white`,
        )}
      >
        {config.icon}
      </div>
      <h2 className="mari-chrome-text-strong truncate text-sm font-semibold">{title}</h2>
      {config.helpKey && (
        <HelpTooltip
          key={panel}
          text={localizeUi(config.helpKey)}
          ariaLabel={localizeUi("navigation.sidebarHelp.button", { sidebar: title })}
          side="bottom"
          wide
          className="shrink-0 [@media(pointer:coarse)]:-ml-3"
          buttonClassName="justify-center [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9"
        />
      )}
    </div>
  );
}
