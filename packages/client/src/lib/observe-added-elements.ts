// Chat observers share a subtree with the streaming reply. Inspect only the
// inserted elements, including the root of a newly mounted component.
export function observeAddedElements(root: Element, selector: string, onMatch: (element: Element) => void) {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element) || !root.contains(node)) continue;
        if (node.matches(selector)) onMatch(node);
        if (!node.firstElementChild) continue;
        for (const match of node.querySelectorAll(selector)) onMatch(match);
      }
    }
  });
  observer.observe(root, { childList: true, subtree: true });
  return observer;
}
