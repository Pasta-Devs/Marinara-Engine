import { expect, test, type Locator, type Page } from "@playwright/test";
import { createChat, openChat } from "./chat-fixture.js";

const SVG = (fill: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="${fill}"/></svg>`,
  )}`;
// Taller than wide, because a tall picture's height also limits its width.
const image = (fill: string) => ({ type: "image", url: SVG(fill), filename: `${fill}.svg` });

const width = async (picture: Locator) => (await picture.boundingBox())!.width;

/** Right click, or on a phone a hold: the finger goes down and stays. The click that iOS sends on lift must not open the picture. */
async function openPictureMenu(page: Page, picture: Locator, isMobile: boolean) {
  await picture.scrollIntoViewIfNeeded();
  if (!isMobile) return picture.click({ button: "right" });
  const box = (await picture.boundingBox())!;
  const finger = { pointerType: "touch", isPrimary: true, clientX: box.x + 40, clientY: box.y + 40, bubbles: true };
  await picture.dispatchEvent("pointerdown", finger);
  // Safari reports a resting mouse as moved when the chat scrolls under it. That is not the finger.
  await picture.dispatchEvent("pointermove", {
    pointerType: "mouse",
    pointerId: 7,
    clientX: 1,
    clientY: 1,
    bubbles: true,
  });
  await expect(page.getByRole("dialog", { name: "Picture options" })).toBeVisible();
  await picture.dispatchEvent("pointerup", finger);
  await picture.dispatchEvent("click");
}

for (const mode of ["conversation", "roleplay"] as const) {
  test(`A ${mode} picture's menu sizes the chat or only that picture`, async ({ page, request, isMobile }) => {
    const chat = await createChat(request, {
      name: "Picture menu",
      mode,
      messages: [
        { role: "user", content: "First picture", extra: { attachments: [image("teal")] } },
        { role: "user", content: "Second picture", extra: { attachments: [image("plum")] } },
      ],
    });
    await openChat(page, chat.id);
    const pictures = page.locator("img[data-chat-picture]");
    await expect(pictures).toHaveCount(2);
    const [first, second] = [pictures.nth(0), pictures.nth(1)];
    const menu = page.getByRole("dialog", { name: "Picture options" });
    const slider = menu.getByRole("slider", { name: "Picture size" });

    const openMenu = () => openPictureMenu(page, first, isMobile);

    await openMenu();
    await expect(menu).toBeVisible();
    await expect(page.getByRole("button", { name: "Close image" })).toHaveCount(0);
    await expect(menu.getByRole("button", { name: "Message actions…" })).toHaveCount(isMobile ? 0 : 1);
    if (isMobile) {
      const picture = (await first.boundingBox())!;
      const sheet = (await menu.boundingBox())!;
      expect(picture.y + picture.height, "the sheet leaves the picture in view").toBeLessThanOrEqual(sheet.y);
      // An Android keyboard that closes as the sheet opens resizes the window.
      const { width: wide, height } = page.viewportSize()!;
      await page.setViewportSize({ width: wide, height: height - 120 });
      await page.setViewportSize({ width: wide, height });
      await expect(menu).toBeVisible();
    }

    // The whole chat first: both pictures shrink, and the menu stays open while the page moves under it.
    const before = await width(second);
    await slider.focus();
    await page.keyboard.press("Home");
    await expect.poll(() => width(first)).toBeLessThan(before * 0.6);
    await expect.poll(() => width(second)).toBeLessThan(before * 0.6);
    const small = await width(second);
    await expect(menu).toBeVisible();

    // Then only this picture: the other one keeps the chat's size.
    await menu.getByRole("checkbox", { name: /Only this picture/ }).click();
    await slider.focus();
    for (let step = 0; step < 6; step += 1) await page.keyboard.press("ArrowRight");
    await expect.poll(() => width(first)).toBeGreaterThan(small * 1.5);
    expect(await width(second)).toBeCloseTo(small, 0);
    const own = await width(first);
    // Twice the size on the slider is about twice the width: no box around the picture shrinks it again.
    expect(own / small).toBeCloseTo(55 / 25, 1);

    // Both choices are saved.
    await expect
      .poll(async () => {
        const messages = (await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as { extra: unknown }[];
        const extra = messages[0]!.extra;
        const parsed = (typeof extra === "string" ? JSON.parse(extra) : extra) as object;
        return Object.entries(parsed).flatMap(([field, size]) => (field.startsWith("pictureSize:") ? [size] : []));
      })
      .toEqual([55]);
    await page.reload();
    await expect.poll(async () => Math.round(await width(first)), { timeout: 30_000 }).toBe(Math.round(own));
    expect(await width(second)).toBeCloseTo(small, 0);

    // Turning it off gives the picture the chat's size again.
    await openMenu();
    await menu.getByRole("checkbox", { name: /Only this picture/ }).click();
    await expect.poll(() => width(first)).toBeCloseTo(small, 0);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  });
}

test("Message actions opens the message's own menu @desktop-only", async ({ page, request }) => {
  const chat = await createChat(request, {
    name: "Picture menu",
    mode: "conversation",
    messages: [{ role: "user", content: "A picture", extra: { attachments: [image("teal")] } }],
  });
  await openChat(page, chat.id);
  await page.locator("img[data-chat-picture]").click({ button: "right" });
  await page.getByRole("button", { name: "Message actions…" }).click();
  await expect(page.locator('[data-component="MessageActionsContextMenu"]')).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Picture options" })).toHaveCount(0);
});

for (const mode of ["conversation", "roleplay"] as const) {
  test(`A ${mode} message asks before a picture, video or file is removed`, async ({ page, request, isMobile }) => {
    const chat = await createChat(request, {
      name: "Remove attachments",
      mode,
      messages: [
        {
          role: "user",
          content: "Three attachments",
          extra: {
            attachments: [
              image("teal"),
              { type: "video", url: "/api/none.mp4", videoId: "none" },
              { type: "text/plain", data: "data:text/plain,hi", filename: "notes.txt" },
            ],
          },
        },
      ],
    });
    await openChat(page, chat.id);
    const picture = page.locator("img[data-chat-picture]");
    const types = async () => {
      const [message] = (await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as { extra: unknown }[];
      const extra = (typeof message!.extra === "string" ? JSON.parse(message!.extra) : message!.extra) as {
        attachments: { type: string }[];
      };
      return extra.attachments.map(({ type }) => type);
    };
    const confirm = (name: string) => page.getByRole("button", { name, exact: true }).click();

    // A picture has no button of its own on it: removing it is in its menu.
    await expect(picture.locator("xpath=ancestor::div[1]").getByRole("button")).toHaveCount(1);
    const fromMenu = async () => {
      await openPictureMenu(page, picture, isMobile);
      await page.getByRole("dialog").getByRole("button", { name: "Remove from message" }).click();
    };
    await fromMenu();
    await expect(page.getByText("This picture is saved only in this message.")).toBeVisible();
    await confirm("Cancel");
    await expect(picture).toBeVisible();
    expect(await types()).toEqual(["image", "video", "text/plain"]);
    await fromMenu();
    await confirm("Remove picture");
    await expect(picture).toHaveCount(0);
    await expect.poll(types).toEqual(["video", "text/plain"]);

    await page.getByRole("button", { name: "Remove video from message" }).click({ force: true });
    await expect(page.getByText("It does not delete the video from the Gallery.")).toBeVisible();
    await confirm("Remove video");
    await expect.poll(types).toEqual(["text/plain"]);

    await page.getByTitle("Remove from message").click({ force: true });
    await expect(page.getByText("This file is saved only in this message.")).toBeVisible();
    await confirm("Remove file");
    await expect.poll(types).toEqual([]);
  });
}

test("Removing a picture leaves the message's other version alone", async ({ page, request, isMobile }) => {
  const chat = await createChat(request, {
    name: "Two versions",
    mode: "conversation",
    messages: [{ role: "assistant", content: "First version", extra: { attachments: [image("teal")] } }],
  });
  const api = `/api/chats/${chat.id}/messages`;
  const [message] = (await (await request.get(api)).json()) as { id: string }[];
  const swipes = `${api}/${message!.id}/swipes`;
  const headers = { "x-marinara-csrf": "1" };
  // The new version is the one shown.
  expect((await request.post(swipes, { headers, data: { content: "Second version" } })).ok()).toBe(true);
  const extra = { attachments: [image("plum"), image("navy")] };
  expect((await request.patch(`${api}/${message!.id}/extra?swipeIndex=1`, { headers, data: extra })).ok()).toBe(true);
  await openChat(page, chat.id);
  const pictures = page.locator("img[data-chat-picture]");
  await expect(pictures).toHaveCount(2);

  if (isMobile) {
    // A tap on the message offers the button on the nearest picture, here the second.
    await pictures.nth(1).scrollIntoViewIfNeeded();
    const { y, height } = (await pictures.nth(1).boundingBox())!;
    await page
      .locator(`[data-message-id="${message!.id}"]`)
      .first()
      .dispatchEvent("click", { clientY: y + height });
    await page.getByRole("button", { name: "Picture options" }).click();
  } else await openPictureMenu(page, pictures.nth(1), false);
  await page.getByRole("button", { name: "Remove from message", exact: true }).click();
  // A picture that is saved while the dialog is open stays.
  extra.attachments.push(image("gold"));
  expect((await request.patch(`${api}/${message!.id}/extra?swipeIndex=1`, { headers, data: extra })).ok()).toBe(true);
  await page.getByRole("button", { name: "Remove picture", exact: true }).click();
  await expect(pictures).toHaveCount(2);
  await expect
    .poll(async () =>
      ((await (await request.get(swipes)).json()) as { extra: unknown }[]).map((swipe) => {
        const saved = (typeof swipe.extra === "string" ? JSON.parse(swipe.extra) : swipe.extra) as {
          attachments?: { filename: string }[];
        };
        return saved.attachments?.map(({ filename }) => filename);
      }),
    )
    .toEqual([["teal.svg"], ["plum.svg", "gold.svg"]]);
});
