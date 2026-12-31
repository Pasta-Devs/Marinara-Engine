import type { ComponentProps } from "react";
import { SmoothFolderContent } from "./SmoothFolderContent";

/**
 * A library folder's contents, joined to the folder by a tree line with an elbow into every row and the line ending at
 * the last one. A row is a direct child, a row of a PanelVirtualList, or a child of a `data-tree-group` wrapper.
 * `data-tree-skip` and `<p>` (status text) get no elbow. The lines are the `.mari-tree` rules in globals.css.
 */
export function TreeFolderContent({
  className,
  ...props
}: Omit<ComponentProps<typeof SmoothFolderContent>, "innerClassName">) {
  return (
    <SmoothFolderContent
      {...props}
      className={className ? `mari-tree ${className}` : "mari-tree"}
      innerClassName="mari-tree-list flex flex-col gap-0.5"
    />
  );
}
