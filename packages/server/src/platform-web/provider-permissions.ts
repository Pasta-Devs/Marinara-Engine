// platform/provider-permissions.ts for the phone build (#11270): the answers, in a file beside the phone's other
// settings (device-files.ts), which no table, profile or backup of the Engine holds. A file that cannot be read counts
// as no answers, so the person is asked again and nothing goes out before.
import { z } from "zod";
import type * as Platform from "../platform/provider-permissions.js";
import { deviceFilesRoot, findInfo, PROVIDER_PERMISSIONS_FILE, readSync, writeBytes } from "./device-files.js";
import { resolve } from "./host-path.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./provider-permissions.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const answersSchema = z.record(z.string(), z.boolean());

function readAnswers(): Map<string, boolean> {
  const root = deviceFilesRoot();
  if (root === null) return new Map();
  const path = resolve(root, PROVIDER_PERMISSIONS_FILE);
  if (!findInfo(path)) return new Map();
  try {
    return new Map(Object.entries(answersSchema.parse(JSON.parse(new TextDecoder().decode(readSync(path))))));
  } catch (error) {
    // The logger reads its level from settings this module may load before.
    void import("../lib/logger.js").then(({ logger }) =>
      logger.warn(error, "Ignoring invalid saved permissions for AI providers"),
    );
    return new Map();
  }
}

/** The answers that apply, and those last given, which are what storage gets. Read once the phone's files are open. */
let saved: { answers: Map<string, boolean>; given: Map<string, boolean> } | undefined;
function current() {
  if (saved) return saved;
  const answers = readAnswers();
  const read = { answers, given: new Map(answers) };
  if (deviceFilesRoot() !== null) saved = read;
  return read;
}
let lastSave: Promise<void> = Promise.resolve();

export const providerPermissions: typeof Platform.providerPermissions = {
  answerFor: (host) => current().answers.get(host),
  answeredHosts: () => [...current().answers.keys()],
  // One after the other: a save that began before another had ended would put back what that one changed.
  save(host, allowed) {
    const { answers, given } = current();
    given.set(host, allowed);
    // Taking it back applies at once, also when storage refuses it. A permission waits until storage has it.
    if (!allowed) answers.set(host, false);
    const save = lastSave.then(async () => {
      const file = resolve(deviceFilesRoot()!, PROVIDER_PERMISSIONS_FILE);
      const text = JSON.stringify(Object.fromEntries(given), null, 2) + "\n";
      try {
        await writeBytes(file, new TextEncoder().encode(text), {}, false);
        if (given.get(host) === allowed) answers.set(host, allowed);
      } catch (error) {
        const applies = answers.get(host);
        if (applies === undefined) given.delete(host);
        else given.set(host, applies);
        throw error;
      }
    });
    lastSave = save.catch(() => {});
    return save;
  },
};
