// How a card looks in chat: its picture, name and a line of its text in the chosen colours.
import type { CSSProperties, ReactNode } from "react";
import { User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { nameStyle } from "./CardColors";

interface CardPreviewAvatarProps {
  avatarUrl?: string | null;
  cropStyle?: CSSProperties;
}

export function CardPreviewAvatar({ avatarUrl, cropStyle }: CardPreviewAvatarProps) {
  return (
    <span className="mari-card-preview-avatar" aria-hidden="true">
      {avatarUrl ? <img src={avatarUrl} alt="" style={cropStyle} /> : <User size="1.125rem" />}
    </span>
  );
}

/** Text inside quotation marks takes the dialogue colour, as in chat. */
function colorDialogue(text: string, color: string | undefined): ReactNode {
  if (!color) return text;
  return text.split(/(["“][^"”\n]+["”])/).map((part, index) =>
    index % 2 ? (
      <span key={index} style={{ color }}>
        {part}
      </span>
    ) : (
      part
    ),
  );
}

export function CardChatPreview({
  name,
  avatarUrl,
  cropStyle,
  text,
  nameColor,
  dialogueColor,
  className,
}: CardPreviewAvatarProps & {
  name: string;
  text: string;
  nameColor?: string;
  dialogueColor?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn("mari-card-preview", className)}>
      <CardPreviewAvatar avatarUrl={avatarUrl} cropStyle={cropStyle} />
      <div className="min-w-0 flex-1">
        <div className="mari-card-preview-name" style={nameStyle(nameColor ?? "", "inherit")}>
          {name}
        </div>
        <div className="mari-card-preview-bubble">
          {text ? colorDialogue(text, dialogueColor) : t("editor.preview.empty")}
        </div>
        <p className="mari-card-preview-hint">{t("editor.preview.hint")}</p>
      </div>
    </div>
  );
}
