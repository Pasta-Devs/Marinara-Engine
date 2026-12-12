// ──────────────────────────────────────────────
// Chat: the `/` command list above the composer (shared by ChatInput and ConversationInput)
// ──────────────────────────────────────────────
import type { ReactNode } from "react";
import { cn } from "../../../lib/utils";

export interface SlashPopoverItem {
  key: string;
  /** The command's usage line, or an argument such as a status or a character name. */
  usage: ReactNode;
  description?: ReactNode;
  /** Character names read as names, so they skip the code font. */
  plainUsage?: boolean;
}

interface SlashCommandPopoverProps {
  items: readonly SlashPopoverItem[];
  selectedIndex: number;
  /** Each composer fills its own box: roleplay re-runs its input handler, Conversation sets the caret and draft. */
  onPick: (index: number) => void;
}

/**
 * Floats over the chat from a zero-height anchor at the top of the composer, so opening it never pushes the
 * messages or the composer. The look is roleplay's original list: blurred card, rounded-xl, bold usage line.
 */
export function SlashCommandPopover({ items, selectedIndex, onPick }: SlashCommandPopoverProps) {
  if (items.length === 0) return null;
  return (
    <div className="relative h-0">
      <div
        data-chat-input-popup="commands"
        className="mari-chat-style-surface mari-chat-input-popup absolute bottom-full left-0 right-0 z-40 mb-2 max-h-[min(18rem,45dvh)] overflow-y-auto rounded-xl border border-foreground/10 bg-[var(--card)] shadow-xl backdrop-blur-xl [-webkit-overflow-scrolling:touch]"
      >
        {items.map((item, i) => (
          <button
            key={item.key}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(i);
            }}
            className={cn(
              "flex w-full min-w-0 flex-col items-start gap-1 px-3 py-2.5 text-left text-sm transition-colors",
              i === selectedIndex ? "bg-foreground/10 text-foreground" : "text-foreground/70 hover:bg-foreground/5",
            )}
          >
            <span
              className={cn(
                "min-w-0 whitespace-normal font-semibold text-foreground/80 [overflow-wrap:anywhere]",
                !item.plainUsage && "font-mono",
              )}
            >
              {item.usage}
            </span>
            {item.description ? (
              <span className="min-w-0 text-xs leading-snug opacity-60 [overflow-wrap:anywhere]">
                {item.description}
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}
