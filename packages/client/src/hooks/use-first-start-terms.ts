// Hook: whether the first start still has to ask for the age and show the terms of use
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  coversTermsOfUse,
  TERMS_OF_USE_SETTINGS_KEY,
  TERMS_OF_USE_VERSION,
  type AppSettingsResponse,
  type TermsAcceptance,
} from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { termsAcceptedInPhoneApp } from "../lib/phone-app";
import { readStoredJson, writeStoredJson } from "../lib/stored-settings";

/** The answer in this browser, so that later starts wait for nobody. `unsaved`: the server has not got it yet. */
const STORAGE_KEY = "marinara-terms-of-use";
/** How long the server may take to say whether somebody answered already. The question shows then. */
const WAIT_MS = 8_000;

export const firstStartTermsKeys = {
  answer: ["app-settings", TERMS_OF_USE_SETTINGS_KEY] as const,
};

const SETTINGS_URL = `/app-settings/${TERMS_OF_USE_SETTINGS_KEY}`;

async function readServerAnswer(): Promise<unknown> {
  const { value } = await api.get<AppSettingsResponse>(SETTINGS_URL);
  try {
    return value ? (JSON.parse(value) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * Once per install, a new one or one that was updated: the server keeps the answer. The phone apps ask by themselves
 * before they open an Engine. A save that fails keeps nobody out: this browser remembers the answer and sends it again
 * at its next start.
 */
export function useFirstStartTerms() {
  const [accepted, setAccepted] = useState(
    () =>
      RUNS_ON_PHONE ||
      termsAcceptedInPhoneApp() >= TERMS_OF_USE_VERSION ||
      coversTermsOfUse(readStoredJson(STORAGE_KEY)),
  );
  const { data: serverAnswer, isPending } = useQuery({
    queryKey: firstStartTermsKeys.answer,
    queryFn: readServerAnswer,
    staleTime: Infinity,
    enabled: !accepted,
    // The Engine may be on this computer, which has no network just now.
    networkMode: "always",
  });
  const { mutate: save } = useMutation({
    mutationFn: ({ version, acceptedAt }: TermsAcceptance) =>
      api.put(SETTINGS_URL, { value: JSON.stringify({ version, acceptedAt }) }),
    networkMode: "always",
    retry: 3,
    onSuccess: (_, { version, acceptedAt }) => writeStoredJson(STORAGE_KEY, { version, acceptedAt }),
    onError: (error) => console.warn("[terms] The server could not save the answer; it is sent again later.", error),
  });

  useEffect(() => {
    const stored = readStoredJson(STORAGE_KEY) as (TermsAcceptance & { unsaved?: boolean }) | undefined;
    if (stored?.unsaved && coversTermsOfUse(stored)) save(stored);
  }, [save]);

  const onServer = coversTermsOfUse(serverAnswer);
  useEffect(() => {
    if (onServer) writeStoredJson(STORAGE_KEY, serverAnswer);
  }, [onServer, serverAnswer]);

  const [stoppedWaiting, setStoppedWaiting] = useState(false);
  const status = accepted || onServer ? "over" : isPending && !stoppedWaiting ? "waiting" : "ask";
  useEffect(() => {
    if (status !== "waiting") return;
    const timer = setTimeout(() => setStoppedWaiting(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const accept = () => {
    const answer: TermsAcceptance = { version: TERMS_OF_USE_VERSION, acceptedAt: new Date().toISOString() };
    writeStoredJson(STORAGE_KEY, { ...answer, unsaved: true });
    setAccepted(true);
    save(answer);
  };
  return { status, accept } as const;
}
