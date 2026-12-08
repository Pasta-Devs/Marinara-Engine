import { useState, type ChangeEventHandler, type CSSProperties, type ReactNode, type RefObject } from "react";
import { ArrowDown, ArrowUp, User } from "lucide-react";
import { cn } from "../../lib/utils";
import type { EditorTabItem } from "../ui/EditorTabNavigation";
import { useTranslation } from "react-i18next";
import { EditorMoreMenu, EditorSaveButton } from "../ui/EditorHeader";
import { EditorShell, type EditorSectionStatus } from "../ui/EditorShell";
import { Modal } from "../ui/Modal";
import { CardChatPreview, CardPreviewAvatar } from "./CardChatPreview";
import { nameStyle } from "./CardColors";
import type { ContextMenuItem } from "../ui/ContextMenu";
import { EditorRevertButton, EditorSaveFailedBanner, EditorSaveStatus } from "../ui/EditorSaveState";
import type { EditorSaveState } from "../../hooks/use-editor-save-state";

export interface CardEditorProps<T extends string> {
  variant: "character" | "persona";

  onBack: () => void;
  busy?: boolean;

  name: string;
  onNameChange: (name: string) => void;
  comment: string;
  onCommentChange: (comment: string) => void;
  creator?: string | null;
  version?: string | null;

  avatarUrl?: string | null;
  avatarCropStyle?: CSSProperties;
  avatarActions?: ReactNode;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onAvatarFileChange: ChangeEventHandler<HTMLInputElement>;

  tabs: readonly EditorTabItem<T>[];
  activeTab: T;
  onTabChange: (id: T) => void;
  getSectionStatus?: (id: T) => EditorSectionStatus | undefined;
  getSectionHead?: (id: T) => { help?: string; aside?: ReactNode } | undefined;

  /** What the card says in the chat preview, with its text colours. */
  previewText: string;
  nameColor?: string;
  dialogueColor?: string;

  saveLabel: string;
  saveDisabled?: boolean;
  saveButtonClassName: string;
  onSave: () => void;

  contentRef: RefObject<HTMLDivElement | null>;
  workingOffscreen?: "above" | "below" | null;
  onRevealWorkingField: () => void;
  children: ReactNode;

  /** Actions that stay visible beside Save, such as the favourite star. */
  actionsSlot?: ReactNode;
  /** The rest of the card actions, behind a "…" button so the section pills keep their room. */
  menuItems?: ContextMenuItem[];
  /** Shown between the header and the body, such as a failed-save notice. */
  banner?: ReactNode;
  /** The editor's save state: adds the header status, Revert and the failed-save banner. */
  saveState?: EditorSaveState;
  /** Why the last save failed, shown in the failed-save banner. */
  saveError?: string | null;
}

export function CardEditor<T extends string>({
  variant,
  onBack,
  busy = false,
  name,
  onNameChange,
  comment,
  onCommentChange,
  creator,
  version,
  avatarUrl,
  avatarCropStyle,
  avatarActions,
  fileInputRef,
  onAvatarFileChange,
  tabs,
  activeTab,
  onTabChange,
  getSectionStatus,
  getSectionHead,
  previewText,
  nameColor,
  dialogueColor,
  saveLabel,
  saveDisabled = false,
  saveButtonClassName,
  onSave,
  contentRef,
  workingOffscreen,
  onRevealWorkingField,
  children,
  actionsSlot,
  menuItems,
  banner,
  saveState,
  saveError,
}: CardEditorProps<T>) {
  const { t } = useTranslation();
  const [previewOpen, setPreviewOpen] = useState(false);
  const character = variant === "character";
  const resolvedVersion = version || "1.0";
  const creatorText = creator
    ? t(character ? "ui.characters.charactereditor.byValue1" : "ui.personas.personaeditor.byValue1", {
        value1: creator,
      })
    : t(character ? "ui.characters.charactereditor.noCreator" : "ui.personas.personaeditor.noCreator");
  const versionText =
    t(character ? "ui.characters.charactereditor.v" : "ui.personas.personaeditor.v") + resolvedVersion;
  const bylineTitle = t(
    character ? "ui.characters.charactereditor.value1VValue2" : "ui.personas.personaeditor.value1VValue2",
    { value1: creatorText, value2: resolvedVersion },
  );
  const nameLabel = t(
    character ? "ui.characters.charactereditor.characterName" : "ui.personas.personaeditor.personaName",
  );
  const commentLabel = t(
    character
      ? "ui.characters.charactereditor.titleCommentEGModernAuVersion"
      : "ui.personas.personaeditor.titleCommentEGModernAuVersion",
  );

  return (
    <EditorShell
      sections={tabs}
      activeSection={activeTab}
      onSectionChange={onTabChange}
      getSectionStatus={getSectionStatus}
      getSectionHead={getSectionHead}
      drawerHead={
        <>
          <CardPreviewAvatar avatarUrl={avatarUrl} cropStyle={avatarCropStyle} />
          <span className="min-w-0 truncate text-[0.9375rem] font-bold">{name}</span>
        </>
      }
      dock={
        <>
          <CardPreviewAvatar avatarUrl={avatarUrl} cropStyle={avatarCropStyle} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[0.8125rem] font-semibold" style={nameStyle(nameColor ?? "", "inherit")}>
              {name}
            </div>
            <div className="truncate text-xs text-[var(--marinara-editor-muted)]">
              {previewText || t("editor.preview.empty")}
            </div>
          </div>
          <button type="button" onClick={() => setPreviewOpen(true)} className="mari-editor-action">
            {t("editor.preview.open")}
          </button>
          <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title={t("editor.preview.title")}>
            <CardChatPreview
              name={name}
              avatarUrl={avatarUrl}
              cropStyle={avatarCropStyle}
              text={previewText}
              nameColor={nameColor}
              dialogueColor={dialogueColor}
            />
          </Modal>
        </>
      }
      banner={
        saveState ? (
          <>
            {banner}
            <EditorSaveFailedBanner state={saveState} message={saveError} />
          </>
        ) : (
          banner
        )
      }
      contentRef={contentRef}
      bodyOverlay={
        workingOffscreen && (
          <button
            type="button"
            className="mari-topbar-status mari-field-chip"
            data-state="working"
            data-edge={workingOffscreen}
            onClick={onRevealWorkingField}
          >
            {workingOffscreen === "above" ? (
              <ArrowUp size="0.75rem" aria-hidden="true" />
            ) : (
              <ArrowDown size="0.75rem" aria-hidden="true" />
            )}
            {t("ui.characters.charactereditor.mariIsHere")}
          </button>
        )
      }
      onBack={onBack}
      busy={busy}
      className="mari-editor-header--card"
      tile={
        <div
          className={cn(
            "mari-editor-avatar-tile group relative",
            !avatarUrl && `mari-avatar-placeholder mari-avatar-placeholder--${variant}`,
            busy && "pointer-events-none opacity-60",
          )}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            className="absolute inset-0 overflow-hidden rounded-[inherit]"
            aria-label={t("editor.avatar.upload")}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={name}
                className="pointer-events-none h-full w-full object-cover"
                style={avatarCropStyle}
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center">
                <User size="1.375rem" className="text-white" />
              </span>
            )}
          </button>
          {avatarActions}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            disabled={busy}
            onChange={onAvatarFileChange}
          />
        </div>
      }
      title={
        <div className="min-w-0 flex-1">
          <div className="mari-editor-title-line">
            <input
              value={name}
              onChange={(event) => onNameChange(event.target.value)}
              onBlur={() => {
                const trimmedName = name.trim();
                if (character && trimmedName !== name) onNameChange(trimmedName);
              }}
              className="mari-editor-title-input"
              data-mari-field="name"
              title={name || undefined}
              aria-label={nameLabel}
              placeholder={nameLabel}
              size={Math.max(1, Math.min(name.length || (character ? 14 : 12), 80))}
            />
            <p className="mari-editor-meta mari-editor-byline" title={bylineTitle}>
              <span className="mari-editor-byline-creator">{creatorText}</span>
              <span aria-hidden="true">·</span>
              <span className="mari-editor-byline-version">{versionText}</span>
            </p>
          </div>
          <div className="mari-editor-secondary-line">
            <input
              value={comment}
              onChange={(event) => onCommentChange(event.target.value)}
              className="mari-editor-subtitle-input"
              aria-label={commentLabel}
              placeholder={commentLabel}
            />
          </div>
        </div>
      }
      actions={
        <>
          {saveState && (
            <>
              <EditorSaveStatus status={saveState.status} />
              <EditorRevertButton state={saveState} />
            </>
          )}
          <EditorSaveButton
            label={saveLabel}
            onClick={onSave}
            disabled={saveDisabled}
            className={saveButtonClassName}
          />
          {actionsSlot}
          {menuItems && <EditorMoreMenu items={menuItems} />}
        </>
      }
    >
      {children}
    </EditorShell>
  );
}
