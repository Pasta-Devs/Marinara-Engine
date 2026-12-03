import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

// Panel 4 #49: "Move to folder" listed only the folders and a disabled "No folder", a dead end with no folders yet.
// Its submenu now starts with "New folder…", which asks for a name (empty, with a "Folder name" placeholder), makes
// the folder and moves the items into it.

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react") as typeof import("react");
const { renderToString } = requireClient("react-dom/server") as typeof import("react-dom/server");
(globalThis as { React?: unknown }).React = React;
const { QueryClient, QueryClientProvider } =
  (await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js")) as typeof import("@tanstack/react-query");
const { api } = await import("../../../packages/client/src/lib/api-client.js");
const { resolveActiveDialog } = await import("../../../packages/client/src/lib/app-dialogs.js");
const { useDialogStore } = await import("../../../packages/client/src/stores/dialog.store.js");
const { moveToFolderAction, useCardFolders, useScopeFolders } =
  await import("../../../packages/client/src/components/overhaul/LibraryKit.js");
type KitFolders = ReturnType<typeof useScopeFolders>;

// The submenu: "New folder…" first, even with no folders at all.
const made: string[][] = [];
const moved: Array<[string[], string | null]> = [];
const stub = (folders: KitFolders["folders"], withCreate = true) =>
  ({
    folders,
    move: (ids: string[], folderId: string | null) => void moved.push([ids, folderId]),
    ...(withCreate ? { createAndMove: (ids: string[]) => void made.push(ids) } : {}),
  }) as unknown as KitFolders;
const empty = moveToFolderAction(stub([]), () => ["a", "b"], null).submenu!;
assert.deepEqual(
  empty.map((item) => [item.label, !!item.disabled]),
  [
    ["New folder…", false],
    ["No folder", true],
  ],
  "with no folders the submenu still offers a way in",
);
empty[0]!.onSelect!();
assert.deepEqual(made, [["a", "b"]], "New folder… makes a folder for the chosen items");
const some = moveToFolderAction(stub([{ id: "f1", name: "Trips", itemIds: [] }]), () => ["a"], "f1").submenu!;
assert.deepEqual(
  some.map((item) => item.label),
  ["New folder…", "Trips", "No folder"],
);
assert.equal(moveToFolderAction(stub([], false), () => [], null).submenu![0]!.label, "No folder");

// Both folder stores make the folder from a typed name and move the items into it.
const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
assert.ok(Object.values(en).includes("New folder…"), "the label has a translation key");
assert.ok(Object.values(en).includes("Folder name"));

const posts: Array<[string, unknown]> = [];
const patches: Array<[string, unknown]> = [];
api.post = (async (path: string, body: unknown) => {
  posts.push([path, body]);
  return { id: "new-folder" };
}) as typeof api.post;
api.patch = (async (path: string, body: unknown) => {
  patches.push([path, body]);
  return {};
}) as typeof api.patch;
api.put = api.patch as unknown as typeof api.put;
api.get = (async () => []) as typeof api.get;

async function newFolderThrough(useFolders: () => KitFolders) {
  posts.length = 0;
  patches.length = 0;
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let folders: KitFolders | null = null;
  function Probe() {
    folders = useFolders();
    return null;
  }
  renderToString(React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(Probe)));
  assert.ok(folders!.createAndMove, "this folder store can make a folder from the menu");
  folders!.createAndMove!(["a", "b"]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  const dialog = useDialogStore.getState().dialog as { kind: string; defaultValue?: string; placeholder?: string };
  assert.equal(dialog?.kind, "prompt", "it asks for a name");
  assert.equal(dialog.defaultValue, "", "the name field opens empty");
  assert.ok(dialog.placeholder, "with a placeholder");
  resolveActiveDialog("Trips");
  for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

await newFolderThrough(() => useScopeFolders("lorebooks", "lorebooks"));
assert.deepEqual(posts, [
  ["/library-folders/lorebooks", { name: "Trips" }],
  ["/library-folders/lorebooks/move", { itemIds: ["a", "b"], folderId: "new-folder" }],
]);

await newFolderThrough(() => useCardFolders("characters", "characters"));
assert.deepEqual(posts, [["/characters/groups", { name: "Trips", characterIds: ["a", "b"] }]]);

console.log("move to a new folder: OK");
