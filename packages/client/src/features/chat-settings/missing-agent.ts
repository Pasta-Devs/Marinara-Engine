/** An agent a Chat settings search result belongs to that the chat has not added (p3-01). */
export type MissingChatAgent = { id: string; name: string; installed: boolean };

/**
 * The agent a found setting belongs to, when the chat has not added it: installed (offer Add) or only in the catalog
 * (offer Get). Null for a setting outside the agents sections, an agent the chat has, or one nobody knows.
 */
export function missingChatAgent(
  sectionId: string,
  card: string,
  activeAgentIds: unknown,
  installed: readonly { id: string; name: string }[] | undefined,
  catalog: { packages: readonly { manifest: { id: string; name: string } }[] } | undefined,
): MissingChatAgent | null {
  if (!sectionId.endsWith("agents")) return null;
  if (Array.isArray(activeAgentIds) && activeAgentIds.includes(card)) return null;
  const manifest = installed?.find((agent) => agent.id === card);
  if (manifest) return { id: card, name: manifest.name, installed: true };
  const entry = catalog?.packages.find((pkg) => pkg.manifest.id === card);
  return entry ? { id: card, name: entry.manifest.name, installed: false } : null;
}
