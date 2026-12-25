import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestContext {
  requestId: string;
}

/** Follows one request through every await, so any log line can name the request it belongs to. */
export const requestContext = new AsyncLocalStorage<RequestContext>();
