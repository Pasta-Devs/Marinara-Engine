// ──────────────────────────────────────────────
// ONNX Runtime session options for every local model
// ──────────────────────────────────────────────
// By default ONNX Runtime starts one thread per core, pins each to its core and keeps them spinning between runs.
// The memory embeddings made after a reply then held all six cores of a Rock Pi until the board stopped
// responding (#10197). Every session the server opens (memory embeddings, Whisper, built-in TTS, the avatar emotion
// model) takes these options instead: half the cores, at least one, with idle threads asleep. Giving the count also
// stops the pinning.
import { availableParallelism } from "node:os";

export const ONNX_SESSION_OPTIONS = {
  intraOpNumThreads: Math.max(1, Math.floor(availableParallelism() / 2)),
  extra: { session: { intra_op: { allow_spinning: "0" } } },
};
