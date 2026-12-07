// QC panel 5 (Dec 6, H4): built-in model downloads.
// - a failed download is named in plain words: "fetch failed" and socket errors mean the download server could not
//   be reached, ENOSPC means the disk is full, anything else is "something went wrong" with the raw text as a detail;
// - every Sidecar Download button fetches one variant: the one picked on the page, else the one set up, else the
//   recommended Q8 that Runtime settings offer (the page's "Download now" used to fetch Q4 while Runtime settings
//   recommended Q8).
import assert from "node:assert/strict";
import type { SidecarModelInfo } from "@marinara-engine/shared";
import { downloadFailureKind } from "../../../packages/client/src/lib/download-failure.js";
import {
  RECOMMENDED_SIDECAR_QUANTIZATION,
  sidecarDownloadPick,
} from "../../../packages/client/src/lib/sidecar-download-pick.js";

assert.equal(downloadFailureKind("fetch failed"), "network");
assert.equal(downloadFailureKind("getaddrinfo ENOTFOUND huggingface.co"), "network");
assert.equal(downloadFailureKind("read ECONNRESET"), "network");
assert.equal(downloadFailureKind("ENOSPC: no space left on device, write"), "space");
assert.equal(downloadFailureKind("HTTP 404 Not Found"), "other");
assert.equal(downloadFailureKind(undefined), "other");

const model = (quantization: SidecarModelInfo["quantization"], backend: SidecarModelInfo["backend"] = "llama_cpp") =>
  ({
    quantization,
    backend,
    label: `Gemma ${quantization}`,
    filename: quantization,
    sizeBytes: 1,
    ramBytes: 1,
  }) as SidecarModelInfo;
const curatedModels = [model("q4_k_m"), model("q8_0"), model("q4_k_m", "mlx")];
const config = { backend: "llama_cpp" as const, quantization: null };

assert.equal(RECOMMENDED_SIDECAR_QUANTIZATION, "q8_0");
assert.equal(sidecarDownloadPick({ pickedQuantization: null, config, curatedModels })?.quantization, "q8_0");
assert.equal(
  sidecarDownloadPick({ pickedQuantization: "q4_k_m", config, curatedModels })?.quantization,
  "q4_k_m",
  "a chip picked on the page wins",
);
assert.equal(
  sidecarDownloadPick({ pickedQuantization: null, config: { ...config, quantization: "q4_k_m" }, curatedModels })
    ?.quantization,
  "q4_k_m",
  "the variant already set up comes next",
);
assert.equal(
  sidecarDownloadPick({ pickedQuantization: null, config: { backend: "mlx", quantization: null }, curatedModels })
    ?.backend,
  "mlx",
  "only the runtime's own variants are offered",
);
assert.equal(sidecarDownloadPick({ pickedQuantization: null, config, curatedModels: [] }), null);

console.log("model download failures: ok");
