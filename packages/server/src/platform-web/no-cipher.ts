// @noble/ciphers in the iPhone's bundle (scripts/build-web-core.mjs --iphone). The iPhone's app encrypts for the core
// with iOS's own code (host-secrets.ts), so the core brings no cipher of its own there.
export const gcm = (): never => {
  throw new Error("The core has no cipher on an iPhone: the app encrypts, and handed over no provideHostSecrets()");
};
