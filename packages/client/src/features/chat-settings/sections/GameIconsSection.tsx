import { useTranslation } from "react-i18next";
import { Shapes } from "lucide-react";
import { IconPackSelect } from "../../../components/game/IconPackSelect";
import { useUpdateChatMetadata } from "../../../hooks/use-chats";
import { iconPackChoice } from "../../../lib/art-pack";
import { toastError } from "../../../lib/error-text";
import { ChatSettingsSection } from "../ChatSettingsSection";

export function GameIconsSection({ order, chatId, choice }: { order?: number; chatId: string; choice: unknown }) {
  const { t } = useTranslation();
  const update = useUpdateChatMetadata({ serialize: true });
  return (
    <ChatSettingsSection
      id="game-icons"
      style={order === undefined ? undefined : { order }}
      label={t("game.iconPacks.title")} icon={<Shapes size="0.875rem" />}>
      <IconPackSelect
        choice={iconPackChoice(choice)}
        disabled={update.isPending}
        onChange={(gameIconPack) =>
          update.mutate(
            { id: chatId, gameIconPack },
            {
              onError: (error) => toastError(error, t("game.iconPacks.saveFailed")),
            },
          )
        }
      />
      <p className="mt-2 text-xs text-[var(--muted-foreground)]">{t("game.iconPacks.help")}</p>
    </ChatSettingsSection>
  );
}
