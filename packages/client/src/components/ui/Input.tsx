import type { ComponentPropsWithRef } from "react";
import { cn } from "../../lib/utils";

/**
 * The shared sidebar and panel text field: a native `<input>` with `.mari-chrome-field` from globals.css. Every
 * attribute passes through, the `type` included, and `className` adds size and layout classes after the field's own.
 */
export function Input({
  compact,
  className,
  ...props
}: ComponentPropsWithRef<"input"> & {
  /** The shorter field height. */
  compact?: boolean;
}) {
  return <input className={cn("mari-chrome-field", compact && "mari-chrome-field--compact", className)} {...props} />;
}

/** The same field for longer text: a native `<textarea>` with `.mari-chrome-field`. */
export function Textarea({ className, ...props }: ComponentPropsWithRef<"textarea">) {
  return <textarea className={cn("mari-chrome-field", className)} {...props} />;
}
