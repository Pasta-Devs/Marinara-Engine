// The AI providers a phone's own Engine sends to, and what the person answered (#11270)
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  readAppError,
  type AiProvider,
  type AiProviderUse,
  type ProviderPermissionAnswer,
} from "@marinara-engine/shared";
import { api, ApiError } from "../lib/api-client";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { askAfterPermissionRefusal } from "../lib/error-text";
import { queryClient } from "../lib/query-client";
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
export type ProviderPermissionOwner =
  { accountId: string } | { connectionId: string } | { use: AiProviderUse } | { hosts: readonly string[] };

export function useProvidersOf(owner: ProviderPermissionOwner): AiProvider[] {
  const { data } = useProviderPermissions();
  return (data ?? []).filter((provider) =>
    "accountId" in owner
      ? provider.accountIds.includes(owner.accountId)
      : "connectionId" in owner
        ? provider.connectionIds.includes(owner.connectionId)
        : "hosts" in owner
          ? owner.hosts.includes(provider.host)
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
      const [, ownKey] = connectionAccountKeys.providerPermissions();
      void qc.invalidateQueries({
        queryKey: connectionAccountKeys.all,
        predicate: ({ queryKey }) => queryKey[1] !== ownKey,
      });
      void qc.invalidateQueries({ queryKey: connectionKeys.all });
      void qc.invalidateQueries({ queryKey: connectionKeys.accessChecks() });
    },
  });
}

/**
 * Whether a translation failed only because this phone holds its service back. The list learns of a translation service
 * from its first text, so it is read again and the question comes up. After a "no", an automatic translation leaves it
 * at that, and one the person asked for brings the question back.
 */
export async function translationHeldBack(error: unknown, { automatic = false } = {}): Promise<boolean> {
  const refusal = error instanceof ApiError ? readAppError(error.payload) : null;
  if (refusal?.code !== "provider_permission") return false;
  await queryClient.invalidateQueries({ queryKey: connectionAccountKeys.providerPermissions() });
  if (!automatic) askAfterPermissionRefusal(error);
  return true;
}
