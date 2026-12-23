// The phone host's one way to give the core its settings (#11270). On a computer the server reads them from its
// environment and its .env file; a phone has neither, so the app keeps them and hands them over here, once, before it
// loads the core. They are the same names and text values a .env holds (LOG_LEVEL, CHAT_GENERATION_TIMEOUT_MS, ...),
// and a name left out reads as unset there: the core then uses the default a fresh install uses.
//
//   provideHostSettings(await appStorage.readSettings());
//   const core = await startCore();         both from core-entry.ts
//
// The core reads them when it loads (platform-web/env.ts puts them where the computer's .env goes), so a core loaded
// first fails at once with the message below, and the settings cannot change once the core has them.

/** Settings as a .env holds them: a name and its text. */
export type HostSettings = Readonly<Record<string, string>>;

let handedOver: HostSettings | undefined;

/** Hands the core its settings. Call it once, before the core loads; a second call throws. */
export function provideHostSettings(settings: HostSettings): void {
  if (handedOver) throw new Error("The phone host's settings were already handed over");
  if (settings === null || typeof settings !== "object" || Array.isArray(settings)) {
    throw new TypeError("The phone host's settings must be an object of names and text values");
  }
  for (const [name, value] of Object.entries(settings)) {
    if (typeof value !== "string") throw new TypeError(`The phone host's setting ${name} is not text`);
  }
  handedOver = Object.freeze({ ...settings });
}

/** One setting the host handed over, or undefined when it names none or has handed over nothing yet. */
export function hostSetting(name: string): string | undefined {
  return handedOver?.[name];
}

/** The settings the host handed over. Throws when it has not, so the core never starts on silent defaults. */
export function readHostSettings(): HostSettings {
  if (!handedOver) {
    throw new Error(
      "The core was loaded before the phone host handed over its settings: call provideHostSettings() from " +
        "platform-web/host-settings.ts first",
    );
  }
  return handedOver;
}
