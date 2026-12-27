// The AI providers a phone's own Engine sends to, and what the person answered (#11270)
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AiProvider, AiProviderUse, ProviderPermissionAnswer } from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { connectionAccountKeys } from "./use-connection-accounts";
import { connectionKeys } from "./use-connections";

const PATH = "/admin/provider-permissions";

/** Read again after each change of a connection, as its key sits under theirs. A computer's Engine asks nobody. */
export function useProviderPermissions() {
  return useQuery({
    queryKey: connectionAccountKeys.providerPermissions(),
    queryFn: () => api.get<AiProvider[]>(PATH),
    enabled: RUNS_ON_PHONE,
    staleTime: 5 * 60_000,
  });
}

/** What a Connection, a Model or a voice setting sends to. Empty on a computer. */
export type ProviderPermissionOwner = { accountId: string } | { connectionId: string } | { use: AiProviderUse };

export function useProvidersOf(owner: ProviderPermissionOwner): AiProvider[] {
  const { data } = useProviderPermissions();
  return (data ?? []).filter((provider) =>
    "accountId" in owner
      ? provider.accountIds.includes(owner.accountId)
      : "connectionId" in owner
        ? provider.connectionIds.includes(owner.connectionId)
        : provider.uses.includes(owner.use),
  );
}

export function useAnswerProviderPermission() {
  const qc = useQueryClient();
  return useMutation({
    scope: { id: PATH },
    mutationFn: (answer: ProviderPermissionAnswer) => api.put<AiProvider[]>(PATH, answer),
    onSuccess: (providers) => {
      qc.setQueryData(connectionAccountKeys.providerPermissions(), providers);
      // Model lists, balances and address checks that were held back can be read now, or no longer.
      void qc.invalidateQueries({ queryKey: connectionAccountKeys.all });
      void qc.invalidateQueries({ queryKey: connectionKeys.all });
      void qc.invalidateQueries({ queryKey: connectionKeys.accessChecks() });
    },
  });
}
