// What the person at this device answered when asked whether their chats may go to an AI provider (#11270). A computer
// asks nobody, so there are no answers here and nothing is held back: null. The phone's own Engine keeps them
// (platform-web/provider-permissions.ts). services/connections/provider-permission.ts is what reads them.

export type ProviderPermissions = {
  /** What was answered for a host, or undefined while nobody has. */
  answerFor(host: string): boolean | undefined;
  /** Every host that has an answer. */
  answeredHosts(): string[];
  /** Resolves once storage has the answer. */
  save(host: string, allowed: boolean): Promise<void>;
};

export const providerPermissions: ProviderPermissions | null = null as ProviderPermissions | null;
