// LocalModelUnavailable — the one way the app says that a small built-in model (Marinara's own search, the built-in
// voices, Local Whisper, the avatars' mood reader) can't run here: the same sentence everywhere, then what to use
// instead. The sentence is the device's, the Lite build's, or that of an install that lost ONNX Runtime
// (`useSmallModelsUnsupported`). The larger built-in models are a separate program and never use this.
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSmallModelsUnsupported } from "../../hooks/use-local-models";

/** What the person was about to use; each names its other way. */
export type SmallModelUse = "search" | "memoryRecall" | "gameAssets" | "voice" | "dictation" | "moods";

export function useLocalModelUnavailableText(): (use: SmallModelUse) => string {
  const { t } = useTranslation();
  const why = useSmallModelsUnsupported() ?? "device";
  return (use) =>
    `${t(`connections.localModelUnavailable.why.${why}`)} ${t(`connections.localModelUnavailable.${use}`)}`;
}

/** The message as a box in the theme's accent held steady, beside what it is about. `children` go under it. */
export function LocalModelUnavailable({ use, children }: { use: SmallModelUse; children?: ReactNode }) {
  const text = useLocalModelUnavailableText();
  return (
    <div
      role="note"
      data-local-model-unavailable={use}
      className="mari-device-warn rounded-lg border border-[var(--marinara-app-accent-static)]/20 bg-[var(--marinara-app-accent-static)]/5 p-2.5 text-[0.6875rem]"
    >
      <p className="text-[var(--foreground)]">{text(use)}</p>
      {children}
    </div>
  );
}
