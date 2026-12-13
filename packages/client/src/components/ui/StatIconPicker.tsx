import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { CircleDashed, X } from "lucide-react";
import { Popover } from "./Popover";
import { SearchInput } from "./SearchInput";
import { SUPPORTED_STAT_ICONS, type SupportedStatIcon } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { StatIcon } from "./stat-icons";

interface StatIconPickerProps {
  /** Persisted ownership: omitted inherits, null hides, an icon overrides. */
  value?: SupportedStatIcon | null;
  /** Icon to render in the trigger after profile fallback resolution. */
  displayIcon?: SupportedStatIcon | null;
  onSelect: (name: SupportedStatIcon | null | undefined) => void;
  allowInherit?: boolean;
  statName?: string;
  triggerClassName?: string;
  iconClassName?: string;
  iconSize?: string | number;
}

function displayIconName(name: string) {
  return name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function StatIconPicker({
  value,
  displayIcon,
  onSelect,
  allowInherit,
  statName,
  triggerClassName,
  iconClassName,
  iconSize = "1rem",
}: StatIconPickerProps) {
  const { t: localizeUi } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeOptionIndex, setActiveOptionIndex] = useState(0);
  const [side, setSide] = useState<"top" | "bottom">("bottom");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIcon = value;
  const triggerIcon = displayIcon === undefined ? selectedIcon : displayIcon;
  const isInheriting = value === undefined && allowInherit;
  const isNoIcon = value === null || (!allowInherit && !selectedIcon);

  const query = search.trim().toLocaleLowerCase();
  const filteredIcons = query
    ? SUPPORTED_STAT_ICONS.filter((icon) => icon.includes(query) || displayIconName(icon).toLowerCase().includes(query))
    : SUPPORTED_STAT_ICONS;

  useEffect(() => {
    if (!open) return;
    setSearch("");
    setActiveOptionIndex(selectedIcon && !isInheriting ? SUPPORTED_STAT_ICONS.indexOf(selectedIcon) + 1 : 0);
    // A frame later, as before (not `initialFocusRef`), so a phone keyboard opens or stays shut as it did.
    const ownerWindow = triggerRef.current?.ownerDocument.defaultView ?? window;
    const frame = ownerWindow.requestAnimationFrame(() => searchRef.current?.focus());
    return () => ownerWindow.cancelAnimationFrame(frame);
  }, [isInheriting, open, selectedIcon]);

  // Closing hands focus back to the trigger (the Popover does it).
  const select = (icon: SupportedStatIcon | null | undefined) => {
    onSelect(icon);
    setOpen(false);
  };

  const focusOption = (index: number) => {
    const optionCount = filteredIcons.length + 1;
    const nextIndex = ((index % optionCount) + optionCount) % optionCount;
    setActiveOptionIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  };

  const handleOptionKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    const columns = 7;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = index + 1;
    if (event.key === "ArrowLeft") nextIndex = index - 1;
    if (event.key === "ArrowDown") nextIndex = index + columns;
    if (event.key === "ArrowUp") nextIndex = index - columns;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = filteredIcons.length;
    if (nextIndex === null) return;
    event.preventDefault();
    focusOption(nextIndex);
  };

  const triggerLabel = statName
    ? localizeUi("ui.ui.staticonpicker.chooseIconForValue1", { value1: statName })
    : localizeUi("ui.ui.staticonpicker.chooseStatIcon");

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(event) => {
          // It opens on the side with room for the whole list, as before, and stays there while it is open: a search
          // that shortens the list must not move it across the button.
          const rect = event.currentTarget.getBoundingClientRect();
          const view = event.currentTarget.ownerDocument.defaultView ?? window;
          const height = view.visualViewport?.height ?? view.innerHeight;
          setSide(height - rect.bottom - 8 >= Math.min(352, rect.top - 8) ? "bottom" : "top");
          setOpen((current) => !current);
        }}
        aria-label={triggerLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={triggerLabel}
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-[var(--input)] transition-colors",
          "border-[var(--border)] text-[var(--muted-foreground)] hover:border-[var(--primary)]/50 hover:text-[var(--foreground)]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/50",
          open && "border-[var(--primary)]/60 text-[var(--primary)]",
          triggerClassName,
        )}
      >
        {triggerIcon ? (
          <StatIcon icon={triggerIcon} size={iconSize} className={iconClassName} />
        ) : (
          <CircleDashed size={iconSize} className={iconClassName} />
        )}
      </button>

      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        side={side}
        align="end"
        // Below a modal (z 10000), as before.
        zIndex={9999}
        role="dialog"
        aria-label={localizeUi("ui.ui.staticonpicker.statIconPicker")}
        // Escape is below: with text in the search box it clears the text first (SearchInput), then closes. The back
        // button does not close it, as before.
        dismiss={{ escape: false, back: false }}
        // Without the shared fade-in, as before.
        className="flex max-h-[352px] w-80 flex-col overflow-hidden rounded-xl animate-none!"
      >
        {/* A box-less wrapper for the panel's own key and focus handling. */}
        <div
          ref={panelRef}
          className="contents"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            setOpen(false);
          }}
          // Focus leaving the panel (Tab past its ends) closes it.
          onBlurCapture={() => {
            const ownerDocument = triggerRef.current?.ownerDocument ?? document;
            const ownerWindow = ownerDocument.defaultView ?? window;
            ownerWindow.requestAnimationFrame(() => {
              if (!panelRef.current?.contains(ownerDocument.activeElement)) setOpen(false);
            });
          }}
        >
          <div className="border-b border-[var(--border)] p-2">
            <SearchInput
              inputRef={searchRef}
              value={search}
              onChange={(value) => {
                setSearch(value);
                setActiveOptionIndex(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  focusOption(0);
                }
              }}
              label={localizeUi("ui.ui.staticonpicker.searchIcons")}
              placeholder={localizeUi("ui.ui.staticonpicker.searchIcons")}
            />
            {allowInherit ? (
              <button
                type="button"
                onClick={() => select(undefined)}
                aria-pressed={isInheriting}
                className={cn(
                  "mt-2 w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/50",
                  isInheriting && "bg-[var(--primary)]/15 text-[var(--primary)]",
                )}
              >
                {localizeUi("ui.ui.staticonpicker.inheritProfileIcon")}
              </button>
            ) : null}
          </div>

          <div
            role="listbox"
            aria-label={localizeUi("ui.ui.staticonpicker.availableIcons")}
            className="grid grid-cols-7 gap-1 overflow-y-auto p-2"
          >
            <button
              ref={(element) => {
                optionRefs.current[0] = element;
              }}
              type="button"
              role="option"
              onClick={() => select(null)}
              onKeyDown={(event) => handleOptionKeyDown(event, 0)}
              aria-label={localizeUi("ui.ui.staticonpicker.none")}
              aria-selected={isNoIcon}
              tabIndex={activeOptionIndex === 0 ? 0 : -1}
              title={localizeUi("ui.ui.staticonpicker.none")}
              className={cn(
                "flex aspect-square items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors",
                "hover:bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/50",
                isNoIcon && "bg-[var(--primary)]/15 text-[var(--primary)]",
              )}
            >
              <X size="1rem" />
            </button>
            {filteredIcons.map((icon, index) => {
              const label = displayIconName(icon);
              return (
                <button
                  key={icon}
                  ref={(element) => {
                    optionRefs.current[index + 1] = element;
                  }}
                  type="button"
                  role="option"
                  onClick={() => select(icon)}
                  onKeyDown={(event) => handleOptionKeyDown(event, index + 1)}
                  aria-label={localizeUi("ui.ui.staticonpicker.selectValue1", { value1: label })}
                  aria-selected={!isInheriting && selectedIcon === icon}
                  tabIndex={activeOptionIndex === index + 1 ? 0 : -1}
                  title={label}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors",
                    "hover:bg-[var(--muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/50",
                    !isInheriting && selectedIcon === icon && "bg-[var(--primary)]/15 text-[var(--primary)]",
                  )}
                >
                  <StatIcon icon={icon} size="1rem" />
                </button>
              );
            })}
            {filteredIcons.length === 0 ? (
              <p className="col-span-7 py-6 text-center text-xs text-[var(--muted-foreground)]">
                {localizeUi("ui.ui.staticonpicker.noIconsFound")}
              </p>
            ) : null}
          </div>
        </div>
      </Popover>
    </>
  );
}
