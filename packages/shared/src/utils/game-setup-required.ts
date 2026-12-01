/**
 * The fields a game setup reply must have before it can start a game. The server rejects a setup without them, and
 * the JSON repair dialog checks the same list while the player edits, so it never calls a reply "valid" that the
 * server will then refuse (phone panel p8-09).
 */
export function findMissingGameSetupFields(setupData: unknown): string[] {
  const setup =
    setupData && typeof setupData === "object" && !Array.isArray(setupData)
      ? (setupData as Record<string, unknown>)
      : {};
  const missing: string[] = [];
  if (!setup.storyArc) missing.push("storyArc");
  if (!setup.worldOverview) missing.push("worldOverview");
  if (!Array.isArray(setup.plotTwists) || setup.plotTwists.length === 0) missing.push("plotTwists");
  const startingNpcs = setup.startingNpcs;
  if (!Array.isArray(startingNpcs) || startingNpcs.length === 0) {
    missing.push("startingNpcs");
  } else {
    for (let index = 0; index < startingNpcs.length; index++) {
      const npc = startingNpcs[index];
      const name = npc && typeof npc === "object" && !Array.isArray(npc) ? (npc as Record<string, unknown>).name : null;
      if (typeof name !== "string" || !name.trim()) missing.push(`startingNpcs[${index}].name`);
    }
  }
  return missing;
}
