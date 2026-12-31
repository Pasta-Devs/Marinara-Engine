import { useCallback, useRef, useState } from "react";
import { User } from "lucide-react";
import type { AvatarCrop } from "@marinara-engine/shared";
import { avatarInitial } from "../../lib/avatar-initial";
import { cn } from "../../lib/utils";
import { Avatar } from "../ui/Avatar";
import type { CharacterMap } from "./chat-area.types";

/** A chat character as the message actions' avatar pickers show them (Hide from AI, New start, Change speaker). */
export type AIVisibilityCharacter = {
  id: string;
  name: string;
  avatarUrl: string | null;
  avatarCrop: AvatarCrop | null | undefined;
  nameColor?: string;
};

/** The chat's characters that are loaded, in the chat's order. */
export function buildAIVisibilityCharacters(
  chatCharacterIds: readonly string[] | undefined,
  characterMap: CharacterMap | undefined,
): AIVisibilityCharacter[] {
  const result: AIVisibilityCharacter[] = [];
  for (const id of chatCharacterIds ?? []) {
    const character = characterMap?.get(id);
    if (!character) continue;
    result.push({
      id,
      name: character.name,
      avatarUrl: character.avatarUrl,
      avatarCrop: character.avatarCrop,
      nameColor: character.nameColor,
    });
  }
  return result;
}

export function AIVisibilityAvatar({ character, className }: { character: AIVisibilityCharacter; className: string }) {
  return (
    <Avatar
      src={character.avatarUrl}
      crop={character.avatarCrop}
      className={cn("isolate bg-[var(--marinara-chat-chrome-panel-bg)]", className)}
      fallbackFrameClassName="bg-[var(--marinara-chat-chrome-highlight-bg)]"
      fallbackClassName="font-semibold text-[var(--marinara-chat-chrome-highlight-text)]"
      fallback={avatarInitial(character.name)}
    />
  );
}

export function AIVisibilityGroupAvatar({
  characters,
  className = "h-7 w-7",
}: {
  characters: AIVisibilityCharacter[];
  className?: string;
}) {
  const visible = characters.slice(0, 2);
  if (visible.length <= 1) {
    const character = visible[0];
    return character ? (
      <AIVisibilityAvatar character={character} className={className} />
    ) : (
      <span
        aria-hidden="true"
        className={cn(
          "flex items-center justify-center rounded-full bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-highlight-text)]",
          className,
        )}
      >
        <User size="55%" />
      </span>
    );
  }

  return (
    <span aria-hidden="true" className={cn("relative block", className)}>
      {visible.map((character, index) => (
        <span
          key={character.id}
          className={cn(
            "absolute h-[72%] w-[72%] rounded-full ring-1 ring-[var(--marinara-chat-chrome-panel-bg)]",
            index === 0 ? "left-0 top-0 z-10" : "bottom-0 right-0",
          )}
        >
          <AIVisibilityAvatar character={character} className="h-full w-full" />
        </span>
      ))}
    </span>
  );
}

/** The open state of a message action whose choices sit in a `Popover`. */
export function useMessageActionPopover() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Escape hands focus back to the button; a click elsewhere keeps the focus it moved to.
  const close = useCallback(() => {
    setOpen(false);
    const button = buttonRef.current;
    const active = button?.ownerDocument.activeElement;
    if (button && (!active || active === button.ownerDocument.body || active.closest("[data-component='Popover']"))) {
      button.focus({ preventScroll: true });
    }
  }, []);

  return { open, setOpen, buttonRef, close };
}
