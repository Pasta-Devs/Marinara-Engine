import { toast } from "sonner";
import { toastError } from "./error-text";

export async function translateDraftText(text: string): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;

  try {
    const { translateText } = await import("./translate-text");
    const translated = await translateText(trimmed, "input");
    const next = translated.trim();
    if (!next) {
      toast.error("Translation returned an empty message.");
      return null;
    }
    return next;
  } catch (error) {
    toastError(error, "Failed to translate draft");
    return null;
  }
}
