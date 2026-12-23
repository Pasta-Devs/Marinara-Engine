// The data folders of startup-history.mjs: chat histories of three sizes, written by the server's own storage services
// (its build in packages/server/dist) in this one process, so the files are what the Engine writes. Each chat is saved
// twice, its last exchange apart, because a second save is what leaves a .bak beside a file, and nearly every chat that
// was ever used has one. The text is made of a fixed word list and the same on every run (ids are the Engine's random
// ones). What it leaves out: pictures, agent runs, memories and Game state, so a real folder lists more files.
//
// startup-history.mjs runs this file in a process of its own: node startup-history-data.mjs <size> <data folder>
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const SIZES = {
  small: { chats: 20, messages: 4_000 },
  medium: { chats: 150, messages: 60_000 },
  large: { chats: 600, messages: 300_000 },
};
const SERVER_DIST = fileURLToPath(new URL("../../packages/server/dist/", import.meta.url));

/** Numbers from 0 to 1, the same for the same seed (mulberry32). */
function seeded(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const random = seeded(20_261_223);
const between = (low, high) => low + Math.floor(random() * (high - low + 1));
const pick = (list) => list[Math.floor(random() * list.length)];
/** A length whose logarithm is spread as a bell curve around `middle`, as message and chat lengths are. */
const spread = (middle, sigma) =>
  middle * Math.exp(sigma * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()));

const WORDS = (
  "the a of and to in was with her his their over under behind before after while slowly quietly softly again " +
  "lantern harbor window table letter morning rain garden mirror shoulder doorway candle silver river winter coat " +
  "stairs kettle shadow road station blanket compass orchard gate bridge smoke thread clock island music paper " +
  "turned leaned waited smiled whispered walked opened closed carried listened remembered counted reached followed " +
  "warm cold narrow bright tired careful distant familiar crooked gentle heavy empty patient sudden"
).split(" ");

/** Sentences to build messages from, narrated or spoken. Curly quotes make a chat's text two bytes a character in memory. */
function sentences(open, close, count) {
  return Array.from({ length: count }, () => {
    const words = Array.from({ length: between(6, 22) }, () => pick(WORDS)).join(" ");
    const text = words[0].toUpperCase() + words.slice(1);
    const kind = random();
    return kind < 0.35 ? `${open}${text}.${close}` : kind < 0.55 ? `*${text}.*` : `${text}.`;
  });
}
const STRAIGHT = sentences('"', '"', 3_000);
const CURLY = sentences("“", "”", 3_000);

function prose(length, pool) {
  let text = "";
  while (text.length < length) text += (text ? (random() < 0.2 ? "\n\n" : " ") : "") + pick(pool);
  return text;
}

/** How many messages each chat has: most a few hundred, a few several thousand, `messages` in all. */
function chatLengths({ chats, messages }) {
  const weights = Array.from({ length: chats }, () => spread(1, 1.1));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const lengths = weights.map((weight) => Math.max(4, Math.round((weight / total) * messages)));
  const longest = lengths.indexOf(Math.max(...lengths));
  lengths[longest] += messages - lengths.reduce((sum, length) => sum + length, 0);
  return lengths;
}

/** What the Engine saves beside a generated reply. */
const generated = (length) => ({
  displayText: null,
  isGenerated: true,
  tokenCount: Math.round(length / 4),
  generationInfo: {
    model: "example/role-play-model-large",
    provider: "openrouter",
    temperature: 0.9,
    tokensPrompt: between(4_000, 24_000),
    tokensCompletion: Math.round(length / 4),
    tokensCachedPrompt: between(0, 4_000),
    durationMs: between(4_000, 40_000),
    finishReason: "stop",
  },
});

function messageInputs(count, pool, characterId, startsAt) {
  return Array.from({ length: count }, (_, index) => {
    const createdAt = new Date(startsAt + index * 90_000).toISOString();
    if (index % 2 === 0) {
      const content = prose(Math.min(6_000, spread(500, 0.5)), pool);
      return { role: "user", characterId: null, content, createdAt };
    }
    // Two in five replies, so one message in five, have two to five swipes.
    const swipes = Array.from({ length: random() < 0.4 ? between(2, 5) : 1 }, (_, swipe) => {
      const content = prose(Math.min(8_000, spread(1_300, 0.45)), pool);
      return { index: swipe, content, extra: generated(content.length), createdAt };
    });
    const activeSwipeIndex = swipes.length - 1;
    const { content, extra } = swipes[activeSwipeIndex];
    return { role: "assistant", characterId, content, extra, activeSwipeIndex, swipes, createdAt };
  });
}

const character = (index) => ({
  name: `Character ${index + 1}`,
  description: prose(2_400, CURLY),
  personality: prose(400, CURLY),
  scenario: prose(300, CURLY),
  first_mes: prose(900, CURLY),
  mes_example: prose(1_200, CURLY),
  creator_notes: "",
  system_prompt: "",
  post_history_instructions: "",
  tags: ["example"],
  creator: "startup-history",
  character_version: "1.0",
  alternate_greetings: [prose(900, CURLY)],
  character_book: null,
  extensions: { talkativeness: 0.5, fav: false, world: "", depth_prompt: { prompt: "", depth: 4, role: "system" } },
});

const summaryEntry = (index, messageIds, createdAt) => {
  const content = prose(800, CURLY);
  return {
    id: `summary-${index + 1}`,
    kind: "rolling",
    origin: "automated",
    title: `Part ${index + 1}`,
    content,
    enabled: true,
    sourceMode: "range",
    messageCount: messageIds.length,
    messageIds,
    tokenEstimate: Math.round(content.length / 4),
    createdAt,
    updatedAt: createdAt,
  };
};

async function generate(size, dataDir) {
  // The server reads these when its modules load.
  Object.assign(process.env, { DATA_DIR: dataDir, LOG_LEVEL: "warn", NODE_ENV: "production" });
  delete process.env.FILE_STORAGE_DIR;
  delete process.env.MARINARA_FILE_STORAGE_DIR;
  mkdirSync(dataDir, { recursive: true });
  const load = (path) => import(pathToFileURL(join(SERVER_DIST, path)).href);
  const { getDB, closeDB } = await load("db/connection.js");
  const { createChatsStorage } = await load("services/storage/chats.storage.js");
  const { createCharactersStorage } = await load("services/storage/characters.storage.js");
  const { createLorebooksStorage } = await load("services/storage/lorebooks.storage.js");
  const db = await getDB();
  const chats = createChatsStorage(db);
  const characters = createCharactersStorage(db);
  const lorebooks = createLorebooksStorage(db);

  const lengths = chatLengths(SIZES[size]);
  const characterIds = [];
  for (let index = 0; index < Math.ceil(lengths.length / 3); index += 1) {
    characterIds.push((await characters.create(character(index))).id);
  }
  for (let index = 0; index < Math.ceil(lengths.length / 10); index += 1) {
    const book = await lorebooks.create({ name: `Lorebook ${index + 1}` });
    const entry = (_, at) => ({
      name: `Entry ${at + 1}`,
      content: prose(400, CURLY),
      keys: [pick(WORDS), pick(WORDS)],
    });
    await lorebooks.bulkCreateEntries(book.id, Array.from({ length: 30 }, entry));
  }
  for (const [index, length] of lengths.entries()) {
    const startsAt = Date.UTC(2023, 0, 1) + between(0, 1_000) * 86_400_000;
    const pool = random() < 0.6 ? CURLY : STRAIGHT;
    const characterId = pick(characterIds);
    const mode = random() < 0.2 ? "conversation" : "roleplay";
    const settings = { personaId: null, promptPresetId: null, connectionId: null };
    const chat = await chats.create(
      { name: `Chat ${index + 1}`, mode, characterIds: [characterId], ...settings },
      { createdAt: new Date(startsAt).toISOString() },
    );
    const messages = messageInputs(length, pool, characterId, startsAt);
    const ids = await chats.createMessagesBatch(chat.id, messages.slice(0, -2));
    // Every second chat of 100 messages and more has the summaries that grow with it.
    if (length >= 100 && random() < 0.5) {
      const parts = Array.from({ length: Math.floor(ids.length / 60) }, (_, part) =>
        summaryEntry(part, ids.slice(part * 60, (part + 1) * 60), messages[part * 60].createdAt),
      );
      await chats.patchMetadata(chat.id, { summaryEntries: parts }, { touchUpdatedAt: false });
    }
    await db._fileStore.flush();
    await chats.createMessagesBatch(chat.id, messages.slice(-2));
    await db._fileStore.flush();
    await db._fileStore.trimResidentChatUnits(0);
  }
  await closeDB();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [size, dataDir] = process.argv.slice(2);
  if (!Object.hasOwn(SIZES, size ?? "") || !dataDir) {
    process.stderr.write("Usage: node scripts/perf/startup-history-data.mjs small|medium|large DATA_FOLDER\n");
    process.exit(1);
  }
  await generate(size, resolve(dataDir));
}
