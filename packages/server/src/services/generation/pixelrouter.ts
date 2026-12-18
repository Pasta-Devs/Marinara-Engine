import type {
  ImageGenRequest,
  ImageGenResult,
  VideoGenerationRequest,
  VideoGenerationResult,
} from "@marinara-engine/shared";

// https://pixelrouter.ai/docs — text prompts only. Never retry a generation POST.
type Kind = "image" | "video";
type Input = {
  type: Kind;
  model: string;
  prompt: string;
  aspect_ratio: string;
  duration?: number;
  resolution?: string;
};
type Row = Record<string, unknown>;
type Ticket = { id: string; type: Kind; model: string; limit: number; initial?: Row };

function amount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    throw new Error("Invalid Pixel Router price or spending cap");
  return value;
}

export function pixelRouter(key = process.env.PIXELROUTER_API_KEY?.trim() ?? "", signal?: AbortSignal) {
  if (!/^pr_(?:test_[a-f0-9]{48}|live_[a-f0-9]{64})$/.test(key)) throw new Error("Set a Pixel Router API key");
  const sandbox = key.startsWith("pr_test_");
  const cap = amount(Number(process.env.PIXELROUTER_MAX_USD ?? (sandbox ? 0.25 : 0)));
  if (!cap) throw new Error("Set PIXELROUTER_MAX_USD to a positive per-output cap before live use");
  const timeout = (ms: number) =>
    signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);

  async function api(path: string, data?: Row, token?: string): Promise<Row> {
    const response = await fetch("https://pixelrouter.ai/v1/" + path, {
      method: data ? "POST" : "GET",
      redirect: "error",
      signal: timeout(30000),
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        ...(token && { "Idempotency-Key": token }),
      },
      body: data && JSON.stringify(data),
    });
    if (!response.ok) throw new Error("Pixel Router HTTP " + response.status);
    const result = (await response.json()) as Row;
    if (result.sandbox !== sandbox) throw new Error("Unexpected Pixel Router account mode");
    return result;
  }

  function verify(data: Row, type: Kind, model: string, limit: number) {
    if (
      data.type !== type ||
      typeof data.model !== "string" ||
      !/^[\w.-]+\/[\w.-]+$/.test(data.model) ||
      (model !== "auto" && model !== data.model) ||
      amount(data.cost_usd) > limit
    )
      throw new Error("Unexpected or over-budget Pixel Router response");
    return { model: data.model, limit: amount(data.cost_usd) || Math.min(limit, 0.000001) };
  }

  async function submit(input: Input): Promise<Ticket> {
    if (!input.prompt.trim()) throw new Error("A text prompt is required");
    const body = { ...input, max_cost: cap };
    if (sandbox) {
      delete body.duration;
      delete body.resolution;
    }
    for (let i = 0; i < (input.model === "auto" ? 2 : 1); i++) {
      const quote = verify(await api("quotes", body), input.type, body.model, body.max_cost);
      body.model = quote.model;
      body.max_cost = quote.limit;
    }
    try {
      const job = await api("generations", body, crypto.randomUUID());
      const id = job.id;
      if (
        typeof id !== "string" ||
        !/^(gen|live)_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
        id.startsWith("gen_") !== sandbox
      )
        throw new Error();
      return { id, model: body.model, type: body.type, limit: body.max_cost, initial: job };
    } catch {
      throw new Error("Submission uncertain. Check Pixel Router activity before retrying.");
    }
  }

  async function check(ticket: Ticket) {
    const job = ticket.initial ?? (await api("generations/" + ticket.id));
    delete ticket.initial;
    if (job.id !== ticket.id) throw new Error("Receipt changed");
    if (job.status === "pending" || job.status === "unknown") return null;
    if (job.status !== "completed" || typeof job.output !== "string" || !job.output)
      throw new Error("Generation failed");
    verify(job, ticket.type, ticket.model, ticket.limit);
    const url = new URL(job.output, sandbox ? "https://pixelrouter.ai" : undefined);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      (sandbox && (url.origin !== "https://pixelrouter.ai" || !url.pathname.startsWith("/media/")))
    )
      throw new Error("Invalid output URL");
    return { url: url.href, model: ticket.model, id: ticket.id, costUsd: sandbox ? 0 : amount(job.cost_usd) };
  }

  async function generate(input: Input) {
    const ticket = await submit(input);
    const deadline = Date.now() + (input.type === "image" ? 300000 : 1800000);
    try {
      while (Date.now() < deadline) {
        signal?.throwIfAborted();
        const result = await check(ticket);
        if (result) return result;
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    } catch {
      /* Report only the receipt. Signed URLs and prompts must stay private. */
    }
    throw new Error("Check Pixel Router job " + ticket.id + " before retrying.");
  }
  return { submit, check, generate };
}

export async function downloadMedia(url: string, type: Kind, signal?: AbortSignal) {
  const budget = AbortSignal.timeout(60000);
  const response = await fetch(url, { redirect: "error", signal: signal ? AbortSignal.any([budget, signal]) : budget });
  const limit = (type === "video" ? 96 : 24) * 1024 * 1024;
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > limit)
    throw new Error("Media download failed or too large");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("Media download too large");
    }
    chunks.push(value);
  }
  const buffer = Buffer.concat(chunks);
  const tag = buffer.toString("ascii", 4, 8);
  if (type === "video" && tag === "ftyp") return { buffer, mimeType: "video/mp4", ext: "mp4" };
  if (type === "image") {
    if (buffer.toString("hex", 0, 8) === "89504e470d0a1a0a") return { buffer, mimeType: "image/png", ext: "png" };
    if (buffer.toString("hex", 0, 3) === "ffd8ff") return { buffer, mimeType: "image/jpeg", ext: "jpg" };
    if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP")
      return { buffer, mimeType: "image/webp", ext: "webp" };
  }
  throw new Error("Unexpected media format");
}

export async function pixelRouterStill(apiKey: string, request: ImageGenRequest): Promise<ImageGenResult> {
  if (
    !apiKey.trim() ||
    request.editMode ||
    request.referenceImage ||
    request.referenceImages?.length ||
    request.seedOverride !== undefined
  )
    throw new Error("Use a configured Pixel Router key and a text prompt without seed or edit controls");
  const shape = (request.width ?? 1024) / (request.height ?? 1024);
  const ratio = shape > 1.2 ? "16:9" : shape < 0.83 ? "9:16" : "1:1";
  const prompt = request.negativePrompt?.trim()
    ? request.prompt + "\nAvoid: " + request.negativePrompt.trim()
    : request.prompt;
  const output = await pixelRouter(apiKey.trim(), request.signal).generate({
    type: "image",
    model: request.model?.trim() || "auto",
    prompt,
    aspect_ratio: ratio,
  });
  const { buffer, ext, mimeType } = await downloadMedia(output.url, "image", request.signal);
  return { base64: buffer.toString("base64"), ext, mimeType };
}

export async function pixelRouterClip(apiKey: string, request: VideoGenerationRequest): Promise<VideoGenerationResult> {
  if (!apiKey.trim() || request.referenceImage || request.lastFrameImage)
    throw new Error("Use a configured Pixel Router key and a text-only video prompt");
  const output = await pixelRouter(apiKey.trim(), request.signal).generate({
    type: "video",
    model: request.model?.trim() || "auto",
    prompt: request.prompt,
    aspect_ratio: request.aspectRatio,
    duration: request.durationSeconds,
    resolution: request.resolution,
  });
  const { buffer } = await downloadMedia(output.url, "video", request.signal);
  return { base64: buffer.toString("base64"), mimeType: "video/mp4", ext: "mp4" };
}
