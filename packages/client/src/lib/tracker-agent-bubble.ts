import { isNamedTrackerRow, personaStatComparableName, resolveTrackerRowsUpdate } from "@marinara-engine/shared";

/** Activity previews show changed rows through the same array/incremental resolver as tracker writes. */
export function formatTrackerAgentBubble(
  type: "persona-stats" | "character-tracker",
  data: Record<string, unknown>,
): string | null {
  const rows =
    resolveTrackerRowsUpdate(
      type === "persona-stats" ? data.stats : data.presentCharacters,
      [],
      type === "persona-stats" ? "name" : "characterId",
      undefined,
      type === "persona-stats" ? personaStatComparableName : undefined,
    ) ?? [];
  if (type === "character-tracker") {
    const names = rows
      .filter(isNamedTrackerRow)
      .map((row) => `${typeof row.emoji === "string" && row.emoji ? `${row.emoji} ` : "👤 "}${row.name}`);
    return names.length > 0 ? names.join(", ") : null;
  }
  const parts: string[] = typeof data.status === "string" && data.status ? [data.status] : [];
  for (const row of rows) {
    if (!isNamedTrackerRow(row) || (typeof row.value !== "number" && typeof row.value !== "string")) continue;
    // Incremental rows usually omit max; don't invent a 100-point maximum in the preview.
    const maximum = typeof row.max === "number" && Number.isFinite(row.max) ? `/${row.max}` : "";
    parts.push(`${row.name}: ${row.value}${maximum}`);
  }
  return parts.length > 0 ? `📊 ${parts.join(" · ")}` : null;
}
