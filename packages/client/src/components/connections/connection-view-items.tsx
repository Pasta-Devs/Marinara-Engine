// The Connections list's view settings, shared by the Connections panel's "More actions" menu and the model
// switcher's ⋯, so both menus change the same settings and stay in step.
import { BadgeDollarSign, Folder, Layers } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useOutsideReads } from "../../hooks/use-connections";
import { useUIStore } from "../../stores/ui.store";
import type { MenuItem } from "../ui/Popover";

/** Group by account / folder, then the cost badges and NanoGPT's plan badges, prices and balances. */
export function useConnectionViewItems(): { groupBy: MenuItem[]; badges: MenuItem[] } {
  const { t } = useTranslation();
  const byFolder = useUIStore((s) => s.connectionsGroupBy) === "folder";
  const setGroupBy = useUIStore((s) => s.setConnectionsGroupBy);
  const showCostBadges = useUIStore((s) => s.showCostBadges);
  const setShowCostBadges = useUIStore((s) => s.setShowCostBadges);
  const outsideReads = useOutsideReads();
  return {
    groupBy: [
      {
        label: t("connections.folders.groupByConnection"),
        icon: <Layers size="0.75rem" />,
        toggle: true,
        checked: !byFolder,
        onSelect: () => setGroupBy("connection"),
      },
      {
        label: t("connections.folders.groupByFolder"),
        icon: <Folder size="0.75rem" />,
        toggle: true,
        checked: byFolder,
        onSelect: () => setGroupBy("folder"),
      },
    ],
    badges: [
      {
        label: t("connections.list.showCostBadges"),
        icon: <BadgeDollarSign size="0.75rem" />,
        toggle: true,
        checked: showCostBadges,
        onSelect: () => setShowCostBadges(!showCostBadges),
      },
      // One switch for NanoGPT plan badges, prices and balances; turning it on asks first.
      ...(outsideReads.value !== undefined
        ? [
            {
              label: t("connections.outsideReads.toggle"),
              icon: <BadgeDollarSign size="0.75rem" />,
              toggle: true,
              checked: outsideReads.value === "on",
              onSelect: () => (outsideReads.value === "on" ? outsideReads.turnOff() : void outsideReads.ask()),
            },
          ]
        : []),
    ],
  };
}
