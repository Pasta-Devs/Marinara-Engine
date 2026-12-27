// The search model's own process (#11698)
// local-embedder.ts starts it for the first text and ends it after ten idle minutes. It is a process and not a worker
// thread because only that gives the memory back everywhere: on macOS, Node's allocator keeps what a disposed ONNX
// session or an ended worker freed, and the server went on holding all of it.
// It loads the already-downloaded files only (no network: local-embedder.ts downloads them) and answers { id, text }
// with { id, vector } or { id, error }.
import { availableParallelism } from "node:os";

const [cacheDir, modelId] = process.argv.slice(2) as [string, string];
const send = (message: object) => void process.send?.(message);

// The channel closes however the server ends, also when it crashes or is killed.
process.on("disconnect", () => process.exit());
// Ctrl+C and a closed terminal reach every process at once. The server may still be waiting for a vector then.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => {});

try {
  const { pipeline, env } = await import("@huggingface/transformers");
  env.cacheDir = cacheDir;
  env.allowLocalModels = true;
  env.useBrowserCache = false;
  const embed = await pipeline("feature-extraction", modelId, {
    dtype: "q8", // quantized for speed + small size
    local_files_only: true,
    // By default ONNX Runtime starts a thread on every core, pins each one there and keeps them spinning between
    // runs, so the embeddings made after each reply could hold every core of a small board (#10197). Half the
    // cores, at least one, with idle threads asleep; giving a count also stops the pinning.
    session_options: {
      intraOpNumThreads: Math.max(1, Math.floor(availableParallelism() / 2)),
      extra: { session: { intra_op: { allow_spinning: "0" } } },
    },
  });
  process.on("message", async ({ id, text }: { id: number; text: string }) => {
    try {
      const output = await embed(text, { pooling: "mean", normalize: true });
      // output.tolist() returns [[...floats]]
      send({ id, vector: output.tolist()[0] });
    } catch (error) {
      send({ id, error: error instanceof Error ? error.message : String(error) });
    }
  });
  send({ ready: true });
} catch (error) {
  send({ failed: error instanceof Error ? error.message : String(error) });
}
