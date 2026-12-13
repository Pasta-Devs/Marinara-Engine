import assert from "node:assert/strict";

// QC panel Dec 1, driven through the real stores:
// - #26: the top bar's Library button opens the sidebar on its Library (also when it was left on Chats); pressed while
//   the Library shows it hides the sidebar, and pressed on Chats it switches to the Library (QC panel 8, O-10 option a);
//   the phone's Library button does the same with its page;
// - #25 / p1-13: an achievement unlocked while a first-run tour or a guided tour (AI basics) shows waits until it ends.

const realWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("zustand persist")) return;
  realWarn(...args);
};
const stored = new Map<string, string>();
const storage = {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => stored.set(key, value),
  removeItem: (key: string) => stored.delete(key),
};
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });

const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
const { useOverhaulStore } = await import("../../../packages/client/src/stores/overhaul.store.js");
const { pressLibraryButton, pressMobileLibraryButton } =
  await import("../../../packages/client/src/components/overhaul/library-navigation.js");
const { useGuideCardStore } = await import("../../../packages/client/src/stores/guide-card.store.js");
const { useFirstRunQueue } = await import("../../../packages/client/src/lib/first-run-queue.js");
const { showAchievementUnlockToasts } = await import("../../../packages/client/src/lib/achievement-toast.js");
const { toast } = await import("../../../packages/client/node_modules/sonner/dist/index.mjs");

const ui = () => useUIStore.getState();
const overhaul = () => useOverhaulStore.getState();

// Computer: closed → open on Library; open (Library or Chats) → hides; reopened → on the Library.
ui().closeRightPanel();
overhaul().setSidePane("chats");
pressLibraryButton();
assert.equal(ui().rightPanelOpen, true, "Library opens the sidebar");
assert.equal(overhaul().sidePane, "library", "...on its Library, not on Chats");
pressLibraryButton();
assert.equal(ui().rightPanelOpen, false, "pressed while the Library shows, it hides the sidebar");
pressLibraryButton();
overhaul().setSidePane("chats");
assert.equal(ui().rightPanelOpen, true, "the sidebar shows Chats");
pressLibraryButton();
assert.equal(ui().rightPanelOpen, true, "pressed while Chats shows, the sidebar stays (O-10 option a)");
assert.equal(overhaul().sidePane, "library", "...and switches to the Library");
pressLibraryButton();
assert.equal(ui().rightPanelOpen, false, "pressed again on the Library, it hides the sidebar");
pressLibraryButton();
assert.equal(overhaul().sidePane, "library", "from hidden it opens on the Library again");

// Phone: the same with the sidebar page.
overhaul().setMobileSidePageOpen(false);
overhaul().setSidePane("chats");
pressMobileLibraryButton();
assert.equal(overhaul().mobileSidePageOpen, true, "the phone's Library opens the page");
assert.equal(overhaul().sidePane, "library", "...on its Library");
pressMobileLibraryButton();
assert.equal(overhaul().mobileSidePageOpen, false, "pressed while the Library shows, it closes the page");
pressMobileLibraryButton();
overhaul().setSidePane("chats");
pressMobileLibraryButton();
assert.equal(overhaul().mobileSidePageOpen, false, "pressed while Chats shows, it closes the page too");
pressMobileLibraryButton();
assert.equal(overhaul().sidePane, "library", "...and reopens on the Library");

// Achievements wait for a tour.
const shown = () => toast.getHistory().length;
const unlock = (id: string) => showAchievementUnlockToasts([{ id } as never]);
useUIStore.setState({ hasCompletedOnboarding: false });
unlock("diligent_student");
assert.equal(shown(), 0, "no achievement toast while the first-run tour shows");
useUIStore.setState({ hasCompletedOnboarding: true });
assert.equal(shown(), 1, "it shows once the tour is done");
useGuideCardStore.setState({ cardShowing: true });
unlock("one_of_us");
unlock("hello_world");
const afterGuideStart = shown();
assert.equal(afterGuideStart, 1, "no achievement toast while a guided tour's card shows");
useFirstRunQueue.setState({ showing: "ai-basics-offer" });
useGuideCardStore.setState({ cardShowing: false });
assert.equal(shown(), 1, "still waiting while another first-run surface holds the slot");
useFirstRunQueue.setState({ showing: null });
assert.equal(shown(), 3, "the waiting badges show when nothing first-run is on screen");

console.warn = realWarn;
