import { expect, type Locator, type Page } from "@playwright/test";

/** Two animation frames: what the last change did is laid out and drawn. */
export async function nextFrames(page: Page) {
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
}

/**
 * Waits until `target` rests: the finite animations on it, inside it or around it have finished, and its box and
 * its opacity with its parents' hold still across two frames (framer-motion moves some things frame by frame, outside
 * getAnimations). Still means within half a pixel and half a percent: a spring creeps towards its rest and may never
 * reach it exactly. For a picture or a measurement after something slides, fades, scrolls or resizes into place.
 */
export async function settled(target: Locator) {
  await expect
    .poll(
      () =>
        target.evaluate(async (element) => {
          const read = () => {
            const box = element.getBoundingClientRect();
            let opacity = 1;
            for (let node: Element | null = element; node; node = node.parentElement)
              opacity *= Number(getComputedStyle(node).opacity);
            return [box.x, box.y, box.width, box.height, opacity * 100];
          };
          const moving = document.getAnimations().filter((animation) => {
            const node = (animation.effect as KeyframeEffect | null)?.target;
            return (
              node &&
              (node.contains(element) || element.contains(node)) &&
              animation.playState === "running" &&
              // An endless animation (a spinner, the accent pulse) never finishes.
              animation.effect!.getComputedTiming().endTime !== Infinity
            );
          });
          await Promise.all(moving.map((animation) => animation.finished.catch(() => undefined)));
          const before = read();
          await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          return read().every((value, index) => Math.abs(value - before[index]!) < 0.5);
        }),
      { message: "it kept moving" },
    )
    .toBe(true);
}
