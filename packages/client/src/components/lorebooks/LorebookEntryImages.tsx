import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { useIsMutating } from "@tanstack/react-query";
import type { LorebookEntryImage } from "@marinara-engine/shared";
import { lorebookKeys, useUpdateLorebookEntry, useUploadLorebookEntryImage } from "../../hooks/use-lorebooks";
import { ReferenceImagesPanel } from "../ui/ReferenceImagesPanel";
import { Checkbox } from "../ui/Checkbox";
import { HelpTooltip } from "../ui/HelpTooltip";

/** An entry's reference pictures: the shared panel, saved straight to the entry (captions on blur or collapse). */
export function LorebookEntryImages({
  lorebookId,
  entryId,
  images,
  onDraftChange,
  onAddWardrobeKey,
  hasWardrobeKey,
}: {
  lorebookId: string;
  entryId: string;
  images: LorebookEntryImage[];
  onDraftChange: (images: LorebookEntryImage[]) => void;
  onAddWardrobeKey: () => void;
  hasWardrobeKey: boolean;
}) {
  const { t } = useTranslation();
  const upload = useUploadLorebookEntryImage(lorebookId, entryId);
  const changingImages = useIsMutating({ mutationKey: lorebookKeys.imageChange(lorebookId, entryId), exact: true }) > 0;
  const update = useUpdateLorebookEntry();
  const remove = useUpdateLorebookEntry({ lorebookId, entryId });
  const [draft, setDraft] = useState(images);
  const draftRef = useRef(images);
  const dirtyRef = useRef(false);
  const busyRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const busy = saving || changingImages;
  const [error, setError] = useState("");
  const flushOnUnmountRef = useRef(() => {});
  flushOnUnmountRef.current = () => {
    if (dirtyRef.current && !busyRef.current) {
      update.mutate(
        { lorebookId, entryId, images: draftRef.current },
        {
          onError: () => toast.error(t("lorebook.images.saveError")),
        },
      );
    }
  };
  useEffect(() => () => flushOnUnmountRef.current(), []);

  useEffect(() => {
    if (!dirtyRef.current && !busyRef.current) {
      draftRef.current = images;
      setDraft(images);
      onDraftChange(images);
    }
  }, [images, onDraftChange]);

  function setImages(next: LorebookEntryImage[]) {
    draftRef.current = next;
    setDraft(next);
    onDraftChange(next);
  }

  async function save(next: LorebookEntryImage[], mutation = update) {
    const saved = await mutation.mutateAsync({ lorebookId, entryId, images: next });
    setImages(saved.images ?? []);
    dirtyRef.current = false;
  }

  async function run(operation: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    setError("");
    try {
      await operation();
    } catch {
      setError(t("lorebook.images.saveError"));
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  }

  async function uploadFiles(files: File[]) {
    await run(async () => {
      for (const file of files) {
        try {
          const saved = await upload.mutateAsync({
            file,
            beforeUpload: dirtyRef.current ? () => save(draftRef.current) : undefined,
          });
          setImages(saved.images ?? []);
        } catch {
          setError(t("ui.lorebooks.expandeddrawer.imageUploadError"));
          return;
        }
      }
    });
  }

  return (
    <ReferenceImagesPanel
      images={draft}
      help={t("ui.lorebooks.expandeddrawer.imagesHelp")}
      busy={busy}
      error={error}
      onError={setError}
      onFiles={(files) => void uploadFiles(files)}
      onCaptionChange={(path, caption) => {
        dirtyRef.current = true;
        setImages(draftRef.current.map((current) => (current.path === path ? { ...current, caption } : current)));
      }}
      onCaptionCommit={() => {
        if (dirtyRef.current) void run(() => save(draftRef.current));
      }}
      onRemove={(path) =>
        void run(() =>
          save(
            draftRef.current.filter((current) => current.path !== path),
            remove,
          ),
        )
      }
      onExpandedChange={(expanded) => {
        if (!expanded && dirtyRef.current) void run(() => save(draftRef.current));
      }}
      onRetry={dirtyRef.current ? () => void run(() => save(draftRef.current)) : undefined}
      renderImageExtra={(image) => (
        <div className="flex items-center gap-1">
          <label
            className="flex min-h-11 items-center gap-2 text-xs"
            // Keeps a focused caption from saving (and disabling this box) before the click lands.
            onPointerDown={(event) => event.preventDefault()}
          >
            <Checkbox
              checked={image.notReference !== true}
              disabled={busy}
              onChange={(event) => {
                const reference = event.target.checked;
                dirtyRef.current = true;
                setImages(
                  draftRef.current.map((current) => {
                    if (current.path !== image.path) return current;
                    const { notReference: _previous, ...rest } = current;
                    return reference ? rest : { ...rest, notReference: true };
                  }),
                );
                void run(() => save(draftRef.current));
              }}
            />
            <span>{t("lorebook.images.imageReference")}</span>
          </label>
          <HelpTooltip text={t("lorebook.images.imageReferenceHelp")} wide />
        </div>
      )}
      extraActions={
        <button
          type="button"
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            if (dirtyRef.current)
              void run(async () => {
                await save(draftRef.current);
                onAddWardrobeKey();
              });
            else onAddWardrobeKey();
          }}
          disabled={hasWardrobeKey || busy}
          className="mari-editor-action pointer-coarse:!min-h-11"
        >
          {t("lorebook.images.addWardrobeKey")}
        </button>
      }
    />
  );
}
