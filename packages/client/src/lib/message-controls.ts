// The controls that a chat message's own HTML brings along: buttons, checkboxes, dropdowns, tabs, pop-ups and folds.
// `MessageHtml` marks its box with `data-message-html`.

const CONTROL = "a, button, input, label, select, summary, [tabindex]";

function elementAt(target: EventTarget | null): Element | null {
  // Not `instanceof`: in a popped-out window the element belongs to another page.
  return target && "closest" in target ? (target as Element) : null;
}

/** Whether a pop-up of a message is open. A browser without pop-ups does not know the selector and throws. */
export function isPopoverOpen(element: Element): boolean {
  return "popover" in element && element.matches(":popover-open");
}

/** Whether `target` is in an open pop-up of a message, which is drawn above the app and has nothing to do with the chat. */
export function isInMessagePopover(target: EventTarget | null): boolean {
  const popover = elementAt(target)?.closest("[data-message-html] [popover]");
  return !!popover && isPopoverOpen(popover);
}

/**
 * Whether a click, a tap, a swipe or a key at `target` is for a control in the HTML of a message. The app then does
 * nothing else with it: no edit, no actions, no selection, no other reply. In an open pop-up all of it counts.
 * `own` is a control that the app has put into the message, and that wants to know about the ones inside it.
 */
export function isMessageControl(target: EventTarget | null, own?: Element): boolean {
  const element = elementAt(target);
  const message = element?.closest("[data-message-html]");
  if (!element || !message) return false;
  const control = element.closest(CONTROL);
  if (own && control === own) {
    const popover = element.closest("[popover]");
    return popover !== null && own.contains(popover) && isPopoverOpen(popover);
  }
  return (control !== null && message.contains(control)) || isInMessagePopover(target);
}

/** Whether a swipe at `target` would scroll something in the HTML of a message sideways. */
export function scrollsSidewaysInMessage(target: EventTarget | null): boolean {
  const element = elementAt(target);
  const message = element?.closest("[data-message-html]");
  if (!message) return false;
  for (let box = element; box && box !== message; box = box.parentElement) {
    if (box.scrollWidth <= box.clientWidth) continue;
    if (/^(?:auto|scroll)$/.test(getComputedStyle(box).overflowX)) return true;
  }
  return false;
}

/** What the message itself brings along, without what the app has put into it, such as a card or a masked phrase. */
export function ownElements(message: Element, selector: string): HTMLElement[] {
  return [...message.querySelectorAll<HTMLElement>(selector)].filter((element) => {
    const slot = element.closest("[data-message-slot]");
    return !slot || !message.contains(slot);
  });
}

const WITH_STATE = "details, input, option, [popover]";
type ControlStates = Array<{ kind: string; on: boolean; isPopoverOpen: boolean }>;

function readControlStates(message: Element): ControlStates {
  return ownElements(message, WITH_STATE).map((element) => ({
    kind: element.localName,
    on:
      element.localName === "input"
        ? (element as HTMLInputElement).checked
        : element.localName === "option"
          ? (element as HTMLOptionElement).selected
          : element.localName === "details" && (element as HTMLDetailsElement).open,
    isPopoverOpen: isPopoverOpen(element),
  }));
}

function writeControlStates(message: Element, states: ControlStates): void {
  const elements = ownElements(message, WITH_STATE);
  if (elements.length !== states.length || elements.some(({ localName }, at) => localName !== states[at]!.kind)) return;
  elements.forEach((element, at) => {
    const { kind, on, isPopoverOpen } = states[at]!;
    if (kind === "input") (element as HTMLInputElement).checked = on;
    else if (kind === "option") (element as HTMLOptionElement).selected = on;
    else if (kind === "details") (element as HTMLDetailsElement).open = on;
    if (isPopoverOpen) element.showPopover();
  });
}

/** What the reader has ticked in a message whose HTML is being written again. Kept for that one moment only. */
const leaving = new Set<{ id: string; text: string; states: ControlStates }>();

/** Remember what is ticked, chosen and open in a message before its HTML goes. */
export function leaveMessageControls(message: Element, id: string, text: string): void {
  const states = readControlStates(message);
  if (states.length === 0) return;
  const entry = { id, text, states };
  leaving.add(entry);
  queueMicrotask(() => leaving.delete(entry));
}

/** Put it back into the new HTML of the same message, unless its text is another one, as after a swipe or an edit. */
export function returnToMessageControls(message: Element, id: string, text: string): void {
  const entry = [...leaving].find((candidate) => candidate.id === id && candidate.text === text);
  if (entry) writeControlStates(message, entry.states);
}
