import type { CardFieldGenerationDraft } from "@marinara-engine/shared";
import { useCardFieldGeneration } from "../../hooks/use-card-field-generation";
import { CardFieldWand } from "./CardFieldWand";

/** Each stable greeting owns its request, including cancellation when it is removed. */
export function CharacterGreetingWand({
  entityId,
  card,
  value,
  otherGreetings,
  onApply,
  label,
}: {
  entityId: string | null;
  card: CardFieldGenerationDraft;
  value: string;
  /** An alternate's first message and other greetings: an empty one opens differently from all of them. */
  otherGreetings?: string[];
  onApply: (text: string) => void;
  label: string;
}) {
  const generation = useCardFieldGeneration<"first_mes">(
    "character",
    entityId,
    { ...card, first_mes: value },
    (_, text) => onApply(text),
  );
  return (
    <CardFieldWand
      label={label}
      onGenerate={() => {
        const others = value.trim() ? [] : (otherGreetings ?? []).filter((greeting) => greeting.trim());
        void generation.generate("first_mes", others.length ? { otherGreetings: others } : {}, label);
      }}
      disabled={!entityId || generation.isPending}
      loading={generation.isPending}
    />
  );
}
