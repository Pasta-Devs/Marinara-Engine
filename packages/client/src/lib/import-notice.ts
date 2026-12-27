import type { TFunction } from "i18next";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";

/** One finished row of an import sheet, as far as closing the sheet cares. */
export interface ImportedRow {
  success: boolean;
  /** What the row says. For one file this is what the closing message says too. */
  message: string;
  /** More about what came along with it; the first line goes into the closing message. */
  details?: string[];
  /** Items the file brought in, when one file can hold several. */
  count?: number;
  /** Imported, but something was skipped, left out or changed: the sheet stays open so it can be read. */
  partial?: boolean;
}

/** Whether every chosen item came in whole, so the sheet has nothing left to show. */
export function importedEverything(rows: readonly ImportedRow[]): boolean {
  return rows.length > 0 && rows.every((row) => row.success && !row.partial);
}

/** Says what came in as an import sheet closes: the row's own line for one file, the number of items for several. */
export function notifyImported(rows: readonly ImportedRow[], t: TFunction) {
  const only = rows.length === 1 ? rows[0] : undefined;
  const title =
    only?.message ??
    t("ui.modals.import.importedItems", { count: rows.reduce((sum, row) => sum + (row.count ?? 1), 0) });
  toast.success(title, only?.details?.[0] ? { description: only.details[0] } : undefined);
}

/** A close for work that ends later: it does nothing once the sheet is gone, when it could close another window. */
export function useCloseIfOpen(open: boolean, onClose: () => void) {
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
    return () => {
      openRef.current = false;
    };
  }, [open]);
  return useCallback(() => {
    if (openRef.current) onClose();
  }, [onClose]);
}
