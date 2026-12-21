// platform/local-models/decision-server-runtimes.ts for the phone build (#11270). The decision models' server programs
// run on a computer, so no build is offered for this device and none is installed. The pinned builds are repeated,
// since services/sidecar/decision-byo.ts reads them and the platform module cannot be imported without Node;
// scripts/regressions/server/web-core-off-switches.regression.ts keeps the two equal.
import type * as Platform from "../../platform/local-models/decision-server-runtimes.js";
import { refuse } from "../not-available.js";
import type { PublicPart, WebVersionOf } from "../shape.js";
import type * as Web from "./decision-server-runtimes.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Decision model servers";

const LLAMA_TAG = "b12503";
const llamaAsset = (
  variant: string,
  file: string,
  size: number,
  sha256: string,
  gpu = false,
): Platform.DecisionServerAsset => ({
  variant,
  name: `llama-${LLAMA_TAG}-bin-${file}`,
  url: `https://github.com/ggml-org/llama.cpp/releases/download/${LLAMA_TAG}/llama-${LLAMA_TAG}-bin-${file}`,
  size,
  sha256,
  executable: file.startsWith("win-") ? "llama-server.exe" : "llama-server",
  gpu,
});

/**
 * The pinned server builds, by runtime. Sizes and digests were read from the release files themselves.
 */
export const DECISION_SERVER_RUNTIMES: typeof Platform.DECISION_SERVER_RUNTIMES = {
  // The first llama.cpp builds that answer `/v1/systemone` natively (ggml-org PR #29818).
  llama_systemone: {
    id: `llama-${LLAMA_TAG}`,
    assets: [
      llamaAsset(
        "linux-x64-cpu",
        "ubuntu-x64.tar.gz",
        23_784_463,
        "0d585f8a78ffdfdc4f6303a089aaa1379c15323b33483b6548c85c774a376a9d",
      ),
      llamaAsset(
        "linux-x64-vulkan",
        "ubuntu-vulkan-x64.tar.gz",
        36_726_636,
        "f39d2bc07eee32e438f08ee3fe2ef3d282e61674196e0dc2871160e2fadc5434",
        true,
      ),
      llamaAsset(
        "linux-arm64-cpu",
        "ubuntu-arm64.tar.gz",
        19_377_874,
        "e2b566c5368e2e781b73e5c6222f9512c9e6bc563cf4863a42b675356fb6df6a",
      ),
      llamaAsset(
        "macos-arm64-metal",
        "macos-arm64.tar.gz",
        17_282_183,
        "e88d7e91198d0de6ceb3d33711ac01ee0d5b519cd9ba4e81854e3bba84f22214",
        true,
      ),
      llamaAsset(
        "macos-x64-cpu",
        "macos-x64.tar.gz",
        13_055_174,
        "4c42388726490b1ed7864dc621dd29526f0ced3d617a96c5ac111287a7a68ba5",
      ),
      llamaAsset(
        "android-arm64-cpu",
        "android-arm64.tar.gz",
        80_724_801,
        "e28de50b97489af1d4cd061337961baa63b8418ec8c57a31a40145fbfc36fb79",
      ),
      llamaAsset(
        "win-x64-cpu",
        "win-cpu-x64.zip",
        25_521_102,
        "64bee9b6fece8e66c665c40290cbb84706af23c670041d024b56a71a39859d77",
      ),
      llamaAsset(
        "win-x64-vulkan",
        "win-vulkan-x64.zip",
        38_603_975,
        "6c83027548f989a4d5c9502b31b580dc5e1254998bd49c1d78e85f316900d118",
        true,
      ),
      llamaAsset(
        "win-arm64-cpu",
        "win-cpu-arm64.zip",
        13_838_966,
        "56df5e64f4763ff9a8ca5e1a5b54a5839b4becb99e0e2f1ba8ad80dbf50faf05",
      ),
    ],
  },
  // Valen's own build: Linux x64, CPU, AVX2/FMA/F16C/BMI2, glibc 2.35 or newer.
  valen_gguf: {
    id: "valen-gguf-0.2.0",
    assets: [
      {
        variant: "linux-x64-cpu",
        name: "valen-gguf-runtime-0.2.0-linux-x86_64.tar.gz",
        url: "https://github.com/Valen-Team/Valen/releases/download/gguf-runtime-v0.2.0/valen-gguf-runtime-0.2.0-linux-x86_64.tar.gz",
        size: 32_070_054,
        sha256: "4b3b6035adbb99f3bb47c75e55804e1f650f96b35b825d95a6cd4ae85ce39537",
        executable: "llama-server",
        gpu: false,
      },
    ],
  },
  // Winnow's own build: Linux x64, CUDA 13, kernels for sm_120 only. It links the
  // system's CUDA 13 runtime, cuBLAS and NCCL, which the preflight looks for.
  winnow_cuda: {
    id: "winnow-v2026.10.06",
    assets: [
      {
        variant: "linux-x64-cuda",
        name: "winnow-linux-x86_64-cuda-v2026.10.06.tar.gz",
        url: "https://github.com/EldanRing/winnow-inference/releases/download/v2026.10.06/winnow-linux-x86_64-cuda-v2026.10.06.tar.gz",
        size: 56_974_684,
        sha256: "8829a53e29136ad4ca93366d3853cb41c7396bd2972b9d18b6d798cecbe1d37b",
        executable: "winnow-server",
        gpu: true,
      },
    ],
  },
};

/** The script runs on the Node that runs the Engine, which a phone does not have, so there is no path to give. */
export const VALEN_ONNX_SCRIPT = "";

/** Null: no build of any runtime is offered for this device. */
export const decisionServerAsset: typeof Platform.decisionServerAsset = () => null;
export const hasDecisionServerBuild: typeof Platform.hasDecisionServerBuild = () => false;
/** Null: nothing is installed. */
export const decisionServerInstall: typeof Platform.decisionServerInstall = () => null;
/** Nothing to download, as when no build is offered. */
export const decisionServerDownloadBytes: typeof Platform.decisionServerDownloadBytes = () => 0;
// Where a build is installed. Only the installer and its regressions use it, so it is not repeated.
export const installDir: typeof Platform.installDir = () => refuse(FEATURE);

const service: PublicPart<typeof Platform.decisionServerRuntimeService> = {
  /** Nothing is installing, so there is nothing to cancel. */
  cancel: () => {},
  ensureInstalled: async () => refuse(FEATURE),
  /** Nothing was installed, so there is nothing to remove. */
  remove: async () => {},
  diskBytes: () => 0,
};

export const decisionServerRuntimeService = service as typeof Platform.decisionServerRuntimeService;
