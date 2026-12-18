import { mariDocSources, uniqueMariDocSources, withoutRepeatedMariSources } from "@marinara-engine/shared";
import type { WorkspaceCommandResult } from "./workspace-agent.service.js";

export type MariVoiceDecision = {
  preset: string;
  path: "direct" | "guide" | "help" | "work" | "fallback" | "skipped";
  reason?: string;
  guideDeclined?: string;
  scope?: "location" | "procedure";
};

/** The model's citation text can be discarded, but it cannot grant a link. */
export function mariGuideAnswer(record: string, results: readonly WorkspaceCommandResult[]) {
  const reads = results.filter((result) => result.success && result.name === "docs_read");
  if (!reads.length && !record.includes("docs/")) return { text: record, hasSources: false };
  const entries = uniqueMariDocSources(
    reads
      .flatMap((read) => (read.guide ? [read.guide] : []))
      .filter(({ path }) => path.startsWith("docs/"))
      .map(({ path, heading }) => ({ path: path.slice(5), heading })),
  ).slice(0, 3);
  const footer = entries.map(({ heading, path }) => `${heading} · \`docs/${path}\``).join("\n");
  const citation = mariDocSources(record);
  const prose = citation ? record.trimEnd().slice(0, -citation.footer.length).trimEnd() : record;
  const body = withoutRepeatedMariSources(prose, entries);
  return { text: footer ? body + "\n\n" + footer : body, hasSources: Boolean(footer) };
}
