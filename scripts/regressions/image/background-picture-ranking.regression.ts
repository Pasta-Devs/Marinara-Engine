// Background reuse by looking: library backgrounds are ranked by their pictures' vectors. Only a vector of the picture
// as it is now counts, so a background replaced under the same name waits for its new vector instead of being ranked
// by the old picture, and a background removed meanwhile drops out.
import assert from "node:assert/strict";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runNamedCases } from "../fixtures/named-cases.js";

const directory = mkdtempSync(join(tmpdir(), "marinara-background-ranking-"));
Object.assign(process.env, { DATA_DIR: directory, MARINARA_ENV_FILE: join(directory, ".env"), LOG_LEVEL: "silent" });
const {
  addPictureDescribedBackgrounds,
  describeLibraryBackgroundsByPicture,
  forgetBackgroundPictures,
  moveBackgroundPictures,
  libraryPictureSearchStatus,
  pauseBackgroundPictureReading,
  readBackgroundPictures,
  SAME_PICTURE_SIMILARITY,
  setPictureReadingMode,
  searchLibraryBackgroundsByPicture,
  similarLibraryBackgrounds,
  rankLibraryBackgroundsByPicture,
  settleBackgroundPictureRanking,
} = await import("../../../packages/server/src/services/generation/background-picture-ranking.js");
const { listBackgroundWork } = await import("../../../packages/server/src/services/background-work.js");
const { buildBackgroundAgentCandidates } =
  await import("../../../packages/server/src/services/generation/background-agent-candidates.js");

// sharp is optional for the server; without it pictures are left alone and this file has nothing to check.
const sharp = await (async () => {
  try {
    return createRequire(new URL("../../../packages/server/package.json", import.meta.url))(
      "sharp",
    ) as typeof import("sharp");
  } catch {
    return null;
  }
})();

const backgrounds = join(directory, "backgrounds");
mkdirSync(backgrounds, { recursive: true });
const png = (r: number, g: number, b: number) =>
  sharp!({ create: { width: 32, height: 24, channels: 3, background: { r, g, b } } })
    .png()
    .toBuffer();

// A red picture is "fire", a blue one "sea": the source reads the colour back from the JPEG it is given.
let pictureMeaning = new Map<string, number[]>();
const source = {
  spaceId: "fixture:background-pictures",
  label: "Fixture",
  async embed(texts: string[]) {
    return texts.map((text) => (/fire|forge/u.test(text) ? [1, 0] : [0, 1]));
  },
  async embedPictures(documents: Array<{ picture: string }>) {
    return documents.map((document) => pictureMeaning.get(document.picture) ?? [0.5, 0.5]);
  },
};

try {
  await runNamedCases([
    {
      name: "a replaced background is not ranked by its old picture, and a removed one drops out",
      run: async () => {
        if (!sharp) {
          console.log("sharp is not installed here: nothing to check");
          return;
        }
        const { embeddingPictureFromFile } =
          await import("../../../packages/server/src/services/embedding-pictures.js");
        writeFileSync(join(backgrounds, "forge.png"), await png(220, 40, 20));
        writeFileSync(join(backgrounds, "harbor.png"), await png(20, 40, 220));
        pictureMeaning = new Map([
          [(await embeddingPictureFromFile(join(backgrounds, "forge.png")))!, [1, 0]],
          [(await embeddingPictureFromFile(join(backgrounds, "harbor.png")))!, [0, 1]],
        ]);
        const library = [{ filename: "forge.png" }, { filename: "harbor.png" }];
        const rank = () =>
          rankLibraryBackgroundsByPicture(null as never, "a forge with fire", library, 2, undefined, source);
        assert.deepEqual(await rank(), [], "nothing is embedded on the first look");
        await settleBackgroundPictureRanking();
        assert.deepEqual(await rank(), ["forge.png", "harbor.png"]);
        // Ranked by picture, not by library order.
        assert.deepEqual(
          await rankLibraryBackgroundsByPicture(null as never, "the sea", library, 2, undefined, source),
          ["harbor.png", "forge.png"],
        );
        assert.deepEqual(
          await rankLibraryBackgroundsByPicture(
            null as never,
            "a forge with fire",
            [...library].reverse(),
            2,
            undefined,
            source,
          ),
          ["forge.png", "harbor.png"],
        );
        await settleBackgroundPictureRanking();

        // The forge picture is replaced by a sea picture whose embedding fails for now.
        writeFileSync(join(backgrounds, "forge.png"), await png(20, 40, 220));
        utimesSync(join(backgrounds, "forge.png"), new Date(), new Date(Date.now() + 5000));
        const failing = { ...source, embedPictures: async () => null };
        assert.deepEqual(
          await rankLibraryBackgroundsByPicture(null as never, "a forge with fire", library, 2, undefined, failing),
          ["harbor.png"],
          "the old vector of the replaced picture is not used",
        );
        await settleBackgroundPictureRanking();

        rmSync(join(backgrounds, "harbor.png"));
        assert.deepEqual(
          await rankLibraryBackgroundsByPicture(null as never, "a forge with fire", library, 2, undefined, failing),
          [],
          "a removed background is not ranked",
        );
        await settleBackgroundPictureRanking();

        // A background deleted while the place itself is being embedded drops out too.
        writeFileSync(join(backgrounds, "harbor.png"), await png(20, 40, 220));
        await rankLibraryBackgroundsByPicture(null as never, "the sea", library, 2, undefined, source);
        await settleBackgroundPictureRanking();
        assert.ok(
          (await rankLibraryBackgroundsByPicture(null as never, "the sea", library, 2, undefined, source)).includes(
            "harbor.png",
          ),
        );
        await settleBackgroundPictureRanking();
        const deleting = {
          ...source,
          async embed(texts: string[]) {
            rmSync(join(backgrounds, "harbor.png"));
            return source.embed(texts);
          },
        };
        assert.ok(
          !(await rankLibraryBackgroundsByPicture(null as never, "the sea", library, 2, undefined, deleting)).includes(
            "harbor.png",
          ),
          "a background deleted during the query embedding is not ranked",
        );
        await settleBackgroundPictureRanking();

        // A kept-vectors write that fails is tried again on the next look, even when nothing new was embedded.
        const keptFile = join(backgrounds, ".picture-vectors.json");
        rmSync(keptFile, { force: true });
        mkdirSync(keptFile);
        writeFileSync(join(backgrounds, "harbor.png"), await png(20, 40, 220));
        await rankLibraryBackgroundsByPicture(null as never, "the sea", library, 2, undefined, source);
        await settleBackgroundPictureRanking();
        assert.equal(lstatSync(keptFile).isDirectory(), true, "the write failed");
        rmSync(keptFile, { recursive: true });
        await rankLibraryBackgroundsByPicture(null as never, "the sea", library, 2, undefined, source);
        await settleBackgroundPictureRanking();
        assert.match(readFileSync(keptFile, "utf8"), /harbor\.png/u, "written on the next look");

        // A background replaced while the place is being embedded is not ranked by its old picture either.
        assert.ok(
          (
            await rankLibraryBackgroundsByPicture(null as never, "a forge with fire", library, 2, undefined, source)
          ).includes("forge.png"),
        );
        await settleBackgroundPictureRanking();
        const replacement = await png(240, 200, 40);
        const replacing = {
          ...failing,
          async embed(texts: string[]) {
            writeFileSync(join(backgrounds, "forge.png"), replacement);
            utimesSync(join(backgrounds, "forge.png"), new Date(), new Date(Date.now() + 20000));
            return source.embed(texts);
          },
        };
        assert.ok(
          !(
            await rankLibraryBackgroundsByPicture(null as never, "a forge with fire", library, 2, undefined, replacing)
          ).includes("forge.png"),
          "a background replaced during the query embedding is not ranked by its old picture",
        );
        await settleBackgroundPictureRanking();

        // A picture the model cannot read does not hold back the ones after it.
        writeFileSync(join(backgrounds, "harbor.png"), await png(20, 40, 220));
        const sent: string[] = [];
        let unreadable = "";
        const picky = {
          ...source,
          spaceId: "fixture:background-pictures-picky",
          async embedPictures(documents: Array<{ picture: string }>) {
            const [document] = documents;
            sent.push(document!.picture);
            unreadable ||= document!.picture;
            return document!.picture === unreadable ? null : source.embedPictures(documents);
          },
        };
        // An hour between looks: the failed picture's wait is over each time, and it still goes after the rest.
        const clock = Date.now;
        try {
          for (let look = 0; look < 3; look += 1) {
            Date.now = () => clock() + look * 3_600_000;
            await rankLibraryBackgroundsByPicture(null as never, "the sea", library, 2, undefined, picky);
            await settleBackgroundPictureRanking();
          }
        } finally {
          Date.now = clock;
        }
        assert.ok(
          sent.some((picture) => picture !== unreadable),
          "the next background is embedded past the one that fails",
        );

        // A picture whose embedding failed while the provider was down is read once the wait is over.
        let down = true;
        let tries = 0;
        const flaky = {
          ...source,
          spaceId: "fixture:background-pictures-flaky",
          async embedPictures(documents: Array<{ picture: string }>) {
            tries += 1;
            return down ? null : documents.map(() => [1, 0]);
          },
        };
        const lone = [{ filename: "forge.png" }];
        const lookFlaky = async () => {
          const ranked = await rankLibraryBackgroundsByPicture(null as never, "a forge", lone, 1, undefined, flaky);
          await settleBackgroundPictureRanking();
          return ranked;
        };
        await lookFlaky();
        assert.equal(tries, 1);
        down = false;
        await lookFlaky();
        assert.equal(tries, 1, "a picture that just failed waits before it is tried again");
        const realNow = Date.now;
        Date.now = () => realNow() + 60_000;
        try {
          await lookFlaky();
          assert.equal(tries, 2, "the picture is tried again after the wait");
          assert.deepEqual(await lookFlaky(), ["forge.png"]);
        } finally {
          Date.now = realNow;
        }

        // Two pictures whose waits are over: one that keeps failing does not keep the other from its retry.
        writeFileSync(join(backgrounds, "anvil.png"), await png(200, 200, 20));
        writeFileSync(join(backgrounds, "reef.png"), await png(20, 200, 200));
        const pair = [{ filename: "anvil.png" }, { filename: "reef.png" }];
        let broken = "";
        let reefDown = true;
        let reefRead = false;
        const fair = {
          ...source,
          spaceId: "fixture:background-pictures-fair",
          async embedPictures(documents: Array<{ picture: string }>) {
            const [document] = documents;
            broken ||= document!.picture;
            if (document!.picture === broken || reefDown) return null;
            reefRead = true;
            return [[0, 1]];
          },
        };
        const fairClock = Date.now;
        try {
          for (let look = 0; look < 5; look += 1) {
            Date.now = () => fairClock() + look * 3_600_000;
            // Both have failed once by the third look; from then on the reef picture can be read.
            if (look === 2) reefDown = false;
            await rankLibraryBackgroundsByPicture(null as never, "the sea", pair, 2, undefined, fair);
            await settleBackgroundPictureRanking();
          }
        } finally {
          Date.now = fairClock;
        }
        assert.equal(reefRead, true, "a due picture is retried even when another due picture keeps failing first");

        // A read shows the provider works again, which says nothing about a file that could not be prepared.
        const { PictureRetryDelays } = await import("../../../packages/server/src/services/embedding-pictures.js");
        const delays = new PictureRetryDelays();
        delays.failed("too-large", 0, true);
        delays.failed("turned-down", 0);
        delays.read();
        assert.equal(delays.state("too-large", 1), "waiting", "a file that could not be prepared keeps its wait");
        assert.equal(delays.state("turned-down", 1), "fresh", "a picture the provider turned down is tried again");
      },
    },
    {
      name: "the Background agent gets unlabelled backgrounds back, described by what their pictures show",
      run: async () => {
        if (!sharp) {
          console.log("sharp is not installed here: nothing to check");
          return;
        }
        const { embeddingPictureFromFile } =
          await import("../../../packages/server/src/services/embedding-pictures.js");
        writeFileSync(join(backgrounds, "IMG_2041.png"), await png(120, 120, 120));
        writeFileSync(join(backgrounds, "7f3a9c2b1d4e5f60a1b2c3d4.png"), await png(10, 90, 200));
        const castle = (await embeddingPictureFromFile(join(backgrounds, "IMG_2041.png")))!;
        const ocean = (await embeddingPictureFromFile(join(backgrounds, "7f3a9c2b1d4e5f60a1b2c3d4.png")))!;
        const describing = {
          spaceId: "fixture:background-describe",
          label: "Fixture",
          async embed(texts: string[]) {
            return texts.map((text) =>
              /a castle$/u.test(text)
                ? [1, 0, 0]
                : /the ocean$/u.test(text)
                  ? [0, 1, 0]
                  : /a harbor$/u.test(text)
                    ? [0, 0.9, 0.1]
                    : /a dragon$/u.test(text)
                      ? [-1, -1, -1]
                      : [0, 0, 1],
            );
          },
          async embedPictures(documents: Array<{ picture: string }>) {
            return documents.map((document) =>
              document.picture === castle ? [1, 0, 0] : document.picture === ocean ? [0, 1, 0] : [0, 0, 1],
            );
          },
        };
        const built = () =>
          buildBackgroundAgentCandidates({
            library: [
              { filename: "IMG_2041.png", tags: [] },
              { filename: "7f3a9c2b1d4e5f60a1b2c3d4.png", tags: [] },
              { filename: "castle_gate.png", tags: [] },
            ],
          });
        assert.deepEqual(built().leftOut.sort(), ["7f3a9c2b1d4e5f60a1b2c3d4.png", "IMG_2041.png"]);

        const first = await addPictureDescribedBackgrounds(null as never, built(), undefined, describing);
        assert.equal(first.leftOut.length, 2, "nothing is described before its picture is embedded");
        await settleBackgroundPictureRanking();

        const { candidates, leftOut } = await addPictureDescribedBackgrounds(
          null as never,
          built(),
          undefined,
          describing,
        );
        assert.deepEqual(leftOut, [], "both come back once their pictures are embedded");
        const described = new Map(candidates.map((item) => [item.filename, item.description]));
        assert.match(described.get("IMG_2041.png") ?? "", /^a castle, .* \(read from the picture\)$/u);
        assert.equal(described.get("7f3a9c2b1d4e5f60a1b2c3d4.png"), "the ocean, a harbor (read from the picture)");
        assert.equal(described.get("castle_gate.png"), undefined, "a readable name is listed as before");

        // An Embeddings model that reads no pictures leaves the list as it was.
        const textOnly = { ...describing, spaceId: "fixture:text-only", embedPictures: undefined };
        assert.equal(
          (await addPictureDescribedBackgrounds(null as never, built(), undefined, textOnly)).leftOut.length,
          2,
        );
        assert.equal(
          (await describeLibraryBackgroundsByPicture(null as never, ["IMG_2041.png"], undefined, null)).size,
          0,
          "no Embeddings model: nothing described",
        );
        await settleBackgroundPictureRanking();

        // The Library's search finds a picture by what it shows, and "Find similar" puts a copy first.
        writeFileSync(join(backgrounds, "IMG_2041 (2).png"), readFileSync(join(backgrounds, "IMG_2041.png")));
        assert.equal((await libraryPictureSearchStatus(null as never, textOnly)).readsPictures, false);
        await libraryPictureSearchStatus(null as never, describing);
        await settleBackgroundPictureRanking();
        const status = await libraryPictureSearchStatus(null as never, describing);
        assert.equal(status.readsPictures, true);
        assert.equal(status.read, status.total, "opening the page reads every picture");
        const found = await searchLibraryBackgroundsByPicture(null as never, "the ocean", describing);
        assert.equal(found[0]?.filename, "7f3a9c2b1d4e5f60a1b2c3d4.png");
        assert.equal(found.length, 1, "only a picture that stands out from the library is listed");
        assert.deepEqual(
          await searchLibraryBackgroundsByPicture(null as never, "a dragon", describing),
          [],
          "words no picture shows find nothing",
        );
        const similar = await similarLibraryBackgrounds(null as never, "IMG_2041.png", 3, describing);
        assert.equal(similar?.[0]?.filename, "IMG_2041 (2).png");
        assert.ok(similar![0]!.score >= SAME_PICTURE_SIMILARITY, "a copy counts as the same picture");
        assert.ok(!similar!.some((match) => match.filename === "IMG_2041.png"), "a picture is not like itself");
        assert.equal(
          await similarLibraryBackgrounds(null as never, "missing.png", 3, describing),
          null,
          "a picture with no vector yet",
        );

        // Stopping while the place kinds are embedded leaves the list as it was instead of ending the reply.
        const stopping = {
          ...describing,
          spaceId: "fixture:background-stop",
          async embed(): Promise<number[][]> {
            throw Object.assign(new Error("stopped"), { name: "AbortError" });
          },
        };
        await libraryPictureSearchStatus(null as never, stopping);
        await settleBackgroundPictureRanking();
        const stop = new AbortController();
        stop.abort();
        assert.equal(
          (await addPictureDescribedBackgrounds(null as never, built(), stop.signal, stopping)).leftOut.length,
          2,
          "a stop during the describe keeps the list",
        );

        // A picture replaced while the place kinds are embedded is not described by its old picture.
        const replacing = {
          ...describing,
          spaceId: "fixture:background-replaced",
          async embed(texts: string[]) {
            writeFileSync(join(backgrounds, "IMG_2041.png"), await png(200, 200, 30));
            return describing.embed(texts);
          },
        };
        await libraryPictureSearchStatus(null as never, replacing);
        await settleBackgroundPictureRanking();
        const afterReplace = await addPictureDescribedBackgrounds(null as never, built(), undefined, replacing);
        assert.deepEqual(afterReplace.leftOut, ["IMG_2041.png"], "the replaced picture waits for its new vector");
        await settleBackgroundPictureRanking();

        // A library whose pictures all show the words has no picture standing out from its median: each one that
        // clearly shows them is listed all the same.
        const allOcean = {
          ...describing,
          spaceId: "fixture:all-ocean",
          async embedPictures(documents: Array<{ picture: string }>) {
            return documents.map(() => [0, 1, 0]);
          },
        };
        await libraryPictureSearchStatus(null as never, allOcean);
        await settleBackgroundPictureRanking();
        const allFound = await searchLibraryBackgroundsByPicture(null as never, "the ocean", allOcean);
        assert.equal(allFound.length, (await libraryPictureSearchStatus(null as never, allOcean)).read);
        assert.ok(allFound.length > 1);
      },
    },
    {
      name: "pictures are read only when asked in 'ask' mode, Pause stops the reading, and the top bar lists it",
      run: async () => {
        if (!sharp) {
          console.log("sharp is not installed here: nothing to check");
          return;
        }
        writeFileSync(join(backgrounds, "ask-one.png"), await png(10, 200, 10));
        writeFileSync(join(backgrounds, "ask-two.png"), await png(200, 10, 200));
        let listed: ReturnType<typeof listBackgroundWork>["items"] = [];
        let pauseOnRead = false;
        let reads = 0;
        const asking = {
          spaceId: "fixture:ask-mode",
          label: "Fixture model",
          async embed(texts: string[]) {
            return texts.map(() => [1, 0]);
          },
          async embedPictures(documents: Array<{ picture: string }>) {
            reads += documents.length;
            listed = listBackgroundWork().items;
            if (pauseOnRead) pauseBackgroundPictureReading();
            return documents.map(() => [0, 1]);
          },
        };
        await setPictureReadingMode("ask");
        await libraryPictureSearchStatus(null as never, asking);
        await settleBackgroundPictureRanking();
        assert.equal(reads, 0, "nothing is read without asking");
        const before = await libraryPictureSearchStatus(null as never, asking);
        assert.equal(before.mode, "ask");
        assert.ok(before.unread.includes("ask-one.png"));

        assert.equal(await readBackgroundPictures(null as never, ["ask-one.png"], asking), true);
        await settleBackgroundPictureRanking();
        assert.equal(reads, 1, "only the picture asked for is read");
        const job = listed.find((item) => item.kind === "background-pictures");
        assert.equal(job?.total, 1, "the top bar lists the reading while it runs");
        assert.equal(job?.using, "Fixture model");
        assert.equal(job?.canPause, true);
        assert.equal(
          listBackgroundWork().items.some((item) => item.kind === "background-pictures"),
          false,
          "and drops it once done",
        );
        const afterOne = await libraryPictureSearchStatus(null as never, asking);
        assert.equal(afterOne.unread.includes("ask-one.png"), false);

        // Automatic reading, paused during its first picture: it stops there and stays stopped.
        await setPictureReadingMode("auto");
        pauseOnRead = true;
        reads = 0;
        await libraryPictureSearchStatus(null as never, asking);
        await settleBackgroundPictureRanking();
        assert.equal(reads, 1, "Pause stops after the picture being read");
        const paused = await libraryPictureSearchStatus(null as never, asking);
        await settleBackgroundPictureRanking();
        assert.equal(paused.paused, true);
        assert.equal(reads, 1, "nothing more is read while paused");

        // "Read all now" goes on.
        pauseOnRead = false;
        await readBackgroundPictures(null as never, null, asking);
        await settleBackgroundPictureRanking();
        const all = await libraryPictureSearchStatus(null as never, asking);
        await settleBackgroundPictureRanking();
        assert.deepEqual(all.unread, []);
        assert.equal(all.paused, false);
        assert.equal(await readBackgroundPictures(null as never, null, null), false, "no picture-reading model");
      },
    },
    {
      name: "a picture asked for while the library is being read goes next, not after the rest",
      run: async () => {
        if (!sharp) {
          console.log("sharp is not installed here: nothing to check");
          return;
        }
        for (const [name, shade] of [
          ["prio-a.png", 30],
          ["prio-b.png", 90],
          ["prio-c.png", 150],
        ] as const) {
          writeFileSync(join(backgrounds, name), await png(shade, shade, 255 - shade));
        }
        let reads = 0;
        let asked: string | undefined;
        const priority = {
          spaceId: "fixture:priority",
          label: "Fixture model",
          async embed(texts: string[]) {
            return texts.map(() => [1, 0]);
          },
          async embedPictures(documents: Array<{ picture: string }>) {
            reads++;
            if (reads === 1) {
              // The last unread picture in library order: without the request it would be read last.
              asked = (await libraryPictureSearchStatus(null as never, priority)).unread.at(-1);
              await readBackgroundPictures(null as never, [asked!], priority);
            } else if (reads === 2) pauseBackgroundPictureReading();
            return documents.map(() => [0, 1]);
          },
        };
        await setPictureReadingMode("auto");
        const start = await libraryPictureSearchStatus(null as never, priority);
        assert.ok(start.unread.length >= 3, "several pictures wait to be read");
        await settleBackgroundPictureRanking();
        assert.equal(reads, 2);
        const after = await libraryPictureSearchStatus(null as never, priority);
        await settleBackgroundPictureRanking();
        assert.ok(asked, "a picture was asked for");
        assert.equal(after.unread.includes(asked!), false, "the picture asked for was read second");
        await readBackgroundPictures(null as never, null, priority);
        await settleBackgroundPictureRanking();
      },
    },
    {
      name: "a picture asked for with a new Embeddings default while the old one reads is read with the new one",
      run: async () => {
        if (!sharp) {
          console.log("sharp is not installed here: nothing to check");
          return;
        }
        const fixture = (spaceId: string, onRead?: () => Promise<void>) => ({
          spaceId,
          label: spaceId,
          async embed(texts: string[]) {
            return texts.map(() => [1, 0]);
          },
          async embedPictures(documents: Array<{ picture: string }>) {
            await onRead?.();
            return documents.map(() => [0, 1]);
          },
        });
        const newer = fixture("fixture:newer");
        let switched = false;
        const older = fixture("fixture:older", async () => {
          if (switched) return;
          switched = true;
          await readBackgroundPictures(null as never, ["prio-b.png"], newer);
        });
        await setPictureReadingMode("ask");
        await readBackgroundPictures(null as never, ["prio-a.png"], older);
        for (let run = 0; run < 2; run++) await settleBackgroundPictureRanking();
        const status = await libraryPictureSearchStatus(null as never, newer);
        await settleBackgroundPictureRanking();
        assert.equal(status.unread.includes("prio-b.png"), false, "read once the older run ended");
        await setPictureReadingMode("auto");
      },
    },
    {
      name: "a deleted background's vector goes right away, a renamed one's moves with it",
      run: async () => {
        if (!sharp) return;
        const vectorsFile = join(backgrounds, ".picture-vectors.json");
        const kept = () =>
          Object.keys((JSON.parse(readFileSync(vectorsFile, "utf-8")) as { vectors: object }).vectors).sort();
        writeFileSync(join(backgrounds, "cleanup-keep.png"), await png(200, 200, 20));
        writeFileSync(join(backgrounds, "cleanup-gone.png"), await png(20, 200, 200));
        let reads = 0;
        const fixture = {
          spaceId: "fixture:cleanup",
          label: "Fixture",
          async embed(texts: string[]) {
            return texts.map(() => [1, 0]);
          },
          async embedPictures(documents: Array<{ picture: string }>) {
            reads += documents.length;
            return documents.map(() => [0, 1]);
          },
        };
        await readBackgroundPictures(null as never, ["cleanup-keep.png", "cleanup-gone.png"], fixture);
        await settleBackgroundPictureRanking();
        assert.ok(kept().includes("cleanup-keep.png") && kept().includes("cleanup-gone.png"), "both read");

        renameSync(join(backgrounds, "cleanup-keep.png"), join(backgrounds, "cleanup-renamed.png"));
        await moveBackgroundPictures([["cleanup-keep.png", "cleanup-renamed.png"]]);
        unlinkSync(join(backgrounds, "cleanup-gone.png"));
        await forgetBackgroundPictures(["cleanup-gone.png"]);
        assert.equal(kept().includes("cleanup-gone.png"), false, "the deleted picture's vector is gone from the file");
        assert.equal(kept().includes("cleanup-keep.png"), false, "the old name is gone");
        assert.ok(kept().includes("cleanup-renamed.png"), "the vector moved to the new name");

        const before = reads;
        await readBackgroundPictures(null as never, ["cleanup-renamed.png"], fixture);
        await settleBackgroundPictureRanking();
        assert.equal(reads, before, "the renamed picture is not read again");
        assert.ok(kept().includes("cleanup-renamed.png"));

        // Two renames at once both keep their vectors.
        writeFileSync(join(backgrounds, "cleanup-second.png"), await png(120, 40, 200));
        const both = [{ filename: "cleanup-renamed.png" }, { filename: "cleanup-second.png" }];
        await rankLibraryBackgroundsByPicture(null as never, "a place", both, 2, undefined, fixture);
        await settleBackgroundPictureRanking();
        renameSync(join(backgrounds, "cleanup-renamed.png"), join(backgrounds, "cleanup-x.png"));
        renameSync(join(backgrounds, "cleanup-second.png"), join(backgrounds, "cleanup-y.png"));
        await Promise.all([
          moveBackgroundPictures([["cleanup-renamed.png", "cleanup-x.png"]]),
          moveBackgroundPictures([["cleanup-second.png", "cleanup-y.png"]]),
        ]);
        assert.deepEqual(kept(), ["cleanup-x.png", "cleanup-y.png"], "both renamed vectors are kept");

        // A ranking that starts while a rename waits for its turn on the file does not read the renamed picture again.
        const readsBeforeQueued = reads;
        const earlier = forgetBackgroundPictures(["cleanup-none.png"]);
        renameSync(join(backgrounds, "cleanup-y.png"), join(backgrounds, "cleanup-z.png"));
        const queuedMove = moveBackgroundPictures([["cleanup-y.png", "cleanup-z.png"]]);
        const xz = [{ filename: "cleanup-x.png" }, { filename: "cleanup-z.png" }];
        await rankLibraryBackgroundsByPicture(null as never, "a place", xz, 2, undefined, fixture);
        await Promise.all([earlier, queuedMove, settleBackgroundPictureRanking()]);
        assert.equal(reads, readsBeforeQueued, "the renamed picture keeps its vector");
        assert.deepEqual(kept(), ["cleanup-x.png", "cleanup-z.png"]);

        // A picture deleted while it is being read gets no vector.
        writeFileSync(join(backgrounds, "cleanup-brief.png"), await png(30, 30, 30));
        const deleting = {
          ...fixture,
          async embedPictures(documents: Array<{ picture: string }>) {
            unlinkSync(join(backgrounds, "cleanup-brief.png"));
            await forgetBackgroundPictures(["cleanup-brief.png"]);
            return documents.map(() => [0, 1]);
          },
        };
        await rankLibraryBackgroundsByPicture(
          null as never,
          "a place",
          [...xz, { filename: "cleanup-brief.png" }],
          3,
          undefined,
          deleting,
        );
        await settleBackgroundPictureRanking();
        assert.equal(kept().includes("cleanup-brief.png"), false, "the deleted picture's vector is not kept");

        // A rename while the vectors are being read from the file keeps its vector: the read waits for the file's
        // turn, and the rename is applied to what it read. Another space in memory first, so the vectors are read.
        await rankLibraryBackgroundsByPicture(null as never, "a place", [], 1, undefined, {
          ...fixture,
          spaceId: "fixture:elsewhere",
        });
        await settleBackgroundPictureRanking();
        assert.deepEqual(kept(), ["cleanup-x.png", "cleanup-z.png"], "the file still holds the first space");
        const readsBeforeLoading = reads;
        const loading = rankLibraryBackgroundsByPicture(null as never, "a place", xz, 2, undefined, fixture);
        renameSync(join(backgrounds, "cleanup-x.png"), join(backgrounds, "cleanup-w.png"));
        const movedWhileLoading = moveBackgroundPictures([["cleanup-x.png", "cleanup-w.png"]]);
        await Promise.all([loading, movedWhileLoading, settleBackgroundPictureRanking()]);
        assert.deepEqual(kept(), ["cleanup-w.png", "cleanup-z.png"], "the file has the rename");
        const wz = [{ filename: "cleanup-w.png" }, { filename: "cleanup-z.png" }];
        assert.equal(
          (await rankLibraryBackgroundsByPicture(null as never, "a place", wz, 2, undefined, fixture)).length,
          2,
          "both are ranked right away",
        );
        await settleBackgroundPictureRanking();
        assert.equal(reads, readsBeforeLoading, "the renamed picture is not read again");
        assert.deepEqual(kept(), ["cleanup-w.png", "cleanup-z.png"]);
      },
    },
    {
      name: "sticker picture vectors of deleted files are dropped",
      run: async () => {
        if (!sharp) return;
        const { EmbeddingPictureStore } =
          await import("../../../packages/server/src/services/embedding-picture-store.js");
        const folder = join(directory, "stickers-cleanup");
        mkdirSync(folder, { recursive: true });
        const file = join(folder, ".picture-vectors.json");
        const a = join(folder, "a.png");
        const b = join(folder, "b.png");
        writeFileSync(a, await png(200, 20, 20));
        writeFileSync(b, await png(20, 200, 20));
        const fixture = {
          spaceId: "fixture:stickers",
          label: "Fixture",
          async embed(texts: string[]) {
            return texts.map(() => [1, 0]);
          },
          async embedPictures(documents: Array<{ picture: string }>) {
            return documents.map(() => [0, 1]);
          },
        };
        const keys = () => Object.keys((JSON.parse(readFileSync(file, "utf-8")) as { vectors: object }).vectors);
        const store = new EmbeddingPictureStore(file, "fixture", "sticker-pictures");
        store.warm(fixture, "fixture:stickers", [
          { path: a, text: "a" },
          { path: b, text: "b" },
        ]);
        await store.settle();
        assert.equal(keys().length, 2);
        unlinkSync(b);
        await store.forgetMissing();
        assert.deepEqual(
          keys().map((key) => key.split("\u0000")[0]),
          [a],
          "only the remaining picture's vector is kept",
        );

        // A file deleted while nothing was running is let go when the store is next loaded.
        unlinkSync(a);
        const fresh = new EmbeddingPictureStore(file, "fixture", "sticker-pictures");
        assert.equal(fresh.vectorFor("fixture:stickers", a, "a"), null);
        fresh.warm(fixture, "fixture:stickers", []);
        await fresh.settle();
        assert.deepEqual(keys(), [], "pruned on load and written with the next pass");
      },
    },
  ]);
} finally {
  rmSync(directory, { recursive: true, force: true });
}

console.log("background-picture-ranking regression passed");
