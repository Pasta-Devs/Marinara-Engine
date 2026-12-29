import type { ComponentPropsWithRef } from "react";
import { cn } from "../../lib/utils";

const VARIANT_CLASS = {
  primary: "mari-chrome-control--primary",
  danger: "mari-chrome-control--danger",
  card: "mari-chrome-control--card",
  chip: "mari-chrome-control--chip",
  accent: "mari-chrome-control--accent",
} as const;

const SIZE_CLASS = {
  compact: "mari-chrome-control--compact",
  small: "mari-chrome-control--small",
  icon: "mari-chrome-control--small mari-chrome-control--icon",
  panel: "mari-chrome-control--panel",
  tool: "mari-chrome-control--tool",
} as const;

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  /**
   * `primary` for a panel's main action, `danger` for a destructive one, `card` for a one-of-N choice card (title,
   * description, optional preview; `aria-pressed` gives the chosen look), `chip` for a token chip with tighter sides,
   * such as a prompt variable (pair it with `size="small"`), `accent` for a tinted action. Leave it out for the plain control.
   */
  variant?: keyof typeof VARIANT_CLASS;
  /** The shorter chrome heights, `icon` for a square at the small height, `panel` for a finger-sized sidebar action, `tool` for a sidebar icon button. Leave it out for the regular height. */
  size?: keyof typeof SIZE_CLASS;
  /** The pressed look of a chosen option or an open toggle. */
  selected?: boolean;
}

/**
 * The shared sidebar, panel and toolbar button: `.mari-chrome-control` and its modifier classes from globals.css.
 * It is a native `<button>` with `type="button"` unless a `type` is given; every other attribute passes through, and
 * `className` adds layout and size classes after the chrome ones.
 */
export function Button({ variant, size, selected, type = "button", className, ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "mari-chrome-control",
        variant && VARIANT_CLASS[variant],
        size && SIZE_CLASS[size],
        selected && "mari-chrome-control--selected",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A `Button` that shows only an icon. `label` is both its accessible name and its tooltip, so neither can be left out.
 * When the tooltip has to say something else, use `Button` with its own `aria-label` and `title`.
 */
export function IconButton({ label, ...props }: Omit<ButtonProps, "aria-label" | "title"> & { label: string }) {
  return <Button aria-label={label} title={label} {...props} />;
}
