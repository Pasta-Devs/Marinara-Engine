// Hook: whether the first start still has to ask for the age or show the terms of use
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ADULT_CONFIRMED_SETTINGS_KEY,
  confirmsAdult,
  coversTermsOfUse,
  TERMS_OF_USE_SETTINGS_KEY,
  TERMS_OF_USE_VERSION,
  type AdultConfirmation,
  type AppSettingsResponse,
  type TermsAcceptance,
} from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { termsAcceptedInPhoneApp } from "../lib/phone-app";
import { readStoredJson, writeStoredJson } from "../lib/stored-settings";

/** How long the server may take to say whether somebody answered already. The question shows then. */
const WAIT_MS = 8_000;

/** In sessionStorage after a No: a reload does not ask again, and the app does once it was closed and opened. */
const REFUSED_KEY = "marinara-first-start-refused";
let refusedHere = false;

export function wasRefused(): boolean {
  try {
    return refusedHere || sessionStorage.getItem(REFUSED_KEY) !== null;
  } catch {
    return false;
  }
}

export function keepRefusal() {
  refusedHere = true;
  try {
    sessionStorage.setItem(REFUSED_KEY, "1");
  } catch {
    // Blocked: the answer holds until the page is left.
  }
}

export const firstStartTermsKeys = {
  answer: (key: string) => ["app-settings", key] as const,
};

async function readServerAnswer(key: string): Promise<unknown> {
  const { value } = await api.get<AppSettingsResponse>(`/app-settings/${key}`);
  try {
    return value ? (JSON.parse(value) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * One answer, once per install: the server keeps it, and this browser too, so that later starts wait for nobody. A save
 * that fails keeps nobody out: the browser marks the answer as `unsaved` and sends it again at its next start.
 * `refused`: the question got a No on this page, also before a reload.
 */
function useAnswer<Answer extends object>(
  key: string,
  counts: (saved: unknown) => boolean,
  inPhoneApp: boolean,
  refused = () => false,
) {
  const storageKey = `marinara-${key}`;
  const [given, setGiven] = useState(() => RUNS_ON_PHONE || inPhoneApp || counts(readStoredJson(storageKey)));
  const { data: serverAnswer, isPending } = useQuery({
    queryKey: firstStartTermsKeys.answer(key),
    queryFn: () => readServerAnswer(key),
    staleTime: Infinity,
    enabled: !given,
    // The Engine may be on this computer, which has no network just now.
    networkMode: "always",
  });
  const { mutate: save } = useMutation({
    mutationFn: (answer: Answer) => api.put(`/app-settings/${key}`, { value: JSON.stringify(answer) }),
    networkMode: "always",
    retry: 3,
    onSuccess: (_, answer) => writeStoredJson(storageKey, answer),
    onError: (error) => console.warn("[terms] The server could not save the answer; it is sent again later.", error),
  });

  useEffect(() => {
    const stored = readStoredJson(storageKey);
    if (!counts(stored)) return;
    const { unsaved, ...answer } = stored as Answer & { unsaved?: boolean };
    if (unsaved) save(answer as unknown as Answer);
  }, [storageKey, counts, save]);

  // An answer that the server had all along takes the question away again, however late it comes. After a No it does not.
  const [asked, setAsked] = useState(refused);
  const onServer = !refused() && counts(serverAnswer);
  useEffect(() => {
    if (onServer) writeStoredJson(storageKey, serverAnswer);
  }, [storageKey, onServer, serverAnswer]);

  const status = given || onServer ? "given" : isPending && !asked ? "waiting" : "missing";
  useEffect(() => {
    if (status === "missing") setAsked(true);
    if (status !== "waiting") return;
    const timer = setTimeout(() => setAsked(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const give = (answer: Answer) => {
    writeStoredJson(storageKey, { ...answer, unsaved: true });
    setGiven(true);
    save(answer);
  };
  return { status, asked, give } as const;
}

/**
 * What the first screen still has to ask, on a new install or one that was updated: the age once and never again, and
 * the terms once for each version. The phone apps ask both by themselves before they open an Engine.
 */
export function useFirstStartTerms() {
  const inPhoneApp = termsAcceptedInPhoneApp();
  const adult = useAnswer<AdultConfirmation>(ADULT_CONFIRMED_SETTINGS_KEY, confirmsAdult, inPhoneApp > 0, wasRefused);
  const terms = useAnswer<TermsAcceptance>(
    TERMS_OF_USE_SETTINGS_KEY,
    coversTermsOfUse,
    inPhoneApp >= TERMS_OF_USE_VERSION,
  );
  let status: "waiting" | "age" | "terms" | "over";
  if (adult.status === "missing") status = "age";
  else if (adult.status === "waiting" || (terms.status === "waiting" && !adult.asked)) status = "waiting";
  // The terms follow a Yes at once, also while the server has not said yet whether somebody accepted them.
  else status = terms.status === "given" ? "over" : "terms";
  return {
    status,
    confirmAdult: () => adult.give({ confirmedAt: new Date().toISOString() }),
    acceptTerms: () => terms.give({ version: TERMS_OF_USE_VERSION, acceptedAt: new Date().toISOString() }),
  } as const;
}
