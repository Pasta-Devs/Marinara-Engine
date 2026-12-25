import { z } from "zod";

/**
 * What a phone's own Engine can switch in Settings where a computer has a line in its .env (#11607), each true for on.
 * The phone keeps the switches a person has set in one file in its data folder (platform-web/env.ts in the server), and
 * a switch left out of it keeps its default. A new switch needs a name here, its variable below and its state in
 * admin.routes.ts.
 */
export const phoneSwitchesSchema = z
  .object({ notices: z.boolean(), modelListRefresh: z.boolean(), customToolScripts: z.boolean() })
  .partial();
export type PhoneSwitches = Required<z.infer<typeof phoneSwitchesSchema>>;

const PHONE_SWITCH_ENV: Record<keyof PhoneSwitches, string> = {
  notices: "MARINARA_NOTICES_ENABLED",
  modelListRefresh: "MODEL_CATALOG_REFRESH",
  customToolScripts: "CUSTOM_TOOL_SCRIPT_ENABLED",
};

/** The switches a person has set, as the variables they stand for. */
export function phoneSwitchEnv(switches: Partial<PhoneSwitches>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(switches).map(([name, on]) => [PHONE_SWITCH_ENV[name as keyof PhoneSwitches], String(on)]),
  );
}
