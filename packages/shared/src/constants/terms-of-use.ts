import { z } from "zod";

// The two answers to the first start's screen. Each is kept by itself: a new version of the terms asks nobody for their
// age again, and neither does an app that was closed before the terms were accepted.

/** app_settings key with the answer Yes to "Are you 18 or older?". A No is not saved. */
export const ADULT_CONFIRMED_SETTINGS_KEY = "adult-confirmed";
export const adultConfirmationSchema = z.object({ confirmedAt: z.string() });
export type AdultConfirmation = z.infer<typeof adultConfirmationSchema>;

/** Whether a saved answer says that the person is an adult. */
export const confirmsAdult = (saved: unknown): boolean => adultConfirmationSchema.safeParse(saved).success;

/** app_settings key with the version of the terms of use that was accepted, and when. */
export const TERMS_OF_USE_SETTINGS_KEY = "terms-of-use";
export const termsAcceptanceSchema = z.object({ version: z.number().int(), acceptedAt: z.string() });
export type TermsAcceptance = z.infer<typeof termsAcceptanceSchema>;

/**
 * The version of https://marinaraengine.net/terms/ that has to be accepted. Raise it when everyone has to accept the
 * terms anew. The phone apps have the number too: mobile/connect/first-start.mjs, MainViewController.swift and the two
 * scripts for the Engine's page. first-start-terms.regression.ts fails when one of them differs.
 */
export const TERMS_OF_USE_VERSION = 1;

/** Whether a saved answer covers the terms of today. */
export function coversTermsOfUse(saved: unknown): boolean {
  const { data } = termsAcceptanceSchema.safeParse(saved);
  return data !== undefined && data.version >= TERMS_OF_USE_VERSION;
}
