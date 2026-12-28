// Where a phone's app encrypts the saved API keys and other secrets itself, with the system's own code and a key the
// core never sees (#11270). The iPhone app does: it hands this over before the files open, and its half is
// mobile/core/ios-secrets.mjs. Android's hands over nothing, and the core keeps its key in the data folder, as a
// computer does.
//
//   provideHostSecrets({ seal, open, derive });
//   await openDeviceFiles(backend, "/packages/server/data");
//   const core = await startCore();         all from core-entry.ts

/**
 * What the app does. Each call answers at once, as utils/crypto.ts's callers need, and throws when the app cannot reach
 * its key now: a secret then counts neither as opened nor as lost.
 */
export interface HostSecrets {
  /** Encrypts a text as platform/secret-cipher.ts does: "iv:encrypted:authTag" in hex. */
  seal(plaintext: string): string;
  /** The text of what seal() or a core with a key file encrypted, or null when none of the app's keys opens it. */
  open(sealed: string): string | null;
  /** The HMAC-SHA-256 of `purpose` under the app's key. */
  derive(purpose: string): Uint8Array;
}

let handedOver: HostSecrets | undefined;

/** Hands the core the app's encryption. Call it once, before the files open; a second call throws. */
export function provideHostSecrets(secrets: HostSecrets): void {
  if (handedOver) throw new Error("The phone host's encryption was already handed over");
  handedOver = secrets;
}

/** The app's encryption, or undefined where the core does its own. */
export const hostSecrets = (): HostSecrets | undefined => handedOver;
