import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Shapes, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  BOARD_PACK_MAX_BYTES,
  boardIconIds,
  boardPackSprite,
  parseBoardPack,
  type BoardPack,
} from "@marinara-engine/shared";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { ApiError, getPrivilegedActionErrorMessage } from "../../lib/api-client";
import { useIconPackActions, useIconPackLibrary, type IconPreview } from "../../lib/art-pack";
import { boardSliceStyle } from "../../lib/board-art-cells";
import { downloadJsonFile, sanitizeExportFilenamePart } from "../../lib/download-json";
import { toastError } from "../../lib/error-text";
import { pickFiles } from "../../lib/pick-files";
import { IconPackSelect } from "../game/IconPackSelect";
import { Button, IconButton } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_DESTRUCTIVE, SHEET_BUTTON_PRIMARY, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { PanelSection } from "../ui/PanelSection";

type Preview = IconPreview | { pack: BoardPack; definition: string; notes: string[] };

export function IconPacksSection() {
  const { t } = useTranslation();
  const { data } = useIconPackLibrary();
  const { choose, install, remove, preview } = useIconPackActions();
  const [detail, setDetail] = useState<Preview | null>(null);
  const busy = install.isPending || remove.isPending || choose.isPending || preview.isPending;
  const close = () => {
    setDetail(null);
    preview.reset();
    install.reset();
  };
  const readFile = async (file: File) => {
    try {
      if (file.size > BOARD_PACK_MAX_BYTES) return toast.error(t("game.iconPacks.tooLarge"));
      const definition = await file.text();
      const read = parseBoardPack(definition);
      if (!read.ok) return toast.error(t("game.iconPacks.invalid", { reason: read.issues[0] }));
      if (!boardIconIds(read.pack).length) return toast.error(t("game.iconPacks.noIcons"));
      setDetail({ pack: read.pack, definition, notes: read.notes });
    } catch (error) {
      toastError(error, t("game.iconPacks.importFailed"));
    }
  };
  const confirmRemoval = async ({ pack, sha256 }: IconPreview) => {
    const confirmed = await showConfirmDialog({
      title: t("game.tilePacks.removeNamed", { name: pack.name }),
      message: t("game.iconPacks.removeConfirm", { name: pack.name }),
      confirmLabel: t("game.tilePacks.remove"),
      tone: "destructive",
    });
    if (confirmed)
      remove.mutate(
        { id: pack.id, sha256 },
        {
          onSuccess: close,
          onError: (error) => {
            toast.error(getPrivilegedActionErrorMessage(error, t("game.iconPacks.removeFailed")));
            if (error instanceof ApiError && error.status === 409) close();
          },
        },
      );
  };
  const exportPack = async (pack: BoardPack) => {
    try {
      await downloadJsonFile(pack, sanitizeExportFilenamePart(pack.name) + ".icons.json");
    } catch (error) {
      toastError(error, t("game.iconPacks.exportFailed"));
    }
  };
  const pack = detail?.pack;
  const ids = pack ? boardIconIds(pack) : [];
  return (
    <>
      <PanelSection
        title={t("game.iconPacks.title")}
        icon={<Shapes size="0.8125rem" />}
        action={
          <IconButton
            size="small"
            label={t("game.iconPacks.import")}
            disabled={busy || !data}
            onClick={() =>
              pickFiles({ accept: ".json,application/json", onSelect: (files) => void readFile(files[0]!) })
            }
          >
            <Upload size="0.75rem" />
          </IconButton>
        }
      >
        <div className="space-y-2 p-2">
          <IconPackSelect
            disabled={busy}
            onChange={(id) =>
              choose.mutate(id, {
                onError: (error) => toast.error(getPrivilegedActionErrorMessage(error, t("game.iconPacks.saveFailed"))),
              })
            }
          />
          {data?.packs.length === 0 && (
            <p className="text-xs text-[var(--muted-foreground)]">{t("game.iconPacks.empty")}</p>
          )}
          {data?.packs.map((row) => (
            <Button
              key={row.id}
              variant="card"
              disabled={busy}
              className="w-full min-w-0"
              aria-label={t("game.iconPacks.preview", { name: row.name })}
              onClick={() =>
                preview.mutate(row.id, {
                  onSuccess: (preview) => setDetail(preview),
                  onError: (error) => toastError(error, t("game.iconPacks.loadFailed")),
                })
              }
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{row.name}</span>
                  <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">
                    {t("game.iconPacks.details", { version: row.version, count: row.icons })}
                  </span>
                </span>
                {data.active === row.id && (
                  <span className="text-[0.6875rem] font-medium text-[var(--primary)]">
                    {t("game.iconPacks.active")}
                  </span>
                )}
                <ChevronRight className="shrink-0" size="0.75rem" />
              </span>
            </Button>
          ))}
        </div>
      </PanelSection>
      {detail && pack && (
        <Modal
          open
          onClose={close}
          title={t("definition" in detail ? "game.iconPacks.import" : "game.iconPacks.title")}
          closeDisabled={busy}
          width="max-w-md"
          footer={
            "definition" in detail ? (
              <button
                type="button"
                className={SHEET_BUTTON_PRIMARY}
                disabled={busy}
                onClick={() =>
                  install.mutate(detail.definition, {
                    onSuccess: (result) => {
                      toast.success(
                        t(
                          result.status === "unchanged" ? "game.tilePacks.importUnchanged" : "game.tilePacks.imported",
                          { name: pack.name },
                        ),
                      );
                      close();
                    },
                    onError: (error) =>
                      toast.error(getPrivilegedActionErrorMessage(error, t("game.iconPacks.importFailed"))),
                  })
                }
              >
                {t("game.iconPacks.confirm")}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className={SHEET_BUTTON_SECONDARY}
                  disabled={busy}
                  onClick={() => void exportPack(pack)}
                >
                  {t("game.tilePacks.export")}
                </button>
                <button
                  type="button"
                  className={SHEET_BUTTON_DESTRUCTIVE}
                  disabled={busy}
                  onClick={() => void confirmRemoval(detail)}
                >
                  {t("game.tilePacks.remove")}
                </button>
              </>
            )
          }
        >
          <div className="space-y-3">
            <div className="break-words">
              <h3 className="font-semibold">{pack.name}</h3>
              <p className="text-xs text-[var(--muted-foreground)]">
                {t("game.iconPacks.details", { version: pack.version, count: ids.length })} · {pack.id}
              </p>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {ids.slice(0, 24).map((id) => {
                const slice = boardPackSprite([pack], id);
                return (
                  slice && (
                    <div key={id} className="aspect-square rounded-lg bg-[var(--secondary)] p-1.5">
                      <span
                        role="img"
                        aria-label={id}
                        title={id}
                        className="block h-full w-full"
                        style={boardSliceStyle(slice)}
                      />
                    </div>
                  )
                );
              })}
            </div>
            {"notes" in detail &&
              detail.notes.slice(0, 3).map((note) => (
                <p key={note} className="break-words text-xs">
                  {note}
                </p>
              ))}
          </div>
        </Modal>
      )}
    </>
  );
}
