// Every persona field saved through the card route ends up as through the persona route (#10015 D4d-2a). The persona
// editor moves its save to `PATCH /api/characters/:id` (card `data`), so each flat persona field is edited once
// through each route on twin personas, and the persona view, the stored card and the version labels must match, but
// for the differences listed in ACCEPTED. The card route also keeps the stored tracker portrait, answers 404 for a
// missing card, and checks status bars and RPG stats as the persona route does, for both libraries.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-twin-fields-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

const BARS = [{ name: "Energy", value: 40, max: 100, color: "#22c55e" }];
const RPG = { enabled: true, attributes: [{ name: "STR", value: 3 }], hp: { value: 5, max: 10 } };
const CROP = { srcX: 0.1, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 };
const NO_BARS = { enabled: false, bars: [] };

type Case = {
  label: string;
  /** Applied to both twins first, through the persona route, so they start equal. */
  seed?: Record<string, unknown>;
  flat: Record<string, unknown>;
  /** The card route body, as the one editor sends it: changed card paths only. */
  card: Record<string, unknown>;
};
const ext = (extensions: Record<string, unknown>) => ({ data: { extensions } });
const CASES: Case[] = [
  { label: "name", flat: { name: "Renamed" }, card: { data: { name: "Renamed" } } },
  { label: "comment", flat: { comment: "Note." }, card: { data: {}, comment: "Note." } },
  { label: "description", flat: { description: "New." }, card: { data: { description: "New." } } },
  { label: "summary padded", flat: { summary: "  padded  " }, card: { data: { summary: "  padded  " } } },
  { label: "creator", flat: { creator: "Me" }, card: { data: { creator: "Me" } } },
  { label: "creatorNotes", flat: { creatorNotes: "Notes." }, card: { data: { creator_notes: "Notes." } } },
  { label: "personaVersion 2.0", flat: { personaVersion: "2.0" }, card: { data: { character_version: "2.0" } } },
  { label: "personaVersion blank", flat: { personaVersion: "" }, card: { data: { character_version: "" } } },
  { label: "versioningEnabled off", flat: { versioningEnabled: false }, card: ext({ versioningEnabled: false }) },
  { label: "phoneticName set", flat: { phoneticName: "Pee-ah" }, card: ext({ phoneticName: "Pee-ah" }) },
  {
    label: "phoneticName cleared",
    seed: { phoneticName: "Pee-ah" },
    flat: { phoneticName: "" },
    card: ext({ phoneticName: "" }),
  },
  { label: "backstory", flat: { backstory: "Long ago." }, card: ext({ backstory: "Long ago." }) },
  { label: "appearance", flat: { appearance: "Tall." }, card: ext({ appearance: "Tall." }) },
  {
    label: "publicFace cleared",
    seed: { publicFace: "Public." },
    flat: { publicFace: "" },
    card: ext({ publicFace: "" }),
  },
  {
    label: "imageAppearance on",
    flat: { imageAppearanceEnabled: true, imageAppearance: "Red coat." },
    card: ext({ imageAppearanceEnabled: true, imageAppearance: "Red coat." }),
  },
  { label: "imageNegativeTags", flat: { imageNegativeTags: "hat" }, card: ext({ imageNegativeTags: "hat" }) },
  {
    label: "colors",
    flat: { nameColor: "#ff0000", dialogueColor: "#00ff00", boxColor: "#0000ff" },
    card: ext({ nameColor: "#ff0000", dialogueColor: "#00ff00", boxColor: "#0000ff" }),
  },
  { label: "tags", flat: { tags: ["a", "b"] }, card: { data: { tags: ["a", "b"] } } },
  {
    label: "nameAliases messy",
    flat: { nameAliases: [" Bo ", "bo", "Bee"] },
    card: ext({ nameAliases: [" Bo ", "bo", "Bee"] }),
  },
  {
    label: "savedStatusOptions",
    flat: { savedStatusOptions: ["Busy", "Away"] },
    card: ext({ savedStatusOptions: ["Busy", "Away"] }),
  },
  {
    label: "convoDisplayName cleared",
    seed: { convoDisplayName: "Pia!" },
    flat: { convoDisplayName: "" },
    card: ext({ convoDisplayName: "" }),
  },
  { label: "aboutMe cleared", seed: { aboutMe: "Hi." }, flat: { aboutMe: "" }, card: ext({ aboutMe: "" }) },
  {
    label: "convoBehavior set",
    flat: { convoBehavior: { instruction: "Brief.", insertionStrategy: "constant_after" } },
    card: ext({ convoBehavior: { instruction: "Brief.", insertionStrategy: "constant_after" } }),
  },
  {
    label: "convoBehavior cleared",
    seed: { convoBehavior: { instruction: "Brief.", insertionStrategy: "constant_after" } },
    flat: { convoBehavior: null },
    card: ext({ convoBehavior: null }),
  },
  { label: "avatarCrop", flat: { avatarCrop: CROP }, card: ext({ avatarCrop: CROP }) },
  {
    label: "avatarCrop cleared",
    seed: { avatarCrop: CROP },
    flat: { avatarCrop: null },
    card: ext({ avatarCrop: null }),
  },
  {
    label: "personaStats bars",
    flat: { personaStats: { enabled: true, bars: BARS } },
    card: ext({ personaStats: { enabled: true, bars: BARS } }),
  },
  {
    label: "personaStats with rpg",
    flat: { personaStats: { enabled: true, bars: BARS, rpgStats: RPG } },
    card: ext({ personaStats: { enabled: true, bars: BARS }, rpgStats: RPG }),
  },
  {
    // The editor's stats section writes the bars with RPG stats, so no default bars are invented.
    label: "rpg only (no bars)",
    flat: { personaStats: { ...NO_BARS, rpgStats: RPG } },
    card: ext({ personaStats: NO_BARS, rpgStats: RPG }),
  },
  {
    label: "personaStats classic",
    flat: { personaStats: { enabled: true, bars: BARS, classic: { role: "tank" } } },
    card: ext({ personaStats: { enabled: true, bars: BARS, classic: { role: "tank" } } }),
  },
  {
    label: "personaStats cleared",
    seed: { personaStats: { enabled: true, bars: BARS, rpgStats: RPG } },
    flat: { personaStats: null },
    card: ext({ personaStats: null, rpgStats: null, combatIcon: null, rulesetSheets: null }),
  },
  {
    label: "tracker custom",
    flat: { trackerCardColors: { mode: "custom", nameColor: "#123456" } },
    card: ext({ trackerCardColors: { mode: "custom", nameColor: "#123456" } }),
  },
  {
    label: "tracker after portrait",
    seed: { trackerCardColors: { mode: "custom", nameColor: "#123456", portraitZoom: 1.5, portraitFocusX: 30 } },
    flat: { trackerCardColors: { mode: "custom", nameColor: "#654321" } },
    card: ext({ trackerCardColors: { mode: "custom", nameColor: "#654321" } }),
  },
  {
    label: "tracker mode chat",
    seed: { trackerCardColors: { mode: "custom", nameColor: "#123456", portraitZoom: 1.5 } },
    flat: { trackerCardColors: { mode: "chat" } },
    card: ext({ trackerCardColors: { mode: "chat" } }),
  },
  {
    label: "sheet reference on",
    flat: { useCharacterSheetAsReference: true },
    card: ext({ useCharacterSheetAsReference: true }),
  },
  {
    label: "wardrobe",
    flat: { wardrobe: { items: [{ id: "w1", name: "Coat", prompt: "red coat" }] } },
    card: ext({ wardrobe: { items: [{ id: "w1", name: "Coat", prompt: "red coat" }] } }),
  },
  { label: "mes_example", flat: { mes_example: "<START>" }, card: { data: { mes_example: "<START>" } } },
];

/** The differences that stay, by case: the persona view is the same either way. */
const ACCEPTED: Record<string, string[]> = {
  // The card route trims a summary, as it always did for characters.
  "summary padded": ["view summary", "data summary"],
  // The persona route stores a cleared crop as null; the card route removes the key. Both read as no crop.
  "avatarCrop cleared": ["data extensions.avatarCrop"],
};

function diff(a: unknown, b: unknown, path = ""): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].flatMap((key) =>
      diff((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], path ? `${path}.${key}` : key),
    );
  }
  return [path];
}

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const { buildApp } = await import("../../../packages/server/src/app.js");
  app = await buildApp();
  await app.ready();

  const inject = (method: string, url: string, payload?: unknown) =>
    app!.inject({ method, url: `/api/characters${url}`, ...(payload === undefined ? {} : { payload }) });
  const ok = async (method: string, url: string, payload?: unknown) => {
    const res = await inject(method, url, payload);
    assert.ok(res.statusCode >= 200 && res.statusCode < 300, `${method} ${url} → ${res.statusCode} ${res.body}`);
    return res.json();
  };
  const strip = ({ id: _i, createdAt: _c, updatedAt: _u, ...rest }: Record<string, unknown>) => rest;
  const card = async (id: string) => JSON.parse((await ok("GET", `/${id}`)).data) as Record<string, any>;
  const labels = async (id: string) =>
    ((await ok("GET", `/personas/${id}/versions`)) as Array<{ version: string }>).map((v) => v.version).sort();
  const newPersona = async (seed?: Record<string, unknown>) => {
    const id = (await ok("POST", "/personas", { name: "Twin", description: "Before." })).id as string;
    if (seed) await ok("PATCH", `/personas/${id}`, seed);
    return id;
  };

  // ── Twin edits: the same edit through each route stores the same persona ──
  for (const testCase of CASES) {
    const flatId = await newPersona(testCase.seed);
    const cardId = await newPersona(testCase.seed);
    await ok("PATCH", `/personas/${flatId}`, testCase.flat);
    await ok("PATCH", `/${cardId}`, testCase.card);
    const viewDiff = diff(strip(await ok("GET", `/personas/${flatId}`)), strip(await ok("GET", `/personas/${cardId}`)));
    const dataDiff = diff(await card(flatId), await card(cardId)).filter((path) => path !== "character_version");
    const found = [...viewDiff.map((path) => `view ${path}`), ...dataDiff.map((path) => `data ${path}`)];
    if (JSON.stringify(await labels(flatId)) !== JSON.stringify(await labels(cardId))) found.push("version labels");
    assert.deepEqual(found, ACCEPTED[testCase.label] ?? [], `${testCase.label}: persona route vs card route`);
  }

  // ── Tracker framing: an editor's copy of the colours from before the portrait was set keeps the portrait ──
  const portrait = { portraitFocusX: 30, portraitFocusY: 40, portraitZoom: 1.5 };
  {
    const id = await newPersona({ trackerCardColors: { mode: "custom", nameColor: "#123456" } });
    await ok("PATCH", `/${id}/tracker-card-colors`, { portrait });
    await ok("PATCH", `/${id}`, ext({ trackerCardColors: { mode: "custom", nameColor: "#654321" } }));
    const tracker = (await ok("GET", `/personas/${id}`)).trackerCardColors;
    assert.equal(tracker.nameColor, "#654321", "the paint edit lands");
    assert.deepEqual(
      [tracker.portraitFocusX, tracker.portraitFocusY, tracker.portraitZoom],
      [30, 40, 1.5],
      "the persona keeps its portrait framing",
    );
    // A sent framing never moves it: only the tracker route does.
    await ok("PATCH", `/${id}`, ext({ trackerCardColors: { mode: "custom", portraitZoom: 2 } }));
    assert.equal((await ok("GET", `/personas/${id}`)).trackerCardColors.portraitZoom, 1.5);
  }
  {
    // A character stores its colours as JSON text; the framing survives an editor save the same way.
    const id = (await ok("POST", "/", { data: { name: "Cara", description: "Before." } })).id as string;
    await ok("PATCH", `/${id}/tracker-card-colors`, { paint: { mode: "custom", nameColor: "#123456" } });
    await ok("PATCH", `/${id}/tracker-card-colors`, { portrait });
    const editorCopy = JSON.stringify({ mode: "custom", nameColor: "#abcdef" });
    await ok("PATCH", `/${id}`, ext({ trackerCardColors: editorCopy }));
    const stored = (await card(id)).extensions.trackerCardColors;
    assert.equal(typeof stored, "string", "a character keeps its colours as JSON text");
    assert.deepEqual(
      JSON.parse(stored),
      { mode: "custom", nameColor: "#abcdef", ...portrait },
      "the character keeps its framing too",
    );
  }

  // ── Blank texts clear for characters too, and make no version ──
  {
    const id = (await ok("POST", "/", { data: { name: "Cara", description: "Before." } })).id as string;
    const before = (await ok("GET", `/${id}/versions`)).length;
    await ok("PATCH", `/${id}`, ext({ aboutMe: "", phoneticName: "  ", convoDisplayName: "", publicFace: "" }));
    const extensions = (await card(id)).extensions;
    for (const key of ["aboutMe", "phoneticName", "convoDisplayName", "publicFace"]) {
      assert.equal(Object.hasOwn(extensions, key), false, `${key}: a blank stores no key`);
    }
    assert.equal((await ok("GET", `/${id}/versions`)).length, before, "a blank where nothing was is no edit");
  }

  // ── A missing card ──
  {
    const res = await inject("PATCH", "/no-such-card", { data: { name: "Ghost" } });
    assert.equal(res.statusCode, 404, `a missing card is not found, not an empty success: ${res.body}`);
  }

  // ── Stats are checked on the card route as on the persona route ──
  {
    const id = await newPersona();
    const refused = async (payload: unknown, pattern: RegExp, label: string) => {
      const res = await inject("PATCH", `/${id}`, payload);
      assert.equal(res.statusCode, 400, `${label}: ${res.body}`);
      assert.match(res.json().error, pattern, label);
    };
    await refused(
      ext({ personaStats: { enabled: true, bars: [{ name: "Energy", value: "full", max: 100, color: "#fff" }] } }),
      /^personaStats\.bars\.0\.value: /u,
      "a bar value must be a number",
    );
    await refused(
      ext({ rpgStats: { ...RPG, hp: { value: 12, max: 10 } } }),
      /^rpgStats\.hp\.value: Value cannot exceed maximum$/u,
      "hp above its maximum",
    );
    await refused(
      ext({ rpgStats: { ...RPG, hp: { value: 0, max: 0 } } }),
      /^rpgStats\.hp\.max: Maximum must be at least 1$/u,
      "a maximum below 1",
    );
    // The persona route answers the same.
    const flat = await inject("PATCH", `/personas/${id}`, {
      personaStats: { enabled: true, bars: [], rpgStats: { ...RPG, hp: { value: 12, max: 10 } } },
    });
    assert.equal(flat.statusCode, 400, "the persona route refuses it too");

    // A character's RPG block as the editor first fills it in (CardRpgFields) passes the same check.
    const character = (await ok("POST", "/", { data: { name: "Cara", description: "Before." } })).id as string;
    const editorDefault = {
      enabled: true,
      attributes: ["STR", "DEX", "CON", "INT", "WIS", "CHA"].map((name) => ({ name, value: 10 })),
      hp: { value: 100, max: 100 },
      pools: [
        { name: "HP", value: 100, max: 100, color: "#ef4444" },
        { name: "MP", value: 100, max: 100, color: "#3b82f6" },
      ],
    };
    await ok("PATCH", `/${character}`, ext({ rpgStats: editorDefault }));
    // A create keeps taking what an older card carries; only saves to a card are checked.
    await ok("POST", "/", { data: { name: "Old", extensions: { rpgStats: { ...RPG, hp: { value: 12, max: 10 } } } } });

    await ok("PATCH", `/${id}`, ext({ useCharacterSheetAsReference: "false" }));
    assert.equal((await card(id)).extensions.useCharacterSheetAsReference, false, '"false" stores false');
    const bad = await inject("PATCH", `/${id}`, ext({ useCharacterSheetAsReference: "no" }));
    assert.equal(bad.statusCode, 400, "anything else is refused");
  }

  console.log(`card-twin-fields: ${CASES.length} twin cases ok`);
} finally {
  await app?.close();
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
