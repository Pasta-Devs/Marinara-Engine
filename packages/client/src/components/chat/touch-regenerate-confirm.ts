import { showChoiceDialog } from "../../lib/app-dialogs";
import { useUIStore } from "../../stores/ui.store";

/**
 * Before a swipe gesture past the newest reply makes a new one on a touch screen: asks the first time, so a stray
 * swipe is caught and the cost is said in plain words (panel 3, PP3/PV5). Buttons never ask (QC panel 5, X13). Only the first time: asking on every swipe was a speed bump a computer never
 * had (QC panel 3, p2-13 and p5-09), so picking Generate turns the question off; Settings > Chatting turns it back
 * on. Resolves whether to go ahead.
 */
export async function confirmTouchRegenerate(
  localize: (key: string) => string,
  source: "button" | "swipe-gesture",
): Promise<boolean> {
  if (source !== "swipe-gesture") return true;
  if (!useUIStore.getState().confirmTouchRegenerate || !window.matchMedia("(pointer: coarse)").matches) return true;
  const answer = await showChoiceDialog({
    title: localize("ui.chat.chatarea.generateANewReply"),
    message: localize("ui.chat.chatarea.generateANewReplyOnceDetail"),
    layout: "row",
    tone: "accent",
    chatStyle: true,
    choices: [{ key: "generate", label: localize("ui.chat.chatarea.generate"), tone: "accent" }],
  });
  if (answer !== "generate") return false;
  useUIStore.getState().setConfirmTouchRegenerate(false);
  return true;
}
