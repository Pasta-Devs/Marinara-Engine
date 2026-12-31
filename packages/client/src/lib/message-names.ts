// The names in a message's own HTML and CSS. A label, a pop-up button and a group of radio buttons find each other by
// names that the whole page shares, and the app reads its own `data-*` attributes from whatever was pressed. So each of
// these names is rewritten, and a message can reach nothing but itself:
//
// - `id="x"` becomes `id="<prefix>x"`, with a prefix no other message has. So do the attributes that point at an id, and
//   `name`. What the author wrote stays beside it (`data-msgid="x"`), where the author's CSS finds it.
// - `data-x` becomes `data-msg-x`.
//
// Both rules leave a name alone that has been rewritten already, because ChatMessage cleans its HTML twice.

/** Written by our own message pipeline, which also reads them again. */
const PIPELINE_DATA = new Set(["data-chat-picture", "data-spk"]);
const ONE_NAME = new Set(["for", "id", "name", "popovertarget"]);
const LIST_OF_IDS = new Set([
  "aria-activedescendant",
  "aria-controls",
  "aria-describedby",
  "aria-details",
  "aria-errormessage",
  "aria-flowto",
  "aria-labelledby",
  "aria-owns",
]);
/** The app looks for these roles to know whether one of its own windows or menus is open. */
const APP_ROLES = /(?:^|\s)(?:alertdialog|application|dialog|menu)(?:\s|$)/i;

/** The attribute that takes the place of an author's own `data-*` attribute, in HTML and in CSS. */
function messageDataName(name: string): string {
  return PIPELINE_DATA.has(name) || name.startsWith("data-msg") ? name : `data-msg-${name.slice("data-".length)}`;
}

/** Give the elements of a message's HTML names of their own, and hold its controls to what a message may use. */
export function ownMessageNames(root: ParentNode, prefix: string): void {
  const written = (name: string) => (name.startsWith(prefix) ? name.slice(prefix.length) : name);
  for (const element of root.querySelectorAll("*")) {
    if (element.localName === "input" && !/^(?:checkbox|radio)$/i.test(element.getAttribute("type") ?? "")) {
      element.remove();
      continue;
    }
    if (element.localName === "button") element.setAttribute("type", "button");
    for (const { name, value } of [...element.attributes]) {
      if (name.startsWith("data-")) {
        const own = messageDataName(name);
        if (own === name) continue;
        element.removeAttribute(name);
        // Some browsers refuse to write other characters that they have read in a name.
        if (/^[-\w.]+$/.test(own)) element.setAttribute(own, value);
      } else if (ONE_NAME.has(name)) {
        if (!value) continue; // Radio buttons with an empty name are no group.
        element.setAttribute(name, prefix + written(value));
        element.setAttribute(`data-msg${name}`, written(value));
      } else if (LIST_OF_IDS.has(name)) {
        const ids = value.split(/\s+/).filter(Boolean).map(written);
        element.setAttribute(name, ids.map((id) => prefix + id).join(" "));
        element.setAttribute(`data-msg${name}`, ids.join(" "));
      } else if (name === "href" && /^#./.test(value)) {
        const target = written(value.slice(1));
        element.setAttribute(name, `#${prefix}${target}`);
        element.setAttribute("data-msghref", `#${target}`);
      } else if (name === "popover") {
        element.setAttribute(name, "auto"); // Escape and a press outside close it. "manual" would stay open.
      } else if (
        name === "aria-modal" ||
        (name === "role" && APP_ROLES.test(value)) ||
        (name === "tabindex" && !/^(?:0|-1)$/.test(value.trim()))
      ) {
        element.removeAttribute(name);
      }
    }
  }
}

const CSS_NAME = String.raw`(?:[-\w\u0080-\uffff]|\\(?:[0-9a-f]{1,6}[ \t]?|[^]))+`;
/** The start of an attribute selector, with the namespace that may stand before its name. */
const ATTRIBUTE_START = String.raw`\[[ \t]*(?:(?:\*|[-\w]*)\|(?!=))?`;
// Each of these takes an escape first and leaves it alone: the `#` in `.a\#b` starts no id.
const ID_SELECTOR = new RegExp(String.raw`\\[^]|#(${CSS_NAME})`, "gi");
const ATTRIBUTE_SELECTOR = new RegExp(String.raw`\\[^]|(${ATTRIBUTE_START})(${CSS_NAME})`, "gi");
const HREF_SELECTOR = new RegExp(String.raw`\\[^]|${ATTRIBUTE_START}href(?![-\w\\\u0080-\uffff])([^\]]*)\]`, "gi");
const DATA_IN_ATTR = new RegExp(String.raw`((?<![-\w\u0080-\uffff])attr\([ \t]*)(${CSS_NAME})`, "gi");

function cssAttributeName(name: string): string {
  const lower = name.toLowerCase();
  if (ONE_NAME.has(lower) || LIST_OF_IDS.has(lower)) return `data-msg${lower}`;
  return lower.startsWith("data-") ? messageDataName(lower) : name;
}

/**
 * Point a selector of the author at the rewritten names. The text of its strings has to be held already (`holdInertCss`),
 * so every `#` and `[` in it is one that a browser reads. `#mari-none` matches nothing: it only keeps the weight of an id.
 */
export function renameMessageSelector(heldSelector: string): string {
  return heldSelector
    .replace(HREF_SELECTOR, (selector, rest?: string) =>
      rest === undefined ? selector : `:is(${selector}, [data-msghref${rest}])`,
    )
    .replace(ATTRIBUTE_SELECTOR, (selector, start?: string, name?: string) =>
      start === undefined ? selector : start + cssAttributeName(name!),
    )
    .replace(ID_SELECTOR, (selector, name?: string) =>
      name === undefined ? selector : `:is([data-msgid="${name}"], #mari-none)`,
    );
}

/** The same for `attr(data-x)` in a value. Its text has to be held as well. */
export function renameMessageAttr(heldCss: string): string {
  return heldCss.replace(DATA_IN_ATTR, (_match, start: string, name: string) => start + cssAttributeName(name));
}
