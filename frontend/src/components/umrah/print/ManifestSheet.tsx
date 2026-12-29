import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Letterhead } from "@/components/data/AgencyPrint";
import { Day } from "@/components/data/Day";
import type { UmrahPackageDetail } from "@/lib/api/types";
import { isolated, isolatedDay } from "@/lib/format";
import { useMahramText } from "@/lib/i18n/use-mahram-text";
import { useRoomLabel } from "@/lib/i18n/use-room-label";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { mahramWord } from "@/lib/umrah/mahram";
import { stayEnd } from "@/lib/umrah/offer";
import { stayNames } from "@/lib/umrah/rooms";
import { FlightTable } from "./FlightTable";
import { CELL, CENTER, dateTime, HEAD, pairRows, PairTable, PersonName, Signatures, TABLE, type PairRow, type SheetProps } from "./parts";

/** The hotel stays, two per line of a PairTable: the hotel, with its dates and nights under it. */
function useStayRows(): (pkg: UmrahPackageDetail) => PairRow[] {
  const t = useTranslations("print.umrah");
  const umrah = useTranslations("umrah");
  const cityOf = useStayCity();
  return ({ stays }) => {
    const pairs = stays.map((stay): [string, ReactNode] => {
      const end = stayEnd({ arrival: stay.arrival ?? "", nights: stay.nights });
      const dates = stay.arrival && (end ? t("stayDates", { from: isolatedDay(stay.arrival), to: isolatedDay(end) }) : isolatedDay(stay.arrival));
      const details = [dates, stay.nights && umrah("nights", { count: stay.nights })].filter(Boolean).join(" · ");
      return [
        t("hotelIn", { city: cityOf(stay) }),
        <div key={stay.id}>
          <bdi>{stay.hotel ?? "—"}</bdi>
          {details && <div>{details}</div>}
        </div>,
      ];
    });
    return pairRows(pairs.length > 0 ? pairs : [[t("hotels"), "—"]]);
  };
}

/** The list of travellers, for the airport and the guide. */
export function ManifestSheet({ pkg, settings, logo }: SheetProps) {
  const t = useTranslations("print.umrah");
  const rooms = useTranslations("umrah.manifest");
  const mahramWords = useTranslations("umrah.mahram");
  const mahramText = useMahramText();
  const roomLabel = useRoomLabel();
  const stored = useStoredLabels();
  const stayRows = useStayRows();
  // The hotels' own numbers only: ours mean nothing to them.
  const names = stayNames(pkg.stays, useStayCity());
  const numbered = pkg.rooms.filter((room) => room.number);
  return (
    // A page of its own among the lists of a departure pack.
    <div data-page style={{ color: "#111", background: "white" }}>
      <Letterhead settings={settings} logo={logo} />
      <h2 style={{ margin: "0 0 15px", fontSize: 18, textAlign: "center" }}>{t("manifest.title", { name: pkg.name })}</h2>
      {pkg.flight && <FlightTable flight={pkg.flight} writeDate={isolatedDay} />}
      <PairTable
        rows={
          pkg.flight
            ? [[t("guide"), pkg.guideName ?? "—", "", ""], ...stayRows(pkg)]
            : [
                [t("airline"), pkg.airline ?? "—", t("guide"), pkg.guideName ?? "—"],
                [t("departure"), dateTime(pkg.departure, pkg.departureTime), t("return"), dateTime(pkg.returnDate, pkg.returnTime)],
                [t("departurePort"), pkg.departurePort ?? "—", t("arrivalPort"), pkg.arrivalPort ?? "—"],
                ...stayRows(pkg),
              ]
        }
      />
      <table style={TABLE}>
        <thead>
          <tr>
            {[
              t("manifest.index"),
              t("name"),
              t("birth"),
              t("nationality"),
              t("passport"),
              t("manifest.visa"),
              t("manifest.room"),
              t("manifest.bus"),
            ].map((label) => (
              <th key={label} style={HEAD}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pkg.pilgrims.map((p, i) => {
            const mahram = mahramText(p, pkg.pilgrims);
            return (
              <tr key={p.id} style={{ breakInside: "avoid" }}>
                <td style={CENTER}>{i + 1}</td>
                <td style={{ ...CELL, fontWeight: "bold" }}>
                  <PersonName person={p} />
                  {mahram && (
                    <div style={{ fontSize: 11, fontWeight: "normal" }}>{mahramWords(`${mahramWord(p, pkg)}.chosen`, { name: mahram })}</div>
                  )}
                </td>
                <td style={CENTER}>
                  <Day date={p.dateOfBirth} />
                </td>
                <td style={CENTER}>{stored.nationality(p.nationality) ?? "—"}</td>
                <td style={CENTER}>{p.passport ?? "—"}</td>
                <td style={CENTER}>{p.steps.visa?.number ?? "—"}</td>
                <td style={CENTER}>
                  {roomLabel(p)}
                  {numbered
                    .filter((room) => room.pilgrimIds.includes(p.id))
                    .map((room) => (
                      <div key={room.id} style={{ fontSize: 11 }}>
                        {rooms("roomAt", { stay: names.get(room.stayId) ?? "", room: isolated(room.number ?? "") })}
                      </div>
                    ))}
                </td>
                <td style={CENTER}>{p.busNumber ?? "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Signatures first={t("agencySign")} second={t("guide")} />
    </div>
  );
}
