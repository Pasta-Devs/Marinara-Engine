import { Wand2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { CardFieldGenerationKey } from "@marinara-engine/shared";
import { Spinner } from "../ui/Spinner";

export function CardFieldWand({
  label,
  onGenerate,
  disabled,
  loading,
  field,
  tooltip,
}: {
  label: string;
  onGenerate: () => void;
  disabled: boolean;
  loading: boolean;
  /** The field it writes. Public Face and the image tags have their own tooltips. */
  field?: CardFieldGenerationKey;
  /** Its own tooltip instead of the card field's (Summary, and the wardrobe item wand, #10461). */
  tooltip?: string;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onGenerate}
      disabled={disabled}
      aria-label={t("ui.cardFields.generate", { field: label })}
      aria-busy={loading}
      title={
        tooltip ??
        (field === "publicFace"
          ? t("ui.cardFields.publicFace.generateTooltip")
          : field === "imageAppearance"
            ? t("ui.cardFields.imageTags.generateTooltip")
            : field === "summary"
              ? t("ui.cards.summary.generateTooltip")
              : t("ui.cardFields.wandTooltip", { field: label }))
      }
      className="mari-editor-action inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-50"
    >
      {loading ? <Spinner size="md" aria-hidden="true" /> : <Wand2 size="1rem" aria-hidden />}
    </button>
  );
}
