import { createContext, useContext, type PointerEvent } from "react";

/**
 * What a section editor's header needs from its float host (layout/EditorFloatHost, #10447). Null outside a host, such
 * as the connection editor's own window; on phones the host is there but cannot float.
 */
export interface EditorFloatControls {
  /** Floating over the chat now: the host's bar holds Close, so the header drops its own. */
  floating: boolean;
  /** On the full page where it can float (a computer): the header shows Float and tears off when pulled. */
  canFloat: boolean;
  float: () => void;
  /** The Float button's name, like the panels' own ("Float Character", "Float Agent"). */
  floatLabel: string;
  /** The header's press: pulled far enough, the editor tears off into its window under the pointer. */
  onHeaderPointerDown: (event: PointerEvent<HTMLElement>) => void;
}

export const EditorFloatContext = createContext<EditorFloatControls | null>(null);

export const useEditorFloatControls = () => useContext(EditorFloatContext);
