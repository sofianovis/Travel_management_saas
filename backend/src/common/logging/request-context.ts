import { AsyncLocalStorage } from 'node:async_hooks';
import type { SaveRun } from '../saving/save-run.js';

interface RequestContext {
  requestId: string;
  /** The save under way, on a route marked `@SavedOnce()`: sealed by PrismaService.$transaction. */
  save?: SaveRun;
}

/** Follows one request through every await, so any log line can name the request it belongs to. */
export const requestContext = new AsyncLocalStorage<RequestContext>();
