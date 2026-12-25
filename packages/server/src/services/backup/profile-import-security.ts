// Import Profile's security summary (#10605): what importing a profile quarantines, and the warnings that say so.
import type { DB } from "../../db/connection.js";
import { externalExtensionsPhoneReason } from "../extensions/personal-extension-policy.service.js";
import { planProfileApiConnectionImports, type ProfileApiConnectionImportPlan } from "./profile-rows.js";
import {
  addProfileImportWarning,
  type ProfileImportWarning,
  type ProfileStorageSnapshot,
} from "./profile-archive-rules.js";

export type ProfileImportSecuritySummary = {
  connectionsQuarantined: number;
  customToolsQuarantined: number;
  mariInstructionsQuarantined: number;
  personalExtensionsQuarantined: number;
  customThemesQuarantined: number;
};

export function isProfileImportActiveFlag(value: unknown) {
  return value === true || value === "true" || value === 1 || value === "1";
}

export function buildProfileImportSecuritySummary(
  snapshot: Pick<ProfileStorageSnapshot, "tables">,
  connectionPlans: ProfileApiConnectionImportPlan[],
): ProfileImportSecuritySummary {
  const rows = (tableName: string) => snapshot.tables[tableName] ?? [];
  return {
    connectionsQuarantined: connectionPlans.filter((plan) => !plan.trustedIdentity).length,
    customToolsQuarantined: rows("custom_tools").filter((row) => row.executionType !== "static").length,
    mariInstructionsQuarantined: rows("mari_instructions").filter(
      (row) => isProfileImportActiveFlag(row.enabled) || isProfileImportActiveFlag(row.persistent),
    ).length,
    personalExtensionsQuarantined: rows("installed_extensions").length,
    customThemesQuarantined: rows("custom_themes").filter((row) => isProfileImportActiveFlag(row.isActive)).length,
  };
}

function profileImportCountLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function addProfileImportSecurityWarnings(
  warnings: ProfileImportWarning[],
  summary: ProfileImportSecuritySummary,
) {
  if (summary.connectionsQuarantined > 0) {
    addProfileImportWarning(warnings, {
      type: "connection_credentials_quarantined",
      message: `${profileImportCountLabel(summary.connectionsQuarantined, "imported connection")} had no matching local endpoint. It will stay unavailable until opened, reviewed, and saved; API keys and automatic-selection flags were cleared.`,
    });
  }
  if (summary.customToolsQuarantined > 0) {
    addProfileImportWarning(warnings, {
      type: "custom_tools_quarantined",
      message: `${profileImportCountLabel(summary.customToolsQuarantined, "imported executable custom tool")} will be disabled and denied hidden-context access until reviewed.`,
    });
  }
  if (summary.mariInstructionsQuarantined > 0) {
    addProfileImportWarning(warnings, {
      type: "mari_instructions_quarantined",
      message: `${profileImportCountLabel(summary.mariInstructionsQuarantined, "active Professor Mari memory", "active Professor Mari memories")} will be imported disabled and non-persistent until reviewed.`,
    });
  }
  if (summary.personalExtensionsQuarantined > 0) {
    const extensions = profileImportCountLabel(summary.personalExtensionsQuarantined, "personal extension");
    // An imported extension counts as a third-party one, whoever made it.
    const offOnPhone = externalExtensionsPhoneReason();
    addProfileImportWarning(warnings, {
      type: "personal_extensions_quarantined",
      message: offOnPhone
        ? `${extensions} will be imported disabled and count as third-party ones. ${offOnPhone}`
        : `${extensions} will be imported disabled and require local approval before they can run.`,
    });
  }
  if (summary.customThemesQuarantined > 0) {
    addProfileImportWarning(warnings, {
      type: "custom_themes_quarantined",
      message: `${profileImportCountLabel(summary.customThemesQuarantined, "active custom theme")} will be imported inactive so profile CSS cannot take effect before review.`,
    });
  }
}

export async function addProfileStoragePreviewSecurityWarnings(
  db: DB,
  snapshot: ProfileStorageSnapshot,
  warnings: ProfileImportWarning[],
) {
  const importedConnections = snapshot.tables.api_connections ?? [];
  const connectionPlans = await planProfileApiConnectionImports(db, importedConnections);
  addProfileImportSecurityWarnings(warnings, buildProfileImportSecuritySummary(snapshot, connectionPlans));
}
