import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

/** T-027: the request a piece of server code is running for, so every log line can name it. */
export interface RequestContext { requestId: string; method: string; route: string; userId?: string }

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function currentRequest(): RequestContext | undefined {
  return requestContext.getStore();
}
