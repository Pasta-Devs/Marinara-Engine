// A game set up with the Setting box left empty is sent to the Game Master as "A fantasy world" (from its first
// genre). That text is a stand-in, not something the player wrote: it is not shown as the game's setting or used
// as its name (QC panel 8, p11-21).

/** The setting a game gets when the Setting box is left empty. */
export function filledInGameSetting(genres: readonly string[]): string {
  return `A ${(genres[0] ?? "fantasy").toLowerCase()} world`;
}

/** The setting the player chose, or null when it is empty or only the filled-in stand-in. */
export function chosenGameSetting(config: { setting?: unknown; genre?: unknown } | null | undefined): string | null {
  const setting = typeof config?.setting === "string" ? config.setting.replace(/\s+/g, " ").trim() : "";
  if (!setting) return null;
  const genre = typeof config?.genre === "string" ? config.genre : "";
  const firstGenre = genre.split(",")[0]?.trim();
  const standIn = filledInGameSetting(firstGenre ? [firstGenre] : []);
  return setting.toLowerCase() === standIn.toLowerCase() ? null : setting;
}
