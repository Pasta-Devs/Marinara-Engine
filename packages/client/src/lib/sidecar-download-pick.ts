import type { SidecarConfig, SidecarModelInfo, SidecarQuantization } from "@marinara-engine/shared";

/** Recommended in Runtime settings: the variant downloaded when nothing else was picked. */
export const RECOMMENDED_SIDECAR_QUANTIZATION: SidecarQuantization = "q8_0";

/** The variant a Download button fetches: the one picked, else the one set up, else the recommended one. */
export function sidecarDownloadPick(state: {
  pickedQuantization: SidecarQuantization | null;
  config: Pick<SidecarConfig, "backend" | "quantization">;
  curatedModels: readonly SidecarModelInfo[];
}): SidecarModelInfo | null {
  const models = state.curatedModels.filter((model) => model.backend === state.config.backend);
  const list = models.length ? models : state.curatedModels;
  const find = (quantization: SidecarQuantization | null) =>
    quantization ? list.find((model) => model.quantization === quantization) : undefined;
  return (
    find(state.pickedQuantization) ??
    find(state.config.quantization) ??
    find(RECOMMENDED_SIDECAR_QUANTIZATION) ??
    list[0] ??
    null
  );
}
