// A card library filling the window. It holds no copy of the panel: the panel's one instance (PanelHome) moves in,
// so search, open folders, selection and filters carry over both ways.
import { useCallback } from "react";
import { useUIStore } from "../../stores/ui.store";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { Modal } from "../ui/Modal";
import { PANEL_CONFIG } from "./panel-config";
import { PanelSlot } from "./PanelHome";

export function LibraryFullscreen() {
  const localize = useLocalizedUiText();
  const kind = useUIStore((s) => s.libraryFullscreen);
  const close = useCallback(() => useUIStore.getState().setLibraryFullscreen(null), []);
  if (!kind) return null;
  return (
    <Modal
      open
      onClose={close}
      title={localize(PANEL_CONFIG[kind]!.title)}
      dataComponent="LibraryFullscreen"
      width="max-w-none"
      mobileFullscreen
      contentClassName="!p-0 [scrollbar-gutter:stable]"
    >
      <div
        data-panel-key={kind}
        // Characters scrolls inside itself; the other two scroll in this box, as they do in the sidebar.
        className="mari-right-panel-content mari-chrome-token-scope flex h-full min-h-0 flex-col [&>*]:min-h-0 [&>*]:flex-1"
      >
        <PanelSlot id={kind} layout="medium" front />
      </div>
    </Modal>
  );
}
