import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { ZodError as LegacyZodError } from "zod-v3";
import { AppError, appErrorFields, CatalogUnreachableError, NotAvailableOnDeviceError } from "../lib/app-error.js";
import { takeRateLimitedSlot } from "../lib/log-rate-limit.js";
import { failureLevel } from "../lib/log-context.js";

const MAX_VALIDATION_DETAILS = 50;

export function* validationDetails(
  issues: ZodError["issues"] | LegacyZodError["issues"],
  prefix: PropertyKey[] = [],
): Generator<{ path: string; message: string }> {
  for (const issue of issues) {
    const path = [...prefix, ...issue.path];
    if (issue.code === "invalid_union" && "errors" in issue && issue.errors.length === 2) {
      const [omitted, supplied] = issue.errors;
      // partialInput's omission branch cannot explain a rejected, supplied value.
      if (
        omitted?.length === 1 &&
        omitted[0]?.code === "invalid_type" &&
        omitted[0].expected === "undefined" &&
        supplied
      ) {
        yield* validationDetails(supplied, path);
        continue;
      }
    }
    yield { path: path.map(String).join("."), message: issue.message };
  }
}

export function errorHandler(error: FastifyError, _request: FastifyRequest, reply: FastifyReply) {
  // Zod validation errors → 400
  if (error instanceof ZodError || error instanceof LegacyZodError) {
    const details = [];
    for (const detail of validationDetails(error.issues)) {
      details.push(detail);
      if (details.length === MAX_VALIDATION_DETAILS) break;
    }
    return reply.status(400).send({
      error: "Validation Error",
      details,
    });
  }

  // Known HTTP errors
  if (error.statusCode === 413 && error.code?.startsWith("FST_")) {
    // Routes carry their own bodyLimit (64 KB on experience-generation, 256 MB
    // app-wide for profile imports), so the message must not name one number.
    // A 413 the app raises itself (an export's image budget) keeps its own advice.
    return reply.status(413).send({
      error: "The request body is larger than this endpoint accepts.",
    });
  }

  // Failures the client can explain (#10587): plain message plus a code and params it localizes. A 5xx one
  // still gets its log line, at warn: the user can act on it, so it is not a server bug.
  if (error instanceof AppError) {
    if (error instanceof CatalogUnreachableError) {
      const suppressedRepeats = takeRateLimitedSlot(`${error.code}:${error.reason}`);
      if (suppressedRepeats !== null) {
        reply.log.warn({ code: error.code, reason: error.reason, suppressedRepeats }, error.message);
      }
    } else if (error.statusCode >= 500) reply.log[failureLevel(error, "warn")](error);
    return reply.status(error.statusCode).send({ error: error.message, ...appErrorFields(error) });
  }

  if (error.statusCode) {
    return reply.status(error.statusCode).send({
      error: error.message,
    });
  }

  // A feature this device does not have (#11270): the phone build's off switches refuse with it. It is no server
  // fault, so nothing is logged; the reason names the feature, and the code lets a client tell it from a failure.
  if (error instanceof NotAvailableOnDeviceError) {
    return reply.status(501).send({ error: error.message, code: error.code });
  }

  // Unknown errors → 500. This is the only line for the failure (a client
  // that went away is logged at info); Fastify's request-completed line only
  // records the status.
  reply.log[failureLevel(error)](error);
  return reply.status(500).send({
    error: "Internal Server Error",
  });
}
