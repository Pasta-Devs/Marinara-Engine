// Whether this install still has to choose its language on the screen before the tour, and which one that screen
// suggests (#11696). The answer is a saved setting, in the browser and on the server like the tour's own mark, which
// installs from before the screen do not have: that is how they are told from a new one.

/** "unknown" until the server's saved settings arrive, "ask" on a new install, "done" once chosen or never due. */
export type FirstStartLanguage = "unknown" | "ask" | "done";

/** What the settings saved in this browser say. Settings without the mark come from an older version. */
export function readFirstStartLanguage(saved: object | null | undefined): FirstStartLanguage {
  if (!saved) return "unknown";
  const mark = (saved as { firstStartLanguage?: unknown }).firstStartLanguage;
  return mark === "unknown" || mark === "ask" ? mark : "done";
}

/**
 * The answer once the server has said what it has saved: `server` is null when it has nothing. Only an install without
 * saved settings is new, or one whose settings say that it was new and nobody has chosen yet. A tour that has ended
 * means the first start is over, which also covers a browser that never reached the server before.
 */
export function resolveFirstStartLanguage(
  browser: { firstStartLanguage: FirstStartLanguage; hasCompletedOnboarding: boolean },
  server: { firstStartLanguage?: unknown; hasCompletedOnboarding?: unknown } | null,
): FirstStartLanguage {
  if (browser.firstStartLanguage === "done" || browser.hasCompletedOnboarding) return "done";
  if (server && (server.firstStartLanguage !== "ask" || server.hasCompletedOnboarding === true)) return "done";
  return "ask";
}

/** The first of the device's languages that the app has, by its full code and then by its base language, or null. */
export function matchDeviceLanguage(device: readonly string[], available: readonly string[]): string | null {
  for (const language of device) {
    const wanted = language.toLowerCase();
    const base = wanted.split("-")[0];
    const match =
      available.find((code) => code.toLowerCase() === wanted) ??
      available.find((code) => code.toLowerCase().split("-")[0] === base);
    if (match) return match;
  }
  return null;
}
