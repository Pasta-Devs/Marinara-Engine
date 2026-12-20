import { useTranslation } from "react-i18next";
import { i18n } from "./engine-i18n";

/**
 * `useTranslation` bound to the Engine's own i18n instance. Components the host hands to packages
 * (`__MARINARA_HOST__.components`) translate with it, so their labels resolve from Engine resources even inside a
 * package's own `I18nextProvider`, while the package's children keep the package's provider. In the Engine itself it is
 * the same instance `useTranslation` finds. The namespace is named too: a package provider's `defaultNS` would
 * otherwise send Engine keys to the package's namespace.
 */
export function useEngineTranslation() {
  return useTranslation("translation", { i18n });
}
