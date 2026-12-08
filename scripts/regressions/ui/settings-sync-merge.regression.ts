import assert from "node:assert/strict";

// QC panel 6 p9-01: "Same as my other devices" pushed each device's whole settings copy, so a phone that changed its
// Visual style sent back its stale Dark scheme over the Light the computer had chosen. A push now lays only this
// device's changes (since the copy it last agreed with the server) over the server's current copy.

const { mergeSyncedChanges, sameSettingValue } =
  await import("../../../packages/client/src/lib/settings-sync-merge.js");

// Both devices agreed on Dark + Default. The computer then chose Light; the phone, not knowing, chose Stage.
const base = { theme: "dark", visualTheme: "default", fontFamily: "" };
const server = { theme: "light", visualTheme: "default", fontFamily: "" };
const phone = { theme: "dark", visualTheme: "stage", fontFamily: "" };
const { merged, incoming } = mergeSyncedChanges(server, phone, base);
assert.deepEqual(merged, { theme: "light", visualTheme: "stage", fontFamily: "" }, "both changes survive");
assert.deepEqual(incoming, { theme: "light" }, "the computer's Light comes to the phone");

// The same setting changed on both: the latest push wins.
assert.deepEqual(
  mergeSyncedChanges({ theme: "light" }, { theme: "dark" }, { theme: "light" }).merged,
  { theme: "dark" },
  "this device's change goes over the older one",
);

// A setting the server copy doesn't have yet (a newer build's) is sent; one only the server knows is kept.
assert.deepEqual(mergeSyncedChanges({ other: 1 }, { added: true }, { added: true }).merged, { other: 1, added: true });

// Key order inside an object is not a change.
assert.equal(sameSettingValue({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 }), true);
assert.deepEqual(
  mergeSyncedChanges(
    { g: { from: "#000", to: "#fff" } },
    { g: { to: "#fff", from: "#000" } },
    { g: { from: "#000", to: "#fff" } },
  ).incoming,
  {},
);

console.log("settings sync merge: ok");
