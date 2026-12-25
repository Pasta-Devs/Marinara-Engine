// Settings > Advanced > Access: the address a phone or tablet opens, with a QR code of it
import { useMemo, useState, type ReactNode } from "react";
import { Copy } from "lucide-react";
import { correction, generate } from "lean-qr/nano";
import { toSvgPath } from "lean-qr/extras/svg";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { isHostDeviceBrowser } from "../../../lib/host-device";
import { copyToClipboard } from "../../../lib/utils";
import type { AccessStatus } from "../../diagnostics/use-access-warning-banner";
import { Select } from "../../ui/Select";
import { SETTINGS_CHROME_FIELD_CLASS, SETTINGS_HINT_CLASS, SettingsButton } from "./SettingControls";

/** Empty modules the QR standard asks for on every side; without them a scanner may not find the code. */
const QUIET_ZONE = 4;

/** Black on white in every theme: a scanner needs the contrast. */
function QrCode({ text, label }: { text: string; label: string }) {
  const { path, size } = useMemo(() => {
    const code = generate(text, { minCorrectionLevel: correction.M });
    return { path: toSvgPath(code), size: code.size + 2 * QUIET_ZONE };
  }, [text]);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${size} ${size}`}
      className="h-auto w-40 max-w-full rounded-lg"
    >
      <rect x={-QUIET_ZONE} y={-QUIET_ZONE} width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

/** An address Tailscale gives out (100.64.0.0/10), or a tailnet name. */
const isTailscaleAddress = (hostname: string) =>
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(hostname) || hostname.endsWith(".ts.net");

/** What a phone meets at the address, by the access rules in the status. Never says it gets in where they refuse it. */
function phoneMeets(status: AccessStatus, hostname: string, throughProxy: boolean) {
  const { passwordlessPeers: open, loginKeepsOpen } = status;
  if (throughProxy && (status.trustedAuthProxy || open.includes("proxy"))) return "proxy";
  if (!throughProxy && isTailscaleAddress(hostname) && open.includes("tailscale")) return "tailscale";
  if (status.allowlist) return "allowlist";
  if (status.basicAuth) return "password";
  // "privateNetwork" that a login keeps open is a TRUSTED_AUTH_PROXY range, which need not hold the phone.
  const network = open.includes("privateNetwork") && !loginKeepsOpen.includes("privateNetwork");
  if (!throughProxy && (network || open.includes("internet"))) return "network";
  return "refused";
}

/** Shown only after /api/access/status answered, so the caller is the owner. The two buttons are the section's own. */
export function PhoneAddress({
  status,
  guideButton,
  setLoginButton,
}: {
  status: AccessStatus;
  guideButton: ReactNode;
  setLoginButton: ReactNode;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  // This page came through an address that is not this computer's own, so that one works, a proxy or tunnel included.
  const ownOrigin = !isHostDeviceBrowser();
  const origins = ownOrigin ? [window.location.origin] : status.phoneOrigins;
  const origin = origins.find((candidate) => candidate === picked) ?? origins[0];
  const title = <p className="font-semibold text-[var(--foreground)]">{t("settings.accessStatus.phone.title")}</p>;

  if (!origin) {
    const reason = status.loopbackOnly ? "loopback" : status.docker ? "docker" : "noAddress";
    return (
      <div className="border-t border-[var(--border)] pt-3">
        {title}
        <p className="mt-2 text-[var(--muted-foreground)]">{t(`settings.accessStatus.phone.none.${reason}`)}</p>
        {guideButton}
      </div>
    );
  }

  const meets = phoneMeets(status, new URL(origin).hostname, ownOrigin && status.viaProxy);
  const copy = async () => {
    if (await copyToClipboard(origin)) toast.success(t("settings.accessStatus.phone.copied"));
    else toast.error(t("settings.accessStatus.phone.copyFailed"));
  };
  return (
    <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3">
      {title}
      <p className={SETTINGS_HINT_CLASS}>
        {t(ownOrigin ? "settings.accessStatus.phone.hint" : "settings.accessStatus.phone.networkHint")}
      </p>
      {origins.length > 1 && (
        <Select
          value={origin}
          options={origins.map((value) => ({ value, label: value }))}
          onChange={setPicked}
          label={t("settings.accessStatus.phone.address")}
          className={SETTINGS_CHROME_FIELD_CLASS}
        />
      )}
      <QrCode text={origin} label={t("settings.accessStatus.phone.qr", { address: origin })} />
      <div className="flex flex-wrap items-center gap-2">
        <span dir="ltr" className="min-w-0 font-mono text-sm break-all text-[var(--foreground)] select-all">
          {origin}
        </span>
        <SettingsButton onClick={copy}>
          <Copy size="0.75rem" aria-hidden="true" />
          {t("settings.accessStatus.phone.copy")}
        </SettingsButton>
      </div>
      <div>
        <p className="text-[var(--muted-foreground)]">{t(`settings.accessStatus.phone.meets.${meets}`)}</p>
        {meets === "refused" && setLoginButton}
      </div>
    </div>
  );
}
