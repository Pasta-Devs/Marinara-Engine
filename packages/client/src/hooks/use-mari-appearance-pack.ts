import { useEffect } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import {
  getMariAppearancePack,
  isMariPackUnlocked,
  MARI_APPEARANCE_PACKS,
  playHoursFromMs,
} from "../lib/mari-work-animations";
import { shownMariAppearancePack, useUIStore } from "../stores/ui.store";
import { useUIStoreAtMinute } from "./use-seasonal-theme";
import { useActivityOverview } from "./use-chat-insights";

/** The selected Mari preset, or Classic while the saved choice is unavailable. */
export function useMariAppearancePack() {
  return useUIStoreAtMinute((state, now) => shownMariAppearancePack(state, null, now));
}

/**
 * Records a pack as unlocked, with one quiet toast, once play time reaches its rule. Mounted
 * once. It only fetches the Activity overview when the stored pick is locked; otherwise it just
 * listens, so opening Activity or the pack grid is what notices the unlock.
 */
export function useMariPackUnlocks() {
  const { t } = useTranslation();
  const storedId = useUIStore((state) => state.mariAppearancePackId);
  const unlockedIds = useUIStore((state) => state.mariUnlockedPackIds);
  const markUnlocked = useUIStore((state) => state.markMariPackUnlocked);
  // Remember each debut silently, even if the picker is closed or decorations are off.
  const debut = useUIStoreAtMinute((state, now) =>
    state.settingsSyncReady
      ? MARI_APPEARANCE_PACKS.find(
          ({ debut }) => debut && now.getTime() >= debut.at && !state.mariUnlockedPackIds.includes(debut.unlockId),
        )?.debut
      : undefined,
  );
  useEffect(() => {
    if (debut) markUnlocked(debut.unlockId);
  }, [debut, markUnlocked]);

  const storedLocked = !isMariPackUnlocked(getMariAppearancePack(storedId), unlockedIds);
  const playHours = playHoursFromMs(useActivityOverview(storedLocked).data?.playTime.totalMs);
  useEffect(() => {
    if (playHours === null) return;
    for (const pack of MARI_APPEARANCE_PACKS) {
      if (!pack.unlock || unlockedIds.includes(pack.id) || !isMariPackUnlocked(pack, unlockedIds, playHours)) continue;
      markUnlocked(pack.id);
      toast(t("mari.appearancePacks.unlockedToast", { name: t(`mari.appearancePacks.${pack.id}.label`, pack.label) }));
    }
  }, [playHours, unlockedIds, markUnlocked, t]);
}
