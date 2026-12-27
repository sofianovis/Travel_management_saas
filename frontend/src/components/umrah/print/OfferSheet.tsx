import type { CSSProperties, ReactNode } from "react";
import { Check, X } from "lucide-react";
import { useTranslations } from "use-intl";
import { Letterhead } from "@/components/data/AgencyPrint";
import type { AgencySettings, FlightLeg, UmrahPackageDetail, UmrahStay } from "@/lib/api/types";
import { businessToday, isolated } from "@/lib/format";
import { useFlightText } from "@/lib/i18n/use-flight-text";
import { useLongDate } from "@/lib/i18n/use-long-date";
import { useMoney } from "@/lib/i18n/use-money";
import { usePriceList, type ListedPrice } from "@/lib/i18n/use-price-list";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { useTermsText } from "@/lib/i18n/use-terms-text";
import { FLIGHT_DIRECTIONS } from "@/lib/umrah/flight";
import { dateOfDay, stayEnd, tripDays } from "@/lib/umrah/offer";
import { balanceDate } from "@/lib/umrah/terms";
import type { SheetProps } from "./parts";

const GREEN = "#065f46";
const LIGHT = "#ecfdf5";
const LINE = "1px solid #d1d5db";
const GREY: CSSProperties = { color: "#4b5563" };

/**
 * One page for customers: prices, flight, hotels, programme by day, services and how
 * to pay (phase 2, piece 2, step D). Shown in the agency on paper, or sent as
 * a picture. What the agency has not written yet is left out.
 */
export function OfferSheet({ pkg, settings, logo }: SheetProps) {
  const t = useTranslations("print.umrah.offer");
  const umrah = useTranslations("umrah");
  const flights = useTranslations("umrahFlights");
  return (
    <div style={{ color: "#111827", background: "white", fontSize: 13, lineHeight: 1.5 }}>
      <Letterhead settings={settings} logo={logo}>
        <p style={{ margin: 0, fontSize: 17, fontWeight: "bold", color: GREEN, whiteSpace: "nowrap" }}>{t("title")}</p>
        <p style={{ margin: "4px 0 0", fontSize: 12, ...GREY }}>{umrah("season.name", { season: String(pkg.season) })}</p>
      </Letterhead>
      <Trip pkg={pkg} />
      <Prices pkg={pkg} settings={settings} />
      {pkg.flight && (
        <Block title={flights("programme.title")}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {FLIGHT_DIRECTIONS.map((direction) => (
              <Planes key={direction} title={flights(`direction.${direction}`)} legs={pkg.flight?.[direction] ?? []} />
            ))}
          </div>
        </Block>
      )}
      {pkg.stays.length > 0 && (
        <Block title={umrah("offer.hotels")}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {pkg.stays.map((stay) => (
              <Stay key={stay.id} stay={stay} />
            ))}
          </div>
        </Block>
      )}
      <Days pkg={pkg} />
      <div style={{ display: "flex", gap: 24 }}>
        <Services
          title={umrah("offer.included")}
          items={pkg.included}
          icon={<Check size={15} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />}
        />
        <Services
          title={umrah("offer.excluded")}
          items={pkg.excluded}
          icon={<X size={15} color="#dc2626" style={{ flexShrink: 0, marginTop: 2 }} />}
        />
      </div>
      <HowToPay pkg={pkg} />
      <Contact settings={settings} />
    </div>
  );
}

/** The programme's name, dates and flight, on a coloured band. */
function Trip({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("print.umrah.offer");
  const offer = useTranslations("umrah.offer");
  const longDate = useLongDate();
  const { departure, returnDate } = pkg;
  const days = tripDays({ departure: departure ?? "", returnDate: returnDate ?? "" });
  const dates =
    departure && returnDate
      ? offer("dates", { from: longDate(departure), to: longDate(returnDate) })
      : departure && t("departure", { date: longDate(departure) });
  // With a flight, the airports are further down with the times.
  const ports = pkg.flight ? [] : [pkg.departurePort, pkg.arrivalPort].filter((port): port is string => Boolean(port));
  const lines = [
    [dates, days && t("trip", { days })],
    [
      pkg.airline && isolated(pkg.airline),
      ports.length === 2 ? t("ports", { from: isolated(ports[0]), to: isolated(ports[1]) }) : ports.map(isolated)[0],
    ],
  ].map((parts) => parts.filter(Boolean).join(" · "));
  return (
    <div style={{ background: GREEN, color: "white", borderRadius: 12, padding: "14px 18px", marginBottom: 16 }}>
      <h2 style={{ margin: 0, fontSize: 22, lineHeight: 1.3 }}>
        <bdi>{pkg.name}</bdi>
      </h2>
      {lines.filter(Boolean).map((line) => (
        <p key={line} style={{ margin: "4px 0 0", fontSize: 14 }}>
          {line}
        </p>
      ))}
    </div>
  );
}

function Prices({ pkg, settings }: { pkg: UmrahPackageDetail; settings?: AgencySettings }) {
  const t = useTranslations("print.umrah.offer");
  const { rooms, others } = usePriceList()(pkg);
  if (rooms.length + others.length === 0) return null;
  return (
    <Block title={t("prices")}>
      <PriceRow prices={rooms} />
      <PriceRow prices={others} />
      {others.length > 0 && settings && <p style={{ margin: "2px 0 0", fontSize: 12, ...GREY }}>{t("ages", { age: settings.childAgeLimit })}</p>}
    </Block>
  );
}

function PriceRow({ prices }: { prices: ListedPrice[] }) {
  const money = useMoney();
  if (prices.length === 0) return null;
  return (
    <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
      {prices.map(({ label, price }) => (
        <div key={label} style={{ flex: 1, padding: "8px 4px", textAlign: "center", background: LIGHT, borderRadius: 8 }}>
          <div style={{ fontSize: 12, ...GREY }}>{label}</div>
          <div style={{ fontSize: 15, fontWeight: "bold", color: GREEN, whiteSpace: "nowrap" }}>{money(price)}</div>
        </div>
      ))}
    </div>
  );
}

/** The planes of one direction, in words a customer reads: full airport names, long dates. */
function Planes({ title, legs }: { title: string; legs: FlightLeg[] }) {
  const longDate = useLongDate();
  const { journey, times, plane } = useFlightText();
  return (
    <div style={{ flex: "1 1 240px", border: LINE, borderRadius: 8, padding: "8px 12px" }}>
      <div style={{ fontSize: 12, fontWeight: "bold", color: GREEN }}>{title}</div>
      {legs.map((leg, index) => (
        <div key={index} style={{ marginTop: index === 0 ? 0 : 6 }}>
          <div style={{ fontWeight: "bold" }}>{journey(leg)}</div>
          <div style={GREY}>{[longDate(leg.date), times(leg)].filter(Boolean).join(" · ")}</div>
          {plane(leg) && <div style={GREY}>{plane(leg)}</div>}
        </div>
      ))}
    </div>
  );
}

function Stay({ stay }: { stay: UmrahStay }) {
  const umrah = useTranslations("umrah");
  const meals = useTranslations("labels.stayMeals");
  const cityOf = useStayCity();
  const longDate = useLongDate();
  const end = stayEnd({ arrival: stay.arrival ?? "", nights: stay.nights });
  const dates =
    stay.arrival &&
    (end ? umrah("offer.dates", { from: longDate(stay.arrival), to: longDate(end) }) : umrah("offer.arrival", { date: longDate(stay.arrival) }));
  const facts = [
    [dates, stay.nights && umrah("nights", { count: stay.nights })],
    [stay.distance !== null && umrah("offer.distance", { metres: stay.distance }), stay.meals && meals(stay.meals)],
  ].map((parts) => parts.filter(Boolean).join(" · "));
  return (
    <div style={{ flex: "1 1 240px", border: LINE, borderRadius: 8, padding: "8px 12px" }}>
      <div style={{ fontSize: 12, fontWeight: "bold", color: GREEN }}>{cityOf(stay)}</div>
      {stay.hotel && (
        <div style={{ fontSize: 14, fontWeight: "bold" }}>
          <bdi>{stay.hotel}</bdi>
        </div>
      )}
      {facts.filter(Boolean).map((line) => (
        <div key={line} style={GREY}>
          {line}
        </div>
      ))}
    </div>
  );
}

function Days({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("umrah.offer");
  // The year is at the top of the page.
  const longDate = useLongDate({ year: false });
  if (pkg.days.length === 0) return null;
  return (
    <Block title={t("days")}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <tbody>
          {pkg.days.map(({ day, details }) => {
            const date = dateOfDay(pkg.departure, day);
            return (
              <tr key={day} style={{ borderBottom: LINE, verticalAlign: "top" }}>
                <td style={{ width: "1%", padding: "5px 0", paddingInlineEnd: 16, whiteSpace: "nowrap" }}>
                  <b>{t("day", { day })}</b>
                  {date && <span style={GREY}> · {longDate(date)}</span>}
                </td>
                <td style={{ padding: "5px 0", whiteSpace: "pre-line" }}>
                  <bdi>{details}</bdi>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Block>
  );
}

function Services({ title, items, icon }: { title: string; items: string[]; icon: ReactNode }) {
  if (items.length === 0) return null;
  return (
    <div style={{ flex: 1 }}>
      <Block title={title}>
        {items.map((item, i) => (
          <div key={i} style={{ display: "flex", gap: 6, marginBottom: 2 }}>
            {icon}
            <bdi>{item}</bdi>
          </div>
        ))}
      </Block>
    </div>
  );
}

/** The deposit and the balance date; the cancellation steps are in the contract. */
function HowToPay({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("print.umrah.offer");
  const text = useTermsText();
  const terms = useTranslations("umrahTerms");
  const longDate = useLongDate();
  const deposit = pkg.terms?.deposit;
  const balanceDays = pkg.terms?.balanceDays ?? null;
  if (!deposit && balanceDays === null) return null;
  const last = balanceDate(balanceDays, pkg.departure);
  const facts: Array<[string, string]> = [];
  if (deposit) facts.push([t("deposit"), text.share(deposit)]);
  const payments = pkg.terms?.payments ?? 1;
  if (payments > 1) facts.push([t("payments"), terms("payments", { count: payments })]);
  if (balanceDays !== null) facts.push([t("balance"), last ? t("before", { date: longDate(last) }) : terms("balanceDays", { days: balanceDays })]);
  return (
    <Block title={t("payment")}>
      {facts.map(([label, value]) => (
        <div key={label}>
          <span style={GREY}>{t("fact", { label })}</span> <b>{value}</b>
        </div>
      ))}
    </Block>
  );
}

function Contact({ settings }: { settings?: AgencySettings }) {
  const t = useTranslations("print.umrah.offer");
  const longDate = useLongDate();
  const ways = [settings?.phone && isolated(settings.phone), settings?.whatsapp && t("whatsapp", { value: isolated(settings.whatsapp) })].filter(
    Boolean,
  );
  return (
    <div style={{ borderTop: `2px solid ${GREEN}`, paddingTop: 10, textAlign: "center" }}>
      {ways.length > 0 && (
        <p style={{ margin: 0, fontSize: 15 }}>
          {t("fact", { label: t("contact") })} <b>{ways.join(" · ")}</b>
        </p>
      )}
      {settings?.workingHours && (
        <p dir="auto" style={{ margin: "2px 0 0" }}>
          {settings.workingHours}
        </p>
      )}
      <p style={{ margin: "4px 0 0", fontSize: 12, ...GREY }}>{t("issued", { date: longDate(businessToday()) })}</p>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 14 }}>
      <h3 style={{ margin: "0 0 6px", fontSize: 15, color: GREEN }}>{title}</h3>
      {children}
    </section>
  );
}
