import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AppLogger } from './app-logger.js';
import type { AuthUser } from '../auth/auth-user.js';
import { requestContext } from './request-context.js';

/** Sent back with every response: a user reporting a problem can quote it. */
export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * Logs each finished request: who, what, result and duration.
 *
 * The query string and bodies are left out on purpose: searches contain
 * customer names and passport numbers, which do not belong in logs.
 */
export function requestLog(logger: AppLogger) {
  return (req: Request, res: Response, next: NextFunction) => {
    const requestId = randomUUID();
    const startedAt = performance.now();
    const path = req.originalUrl.split('?', 1)[0];
    res.setHeader(REQUEST_ID_HEADER, requestId);

    res.once('close', () => {
      // Docker asks every few seconds; a failing check is logged by the health controller.
      if (path.startsWith('/health/')) return;
      const durationMs = Math.round(performance.now() - startedAt);
      const aborted = !res.writableFinished;
      const line = `${req.method} ${path} ${aborted ? 'aborted' : res.statusCode} ${durationMs}ms`;
      const level = !aborted && res.statusCode >= 500 ? 'error' : 'log';
      if (logger.format === 'pretty') return logger[level](line, 'Request');

      const user = req.user as AuthUser | undefined;
      const details = {
        requestId,
        method: req.method,
        path,
        status: res.statusCode,
        durationMs,
        ip: req.ip,
        ...(aborted && { aborted }),
        ...(user && { userId: user.userId, agencyId: user.agencyId, ...(user.impersonatedBy && { impersonatedBy: user.impersonatedBy }) }),
      };
      logger[level](line, details, 'Request');
    });

    requestContext.run({ requestId }, next);
  };
}
