import { createServer } from "node:http";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { waitForPickerWindow } from "./character-picker.js";
import { prepareApp } from "./ui-state-fixture.js";
import { createChat as createApiChat } from "./chat-fixture.js";

// Roleplay DMs as part of the story (#10825): the DM card where the narrator wrote it, with the sender's avatar; the
// "From your texts" card in the Roleplay story where an influence arrived; the "From <roleplay>" and "Passed to" cards
// in the Conversation. Each has an Open chat button to the other chat.

const buzz = "*Raven sits in the dim café corner. A moment later, your phone buzzes.*";
const dmText =
  "You could just say hello like a normal person instead of lurking in doorways. It's unsettling. Also, the coffee here is terrible, bring your own next time. And the barista keeps looking at me like I owe her money. Which I don't. Probably. Anyway, I saved you the seat by the window, the one with the wobbly table you like for some reason. If you're not here in ten minutes I'm giving it to the guy with the ukulele, and you know he'll play. He only knows one song. It is not a good song, and he plays it like it owes him money too. Last week he played it eleven times in a row and the barista joined in on the chorus, which is how I know she can sing, which is somehow worse.";
const influence = "Ylli texted Raven that he'll be at the café in ten minutes.";

const createChat = (
  request: APIRequestContext,
  name: string,
  mode: "roleplay" | "conversation",
  characterIds: string[] = [],
) => createApiChat(request, { name, mode, characterIds });

async function addMessage(
  request: APIRequestContext,
  chatId: string,
  content: string,
  extra: Record<string, unknown>,
  role: "assistant" | "user" | "system" = "assistant",
  characterId: string | null = null,
): Promise<string> {
  const created = await request.post(`/api/chats/${chatId}/messages`, { data: { role, content, characterId } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const message = (await created.json()) as { id: string };
  const patched = await request.patch(`/api/chats/${chatId}/messages/${message.id}/extra`, { data: extra });
  expect(patched.ok(), await patched.text()).toBeTruthy();
  return message.id;
}

async function openChat(page: Page, chatId: string, theme: "light" | "dark") {
  page.setDefaultTimeout(10_000);
  page.setDefaultNavigationTimeout(30_000);
  await prepareApp(page, {
    chatId,
    ui: {
      chatHelpSeenModes: ["roleplay", "conversation"],
      debugMode: false,
      appAccentPulseMode: false,
      chatSettingsMoveTipDismissed: true,
      trackerPanelEnabled: false,
      trackerPanelOpen: false,
      theme,
    },
  });
  await page.goto("/");
}

/** On a phone the plus menu is a sheet, which takes a press only once it has slid up. */
async function openPlusMenu(page: Page) {
  await page.getByRole("button", { name: "Attach and more", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Attach and more", exact: true });
  const menu = page.getByRole("menu", { name: "Attach and more", exact: true });
  await waitForPickerWindow(sheet.or(menu).first());
}

test("Roleplay DM and influence cards link the two chats", async ({ page, request }, info) => {
  const raven = (await (
    await request.post("/api/characters", { data: { data: { name: "Raven", first_mes: "" } } })
  ).json()) as { id: string };
  const roleplay = await createChat(request, "Night Market", "roleplay", [raven.id]);
  const conversation = await createChat(request, "Texts with Raven", "conversation", [raven.id]);
  try {
    const connected = await request.post(`/api/chats/${roleplay.id}/connect`, {
      data: { targetChatId: conversation.id },
    });
    expect(connected.ok(), await connected.text()).toBeTruthy();
    await addMessage(
      request,
      conversation.id,
      "ooc: could Raven text me to come to the café?",
      { roleplayDmContext: { sourceChatId: roleplay.id, sourceChatName: "Night Market", sourceUserMessageId: "u1" } },
      "system",
    );
    const sent = await addMessage(request, conversation.id, "Finally. Don't keep me waiting.", {
      sentInfluences: [
        { influenceId: "influence-1", targetChatId: roleplay.id, targetChatName: "Night Market", content: influence },
      ],
    });
    await addMessage(request, roleplay.id, `${buzz}\n\n*She tucks the phone away without looking up from her book.*`, {
      roleplayCommandActivity: [
        {
          command: { type: "dm", character: "Raven", message: dmText },
          raw: `[dm: character="Raven" message="${dmText}"]`,
          contentOffset: buzz.length,
          contentAnchor: buzz,
          dm: { chatId: conversation.id, messageId: sent, characterName: "Raven", characterId: raven.id },
        },
      ],
    });
    await addMessage(
      request,
      roleplay.id,
      influence,
      {
        hiddenFromAI: true,
        roleplayStoryInfluence: {
          influenceId: "influence-1",
          sourceChatId: conversation.id,
          sourceChatName: "Texts with Raven",
          sourceMessageId: sent,
          characterId: raven.id,
          characterName: "Raven",
        },
      },
      "system",
    );
    await addMessage(request, roleplay.id, "*I head over to the café.*", {}, "user");

    for (const theme of ["light", "dark"] as const) {
      await openChat(page, roleplay.id, theme);
      const dmCard = page.locator('[data-linked-chat-card="dm"]');
      await expect(dmCard).toContainText("Text from Raven");
      await expect(dmCard).toContainText("lurking in doorways");
      // The sender's avatar stands in for the message icon.
      await expect(dmCard.locator("svg.lucide-message-square")).toHaveCount(0);
      const fromTexts = page.locator('[data-linked-chat-card="from-texts"]');
      await expect(fromTexts).toContainText("From your texts with Raven");
      await expect(fromTexts).toContainText(influence);
      await expect(fromTexts.getByRole("button", { name: "Open chat" })).toBeVisible();
      // The DM card sits after the line the narrator wrote it under; the influence card stands in the story between
      // that reply and what you wrote next.
      const top = async (locator: ReturnType<Page["locator"]>) => (await locator.boundingBox())!.y;
      const buzzTop = await top(page.getByText("Raven sits in the dim café corner", { exact: false }).first());
      expect(buzzTop).toBeLessThan(await top(dmCard));
      expect(await top(dmCard)).toBeLessThan(await top(fromTexts));
      const nextTop = await top(page.getByText("I head over to the café", { exact: false }).first());
      expect(await top(fromTexts)).toBeLessThan(nextTop);
      // The card opens the next paragraph: no empty line between it and the text after it.
      const afterTop = await top(page.getByText("She tucks the phone away", { exact: false }).first());
      const dmBox = (await dmCard.boundingBox())!;
      expect(afterTop - (dmBox.y + dmBox.height)).toBeLessThan(40);
      await fromTexts.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`roleplay-cards-${theme}.png`), animations: "disabled" });

      // The DM is long: four lines, then Show all.
      await dmCard.getByRole("button", { name: "Show all" }).click();
      await expect(dmCard.getByRole("button", { name: "Show less" })).toBeVisible();

      await dmCard.getByRole("button", { name: "Open chat" }).click();
      const fromRoleplay = page.locator('[data-linked-chat-card="from-roleplay"]');
      await expect(fromRoleplay).toContainText("From Night Market");
      await expect(fromRoleplay.getByRole("button", { name: "Open chat" })).toBeVisible();
      const passedTo = page.locator('[data-linked-chat-card="passed-to"]');
      await expect(passedTo).toContainText("Passed to Night Market");
      await expect(passedTo).toContainText(influence);
      await passedTo.scrollIntoViewIfNeeded();
      await expect(passedTo.getByRole("button", { name: "Remove passed-on influence" })).toBeVisible();
      await page.screenshot({ path: info.outputPath(`conversation-card-${theme}.png`), animations: "disabled" });
      await passedTo.getByRole("button", { name: "Open chat" }).click();
      await expect(page.locator('[data-linked-chat-card="dm"]')).toBeVisible();
    }

    // Deleting the "Passed to" card in the Conversation removes both cards across the link (#10870).
    await openChat(page, conversation.id, "dark");
    const passedToDelete = page.locator('[data-linked-chat-card="passed-to"]');
    await expect(passedToDelete).toBeVisible();
    await passedToDelete.getByRole("button", { name: "Remove passed-on influence" }).click();
    await waitForPickerWindow(page.getByRole("dialog", { name: "Remove influence?", exact: true }));
    await page.getByRole("button", { name: "Remove influence", exact: true }).click();
    await expect(passedToDelete).toHaveCount(0);
    await openChat(page, roleplay.id, "dark");
    await expect(page.locator('[data-linked-chat-card="dm"]')).toContainText("Text from Raven");
    await expect(page.locator('[data-linked-chat-card="from-texts"]')).toHaveCount(0);

    // A deleted chat leaves the card as a record, without Open chat.
    expect((await request.delete(`/api/chats/${conversation.id}`)).ok()).toBeTruthy();
    await openChat(page, roleplay.id, "light");
    const orphan = page.locator('[data-linked-chat-card="dm"]');
    await expect(orphan).toContainText("Text from Raven");
    await expect(orphan.getByRole("button", { name: "Open chat" })).toHaveCount(0);
  } finally {
    await request.delete(`/api/chats/${roleplay.id}`);
    await request.delete(`/api/chats/${conversation.id}`);
    await request.delete(`/api/characters/${raven.id}`);
  }
});

// The player texts a character from the story (/dm, #10937): + › Text a character, the text goes to the linked
// Conversation after a "From <roleplay>" card, and the Roleplay shows "You texted <name>" where it was sent.
test("Text a character sends a text from the story", async ({ page, request }, info) => {
  const raven = (await (
    await request.post("/api/characters", { data: { data: { name: "Raven", first_mes: "" } } })
  ).json()) as { id: string };
  const roleplay = await createChat(request, "Night Market", "roleplay", [raven.id]);
  const conversation = await createChat(request, "Texts with Raven", "conversation", [raven.id]);
  let privateChatId: string | undefined;
  try {
    const connected = await request.post(`/api/chats/${roleplay.id}/connect`, {
      data: { targetChatId: conversation.id },
    });
    expect(connected.ok(), await connected.text()).toBeTruthy();
    await addMessage(request, roleplay.id, buzz, {});

    // A new link is out of character: a text to Raven goes to a private chat, so the form has no place to choose, and a
    // text to everyone is an ordinary message in the linked chat that leaves nothing in the story (#11192).
    await openChat(page, roleplay.id, "dark");
    await openPlusMenu(page);
    await page.getByRole("menuitem", { name: /Text a character/ }).click();
    const oocForm = page.getByRole("dialog", { name: "Text a character", exact: true });
    await waitForPickerWindow(oocForm);
    await expect(oocForm.getByRole("button", { name: "Linked chat", exact: true })).toHaveCount(0);
    const everyone = oocForm.getByRole("button", { name: /Everyone in the linked chat/ });
    await expect(everyone).toContainText("Out of character: it isn't part of the story");
    await everyone.click();
    const aside = "This story is great, by the way.";
    await oocForm.getByLabel("Text", { exact: true }).fill(aside);
    await page.screenshot({ path: info.outputPath("text-everyone-out-of-character.png"), animations: "disabled" });
    await oocForm.getByRole("button", { name: "Send text", exact: true }).click();
    await expect(page.getByText("Sent to the linked chat, out of character.")).toBeVisible();
    await expect(page.locator('[data-linked-chat-card="you-texted"]')).toHaveCount(0);
    const transcript = async (id: string) => {
      const response = await request.get(`/api/chats/${id}/messages`);
      expect(response.ok(), await response.text()).toBeTruthy();
      const rows = (await response.json()) as Array<{ role: string; content: string }>;
      return rows.map(({ role, content }) => [role, content]);
    };
    expect(await transcript(conversation.id)).toEqual([["user", aside]]);
    const inStory = await request.patch(`/api/chats/${conversation.id}/metadata`, {
      data: { linkedRoleplayInStory: true },
    });
    expect(inStory.ok(), await inStory.text()).toBeTruthy();

    await openChat(page, roleplay.id, "dark");
    await openPlusMenu(page);
    await page.getByRole("menuitem", { name: /Text a character/ }).click();
    const form = page.getByRole("dialog", { name: "Text a character", exact: true });
    await waitForPickerWindow(form);
    await expect(form.getByRole("button", { name: "Linked chat", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const linkedText = "Running late, save me the window seat.";
    await form.getByLabel("Text", { exact: true }).fill(linkedText);
    // Sending a text can request a reply. Compare the count only across each visit to the phone.
    let generationRequests = 0;
    page.on("request", (req) => {
      if (req.method() === "POST" && new URL(req.url()).pathname === "/api/generate") generationRequests++;
    });
    const phoneState = async () => ({
      story: await transcript(roleplay.id),
      linked: await transcript(conversation.id),
      private: privateChatId ? await transcript(privateChatId) : [],
      generationRequests,
    });

    // Browsing before sending should neither discard a draft nor send it.
    const phone = page.getByRole("dialog", { name: "Story phone", exact: true });
    const beforeDraftBrowse = await phoneState();
    await form.getByRole("button", { name: "Browse story texts", exact: true }).click();
    const screen = phone.locator(".mari-modal-panel");
    await expect(phone).toContainText("Texts you send from this story");
    await expect(screen).toHaveCSS("transform", "none");
    await phone.getByRole("button", { name: "Close phone" }).click();
    await expect(phone).toBeHidden();
    await expect(form.getByLabel("Text", { exact: true })).toHaveValue(linkedText);
    expect(await phoneState()).toEqual(beforeDraftBrowse);
    await page.screenshot({ path: info.outputPath("text-a-character-form.png"), animations: "disabled" });
    await form.getByRole("button", { name: "Send text", exact: true }).click();
    await expect(form).toHaveCount(0);

    const card = page.locator('[data-linked-chat-card="you-texted"]').filter({ hasText: linkedText });
    await expect(card).toContainText("You texted Raven in Texts with Raven");
    await expect(card).not.toContainText("[Text message from");
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("you-texted-dark.png"), animations: "disabled" });

    const beforeLinkedBrowse = await phoneState();
    await card.getByRole("button", { name: /Open phone/ }).click();
    await expect(phone.getByText(linkedText, { exact: true })).toBeVisible();
    // WebKit can return the panel for a hit outside its painted corners.
    // Check that the rounded frame clips its contents on both axes.
    const expectClippedFrame = async () => {
      await expect(screen).toHaveCSS("transform", "none");
      await expect(screen).toHaveCSS("overflow-x", "hidden");
      await expect(screen).toHaveCSS("overflow-y", "hidden");
      const radii = await screen.evaluate((panel) => {
        const style = getComputedStyle(panel);
        return [
          style.borderTopLeftRadius,
          style.borderTopRightRadius,
          style.borderBottomLeftRadius,
          style.borderBottomRightRadius,
        ].map((value) => parseFloat(value));
      });
      expect(Math.min(...radii)).toBeGreaterThan(20);
    };
    await expectClippedFrame();
    const surface = () =>
      phone.getByRole("region").evaluate((body) => getComputedStyle(body.parentElement!).backgroundColor);
    const darkSurface = await surface();
    await expect(phone).not.toContainText(aside);
    await expect(phone.getByRole("textbox")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(phone).toBeHidden();
    await expect(card).toBeVisible();
    expect(await phoneState()).toEqual(beforeLinkedBrowse);

    // Same character, different destination. Editing the private reply syncs its card without a model.
    const privateText = "Can you keep a secret?";
    const answer = "Only if you bring me a coffee.";
    const sent = await request.post(`/api/chats/${roleplay.id}/persona-dm`, {
      data: { characterId: raven.id, private: true, message: privateText },
    });
    expect(sent.ok(), await sent.text()).toBeTruthy();
    privateChatId = ((await sent.json()) as { chatId: string }).chatId;
    expect(privateChatId).not.toBe(conversation.id);
    const replyId = await addMessage(request, privateChatId, "Maybe.", {}, "assistant", raven.id);
    const edited = await request.patch(`/api/chats/${privateChatId}/messages/${replyId}`, {
      data: { content: answer },
    });
    expect(edited.ok(), await edited.text()).toBeTruthy();

    await openChat(page, roleplay.id, "light");
    await expect(card).toContainText("You texted Raven in Texts with Raven");
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("you-texted-light.png"), animations: "disabled" });

    const reply = page.locator('[data-linked-chat-card="texted-back"]').filter({ hasText: answer });
    const beforeThreadSwitch = await phoneState();
    expect(beforeThreadSwitch.linked).toEqual([
      ["user", aside],
      ["system", buzz],
      ["user", linkedText],
    ]);
    expect(beforeThreadSwitch.private).toEqual([
      ["system", buzz],
      ["user", privateText],
      ["assistant", answer],
    ]);
    await reply.getByRole("button", { name: /Open phone/ }).click();
    await expect(phone.getByText(privateText, { exact: true })).toBeInViewport();
    await expect(phone.getByText(answer, { exact: true })).toBeInViewport();
    await expectClippedFrame();
    expect(await surface()).not.toBe(darkSurface);
    await expect(screen).toBeInViewport({ ratio: 0.99 });
    await expect(phone.getByRole("button", { name: "All texts", exact: true })).toBeInViewport();
    await expect(phone.getByRole("button", { name: "Close phone", exact: true })).toBeInViewport();
    await expect.poll(() => screen.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(phone).not.toContainText(linkedText);
    await expect(phone).not.toContainText("[Text message from");
    await page.screenshot({ path: info.outputPath("story-phone-thread.png"), animations: "disabled" });
    await phone.getByRole("button", { name: "All texts", exact: true }).click();
    await expect(phone.getByRole("button", { name: /Raven/ })).toHaveCount(2);
    await expect(phone).not.toContainText(aside);
    await page.screenshot({ path: info.outputPath("story-phone-inbox.png"), animations: "disabled" });
    await phone.getByRole("button", { name: /Texts with Raven/ }).click();
    await expect(phone.getByText(linkedText, { exact: true })).toBeInViewport();
    await expect(phone).not.toContainText(privateText);
    await expect(phone).not.toContainText(answer);
    await phone.getByRole("button", { name: "Close phone", exact: true }).click();
    await expect(phone).toBeHidden();

    expect(await phoneState()).toEqual(beforeThreadSwitch);

    // Open chat still goes to the linked conversation.
    await card.getByRole("button", { name: "Open chat" }).click();
    await expect(page.locator('[data-linked-chat-card="from-roleplay"]')).toContainText("From Night Market");
    // The text itself carries a way back to the story, even when no story card is new (#10937).
    await expect(page.locator('[data-linked-chat-card="texted-from-roleplay"]')).toContainText(
      "Texted from Night Market",
    );
    await expect(page.getByText(linkedText).first()).toBeVisible();
    await page.screenshot({ path: info.outputPath("you-texted-conversation.png"), animations: "disabled" });
  } finally {
    if (privateChatId) await request.delete(`/api/chats/${privateChatId}`);
    await request.delete(`/api/chats/${roleplay.id}`);
    await request.delete(`/api/chats/${conversation.id}`);
    await request.delete(`/api/characters/${raven.id}`);
  }
});

// What was texted since the last turn joins the story (#11157): Raven texts privately and Kitty
// in the group, the player answers both and writes in the Roleplay. One card per chat appears above their message
// without a reload, and every card says which chat it is from.
test("New texts join the story at the next turn", async ({ page, request }, info) => {
  const raven = (await (
    await request.post("/api/characters", { data: { data: { name: "Raven", first_mes: "" } } })
  ).json()) as { id: string };
  const kitty = (await (
    await request.post("/api/characters", { data: { data: { name: "Kitty", first_mes: "" } } })
  ).json()) as { id: string };
  const roleplay = await createChat(request, "Night Market", "roleplay", [raven.id]);
  const group = await createChat(request, "GalChat", "conversation", [raven.id, kitty.id]);
  const conversation = await createChat(request, "DM with Raven", "conversation", [raven.id]);
  // The narrator's model.
  const reply =
    '*The door is open a crack. Raven looks up from the couch.* "Ten minutes, huh. You\'re dripping on my floor."';
  const provider = createServer((req, res) => {
    req.resume();
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: reply }, finish_reason: null }] })}\n\n`,
    );
    res.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  });
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  const port = address && typeof address === "object" ? address.port : 0;
  const connection = (await (
    await request.post("/api/connections", {
      data: {
        name: "Local fixture",
        provider: "custom",
        baseUrl: `http://127.0.0.1:${port}/v1`,
        model: "fixture",
        apiKey: "fixture",
      },
    })
  ).json()) as { id: string };
  try {
    const patched = await request.patch(`/api/chats/${roleplay.id}`, { data: { connectionId: connection.id } });
    expect(patched.ok(), await patched.text()).toBeTruthy();
    const connected = await request.post(`/api/chats/${roleplay.id}/connect`, {
      data: { targetChatId: group.id },
    });
    expect(connected.ok(), await connected.text()).toBeTruthy();
    const allowed = await request.patch(`/api/chats/${group.id}/metadata`, {
      data: { linkedRoleplayInStory: true },
    });
    expect(allowed.ok(), await allowed.text()).toBeTruthy();
    const opened = await request.patch(`/api/chats/${conversation.id}/metadata`, {
      data: { dmOriginChatId: roleplay.id, dmTargetCharacterId: raven.id, roleplayDmThread: true },
    });
    expect(opened.ok(), await opened.text()).toBeTruthy();
    // The narrator's two texts, one to each chat.
    const origin = { roleplayDmOrigin: { sourceChatId: roleplay.id, sourceMessageId: null } };
    const texts = [
      { chat: conversation, from: raven, name: "Raven", message: "you left your scarf here" },
      { chat: group, from: kitty, name: "Kitty", message: "movie night, yes or yes" },
    ];
    const activity = [];
    for (const { chat, from, name, message } of texts) {
      const messageId = await addMessage(request, chat.id, message, origin, "assistant", from.id);
      activity.push({
        command: { type: "dm", character: name, message },
        raw: `[dm: character="${name}" message="${message}"]`,
        contentOffset: buzz.length,
        contentAnchor: buzz,
        dm: { chatId: chat.id, messageId, characterName: name, characterId: from.id },
      });
    }
    await addMessage(request, roleplay.id, buzz, { roleplayCommandActivity: activity });
    await addMessage(request, conversation.id, "did you get home okay?", {}, "user");
    await addMessage(
      request,
      conversation.id,
      "yeah. left the door open, in case you want to come over",
      {},
      "assistant",
      raven.id,
    );
    await addMessage(request, conversation.id, "give me ten minutes", {}, "user");
    await addMessage(request, group.id, "yes. no musicals", {}, "user");

    await openChat(page, roleplay.id, "dark");
    await expect(page.getByText("Raven sits in the dim café corner", { exact: false }).first()).toBeVisible();
    await expect(page.locator('[data-linked-chat-card="chat-texts"]')).toHaveCount(0);
    const direct = page.locator('[data-linked-chat-card="dm"]');
    await expect(direct.first()).toContainText("Private text from Raven");
    await expect(direct.last()).toContainText("Text from Kitty in GalChat");
    await page.screenshot({ path: info.outputPath("texts-before.png"), animations: "disabled" });
    const box = page.locator("textarea").last();
    await box.fill("*I run through the rain to her door and knock.*");
    await box.press("Control+Enter");
    const card = page.locator('[data-linked-chat-card="chat-texts"]').filter({ hasText: "Private texts with Raven" });
    const groupCard = page.locator('[data-linked-chat-card="chat-texts"]').filter({ hasText: "Texts in GalChat" });
    await expect(card).toBeVisible();
    await expect(groupCard).toContainText("yes. no musicals");
    await expect(groupCard).not.toContainText("movie night");
    await expect(card).not.toContainText("[Text messages");
    const turn = page.getByText("I run through the rain", { exact: false }).first();
    await expect(turn).toBeVisible();
    await expect(page.getByText("dripping on my floor", { exact: false }).first()).toBeVisible();
    await expect
      .poll(async () => (await turn.boundingBox())!.y - (await card.boundingBox())!.y, { timeout: 10_000 })
      .toBeGreaterThan(0);
    await card.getByRole("button", { name: "Show all" }).click();
    await expect(card).toContainText("Raven: yeah. left the door open");
    await expect(card).toContainText("give me ten minutes");
    await page.screenshot({ path: info.outputPath("texts-after.png"), animations: "disabled" });

    await openChat(page, roleplay.id, "light");
    await expect(card).toHaveCount(1);
    await card.getByRole("button", { name: "Show all" }).click();
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("texts-after-light.png"), animations: "disabled" });
    await card.getByRole("button", { name: "Open chat" }).click();
    await expect(page.getByText("give me ten minutes").first()).toBeVisible();
  } finally {
    await request.delete(`/api/chats/${roleplay.id}`);
    await request.delete(`/api/chats/${conversation.id}`);
    await request.delete(`/api/chats/${group.id}`);
    await request.delete(`/api/connections/${connection.id}`);
    provider.closeAllConnections();
    provider.close();
    await request.delete(`/api/characters/${raven.id}`);
    await request.delete(`/api/characters/${kitty.id}`);
  }
});

// While a chat answers a text from the story, its characters go by the story's time. A clock next to their name says so,
// and the presence window says what time it is there and for how long (#11182).
test("A DM chat shows when it is on the roleplay's time", async ({ page, request }, info) => {
  const raven = (await (
    await request.post("/api/characters", { data: { data: { name: "Raven", first_mes: "" } } })
  ).json()) as { id: string };
  const roleplay = await createChat(request, "Night Market", "roleplay", [raven.id]);
  const conversation = await createChat(request, "DM with Raven", "conversation", [raven.id]);
  const provider = createServer((req, res) => {
    req.resume();
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "bring an umbrella" }, finish_reason: null }] })}\n\n`,
    );
    res.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  });
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  const port = address && typeof address === "object" ? address.port : 0;
  const connection = (await (
    await request.post("/api/connections", {
      data: {
        name: "Local fixture",
        provider: "custom",
        baseUrl: `http://127.0.0.1:${port}/v1`,
        model: "fixture",
        apiKey: "fixture",
      },
    })
  ).json()) as { id: string };
  const pill = page.locator('[data-chat-help="identity"]');
  const clock = pill.getByRole("img", { name: "Following the roleplay's time: 4:05 PM, Friday" });
  const panel = page.locator("[data-chat-floating-panel]").filter({ hasText: "Conversation presence" });
  try {
    for (const response of [
      await request.patch(`/api/chats/${conversation.id}`, { data: { connectionId: connection.id } }),
      await request.patch(`/api/chats/${conversation.id}/metadata`, {
        data: { dmOriginChatId: roleplay.id, dmTargetCharacterId: raven.id, roleplayDmThread: true },
      }),
    ])
      expect(response.ok(), await response.text()).toBeTruthy();
    await addMessage(request, roleplay.id, buzz, {});
    const state = await request.patch(`/api/chats/${roleplay.id}/game-state`, {
      data: { manual: true, time: "4:05 PM", date: "Friday" },
    });
    expect(state.ok(), await state.text()).toBeTruthy();

    await addMessage(request, conversation.id, "long day. tea?", {}, "assistant", raven.id);

    await openChat(page, conversation.id, "dark");
    await expect(pill).toContainText("Raven");
    await expect(page.getByText("long day. tea?").last()).toBeVisible();
    await page.screenshot({ path: info.outputPath("story-time-off.png"), animations: "disabled" });
    await expect(clock).toHaveCount(0);

    const origin = { roleplayDmOrigin: { sourceChatId: roleplay.id, sourceMessageId: null } };
    await addMessage(request, conversation.id, "you left your scarf here", origin, "assistant", raven.id);
    for (const theme of ["light", "dark"] as const) {
      await openChat(page, conversation.id, theme);
      await expect(clock).toBeVisible();
      await expect(page.getByText("you left your scarf here").last()).toBeVisible();
      await pill.click();
      await expect(panel).toContainText("Following the roleplay's time: 4:05 PM, Friday");
      await expect(panel).toContainText("For up to 8 more rounds, or 2 once the roleplay hears back.");
      await page.screenshot({ path: info.outputPath(`story-time-${theme}.png`), animations: "disabled" });
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);
    }

    // A round later it counts down, without a reload.
    const box = page.locator("textarea").last();
    await box.fill("on my way");
    await box.press("Control+Enter");
    await expect(page.getByText("bring an umbrella").first()).toBeVisible();
    await pill.click();
    await expect(panel).toContainText("For up to 7 more rounds, or 2 once the roleplay hears back.");

    // Your next message in the roleplay leaves the last two.
    await addMessage(request, roleplay.id, "*I knock.*", {}, "user");
    await openChat(page, conversation.id, "dark");
    await pill.click();
    await expect(panel).toContainText("For 2 more rounds.");
  } finally {
    provider.closeAllConnections();
    await new Promise<void>((done) => provider.close(() => done()));
    await request.delete(`/api/chats/${roleplay.id}`);
    await request.delete(`/api/chats/${conversation.id}`);
    await request.delete(`/api/characters/${raven.id}`);
    await request.delete(`/api/connections/${connection.id}`);
  }
});

test("Story phone opens at the tapped text and preserves an older story window", async ({
  page,
  request,
  isMobile,
}) => {
  const raven = (await (
    await request.post("/api/characters", { data: { data: { name: "Raven", first_mes: "" } } })
  ).json()) as { id: string };
  const story = await createChat(request, "Train platform", "roleplay", [raven.id]);
  const conversation = await createChat(request, "Train times", "conversation", [raven.id]);
  const target = "Which platform?";
  const earlier = "Meet me at the station.";
  try {
    // At 45 per page, the first older page pins rows 6–85. The five oldest are still on the server.
    const texts = new Map([
      [2, earlier],
      [9, "Outbound\n".repeat(650)],
      [40, target],
      [60, "Return\n".repeat(40)],
    ]);
    for (let i = 1; i <= 95; i++) {
      const text = texts.get(i);
      if (text) {
        await addMessage(
          request,
          story.id,
          text,
          {
            roleplayPersonaDm: {
              chatId: conversation.id,
              messageId: "train-" + i,
              characterId: raven.id,
              characterName: "Raven",
              private: false,
            },
          },
          "system",
        );
      } else {
        const response = await request.post(`/api/chats/${story.id}/messages`, {
          data: { role: "user", content: `Station announcement ${i}.` },
        });
        expect(response.ok()).toBeTruthy();
      }
    }
    await prepareApp(page, {
      chatId: story.id,
      ui: {
        messagesPerPage: 45,
        chatHelpSeenModes: ["roleplay"],
        chatSettingsMoveTipDismissed: true,
        trackerPanelEnabled: false,
      },
    });
    page.setDefaultTimeout(10_000);
    await page.goto("/");
    const storyWindow = page.locator("#roleplay-chat-history");
    await expect(storyWindow.getByRole("button", { name: "Load more", exact: true })).toBeEnabled();
    // Reaching the top loads the page. A click on Load more would load two: scrolling to the button is the first.
    await storyWindow.evaluate(async (element) => {
      element.dispatchEvent(new WheelEvent("wheel", { deltaY: -100 }));
      element.scrollTop = 300;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      element.scrollTop = 0;
    });
    await expect(storyWindow.getByRole("button", { name: "Latest", exact: true })).toBeVisible();
    const card = storyWindow.locator('[data-linked-chat-card="you-texted"]').filter({ hasText: target });
    const mounted = () =>
      storyWindow
        .locator("[data-message-id]")
        .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-message-id")));
    const before = await mounted();
    expect(before.length).toBeGreaterThan(0);
    await card.getByRole("button", { name: /Open phone/ }).click();
    const phone = page.getByRole("dialog", { name: "Story phone", exact: true });
    await expect(phone.locator(".mari-modal-panel")).toHaveCSS("transform", "none");
    await expect(phone.getByText(target, { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(phone).not.toContainText(earlier);
    await phone.getByRole("button", { name: "Load earlier story messages" }).click();
    await expect(phone).toContainText(earlier);
    await phone.getByRole("button", { name: "Close phone" }).click();
    await expect(phone).toBeHidden();
    expect(await mounted()).toEqual(before);
    await expect(card).toBeInViewport();

    // A pending delete hides the pinned row. A rejection must restore the whole window.
    const first = storyWindow.locator(`[data-message-id="${before[0]}"]`);
    await first.scrollIntoViewIfNeeded();
    if (isMobile) await first.click({ position: { x: 80, y: 24 } });
    else await first.hover();
    await first.getByRole("button", { name: "Delete", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Delete message" });
    const path = `/api/chats/${story.id}/messages/${before[0]}`;
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      (url) => url.pathname === path,
      async (route) => {
        if (route.request().method() !== "DELETE") return route.fallback();
        await held;
        await route.fulfill({ status: 404, json: { error: "Message not found" } });
      },
    );
    try {
      await waitForPickerWindow(dialog);
      await dialog.getByRole("button", { name: "Delete message", exact: true }).click();
      await expect.poll(async () => (await mounted())[0]).toBe(before[1]);
      await expect(first).toHaveCount(0);
    } finally {
      release();
    }
    await expect.poll(mounted).toEqual(before);

    // If the first visible message is deleted after the prepend, keep its successor at the top.
    const removed = await request.delete(path);
    expect(removed.ok(), await removed.text()).toBeTruthy();
    await page.evaluate(async (id) => {
      const { queryClient } = await import("/src/lib/query-client.ts" as string);
      const { chatKeys } = await import("/src/lib/chat-keys.ts" as string);
      await queryClient.invalidateQueries({ queryKey: chatKeys.messages(id) });
    }, story.id);
    await expect.poll(async () => (await mounted())[0]).toBe(before[1]);
  } finally {
    await request.delete(`/api/chats/${story.id}?force=true`);
    await request.delete(`/api/chats/${conversation.id}?force=true`);
    await request.delete(`/api/characters/${raven.id}`);
  }
});
