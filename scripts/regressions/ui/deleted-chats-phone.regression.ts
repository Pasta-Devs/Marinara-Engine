// Recently deleted on a phone: each row keeps its Restore and Delete now buttons and Empty trash keeps its words.
// The phone rule that keeps only a table's first column hid the actions, so a chat could not be restored there.
// regression-layout: source-path the phone layout is stylesheet text, so that text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../../packages/client/src/styles/overhaul.css", import.meta.url), "utf8");
assert.match(
  css,
  /:root\[data-overhaul="mobile"\]\s+\.ov-table\.ov-deleted-chats__table\s+:is\(th, td\):not\(\.ov-deleted-chats__mode\):not\(\.ov-deleted-chats__expires\):not\(#ovm-x\) \{\s*display: table-cell;/u,
  "phones show the when and actions cells of Recently deleted",
);
assert.match(
  css,
  /:root\[data-overhaul="mobile"\] \.ov-deleted-chats \.ov-gallery__head > \.ov-btn--danger:not\(#ovm-x\):not\(#ovm-y\) \{[^}]*font-size: 0\.8125rem;/u,
  "Empty trash keeps its words on a phone",
);
assert.match(
  css,
  /\n\.ov-deleted-chats__actions > \.ov-icon-btn:not\(#ovm-x\) \{\s*display: inline-grid;/u,
  "Delete now sits beside Restore, not under it, on every screen",
);
// A computer at Display size Larger (or split view) narrows the main area under 44rem, where every table keeps only
// its name: Restore went with the rest (QC Dec 6, p1-02).
assert.match(
  css,
  /@container mari-main \(max-width: 44rem\) \{\s*\.ov-table\.ov-deleted-chats__table\s+:is\(th, td\):not\(\.ov-deleted-chats__mode\):not\(\.ov-deleted-chats__expires\):not\(#ovm-x\) \{\s*display: table-cell;/u,
  "a narrow main area keeps the when and actions cells of Recently deleted",
);
const page = readFileSync(
  new URL("../../../packages/client/src/components/overhaul/DeletedChatsPage.tsx", import.meta.url),
  "utf8",
);
assert.match(
  page,
  // Library items share the page (QC panel 7 p2-01): it waits for both lists.
  /deleted\.isPending \|\| items\.isPending \|\| \(\(deleted\.isFetching \|\| items\.isFetching\) && rows\.length === 0\)[\s\S]*?\bloading \?[\s\S]{0,300}libraryTrash\.loading/u,
  "Recently deleted says it is loading instead of flashing No deleted chats.",
);
assert.match(
  css,
  /:root\[data-marinara-touch-device="true"\] \.ov-deleted-chats__actions > \.ov-icon-btn:not\(#ovm-x\) \{\s*width: 2\.75rem;\s*height: 2\.75rem;/u,
  "Delete now is a 44 px target on touch",
);
assert.match(
  css,
  /@media \(max-width: 34rem\) \{[\s\S]{0,700}:root\[data-overhaul="mobile"\] \.ov-deleted-chats__actions > \.ov-btn:not\(#ovm-x\) \{[^}]*font-size: 0;/u,
  "phones show Restore as its arrow so the name has room",
);
assert.match(
  css,
  /td\.ov-deleted-chats__actions:not\(#ovm-x\) \{\s*padding-left: 0\.25rem;\s*padding-right: 0\.375rem;/u,
  "the buttons' cell keeps little padding on a phone",
);
console.log("deleted chats on a phone: ok");
