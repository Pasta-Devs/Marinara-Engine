// Loads the English interface texts, which the browser loads at startup: without them the client's `translate` answers
// with the key itself. Import it for its effect.
import { readFileSync } from "node:fs";
import { i18n } from "../../../packages/client/src/localization/i18n.js";

i18n.addResourceBundle(
  "en",
  "translation",
  JSON.parse(
    readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  ),
);
