// A message the composer half-created (saved, but its files failed to attach) is deleted again, so sending once
// more leaves no text-only copy behind. Shared by the roleplay and Conversation composers.
import assert from "node:assert/strict";
import {
  createUserMessageWithRollback,
  toPersistedAttachments,
  type PersistedAttachment,
} from "../../../packages/client/src/components/chat/composer/composer-send.js";

const photo: PersistedAttachment = {
  type: "image/png",
  data: "data:image/png;base64,AA==",
  filename: "a.png",
  name: "a.png",
};

function fakeServer({ failCreate = false, failSave = false, failRemove = false } = {}) {
  const calls: string[] = [];
  return {
    calls,
    create: async () => {
      calls.push("create");
      if (failCreate) throw new Error("create failed");
      return { id: "m1" };
    },
    saveAttachments: async (messageId: string, attachments: PersistedAttachment[]) => {
      calls.push(`save ${messageId} ${attachments.map((attachment) => attachment.name).join(",")}`);
      if (failSave) throw new Error("save failed");
    },
    remove: async (messageId: string) => {
      calls.push(`remove ${messageId}`);
      if (failRemove) throw new Error("remove failed");
    },
  };
}

// The files are saved on the new message; nothing is removed.
{
  const server = fakeServer();
  const result = await createUserMessageWithRollback({ ...server, attachments: [photo] });
  assert.deepEqual(result, { ok: true, messageId: "m1" });
  assert.deepEqual(server.calls, ["create", "save m1 a.png"]);
}

// No files: no save call.
{
  const server = fakeServer();
  const result = await createUserMessageWithRollback({ ...server, attachments: [] });
  assert.deepEqual(result, { ok: true, messageId: "m1" });
  assert.deepEqual(server.calls, ["create"]);
}

// The message itself failed: there is nothing to remove.
{
  const server = fakeServer({ failCreate: true });
  const result = await createUserMessageWithRollback({ ...server, attachments: [photo] });
  assert.equal(result.ok, false);
  assert.equal(!result.ok && result.rollbackFailed, false);
  assert.equal(!result.ok && (result.error as Error).message, "create failed");
  assert.deepEqual(server.calls, ["create"]);
}

// The files failed: the half-created message is removed again.
{
  const server = fakeServer({ failSave: true });
  const result = await createUserMessageWithRollback({ ...server, attachments: [photo] });
  assert.equal(result.ok, false);
  assert.equal(!result.ok && result.rollbackFailed, false);
  assert.equal(!result.ok && (result.error as Error).message, "save failed");
  assert.deepEqual(server.calls, ["create", "save m1 a.png", "remove m1"]);
}

// The removal failed too: the caller is told the partial message may still be there.
{
  const server = fakeServer({ failSave: true, failRemove: true });
  const result = await createUserMessageWithRollback({ ...server, attachments: [photo] });
  assert.equal(result.ok, false);
  assert.equal(!result.ok && result.rollbackFailed, true);
  assert.equal(!result.ok && (result.error as Error).message, "save failed");
}

// A composer attachment is saved under its file name.
assert.deepEqual(
  toPersistedAttachments([{ type: "text/plain", data: "data:text/plain;base64,AA==", name: "notes.txt" }]),
  [{ type: "text/plain", data: "data:text/plain;base64,AA==", filename: "notes.txt", name: "notes.txt" }],
);

// A picture from the chat's gallery keeps its link, so the sent message can regenerate it.
assert.deepEqual(
  toPersistedAttachments([
    {
      type: "image/png",
      data: "data:image/png;base64,AA==",
      name: "picture.png",
      galleryId: "g1",
      url: "/api/gallery/file/c/p.png",
      prompt: "a cat",
    },
  ]),
  [
    {
      type: "image/png",
      data: "data:image/png;base64,AA==",
      filename: "picture.png",
      name: "picture.png",
      galleryId: "g1",
      url: "/api/gallery/file/c/p.png",
      prompt: "a cat",
    },
  ],
);

// A Generate a picture description remembers the version it was typed for.
assert.deepEqual(
  toPersistedAttachments([
    {
      type: "image/png",
      data: "data:image/png;base64,AA==",
      name: "picture.png",
      galleryId: "g1",
      url: "/u",
      prompt: "a cat",
      pictureUse: "sent",
      description: "my cat",
    },
  ])[0],
  {
    type: "image/png",
    data: "data:image/png;base64,AA==",
    filename: "picture.png",
    name: "picture.png",
    galleryId: "g1",
    url: "/u",
    prompt: "a cat",
    pictureUse: "sent",
    description: "my cat",
    descriptionGalleryId: "g1",
  },
);

console.log("composer send rollback: ok");
