import { toast } from "sonner";
import {
  ACHIEVEMENT_DEFINITION_BY_ID,
  type AchievementDefinition,
  type AchievementProgress,
} from "@marinara-engine/shared";
import { translate } from "../localization/i18n";
import { localizeAchievementTitle } from "./achievement-localization";
import { useFirstRunQueue } from "./first-run-queue";
import { useGuideCardStore } from "../stores/guide-card.store";
import { useUIStore } from "../stores/ui.store";

// A package unlock is written server-side, so the client learns about it from a status refresh
// rather than from the call that caused it. That refresh repeats every unlock it knows about, so
// the ids already announced are remembered for the page's lifetime.
const announcedIds = new Set<string>();

/** Records unlocks without announcing them, for the first status read of a session. */
export function markAchievementUnlocksSeen(progress: AchievementProgress[]) {
  for (const item of progress) announcedIds.add(item.id);
}

export function showAchievementUnlockToasts(
  progress: AchievementProgress[],
  definitions: readonly AchievementDefinition[] = [],
) {
  for (const item of progress) {
    if (announcedIds.has(item.id)) continue;
    const achievement =
      ACHIEVEMENT_DEFINITION_BY_ID.get(item.id) ?? definitions.find((definition) => definition.id === item.id);
    // An unknown id is a package whose definitions have not loaded yet. Leave it unannounced so the
    // next refresh, which carries the definition, can name the badge properly.
    if (!achievement) continue;
    announcedIds.add(item.id);
    announce(achievement);
  }
}

// One first-run thing at a time (QC panel 3, F6): an unlock while a first-run surface holds the slot (the "New to AI
// chat?" offer right after the tour) waits until it closes. The same goes for the first-run tour and a guided tour
// (AI basics): finishing the tour unlocks a badge just as AI basics opens, and the toast covered the guide's headings
// (QC panel Dec 1, p1-13). The badges show together once the tour is done.
const waiting: AchievementDefinition[] = [];
let unsubscribers: Array<() => void> = [];

function tourOrTipShowing(): boolean {
  return (
    useFirstRunQueue.getState().showing !== null ||
    useGuideCardStore.getState().cardShowing ||
    !useUIStore.getState().hasCompletedOnboarding
  );
}

function toastUnlock(achievement: AchievementDefinition) {
  toast.success(translate("ui.achievements.unlocked"), {
    description: localizeAchievementTitle(translate, achievement),
  });
}

function flushWhenClear() {
  if (tourOrTipShowing()) return;
  for (const unsubscribe of unsubscribers) unsubscribe();
  unsubscribers = [];
  waiting.splice(0).forEach(toastUnlock);
}

function announce(achievement: AchievementDefinition) {
  if (!tourOrTipShowing()) {
    toastUnlock(achievement);
    return;
  }
  waiting.push(achievement);
  if (unsubscribers.length) return;
  unsubscribers = [
    useFirstRunQueue.subscribe(flushWhenClear),
    useGuideCardStore.subscribe(flushWhenClear),
    useUIStore.subscribe(flushWhenClear),
  ];
}
