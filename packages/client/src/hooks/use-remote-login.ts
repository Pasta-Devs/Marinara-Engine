import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { accessKeys } from "../lib/query-keys";

export type RemoteSession = {
  id: string;
  label: string;
  createdAt: number;
  lastSeenAt: number;
  /** null for sessions saved before the method was recorded. */
  method: "password" | "pairing" | "setup" | null;
  current: boolean;
};
export type PairingCode = { code: string; expiresAt: number };

export function useRemoteSessions(enabled: boolean) {
  return useQuery({
    queryKey: accessKeys.sessions,
    queryFn: () => api.get<{ sessions: RemoteSession[] }>("/access/sessions").then((body) => body.sessions),
    enabled,
    retry: false,
  });
}

/** Whether the Settings login form takes the setup code; asked only when the access status is refused. */
export function useLoginSetupCode(enabled: boolean) {
  return useQuery({
    queryKey: accessKeys.setupCode,
    queryFn: () => api.get<{ waiting: boolean; docker: boolean }>("/access/setup-code"),
    enabled,
    retry: false,
  });
}

/** A login change also changes who is signed in and why devices were refused. */
function useLoginMutation<T>(mutationFn: (input: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: accessKeys.status }),
        qc.invalidateQueries({ queryKey: accessKeys.sessions }),
        qc.invalidateQueries({ queryKey: accessKeys.refusals }),
        qc.invalidateQueries({ queryKey: accessKeys.setupCode }),
      ]);
    },
  });
}

export const useSetRemoteLogin = () =>
  useLoginMutation((body: { user: string; password: string; setupCode?: string; currentPassword?: string }) =>
    api.put("/access/login", body),
  );

export const useRemoveRemoteLogin = () =>
  useLoginMutation((currentPassword: string | undefined) =>
    api.delete("/access/login", currentPassword ? { currentPassword } : undefined),
  );

export const useEndSession = () =>
  useLoginMutation((id: string) => api.delete(`/access/sessions/${encodeURIComponent(id)}`));

export const useEndOtherSessions = () => useLoginMutation(() => api.delete("/access/sessions"));

export function useCreatePairingCode() {
  return useMutation({ mutationFn: () => api.post<PairingCode>("/access/pairing-codes") });
}
