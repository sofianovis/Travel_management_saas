import { useTranslations } from "use-intl";
import { isolatedDay } from "@/lib/format";
import { byBooking } from "@/lib/umrah/lists";
import { FlightTable } from "../FlightTable";
import { CELL, CENTER, dateTime, HEAD, PairTable, TABLE, type SheetProps } from "../parts";
import { BookingRows, ListPage, Summary, TickBox, Traveller } from "./ListPage";

/** For the agency at the airport on the day of departure: families together, with a box for those who are there. */
export function AirportList(sheet: SheetProps) {
  const t = useTranslations("print.umrah.list.airport");
  const list = useTranslations("print.umrah.list");
  const print = useTranslations("print.umrah");
  const { pkg } = sheet;
  const heads = [t("present"), print("manifest.index"), print("name"), print("passport"), print("manifest.visa")];
  const order = new Map(
    byBooking(pkg)
      .flatMap(({ people }) => people)
      .map((p, i) => [p.id, i + 1]),
  );
  return (
    <ListPage
      {...sheet}
      title={t("title")}
      details={
        <>
          {pkg.flight ? (
            <FlightTable flight={pkg.flight} writeDate={isolatedDay} />
          ) : (
            <PairTable
              rows={[
                [print("airline"), pkg.airline ?? "—", print("departure"), dateTime(pkg.departure, pkg.departureTime)],
                [print("departurePort"), pkg.departurePort ?? "—", print("arrivalPort"), pkg.arrivalPort ?? "—"],
              ]}
            />
          )}
          <Summary parts={[list("people", { count: pkg.pilgrims.length })]} />
        </>
      }
    >
      <table style={TABLE}>
        <thead>
          <tr>
            {heads.map((head) => (
              <th key={head} style={HEAD}>
                {head}
              </th>
            ))}
          </tr>
        </thead>
        {byBooking(pkg).map(({ booking, people }) => (
          <BookingRows key={booking.id} booking={booking} columns={heads.length}>
            {people.map((p) => (
              <tr key={p.id} style={{ breakInside: "avoid" }}>
                <td style={{ ...CENTER, width: 60, verticalAlign: "middle" }}>
                  <TickBox />
                </td>
                <td style={{ ...CENTER, width: 30 }}>{order.get(p.id)}</td>
                <td style={CELL}>
                  <Traveller person={p} />
                </td>
                <td style={CENTER}>
                  <bdi>{p.passport ?? "—"}</bdi>
                </td>
                <td style={CENTER}>
                  <bdi>{p.steps.visa?.number ?? "—"}</bdi>
                </td>
              </tr>
            ))}
          </BookingRows>
        ))}
      </table>
    </ListPage>
  );
}
