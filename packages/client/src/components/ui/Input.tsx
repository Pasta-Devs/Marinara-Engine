import type { ComponentPropsWithRef } from "react";
import { cn } from "../../lib/utils";

/**
 * The app's text field: a native `<input>` with `.mari-chrome-field` from globals.css, which brings the box, the text
 * size and the padding. Every attribute passes through, the `type` included, and `className` adds only what is special
 * here: a width, a height, a margin.
 */
export function Input({
  compact,
  className,
  ...props
}: ComponentPropsWithRef<"input"> & {
  /** The small size, for side panels, chat settings, popovers and rows of small fields. */
  compact?: boolean;
}) {
  return <input className={cn("mari-chrome-field", compact && "mari-chrome-field--compact", className)} {...props} />;
}

/** The same field for longer text: a native `<textarea>` with `.mari-chrome-field`. */
export function Textarea({
  compact,
  className,
  ...props
}: ComponentPropsWithRef<"textarea"> & {
  /** The small size, as on `Input`. */
  compact?: boolean;
}) {
  return (
    <textarea className={cn("mari-chrome-field", compact && "mari-chrome-field--compact", className)} {...props} />
  );
}
