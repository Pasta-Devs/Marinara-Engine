import { personaStatBarSchema, type PersonaStatBar } from "@marinara-engine/shared";
import { parseStateDraft } from "./state-editor/state-editor-json";

export type PersonaBarsJsonParse =
  | { ok: true; bars: PersonaStatBar[] }
  | { ok: false; error: "json"; detail: string }
  | { ok: false; error: "notList" }
  | { ok: false; error: "bar"; row: number };

/**
 * Status Bars typed or pasted as JSON (#10514): a list of `{ name, value, max, color }` rows. Each row is checked
 * with the schema the persona save uses, and its max must be at least 1, as the Fields view keeps it. The first
 * problem is returned instead of the bars, so a bad paste saves nothing. `row` counts from 1.
 */
export function parsePersonaBarsJson(text: string): PersonaBarsJsonParse {
  const parsed = parseStateDraft(text);
  if (!parsed.ok) return { ok: false, error: "json", detail: parsed.error };
  if (!Array.isArray(parsed.value)) return { ok: false, error: "notList" };
  const bars: PersonaStatBar[] = [];
  for (const [index, row] of parsed.value.entries()) {
    const bar = personaStatBarSchema.safeParse(row);
    if (!bar.success || bar.data.max < 1) return { ok: false, error: "bar", row: index + 1 };
    bars.push(bar.data);
  }
  return { ok: true, bars };
}
