// The core's start-up phases in the order a computer has always run them (packages/server/src/core-startup.ts).
// server/startup-sequence pins a computer's buildApp() to this list, and server/web-core-first-boot holds the phone's
// boot to the same steps.
export const CORE_STARTUP_PHASES = [
  "storage.open",
  "seed.preset",
  "seed.mari",
  "seed.connection",
  "migrate.nanogpt-caching",
  "migrate.connection-accounts",
  "migrate.model-stars",
  "seed.regex",
  "migrate.extended-descriptions",
  "migrate.lorebook-folder-references",
  "migrate.preset-folder-references",
  "migrate.card-library-folders",
  "migrate.summary-entries",
  "migrate.linked-roleplay-in-story",
  "migrate.tts-audio",
  "migrate.generative-audio",
  "migrate.tripo-key",
  "seed.backgrounds",
  "seed.game-assets",
  "assets.manifest",
  "gallery.recover",
  "extensions.trust",
  "routes.register",
  "capabilities.start",
  "extensions.start",
  "capabilities.agents",
  "migrate.agent-prompts",
] as const;

// A computer only marks its packages as starting before it listens. They load afterwards, followed by the
// agents, so buildApp() alone records these.
export const COMPUTER_STARTUP_PHASES = [
  ...CORE_STARTUP_PHASES.slice(0, CORE_STARTUP_PHASES.indexOf("capabilities.start")),
  "capabilities.mark",
  "extensions.start",
];
