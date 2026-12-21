// platform/local-models/local-model-memory.ts for the phone build (#11270). Local models need a computer, so there are
// no saved local-model settings and no memory reading to weigh a model against.
import type * as Platform from "../../platform/local-models/local-model-memory.js";
import { refuse } from "../not-available.js";
import type { WebVersionOf } from "../shape.js";
import type * as Web from "./local-model-memory.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Running local models";

/** Null: no settings were saved, so services/sidecar/local-model-manager.ts uses its defaults. */
export const readLocalModelSettingsText: typeof Platform.readLocalModelSettingsText = () => null;
export const writeLocalModelSettingsText: typeof Platform.writeLocalModelSettingsText = () => refuse(FEATURE);
/**
 * A web view does not tell a page the device's memory, and the total has no "not known" value, so this refuses.
 * services/sidecar/sidecar-parallel.ts answers "one at a time" on a phone before it asks.
 */
export const systemTotalBytes: typeof Platform.systemTotalBytes = () => refuse(FEATURE);
export const isAppleSilicon: typeof Platform.isAppleSilicon = () => false;
/** Null, as when the memory cannot be read. */
export const readMemoryFor: typeof Platform.readMemoryFor = async () => null;
export const readMemoryNow: typeof Platform.readMemoryNow = () => null;

/**
 * The same parser as the platform module's, which services/sidecar/local-model-manager.ts exports. Repeated because
 * that module cannot be imported without Node; scripts/regressions/server/web-core-off-switches.regression.ts keeps
 * the two equal.
 */
export const parseVmStat: typeof Platform.parseVmStat = (output) => {
  const pageSize = Number(/page size of (\d+) bytes/u.exec(output)?.[1] ?? 0);
  if (!pageSize) return null;
  const pages = (name: string) => Number(new RegExp(`${name}:\\s+(\\d+)`, "u").exec(output)?.[1] ?? 0);
  return (
    (pages("Pages free") + pages("Pages inactive") + pages("Pages purgeable") + pages("Pages speculative")) * pageSize
  );
};
