// LocalModelUnavailable — the one way the app says this device can't run a small built-in model (Marinara's own
// search, the built-in voices, Local Whisper, the avatars' mood reader): the same sentence everywhere, then what to
// use instead. `useSmallModelsRun` says when. The larger built-in models are a separate program and never use this.
import type { ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

/** What the person was about to use; each names its other way. */
export type SmallModelUse = "search" | "memoryRecall" | "gameAssets" | "voice" | "dictation" | "moods";

export function localModelUnavailableText(t: TFunction, use: SmallModelUse): string {
  return `${t("connections.localModelUnavailable.cannotRun")} ${t(`connections.localModelUnavailable.${use}`)}`;
}

/** The message as a box, beside what it is about. `children` go under it. */
export function LocalModelUnavailable({ use, children }: { use: SmallModelUse; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div
      role="note"
      data-local-model-unavailable={use}
      className="mari-device-warn rounded-lg border border-[var(--warning)]/30 bg-[var(--warning)]/10 p-2.5 text-[0.6875rem]"
    >
      <p className="text-[var(--foreground)]">{localModelUnavailableText(t, use)}</p>
      {children}
    </div>
  );
}
