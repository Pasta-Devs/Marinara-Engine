import { type MouseEvent, type TouchEvent } from "react";
import type { InsertEdge } from "../lib/library-order";
import { useLibraryOrder } from "./use-library-order";
import { useTouchFolderDrag } from "./use-touch-folder-drag";

/**
 * Nested folders (#10402): how a panel moves folders between levels. `parentOf` gives a folder's parent as shown
 * (null at the top level); `onNest` saves new parents (lib/folder-tree.ts nestFolders checks and toasts) and answers
 * false when it refused the move.
 */
export type FolderNesting = {
  parentOf: (id: string) => string | null;
  onNest: (ids: string[], parentId: string | null) => boolean | void;
};

export function useLibraryFolderDrag(
  kind: string,
  onReorder?: ReturnType<typeof useLibraryOrder>["reorder"],
  nesting?: FolderNesting,
) {
  const order = useLibraryOrder(`${kind}-folder`, onReorder);
  const reorder = (ids: string[], target: string, edge: InsertEdge, visibleIds: string[]) => {
    // Placed before or after a folder of another level: the folder joins that level first, and a refused move keeps
    // the order (and the sort mode) as it was.
    if (nesting) {
      const parentId = nesting.parentOf(target);
      const moving = ids.filter((id) => nesting.parentOf(id) !== parentId);
      if (moving.length && nesting.onNest(moving, parentId) === false) return;
    }
    (onReorder ?? order.reorder)(ids, target, edge, visibleIds);
  };
  const { startTouchDrag } = useTouchFolderDrag({
    onActivate: () => {},
    onReorder: reorder,
    onNest: nesting ? (ids, parentId) => nesting.onNest(ids, parentId) : undefined,
    onDrop: () => {},
  });
  const bind = (id: string) => {
    const start = (event: MouseEvent<HTMLElement> | TouchEvent<HTMLElement>) => {
      // An item inside an expanded folder owns its own gesture.
      if (!(event.target instanceof Element) || event.target.closest("[data-drag-kind]") !== event.currentTarget)
        return;
      startTouchDrag(event, id);
    };
    return {
      "data-drag-id": id,
      "data-drag-kind": `${kind}-folder`,
      "data-folder-nestable": nesting ? "" : undefined,
      "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown",
      onMouseDown: start,
      onTouchStart: start,
    };
  };
  const orderItems: typeof order.orderItems = onReorder ? (items) => [...items] : order.orderItems;
  return { ...order, orderItems, bind };
}
