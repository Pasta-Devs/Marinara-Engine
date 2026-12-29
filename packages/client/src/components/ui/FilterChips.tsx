import { useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { motion } from "framer-motion";
import { REDUCED_MOTION_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import { cn } from "../../lib/utils";
import { Button } from "./Button";

export interface FilterChip<T extends string> {
  id: T;
  label: ReactNode;
  badge?: ReactNode;
  buttonProps?: ButtonHTMLAttributes<HTMLButtonElement> & Record<`data-${string}`, string | undefined>;
}

/** One scrolling row of pill filters; the highlight slides to the picked one. Every panel filters with this. */
export function FilterChips<T extends string>({
  items,
  value,
  onChange,
  label,
  className,
  children,
}: {
  items: readonly FilterChip<T>[];
  value: T | null;
  onChange: (id: T) => void;
  /** Accessible name of the group. */
  label: string;
  className?: string;
  /** Extra controls on the same row, such as a tag picker. */
  children?: ReactNode;
}) {
  const highlight = useId();
  const still = useMatchMedia(REDUCED_MOTION_QUERY);
  return (
    <motion.div
      layoutScroll
      role="group"
      aria-label={label}
      className={cn(
        "flex shrink-0 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0 [@media(pointer:fine)]:flex-wrap",
        className,
      )}
    >
      {items.map(({ id, label: text, badge, buttonProps }) => {
        const active = id === value;
        return (
          <Button
            key={id}
            {...buttonProps}
            data-chip=""
            aria-pressed={active}
            onClick={() => onChange(id)}
            className="relative h-(--mp-chip-height) min-h-0 px-3 text-xs"
          >
            {active && (
              <motion.span
                aria-hidden="true"
                layoutId={highlight}
                transition={still ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 40 }}
                className="absolute -inset-px rounded-(--mp-radius-control) border border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)]"
              />
            )}
            <span className="relative flex items-center gap-1 whitespace-nowrap">
              {text}
              {badge}
            </span>
          </Button>
        );
      })}
      {children}
    </motion.div>
  );
}
