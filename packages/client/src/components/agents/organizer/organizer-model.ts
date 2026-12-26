import {
  CAPABILITY_STORE_SECTIONS,
  compareCapabilityPackageVersions,
  type CapabilityStoreSection,
  type InstalledCapabilityPackage,
  type StampedCapabilityCatalogPackage,
} from "@marinara-engine/shared";
import { isAppCapabilityPackage, packageRunsHere } from "../../../hooks/use-capability-packages";
import { capabilityPackageAssetUrl } from "../../../lib/capability-package-assets";

export type OrganizerEntry = StampedCapabilityCatalogPackage;

/** "more" holds catalog entries without store data (custom catalogs, older Agents builds). */
export type OrganizerSectionId = CapabilityStoreSection | "more";
export const ORGANIZER_SECTIONS: readonly OrganizerSectionId[] = [...CAPABILITY_STORE_SECTIONS, "more"];

export type OrganizerPage =
  | { kind: "home" }
  | { kind: "updates" }
  /** New layout: Custom sources (GitHub agent repositories) as a page of its own. */
  | { kind: "sources" }
  | { kind: "installed" }
  | { kind: "notInstalled" }
  | { kind: "section"; id: OrganizerSectionId }
  | { kind: "agent"; id: string };

export function sectionOf(entry: OrganizerEntry): OrganizerSectionId {
  if (entry.store) return entry.store.section;
  if (isAppCapabilityPackage(entry.manifest)) return "apps";
  return sectionOfAgentCategory(entry.category);
}

/** The Agents page section for an agent the catalog doesn't place: its Writer or Tracker group, else More agents. */
export function sectionOfAgentCategory(category: string | undefined): OrganizerSectionId {
  if (category === "writer") return "writing";
  if (category === "tracker") return "trackers";
  return "more";
}

export const sectionLabelKey = (id: OrganizerSectionId) => `ui.agents.organizer.sections.${id}.title`;
export const sectionHintKey = (id: OrganizerSectionId) => `ui.agents.organizer.sections.${id}.hint`;

export type OrganizerType = "app" | "game" | "rules" | "experience" | "agent";

export function typeOf(entry: OrganizerEntry): OrganizerType {
  const { manifest } = entry;
  if (isAppCapabilityPackage(manifest)) return "app";
  if (manifest.kind.includes("ruleset")) return "rules";
  if (manifest.kind.includes("experience")) return "experience";
  if (manifest.kind.includes("turn-game") || entry.store?.section === "games") return "game";
  return "agent";
}

export const typeLabelKey = (type: OrganizerType) => `ui.agents.organizer.types.${type}`;

/** The short line on rows and cards: the store tagline, else the first sentence of the description. */
export function taglineOf(entry: OrganizerEntry, description = entry.manifest.description): string {
  if (entry.store?.tagline) return entry.store.tagline;
  const sentence = description.split(/(?<=\.)\s/)[0] ?? "";
  return sentence.length > 90 ? `${sentence.slice(0, 89)}…` : sentence;
}

/**
 * How many agents an Installed search matches that aren't installed, so an empty Installed search can offer the same
 * search on Available. Zero without a search or off the Installed tab. `needle` is the trimmed, lowercased search.
 */
export function availableSearchMatchCount(
  entries: readonly OrganizerEntry[],
  installedIds: { has(id: string): boolean },
  needle: string,
  tab: string,
): number {
  if (!needle || tab !== "installed") return 0;
  return entries.filter(
    (entry) =>
      !installedIds.has(entry.manifest.id) &&
      [entry.manifest.name, entry.manifest.id, entry.manifest.description, taglineOf(entry)]
        .join(" ")
        .toLowerCase()
        .includes(needle),
  ).length;
}

/** The store logo first; an installed app without one shows its Home tab icon, then the cover. */
export function iconOf(entry: OrganizerEntry, installed?: InstalledCapabilityPackage): string | undefined {
  if (entry.store?.iconUrl) return entry.store.iconUrl;
  const tabIcon = installed?.manifest.contributions?.homeBrowserTab?.iconPaths?.[0];
  if (installed && tabIcon && isAppCapabilityPackage(installed.manifest)) {
    return capabilityPackageAssetUrl(installed.id, installed.version, tabIcon);
  }
  return entry.iconUrl;
}

/** Why an installed package needs a look (may be empty), or null when it runs fine. */
export function checkReasonOf(installed?: InstalledCapabilityPackage): string | null {
  // Off on this phone, which its row says; there is nothing to check.
  if (installed && !packageRunsHere(installed)) return null;
  // Start errors are runtime text for developers; readiness errors are written for users.
  if (installed?.status === "error") return "";
  if (installed?.readiness === "error") return installed.readinessError ?? "";
  return null;
}

export function hasUpdate(entry: OrganizerEntry, installed?: InstalledCapabilityPackage): boolean {
  return Boolean(
    installed &&
    packageRunsHere(entry) &&
    compareCapabilityPackageVersions(entry.manifest.version, installed.version) > 0,
  );
}

/** Whether an iPhone offers to download an installed package again, because it did not download it itself (#11634). The
 *  catalog must have that version or a newer one; a package that left the catalog has no address to download. */
export function getsAgain(entry: OrganizerEntry, installed?: InstalledCapabilityPackage): boolean {
  return Boolean(
    installed?.notDownloadedHere &&
    entry.artifact.url &&
    packageRunsHere(entry) &&
    compareCapabilityPackageVersions(entry.manifest.version, installed.version) >= 0,
  );
}

/** Why a package is off on this phone, as a localization key, or null where it runs: always null on a computer.
 *  Read from the installed version, else from the one the catalog would install. */
export function offReasonKey(entry: OrganizerEntry, installed?: InstalledCapabilityPackage): string | null {
  if (packageRunsHere(installed ?? entry)) return null;
  if (getsAgain(entry, installed)) return "ui.agents.organizer.notDownloadedHere";
  if (installed?.notDownloadedHere && packageRunsHere({ manifest: installed.manifest })) {
    return "ui.agents.organizer.notDownloadedHereGone";
  }
  return hasUpdate(entry, installed)
    ? "ui.agents.organizer.phoneVersionInUpdate"
    : "ui.agents.organizer.noPhoneVersion";
}

/** The same order, with the entries this phone cannot run last. */
export const runnableFirst = <Entry extends OrganizerEntry>(entries: readonly Entry[]): Entry[] => [
  ...entries.filter(packageRunsHere),
  ...entries.filter((entry) => !packageRunsHere(entry)),
];

/** Featured order from the store; packages without one never appear on the Featured row. */
export function featuredEntries(entries: readonly OrganizerEntry[]): OrganizerEntry[] {
  return entries
    .filter((entry) => entry.store?.featured)
    .sort((left, right) => left.store!.featured! - right.store!.featured!);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export type CatalogMode = "conversation" | "roleplay" | "game";

const OFFICIAL_PACKAGE_MODES: Readonly<Record<string, readonly CatalogMode[]>> = Object.freeze({
  beholder: ["roleplay"],
  "card-evolution-auditor": ["roleplay"],
  continuity: ["roleplay"],
  "knowledge-retrieval": ["roleplay"],
  "knowledge-router": ["roleplay"],
  director: ["roleplay"],
  "prose-guardian": ["roleplay"],
  background: ["roleplay"],
  "character-tracker": ["roleplay"],
  "custom-tracker": ["roleplay"],
  "inventory-tracker": ["roleplay"],
  quartermaster: ["roleplay"],
  "relationship-tracker": ["roleplay"],
  "memory-nag": ["roleplay"],
  "long-term-memory": ["conversation", "roleplay", "game"],
  expression: ["roleplay"],
  "gacha-forge": ["conversation", "roleplay", "game"],
  "hierarchical-maps": ["roleplay", "game"],
  "persona-stats": ["roleplay"],
  quest: ["roleplay"],
  "world-state": ["roleplay"],
  "2d-avatars": ["roleplay", "game"],
  "3d-avatars": ["roleplay", "game"],
  blackjack: ["conversation"],
  eightball: ["conversation"],
  chess: ["conversation"],
  combat: ["roleplay"],
  "conversation-calls": ["conversation"],
  cyoa: ["roleplay"],
  "echo-chamber": ["roleplay"],
  haptic: ["conversation", "roleplay", "game"],
  illustrator: ["conversation", "roleplay", "game"],
  storyboard: ["roleplay", "game"],
  html: ["roleplay"],
  "lorebook-keeper": ["roleplay", "game"],
  noodle: ["conversation", "roleplay", "game"],
  slurp: ["conversation", "roleplay", "game"],
  spotify: ["conversation", "roleplay", "game"],
  poker: ["conversation"],
  "rock-paper-scissors": ["conversation"],
  "ruleset-5e-2014": ["game"],
  "tic-tac-toe": ["conversation"],
  uno: ["conversation"],
  wordle: ["conversation"],
});

export const MODE_BADGES: Record<CatalogMode, { labelKey: string; className: string }> = {
  conversation: {
    labelKey: "ui.agents.agentcatalogview.conversationMode",
    className:
      "border-[color-mix(in_srgb,var(--mari-logo-cyan)_55%,var(--border))] bg-[color-mix(in_srgb,var(--mari-logo-cyan)_18%,transparent)]",
  },
  roleplay: {
    labelKey: "ui.agents.agentcatalogview.roleplayMode",
    className:
      "border-[color-mix(in_srgb,var(--mari-logo-orange)_55%,var(--border))] bg-[color-mix(in_srgb,var(--mari-logo-orange)_18%,transparent)]",
  },
  game: {
    labelKey: "ui.agents.agentcatalogview.gameMode",
    className:
      "border-[color-mix(in_srgb,var(--marinara-chat-chrome-accent)_55%,var(--border))] bg-[color-mix(in_srgb,var(--marinara-chat-chrome-accent)_18%,transparent)]",
  },
};

export function packageModes(packageId: string): readonly CatalogMode[] {
  return OFFICIAL_PACKAGE_MODES[packageId] ?? [];
}
