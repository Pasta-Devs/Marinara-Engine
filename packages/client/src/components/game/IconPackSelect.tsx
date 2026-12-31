import { useTranslation } from "react-i18next";
import { useIconPackLibrary } from "../../lib/art-pack";
import { Select } from "../ui/Select";
import { Spinner } from "../ui/Spinner";

/** Omit the campaign choice on the library screen, where the field sets the global default. */
export function IconPackSelect({
  choice,
  disabled,
  onChange,
}: {
  choice?: string | null;
  disabled: boolean;
  onChange: (packId: string | null) => void;
}) {
  const { t } = useTranslation();
  const { data, isError } = useIconPackLibrary();
  if (isError || data === null)
    return (
      <p role="alert" className="text-xs text-[var(--marinara-app-accent-static)]">
        {t(isError ? "game.iconPacks.loadFailed" : "game.iconPacks.updateHost")}
      </p>
    );
  if (!data) return <Spinner size="sm" />;
  const global = choice === undefined;
  const value = (global ? data.selection : choice) ?? "";
  const inherited = global ? data.packs[0] : data.packs.find((pack) => pack.id === data.active);
  const label = t(global ? "game.iconPacks.default" : "game.iconPacks.campaign");
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">{label}</span>
      <Select
        label={label}
        value={value}
        placeholder={t("game.iconPacks.missing", { id: value })}
        disabled={disabled}
        options={[
          {
            value: "",
            label: t(global ? "game.iconPacks.automatic" : "game.iconPacks.inherit", {
              name: inherited?.name ?? t("game.iconPacks.none"),
            }),
          },
          { value: "none", label: t("game.iconPacks.none") },
          ...data.packs.map((pack) => ({
            value: pack.id,
            label: t("game.tilePacks.packVersion", { name: pack.name, version: pack.version }),
            description: pack.id,
          })),
        ]}
        onChange={(next) => onChange(next || null)}
        className="mari-chrome-field mari-chrome-field--compact w-full"
      />
    </div>
  );
}
