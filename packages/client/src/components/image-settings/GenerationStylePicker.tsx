// One line, "Style: <name> · Change", for a picture generator. It starts on the open chat's (or its chat
// setup's) image style, else the Model's own, else the Style Profiles default; Change swaps the line for the
// style list in place. The pick is for this generation only and is not saved anywhere.
import { useEffect, useRef, useState } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { ImageStyleProfileSettings } from "@marinara-engine/shared";
import { useChat } from "../../hooks/use-chats";
import { readChatMetadata } from "../../lib/chat-wizard-defaults";
import { resolveGenerationStyle, type GenerationStyle } from "../../lib/generation-style";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";
import { Select } from "../ui/Select";

/** The style a generator dialog sends, with the pick it keeps until the dialog closes. */
export function useGenerationStyle(open: boolean, connectionDefaultParameters: unknown) {
  const profiles = useUIStore((s) => s.imageStyleProfiles);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const { data: chat } = useChat(open ? activeChatId : null);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    if (!open) setPicked(null);
  }, [open]);
  const style = resolveGenerationStyle({
    picked,
    chatMetadata: chat ? readChatMetadata(chat) : null,
    connectionDefaultParameters,
    profiles,
  });
  return { style, picked, setPicked, profiles };
}

export function GenerationStylePicker({
  style,
  picked,
  onPick,
  profiles,
  disabled,
}: {
  style: GenerationStyle;
  picked: string | null;
  onPick: (id: string | null) => void;
  profiles: ImageStyleProfileSettings;
  disabled?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [choosing, setChoosing] = useState(false);
  const selectRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (choosing) selectRef.current?.focus();
  }, [choosing]);
  const label = localizeUi("ui.ui.generationStyle.label");
  if (choosing) {
    return (
      <div className="space-y-1.5" data-generation-style="">
        <span className="block text-xs font-medium text-[var(--foreground)]">{label}</span>
        <Select
          label={label}
          buttonRef={selectRef}
          value={picked ?? ""}
          disabled={disabled}
          options={[
            {
              value: "",
              label: localizeUi("ui.ui.generationStyle.useDefault", { name: style.inheritedName }),
            },
            ...profiles.profiles.map((profile) => ({ value: profile.id, label: profile.name })),
          ]}
          onChange={(value) => {
            onPick(value || null);
            setChoosing(false);
          }}
          className="w-full rounded-lg px-3 py-2 text-xs pointer-coarse:min-h-11 max-sm:text-[13px]"
        />
      </div>
    );
  }
  return (
    <p
      className="flex flex-wrap items-center gap-x-1.5 text-xs text-[var(--muted-foreground)] max-sm:text-[13px]"
      data-generation-style=""
    >
      <span className="text-[var(--foreground)]">{localizeUi("ui.ui.generationStyle.line", { name: style.name })}</span>
      <span aria-hidden="true">·</span>
      <button
        type="button"
        onClick={() => setChoosing(true)}
        disabled={disabled}
        aria-label={label}
        className="rounded text-[var(--primary)] underline-offset-2 hover:underline disabled:opacity-50 touch:min-h-11"
      >
        {localizeUi("ui.ui.generationStyle.change")}
      </button>
    </p>
  );
}
