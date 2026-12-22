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
  forgetBackgroundPictures,
  moveBackgroundPictures,
  rankLibraryBackgroundsByPicture,
  settleBackgroundPictureRanking,
} = await import("../../../packages/server/src/services/generation/background-picture-ranking.js");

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
        const pair = [{ filename: "cleanup-keep.png" }, { filename: "cleanup-gone.png" }];
        await rankLibraryBackgroundsByPicture(null as never, "a place", pair, 2, undefined, fixture);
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
        const ranked = await rankLibraryBackgroundsByPicture(
          null as never,
          "a place",
          [{ filename: "cleanup-renamed.png" }],
          1,
          undefined,
          fixture,
        );
        await settleBackgroundPictureRanking();
        assert.equal(reads, before, "the renamed picture is not read again");
        assert.deepEqual(ranked, ["cleanup-renamed.png"], "and is ranked right away");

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
  ]);
} finally {
  rmSync(directory, { recursive: true, force: true });
}

console.log("background-picture-ranking regression passed");
