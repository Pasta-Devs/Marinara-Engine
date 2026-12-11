// Roleplay side panels: where the Echo Chamber sits when stacked, and the tracker panel's desktop width and content
// scale.
import assert from "node:assert/strict";
import { resolveEchoChamberTopLayout } from "../../../packages/client/src/lib/echo-chamber-layout.js";
import {
  resolveTrackerPanelContentScale,
  resolveTrackerPanelDesktopWidth,
  resolveTrackerPanelReflow,
  resolveTrackerPanelUltrawideDock,
} from "../../../packages/client/src/lib/tracker-panel-layout.js";

const unstackedEchoLayout = resolveEchoChamberTopLayout({
  baseTop: 96,
  containerTop: 40,
  containerBottom: 840,
  viewportBottom: 800,
  bottomClearance: 88,
});
assert.deepEqual(unstackedEchoLayout, { top: 96, maxHeight: 576 });
const stackedEchoLayout = resolveEchoChamberTopLayout({
  baseTop: 96,
  containerTop: 40,
  containerBottom: 840,
  viewportBottom: 800,
  bottomClearance: 88,
  trackerBottom: 420,
  stackGap: 8,
});
assert.deepEqual(stackedEchoLayout, { top: 388, maxHeight: 284 });
assert.equal(
  40 + stackedEchoLayout.top + stackedEchoLayout.maxHeight + 88,
  800,
  "A stacked Echo Chamber must remain inside the visible roleplay area",
);
assert.equal(
  resolveEchoChamberTopLayout({
    baseTop: 96,
    containerTop: 40,
    containerBottom: 840,
    viewportBottom: 800,
    bottomClearance: 88,
    trackerBottom: 760,
    stackGap: 8,
  }).maxHeight,
  0,
  "Echo Chamber height must not become negative when the Tracker consumes the available corner",
);
assert.equal(
  resolveTrackerPanelDesktopWidth({
    preferredWidth: 340,
    mainLeft: 280,
    mainRight: 1920,
    chatColumnLeft: 636,
    chatColumnRight: 1564,
    side: "left",
    gap: 8,
  }),
  340,
  "The Tracker should retain its selected width when it fits beside the chat column",
);
assert.equal(
  resolveTrackerPanelDesktopWidth({
    preferredWidth: 420,
    mainLeft: 280,
    mainRight: 1480,
    chatColumnLeft: 416,
    chatColumnRight: 1344,
    side: "left",
    gap: 8,
  }),
  128,
  "The Tracker should shrink to the narrower left chat gutter",
);
assert.equal(
  resolveTrackerPanelDesktopWidth({
    preferredWidth: 340,
    mainLeft: 0,
    mainRight: 1200,
    chatColumnLeft: 136,
    chatColumnRight: 1064,
    side: "right",
    gap: 8,
  }),
  128,
  "The Tracker should use the matching right chat gutter",
);
assert.equal(
  resolveTrackerPanelDesktopWidth({
    preferredWidth: 340,
    mainLeft: 0,
    mainRight: 1024,
    chatColumnLeft: 19,
    chatColumnRight: 1005,
    side: "right",
    gap: 8,
    minWidth: 96,
  }),
  96,
  "A docked Tracker in a gutter too narrow for it keeps its minimum width instead of a sliver (#7188)",
);
assert.equal(resolveTrackerPanelContentScale(340, 340), 1);
assert.equal(resolveTrackerPanelContentScale(340, 255), 0.75);
assert.equal(
  resolveTrackerPanelContentScale(420, 128),
  0.65,
  "Severely constrained Tracker contents should reflow before their text becomes unreadably small",
);

// A Tracker panel with no readable room beside the chat column makes the chat narrower instead of covering the ends
// of messages (QC panel 5, call 19), unless the chat would get narrower than a phone's.
assert.equal(
  resolveTrackerPanelReflow({
    areaWidth: 1060,
    gutter: 104,
    readableWidth: 280,
    panelWidth: 340,
    gap: 8,
    minChatWidth: 420,
  }),
  true,
  "1440 with the sidebar open: a 104 px gutter makes the chat room for the panel",
);
assert.equal(
  resolveTrackerPanelReflow({
    areaWidth: 3440,
    gutter: 1256,
    readableWidth: 280,
    panelWidth: 340,
    gap: 8,
    minChatWidth: 420,
  }),
  false,
  "ultrawide: the panel fits beside the column and nothing moves",
);
assert.equal(
  resolveTrackerPanelReflow({
    areaWidth: 700,
    gutter: 40,
    readableWidth: 300,
    panelWidth: 340,
    gap: 8,
    minChatWidth: 420,
  }),
  false,
  "a chat too narrow to give the room keeps its width; the panel floats over its edge",
);

// Ultrawide (QC panel 7, call 15): the panel docks right beside the chat column, the pair centred in the chat's area.
// A 3060px area from x=0 with a 1000px column and a 320px panel 24px apart leaves 1716px: 858px each side.
const dock = { areaLeft: 0, areaWidth: 3060, columnWidth: 1000, columnOffset: 0, panelWidth: 320, gap: 24 };
assert.equal(resolveTrackerPanelUltrawideDock({ ...dock, side: "right" }), 858 + 1000 + 24, "right: after the column");
assert.equal(resolveTrackerPanelUltrawideDock({ ...dock, side: "left" }), 858, "left: before the column");
assert.equal(
  resolveTrackerPanelUltrawideDock({ ...dock, columnOffset: -6, side: "right" }),
  858 - 6 + 1000 + 24,
  "a column off centre (a scrollbar) moves the pair with it",
);
assert.equal(
  resolveTrackerPanelUltrawideDock({ ...dock, areaWidth: 1360, side: "right" }),
  null,
  "no dock when the column would have to narrow for it",
);
