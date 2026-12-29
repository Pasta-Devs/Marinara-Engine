import { Button } from "../ui/Button";
import { useState, type MouseEvent, type ReactNode } from "react";
import { PictureInPicture2 } from "lucide-react";
import { ContextMenu } from "../ui/ContextMenu";

/** Right click (or the menu key) on a panel's top bar: its one window action. Dragging the bar does the same. */
export function useHeaderMenu(label: string | null, onSelect: () => void) {
  const [at, setAt] = useState<{ x: number; y: number; doc: Document } | null>(null);
  const onContextMenu = label
    ? (event: MouseEvent) => {
        event.preventDefault();
        setAt({ x: event.clientX, y: event.clientY, doc: event.currentTarget.ownerDocument });
      }
    : undefined;
  const menu: ReactNode = label ? (
    <>
      <Button size="panel" className="sr-only focus-visible:not-sr-only" onClick={onSelect}>
        <PictureInPicture2 size="0.75rem" />
        {label}
      </Button>
      {at && (
        <ContextMenu
          x={at.x}
          y={at.y}
          targetDocument={at.doc}
          autoFocus
          onClose={() => setAt(null)}
          items={[{ label, icon: <PictureInPicture2 size="0.75rem" />, onSelect }]}
        />
      )}
    </>
  ) : null;
  return { onContextMenu, menu };
}
