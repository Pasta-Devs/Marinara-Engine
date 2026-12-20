import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "../../lib/utils";

type NativeRangeProps = Omit<
  ComponentPropsWithRef<"input">,
  "type" | "value" | "defaultValue" | "min" | "max" | "step" | "onChange" | "children"
>;

interface SliderProps extends NativeRangeProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** `false` leaves out the accent colour, for a slider whose own class draws its track, such as the volume sliders. */
  accent?: boolean;
  /** The value shown after the slider, such as "75%". The slider and the readout then share one row. */
  readout?: ReactNode;
  /** Classes for that row, merged over `flex items-center gap-2`. */
  rowClassName?: string;
  /** Classes for the readout, merged over the right-aligned muted number style. */
  readoutClassName?: string;
}

/**
 * The shared range slider. It is a native `<input type="range">`, so keyboard, touch and screen readers behave as the
 * browser makes them; globals.css draws every range input. Other input attributes (id, disabled, aria-label, title)
 * and `ref` pass through.
 */
export function Slider({
  value,
  onChange,
  accent = true,
  readout,
  rowClassName,
  readoutClassName,
  className,
  ...inputProps
}: SliderProps) {
  const slider = (
    <input
      {...inputProps}
      type="range"
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className={cn(accent && "accent-[var(--primary)]", className)}
    />
  );
  if (readout === undefined) return slider;
  return (
    <div className={cn("flex items-center gap-2", rowClassName)}>
      {slider}
      <span className={cn("w-12 text-right text-xs tabular-nums text-[var(--muted-foreground)]", readoutClassName)}>
        {readout}
      </span>
    </div>
  );
}
