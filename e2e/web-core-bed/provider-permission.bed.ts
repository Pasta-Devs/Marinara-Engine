// The question before anything a person wrote goes to an AI provider (#11270), on the on-device core in Chromium and
// WebKit. scripts/regressions/native-apps/phone-provider-permission.regression.ts checks what the core sends.
// - Connections that came in while the app was closed are asked about at the next start, one sheet after the other: one
//   for the two connections of a host, none for the one on this computer.
// - Escape and the back gesture mean "Not now". Both buttons are on the screen at 320 pixels wide with the largest text.
// - A message to a provider with a no says why it was not sent, and its "Allow" brings the sheet back. Once allowed, the
//   reply comes, and a reload asks nothing.
// - The connection's settings show the answer and take it back.
// - Google Translate, which every chat has as its default, is asked about when the person first taps Translate and not
//   before. Chat Settings show the answer.
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { prepareApp } from "../ui-state-fixture.ts";
import { NAMED_PROVIDER, REPLY_PIECES, startBed, type Bed } from "./bed.ts";

const HOST = new URL(NAMED_PROVIDER).hostname;
const HELD_BACK = `This phone sends nothing to ${HOST} until you allow it.`;

let bed: Bed;
let context: BrowserContext;
let chatId: string;
let connectionId: string;

async function ask(method: string, path: string, body?: unknown) {
  const response = await fetch(new URL(`/api${path}`, bed.interfaceUrl), {
    method,
    headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text.slice(0, 200)}`).toBe(true);
  return JSON.parse(text);
}
const answers = async () => {
  const providers = (await ask("GET", "/admin/provider-permissions")) as Array<{ host: string; allowed: boolean }>;
  return Object.fromEntries(providers.map(({ host, allowed }) => [host, allowed]));
};
/** What the provider was sent of a chat. */
const replies = () => bed.provider.calls.filter(({ path }) => path.endsWith("/chat/completions"));
const sheet = (page: Page, provider: string) =>
  page.getByRole("dialog", { name: `Send your chats to ${provider}?`, exact: true });
const say = async (page: Page, text: string) => {
  await page.locator("textarea.mari-chat-input-textarea").fill(text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
};

test.beforeAll(async ({ browser }) => {
  bed = await startBed();
  context = await browser.newContext({ viewport: { width: 320, height: 568 } });
  const core = await context.newPage();
  await core.goto(bed.coreUrl);
  await expect(core.locator("#state")).toHaveText(/^The Engine's core is ready /u);
  const model = { provider: "custom", apiKey: "none", model: "stand-in" };
  const words = await ask("POST", "/connections", { ...model, name: "Words", baseUrl: `${NAMED_PROVIDER}/v1` });
  await ask("POST", "/connections", { ...model, name: "Words again", baseUrl: `${NAMED_PROVIDER}/other/v1` });
  await ask("POST", "/connections", { ...model, name: "Here", baseUrl: `${bed.provider.origin}/v1` });
  await ask("POST", "/connections", { ...model, name: "OpenAI", provider: "openai" });
  const character = await ask("POST", "/characters", { data: { name: "Ada", description: "Keeps the lighthouse." } });
  connectionId = words.id;
  const chat = { name: "Ada", mode: "roleplay", characterIds: [character.id], connectionId };
  chatId = (await ask("POST", "/chats", chat)).id;
});

// The client saves what is open on its screen as its page goes away, which would open the same window in the next test's
// page. Going to an empty page first has that save done before the next page is seeded. The core's page stays.
test.afterEach(async () => {
  for (const page of context.pages().slice(1)) {
    await page.goto("about:blank");
    await page.close();
  }
});

test.afterAll(async () => {
  await context?.close();
  await bed?.close();
});

test("a phone asks about each provider before a chat goes there, and keeps to the answer", async () => {
  const page = await context.newPage();
  await prepareApp(page, { chatId, ui: { fontSize: 34 } });
  await page.goto(bed.interfaceUrl);

  const words = sheet(page, HOST);
  await expect(words).toBeVisible();
  await expect(words).toContainText(`to ${HOST}, which writes the replies.`);
  await expect(words).toContainText("Make sure that you know who runs it.");
  await expect(words.getByRole("link")).toHaveCount(0);
  for (const name of ["Allow", "Not now"]) {
    await expect(words.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
  await page.keyboard.press("Escape");

  const openai = sheet(page, "OpenAI");
  await expect(openai).toContainText("to OpenAI (api.openai.com), which writes the replies.");
  const policy = openai.getByRole("link", { name: /^Open the privacy policy/u });
  await expect(policy).toHaveAttribute("href", /^https:\/\/openai\.com\//u);
  await expect(policy).toHaveAttribute("target", "_blank");
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await answers()).toEqual({ [HOST]: false, "api.openai.com": false });

  await say(page, "Who has the key?");
  const refused = page.locator("[data-sonner-toast]").filter({ hasText: HELD_BACK });
  await expect(refused).toBeVisible();
  expect(replies()).toEqual([]);
  await refused.getByRole("button", { name: "Allow", exact: true }).click();
  await words.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(words).toHaveCount(0);
  await say(page, "And now?");
  const reply = page.locator(".mari-message-content").filter({ hasText: REPLY_PIECES.join("") });
  await expect(reply).toBeVisible({ timeout: 30_000 });
  expect(replies().length).toBeGreaterThan(0);

  await page.reload();
  await expect(reply).toBeVisible();
  await page.waitForTimeout(1_500);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a connection's settings show the answer and take it back", async () => {
  const page = await context.newPage();
  await prepareApp(page, { ui: { connectionDetailId: connectionId } });
  await page.goto(bed.interfaceUrl);
  const lines = page.locator("[data-provider-permission]");
  await expect(lines).toContainText(`This phone may send to ${HOST}.`);
  await lines.getByRole("button", { name: `Stop sending to ${HOST}`, exact: true }).click();
  await expect(lines).toContainText(HELD_BACK);
  expect((await answers())[HOST]).toBe(false);

  await lines.getByRole("button", { name: `Allow sending to ${HOST}`, exact: true }).click();
  await sheet(page, HOST).getByRole("button", { name: "Allow", exact: true }).click();
  await expect(lines).toContainText(`This phone may send to ${HOST}.`);
});

test("a translation service is asked about at the first translation", async () => {
  const page = await context.newPage();
  await prepareApp(page, { chatId });
  await page.goto(bed.interfaceUrl);
  const reply = page
    .locator(".mari-message")
    .filter({ hasText: REPLY_PIECES.join("") })
    .last();
  await expect(reply).toBeVisible();
  await page.waitForTimeout(1_500);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const google = page.getByRole("dialog", { name: "Send text from your chats to Google Translate?", exact: true });
  const translate = async () => {
    await reply.hover();
    await reply.getByRole("button", { name: "Translate", exact: true }).click();
    await expect(google).toContainText("the messages you translate to Google Translate (translate.googleapis.com)");
    await expect(google).toContainText("in Chat Settings, under Translation.");
  };
  await translate();
  await google.getByRole("button", { name: "Not now", exact: true }).click();
  await expect(google).toHaveCount(0);
  expect((await answers())["translate.googleapis.com"]).toBe(false);
  // A second tap asks again.
  await translate();
  await page.keyboard.press("Escape");
  await expect(google).toHaveCount(0);

  await page.getByRole("button", { name: "Chat Settings", exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: /^Translation/u }).click();
  const lines = page.locator("[data-provider-permission]");
  await expect(lines).toContainText("This phone sends nothing to Google Translate (translate.googleapis.com)");
  await lines.scrollIntoViewIfNeeded();
  await lines.getByRole("button", { name: "Allow sending to Google Translate", exact: true }).click();
  await google.getByRole("button", { name: "Allow", exact: true }).click();
  await lines.getByRole("button", { name: "Stop sending to Google Translate", exact: true }).click();
  await expect(lines.getByRole("button", { name: "Allow sending to Google Translate", exact: true })).toBeVisible();
  expect((await answers())["translate.googleapis.com"]).toBe(false);
});
