import { z } from "zod";

/** app_settings key with the answer to the first start's screen: the person is an adult and accepted the terms. */
export const TERMS_OF_USE_SETTINGS_KEY = "terms-of-use";

/**
 * The version of https://marinaraengine.net/terms/ that has to be accepted. Raise it when everyone has to accept the
 * terms anew. The phone apps have the number too: mobile/connect/first-start.mjs, MainViewController.swift and the two
 * scripts for the Engine's page. first-start-terms.regression.ts fails when one of them differs.
 */
export const TERMS_OF_USE_VERSION = 1;

/** All that is kept: that the question for the age was passed, when, and for which version. Never the date of birth. */
export const termsAcceptanceSchema = z.object({ version: z.number().int(), acceptedAt: z.string() });

export type TermsAcceptance = z.infer<typeof termsAcceptanceSchema>;

/** Whether a saved answer covers the terms of today. */
export function coversTermsOfUse(saved: unknown): boolean {
  const { data } = termsAcceptanceSchema.safeParse(saved);
  return data !== undefined && data.version >= TERMS_OF_USE_VERSION;
}
