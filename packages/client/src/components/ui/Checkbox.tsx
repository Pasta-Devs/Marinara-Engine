import type { InputHTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/** The shared checkbox: a native input at 16 px with the theme accent. */
export function Checkbox({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <input
      type="checkbox"
      className={cn("mari-checkbox h-4 w-4 cursor-pointer disabled:cursor-not-allowed", className)}
      {...props}
    />
  );
}
