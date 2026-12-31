import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { api, ApiError } from "../lib/api-client";
import { toastError } from "../lib/error-text";
import { useUIStore } from "../stores/ui.store";
import { useWandResult } from "./use-wand-result";

/**
 * The guards every editor wand shares (card fields, wardrobe items, lorebook entries): one call at a time, aborted when
 * the editor closes or moves to another `identity`, and `apply` only while the editor still shows it. `apply` returns
 * false to keep the author's newer text. In a card editor the message offers Undo (`useWandResult`).
 */
export function useEditorWand<Target>(identity: string) {
  const { t } = useTranslation();
  const finish = useWandResult();
  const latestIdentity = useRef(identity);
  useLayoutEffect(() => {
    latestIdentity.current = identity;
  });
  const alive = useRef(false);
  const active = useRef<{ identity: string; controller: AbortController } | null>(null);
  const [pending, setPending] = useState<{ identity: string; target: Target } | null>(null);
  const mutation = useMutation({
    mutationFn: ({ path, body, controller }: { path: string; body: object; controller: AbortController }) =>
      api.post<unknown>(path, { ...body, debugMode: useUIStore.getState().debugMode }, { signal: controller.signal }),
  });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      active.current?.controller.abort();
    };
  }, [identity]);

  const run = async <Result>({
    target,
    path,
    body,
    label,
    apply,
    stillOpen = () => true,
    changedText,
    failedText,
  }: {
    target: Target;
    path: string;
    body: object;
    /** What was written, for the success toast. */
    label: string;
    apply: (result: Result) => boolean;
    stillOpen?: () => boolean;
    changedText?: string;
    failedText: string;
  }) => {
    if (active.current?.identity === identity && !active.current.controller.signal.aborted) return;
    active.current?.controller.abort();
    const controller = new AbortController();
    active.current = { identity, controller };
    setPending({ identity, target });
    const stillHere = () =>
      alive.current && !controller.signal.aborted && latestIdentity.current === identity && stillOpen();
    try {
      const result = (await mutation.mutateAsync({ path, body, controller })) as Result;
      if (!stillHere()) return;
      finish(label, () => apply(result), changedText);
    } catch (error) {
      if (!stillHere()) return;
      const code = error instanceof ApiError ? (error.payload as { code?: unknown } | undefined)?.code : undefined;
      if (code === "outputLimit") toast.error(t("ui.cardFields.outputLimit"));
      else toastError(error, failedText);
    } finally {
      if (active.current?.controller === controller) {
        active.current = null;
        if (alive.current) setPending(null);
      }
    }
  };

  return { run, pendingTarget: pending?.identity === identity ? pending.target : null };
}
