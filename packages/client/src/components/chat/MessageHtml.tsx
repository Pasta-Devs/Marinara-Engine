// The box that shows a chat message made of HTML. `renderContent` in ChatMessage.tsx has cleaned the HTML and its CSS.
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useDismiss } from "../../hooks/use-dismiss";
import { isPopoverOpen, leaveMessageControls, returnToMessageControls } from "../../lib/message-controls";
import { showMessageStyleSheet, type MessageStyleSheet } from "../../lib/message-style-sheets";
import { handleRemoteImageClick } from "../../lib/remote-image-policy";
import { cn } from "../../lib/utils";

export type MessageHtmlProps = {
  html: string;
  sheet: MessageStyleSheet | null;
  /** The prefix of the names in this HTML, which no other message has. */
  id: string;
  /** The text the HTML was made of. What the reader has ticked stays while it is the same. */
  text: string;
  /** Part of a sentence in another message's box. */
  inline?: boolean;
  ref?: RefObject<HTMLDivElement | null>;
};

/**
 * New HTML gets a new box, so the old one can still say what was ticked in it. So does a new text, as of another swipe,
 * whose HTML can be the same when only its CSS differs.
 */
export function MessageHtml(props: MessageHtmlProps) {
  return <MessageHtmlBox key={`${props.text}\n${props.html}`} {...props} />;
}

function MessageHtmlBox({ html, sheet, id, text, inline, ref }: MessageHtmlProps) {
  const ownRef = useRef<HTMLDivElement>(null);
  const box = ref ?? ownRef;
  const popovers = useOpenPopovers(box);

  useLayoutEffect(
    () => (sheet && box.current ? showMessageStyleSheet(box.current.ownerDocument, sheet) : undefined),
    [box, sheet],
  );
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    returnToMessageControls(element, id, text);
    return () => leaveMessageControls(element, id, text);
  }, [box, id, text]);

  const shared = {
    ref: box,
    "data-message-html": "",
    onClick: handleRemoteImageClick,
    dangerouslySetInnerHTML: { __html: html },
  };
  return (
    <>
      {inline ? (
        <span {...shared} className={sheet?.scopeClass} />
      ) : (
        <div
          {...shared}
          className={cn("mari-html-content relative !overflow-hidden !contain-paint", sheet?.scopeClass)}
        />
      )}
      {popovers.map((popover) => (
        <OpenPopover key={popover.id} element={popover} />
      ))}
    </>
  );
}

/** The pop-ups of the message that are open now. The browser opens and closes them. */
function useOpenPopovers(box: RefObject<HTMLElement | null>): HTMLElement[] {
  const [open, setOpen] = useState<HTMLElement[]>([]);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element?.querySelector("[popover]")) return;
    const update = () => {
      const now = [...element.querySelectorAll<HTMLElement>("[popover]")].filter(isPopoverOpen);
      setOpen((before) =>
        now.length === before.length && now.every((popover, at) => popover === before[at]) ? before : now,
      );
    };
    // `toggle` does not bubble. A <details> sends it as well.
    element.addEventListener("toggle", update, true);
    return () => element.removeEventListener("toggle", update, true);
  }, [box]);
  return open;
}

/**
 * Makes an open pop-up a layer of the app, like its own menus: Escape and the back button close it and nothing under it,
 * and the press beside it that closes it presses nothing else.
 */
function OpenPopover({ element }: { element: HTMLElement }) {
  const ref = useRef(element);
  useDismiss(ref, true, () => isPopoverOpen(element) && element.hidePopover(), { swallowOutsideClick: true });
  return null;
}
