import type { Prisma } from '@prisma/client';
import { DEFAULT_CHILD_AGE_LIMIT } from './umrah-rules.js';
import { readTerms, type CancellationRules, type OfferTerms } from './umrah-terms.js';

/** What an agency decided for all its Umrah programmes (its settings). */
export interface AgencyRules extends CancellationRules {
  /** Under this age on the return date, a traveller is a child. */
  childAgeLimit: number;
  /** The terms a new programme starts with. */
  terms: OfferTerms | null;
}

/** An agency that never opened its settings has no row: it follows the defaults of the database. */
export async function agencyRules(db: Pick<Prisma.TransactionClient, 'agencySettings'>, agencyId: string): Promise<AgencyRules> {
  const settings = await db.agencySettings.findUnique({
    where: { agencyId },
    select: { childAgeLimit: true, umrahTerms: true, cancellationBase: true, cancellationClaim: true },
  });
  if (!settings) return { childAgeLimit: DEFAULT_CHILD_AGE_LIMIT, terms: null, base: 'price', claim: 'staying' };
  return {
    childAgeLimit: settings.childAgeLimit,
    terms: readTerms(settings.umrahTerms),
    // Guarded by the database: AgencySettings_cancellationBase_check and _cancellationClaim_check.
    base: settings.cancellationBase as CancellationRules['base'],
    claim: settings.cancellationClaim as CancellationRules['claim'],
  };
}
