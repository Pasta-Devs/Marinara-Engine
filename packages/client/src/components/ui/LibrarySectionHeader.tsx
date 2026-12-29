import type { MouseEvent, ReactNode } from "react";
import { FolderPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "./Button";

/**
 * The heading over a library list: what it lists, how many, and the actions on the list itself.
 * Folders and items both sit under it, as in a phone's Files or Notes app.
 */
export function LibrarySectionHeader({
  icon,
  title,
  count,
  note,
  onNewFolder,
  newFolderHint,
  children,
}: {
  icon?: ReactNode;
  title: string;
  count?: number;
  note?: ReactNode;
  onNewFolder?: (event: MouseEvent<HTMLButtonElement>) => void;
  newFolderHint?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div data-section-header="" className="mp-label min-h-(--mp-height)">
      {icon}
      <span className="min-w-0 truncate">
        {title}
        {count !== undefined && ` (${count})`}
      </span>
      {note}
      <span className="ml-auto flex shrink-0 items-center gap-0.5 normal-case tracking-normal">
        {children}
        {onNewFolder && (
          <Button
            size="tool"
            data-add-folder=""
            onClick={onNewFolder}
            aria-label={t("ui.panels.backgroundpicker.newFolder")}
            title={newFolderHint ?? t("ui.panels.backgroundpicker.newFolder")}
          >
            <FolderPlus size="0.875rem" />
          </Button>
        )}
      </span>
    </div>
  );
}
