import { isMobileShellViewport, useUIStore } from "../../stores/ui.store";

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

/**
 * Whether the agents section shows "No agents downloaded yet" in place of its cards. A game never does: Game mode's
 * own features (Game Illustrator, Music DJ, Session Keeper) are built in, so its cards stay with nothing downloaded.
 */
export function showsNoAgentsDownloaded(availableAgentCount: number, isGame: boolean): boolean {
  return availableAgentCount === 0 && !isGame;
}

/**
 * The Gallery's greyed-out Illustrate and Background: "Get Illustrator" opens the agent catalog at Illustrator to
 * install it. On a phone the Agents panel stays shut, or it would be where back lands instead of Chat settings.
 */
export function openIllustratorCatalog(): void {
  const ui = useUIStore.getState();
  if (!isMobileShellViewport()) ui.openRightPanel("agents");
  ui.openAgentCatalog("illustrator");
}
