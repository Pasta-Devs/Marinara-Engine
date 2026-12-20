import { useEffect, useState, type ReactNode } from "react";
import { Drawer } from "../../components/ui/Drawer";
import { useUIStore } from "../../stores/ui.store";
import { ChatSettingsPinButton, useRegisterChatSettingsSection } from "./ChatSettingsFind";

interface ChatSettingsSectionProps {
  /** Stable id used to remember this section's expand/collapse state across reopens. */
  id?: string;
  label: string;
  icon?: ReactNode;
  count?: number;
  help?: string;
  initialOpen?: boolean;
  forceOpen?: boolean;
  contentClassName?: string;
  /** Popped out, the content fills its window (see Drawer `fill`). */
  fill?: boolean;
  /** Header buttons beside the help tip (see Drawer `actions`). */
  actions?: ReactNode;
  /** The same buttons in the title bar once the section is popped out (see Drawer `detachedHeaderControls`). */
  detachedHeaderControls?: ReactNode;
  children: ReactNode;
}

export function ChatSettingsSection({
  id,
  label,
  icon,
  count,
  help,
  initialOpen = false,
  forceOpen = false,
  contentClassName,
  fill,
  actions,
  detachedHeaderControls,
  children,
}: ChatSettingsSectionProps) {
  const rememberedOpen = useUIStore((s) => (id ? s.chatSettingsExpandedSections[id] : undefined));
  const setSectionExpanded = useUIStore((s) => s.setChatSettingsSectionExpanded);
  // Remembered state wins once it exists; otherwise fall back to initialOpen.
  const [open, setOpen] = useState(forceOpen || (rememberedOpen ?? initialOpen));
  useEffect(() => {
    if (rememberedOpen !== undefined) setOpen(rememberedOpen);
    else if (initialOpen) setOpen(true);
  }, [initialOpen, rememberedOpen]);
  // Explicit navigation opens once; a later user collapse must still win.
  useEffect(() => {
    if (!forceOpen) return;
    setOpen(true);
    if (id) setSectionExpanded(id, true);
  }, [forceOpen, id, setSectionExpanded]);
  useRegisterChatSettingsSection(id, label, help);
  const setOpenRemembered = (next: boolean) => {
    setOpen(next);
    if (id) setSectionExpanded(id, next);
  };

  return (
    <Drawer
      id={id}
      title={label}
      icon={icon}
      count={count}
      help={help}
      open={open}
      onOpenChange={setOpenRemembered}
      bodyClassName={contentClassName}
      fill={fill}
      actions={
        id ? (
          <>
            <ChatSettingsPinButton sectionId={id} title={label} />
            {actions}
          </>
        ) : (
          actions
        )
      }
      detachedHeaderControls={detachedHeaderControls}
      rootAttributes={{ "data-chat-settings-section": id }}
    >
      {children}
    </Drawer>
  );
}
