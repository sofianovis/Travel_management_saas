import type { CSSProperties, ReactNode } from "react";
import { useTranslations } from "use-intl";
import { AgencyTerms, AmountInWords, Letterhead } from "@/components/data/AgencyPrint";
import type { AgreedTerms, Pilgrim, UmrahBooking, UmrahPackageDetail } from "@/lib/api/types";
import { businessToday, isolated } from "@/lib/format";
import { useLongDate } from "@/lib/i18n/use-long-date";
import { useMahramText } from "@/lib/i18n/use-mahram-text";
import { useMoney } from "@/lib/i18n/use-money";
import { useRoomLabel } from "@/lib/i18n/use-room-label";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { useTermsText } from "@/lib/i18n/use-terms-text";
import { contractAmounts, fullAddress } from "@/lib/umrah/contract";
import { mahramWord } from "@/lib/umrah/mahram";
import { dateOfDay, stayEnd } from "@/lib/umrah/offer";
import { depositFor } from "@/lib/umrah/terms";
import { FlightTable } from "./FlightTable";
import { CELL, GridTable, HEAD, pairRows, PairTable, PersonName, Signatures, TABLE, type SheetProps } from "./parts";

const TITLE: CSSProperties = { margin: "0 0 6px", fontSize: 13, fontWeight: "bold", breakAfter: "avoid" };

/**
 * The travel contract of one pilgrim, or of a whole booking signed by its
 * payer (phase 2, piece 2, step D). It follows the official Hajj model of the
 * ONPO until the Umrah one is known.
 *
 * Payment and cancellation are the booking's own terms, not the programme's
 * of today: those may have changed since.
 */
export function ContractSheet({ pkg, booking, pilgrim, settings, logo }: SheetProps & { booking: UmrahBooking; pilgrim?: Pilgrim }) {
  const t = useTranslations("print.umrah.contract");
  const signs = useTranslations("print.umrah");
  const longDate = useLongDate();
  const steps = booking.terms?.steps.length ? booking.terms : null;
  const insurance = [settings?.insuranceCompany, settings?.insurancePolicy && t("policy", { number: isolated(settings.insurancePolicy) })];
  const clauses = [
    "accepted",
    "period",
    "services",
    "duties",
    "laws",
    "airline",
    // Only when nothing else says what a withdrawal costs: two rules could contradict each other.
    ...(steps || settings?.cancellationPolicy ? [] : (["withdrawal"] as const)),
    "data",
    "disputes",
    "copies",
  ] as const;

  return (
    <div style={{ color: "#111", background: "white" }}>
      <Letterhead settings={settings} logo={logo} />
      <div style={{ textAlign: "center", marginBottom: 15 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{t("title")}</h2>
        <p style={{ margin: "4px 0 0", fontSize: 12 }}>{t("reference", { value: isolated(booking.reference) })}</p>
      </div>

      <p style={{ ...TITLE, marginBottom: 12 }}>
        {t("agency", { name: isolated(settings?.agencyName ?? "") })}
        {insurance.some(Boolean) && (
          <span style={{ display: "block", fontSize: 12, fontWeight: "normal" }}>
            {t("insurance", { value: insurance.filter(Boolean).join(" · ") })}
          </span>
        )}
      </p>
      {pilgrim ? (
        <PilgrimParty pilgrim={pilgrim} pkg={pkg} />
      ) : (
        <PayerParty booking={booking} pilgrims={pkg.pilgrims.filter((p) => p.bookingId === booking.id)} />
      )}

      <TripTable pkg={pkg} />
      <StayTable pkg={pkg} />
      <DayTable pkg={pkg} />
      <Services pkg={pkg} />
      <Payment booking={booking} pilgrim={pilgrim} />
      {steps && <CancellationSteps terms={steps} />}

      <p style={{ ...TITLE, marginBottom: 2 }}>{t("terms")}</p>
      <ol style={{ margin: 0, paddingInlineStart: 20, fontSize: 12, lineHeight: 1.6 }}>
        {clauses.map((clause) => (
          <li key={clause}>{t(`clauses.${clause}`)}</li>
        ))}
      </ol>
      <AgencyTerms settings={settings} cancellation={!steps} />

      {/* Never alone on a page: the last lines of the contract come with the signatures. */}
      <div style={{ breakInside: "avoid", breakBefore: "avoid" }}>
        <p style={{ margin: "20px 0 0", fontSize: 13 }}>{t("date", { date: longDate(businessToday()) })}</p>
        <Signatures first={t(pilgrim ? "pilgrimSign" : "payerSign")} second={signs("agencySign")} />
      </div>
    </div>
  );
}

/** One pilgrim: identity, passport, contacts and who they travel with. */
function PilgrimParty({ pilgrim, pkg }: { pilgrim: Pilgrim; pkg: UmrahPackageDetail }) {
  const t = useTranslations("print.umrah.contract");
  const common = useTranslations("print.umrah");
  const labels = useTranslations("labels");
  const mahramWords = useTranslations("umrah.mahram");
  const stored = useStoredLabels();
  const longDate = useLongDate();
  const mahram = useMahramText()(pilgrim, pkg.pilgrims);
  const { dateOfBirth, passportIssue, passportExpiry } = pilgrim;
  const relative = [pilgrim.contactName, pilgrim.contactPhone].filter((part) => part !== null);
  const validity =
    passportExpiry &&
    (passportIssue
      ? t("validity", { from: longDate(passportIssue), to: longDate(passportExpiry) })
      : t("validUntil", { to: longDate(passportExpiry) }));
  return (
    <>
      <p style={TITLE}>{t("pilgrim")}</p>
      <PairTable
        rows={[
          ...pairRows([
            [common("name"), <PersonName key="name" person={pilgrim} />],
            [t("gender"), pilgrim.gender ? labels(`gender.${pilgrim.gender}`) : "—"],
            [common("birth"), dateOfBirth ? longDate(dateOfBirth) : "—"],
            [t("birthPlace"), <Typed key="place">{pilgrim.placeOfBirth}</Typed>],
            [common("passport"), <Typed key="passport">{pilgrim.passport}</Typed>],
            [t("passportDates"), validity || "—"],
            [common("nationality"), stored.nationality(pilgrim.nationality) ?? "—"],
            [t("phone"), <Typed key="phone">{pilgrim.phone}</Typed>],
            [t("relative"), relative.length === 0 ? "—" : relative.map(isolated).join(" · ")],
            ...(pilgrim.profession ? [[t("profession"), <Typed key="profession">{pilgrim.profession}</Typed>] satisfies [string, ReactNode]] : []),
            ...(mahram ? [[mahramWords(`${mahramWord(pilgrim, pkg)}.person`), mahram] satisfies [string, ReactNode]] : []),
          ]),
          [t("address"), <Typed key="address">{fullAddress(pilgrim)}</Typed>, "", ""],
        ]}
      />
    </>
  );
}

/** The payer, then everyone they booked for. */
function PayerParty({ booking, pilgrims }: { booking: UmrahBooking; pilgrims: Pilgrim[] }) {
  const t = useTranslations("print.umrah.contract");
  const common = useTranslations("print.umrah");
  const roomLabel = useRoomLabel();
  const longDate = useLongDate();
  const money = useMoney();
  const { customer } = booking;
  return (
    <>
      <p style={TITLE}>{t("payer")}</p>
      <PairTable
        rows={pairRows([
          [common("name"), <PersonName key="name" person={customer} />],
          [common("passport"), <Typed key="passport">{customer.passport}</Typed>],
          [t("phone"), <Typed key="phone">{customer.phone}</Typed>],
          [t("address"), <Typed key="address">{fullAddress(customer)}</Typed>],
        ])}
      />
      <p style={TITLE}>{t("travellers")}</p>
      <GridTable
        heads={[common("name"), common("birth"), common("passport"), t("validUntilHead"), t("roomType"), t("price")]}
        rows={pilgrims.map((p) => ({
          key: p.id,
          cells: [
            <PersonName key="name" person={p} />,
            p.dateOfBirth ? longDate(p.dateOfBirth) : "—",
            <Typed key="passport">{p.passport}</Typed>,
            p.passportExpiry ? longDate(p.passportExpiry) : "—",
            roomLabel(p),
            money(p.price),
          ],
        }))}
      />
    </>
  );
}

function TripTable({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("print.umrah.contract");
  const common = useTranslations("print.umrah");
  const longDate = useLongDate();
  const when = (date: string | null, time: string | null) => (date ? [longDate(date), time && isolated(time)].filter(Boolean).join(" · ") : "—");
  // With a flight, each plane has its own line under the table: times and airports are not repeated.
  const trip: Array<[string, ReactNode]> = pkg.flight
    ? [
        [common("departure"), when(pkg.departure, null)],
        [common("return"), when(pkg.returnDate, null)],
        [common("guide"), <Typed key="guide">{pkg.guideName}</Typed>],
      ]
    : [
        [common("airline"), <Typed key="airline">{pkg.airline}</Typed>],
        [common("guide"), <Typed key="guide">{pkg.guideName}</Typed>],
        [common("departure"), when(pkg.departure, pkg.departureTime)],
        [common("return"), when(pkg.returnDate, pkg.returnTime)],
        [common("departurePort"), <Typed key="from">{pkg.departurePort}</Typed>],
        [common("arrivalPort"), <Typed key="to">{pkg.arrivalPort}</Typed>],
      ];
  return (
    <>
      <p style={TITLE}>{t("trip")}</p>
      <PairTable rows={pairRows([[t("program"), <Typed key="program">{pkg.name}</Typed>], [t("season"), pkg.season], ...trip])} />
      {pkg.flight && <FlightTable flight={pkg.flight} writeDate={longDate} />}
    </>
  );
}

function StayTable({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("print.umrah.contract");
  const labels = useTranslations("labels.stayMeals");
  const cityOf = useStayCity();
  const longDate = useLongDate();
  if (pkg.stays.length === 0) return null;
  return (
    <>
      <p style={TITLE}>{t("stays")}</p>
      <GridTable
        heads={[t("city"), t("hotel"), t("distance"), t("period"), t("nights"), t("meals")]}
        rows={pkg.stays.map((stay) => {
          const end = stayEnd({ arrival: stay.arrival ?? "", nights: stay.nights });
          return {
            key: stay.id,
            cells: [
              cityOf(stay),
              <Typed key="hotel">{stay.hotel}</Typed>,
              stay.distance === null ? "—" : t("metres", { value: stay.distance }),
              stay.arrival ? (end ? t("validity", { from: longDate(stay.arrival), to: longDate(end) }) : longDate(stay.arrival)) : "—",
              stay.nights ?? "—",
              stay.meals ? labels(stay.meals) : "—",
            ],
          };
        })}
      />
    </>
  );
}

function DayTable({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("print.umrah.contract");
  const offer = useTranslations("umrah.offer");
  const longDate = useLongDate();
  if (pkg.days.length === 0) return null;
  return (
    <>
      <p style={TITLE}>{t("days")}</p>
      <table style={TABLE}>
        <tbody>
          {pkg.days.map(({ day, details }) => {
            const date = dateOfDay(pkg.departure, day);
            return (
              <tr key={day} style={{ breakInside: "avoid" }}>
                <td style={{ ...HEAD, width: "27%" }}>
                  {offer("day", { day })}
                  {date && <span style={{ fontWeight: "normal" }}> · {longDate(date)}</span>}
                </td>
                <td style={{ ...CELL, whiteSpace: "pre-line" }}>
                  <bdi>{details}</bdi>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

/** What the price covers and what it does not. */
function Services({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("print.umrah.contract");
  const offer = useTranslations("umrah.offer");
  const lists = (["included", "excluded"] as const).filter((list) => pkg[list].length > 0);
  if (lists.length === 0) return null;
  return (
    <>
      <p style={TITLE}>{t("services")}</p>
      <PairTable rows={lists.map((list) => [offer(list), pkg[list].map(isolated).join(" · "), "", ""])} />
    </>
  );
}

/**
 * The price, the deposit and the payment dates. What was paid and the dates
 * belong to the booking, so they are left out of the contract of someone who
 * shares one: it only says the last day to pay.
 */
function Payment({ booking, pilgrim }: { booking: UmrahBooking; pilgrim?: Pilgrim }) {
  const t = useTranslations("print.umrah.contract");
  const roomLabel = useRoomLabel();
  const money = useMoney();
  const longDate = useLongDate();
  const amounts = !pilgrim || booking.places === 1 ? contractAmounts(booking) : null;
  const price = pilgrim?.price ?? contractAmounts(booking).price;
  const deposit = pilgrim ? depositFor(booking.terms, [pilgrim.price]) : booking.deposit;
  const dates = amounts ? booking.instalments : [];
  const pairs: Array<[string, ReactNode]> = [];
  if (pilgrim) pairs.push([t("roomType"), roomLabel(pilgrim)]);
  pairs.push([t("price"), <b key="price">{money(price)}</b>]);
  if (deposit > 0) pairs.push([t("deposit"), money(deposit)]);
  if (booking.balanceDue && dates.length === 0) pairs.push([t("balance"), longDate(booking.balanceDue)]);
  if (amounts) {
    if (amounts.fees > 0) pairs.push([t("fees"), money(amounts.fees)]);
    pairs.push([
      t("paid"),
      <div key="paid">
        {money(amounts.paid)}
        {booking.pendingAmount > 0 && <div>{t("uncleared", { amount: money(booking.pendingAmount) })}</div>}
      </div>,
    ]);
    pairs.push([t("remaining"), <b key="remaining">{money(amounts.remaining)}</b>]);
  }
  return (
    <>
      <p style={TITLE}>{t("payment")}</p>
      <PairTable rows={pairRows(pairs)} />
      {dates.length > 0 && (
        <div style={{ breakInside: "avoid" }}>
          <p style={TITLE}>{t("schedule")}</p>
          <GridTable
            heads={[t("dueOn"), t("dueAmount")]}
            rows={dates.map(({ dueOn, amount }) => ({ key: dueOn, cells: [longDate(dueOn), money(amount)] }))}
          />
        </div>
      )}
      <AmountInWords label={t("priceInWords")} amount={price} />
    </>
  );
}

function CancellationSteps({ terms }: { terms: AgreedTerms }) {
  const t = useTranslations("print.umrah.contract");
  const words = useTranslations("umrahTerms");
  const text = useTermsText();
  const fromBooking = terms.steps.some((step) => step.days === null);
  return (
    <div style={{ breakInside: "avoid" }}>
      <p style={TITLE}>{t("cancellation")}</p>
      <GridTable
        heads={[t("stepWhen"), t("stepKeeps")]}
        rows={[
          ...(fromBooking ? [] : [{ key: "before", cells: [t("stepBefore"), words("keepsNothing")] }]),
          ...terms.steps.map((step) => ({ key: String(step.days), cells: [text.when(step), text.keeps(step, terms.base)] })),
        ]}
      />
      <p style={{ margin: "-6px 0 12px", fontSize: 12 }}>
        {t("stepRule")} {words(`claim.${terms.claim}`)}
      </p>
    </div>
  );
}

/** Typed by staff, in any language; a dash when it is not known. */
const Typed = ({ children }: { children: string | null }) => <bdi>{children || "—"}</bdi>;
