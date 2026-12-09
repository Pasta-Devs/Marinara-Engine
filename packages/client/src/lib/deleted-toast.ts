// ──────────────────────────────────────────────
// One delete pattern (QC panel 7, p3-12, p2-02): the dialog names the item, then a toast names what went,
// as the Library lists' row menus do: Deleted "Wren".
// ──────────────────────────────────────────────
import { toast } from "sonner";
import { translate } from "../localization/i18n";

/** Shows the toast for one deleted item, by its name. */
export function toastDeleted(name: string | null | undefined) {
  const shown = name?.trim();
  toast.success(
    shown
      ? translate("ui.overhaul.text.deletedName", { name: `"${shown}"` })
      : translate("ui.overhaul.text.deletedNumber", { number: 1 }),
  );
}
