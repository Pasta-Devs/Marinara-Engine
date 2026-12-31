// platform/secret-cipher.ts for the phone build (#11270). The iPhone's app encrypts for the core (host-secrets.ts): the
// key is in the iPhone's keychain, and the code is iOS's. Where the app does not, as on Android, the core does it as on a
// computer.
import { Buffer } from "./node/globals.js";
import * as Own from "../platform/secret-cipher.js";
import { hostSecrets } from "./host-secrets.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./secret-cipher.js";

export type Shape = WebVersionOf<typeof Web, typeof Own>;

export const keyStaysBehind: typeof Own.keyStaysBehind = () => hostSecrets() !== undefined;

export const sealSecret: typeof Own.sealSecret = (plaintext) => {
  const app = hostSecrets();
  return app ? app.seal(plaintext) : Own.sealSecret(plaintext);
};

export const openSecret: typeof Own.openSecret = (sealed) => {
  const app = hostSecrets();
  return app ? app.open(sealed) : Own.openSecret(sealed);
};

export const deriveServerKey: typeof Own.deriveServerKey = (purpose) => {
  const app = hostSecrets();
  return app ? Buffer.from(app.derive(purpose)) : Own.deriveServerKey(purpose);
};
