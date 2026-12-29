import type { Pilgrim, PilgrimDocument, Timestamp } from "../api/types";
import { businessToday } from "../format.ts";
import { isMinor, mahramCandidates, proposeMahram } from "./mahram.ts";
import { passportWarning, vaccineWarning, type PaperTrip, type PaperWarning } from "./papers.ts";

/**
 * What a pilgrim's file still needs (phase 2, piece 4, step C), among the
 * documents their agency asks for (settings). Where papers.ts judges what is
 * known, this also counts what is not there. It never stops staff: people are
 * often registered before their papers arrive.
 */

/** Why a document that is there does not count. */
export type Unsuitable = PaperWarning["kind"] | "oldPassportScan" | "oldCertificate";

export type DocumentCheck = {
  document: PilgrimDocument;
  state: "ready" | "missing" | "unsuitable";
  /** Only when unsuitable. */
  reason?: Unsuitable;
};

const found = (there: boolean, reason?: Unsuitable | null): Omit<DocumentCheck, "document"> =>
  !there ? { state: "missing" } : reason ? { state: "unsuitable", reason } : { state: "ready" };

/** A picture taken before the paper it should show was issued: it shows an older one. */
const before = (uploaded: Timestamp | null, issued: string | null) =>
  uploaded !== null && issued !== null && businessToday(new Date(uploaded)) < issued;

const isParent = (relation: string | null) => relation === "father" || relation === "mother";

/** As far as the trip and the customers' files say. */
function travelsWithParent(pilgrim: Pilgrim, trip: PaperTrip, everyone: readonly Pilgrim[]): boolean {
  if (pilgrim.mahramId && isParent(pilgrim.mahramRelation)) return true;
  const unlinked = { ...pilgrim, mahramId: null };
  return mahramCandidates(unlinked, everyone, trip).some((person) => isParent(proposeMahram(unlinked, [person], trip).relation));
}

/** Null: this person does not need the document. */
function check(document: PilgrimDocument, pilgrim: Pilgrim, trip: PaperTrip, everyone: readonly Pilgrim[]): Omit<DocumentCheck, "document"> | null {
  const { scans } = pilgrim;
  const passport = passportWarning(pilgrim, trip)?.kind ?? null;
  // The number, the dates and the scan on file are those of a passport about to be replaced.
  const replaced = pilgrim.passportRenewing ? passport : null;
  switch (document) {
    case "passport":
      return found(!!pilgrim.passport || pilgrim.passportRenewing, replaced);
    case "passport_scan":
      return found(scans.passport !== null, replaced ?? (before(scans.passport, pilgrim.passportIssue) ? "oldPassportScan" : null));
    case "passport_validity":
      return found(!!pilgrim.passportExpiry || pilgrim.passportRenewing, passport);
    case "photo":
      return found(scans.photo !== null);
    case "vaccine":
      return found(!!pilgrim.meningitisDate, vaccineWarning(pilgrim, trip)?.kind);
    case "vaccine_scan":
      return found(scans.vaccine !== null, before(scans.vaccine, pilgrim.meningitisDate) ? "oldCertificate" : null);
    case "contract":
      return found(pilgrim.contractSignedAt !== null);
    case "parental_consent":
      return isMinor(pilgrim, trip) && !travelsWithParent(pilgrim, trip, everyone) ? found(pilgrim.parentalConsentAt !== null) : null;
  }
}

/** Every document this pilgrim needs, in the order of the list, with its state. */
export const documentChecks = (pilgrim: Pilgrim, trip: PaperTrip, everyone: readonly Pilgrim[], asked: readonly PilgrimDocument[]): DocumentCheck[] =>
  asked.flatMap((document) => {
    const result = check(document, pilgrim, trip, everyone);
    return result ? [{ document, ...result }] : [];
  });

export const isComplete = (checks: readonly DocumentCheck[]) => checks.every(({ state }) => state === "ready");

/** Nothing is followed once the trip is over, nor until the agency's settings are known. */
export const askedFor = (trip: { status: string }, asked: readonly PilgrimDocument[] | undefined): readonly PilgrimDocument[] =>
  trip.status === "completed" ? [] : (asked ?? []);

/** The checks of everyone on a programme, by pilgrim; empty when the agency asks for nothing. */
export const packageFiles = (
  pkg: PaperTrip & { status: string; pilgrims: readonly Pilgrim[] },
  asked: readonly PilgrimDocument[] | undefined,
): ReadonlyMap<string, DocumentCheck[]> => {
  const documents = askedFor(pkg, asked);
  return new Map(documents.length === 0 ? [] : pkg.pilgrims.map((p) => [p.id, documentChecks(p, pkg, pkg.pilgrims, documents)]));
};
