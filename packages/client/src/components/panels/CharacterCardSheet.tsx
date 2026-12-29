import { Button } from "../ui/Button";
import { MessageCircle, Pencil, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Modal } from "../ui/Modal";

export interface CharacterCard {
  id: string;
  name: string;
  detail: string;
  tags: string[];
  avatarUrl: string | null;
}

/** What a tap on a portrait opens: who it is, and the two things you do with a character. */
export function CharacterCardSheet({
  card,
  onClose,
  onStartChat,
  onEdit,
  onMore,
}: {
  card: CharacterCard;
  onClose: () => void;
  onStartChat: () => void;
  onEdit: () => void;
  onMore: (button: HTMLElement) => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal open onClose={onClose} title={card.name} width="max-w-sm" dataComponent="CharacterCardSheet">
      <div className="flex flex-col items-center gap-4 p-3">
        <div className="flex flex-col items-center gap-2">
          <div className="flex aspect-[3/4] w-44 items-center justify-center overflow-hidden rounded-[var(--mp-radius-surface)] bg-[var(--secondary)]">
            {card.avatarUrl ? (
              <img src={card.avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <User size="3rem" />
            )}
          </div>
          <p className="text-center text-[0.6875rem] text-[var(--muted-foreground)]">
            {[...card.tags, card.detail].join(" · ")}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2">
          <Button variant="accent" size="panel" className="w-full" onClick={onStartChat}>
            <MessageCircle size="1rem" />
            {t("ui.contextMenu.startNewChat")}
          </Button>
          <div className="flex w-full gap-2">
            <Button size="panel" className="flex-1" onClick={onEdit}>
              <Pencil size="1rem" />
              {t("ui.panels.characterspanel.editCharacter")}
            </Button>
            <Button size="panel" className="flex-1" onClick={(event) => onMore(event.currentTarget)}>
              {t("ui.librarytoolbar.moreActions")}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
