// QC panel 6 p2-03: a chat imported from SillyTavern and exported as JSONL goes back with its Author's Note in
// SillyTavern's own keys (note_prompt, note_depth, note_interval, note_position), and, with no persona here, under
// the user's name from the file instead of "User".
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
process.env.DISABLE_REQUEST_LOGGING = "true";
process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";

const { buildApp } = await import("../../../packages/server/src/app.js");
const { closeDB, getDB } = await import("../../../packages/server/src/db/connection.js");
const { importSTChat, sillyTavernAuthorsNoteKeys } =
  await import("../../../packages/server/src/services/import/st-chat.importer.js");

type Response = { statusCode: number; body: string };
const app = (await buildApp()) as unknown as {
  ready(): Promise<void>;
  close(): Promise<void>;
  inject(options: Record<string, unknown>): Promise<Response>;
};
await app.ready();

try {
  const db = await getDB();
  const exportOf = async (jsonl: string) => {
    const result = (await importSTChat(jsonl, db, {})) as { chatId?: string };
    assert.ok(result.chatId, JSON.stringify(result));
    const response = await app.inject({ method: "GET", url: `/api/chats/${result.chatId}/export?format=jsonl` });
    assert.equal(response.statusCode, 200, response.body);
    return response.body.split("\n").map((line) => JSON.parse(line) as Record<string, any>);
  };
  const file = (chatMetadata: Record<string, unknown>) =>
    [
      { user_name: "Sam", character_name: "Wren", chat_metadata: chatMetadata },
      { name: "Wren", is_user: false, is_system: false, mes: "You're late.", extra: {} },
      { name: "Sam", is_user: true, is_system: false, mes: "Mostly.", extra: {} },
    ]
      .map((line) => JSON.stringify(line))
      .join("\n");

  const [header, , user] = await exportOf(file({ note_prompt: "Keep it tense.", note_interval: 1, note_depth: 4 }));
  assert.equal(header.user_name, "Sam", "no persona named Sam here: the file's name is kept");
  assert.equal(user.name, "Sam");
  assert.equal(header.chat_metadata.note_prompt, "Keep it tense.");
  assert.equal(header.chat_metadata.note_depth, 4);
  assert.equal(header.chat_metadata.note_interval, 1);
  assert.equal(header.chat_metadata.note_position, 1);

  // A note placed elsewhere in SillyTavern goes back the same, and one turned off stays off.
  const [placed] = await exportOf(
    file({ note_prompt: "Before.", note_interval: 3, note_depth: 2, note_position: 0, note_role: 1 }),
  );
  assert.deepEqual(
    [placed.chat_metadata.note_interval, placed.chat_metadata.note_position, placed.chat_metadata.note_role],
    [3, 0, 1],
  );
  const [off] = await exportOf(file({ note_prompt: "Off.", note_interval: 0, note_depth: 4 }));
  assert.equal(off.chat_metadata.note_prompt, "Off.");
  assert.equal(off.chat_metadata.note_interval, 0);

  // A note written here is SillyTavern's in-chat note at its depth; none, no keys.
  assert.deepEqual(sillyTavernAuthorsNoteKeys({ authorNotes: "Hi", authorNotesDepth: 6 }), {
    note_prompt: "Hi",
    note_depth: 6,
    note_interval: 1,
    note_position: 1,
    note_role: 0,
  });
  assert.deepEqual(sillyTavernAuthorsNoteKeys({}), {});
  // Frequency and role set here go out in SillyTavern's keys.
  assert.deepEqual(
    sillyTavernAuthorsNoteKeys({
      authorNotes: "Hi",
      authorNotesDepth: 2,
      authorNotesInterval: 5,
      authorNotesRole: "assistant",
    }),
    { note_prompt: "Hi", note_depth: 2, note_interval: 5, note_position: 1, note_role: 2 },
  );
  // A chat imported before this kept SillyTavern's frequency and role aside; they still go back.
  const legacy = { prompt: "Old.", depth: 4, interval: 2, position: 1, role: 1 };
  assert.deepEqual(
    sillyTavernAuthorsNoteKeys({ authorNotes: "Old.", authorNotesDepth: 3, sillyTavernAuthorsNote: legacy }),
    { note_prompt: "Old.", note_depth: 3, note_interval: 2, note_position: 1, note_role: 1 },
  );
  assert.equal(
    sillyTavernAuthorsNoteKeys({ sillyTavernAuthorsNote: { ...legacy, interval: 0 } }).note_interval,
    0,
    "an older import's turned-off note stays off",
  );

  console.info("sillytavern-chat-export: ok");
} finally {
  await app.close();
  await closeDB();
}
