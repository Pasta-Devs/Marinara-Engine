// A phone's own Engine asks before what a person wrote goes to an AI provider (#11270): the sheet with the question,
// and the lines in a connection's settings that show the answer and change it. The Engine on the phone holds back what
// has no permission; this only asks. On a computer both show nothing.
import { useEffect, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { AiProvider } from "@marinara-engine/shared";
import {
  useAnswerProviderPermission,
  useProviderPermissions,
  useProvidersOf,
  type ProviderPermissionOwner,
} from "../../hooks/use-provider-permissions";
import { aiProviderDetails, sentTo } from "../../lib/ai-provider-details";
import { deepActiveElement, isTypingTarget } from "../../lib/keyboard-shortcuts";
import { cn } from "../../lib/utils";
import { askProviderPermission, useProviderPermissionStore } from "../../stores/provider-permission.store";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { SECTION_HEADING_CLASS } from "./ConnectionBalance";

/** Their label does not grow with the text size, so with large text the sheet's text gets the room. */
const BUTTON_HEIGHT = "max-sm:min-h-[min(3rem,52px)]!";

/** "OpenAI (api.openai.com)", or the host alone for a service the app does not know. */
function useWhere() {
  const { t } = useTranslation();
  return (host: string) => {
    const { name, known } = aiProviderDetails(host);
    return known ? t("connections.permission.where", { provider: name, host }) : host;
  };
}

export function ProviderPermissionSheet({ presentationAllowed }: { presentationAllowed: boolean }) {
  const { data: providers } = useProviderPermissions();
  const { host, use = "chat" } = useProviderPermissionStore();
  // An answer that could not be saved: nothing is sent there, and the question comes back at the next start.
  const putOff = useRef(new Set<string>());
  // Not in the middle of an address: the voice settings save while the person types.
  const [typing, setTyping] = useState(() => isTypingTarget(deepActiveElement()));
  useEffect(() => {
    const entered = (event: FocusEvent) => setTyping(isTypingTarget(event.target));
    const left = (event: FocusEvent) => setTyping(isTypingTarget(event.relatedTarget));
    document.addEventListener("focusin", entered);
    document.addEventListener("focusout", left);
    return () => {
      document.removeEventListener("focusin", entered);
      document.removeEventListener("focusout", left);
    };
  }, []);
  useEffect(() => {
    if (!presentationAllowed || host !== null) return;
    // A field that went away with its window tells no focusout.
    if (typing && isTypingTarget(deepActiveElement())) return;
    const next = providers?.find((provider) => provider.allowed === null && !putOff.current.has(provider.host));
    if (next) askProviderPermission(next.host);
  }, [host, presentationAllowed, providers, typing]);

  if (host === null) return null;
  const uses = providers?.find((provider) => provider.host === host)?.uses;
  return (
    <PermissionQuestion
      key={host}
      host={host}
      uses={uses?.length ? uses : [use]}
      onPutOff={() => putOff.current.add(host)}
    />
  );
}

function PermissionQuestion({
  host,
  uses,
  onPutOff,
}: {
  host: string;
  uses: AiProvider["uses"];
  onPutOff: () => void;
}) {
  const { t, i18n } = useTranslation();
  const answer = useAnswerProviderPermission();
  const textRef = useRef<HTMLDivElement>(null);
  const where = useWhere();
  const { name: provider, known, privacyUrl, volunteers } = aiProviderDetails(host);
  const [main = "chat", ...others] = uses;

  const close = () => useProviderPermissionStore.setState({ host: null });
  const say = (allowed: boolean) => {
    if (answer.isPending) return;
    answer.mutate(
      { host, allowed },
      {
        onSuccess: close,
        onError: () => {
          toast.error(t("connections.permission.saveFailed"));
          if (allowed) return;
          onPutOff();
          close();
        },
      },
    );
  };

  return (
    <Modal
      open
      onClose={() => say(false)}
      title={t(`connections.permission.title.${sentTo(uses)}`, { provider })}
      dataComponent="ProviderPermissionSheet"
      // Over the introduction's cards and the omnibar: a message that was not sent can offer it anywhere.
      layer="app-dialog"
      opaque
      // The text, so that a held Enter answers nothing and a screen reader starts there.
      initialFocusRef={textRef}
      footer={
        <>
          <button
            type="button"
            onClick={() => say(true)}
            disabled={answer.isPending}
            className={cn(SHEET_BUTTON_PRIMARY, BUTTON_HEIGHT)}
          >
            {t("connections.permission.allow")}
          </button>
          <button
            type="button"
            onClick={() => say(false)}
            disabled={answer.isPending}
            className={cn(SHEET_BUTTON_SECONDARY, BUTTON_HEIGHT)}
          >
            {t("connections.permission.notNow")}
          </button>
        </>
      }
    >
      <div
        ref={textRef}
        tabIndex={-1}
        className="space-y-3 text-sm leading-normal break-words text-[var(--marinara-chat-chrome-panel-text)] outline-none"
      >
        <p>{t(`connections.permission.sends.${main}`, { where: where(host) })}</p>
        {others.length > 0 && (
          <p>
            {t("connections.permission.alsoFor", {
              provider,
              uses: new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language, { type: "conjunction" }).format(
                others.map((use) => t(`connections.permission.use.${use}`)),
              ),
            })}
          </p>
        )}
        {volunteers && <p>{t("connections.permission.volunteers", { provider })}</p>}
        {!known && <p>{t("connections.permission.unknown")}</p>}
        {known && !privacyUrl && !volunteers && <p>{t("connections.permission.noPolicy", { provider })}</p>}
        {privacyUrl && (
          <div>
            <p>{t("connections.permission.policy", { provider })}</p>
            <a
              href={privacyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1 font-medium text-[var(--foreground)] underline decoration-[var(--muted-foreground)] underline-offset-2 hover:decoration-[var(--foreground)]"
            >
              {t("connections.permission.policyLink")}
              <ExternalLink size="0.75rem" className="shrink-0" aria-hidden />
              <span className="sr-only">{t("connections.add.newTab")}</span>
            </a>
          </div>
        )}
        <p className="text-[var(--marinara-chat-chrome-panel-muted)]">
          {t(main === "translation" ? "connections.permission.laterInChat" : "connections.permission.later")}
        </p>
      </div>
    </Modal>
  );
}

/** Whether this phone may send to the providers of a Connection, a Model or a voice setting, and the way to change it. */
export function ProviderPermissionLines({
  owner,
  plain = false,
}: {
  owner: ProviderPermissionOwner;
  /** Without the heading, for a section that has one. */
  plain?: boolean;
}) {
  const { t } = useTranslation();
  const providers = useProvidersOf(owner);
  const answer = useAnswerProviderPermission();
  const where = useWhere();
  if (providers.length === 0) return null;
  return (
    <section data-provider-permission className="flex flex-col gap-2">
      {!plain && (
        <h3 className={`${SECTION_HEADING_CLASS} max-sm:text-[13px]`}>{t("connections.permission.heading")}</h3>
      )}
      {providers.map(({ host, allowed }) => {
        const { name: provider } = aiProviderDetails(host);
        return (
          <div key={host} className="flex flex-col items-start gap-1.5">
            <p role="status" className="min-w-0 break-words text-xs text-[var(--muted-foreground)]">
              {t(allowed ? "connections.permission.allowed" : "connections.permission.missing", {
                where: where(host),
              })}
            </p>
            <button
              type="button"
              className="mari-chrome-control mari-chrome-control--small px-3 py-1.5 text-xs max-md:min-h-11!"
              disabled={answer.isPending}
              onClick={() =>
                allowed
                  ? answer.mutate(
                      { host, allowed: false },
                      { onError: () => toast.error(t("connections.permission.saveFailed")) },
                    )
                  : askProviderPermission(host, "hosts" in owner ? "translation" : undefined)
              }
            >
              {t(allowed ? "connections.permission.stop" : "connections.permission.allowProvider", { provider })}
            </button>
          </div>
        );
      })}
    </section>
  );
}
