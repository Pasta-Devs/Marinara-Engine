import assert from "node:assert/strict";

// QC panel 8 V-60 (p4-07): a SillyTavern chat import with something to report opens the import report dialog, which
// stays until closed (its "Create persona" button with it), instead of an 8-second toast. A plain import still gets a
// short toast.
const memory = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
    clear: () => memory.clear(),
    key: () => null,
    length: 0,
  },
});

const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
const { showChatImportReport } = await import("../../../packages/client/src/lib/show-chat-import-report.js");
const { missingImportedPersonaName } = await import("../../../packages/client/src/hooks/use-imported-chat-persona.js");

const notes = [{ kind: "authorsNote" as const }, { kind: "personaMissing" as const, name: "Sam" }];
assert.equal(showChatImportReport({ chatId: "c1", messagesImported: 42, importNotes: notes }), "dialog");
const modal = useUIStore.getState().modal;
assert.equal(modal?.type, "chat-import-report");
assert.deepEqual(modal?.props, { messagesImported: 42, importNotes: notes, chatId: "c1" });
assert.equal(missingImportedPersonaName(notes), "Sam", "the dialog offers to create the missing persona");

useUIStore.getState().closeModal();
assert.equal(showChatImportReport({ chatId: "c2", messagesImported: 3, importNotes: [] }), "toast");
assert.equal(useUIStore.getState().modal, null, "nothing to report: no dialog");
assert.equal(missingImportedPersonaName([{ kind: "authorsNote" }]), null);

console.log("chat import report ok");
