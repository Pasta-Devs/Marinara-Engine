// The iPhone TestFlight workflow's App Store Connect script (mobile/scripts/app-store-connect.mjs): the API token it
// signs with the team key, the message that names each missing setting and where it goes, and what each state of an
// uploaded build means for the run.
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appStoreToken, buildOutcome, readKey } from "../../../mobile/scripts/app-store-connect.mjs";
import { runNamedCases } from "../fixtures/named-cases.js";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const KEY_ID = "2X9R4HXF34";
const ISSUER_ID = "57246542-96fe-1a63-e053-0824d011072a";

/** A folder like the one the workflow writes, holding `text` as the key's file. */
function keysFolder(text: string) {
  const folder = mkdtempSync(join(tmpdir(), "testflight-key-"));
  writeFileSync(join(folder, `AuthKey_${KEY_ID}.p8`), text, "utf8");
  return folder;
}

function messageOf(run: () => unknown) {
  try {
    run();
  } catch (error) {
    return (error as Error).message;
  }
  assert.fail("expected an error");
}

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
// The workflow writes the secret's text with printf '%s\n', so the file ends with a newline.
const folder = keysFolder(`${pem}\n`);

await runNamedCases([
  {
    name: "the token is an ES256 JSON Web Token that the key's public half verifies",
    run: () => {
      const now = Date.UTC(2026, 11, 22, 12);
      const key = readKey({ ...settings(), API_PRIVATE_KEYS_DIR: folder });
      const [header, claims, signature] = appStoreToken(key, now).split(".");
      assert.deepEqual(decode(header), { alg: "ES256", kid: KEY_ID, typ: "JWT" });
      const iat = now / 1000;
      assert.deepEqual(decode(claims), { iss: ISSUER_ID, iat, exp: iat + 900, aud: "appstoreconnect-v1" });
      const signed = Buffer.from(`${header}.${claims}`);
      const raw = Buffer.from(signature, "base64url");
      assert.equal(raw.length, 64, "ES256 signatures are r and s, 32 bytes each");
      assert.ok(verify("sha256", signed, { key: publicKey, dsaEncoding: "ieee-p1363" }, raw));
      assert.ok(!verify("sha256", Buffer.from(`${header}.x`), { key: publicKey, dsaEncoding: "ieee-p1363" }, raw));
    },
  },
  {
    name: "every missing setting is named with where it goes",
    run: () => {
      const empty = mkdtempSync(join(tmpdir(), "testflight-key-"));
      try {
        const message = messageOf(() => readKey({ API_PRIVATE_KEYS_DIR: empty }, { teamId: true }));
        for (const name of [
          "APP_STORE_CONNECT_ISSUER_ID",
          "APP_STORE_CONNECT_KEY_ID",
          "APP_STORE_CONNECT_PRIVATE_KEY",
          "APPLE_TEAM_ID",
        ]) {
          assert.match(message, new RegExp(`${name} is missing`));
        }
        assert.match(message, /app-store environment/);
        assert.match(message, /repository variable/);
        // The wait for Apple needs no team id.
        const withoutTeam = messageOf(() =>
          readKey({ ...settings(), APP_STORE_CONNECT_ISSUER_ID: "", API_PRIVATE_KEYS_DIR: folder }),
        );
        assert.match(withoutTeam, /APP_STORE_CONNECT_ISSUER_ID is missing/);
        assert.doesNotMatch(withoutTeam, /APPLE_TEAM_ID|PRIVATE_KEY/);
      } finally {
        rmSync(empty, { recursive: true, force: true });
      }
    },
  },
  {
    name: "a key file that is not a .p8 key is refused, and the workflow's file with its last newline is read",
    run: () => {
      const wrong = keysFolder(`${KEY_ID}\n`);
      try {
        assert.match(
          messageOf(() => readKey({ ...settings(), API_PRIVATE_KEYS_DIR: wrong })),
          /APP_STORE_CONNECT_PRIVATE_KEY is not the text of an App Store Connect key/,
        );
      } finally {
        rmSync(wrong, { recursive: true, force: true });
      }
      const key = readKey(
        { ...settings(), APPLE_TEAM_ID: "ABCDE12345", API_PRIVATE_KEYS_DIR: folder },
        { teamId: true },
      );
      assert.equal(key.keyId, KEY_ID);
      assert.equal(key.issuerId, ISSUER_ID);
    },
  },
  {
    name: "each state of an uploaded build means wait, ready or refused with Apple's reasons",
    run: () => {
      const upload = (state: string, errors: object[] = []) => ({
        id: "u",
        type: "buildUploads",
        attributes: { state: { state, errors } },
      });
      const build = (processingState: string) => ({ id: "b", type: "builds", attributes: { processingState } });
      const beta = (internalBuildState: string) => ({
        id: "d",
        type: "buildBetaDetails",
        attributes: { internalBuildState },
      });

      assert.deepEqual(buildOutcome({}), { outcome: "wait" });
      assert.deepEqual(buildOutcome({ upload: upload("PROCESSING") }), { outcome: "wait" });
      assert.deepEqual(buildOutcome({ build: build("PROCESSING"), beta: beta("PROCESSING") }), { outcome: "wait" });
      assert.deepEqual(buildOutcome({ build: build("VALID"), beta: beta("PROCESSING") }), { outcome: "wait" });
      assert.deepEqual(buildOutcome({ build: build("VALID"), beta: beta("READY_FOR_BETA_TESTING") }), {
        outcome: "ready",
      });
      assert.deepEqual(buildOutcome({ build: build("VALID"), beta: beta("IN_BETA_TESTING") }), { outcome: "ready" });

      const missing = { code: "ITMS-91053", description: "Missing API declaration" };
      assert.deepEqual(buildOutcome({ upload: upload("FAILED", [missing]) }), {
        outcome: "refused",
        reason: "ITMS-91053: Missing API declaration",
      });
      assert.deepEqual(buildOutcome({ upload: upload("COMPLETE", [missing]), build: build("INVALID") }), {
        outcome: "refused",
        reason: "ITMS-91053: Missing API declaration",
      });
      assert.match(buildOutcome({ build: build("FAILED") }).reason ?? "", /marked the build FAILED/);
      assert.match(
        buildOutcome({ build: build("VALID"), beta: beta("MISSING_EXPORT_COMPLIANCE") }).reason ?? "",
        /export compliance/,
      );
      assert.equal(buildOutcome({ build: build("VALID"), beta: beta("EXPIRED") }).outcome, "refused");
    },
  },
]);

rmSync(folder, { recursive: true, force: true });

function settings(): Record<string, string> {
  return { APP_STORE_CONNECT_KEY_ID: KEY_ID, APP_STORE_CONNECT_ISSUER_ID: ISSUER_ID };
}
