import { expect, type Locator } from "@playwright/test";

/**
 * Show a Roleplay or Game message's action bar on a touch screen. The bar stays hidden there until tapped, and the
 * tap that shows it runs no action (#10590), so a spec that taps or clicks an action first calls this. It does
 * nothing with a mouse or when the bar is already showing, where a tap on the bar would hide it again. A
 * Conversation message's bar works differently and does not need it.
 */
export async function showMessageActions(message: Locator) {
  const actions = message.locator(".mari-message-actions").first();
  const hidden = await actions.evaluate(
    (bar) => matchMedia("(pointer: coarse)").matches && !bar.classList.contains("opacity-100"),
  );
  if (!hidden) return;
  await actions.click();
  await expect(actions).toHaveCSS("opacity", "1");
}
