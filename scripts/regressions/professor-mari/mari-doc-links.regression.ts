// Feature discoverability panel (Dec 2026, m-10): Professor Mari's links to a guide, such as
// [`image-providers.md`](docs/media/image-providers.md), showed as raw markdown. They now point at the docs content
// endpoint (a click opens the guide in the Docs viewer), and code in a link's text renders as code.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

await import("../fixtures/vite-module-shim.js");
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const realWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("zustand persist")) return;
  realWarn(...args);
};
const clientRequire = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = clientRequire("react");
const { renderToStaticMarkup } = clientRequire("react-dom/server");
// The Node regression host compiles JSX in classic mode through this React; it keeps the reply's click handler.
let replyClick: ((event: unknown) => void) | undefined;
Object.assign(globalThis, {
  React: {
    ...React,
    createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => {
      if (type === "div" && String(props?.className ?? "").includes("mari-message-content")) {
        replyClick = props?.onClick as typeof replyClick;
      }
      return React.createElement(type, props, ...children);
    },
  },
});

const { CompactMarkdown, linkMariDocs } =
  await import("../../../packages/client/src/components/chat/mari/MariReplyContent.js");
const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");

assert.equal(
  linkMariDocs("See [`image-providers.md`](docs/media/image-providers.md#transparent-backgrounds)."),
  "See [`image-providers.md`](/api/docs/content?path=media%2Fimage-providers.md#transparent-backgrounds).",
);
assert.equal(
  linkMariDocs("[Illustrator Agent](./docs/media/illustrator-agent.md)"),
  "[Illustrator Agent](/api/docs/content?path=media%2Fillustrator-agent.md)",
);
assert.equal(linkMariDocs("No guides here."), "No guides here.");
const fenced = "```md\n[x](docs/a.md)\n```\n[y](docs/b.md)";
assert.equal(linkMariDocs(fenced), "```md\n[x](docs/a.md)\n```\n[y](/api/docs/content?path=b.md)", "fenced code stays");
assert.equal(linkMariDocs("[web](https://example.com/docs/a.md)"), "[web](https://example.com/docs/a.md)");

// Her reply draws the guide link as a link, with the code in its text as code.
const html: string = renderToStaticMarkup(
  React.createElement(CompactMarkdown, {
    content: "See [`image-providers.md`](docs/media/image-providers.md#transparent-backgrounds).",
  }),
);
const link = /<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/u.exec(html);
assert.ok(link, `the guide is a link: ${html}`);
assert.equal(link[1], "/api/docs/content?path=media%2Fimage-providers.md#transparent-backgrounds");
assert.match(link[0], /class="[^"]*mari-md-link/u);
assert.match(link[2], /<code[^>]*>image-providers\.md<\/code>/u, "code in a link's text renders as code");
assert.doesNotMatch(link[2], /`/u, "no raw backticks");

// A click on it opens the guide in the app's Docs viewer instead of following the link.
class FakeAnchor {
  constructor(readonly href: string) {}
}
Object.assign(globalThis, {
  HTMLAnchorElement: FakeAnchor,
  window: Object.assign(globalThis.window ?? {}, { location: { origin: "http://localhost:7860" } }),
});
const opened: Array<[string, Record<string, unknown> | undefined]> = [];
useUIStore.setState({ openModal: (type: string, props?: Record<string, unknown>) => void opened.push([type, props]) });
const click = (href: string | null) => {
  let prevented = false;
  const anchor = href === null ? null : new FakeAnchor(`http://localhost:7860${href}`);
  replyClick?.({
    target: { closest: (selector: string) => (selector === "a.mari-md-link" ? anchor : null) },
    preventDefault: () => void (prevented = true),
  });
  return prevented;
};
assert.ok(replyClick, "the reply listens for clicks");
assert.equal(click(link[1]), true, "the browser does not open the raw file");
assert.deepEqual(opened, [["docs-viewer", { initialDoc: "media/image-providers.md#transparent-backgrounds" }]]);
assert.equal(click("/api/gallery/file/a.png"), false, "other links are left alone");
assert.equal(click(null), false, "a click outside a link does nothing");
assert.equal(opened.length, 1);

console.log("mari-doc-links: ok");
