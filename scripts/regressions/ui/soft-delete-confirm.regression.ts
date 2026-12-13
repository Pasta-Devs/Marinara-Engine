// QC panel 8, O-02 (owner call b): a delete that can be undone (it goes to Recently deleted, with Undo) asks only when
// "Confirm deletes you can undo" is on, which is off by default. The old default (on) that every install stored does
// not count until the person flips the switch themselves. When it asks, every dialog reads the same way.
import assert from "node:assert/strict";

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

const { useUIStore, softDeleteConfirmEnabled } = await import("../../../packages/client/src/stores/ui.store.js");
const { useDialogStore } = await import("../../../packages/client/src/stores/dialog.store.js");
const { confirmSoftDelete } = await import("../../../packages/client/src/lib/soft-delete-confirm.js");
const { dismissActiveDialog } = await import("../../../packages/client/src/lib/app-dialogs.js");
const { i18n } = await import("../../../packages/client/src/localization/i18n.js");
const { readFileSync } = await import("node:fs");
const english = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
i18n.addResourceBundle("en", "translation", english);
await i18n.changeLanguage("en");

assert.equal(softDeleteConfirmEnabled(useUIStore.getInitialState()), false, "off by default");
assert.equal(
  softDeleteConfirmEnabled({ confirmBeforeDelete: true, confirmBeforeDeleteChosen: false }),
  false,
  "an install that only ever had the old default (on) gets the new one",
);
assert.equal(softDeleteConfirmEnabled({ confirmBeforeDelete: true, confirmBeforeDeleteChosen: true }), true);

// Off: no dialog, the delete goes ahead.
assert.equal(await confirmSoftDelete({ name: '"Wren"' }), true);
assert.equal(useDialogStore.getState().dialog, null, "nothing asked");

// Turned on by the person: it asks, as 'Delete "Wren"?' plus where it goes.
useUIStore.getState().setConfirmBeforeDelete(true);
assert.equal(useUIStore.getState().confirmBeforeDeleteChosen, true, "flipping it marks it as chosen");
const answer = confirmSoftDelete({ name: '"Wren"' });
const dialog = useDialogStore.getState().dialog as { title?: string; message?: string; tone?: string } | null;
assert.ok(dialog, "it asks");
assert.match(String(dialog.title), /Wren/u);
assert.match(String(dialog.message), /Recently deleted/u);
assert.equal(dialog.tone, "destructive");
dismissActiveDialog();
assert.equal(await answer, false, "Cancel keeps it");

// Turned off again by the person: stays off.
useUIStore.getState().setConfirmBeforeDelete(false);
assert.equal(await confirmSoftDelete({ name: "3 chats", count: 3 }), true);

console.log("soft-delete-confirm: ok");
