import type { preValidationHookHandler } from "fastify";

/**
 * Refuses a query that carries a parameter twice (`?q=a&q=b`): it reaches the handler as a list, where the route's own
 * code or the service it asks expects text.
 */
export const refuseRepeatedParameters: preValidationHookHandler = (request, reply, done) => {
  const repeated = Object.entries(request.query as Record<string, unknown>).find(([, value]) => Array.isArray(value));
  if (repeated) return reply.status(400).send({ error: `${repeated[0]} was sent more than once` });
  done();
};
