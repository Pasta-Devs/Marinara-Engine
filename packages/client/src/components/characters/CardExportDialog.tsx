import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation as useUiTranslation } from "react-i18next";
import { api } from "../../lib/api-client";
import { useCharacter } from "../../hooks/use-characters";
import { useLorebooks } from "../../hooks/use-lorebooks";
import {
  ExportFormatDialog,
  type ExportFormatChoice,
  type ExportFormatNotice,
  type ExportFormatOptions,
  type ExportPngSprites,
} from "../ui/ExportFormatDialog";
import { lorebookExportPath, unembeddedExportLorebooks } from "./character-export-lorebooks";

export type CardExportKind = "character" | "persona";

/** The embedded lorebook's id from a card's import metadata, if it has one. */
export function embeddedLorebookIdOf(extensions: unknown): string | null {
  const meta = (extensions as { importMetadata?: { embeddedLorebook?: { lorebookId?: unknown } } } | null | undefined)
    ?.importMetadata;
  return typeof meta?.embeddedLorebook?.lorebookId === "string" ? meta.embeddedLorebook.lorebookId : null;
}

/** Downloads a card in the chosen format, the same calls for the editor and the Library card menu. */
export function downloadCardExport(
  kind: CardExportKind,
  cardId: string,
  format: ExportFormatChoice,
  options?: ExportFormatOptions,
) {
  if (kind === "persona") {
    void api.download(`/characters/personas/${cardId}/export?format=${format}`);
  } else if (format === "compatible-png") {
    void api.download(`/characters/${cardId}/export-png${options?.includeSprites ? "?sprites=1" : ""}`, "character.png");
  } else {
    void api.download(`/characters/${cardId}/export?format=${format}`);
  }
}

interface CardExportDialogProps {
  kind: CardExportKind;
  open: boolean;
  cardId: string | null;
  /** The card's extensions when the caller has them (the editor); otherwise the saved card is read. */
  extensions?: unknown;
  /** Notes the caller adds first (the editor's "unsaved changes"). */
  extraNotices?: ExportFormatNotice[];
  onClose: () => void;
}

/**
 * The export window for a character or persona: Native / Compatible JSON (/ Compatible PNG for characters), with the
 * linked-lorebook notes. The editor's Export and the Library card menu's Export open this same window (panel 4 #9).
 */
export function CardExportDialog({
  kind,
  open,
  cardId,
  extensions,
  extraNotices = [],
  onClose,
}: CardExportDialogProps) {
  const { t: localizeUi } = useUiTranslation();
  const isCharacter = kind === "character";
  const { data: exportLorebooks } = useLorebooks(undefined, { includeHidden: true, enabled: open && isCharacter });
  const { data: savedCharacter } = useCharacter(
    open && isCharacter && extensions === undefined && cardId ? cardId : null,
  );
  // What the sprites would add to a Compatible PNG, for the window's "Include sprites" choice (p10-07).
  const { data: pngSprites } = useQuery({
    queryKey: ["characters", "export-png-sprites", cardId],
    queryFn: () => api.get<ExportPngSprites>(`/characters/${cardId}/export-png/sprites`),
    enabled: open && isCharacter && !!cardId,
    staleTime: 0,
  });
  const savedExtensions = (() => {
    if (extensions !== undefined) return extensions;
    const raw = (savedCharacter as { data?: unknown } | undefined)?.data;
    try {
      const data = typeof raw === "string" ? JSON.parse(raw) : raw;
      return (data as { extensions?: unknown } | undefined)?.extensions;
    } catch {
      return undefined;
    }
  })();
  // Only a character lorebook can be embedded into the card. A world (or other) lorebook stays linked and never
  // travels in the card, so the window offers to download it next to the card instead (QC panel 3, p3-03).
  const { embeddable, linkOnly } = isCharacter
    ? unembeddedExportLorebooks(exportLorebooks, cardId, embeddedLorebookIdOf(savedExtensions))
    : { embeddable: 0, linkOnly: [] };

  const notices: ExportFormatNotice[] = [
    ...extraNotices,
    ...(linkOnly.length > 0
      ? [
          {
            id: "link-only-lorebooks",
            text: localizeUi("ui.characters.charactereditor.exportLinkOnlyLorebookNotice", {
              count: linkOnly.length,
              name: linkOnly[0]!.name,
            }),
            actions: linkOnly.map((lorebook) => ({
              id: lorebook.id,
              label: localizeUi("ui.characters.charactereditor.exportLorebookToo", { name: lorebook.name }),
              onClick: () => void api.download(lorebookExportPath(lorebook.id)),
            })),
          },
        ]
      : []),
  ];

  return (
    <ExportFormatDialog
      open={open}
      title={localizeUi(
        isCharacter
          ? "ui.characters.charactereditor.exportCharacter_cdcda78"
          : "ui.personas.personaeditor.exportPersona_ae29ab5",
      )}
      description={localizeUi(
        isCharacter
          ? "ui.characters.charactereditor.nativeKeepsMarinaraMetadataSpritesGalleryImagesAndAttached"
          : "ui.personas.personaeditor.nativeKeepsMarinaraPersonaMetadataSpritesAndAttachedLorebooks",
      )}
      compatibleDescription={
        isCharacter
          ? "Exports direct Chara Card V2 JSON without the Marinara wrapper."
          : "Exports persona fields directly without the Marinara wrapper."
      }
      notice={
        embeddable > 0
          ? localizeUi("ui.characters.charactereditor.exportLinkedLorebookNotice", { count: embeddable })
          : null
      }
      notices={notices}
      showPngOption={isCharacter}
      pngSprites={pngSprites ?? { count: 0, bytes: 0 }}
      onClose={onClose}
      onSelect={(format, options) => {
        if (!cardId) return;
        onClose();
        downloadCardExport(kind, cardId, format, options);
      }}
    />
  );
}

/** For a list of cards: `open(cardId)` shows the export window for that card; render `dialog` once. */
export function useCardExport(kind: CardExportKind): { open: (cardId: string) => void; dialog: ReactNode } {
  const [cardId, setCardId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  return {
    open: (id: string) => {
      setCardId(id);
      setOpen(true);
    },
    dialog: <CardExportDialog kind={kind} open={open} cardId={cardId} onClose={() => setOpen(false)} />,
  };
}
