import {
  mariDocSource,
  uniqueMariDocSources,
  type MariDocSource,
  type MariWorkspaceToolTrace,
} from "@marinara-engine/shared";

type DocTool = Pick<MariWorkspaceToolTrace, "name" | "input" | "output" | "status">;

/** Both live steps and saved traces carry the canonical path and heading at the top of the read. */
export function mariReadLink(tool: DocTool): MariDocSource | null {
  if (tool.status !== "done" || (tool.name !== "docs_read" && tool.name !== "read")) return null;
  const input = tool.input as { path?: unknown; heading?: unknown } | undefined;
  if (tool.name === "docs_read") {
    const read = /^Source: (.+)\r?\nHeading: (.+)\r?$/mu.exec(tool.output ?? "");
    if (read) return read[1]!.startsWith("docs/") ? mariDocSource(read[1]!, read[2]) : null;
  }
  if (typeof input?.path !== "string" || !/^(\.\/)?docs\//u.test(input.path)) return null;
  return mariDocSource(input.path, typeof input.heading === "string" ? input.heading : undefined);
}

export function mariSearchLinks(tool: DocTool): MariDocSource[] {
  if (tool.status !== "done" || tool.name !== "docs_search") return [];
  const entries: MariDocSource[] = [];
  const match = /^\d+\. Source: (docs\/[^\r\n]+?) — Heading: (.+?) — Line: \d+\r?$/gmu;
  for (const row of (tool.output ?? "").matchAll(match)) {
    const entry = mariDocSource(row[1]!, row[2]);
    if (entry) entries.push(entry);
  }
  return uniqueMariDocSources(entries);
}
