import type { InstalledCapabilityPackage } from "@marinara-engine/shared";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  isInstalledCapabilityStarting,
  useCapabilityAgentRegistry,
  useInstalledCapabilityPackages,
} from "../../hooks/use-capability-packages";
import { cn } from "../../lib/utils";

/** "Starting" or "Couldn't start" with the reason, and nothing for a package that runs. */
export function PackageStartState({ pkg, className }: { pkg?: InstalledCapabilityPackage; className?: string }) {
  const { t } = useTranslation();
  if (!pkg) return null;
  const starting = isInstalledCapabilityStarting(pkg);
  if (!starting && !(pkg.status === "active" && pkg.readiness === "error")) return null;
  const Icon = starting ? Loader2 : AlertTriangle;
  return (
    <span role="status" className={cn("flex items-start gap-1 text-[0.625rem] font-semibold", className)}>
      <Icon
        size="0.75rem"
        aria-hidden="true"
        className={cn("mt-0.5 shrink-0", starting && "animate-spin motion-reduce:animate-none")}
      />
      <span className="min-w-0 break-words">
        {t(starting ? "capabilities.packageState.starting" : "capabilities.packageState.failed")}
        {!starting && pkg.readinessError ? <span className="block font-normal">{pkg.readinessError}</span> : null}
      </span>
    </span>
  );
}

/** The same for an agent, found through the package that provides it. */
export function AgentStartState({ agentType, className }: { agentType: string; className?: string }) {
  const agents = useCapabilityAgentRegistry().data;
  const installed = useInstalledCapabilityPackages().data;
  const found = agents?.find((agent) => agent.id === agentType)?.packageId;
  // A package that fails takes its agents off the list; an open page still says why.
  const [known, setKnown] = useState({ agentType, packageId: found });
  if (known.agentType !== agentType || (found && found !== known.packageId)) setKnown({ agentType, packageId: found });
  const packageId = found ?? known.packageId;
  return <PackageStartState pkg={installed?.find((pkg) => pkg.id === packageId)} className={className} />;
}
