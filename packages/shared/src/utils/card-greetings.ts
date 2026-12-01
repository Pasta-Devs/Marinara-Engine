/**
 * A card without its blank alternate and group-only greetings. A greeting added and left empty would reach
 * other apps as a blank swipe (QC panel 3, p3-13), and Marinara skips it anyway. Returns the same object when
 * there is nothing to drop.
 */
export function withoutBlankGreetings<T extends object>(data: T): T {
  let next = data;
  for (const field of ["alternate_greetings", "group_only_greetings"] as const) {
    const list = (data as Record<string, unknown>)[field];
    if (!Array.isArray(list)) continue;
    const kept = list.filter((greeting) => typeof greeting === "string" && greeting.trim() !== "");
    if (kept.length !== list.length) next = { ...next, [field]: kept };
  }
  return next;
}
