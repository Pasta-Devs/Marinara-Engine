import { createContext } from "react";

/** The character choosers a group Roleplay message's More menu can open in its place. */
export type OvMenuChooserKind = "hide" | "start" | "speaker";

/**
 * Set by a desktop message "More" menu. When present, "Choose who to hide this from", "Mark as new start" and "Change speaker" in a
 * group chat swap the menu for their character chooser, anchored to the message's ⋯ button. Their own popover was
 * anchored to the menu row, which unmounts as the menu closes, so nothing showed (QC panel 8, V-04).
 */
export const OvMenuChooserContext = createContext<null | ((kind: OvMenuChooserKind) => void)>(null);
