import assert from "node:assert/strict";
import { PAGE_TOAST_GRACE_MS, toastsLeftBehind } from "../../../packages/client/src/lib/page-toasts.js";

// A page change dismisses the last page's toasts (QC panel 5, L6: "Duplicated Default" stayed up on the next page),
// but keeps one shown just now (it may report what opened this page), one still loading and a lasting one.
const now = 10_000;
const old = now - PAGE_TOAST_GRACE_MS - 1;
const toasts = [
  { id: "saved", type: "success" as const },
  { id: "fresh", type: "success" as const },
  { id: "loading", type: "loading" as const },
  { id: "update", type: "normal" as const, duration: Infinity },
  { id: "gone", dismiss: true },
  { id: "pinned", type: "normal" as const, dismissible: false },
];
const firstSeen = new Map<string | number, number>([
  ["saved", old],
  ["fresh", now - 100],
  ["loading", old],
  ["update", old],
  ["gone", old],
  ["pinned", old],
]);
assert.deepEqual(
  toastsLeftBehind(toasts, firstSeen, now).map((entry) => entry.id),
  ["saved"],
);
assert.deepEqual(toastsLeftBehind([{ id: "unseen", type: "error" as const }], new Map(), now), [], "unseen is new");
