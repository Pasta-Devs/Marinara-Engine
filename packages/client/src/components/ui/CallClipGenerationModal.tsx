import { useEffect, useMemo, useState } from "react";
import { Wand2 } from "lucide-react";
import {
  CONVERSATION_CALL_CHARACTER_VIDEO_CLIP_KINDS,
  type ConversationCallCharacterVideoClipKind,
} from "@marinara-engine/shared";
import { useConnections } from "../../hooks/use-connections";
import { type CharacterCallVideoGenerationInput } from "../../hooks/use-characters";
import { cn } from "../../lib/utils";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "./neutral-surface-styles";
import { Modal } from "./Modal";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "./Spinner";
import { Checkbox } from "./Checkbox";

type VideoGenerationConnectionOption = {
  id: string;
  name?: string;
  model?: string | null;
  provider?: string | null;
  defaultForAgents?: boolean | string | null;
};

const CALL_VIDEO_CLIP_LABEL_BY_KIND: Record<ConversationCallCharacterVideoClipKind, string> = {
  idle: "ui.ui.callclipgenerationmodal.kindIdle",
  talking: "ui.ui.callclipgenerationmodal.kindTalking",
  laughing: "ui.ui.callclipgenerationmodal.kindLaughing",
  angry: "ui.ui.callclipgenerationmodal.kindAngry",
  crying: "ui.ui.callclipgenerationmodal.kindCrying",
  sighing: "ui.ui.callclipgenerationmodal.kindSighing",
};

function isDefaultVideoGenerationConnection(connection: VideoGenerationConnectionOption) {
  return connection.defaultForAgents === true || connection.defaultForAgents === "true";
}

export function CallClipGenerationModal({
  open,
  entityName,
  initialKind = null,
  generating,
  onClose,
  onGenerate,
}: {
  open: boolean;
  entityName: string;
  initialKind?: ConversationCallCharacterVideoClipKind | null;
  generating: boolean;
  onClose: () => void;
  onGenerate: (input: CharacterCallVideoGenerationInput) => void | Promise<void>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: connectionsList } = useConnections();
  const videoConnections = useMemo(() => {
    if (!connectionsList) return [];
    return (connectionsList as VideoGenerationConnectionOption[])
      .filter((connection) => connection.provider === "video_generation")
      .sort((a, b) => Number(isDefaultVideoGenerationConnection(b)) - Number(isDefaultVideoGenerationConnection(a)));
  }, [connectionsList]);
  const defaultConnectionId =
    videoConnections.find(isDefaultVideoGenerationConnection)?.id ?? videoConnections[0]?.id ?? null;
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [includeAvatarReference, setIncludeAvatarReference] = useState(true);
  const [selectedKinds, setSelectedKinds] = useState<ConversationCallCharacterVideoClipKind[]>(
    initialKind ? [initialKind] : CONVERSATION_CALL_CHARACTER_VIDEO_CLIP_KINDS,
  );
  const [customClipEnabled, setCustomClipEnabled] = useState(false);
  const [customClipLabel, setCustomClipLabel] = useState("");
  const [customClipPrompt, setCustomClipPrompt] = useState("");

  useEffect(() => {
    if (!open) return;
    const nextKinds = initialKind ? [initialKind] : CONVERSATION_CALL_CHARACTER_VIDEO_CLIP_KINDS;
    setSelectedKinds(nextKinds);
    setConnectionId(null);
    setIncludeAvatarReference(true);
    setCustomClipEnabled(false);
    setCustomClipLabel("");
    setCustomClipPrompt("");
  }, [initialKind, open]);

  const effectiveConnectionId = connectionId ?? defaultConnectionId;
  const customClipReady = customClipEnabled && customClipLabel.trim().length > 0 && customClipPrompt.trim().length > 0;
  const canGenerate = (selectedKinds.length > 0 || customClipReady) && Boolean(effectiveConnectionId) && !generating;

  const toggleKind = (kind: ConversationCallCharacterVideoClipKind) => {
    setSelectedKinds((current) => {
      const exists = current.includes(kind);
      const next = exists ? current.filter((item) => item !== kind) : [...current, kind];
      if (next.length === 0 && !customClipEnabled) return current;
      return next;
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeDisabled={generating}
      closeButtonClassName="max-sm:hidden"
      title={localizeUi("ui.ui.callclipgenerationmodal.generateCallClips")}
      width="max-w-lg"
      footer={
        <>
          <button
            type="button"
            onClick={() =>
              void onGenerate({
                clipKinds: selectedKinds,
                clipCount: selectedKinds.length,
                connectionId: effectiveConnectionId,
                includeAvatarReference,
                customClip: customClipReady
                  ? {
                      label: customClipLabel.trim(),
                      prompt: customClipPrompt.trim(),
                    }
                  : null,
              })
            }
            disabled={!canGenerate}
            className={SHEET_BUTTON_PRIMARY}
          >
            {generating ? <Spinner size="sm" /> : <Wand2 size="0.875rem" />}
            {localizeUi("ui.ui.callclipgenerationmodal.generateCallClips")}
          </button>
          <button type="button" onClick={onClose} disabled={generating} className={SHEET_BUTTON_QUIET}>
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("ui.ui.callclipgenerationmodal.generateVideoCallLoopClipsFor")} {entityName}
          {localizeUi("ui.ui.callclipgenerationmodal.marinaraWillUseTheSelectedVideoGenerationConnection")}
        </p>

        <label className="grid gap-1.5 text-xs font-semibold text-[var(--foreground)]">
          {localizeUi("ui.ui.callclipgenerationmodal.videoGenerationConnection")}
          <ConnectionSelect
            job={localizeUi("connections.picker.job.callClips")}
            kind="video"
            value={effectiveConnectionId}
            onChange={setConnectionId}
            defaultLabel={
              videoConnections.length
                ? undefined
                : localizeUi("ui.ui.callclipgenerationmodal.noVideoGenerationConnections")
            }
            className="rounded-lg px-3 py-2 text-sm font-medium max-sm:min-h-11 max-sm:text-[13px]"
          />
        </label>

        <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/60 px-3 py-2">
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-[var(--foreground)]">
              {localizeUi("ui.ui.callclipgenerationmodal.useAvatarAsReference")}
            </span>
            <span className="block text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
              {localizeUi("ui.ui.callclipgenerationmodal.recommendedForFirstAndFinalFrameMatching")}
            </span>
          </span>
          <Checkbox
            checked={includeAvatarReference}
            onChange={(event) => setIncludeAvatarReference(event.target.checked)}
            className="h-4 w-4 accent-[var(--primary)]"
          />
        </label>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[var(--foreground)]">
              {localizeUi("ui.ui.callclipgenerationmodal.clipsToGenerate")}
            </span>
            <span className="rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-[0.6875rem] max-sm:text-[13px] font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.selection.selectedCount", { count: selectedKinds.length })}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CONVERSATION_CALL_CHARACTER_VIDEO_CLIP_KINDS.map((kind) => {
              const selected = selectedKinds.includes(kind);
              const disableClearingLastKind = selected && selectedKinds.length === 1 && !customClipEnabled;
              return (
                <label
                  key={kind}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium max-sm:min-h-11 transition-colors",
                    selected
                      ? "border-[var(--primary)]/45 bg-[var(--primary)]/10 text-[var(--foreground)]"
                      : "border-[var(--border)] bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                    disableClearingLastKind && "cursor-not-allowed opacity-70",
                  )}
                >
                  <Checkbox
                    checked={selected}
                    disabled={disableClearingLastKind}
                    onChange={() => toggleKind(kind)}
                    className="h-3.5 w-3.5 accent-[var(--primary)] disabled:cursor-not-allowed"
                  />
                  {localizeUi(CALL_VIDEO_CLIP_LABEL_BY_KIND[kind])}
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/45 p-3">
          <label className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-[var(--foreground)]">
                {localizeUi("ui.ui.callclipgenerationmodal.customClip")}
              </span>
              <span className="block text-[0.6875rem] max-sm:text-[13px] leading-snug text-[var(--muted-foreground)]">
                {localizeUi("ui.ui.callclipgenerationmodal.addANamedActionClipTheCharacterCanLater")}
              </span>
            </span>
            <Checkbox
              checked={customClipEnabled}
              onChange={(event) => setCustomClipEnabled(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
            />
          </label>

          {customClipEnabled ? (
            <div className="grid gap-2">
              <label className="grid gap-1 text-xs font-semibold text-[var(--foreground)]">
                {localizeUi("ui.ui.callclipgenerationmodal.clipName")}
                <input
                  type="text"
                  value={customClipLabel}
                  onChange={(event) => setCustomClipLabel(event.target.value)}
                  placeholder={localizeUi("ui.ui.callclipgenerationmodal.kissing")}
                  maxLength={80}
                  className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm max-sm:text-base font-medium text-[var(--foreground)] outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-[var(--foreground)]">
                {localizeUi("ui.ui.callclipgenerationmodal.action")}
                <textarea
                  value={customClipPrompt}
                  onChange={(event) => setCustomClipPrompt(event.target.value)}
                  placeholder={localizeUi("ui.ui.callclipgenerationmodal.blowAKissTowardTheScreenThenReturnTo")}
                  rows={3}
                  maxLength={800}
                  className="resize-none rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm max-sm:text-base font-medium text-[var(--foreground)] outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
                />
              </label>
              {selectedKinds.length === 0 ? (
                <p className="text-[0.6875rem] max-sm:text-[13px] leading-snug text-[var(--muted-foreground)]">
                  {localizeUi("ui.ui.callclipgenerationmodal.onlyTheCustomClipWillBeGenerated")}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
