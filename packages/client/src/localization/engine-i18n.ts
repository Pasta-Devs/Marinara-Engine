import { createInstance } from "i18next";

/**
 * The Engine's i18n instance. `./i18n` configures it at startup; this module only creates it, so a component can bind
 * to it (`useEngineTranslation`) without importing the localization setup and everything that setup loads.
 */
export const i18n = createInstance();
