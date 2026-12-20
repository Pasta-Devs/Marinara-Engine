import { useCallback, type ReactNode } from "react";
import { findEnglishMessageKey } from "./i18n";
import { useEngineTranslation } from "./use-engine-translation";

/**
 * Maps a canonical-English label to its catalog key and translates it. Both halves read the Engine's catalog, so a
 * host component (Modal's title) inside a package's own provider still gets the Engine's text, not a raw key.
 */
export function useLocalizedUiText() {
  const { t, i18n } = useEngineTranslation();

  return useCallback(
    (englishText: string): string => {
      const key = findEnglishMessageKey(englishText, i18n.resolvedLanguage ?? i18n.language);
      return key ? t(key) : englishText;
    },
    [i18n.language, i18n.resolvedLanguage, t],
  );
}

export function localizeStringNode(node: ReactNode, localize: (englishText: string) => string): ReactNode {
  return typeof node === "string" ? localize(node) : node;
}
