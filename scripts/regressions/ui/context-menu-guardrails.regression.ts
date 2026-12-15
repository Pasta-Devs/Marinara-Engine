import assert from "node:assert/strict";
import { shouldYieldNativeContextMenu } from "../../../packages/client/src/hooks/use-context-menu.ts";

interface FakeTargetOptions {
  matchesNativeSelector?: boolean;
  touchOnly?: boolean;
  selectedText?: string;
}

function makeFakeTarget(options: FakeTargetOptions = {}) {
  const win = {
    matchMedia: (query: string) => ({
      matches: Boolean(options.touchOnly && query.includes("pointer: coarse")),
    }),
    getSelection: () => ({
      toString: () => options.selectedText ?? "",
    }),
  };
  const doc = { defaultView: win };
  return {
    ownerDocument: doc,
    closest: (_selector: string) => (options.matchesNativeSelector ? {} : null),
  } as unknown as Element;
}

// 1. Desktop right-click on a normal item does not yield.
assert.equal(
  shouldYieldNativeContextMenu({
    shiftKey: false,
    target: makeFakeTarget(),
    currentTarget: makeFakeTarget(),
  }),
  false,
);

// 2. Shift+Right-Click always yields to the native browser menu.
assert.equal(
  shouldYieldNativeContextMenu({
    shiftKey: true,
    target: makeFakeTarget(),
    currentTarget: makeFakeTarget(),
  }),
  true,
);

// 3. Touch-only devices always yield so mobile long-press is never hijacked.
assert.equal(
  shouldYieldNativeContextMenu({
    shiftKey: false,
    target: makeFakeTarget({ touchOnly: true }),
    currentTarget: makeFakeTarget({ touchOnly: true }),
  }),
  true,
);

// 4. Editable fields and links yield to the native menu.
assert.equal(
  shouldYieldNativeContextMenu({
    shiftKey: false,
    target: makeFakeTarget({ matchesNativeSelector: true }),
    currentTarget: makeFakeTarget(),
  }),
  true,
);

// 5. Non-empty text selection yields by default, unless allowSelection is set.
const selectedTarget = makeFakeTarget({ selectedText: "highlighted phrase" });
assert.equal(
  shouldYieldNativeContextMenu({
    shiftKey: false,
    target: selectedTarget,
    currentTarget: selectedTarget,
  }),
  true,
);
assert.equal(
  shouldYieldNativeContextMenu(
    {
      shiftKey: false,
      target: selectedTarget,
      currentTarget: selectedTarget,
    },
    { allowSelection: true },
  ),
  false,
);

// 6. Whitespace-only selection does not block the menu.
const whitespaceTarget = makeFakeTarget({ selectedText: "   \n  " });
assert.equal(
  shouldYieldNativeContextMenu({
    shiftKey: false,
    target: whitespaceTarget,
    currentTarget: whitespaceTarget,
  }),
  false,
);

console.log("context-menu-guardrails regression passed");
