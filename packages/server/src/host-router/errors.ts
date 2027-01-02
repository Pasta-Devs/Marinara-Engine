// Errors the host router throws: its own refusals, and Fastify's errors with the same code, status and message, so the
// Engine's error handler (middleware/error-handler.ts) and the routes that read `code` answer as they do on Fastify.
// Ported code: fastify (see scripts/ported-sources.json)

/** A Fastify feature the host router does not offer. Thrown where the call is made, never ignored. */
export class HostRouterUnsupportedError extends Error {
  readonly code = "HOST_ROUTER_UNSUPPORTED";
  constructor(feature: string, detail?: string) {
    super(`${feature} is not supported by the host router${detail ? `: ${detail}` : ""}`);
    this.name = "HostRouterUnsupportedError";
  }
}

export function unsupported(feature: string, detail?: string): never {
  throw new HostRouterUnsupportedError(feature, detail);
}

export type CodedError = Error & { code: string; statusCode?: number };

/** An error shaped like @fastify/error's: name FastifyError, a code and, for request errors, a status. */
export function fastifyError(code: string, message: string, statusCode?: number): CodedError {
  const error = new Error(message) as CodedError;
  error.name = "FastifyError";
  error.code = code;
  if (statusCode !== undefined) error.statusCode = statusCode;
  return error;
}

export const errors = {
  bodyTooLarge: () => fastifyError("FST_ERR_CTP_BODY_TOO_LARGE", "Request body is too large", 413),
  invalidMediaType: () => fastifyError("FST_ERR_CTP_INVALID_MEDIA_TYPE", "Unsupported Media Type", 415),
  emptyJsonBody: () =>
    fastifyError(
      "FST_ERR_CTP_EMPTY_JSON_BODY",
      "Body cannot be empty when content-type is set to 'application/json'",
      400,
    ),
  invalidJsonBody: () =>
    fastifyError(
      "FST_ERR_CTP_INVALID_JSON_BODY",
      "Body is not valid JSON but content-type is set to 'application/json'",
      400,
    ),
  badStatusCode: (code: unknown) =>
    fastifyError("FST_ERR_BAD_STATUS_CODE", `Called reply with an invalid status code: ${String(code)}`),
  sendUndefinedError: () => fastifyError("FST_ERR_SEND_UNDEFINED_ERR", "Undefined error has occurred"),
  headersSent: () => fastifyError("ERR_HTTP_HEADERS_SENT", "Cannot set headers after they are sent to the client"),
  badUrl: (path: string) => fastifyError("FST_ERR_BAD_URL", `'${path}' is not a valid url component`, 400),
  // @fastify/multipart's errors.
  notMultipart: () => fastifyError("FST_INVALID_MULTIPART_CONTENT_TYPE", "the request is not multipart", 406),
  fileTooLarge: () => fastifyError("FST_REQ_FILE_TOO_LARGE", "request file too large", 413),
  filesLimit: () => fastifyError("FST_FILES_LIMIT", "reach files limit", 413),
  fieldsLimit: () => fastifyError("FST_FIELDS_LIMIT", "reach fields limit", 413),
  partsLimit: () => fastifyError("FST_PARTS_LIMIT", "reach parts limit", 413),
  prototypeViolation: () => fastifyError("FST_PROTO_VIOLATION", "prototype property is not allowed as field name", 400),
};
