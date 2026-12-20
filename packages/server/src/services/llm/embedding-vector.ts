/** An embedding vector as every consumer reads it: a non-empty, flat list of finite numbers. */
export function isEmbeddingVector(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((entry) => typeof entry === "number" && Number.isFinite(entry))
  );
}

/**
 * Why `value` is not an embedding vector, for the error a user sees (#9960). llama-server's own `/embeddings` returns
 * one vector wrapped in another list (`[[...]]`), which its OpenAI-compatible `/v1/embeddings` does not.
 */
export function embeddingVectorProblem(value: unknown): string | null {
  if (isEmbeddingVector(value)) return null;
  if (Array.isArray(value) && value.some(Array.isArray)) {
    return "The embedding service returned a nested list ([[...]]) instead of one list of numbers. OpenAI-compatible servers such as llama-server need /v1 at the end of the Embedding endpoint URL, for example http://127.0.0.1:8080/v1.";
  }
  return "The embedding service returned a vector that is not a list of numbers.";
}
