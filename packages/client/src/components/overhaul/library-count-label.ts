// What a Library section's count counts, said in words ("1 connection", "2 chat setups and Image settings"). The
// Connections count is connections (saved keys or addresses) while its page also says how many models, and the Chat setups count includes the
// Image settings row, which isn't a chat setup (QC panel 7, p2-10).

/** Sections whose count names its unit on hover. */
export const LIBRARY_COUNT_UNITS = [
  "characters",
  "personas",
  "lorebooks",
  "presets",
  "profiles",
  "regex",
  "connections",
  "agents",
  "tools",
] as const;

type Translate = (key: string, options: { count: number }) => string;

export function libraryCountLabel(t: Translate, id: string, count: number | undefined): string | undefined {
  if (count === undefined || !(LIBRARY_COUNT_UNITS as readonly string[]).includes(id)) return undefined;
  // The Image settings row is counted but named, not counted as a chat setup.
  if (id === "profiles") return t("ui.overhaul.librarynav.countTitle.profiles", { count: Math.max(0, count - 1) });
  return t(`ui.overhaul.librarynav.countTitle.${id}`, { count });
}
