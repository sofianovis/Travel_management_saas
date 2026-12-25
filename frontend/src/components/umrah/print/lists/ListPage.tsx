import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Letterhead } from "@/components/data/AgencyPrint";
import type { Pilgrim, UmrahBooking } from "@/lib/api/types";
import { formatDateTime, isolated } from "@/lib/format";
import { fromAbroad } from "@/lib/umrah/badges";
import { CELL, PersonName, type SheetProps } from "../parts";

/** Pieces shared by the lists of the print centre. Styles are inline (see PrintSheet). */

const now = () => formatDateTime(new Date().toISOString());

/** A list that starts on a page of its own (`data-page`: lib/print-document.ts), with the day it was printed: it changes until the departure. */
export function ListPage({
  title,
  details,
  children,
  pkg,
  settings,
  logo,
}: SheetProps & { title: ReactNode; details?: ReactNode; children: ReactNode }) {
  const t = useTranslations("print.umrah.list");
  return (
    <div data-page style={{ color: "#111", background: "white" }}>
      <Letterhead settings={settings} logo={logo}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
        <p style={{ margin: "4px 0 0", fontSize: 13 }}>
          <bdi>{pkg.name}</bdi>
        </p>
        <p style={{ margin: "4px 0 0", fontSize: 11, color: "#4b5563", whiteSpace: "nowrap" }}>{t("printed", { date: isolated(now()) })}</p>
      </Letterhead>
      {details}
      {children}
    </div>
  );
}

/** What a list says of itself above its table, on one line. */
export function Summary({ parts }: { parts: ReactNode[] }) {
  return (
    <p style={{ margin: "0 0 10px", fontSize: 13 }}>
      {parts.filter(Boolean).map((part, i) => (
        <span key={i}>
          {i > 0 && " · "}
          {part}
        </span>
      ))}
    </p>
  );
}

/** The name in both alphabets, and what tells a child from an adult: some have no seat or no bed. */
export function Traveller({ person }: { person: Pilgrim }) {
  const kinds = useTranslations("labels.pilgrimKind");
  return (
    <>
      <strong>
        <PersonName person={person} />
      </strong>
      {person.kind !== "adult" && <div style={{ fontSize: 11 }}>{kinds(person.kind)}</div>}
    </>
  );
}

/** A larger booking may be cut between two pages: moved whole to the next one, it would leave a page almost empty. */
const KEPT_TOGETHER = 8;

/** Those booked together, on the same page, under who pays for them; `note` is what to know of the booking itself. */
export function BookingRows({
  booking,
  columns,
  note,
  children,
}: {
  booking: UmrahBooking;
  columns: number;
  note?: ReactNode;
  /** A row for each person. */
  children: ReactNode[];
}) {
  const { reference, customer } = booking;
  return (
    <tbody style={{ breakInside: children.length > KEPT_TOGETHER ? "auto" : "avoid" }}>
      {/* Never alone at the foot of a page. */}
      <tr style={{ breakInside: "avoid", breakAfter: "avoid" }}>
        <td colSpan={columns} style={{ ...CELL, background: "#f3f4f6" }}>
          <bdi>{reference}</bdi> · <bdi>{customer.name}</bdi>
          {customer.phone && (
            <>
              {" · "}
              <PhoneNumber number={customer.phone} />
            </>
          )}
          {note}
        </td>
      </tr>
      {children}
    </tbody>
  );
}

/** As it is called from Saudi Arabia too. */
export const PhoneNumber = ({ number }: { number: string }) => (
  <bdi dir="ltr" style={{ whiteSpace: "nowrap" }}>
    {fromAbroad(number)}
  </bdi>
);

/** To tick with a pen. */
export const TickBox = () => (
  <span style={{ display: "inline-block", verticalAlign: "middle", width: 14, height: 14, border: "1.5px solid #111", borderRadius: 2 }} />
);
