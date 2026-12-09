import { createContext, useContext } from "react";

/**
 * True inside a Modal's content. A picker there opens as a popover next to its field, also on a phone,
 * because S.O.U.P. never stacks two sheets.
 */
export const InsideModalContext = createContext(false);

export const useInsideModal = () => useContext(InsideModalContext);

/**
 * True where a Modal should sit in the page instead of floating over it: a Library page's import strip.
 * The Modal draws its header, content and footer in place, with no backdrop, sheet or focus trap,
 * and opens its first file input straight away. Dialogs nested inside it float as usual.
 */
export const InlineModalContext = createContext(false);
