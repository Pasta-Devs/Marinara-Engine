import { useTranslation as useUiTranslation } from "react-i18next";

/** What a lazy right-panel page shows while its code loads (the sidebar, and floating Settings). */
export function PanelFallback() {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="mari-chrome-text-muted flex h-full items-center justify-center text-sm">
      {localizeUi("ui.characters.characterlibraryview.loading")}
    </div>
  );
}
