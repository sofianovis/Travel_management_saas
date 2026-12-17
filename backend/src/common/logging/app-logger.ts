import { ConsoleLogger } from '@nestjs/common';
import { requestContext } from './request-context.js';

/**
 * The application's logger: Nest's own, with two formats.
 *
 * - json (production): one JSON object per line, so a log tool, or
 *   `docker compose logs | jq`, can filter by field. Lines written while a
 *   request is handled carry its `requestId`.
 * - pretty (development): coloured text.
 */
export class AppLogger extends ConsoleLogger {
  constructor(readonly format: 'json' | 'pretty') {
    super({ json: format === 'json', colors: format === 'pretty', compact: true, structuredParams: true, flattenParams: true });
  }

  protected override getJsonLogObject(...args: Parameters<ConsoleLogger['getJsonLogObject']>) {
    const entry = super.getJsonLogObject(...args);
    const requestId = requestContext.getStore()?.requestId;
    // ISO time instead of epoch milliseconds: logs are also read by people.
    return { ...entry, time: new Date(entry.timestamp).toISOString(), ...(requestId && { requestId }) };
  }
}
