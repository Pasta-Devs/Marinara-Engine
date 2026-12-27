// AppError: a failure the client can explain
// The error handler (middleware/error-handler.ts) answers these with their status, their plain English
// message and `{ code, params }`, which the client turns into a localized sentence (#10587). Throw one only
// when the message is safe to show: no paths, keys or raw provider bodies.
import type {
  AppErrorCode,
  AppErrorParamsByCode,
  GenerationTimeoutTask,
  RequestTimeoutKey,
} from "@marinara-engine/shared";

export class AppError<C extends AppErrorCode = AppErrorCode> extends Error {
  readonly statusCode: number;
  readonly code: C;
  readonly params: AppErrorParamsByCode[C];

  constructor(statusCode: number, code: C, message: string, params: AppErrorParamsByCode[C]) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.params = params;
  }
}

/** Keep the transport failure out of the public reply and its stack out of the request log. */
export class CatalogUnreachableError extends AppError<"catalog_unreachable"> {
  constructor(readonly reason: string) {
    super(503, "catalog_unreachable", "The agent catalog can’t be reached. Installed agents keep working.", {});
  }
}

/** Nothing a person wrote goes to `host` before they allow it (services/connections/provider-permission.ts). */
export class ProviderPermissionError extends AppError<"provider_permission"> {
  constructor(host: string) {
    super(
      403,
      "provider_permission",
      `This phone sends nothing to ${host} until you allow it. Allow it under Connections.`,
      { host },
    );
    this.name = "ProviderPermissionError";
  }
}

/** The `{ code, params }` an AppError adds to a reply body; empty for any other error. For routes that send
 *  their own error reply instead of throwing to the handler. */
export function appErrorFields(error: unknown): { code?: AppErrorCode; params?: AppErrorParamsByCode[AppErrorCode] } {
  return error instanceof AppError ? { code: error.code, params: error.params } : {};
}

/**
 * A generation that ran past its time limit. Answers 504 with `generation_timeout`, so the toast can say what
 * took too long and offer the Request timeouts row that raises the limit.
 */
export class GenerationTimeoutError extends AppError<"generation_timeout"> {
  constructor(label: string, timeoutMs: number, details: { task: GenerationTimeoutTask; setting?: RequestTimeoutKey }) {
    const seconds = Math.max(1, Math.round(timeoutMs / 1000));
    super(504, "generation_timeout", `${label} timed out after ${seconds} seconds`, {
      seconds,
      task: details.task,
      ...(details.setting ? { setting: details.setting } : {}),
    });
    this.name = "GenerationTimeoutError";
  }
}

/**
 * A feature this device does not have (#11270): the phone build's off switches throw it (through
 * platform-web/not-available.ts). The error handler answers it with 501, its message and its code, so a client can
 * tell it from a failure. A computer never throws it, so the callers that let it through change nothing there.
 */
export const NOT_AVAILABLE_ON_DEVICE = "ERR_NOT_AVAILABLE_ON_DEVICE";

export class NotAvailableOnDeviceError extends Error {
  readonly code = NOT_AVAILABLE_ON_DEVICE;
  readonly feature: string;

  /** `message` replaces the plain sentence where the caller can say what works instead. */
  constructor(feature: string, message = `${feature} is not available on this device.`) {
    super(message);
    this.name = "NotAvailableOnDeviceError";
    this.feature = feature;
  }
}
